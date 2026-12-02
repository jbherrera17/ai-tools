import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAudit, auditWeek } from '../api/lib/digest/audit.js';
import { canonical, collect, dateOf, parseSource, readSource, type Collection, type Evidence } from '../api/lib/digest/collect.js';
import { buildEdition, editionDate, exactModels } from '../api/lib/digest/edition.js';
import { queryGroups, searchEvidence } from '../api/lib/digest/gateway.js';
import { editionMarkdown } from '../api/lib/digest/markdown.js';
import { sources } from '../api/lib/digest/sources.js';
import handler from '../api/daily-digest.js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const now = new Date('2026-12-02T22:00:00Z');
const source = (id: string) => sources.find(s => s.id === id)!;
const data = (evidence: Evidence[]): Collection => ({ checks: [], evidence, leads: [] });
const evidence = (fields: Partial<Evidence> = {}): Evidence => ({
  url: 'https://aistudio.google.com/docs/changelog#12-02-2026',
  title: 'Gemini 4 Live released',
  excerpt: 'Released Gemini 4 Live on the Gemini Live API for voice and video applications.',
  date: '2026-12-02T12:00:00Z', lab: 'Google DeepMind', source: 'Google',
  kind: 'official', ...fields,
});

test('dates are timestamps, not model numbers, and the edition date is Pacific', () => {
  assert.equal(dateOf('2026-12-01T23:59:01+00:00'), '2026-12-01T23:59:01.000Z');
  assert.equal(dateOf('Mon, 30 Nov 2026 02:00:00 +0200'), '2026-11-30T00:00:00.000Z');
  assert.equal(dateOf('Model slug Gemini 4 Flash'), undefined);
  assert.equal(editionDate(new Date('2026-12-02T05:59:59Z')), '2026-12-01');
  assert.equal(auditWeek(now), '2026-11-30');
  assert.equal(canonical('https://www.techmeme.com/261202/p30?utm_source=email#a261202p30'),
    'https://www.techmeme.com/261202/p30#a261202p30');
  assert.equal(canonical('javascript:alert(1)'), undefined);
  assert.equal(canonical('https://user:pass@example.com'), undefined);
});

test('parses official Markdown releases and Atom without importing sponsored stories', () => {
  const md = '# Release notes\n## December 2, 2026 {% id="12-02-2026" %}\n\n* **Gemini 4 Live:** Released Gemini 4 Live on the Gemini Live API.\n';
  const [update] = parseSource(source('gemini-api'), md);
  assert.equal(update.date, '2026-12-02T00:00:00.000Z');
  assert.match(update.url, /changelog#12-02-2026$/);
  assert.equal(update.announcement, true);
  const atom = '<feed><entry><title>Writing reliable applications with AI</title><link rel="alternate" href="https://simonwillison.net/article/"/><published>2026-12-01T23:59:01+00:00</published><author><name>Simon Willison</name></author><summary>test</summary></entry></feed>';
  assert.equal(parseSource(source('willison'), atom)[0].author, 'Simon Willison');
  const rss = '<rss><channel><item><title>Securing enterprise AI</title><link>https://www.technologyreview.com/example</link><pubDate>Mon, 30 Nov 2026 00:00:00 +0000</pubDate><category>Sponsored</category></item></channel></rss>';
  assert.deepEqual(parseSource(source('mit-tr'), rss), []);
});

test('only follows publisher-approved redirects and detects permanent repairs', async () => {
  const sc = source('techmeme');
  let calls = 0;
  const mock = (async () => {
    calls++;
    return calls === 1 ? new Response(null, { status: 301, headers: { Location: 'https://www.techmeme.com/new.xml' } }) : new Response('<rss/>');
  }) as typeof fetch;
  assert.equal((await readSource(sc, sc.url, mock)).moved, true);
  await assert.rejects(readSource(sc, sc.url, (async () =>
    new Response(null, { status: 301, headers: { Location: 'https://other.example/feed' } })) as typeof fetch), /configured publisher/);
});

test('Techmeme and AI Weekly follow links without treating their summaries as evidence', async () => {
  const rss = (title: string, url: string, inner: string) => '<rss><channel><item><title>' + title + '</title><link>' + url +
    '</link><description><![CDATA[' + inner + ']]></description><pubDate>Mon, 30 Nov 2026 00:00:00 +0000</pubDate></item></channel></rss>';
  const urls: Record<string, string> = {
    'https://aiweekly.co/feed': rss('AI Weekly Issue #1', 'https://aiweekly.co/issues/one', 'Summary text'),
    'https://aiweekly.co/issues/one': '<main><article class="issue"><a href="https://www.npr.org/2026/11/30/reading-ai">NPR report</a><a href="https://aiweekly.co/advertise">Sponsor</a></article></main>',
    'https://techmeme.com/feed.xml': rss('Gemini 4 Live released (Google)', 'https://techmeme.com/261202/p30#a261202p30',
      '<p><a href="https://blog.google/launch">Google</a></p>'),
    'https://techmeme.com/261202/p30': '<div class="clus"><a name="a261202p30"></a><div class="bls"><a href="https://arstechnica.com/2026/12/02/launch">Ars Technica</a></div></div>',
  };
  const read = (async (u: URL) => {
    const url = new URL(u); url.hash = '';
    return urls[url.toString()] ? new Response(urls[url.toString()]) : new Response(null, { status: 404 });
  }) as typeof fetch;
  const got = await collect(now, {}, read, [source('techmeme'), source('ai-weekly')]);
  assert.equal(got.checks.filter(c => c.state === 'ok').length, 2);
  assert.ok(got.evidence.every(e => e.kind === 'discovery'));
  assert.ok(got.leads.some(l => l.url.includes('arstechnica.com') && l.discoveredBy === 'Techmeme'));
  assert.ok(got.leads.some(l => l.url.includes('npr.org') && l.discoveredBy === 'AI Weekly'));
  assert.ok(!got.leads.some(l => l.url.includes('advertise')));
  assert.equal(buildEdition({ collection: got, now }).stories.length, 0);
});

test('attaches exact-version independent evaluations, deduplicates releases, and files late work as follow-up', () => {
  const google = evidence({ url: 'https://blog.google/launch', title: 'Google releases Gemini 4 Live' });
  const arena = evidence({ url: 'https://arena.ai/blog/gemini-4-live', title: 'Gemini 4 Live benchmark',
    excerpt: 'We tested Gemini 4 Live on our preference benchmark.', kind: 'evaluation', lab: undefined, source: 'Arena' });
  const another = evidence({ url: 'https://metr.org/blog/2026-12-02-other', title: 'Gemini 4 Pro time horizon evaluation',
    excerpt: 'Gemini 4 Pro testing.', lab: undefined, kind: 'evaluation', source: 'METR' });
  const prior = buildEdition({ collection: data([evidence(), google]), now });
  assert.equal(prior.stories.filter(s => s.kind === 'release').length, 1);
  const sameDay = buildEdition({ collection: data([evidence(), google, arena, another]), now });
  assert.deepEqual(sameDay.stories.find(s => s.kind === 'release')?.independent.map(e => e.source), ['Arena']);
  assert.match(editionMarkdown(sameDay), /Available through the Gemini Live API/);
  const later = buildEdition({ collection: data([evidence(), arena]), now: new Date(now.getTime() + 86_400_000), previous: [prior] });
  assert.equal(later.stories.filter(s => s.kind === 'release').length, 0);
  assert.equal(later.stories[0].related[0].label, 'Original release');
  assert.deepEqual(exactModels('Gemini 4 Live and Gemini 4 Live Translate'), ['gemini-4-live', 'gemini-4-live-translate']);
});

test('keeps dated analysis beyond the release lookback, but does not fill weak slots', () => {
  const old = evidence({ kind: 'analysis', url: 'https://simonwillison.net/deep-dive', lab: undefined,
    title: 'What we learned when testing AI translations', minutes: 8, date: '2026-11-22T12:00:00Z' });
  const ad = evidence({ kind: 'news', url: 'https://example.com/random', lab: undefined, title: 'An unusual day',
    excerpt: 'A website updates a tagline.' });
  const edition = buildEdition({ collection: data([old, ad]), now });
  assert.equal(edition.stories.length, 1);
  assert.equal(edition.stories[0].kind, 'analysis');
  assert.match(editionMarkdown(edition, true), /Unpublished trial edition[\s\S]+Worth your time[\s\S]+8 min read/);
});

test('audit repairs same-publisher movements and presents a sourced candidate', () => {
  const check = { id: 'techmeme', name: 'Techmeme', kind: 'discovery', url: source('techmeme').url,
    state: 'ok', seen: 2, movedTo: 'https://www.techmeme.com/new.xml' } as const;
  const leads = ['https://aiweekly.co/issues/one', 'https://techmeme.com/other'].map((via, i) => ({
    url: 'https://novel.example/report-' + i, label: 'Novel', date: now.toISOString(), via,
    discoveredBy: i ? 'Techmeme' as const : 'AI Weekly' as const,
  }));
  const report = buildAudit(now, { evidence: [], checks: [check], leads });
  assert.equal(report.overrides.techmeme, check.movedTo);
  assert.equal(report.candidates[0].host, 'novel.example');
  assert.equal(report.candidates[0].links.length, 2);
  assert.equal(report.discovery.aiWeekly, 1);
});

test('search asks about recent model IDs and discards unrecognized and undated results', () => {
  const collection = data([evidence({ announcement: true })]);
  assert.ok(queryGroups(collection, '2026-12-02', []).some(q => q.includes('"gemini-4-live"') && q.includes('site:metr.org')));
  const found = searchEvidence([
    { title: 'Report', url: 'https://not-verified.example/path', date: '2026-12-02', snippet: 'x' },
    { title: 'Report', url: 'https://apnews.com/article/unknown-date', snippet: 'x' },
    { title: 'Report', url: 'https://metr.org/blog/2026-12-02-report', snippet: 'x' },
  ], now);
  assert.deepEqual(found.map(f => f.source), ['METR']);
});

test('public route enforces method, valid dates, and authorization for jobs and drafts', async () => {
  const original = process.env.CRON_SECRET;
  const originalAdmin = process.env.ADMIN_API_TOKEN;
  const originalDigestAdmin = process.env.DAILY_DIGEST_ADMIN_TOKEN;
  process.env.CRON_SECRET = 'test-cron-secret';
  delete process.env.ADMIN_API_TOKEN;
  process.env.DAILY_DIGEST_ADMIN_TOKEN = 'digest-admin-test-secret';
  try {
    for (const [match, expected] of [
      [{ method: 'POST', query: {} }, 405],
      [{ method: 'GET', query: { date: '2026-02-29' } }, 400],
      [{ method: 'GET', query: { action: 'admin' } }, 401],
      [{ method: 'GET', query: { action: 'daily' } }, 401],
      [{ method: 'GET', query: { action: 'daily' }, headers: { authorization: 'Bearer digest-admin-test-secret' } }, 401],
      [{ method: 'GET', query: { action: 'audit' }, headers: { authorization: 'Bearer test-cron-secreí' } }, 401],
    ] as const) {
      let status = 0;
      const res = { setHeader() { return this; }, status(n: number) { status = n; return this; }, json() { return this; } };
      await handler({ headers: {}, ...match } as unknown as VercelRequest, res as unknown as VercelResponse);
      assert.equal(status, expected);
    }
  } finally {
    if (original === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = original;
    if (originalAdmin === undefined) delete process.env.ADMIN_API_TOKEN; else process.env.ADMIN_API_TOKEN = originalAdmin;
    if (originalDigestAdmin === undefined) delete process.env.DAILY_DIGEST_ADMIN_TOKEN;
    else process.env.DAILY_DIGEST_ADMIN_TOKEN = originalDigestAdmin;
  }
});

test('admin sign-in distinguishes digest-only access from full admin without reading the database', async () => {
  const keys = ['ADMIN_API_TOKEN', 'DAILY_DIGEST_ADMIN_TOKEN', 'CRON_SECRET'] as const;
  const old = keys.map(key => process.env[key]);
  process.env.ADMIN_API_TOKEN = 'full-test-token';
  process.env.DAILY_DIGEST_ADMIN_TOKEN = 'digest-test-token';
  process.env.CRON_SECRET = 'cron-test-token';

  try {
    for (const [token, expectedStatus, expectedBody] of [
      ['', 401, { error: 'Unauthorized' }],
      ['not-a-token', 401, { error: 'Unauthorized' }],
      ['cron-test-token', 401, { error: 'Unauthorized' }],
      ['digest-test-token', 200, { access: 'digest' }],
      ['full-test-token', 200, { access: 'full' }],
    ] as const) {
      let status = 0;
      let body: unknown;
      const res = {
        setHeader() { return this; },
        status(n: number) { status = n; return this; },
        json(value: unknown) { body = value; return this; },
      };
      await handler({
        method: 'GET',
        query: { action: 'admin-session' },
        headers: token ? { authorization: 'Bearer ' + token } : {},
      } as unknown as VercelRequest, res as unknown as VercelResponse);
      assert.equal(status, expectedStatus);
      assert.deepEqual(body, expectedBody);
    }
  } finally {
    keys.forEach((key, i) => {
      if (old[i] === undefined) delete process.env[key];
      else process.env[key] = old[i];
    });
  }
});
