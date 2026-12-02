import { createHash } from 'node:crypto';
import { aiRelated, canonical, dateOf, day, releaseRelated, type Collection, type Evidence, type Lead } from './collect.js';
import { hostKey, labs, sources } from './sources.js';

export type StoryKind = 'release' | 'evaluation' | 'news' | 'analysis';
export type Story = {
  id: string; kind: StoryKind; title: string; date: string; lab?: string; models: string[];
  summary?: string; sourceNote?: string; why: string; availability?: string; benchmark?: string; practical?: string;
  change?: 'release' | 'retirement' | 'pricing' | 'license' | 'ga' | 'access';
  evidence: Evidence[]; independent: Evidence[]; related: Lead[];
};
export type SearchState = 'ok' | 'unconfigured' | 'failed';
export type Edition = {
  date: string; generatedAt: string; since: string; brief: string[]; stories: Story[];
  coverage: {
    checked: number; healthy: number; missingLabs: string[]; failed: { name: string; issue: string }[];
    search: SearchState; editorial: SearchState; techmemeLeads: number; aiWeeklyLeads: number; discoveryPublishers: number;
  };
};
export type EditionInput = {
  collection: Collection; now: Date; previous?: Edition[]; search?: SearchState;
};

const sinceDays = 3;
const analysisAge = 14 * day;
const max = { release: 9, evaluation: 4, news: 5, analysis: 2 };
const broad = /\b(?:funding|raises?|acqui\w+|invest\w+|lawsuit|sue[sd]?|policy|regulat\w+|government|safety|chips?|data cent(?:er|re)|GPU|TPU|capacity|copyright|pricing|enterprise|launch|announc\w+|benchmark|partnership|bans?|schools?|copyright|energy|infrastructure|delay\w*|hearing|testimony|export|IPO|antitrust)\b/i;
const weighs = /\b(?:evaluation|test\w*|benchmark\w*|leaderboard|time horizon|performance|accuracy|reliability|price|latency|safety index|robustness)\b/i;
const deeper = /\b(?:analysis|why|how|what we|what it|lessons|deep dive|investigation|interview|research|essays?)\b/i;
const support = /\b(?:deprecat\w*|sunset|retir\w*|end.of.life)\b/i;
const cost = /\b(?:pric\w*|price cut|lower cost)\b/i;
const preview = /\b(?:general availability|generally available|public preview|public beta|early access)\b/i;
const licensing = /\b(?:license|licence|licensing)\b/i;

export const storyId = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 20);
export const editionDate = (date: Date) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(date);
export const urlIdentity = (url: string) => canonical(url)?.replace(/^(https?:\/\/)(www\.)/, '$1') ?? url;

export function exactModels(text: string): string[] {
  const re = /\b(?:gpt[- ]\d[\w.-]*(?:[- ](?:mini|nano|pro|codex|sol|terra|luna|live|turbo)\b)?|claude[- ](?:opus|sonnet|haiku)[- ]\d[\w.]*|gemini[- ]\d[\w.]*(?:[- ](?:pro|flash|live|ultra|lite|translate|image)\b){0,2}|llama[- ]\d[\w.]*|grok[- ]\d[\w.]*(?:[- ](?:fast|mini|reasoning)\b)?|deepseek[- ](?:[vr]\d[\w.]*|app)|qwen[- ]?\d[\w.]*(?:[- ](?:max|plus|coder|vl|omni|turbo)\b)?|kimi[- ]k\d[\w.]*|glm[- ]\d[\w.]*|minimax[- ]m\d[\w.]*|seed(?:ance|ream)[- ]\d[\w.]*|(?:mistral|ministral|magistral|devstral|codestral)[- ](?:large[- ]|small[- ])?\d[\w.]*)\b/gi;
  return [...new Set([...text.matchAll(re)].map(m => m[0].toLowerCase().replace(/[ .]+$/, '').replace(/\s+/g, '-')))].slice(0, 8);
}
function fitsModel(item: Evidence, models: string[]) {
  if (!models.length || !weighs.test(item.title + ' ' + item.excerpt)) return false;
  const headline = exactModels(item.title);
  const found = headline.length ? headline : exactModels(item.excerpt);
  return models.some(m => found.includes(m));
}
function releaseAction(title: string): NonNullable<Story['change']> {
  if (support.test(title)) return 'retirement';
  if (cost.test(title)) return 'pricing';
  if (licensing.test(title)) return 'license';
  if (/\b(?:general availability|generally available)\b/i.test(title)) return 'ga';
  if (/\b(?:now available on|available through)\b/i.test(title)) return 'access';
  return 'release';
}
function factualNote(item: Evidence) {
  const plain = item.excerpt.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/^\s*[-*]+\s+/, '')
    .replace(/\*\*|\x60/g, '').trim();
  if (!plain || plain.split(/\s+/).length < 8 || /^model card published/i.test(plain)) return;
  const startsWithTitle = plain.toLowerCase().startsWith(item.title.toLowerCase());
  const note = (startsWithTitle ? plain.slice(item.title.length).replace(/^[:.\s]+/, '') : plain);
  const line = note.split(/(?<=[.!?])\s+(?=[A-Z])/)[0];
  if (!/[.!?]$/.test(line) && line.split(/\s+/).length > 24) return;
  const words = line.trim().split(/\s+/);
  if (words.length < 7 || similarity(line, item.title) > 0.82) return;
  return words.slice(0, 20).join(' ') + (words.length > 20 ? '…' : '');
}
function availability(item: Evidence) {
  const proof = item.excerpt;
  if (/\b(coming soon|announced only)\b/i.test(proof)) return 'Announced. Check the source for the rollout date.';
  if (/\b(?:released|available)\b.{0,100}\b(?:in|on|via|through) (?:the )?Gemini Live API\b/i.test(proof)) return 'Available through the Gemini Live API.';
  if (/\b(?:released|available)\b.{0,100}\b(?:in|on|via|through) (?:the )?API\b/i.test(proof)) return 'The lab reports API availability.';
  if (/\b(?:public preview|public beta)\b/i.test(proof)) return 'The lab describes this as a public preview or beta.';
}
function fallbackWhy(kind: StoryKind, title: string, officialModelCard: boolean) {
  if (kind === 'release') {
    if (support.test(title)) return 'Check whether an existing integration needs a replacement or migration.';
    if (cost.test(title)) return 'Check whether the change affects the cost of your workload.';
    if (releaseAction(title) === 'access') return 'This is a new way to use an existing model. Check the host’s pricing and supported features.';
    if (preview.test(title)) return 'Rollout status matters if you plan to depend on this in production.';
    if (/Gemini.*Live.*Translate/i.test(title)) return 'Real-time translation is worth testing on the languages and call conditions you actually use.';
    if (/Gemini.*Live/i.test(title)) return 'If you build voice or video experiences, test response time and audio quality on real conversations.';
    if (officialModelCard) return 'The model card is the place to check access, deployment requirements, and license terms.';
    return 'Check what’s available now and whether it is worth testing in your own workflow.';
  }
  if (kind === 'evaluation') return /safety index/i.test(title) ?
    'A separate safety measure can reveal tradeoffs a capability leaderboard misses.' :
    'Check the test setup and model version before applying the result to your workflow.';
  if (kind === 'analysis') {
    if (/illustrations|images|diagrams/i.test(title)) return 'Useful if you need visuals you can edit and verify rather than regenerate.';
    if (/inflection|agents|working with/i.test(title)) return 'Useful for deciding which capabilities are ready to try in a real workflow.';
    return 'A longer look at the evidence and tradeoffs behind the headline.';
  }
  if (/\b(?:sue[sd]?|lawsuit|regulat\w+|government|policy|copyright)\b/i.test(title)) return 'Watch for changes to how AI tools can be built, sold, or used.';
  if (/\b(?:chips?|data cent(?:er|re)|GPU|TPU|capacity|infrastructure)\b/i.test(title)) return 'Compute supply can affect which AI services are available and what they cost.';
  if (/next AI model|pretrain/i.test(title)) return 'A training delay changes the expected release timeline without establishing what the model can do.';
  return 'This is original reporting or analysis on a material AI development.';
}

const stop = new Set('a an the to and or on at of is in for with from after by as be it new launches release says saying ai'.split(' '));
function tokens(title: string) {
  return new Set((title.toLowerCase().match(/[a-z0-9]{2,}/g) ?? []).filter(t => !stop.has(t)));
}
export function similarity(a: string, b: string) {
  const aa = tokens(a); const bb = tokens(b);
  const overlap = [...aa].filter(t => bb.has(t)).length;
  return overlap < 3 ? 0 : overlap / Math.min(aa.size, bb.size);
}
function uniqueEvidence(items: Evidence[]) {
  const seen = new Set<string>();
  return items.filter(e => {
    // One dated changelog section can contain more than one distinct update.
    const key = urlIdentity(e.url) + (/changelog|release-notes/.test(e.url) ? '#' + e.title : '');
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
}

export function buildEdition({ collection, now, previous = [], search = 'unconfigured' }: EditionInput): Edition {
  const cutoff = now.getTime();
  const last = previous.filter(e => e.coverage.missingLabs.length === 0 && e.coverage.healthy > 0)
    .map(e => Date.parse(e.generatedAt)).sort((a, b) => b - a)[0];
  const oldestDraft = previous.map(e => Date.parse(e.generatedAt)).sort((a, b) => a - b)[0];
  const since = Math.max(cutoff - analysisAge, Math.min(cutoff - sinceDays * day, last ?? oldestDraft ?? cutoff));
  const within = (e: Evidence, lower: number) => {
    const date = Date.parse(e.date);
    return date >= lower && date <= cutoff;
  };
  const earlier = previous.flatMap(e => e.stories);
  const evidenceKey = (e: Evidence) => urlIdentity(e.url) + (/changelog|release-notes/.test(e.url) ? '|' + e.title : '');
  const known = new Set(earlier.flatMap(s => [...s.evidence, ...s.independent].map(evidenceKey)));
  const seenIds = new Set(earlier.map(s => s.id));
  const fresh = uniqueEvidence(collection.evidence)
    .filter(e => within(e, e.kind === 'analysis' || e.minutes ? cutoff - analysisAge : since))
    .sort((a, b) => b.date.localeCompare(a.date));
  const current = fresh.filter(e => e.kind !== 'discovery');
  const before = (e: Evidence) => known.has(evidenceKey(e));
  const result: Record<StoryKind, Story[]> = { release: [], evaluation: [], news: [], analysis: [] };

  function add(kind: StoryKind, key: string, item: Evidence, models: string[] = []) {
    const id = storyId(kind + ':' + key);
    if (seenIds.has(id) || before(item)) return;
    const label = result[kind].find(s => s.id === id ||
      (kind !== 'evaluation' && s.lab === item.lab && kind !== 'analysis' &&
        releaseAction(s.title) === releaseAction(item.title) && similarity(s.title, item.title) >= 0.76));
    const card = item.url.includes('huggingface.co/');
    if (label) {
      // A vendor release post is more useful as the lead than a model repository or benchmark quote.
      if (label.evidence[0].url.includes('huggingface.co/') && !card) {
        label.title = item.title; label.why = fallbackWhy(kind, item.title, card);
        label.sourceNote = factualNote(item); label.availability = availability(item);
        label.evidence.unshift(item);
      } else label.evidence.push(item);
      label.models = [...new Set([...label.models, ...models])];
      return label;
    }
    const story: Story = { id, kind, title: item.title, date: item.date, lab: item.lab, models,
      why: fallbackWhy(kind, item.title, card), sourceNote: factualNote(item),
      change: kind === 'release' ? releaseAction(item.title) : undefined,
      availability: kind === 'release' && releaseAction(item.title) === 'release' ? availability(item) : undefined,
      evidence: [item], independent: [], related: [] };
    result[kind].push(story);
    return story;
  }

  for (const item of current.filter(e => e.kind === 'official')) {
    if (!item.lab || !(item.announcement || releaseRelated(item.title, item.excerpt))) continue;
    const claimed = exactModels(item.title);
    const major = claimed[0];
    const action = releaseAction(item.title);
    const key = item.lab + ':' + action + ':' + (major ?? item.title.toLowerCase().replace(/\W+/g, ' ').trim());
    add('release', key, item, claimed);
  }

  const evals = current.filter(e => e.kind === 'evaluation' && weighs.test(e.title + ' ' + e.excerpt));
  const attached = new Set<string>();
  for (const story of result.release) {
    if (['retirement', 'pricing', 'license', 'access'].includes(story.change ?? '')) continue;
    story.independent = uniqueEvidence(evals.filter(e => fitsModel(e, story.models))).slice(0, 3);
    for (const e of story.independent) attached.add(urlIdentity(e.url));
    story.evidence = uniqueEvidence(story.evidence).slice(0, 4);
  }
  for (const item of evals) {
    if (attached.has(urlIdentity(item.url))) continue;
    const target = earlier.find(s => s.kind === 'release' && fitsModel(item, s.models));
    const followup = add('evaluation', urlIdentity(item.url), item, exactModels(item.title));
    if (followup) {
      followup.independent = [item];
      if (target) {
        followup.lab = target.lab;
        followup.models = target.models;
        followup.related = [{ label: 'Original release', url: target.evidence[0].url, via: item.url, date: item.date }];
      }
    }
  }

  for (const item of current.filter(e => e.kind === 'news' && !e.opinion)) {
    const relatedRelease = result.release.find(s => similarity(s.title, item.title) >= 0.70 ||
      (releaseRelated(item.title) && s.models[0] && s.models[0] === exactModels(item.title)[0]));
    if (relatedRelease) {
      if (relatedRelease.evidence.length < 4) relatedRelease.evidence.push(item);
      continue;
    }
    const substantial = aiRelated(item.title + ' ' + item.excerpt);
    if (substantial && within(item, since) && broad.test(item.title)) add('news', urlIdentity(item.url), item);
  }

  for (const item of current.filter(e => e.kind === 'analysis' || e.minutes || e.opinion)) {
    if (!aiRelated(item.title + ' ' + item.excerpt) || result.news.some(s => s.evidence.some(e => e.url === item.url))) continue;
    if (item.excerpt.length < 120 && !item.minutes && !deeper.test(item.title)) continue;
    if (!item.minutes && !item.opinion && item.kind !== 'analysis') continue;
    // Promote evidence-heavy work ahead of short reactions from the same feed.
    add('analysis', urlIdentity(item.url), item);
  }
  result.analysis.sort((a, b) => {
    const rank = (s: Story) => {
      const e = s.evidence[0];
      return Number(Boolean(e.minutes)) * 2 + Number((e.minutes ?? 0) >= 10) * 2 +
        Number(deeper.test(s.title)) + Number(e.kind === 'analysis') * 4;
    };
    return rank(b) - rank(a) || b.date.localeCompare(a.date);
  });

  // If Techmeme found related material, surface the original story links, never as proof of a benchmark.
  for (const story of [...result.release, ...result.news]) {
    const group = new Set(fresh.filter(e => e.kind === 'discovery' && e.via &&
      (story.evidence.some(s => urlIdentity(s.url) === urlIdentity(e.url)) ||
        similarity(story.title, e.title) >= 0.72 || (story.models[0] && story.models[0] === exactModels(e.title)[0])))
      .map(e => e.via!));
    const currentUrls = new Set(story.evidence.map(e => urlIdentity(e.url)));
    const extras = collection.leads.filter(l => group.has(l.via) && !currentUrls.has(urlIdentity(l.url)) &&
      !/^(?:x\.com|twitter\.com|threads\.net|threads\.com|bsky\.app|reddit\.com|linkedin\.com)$/.test(hostKey(new URL(l.url).hostname)));
    story.related = [...new Map(extras.map(e => [urlIdentity(e.url), e])).values()].slice(0, 3);
  }

  const analysis = result.analysis.slice(0, 1);
  const otherAnalysis = result.analysis.find(s => s.evidence[0].source !== analysis[0]?.evidence[0].source);
  if (otherAnalysis) analysis.push(otherAnalysis);
  else if (result.analysis[1]) analysis.push(result.analysis[1]);
  const stories = (Object.keys(result) as StoryKind[]).flatMap(k => k === 'analysis' ? analysis : result[k].slice(0, max[k]));
  const secondRelease = result.release.find(s => s.lab !== result.release[0]?.lab);
  const headline = result.release.find(s => s.change === 'release') ?? result.release[0];
  const crossLab = result.release.find(s => s.lab !== headline?.lab) ?? secondRelease;
  const brief = [headline, result.evaluation[0], result.news[0], crossLab ?? analysis[0]]
    .filter((s): s is Story => Boolean(s)).slice(0, 3).map(s => s.id);
  const checks = collection.checks;
  const official = Object.keys(labs).filter(l => checks.some(c => c.lab === l));
  const knownHosts = new Set(sources.map(s => hostKey(new URL(s.url).hostname)));
  const newHosts = new Set(collection.leads.map(l => hostKey(new URL(l.url).hostname)).filter(h => !knownHosts.has(h)));
  return {
    date: editionDate(now), generatedAt: now.toISOString(), since: new Date(since).toISOString(), brief, stories,
    coverage: { checked: checks.length, healthy: checks.filter(c => c.state === 'ok').length,
      missingLabs: official.filter(l => !checks.some(c => c.lab === l && c.state === 'ok')),
      failed: checks.filter(c => c.state === 'failed').map(c => ({ name: c.name, issue: c.issue ?? 'Unavailable' })),
      search, editorial: 'unconfigured',
      techmemeLeads: collection.leads.filter(l => l.discoveredBy !== 'AI Weekly').length,
      aiWeeklyLeads: collection.leads.filter(l => l.discoveredBy === 'AI Weekly').length,
      discoveryPublishers: newHosts.size },
  };
}

export function searchDate(value: string | undefined, url: string) {
  return dateOf(value, url);
}
