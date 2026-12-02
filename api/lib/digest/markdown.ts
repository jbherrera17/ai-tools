import type { Edition, Story } from './edition.js';

const text = (value: string) => value.replace(/[\r\n]+/g, ' ').replace(/([\\*_\[\]<>])/g, '\\$1');
const link = (label: string, url: string) => '[' + text(label) + '](<' + url.replace(/[<>]/g, '') + '>)';
const sections = [
  ['release', 'Releases and evaluations'], ['evaluation', 'Independent evaluation follow-ups'],
  ['news', 'News that changes something'], ['analysis', 'Worth your time'],
] as const;

function storyLines(s: Story) {
  const main = s.evidence[0];
  const meta = s.kind === 'analysis' && main ? [
    main.author, main.source, main.minutes ? main.minutes + ' min read' : undefined, main.access, main.opinion ? 'Opinion / commentary' : undefined,
  ].filter(Boolean).join(' · ') : undefined;
  return [
    '### ' + text(s.title), '',
    ...(meta ? [text(meta), ''] : []),
    ...(s.summary ? [text(s.summary), ''] : s.sourceNote ? ['From the source — ' + text(s.sourceNote), ''] : []),
    '**Why it matters** — ' + text(s.why),
    ...(s.availability ? ['**Availability** — ' + text(s.availability)] : []),
    ...(s.practical ? ['**What you can do with this** — ' + text(s.practical)] : []),
    ...(s.benchmark ? ['**Independent result** — ' + text(s.benchmark)] : []),
    ...(s.kind === 'release' && !['retirement', 'pricing', 'license', 'access'].includes(s.change ?? '') ? [s.independent.length ?
      '**Independent coverage** — ' + s.independent.map(e => link(e.source, e.url)).join(' · ') :
      '**Independent evaluation** — None found in the sources checked.'] : []),
    'Sources — ' + [...new Set(s.evidence.map(e => link(e.source, e.url)))].join(' · '),
    ...(s.related.length ? ['Related reading — ' + s.related.map(l => link(l.label, l.url)).join(' · ')] : []),
    '',
  ];
}

export function editionMarkdown(edition: Edition, draft = false) {
  const brief = edition.brief.flatMap(id => {
    const story = edition.stories.find(s => s.id === id);
    return story ? ['- ' + link(story.title, story.evidence[0].url) + ' — ' + text(story.why)] : [];
  });
  const { healthy, checked, missingLabs, failed, search, editorial, techmemeLeads, aiWeeklyLeads } = edition.coverage;
  return [
    '# AI Digest — ' + edition.date, '',
    ...(draft ? ['Unpublished trial edition.', ''] : []),
    '## The 60-second brief', '',
    ...(brief.length ? brief : ['No major developments verified in this window.']), '',
    ...sections.flatMap(([kind, title]) => {
      const stories = edition.stories.filter(s => s.kind === kind);
      return stories.length ? ['## ' + title, '', ...stories.flatMap(storyLines)] : [];
    }),
    '## Coverage', '',
    '- ' + healthy + ' of ' + checked + ' configured sources read. Techmeme surfaced ' + techmemeLeads + ' leads and AI Weekly surfaced ' + aiWeeklyLeads + '.',
    ...(missingLabs.length ? ['- No official endpoint read for ' + text(missingLabs.join(', ')) + '.'] : []),
    ...(failed.length ? ['- Unavailable sources — ' + text(failed.map(f => f.name).join(', ')) + '.'] : []),
    ...(search !== 'ok' ? ['- Supplemental web search ' + (search === 'failed' ? 'was incomplete.' : 'was not configured.')] : []),
    ...(editorial !== 'ok' ? ['- Used the rules-based editorial fallback.'] : []),
    '',
  ].join('\n');
}
