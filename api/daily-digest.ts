import type { VercelRequest, VercelResponse } from '@vercel/node';
import { timingSafeEqual } from 'node:crypto';
import { editionMarkdown } from './lib/digest/markdown.js';
import { auditWeek } from './lib/digest/audit.js';
import { googleDigestLogin, requireDigestOwner } from './lib/digest/auth.js';
import { editionDate } from './lib/digest/edition.js';
import { generateAudit, generateEdition } from './lib/digest/run.js';
import { earlierEditions, findEdition, latestAudit, listEditions, recentChecks, saveAudit, saveEdition } from './lib/digest/storage.js';

function isAuthorized(req: VercelRequest, key: string | undefined) {
  const provided = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  if (!key) return false;
  const encoder = new TextEncoder();
  const expected = encoder.encode('Bearer ' + key);
  const given = encoder.encode(provided);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).setHeader('Allow', 'GET').json({ error: 'Method not allowed' });
  const action = req.query.action ?? 'read';
  try {
    if (action === 'read') {
      const date = req.query.date;
      if (date !== undefined && (typeof date !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(date) ||
        !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) {
        return res.status(400).json({ error: 'Invalid edition date' });
      }
      if (req.query.format === 'md') {
        const row = await findEdition(date);
        if (!row) return res.status(404).json({ error: 'Edition not found' });
        res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="ai-digest-' + row.edition.date + '.md"');
        return res.status(200).send(editionMarkdown(row.edition));
      }
      const [row, dates] = await Promise.all([findEdition(date), listEditions()]);
      const publicEdition = row ? { ...row.edition, stories: row.edition.stories.map(story => ({
        ...story,
        evidence: story.evidence.map(({ excerpt: _excerpt, ...evidence }) => evidence),
        independent: story.independent.map(({ excerpt: _excerpt, ...evidence }) => evidence),
      })) } : null;
      return res.status(200).json({ edition: publicEdition, dates });
    }
    if (action === 'admin' || action === 'admin-session') {
      let access: 'full' | 'digest' | null;
      if (googleDigestLogin()) {
        if (!await requireDigestOwner(req, res)) return;
        access = 'digest';
      } else {
        access = isAuthorized(req, process.env.ADMIN_API_TOKEN) ? 'full' :
          isAuthorized(req, process.env.DAILY_DIGEST_ADMIN_TOKEN) ? 'digest' : null;
      }
      if (!access) return res.status(401).json({ error: 'Unauthorized' });
      if (action === 'admin-session') return res.status(200).json({ access });
      const [row, audit] = await Promise.all([findEdition(undefined, false), latestAudit()]);
      return res.status(200).json({ edition: row?.edition ?? null, published: Boolean(row?.published_at), audit });
    }
    if (!['daily', 'audit', 'health'].some(a => a === action)) return res.status(404).json({ error: 'Unknown action' });
    if (!isAuthorized(req, process.env.CRON_SECRET)) return res.status(401).json({ error: 'Unauthorized' });
    const now = new Date();
    const date = editionDate(now);
    if (action === 'health') {
      const row = await findEdition(date, false);
      const missing = row?.edition.coverage.missingLabs ?? [];
      const degraded = !row || missing.length > 0 || row.edition.coverage.search === 'failed' ||
        row.edition.coverage.editorial === 'failed' ||
        (process.env.DAILY_DIGEST_PUBLISH === 'true' && !row.published_at);
      if (degraded) console.error('Daily AI Digest coverage degraded', { date, editionSaved: Boolean(row), missing });
      return res.status(degraded ? 503 : 200).json({ date, editionSaved: Boolean(row), missing });
    }
    const audit = await latestAudit();
    if (action === 'audit') {
      if (audit?.week === auditWeek(now)) return res.status(200).json({ status: 'already saved', week: audit.week });
      const report = await generateAudit(now, await recentChecks(), audit?.overrides);
      await saveAudit(report);
      return res.status(200).json({ status: 'saved', week: report.week, repairs: report.repairs.length });
    }
    const existing = await findEdition(date, false);
    if (existing) return res.status(200).json({ status: 'already saved', date });
    const publish = process.env.DAILY_DIGEST_PUBLISH === 'true';
    const { edition, collection } = await generateEdition(now, await earlierEditions(date, publish), audit?.overrides);
    if (!edition.coverage.healthy) {
      console.error('Daily AI Digest could not read any registered source', { date });
      return res.status(503).json({ error: 'No source could be read', date });
    }
    // A broad outage should never replace the public latest edition. Report partial coverage for smaller gaps.
    const ready = edition.coverage.missingLabs.length <= 3 && edition.coverage.healthy >= 8;
    await saveEdition(edition, collection, publish && ready);
    console.info('Daily AI Digest saved', { date, ready, published: publish && ready, coverage: edition.coverage });
    return res.status(200).json({ status: publish && ready ? 'published' : 'draft saved', date, coverage: edition.coverage });
  } catch (e) {
    console.error('Daily AI Digest request failed', { action, reason: e instanceof Error ? e.message : 'storage or service error' });
    return res.status(500).json({ error: 'Daily edition service unavailable' });
  }
}
