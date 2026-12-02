import { load } from 'cheerio';
import { allowedHost, hostKey, sources, type Kind, type Source } from './sources.js';

export const day = 86_400_000;
export type Evidence = {
  url: string; title: string; excerpt: string; date: string; source: string; kind: Kind;
  lab?: string; author?: string; minutes?: number; access?: Source['access']; via?: string;
  announcement?: boolean; opinion?: boolean;
};
export type SourceCheck = {
  id: string; name: string; kind: Kind; lab?: string; url: string;
  state: 'ok' | 'failed'; seen: number; newest?: string; issue?: string; movedTo?: string;
};
export type Lead = { url: string; label: string; via: string; date: string; discoveredBy?: 'Techmeme' | 'AI Weekly' };
export type Collection = { evidence: Evidence[]; checks: SourceCheck[]; leads: Lead[] };

export function canonical(raw: string, base?: string): string | undefined {
  try {
    const u = new URL(raw, base);
    if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password || u.port) return;
    for (const key of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid$|gclid$|ref$|source$)/i.test(key)) u.searchParams.delete(key);
    }
    if (!/^h\d|^\d|^a\d/i.test(u.hash.slice(1)) && !u.hash.includes('-')) u.hash = '';
    if (u.pathname !== '/') u.pathname = u.pathname.replace(/\/$/, '');
    return u.toString();
  } catch { return; }
}

export function dateOf(...values: (string | undefined)[]): string | undefined {
  for (const value of values) {
    if (!value) continue;
    // Require a complete date. Date.parse can otherwise treat a model number as a year.
    const iso = value.match(/\b(20\d{2})[-/](\d\d)[-/](\d\d)(?!\d)/);
    const month = value.match(/(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2},?\s+20\d{2}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+20\d{2})(?!\d)/i);
    if (!iso && !month) continue;
    const time = Date.parse(iso?.index === 0 && /T\d\d:/.test(value) ? value :
      month && /\d\d:\d\d/.test(value) ? value : iso ? iso.slice(1).join('-') : month![0] + ' UTC');
    if (Number.isFinite(time)) return new Date(time).toISOString();
  }
}
const clean = (s: string, n = 900) => s.replace(/\s+/g, ' ').trim().slice(0, n);
const textOf = (s: string) => {
  const $ = load(s, {}, false);
  $('script,style,iframe').remove();
  return clean($.root().text(), 12_000);
};
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const modelName = /\b(?:gpt|claude|gemini|llama|grok|mistral|magistral|codestral|ministral|devstral|deepseek|qwen|kimi|glm|minimax|seedance|seedream|seeddance)\b/i;
export const aiRelated = (text: string) => modelName.test(text) ||
  /\b(?:AI|LLMs?|artificial intelligence|machine learning|frontier model|data cent(?:er|re)s?|inference|OpenAI|Anthropic|DeepMind|Nvidia|TPUs?|generative models?)\b/i.test(text);
const release = /\b(?:releas\w+|launch\w+|introduc\w+|ship\w+|unveil\w+|available|availability|deprecat\w+|pricing|price cut|retir\w+|general availability|model update|API update|preview|sunset|open.weights|roll\w+ out)\b/i;
export const releaseRelated = (title: string, excerpt = '') =>
  (release.test(title) || (/^\S/.test(title) && /\b(?:we |has |is |now )?(?:released|launched|available|introducing)\b/i.test(excerpt.slice(0, 145)))) && (modelName.test(title + ' ' + excerpt) ||
    /\b(?:model|API|inference|weights|license|licence|pricing|token|realtime|agent)\b/i.test(title));
const publisherRoots: Record<string, { source: string; kind: Kind; lab?: string; access?: Source['access'] }> = {
  'blog.google': { source: 'Google', kind: 'official', lab: 'Google DeepMind' },
  'deepmind.google': { source: 'Google DeepMind', kind: 'official', lab: 'Google DeepMind' },
  'ai.google.dev': { source: 'Google AI for Developers', kind: 'official', lab: 'Google DeepMind' },
  'x.ai': { source: 'xAI', kind: 'official', lab: 'xAI' },
  'llama.com': { source: 'Meta Llama', kind: 'official', lab: 'Meta' },
  'about.fb.com': { source: 'Meta', kind: 'official', lab: 'Meta' },
  'newsroom.bytedance.com': { source: 'ByteDance', kind: 'official', lab: 'ByteDance Seed' },
  'kimi.com': { source: 'Kimi', kind: 'official', lab: 'Moonshot' },
  'theverge.com': { source: 'The Verge', kind: 'news' },
  'techcrunch.com': { source: 'TechCrunch', kind: 'news' },
  'bloomberg.com': { source: 'Bloomberg', kind: 'news', access: 'may be paywalled' },
  'ft.com': { source: 'Financial Times', kind: 'news', access: 'may be paywalled' },
  'therecord.media': { source: 'The Record', kind: 'news' },
  'theinformation.com': { source: 'The Information', kind: 'news', access: 'may be paywalled' },
  'npr.org': { source: 'NPR', kind: 'news' },
  'fortune.com': { source: 'Fortune', kind: 'news', access: 'may be paywalled' },
  'interconnects.ai': { source: 'Interconnects', kind: 'analysis' },
  'techpolicy.press': { source: 'Tech Policy Press', kind: 'analysis' },
  'swebench.com': { source: 'SWE-bench', kind: 'evaluation' },
};
export function publisher(url: string) {
  const host = hostKey(new URL(url).hostname);
  if (host === 'huggingface.co') {
    const [org, model] = new URL(url).pathname.slice(1).split('/');
    const modelSource = model && sources.find(s => s.adapter === 'models' &&
      new URL(s.url).searchParams.get('author')?.toLowerCase() === org?.toLowerCase());
    if (modelSource) return { source: modelSource.name, kind: modelSource.kind, lab: modelSource.lab, access: modelSource.access };
  }
  const source = sources.find(s => s.kind !== 'discovery' && s.adapter !== 'models' && allowedHost(s, new URL(url)));
  return source ? { source: source.name, kind: source.kind, lab: source.lab, access: source.access } : publisherRoots[host];
}

export async function readSource(source: Source, input: string, fetcher = fetch) {
  let url = new URL(input);
  let permanent = true;
  const signal = AbortSignal.timeout(12_000);
  for (let i = 0; i < 4; i++) {
    if (url.protocol !== 'https:' || url.port || url.username || url.password || !allowedHost(source, url)) {
      throw new Error('Destination outside configured publisher hosts');
    }
    const response = await fetcher(url, {
      signal, redirect: 'manual',
      headers: { 'User-Agent': 'AI-Tools-Digest/1.0 (public-source reader)', Accept: '*/*' },
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (!location) throw new Error('Redirect without a destination');
      permanent &&= [301, 308].includes(response.status);
      url = new URL(location, url);
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error('HTTP ' + response.status);
    }
    if (!response.body) throw new Error('Empty response');
    const reader = response.body.getReader();
    let size = 0;
    let body = '';
    const decoder = new TextDecoder();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4_000_000) {
        await reader.cancel();
        throw new Error('Source exceeds response limit');
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    return { body, url: url.toString(), moved: permanent && url.toString() !== new URL(input).toString() };
  }
  throw new Error('Too many redirects');
}

function listingLinks(source: Source, body: string, page: string) {
  if (!source.articlePath) return [];
  const $ = load(body);
  $('nav,header,footer,aside').remove();
  return [...new Set($('main a[href],article a[href],a[href]').slice(0, 500).toArray().flatMap(el => {
    const link = canonical($(el).attr('href') ?? '', page);
    return link && link.startsWith('https:') && canonical(page) !== link &&
      allowedHost(source, new URL(link)) && source.articlePath!.test(new URL(link).pathname) ? [link] : [];
  }))].slice(0, 4);
}

function sourceEvidence(s: Source, fields: Omit<Evidence, 'source' | 'kind'>): Evidence {
  return { source: s.name, kind: s.kind, lab: s.lab, access: s.access, ...fields };
}

function readFeed(s: Source, body: string, url: string): Collection['evidence'] {
  const $ = load(body, { xml: true });
  if (!$('rss,feed,rdf\\:RDF').length) throw new Error('Expected RSS or Atom');
  const output: Evidence[] = [];
  $('item,entry').slice(0, 60).each((_, el) => {
    const item = $(el);
    const itemUrl = canonical(item.children('link[rel="alternate"]').first().attr('href') ||
      item.children('link').first().attr('href') || item.children('link').first().text(), url);
    const raw = item.children('content\\:encoded,content,description,summary').first().text();
    let excerpt = textOf(raw);
    let title = clean(textOf(item.children('title').first().text()), 250);
    const author = clean(item.children('author').find('name').first().text() ||
      item.children('dc\\:creator,author').first().text(), 120) || undefined;
    const date = dateOf(item.children('pubDate,published,dc\\:date').first().text(),
      item.children('updated').first().text(), itemUrl);
    if (!itemUrl || !title || !date) return;
    if (s.kind === 'discovery') {
      if (s.id === 'ai-weekly') {
        if (allowedHost(s, new URL(itemUrl)) && new URL(itemUrl).pathname.startsWith('/issues/')) {
          output.push({ url: itemUrl, title, excerpt: '', date, source: s.name, kind: 'discovery', via: itemUrl });
        }
        return;
      }
      const doc = load(raw);
      const external = doc('a[href]').toArray().map(a => canonical(doc(a).attr('href') ?? '', url))
        .find(link => link && !allowedHost(s, new URL(link)) && new URL(link).pathname !== '/');
      if (!external || !aiRelated(title)) return;
      const provenance = publisher(external);
      title = title.replace(/\s+\([^()]+\)$/, '');
      // Techmeme editorial headlines and teasers are discovery only, even for allowed publishers.
      excerpt = clean(doc('p').first().text(), 350);
      output.push({ url: external, title, excerpt, date, source: provenance?.source ?? hostKey(new URL(external).hostname),
        kind: 'discovery', via: itemUrl, lab: provenance?.lab, access: provenance?.access });
    } else {
      const categories = item.children('category').map((_, c) => $(c).text() || $(c).attr('term') || '').get().join(' ');
      if (/\b(?:sponsored|partner content|paid post|advertorial|custom content)\b/i.test(categories) ||
        /^(?:the download:|partner content:|sponsored:)/i.test(title) ||
        /technology review insights/i.test(author ?? '')) return;
      const wordCount = excerpt.split(/\s+/).length;
      output.push(sourceEvidence(s, { title, url: itemUrl, excerpt: clean(excerpt), date, author,
        minutes: wordCount >= 750 ? Math.ceil(wordCount / 230) : undefined,
        announcement: s.kind === 'official' && releaseRelated(title, excerpt),
        opinion: /\b(?:opinion|editorial|commentary)\b/i.test(categories) || /^(?:opinion|analysis):/i.test(title) }));
    }
  });
  return output;
}

function readModels(s: Source, body: string): Evidence[] {
  const value: unknown = JSON.parse(body);
  if (!Array.isArray(value)) throw new Error('Expected Hugging Face model list');
  return value.flatMap(item => {
    const { id, createdAt, pipeline_tag: task } = item ?? {};
    if (typeof id !== 'string' || !/^[\w.-]+\/[\w.-]+$/.test(id)) return [];
    if (id.split('/')[0].toLowerCase() !== new URL(s.url).searchParams.get('author')?.toLowerCase()) return [];
    const date = dateOf(createdAt);
    if (!date) return [];
    if (/^(?:gguf|base|fp8|int8|int4)$|[-_](?:gguf|base|fp8|int8|int4)(?:[-_]|$)/i.test(id.split('/')[1])) return [];
    return [sourceEvidence(s, { title: id.split('/')[1], url: 'https://huggingface.co/' + id, date,
      excerpt: 'Model card published on Hugging Face' + (typeof task === 'string' ? ' · ' + clean(task, 80) : '') +
        '. Check the card for license and access.', announcement: true })];
  });
}

function readPage(s: Source, body: string, url: string): Evidence[] {
  const out: Evidence[] = [];
  const hit = (title: string, raw: string, date: string | undefined, excerpt = '') => {
    const link = canonical(raw, url);
    title = clean(title, 250);
    if (title.length < 12 || !date || !link || !allowedHost(s, new URL(link))) return;
    if (!out.some(e => e.url === link && e.title === title)) out.push(sourceEvidence(s, {
      title, url: link, excerpt: clean(excerpt), date,
      announcement: s.kind === 'official' && releaseRelated(title, excerpt),
    }));
  };
  if (/^\s*(?:> |# )/.test(body)) {
    const page = url.replace(/\.md(?=$|\?)/, '');
    if (s.id === 'zai-api') {
      for (const block of body.split(/\n(?=\*\*20\d{2}-)/).slice(0, 20)) {
        const [rawDate, title] = block.trim().split(/\n+/);
        if (title) hit(title, page, dateOf(rawDate), 'Released ' + title + '. ' + block.slice(0, 750).replace(/[*]/g, ''));
      }
      return out;
    }
    if (s.id === 'openai-api') {
      for (const month of body.split(/\n(?=## )/).slice(0, 8)) {
        const year = month.match(/^## [^\n]+(20\d{2})/)?.[1];
        if (!year) continue;
        for (const section of month.split(/\n(?=### )/).slice(1)) {
          const [heading, meta, paragraph] = section.trim().split(/\n+/);
          const date = dateOf(heading + ' ' + year);
          const title = paragraph?.match(/^\[(.*?)\]/)?.[1] ??
            paragraph?.match(/\*\*([^*]+)\*\*/)?.[1] ??
            paragraph?.split(/(?<=[.!?])\s/)[0]?.slice(0, 150);
          if (title && releaseRelated(title, paragraph)) {
            // Link to the source changelog. Its generated anchors can disambiguate repeated dates.
            hit(title.replace(/\x60/g, ''), page, date, [meta, paragraph].filter(Boolean)
              .join(' · ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*\x60]/g, ''));
          }
        }
      }
      return out;
    }
    for (const block of body.split(/\n(?=## )/).slice(0, 50)) {
      const [header, ...lines] = block.trim().split('\n');
      const date = dateOf(header);
      if (!date) continue;
      const hash = header.match(/id="([^"]+)"/)?.[1] ?? slug(header.replace(/^## /, ''));
      for (const bullet of lines.join('\n').split(/\n(?=\s*[-*] +\*\*)/)) {
        const match = bullet.match(/^\s*[-*] +\*\*(.*?)\*\*/);
        if (match) hit(match[1].replace(/\x60/g, ''), url.replace(/\.md(?=$|\?)/, '') + '#' + hash, date,
          bullet.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*\x60]/g, ''));
      }
    }
    return out;
  }

  const $ = load(body);
  $('nav,footer,header').remove();
  if (s.articlePath) {
    $('a[href]').slice(0, 500).each((_, el) => {
      const a = $(el);
      const raw = a.attr('href');
      const link = raw && canonical(raw, url);
      if (!link || !s.articlePath!.test(new URL(link).pathname)) return;
      const outer = a.closest('article,li,[data-testid="Card"],[class*="card"],[class*="Card"]');
      const card = outer.length ? outer : a.parent().parent();
      const label = a.attr('aria-label') || a.attr('title');
      const title = a.find('h2,h3,h4').first().text() || card.find('h2,h3,h4').first().text() ||
        label || a.text().replace(/(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? +\d{1,2},? +20\d{2}.*$/i, '');
      const date = dateOf(a.find('time').first().attr('datetime'), card.find('time').first().attr('datetime'),
        link, a.text(), card.text(), a.parent().text());
      hit(title, link, date, card.find('p').first().text());
    });
  }

  if (/changelog|release-notes|\/updates/.test(url)) {
    let currentDate: string | undefined;
    let anchor = '';
    $('main h2,main h3,main h4,main h5,main li,article h2,article h3,article h4,article li').slice(0, 350)
      .each((_, el) => {
        const node = $(el); const tag = el.tagName; const title = clean(node.text(), 250);
        const isHeading = /^h[2-5]$/.test(tag);
        const headingDate = isHeading ? dateOf(title) : undefined;
        if (headingDate) {
          currentDate = headingDate;
          anchor = node.attr('id') || slug(title);
          if (!releaseRelated(title)) return;
        }
        if (!currentDate) return;
        const label = isHeading ? title : clean(node.children('strong,b').first().text(), 250);
        const excerpt = isHeading ? node.next('p').text() : node.text();
        if (label && releaseRelated(label, excerpt)) hit(label, url + '#' + (node.attr('id') || anchor), currentDate, excerpt);
      });
  }
  return out;
}

export function parseSource(s: Source, body: string, url = s.url): Evidence[] {
  if (s.adapter === 'feed') return readFeed(s, body, url);
  if (s.adapter === 'models') return readModels(s, body);
  return readPage(s, body, url);
}

export async function pooled<T, R>(items: T[], width: number, fn: (item: T) => Promise<R>) {
  const output: R[] = [];
  let index = 0;
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, async () => {
    while (index < items.length) {
      const at = index++;
      output[at] = await fn(items[at]);
    }
  }));
  return output;
}

export async function collect(now: Date, overrides: Record<string, string> = {},
  fetcher = fetch, registry: Source[] = sources): Promise<Collection> {
  const parts = await pooled(registry, 10, async source => {
    const start = { id: source.id, name: source.name, kind: source.kind, lab: source.lab, url: source.url };
    try {
      const response = await readSource(source, overrides[source.id] ?? source.url, fetcher);
      let data = parseSource(source, response.body, response.url);
      if (!data.length && source.adapter === 'page') {
        const articles = await pooled(listingLinks(source, response.body, response.url), 3, async (link): Promise<Evidence | undefined> => {
          try {
            const detail = await readSource(source, link, fetcher);
            const row = parseArticle(canonical(detail.url) ?? link, detail.body);
            return row ? { ...row, source: source.name, kind: source.kind, lab: source.lab } : undefined;
          } catch { return; }
        });
        data = articles.filter((e): e is Evidence => Boolean(e));
      }
      if (!data.length && (source.adapter === 'page' || source.kind === 'official')) throw new Error('No dated entries recognized');
      const newest = data.map(row => row.date).sort().at(-1);
      return { data, check: { ...start, state: 'ok', seen: data.length, newest, movedTo: response.moved ? response.url : undefined } as SourceCheck };
    } catch (e) {
      return { data: [], check: { ...start, state: 'failed', seen: 0, issue: e instanceof Error ? e.message : 'Unavailable' } as SourceCheck };
    }
  });
  const evidence = parts.flatMap(p => p.data);
  const tasks = registry.filter(s => s.kind === 'discovery').flatMap(source => {
    const weekly = source.id === 'ai-weekly';
    const pointers = evidence.filter(e => e.kind === 'discovery' && e.via && allowedHost(source, new URL(e.via)) &&
      now.getTime() - Date.parse(e.date) <= (weekly ? 14 : 3) * day && Date.parse(e.date) <= now.getTime())
      .sort((a, b) => b.date.localeCompare(a.date)).slice(0, weekly ? 3 : 12);
    return pointers.map(pick => ({ source, pick, weekly }));
  });
  const related = await pooled(tasks, 6, async ({ source, pick, weekly }) => {
    const base: Lead[] = weekly ? [] : [{ url: pick.url, label: pick.source, via: pick.via!, date: pick.date, discoveredBy: 'Techmeme' }];
    try {
      const result = await readSource(source, pick.via!, fetcher);
      const $ = load(result.body);
      const hash = new URL(pick.via!).hash.slice(1);
      const node = weekly ? $('main article.issue').first() : $('a[name]').filter((_, el) => $(el).attr('name') === hash).first().closest('.clus');
      const found = node.find(weekly ? 'a[href]' : '.bls a[href]').toArray().flatMap(el => {
        const url = canonical($(el).attr('href') ?? '', result.url);
        const label = clean($(el).text(), 120);
        return url && label && !allowedHost(source, new URL(url)) ?
          [{ url, label: weekly ? publisher(url)?.source ?? hostKey(new URL(url).hostname) : label,
            via: pick.via!, date: pick.date, discoveredBy: weekly ? 'AI Weekly' as const : 'Techmeme' as const }] : [];
      });
      return [...base, ...[...new Map(found.map(l => [l.url, l])).values()].slice(0, weekly ? 35 : 18)];
    } catch { return base; }
  });
  return { evidence, checks: parts.map(p => p.check), leads: related.flat() };
}

function jsonArticle(doc: ReturnType<typeof load>): Record<string, unknown> | undefined {
  function find(value: unknown): Record<string, unknown> | undefined {
    if (Array.isArray(value)) {
      for (const child of value) { const article = find(child); if (article) return article; }
    } else if (value && typeof value === 'object') {
      const row = value as Record<string, unknown>;
      if (/Article|BlogPosting|Reportage/.test(String(row['@type']))) return row;
      if (row['@graph']) return find(row['@graph']);
    }
  }
  for (const tag of doc('script[type="application/ld+json"]').slice(0, 12).toArray()) {
    try { const row = find(JSON.parse(doc(tag).text())); if (row) return row; } catch { /* Other schema blocks can still be valid. */ }
  }
}

export function parseArticle(url: string, body: string, via?: string): Evidence | undefined {
  const known = publisher(url);
  if (!known) return;
  const $ = load(body);
  const ld = jsonArticle($);
  const meta = (name: string) => $('meta').filter((_, el) =>
    $(el).attr('property') === name || $(el).attr('name') === name).first().attr('content');
  const str = (value: unknown) => typeof value === 'string' ? value : '';
  const date = dateOf(str(ld?.datePublished), meta('article:published_time'), meta('datePublished'),
    $('article time,main time,time[itemprop="datePublished"]').first().attr('datetime'),
    $('article time,main time,[itemprop="datePublished"]').first().text(), url);
  const title = clean(str(ld?.headline) || $('main h1,article h1,h1').first().text() || meta('og:title') || '', 250)
    .replace(/\s+\|\s+(?:Mistral|TechCrunch|Artificial Analysis|Epoch AI|Fortune)$/i, '');
  if (!date || title.length < 10 || /access denied|verify you are human|just a moment/i.test(title)) return;
  const rawAuthor = Array.isArray(ld?.author) ? ld.author[0] : ld?.author;
  const author = clean(typeof rawAuthor === 'object' && rawAuthor ? str((rawAuthor as Record<string, unknown>).name) :
    str(rawAuthor) || meta('author') || '', 120) || undefined;
  $('script,style,iframe,nav,footer,aside').remove();
  const bodyText = str(ld?.articleBody) || $('article [itemprop="articleBody"],article, main').first().text();
  const excerpt = clean([str(ld?.description), meta('og:description'), meta('description'), $('article p,main p').first().text()]
    .find(value => value && !/the most powerful AI platform for enterprises|latest news and updates from/i.test(value)) ?? '', 600);
  const words = clean(bodyText, 35_000).split(/\s+/).length;
  const access = [false, 'false'].includes(ld?.isAccessibleForFree as false | 'false') ? 'may be paywalled' :
    [true, 'true'].includes(ld?.isAccessibleForFree as true | 'true') ? 'open' : known.access;
  if (/sponsored|partner content|advertorial/i.test(meta('article:section') ?? '') ||
    /^(?:the download:|partner content:|sponsored:)/i.test(title) || /technology review insights/i.test(author ?? '')) return;
  return { ...known, title, url, date, excerpt, author, via, access,
    minutes: words >= 750 ? Math.ceil(words / 230) : undefined,
    announcement: known.kind === 'official' && releaseRelated(title, excerpt),
    opinion: /opinion|commentary|editorial/i.test(meta('article:section') ?? '') || /^(?:opinion|analysis):/i.test(title) };
}

export async function resolveLeads(leads: Lead[], existing: Evidence[], fetcher = fetch) {
  const known = new Set(existing.filter(e => e.kind !== 'discovery').map(e => e.url));
  const eligible = leads.filter(l => publisher(l.url) && !known.has(l.url) && l.url.startsWith('https:'));
  const rank = (items: Lead[], cap: number) => [...new Map(items.map(l => [l.url, l])).values()].slice(0, cap);
  const unique = [...new Map([
    ...rank(eligible.filter(l => l.discoveredBy !== 'AI Weekly'), 14),
    ...rank(eligible.filter(l => l.discoveredBy === 'AI Weekly'), 8),
  ].map(l => [l.url, l])).values()];
  const found = await pooled(unique, 7, async l => {
    try {
      const tracer = { id: 'discovery', name: 'Discovery', kind: 'discovery', adapter: 'page', url: l.url } as const;
      const response = await readSource(tracer, l.url, fetcher);
      return parseArticle(canonical(response.url) ?? l.url, response.body, l.via);
    } catch { return; }
  });
  return found.filter((e): e is Evidence => Boolean(e));
}
