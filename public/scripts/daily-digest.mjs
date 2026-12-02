const groups = [
  ['release', 'Releases and evaluations'],
  ['evaluation', 'Independent evaluation follow-ups'],
  ['news', 'News that changes something'],
  ['analysis', 'Worth your time'],
];

export function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function external(label, url) {
  let target;
  try { target = new URL(url); } catch { return element('span', label); }
  if (!['https:', 'http:'].includes(target.protocol) || target.username || target.password) return element('span', label);
  const a = element('a', label);
  a.href = target.href; a.target = '_blank'; a.rel = 'noopener noreferrer';
  return a;
}

const localDate = (iso) => new Intl.DateTimeFormat(undefined, {
  dateStyle: 'long', timeZone: 'UTC',
}).format(new Date(iso + 'T00:00:00Z'));

function description(label, value) {
  const p = element('p');
  p.append(element('strong', label + ' — '), document.createTextNode(value));
  return p;
}

function links(label, rows) {
  const p = element('p', '', 'digest-source-links text-caption');
  p.append(element('strong', label));
  for (const row of new Map(rows.map(row => [row.url, row])).values()) p.append(external(row.label || row.source, row.url));
  return p;
}

function storyCard(story) {
  const card = element('article', '', 'digest-story');
  card.id = 'story-' + story.id;
  if (story.lab) card.append(element('p', story.lab, 'digest-story-meta text-eyebrow'));
  card.append(element('h3', story.title, 'text-h3'));
  if (story.kind === 'analysis') {
    const main = story.evidence[0];
    const meta = [main.author, main.source, main.minutes ? main.minutes + ' min read' : null, main.access, main.opinion ? 'Opinion / commentary' : null].filter(Boolean);
    if (meta.length) card.append(element('p', meta.join(' · '), 'digest-story-meta text-caption'));
  }
  if (story.summary) card.append(element('p', story.summary));
  else if (story.sourceNote) card.append(description('From the source', story.sourceNote));
  card.append(description('Why it matters', story.why));
  if (story.availability) card.append(description('Availability', story.availability));
  if (story.practical) card.append(description('What you can do with this', story.practical));
  if (story.benchmark) card.append(description('Independent result', story.benchmark));
  if (story.kind === 'release' && !['retirement', 'pricing', 'license', 'access'].includes(story.change)) {
    if (story.independent.length) card.append(links('Independent coverage', story.independent));
    else card.append(element('p', 'No independent evaluation found in the sources checked.', 'digest-story-meta text-body-sm'));
  }
  card.append(links('Sources', story.evidence));
  if (story.related.length) card.append(links('Related reading', story.related));
  return card;
}

export function renderEdition(root, edition) {
  root.replaceChildren();
  if (!edition) {
    root.append(element('p', 'No daily edition has been published yet. You can still explore sources below.', 'digest-empty'));
    return;
  }
  const brief = element('section', '', 'digest-brief');
  brief.append(element('h2', 'The 60-second brief', 'text-h2'));
  const list = element('ol');
  for (const id of edition.brief) {
    const story = edition.stories.find(s => s.id === id);
    if (!story) continue;
    const li = element('li');
    const a = element('a', story.title); a.href = '#story-' + story.id;
    li.append(a, document.createTextNode(' — ' + story.why));
    list.append(li);
  }
  if (list.childElementCount) brief.append(list);
  else brief.append(element('p', 'No major developments verified in this window.'));
  root.append(brief);

  for (const [kind, label] of groups) {
    const stories = edition.stories.filter(s => s.kind === kind);
    if (!stories.length) continue;
    const section = element('section', '', 'digest-edition-group');
    section.append(element('h2', label, 'text-h2'), ...stories.map(storyCard));
    root.append(section);
  }

  const coverage = element('section', '', 'digest-coverage text-body-sm');
  coverage.append(element('h2', 'Coverage', 'text-h3'));
  const c = edition.coverage;
  coverage.append(element('p', c.healthy + ' of ' + c.checked + ' configured sources read. Techmeme surfaced ' + c.techmemeLeads + ' leads and AI Weekly surfaced ' + (c.aiWeeklyLeads ?? 0) + '.'));
  if (c.missingLabs.length) coverage.append(element('p', 'No official endpoint read for ' + c.missingLabs.join(', ') + '.'));
  if (c.search !== 'ok') coverage.append(element('p', c.search === 'failed' ? 'Supplemental web search was incomplete.' : 'Supplemental web search was not configured.'));
  if (c.editorial !== 'ok') coverage.append(element('p', 'Used the rules-based editorial fallback.'));
  if (c.failed.length) {
    const details = element('details');
    details.append(element('summary', c.failed.length + ' unavailable sources'));
    const list = element('ul');
    for (const f of c.failed) list.append(element('li', f.name + ' — ' + f.issue));
    details.append(list); coverage.append(details);
  }
  root.append(coverage);
}

export async function mountDigest(root) {
  const body = root.querySelector('.digest-edition-content');
  const heading = root.querySelector('#dailyDate');
  const archive = root.querySelector('#dailyArchive');
  const download = root.querySelector('#dailyDownload');
  let request = 0;
  async function load(date) {
    const version = ++request;
    body.setAttribute('aria-busy', 'true');
    try {
      const query = date ? '?date=' + encodeURIComponent(date) : '';
      const resp = await fetch('/api/daily-digest' + query);
      if (!resp.ok) throw new Error('Unavailable');
      const { edition, dates } = await resp.json();
      if (version !== request) return;
      archive.replaceChildren();
      for (const day of dates) {
        const option = element('option', localDate(day));
        option.value = day; archive.add(option);
      }
      archive.hidden = dates.length < 2;
      heading.textContent = edition ? localDate(edition.date) : 'Daily edition';
      download.hidden = !edition;
      if (edition) {
        archive.value = edition.date;
        download.href = '/api/daily-digest?format=md&date=' + encodeURIComponent(edition.date);
      }
      renderEdition(body, edition);
      if (date && !edition) {
        body.replaceChildren(element('p', 'No published edition was found for that date.', 'digest-empty'));
        if (dates.length) {
          const retry = element('button', 'Open latest edition', 'pill-btn');
          retry.addEventListener('click', () => {
            const path = new URL(window.location.href);
            path.searchParams.delete('date');
            window.history.replaceState(null, '', path);
            void load();
          });
          body.append(retry);
        }
      }
    } catch {
      if (version !== request) return;
      download.hidden = true;
      body.replaceChildren(element('p', 'The daily edition is temporarily unavailable. You can still explore sources below.', 'digest-empty'));
    } finally {
      if (version === request) body.removeAttribute('aria-busy');
    }
  }
  archive.addEventListener('change', () => {
    const path = new URL(window.location.href);
    path.searchParams.set('date', archive.value);
    window.history.replaceState(null, '', path);
    void load(archive.value);
  });
  const date = new URLSearchParams(window.location.search).get('date');
  return load(/^20\d{2}-\d{2}-\d{2}$/.test(date ?? '') ? date : undefined);
}

export function renderAudit(root, audit) {
  root.replaceChildren();
  if (!audit) {
    root.append(element('p', 'No weekly source audit has run yet.'));
    return;
  }
  root.append(element('h3', 'Source audit · week of ' + localDate(audit.week), 'text-h3'));
  const d = audit.discovery;
  root.append(element('p', d.leads + ' discovery links across ' + d.publishers + ' publishers. ' + d.materialized + ' original articles verified during the audit.'));
  root.append(element('p', 'Techmeme · ' + (d.techmeme ?? 0) + ' leads. AI Weekly · ' + (d.aiWeekly ?? 0) + ' leads.'));
  const lines = (title, rows) => {
    if (!rows.length) return;
    const list = element('ul');
    for (const row of rows) list.append(element('li', row));
    root.append(element('h4', title), list);
  };
  lines('Verified moves applied', audit.repairs.map(x => x.name + ' → ' + x.to));
  lines('Sources that need attention', audit.attention.map(x => x.name + ' — ' + x.issue));
  if (audit.candidates.length) {
    root.append(element('h4', 'Candidate publishers'));
    for (const c of audit.candidates) {
      root.append(description(c.host, c.reason), links('Examples', c.links));
    }
  }
}

const root = typeof document !== 'undefined' && document.getElementById('dailyEdition');
if (root) void mountDigest(root);
