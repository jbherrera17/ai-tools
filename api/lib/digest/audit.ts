import { day, type Collection, type Lead, type SourceCheck } from './collect.js';
import { editionDate } from './edition.js';
import { allowedHost, hostKey, labs, sources } from './sources.js';

export type Audit = {
  week: string; auditedAt: string; overrides: Record<string, string>;
  repairs: { name: string; from: string; to: string }[];
  attention: { name: string; issue: string }[];
  candidates: { host: string; links: Lead[]; reason: string }[];
  discovery: { leads: number; publishers: number; materialized: number; techmeme: number; aiWeekly: number };
};

export function auditWeek(now: Date) {
  const localDay = new Date(editionDate(now) + 'T00:00:00Z');
  return new Date(localDay.getTime() - ((localDay.getUTCDay() + 6) % 7) * day).toISOString().slice(0, 10);
}

export function buildAudit(now: Date, fresh: Collection,
  recent: { source_checks: SourceCheck[]; discovery_leads: Lead[] }[] = [], prior: Record<string, string> = {}): Audit {
  const overrides: Record<string, string> = {};
  for (const source of sources) {
    const value = prior[source.id];
    if (value) {
      try { if (allowedHost(source, new URL(value)) && new URL(value).protocol === 'https:') overrides[source.id] = value; }
      catch { /* Ignore invalid overrides. */ }
    }
  }

  const repairs: Audit['repairs'] = [];
  const attention: Audit['attention'] = [];
  for (const check of fresh.checks) {
    const source = sources.find(s => s.id === check.id);
    if (!source) continue;
    const from = overrides[check.id] ?? check.url;
    if (check.state === 'ok' && check.movedTo && check.movedTo !== from && allowedHost(source, new URL(check.movedTo))) {
      overrides[check.id] = check.movedTo;
      repairs.push({ name: check.name, from, to: check.movedTo });
    }
    const history = recent.flatMap(r => r.source_checks.filter(c => c.id === check.id));
    const failures = history.filter(c => c.state === 'failed').length;
    if (check.state === 'failed') attention.push({ name: check.name,
      issue: (check.issue ?? 'Unavailable') + (history.length ? ' · failed ' + failures + ' of ' + history.length + ' recent runs' : '') +
        '. Verify the endpoint or find a replacement.' });
    else if (check.newest && Date.parse(check.newest) < now.getTime() - 45 * day) attention.push({
      name: check.name, issue: 'No dated entries in 45 days. Check for a replacement endpoint or confirm the source is simply quiet.',
    });
  }
  for (const lab of Object.keys(labs)) {
    if (!fresh.checks.some(c => c.lab === lab && c.state === 'ok')) {
      attention.push({ name: lab, issue: 'No directly monitored endpoint returned dated entries. Prioritize finding another official source.' });
    }
  }
  const cutoff = now.getTime() - 7 * day;
  const links = [...new Map([...fresh.leads, ...recent.flatMap(r => r.discovery_leads)]
    .filter(l => Date.parse(l.date) >= cutoff && Date.parse(l.date) <= now.getTime()).map(l => [l.url, l])).values()];
  const groups = new Map<string, Lead[]>();
  const known = new Set(sources.map(s => hostKey(new URL(s.url).hostname)));
  for (const l of links) {
    const host = hostKey(new URL(l.url).hostname);
    if (/^(?:x\.com|twitter\.com|threads\.net|threads\.com|bsky\.app|reddit\.com|linkedin\.com|facebook\.com|youtube\.com|mastodon\..+)$/.test(host)) continue;
    groups.set(host, [...(groups.get(host) ?? []), l]);
  }
  const candidates = [...groups.entries()].filter(([host, list]) => !known.has(host) &&
    new Set(list.map(l => l.via)).size >= 2).sort((a, b) => b[1].length - a[1].length).slice(0, 8)
    .map(([host, list]) => ({ host, links: list.slice(0, 3), reason:
      'Appeared in ' + new Set(list.map(l => l.via)).size + ' different discovery groups. Check for original reporting or analysis and a stable public feed.' }));
  return { week: auditWeek(now), auditedAt: now.toISOString(), overrides, repairs, attention, candidates,
    discovery: { leads: links.length, publishers: groups.size, materialized: fresh.evidence.filter(e => e.kind !== 'discovery' && e.via).length,
      techmeme: links.filter(l => l.discoveredBy !== 'AI Weekly').length,
      aiWeekly: links.filter(l => l.discoveredBy === 'AI Weekly').length } };
}
