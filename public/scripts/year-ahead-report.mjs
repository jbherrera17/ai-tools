import { workPlanSections } from './year-ahead-core.mjs';

export const brandPath = '/living-book-assets/';
const escape = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

export async function asset(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('Could not load document brand assets.');
  return response;
}

async function dataUrl(name, mime) {
  const response = await asset(brandPath + name);
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return 'data:' + mime + ';base64,' + btoa(binary);
}

async function loadBrand() {
  // Reuse the manifest-synced files pinned in brand-sources.json.
  const textAsset = async path => (await asset(path)).text();
  const [tokens, logo, prompt, poppins, roboto, ...licenses] = await Promise.all([
    textAsset('/styles/living-book-brand.css'),
    dataUrl('synergi-logo.png', 'image/png'),
    dataUrl('Prompt-Bold.ttf', 'font/ttf'),
    dataUrl('Poppins-Regular.ttf', 'font/ttf'),
    dataUrl('Roboto-Variable.ttf', 'font/ttf'),
    ...['Prompt', 'Poppins', 'Roboto'].map(name => textAsset(brandPath + name + '-OFL.txt')),
  ]);
  return { tokens, logo, prompt, poppins, roboto, licenses };
}

const fieldsHtml = fields => fields.map(([label, value]) =>
  '<div><dt>' + escape(label) + '</dt><dd>' + escape(value) + '</dd></div>'
).join('');

export async function workPlanReport(work, sample) {
  const { annualOutcome, schedule, priorities } = workPlanSections(work);
  const brand = await loadBrand();
  const title = sample ? 'Maya’s example · 90-day work plan' : '90-day work plan';
  const annual = annualOutcome ? `<section class="annual"><h2>Year-end work outcome</h2><p>${escape(annualOutcome)}</p></section>` : '';
  const timeline = schedule.length ? `<dl class="schedule">${fieldsHtml(schedule)}</dl>` : '';
  const sections = priorities.map((fields, index) =>
    `<section class="priority"><h2>Priority ${index + 1}</h2><dl>${fieldsHtml(fields)}</dl></section>`
  ).join('');
  const license = escape(brand.licenses.join('\n\n'));

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${escape(title)} · Synergi Year Ahead</title>
<style>
${brand.tokens}
@font-face { font-family: Prompt; src: url('${brand.prompt}') format('truetype'); font-weight: 700; }
@font-face { font-family: Poppins; src: url('${brand.poppins}') format('truetype'); font-weight: 400; }
@font-face { font-family: 'Roboto Condensed'; src: url('${brand.roboto}') format('truetype'); font-stretch: 75% 100%; font-weight: 100 900; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--color-synergi-gray-100); color: var(--color-synergi-gray-700); font: 10pt/1.45 Poppins, sans-serif; }
main { max-width: 8.5in; margin: 24px auto; padding: .75in .85in; background: var(--color-synergi-white); overflow-wrap: anywhere; }
header { border-top: 4px solid var(--color-synergi-primary); border-image: linear-gradient(90deg, var(--color-synergi-primary), var(--color-synergi-secondary), var(--color-synergi-accent)) 1; }
header img { display: block; width: 2in; height: .5in; object-fit: contain; margin: 14pt 0; }
.eyebrow, dt, .annual h2 { font: 700 8pt/1.4 'Roboto Condensed', sans-serif; font-stretch: condensed; letter-spacing: 1pt; text-transform: uppercase; }
.eyebrow { color: var(--color-synergi-secondary-dark); margin: 0 0 5pt; }
h1, h2 { font-family: Prompt, sans-serif; color: var(--color-synergi-gray-900); }
h1 { margin: 0 0 14pt; font-size: 30pt; line-height: 1.15; }
h2 { margin: 0 0 7pt; font-size: 13pt; break-after: avoid; }
.annual { background: var(--color-synergi-primary-tint); border-left: 3pt solid var(--color-synergi-primary); padding: 10pt 12pt; margin: 0 0 16pt; break-inside: avoid; }
.annual h2, dt { color: var(--color-synergi-print-blue); }
.annual p, dl, dd { margin: 0; }
.annual p, dd { white-space: pre-wrap; }
.schedule { display: flex; flex-wrap: wrap; gap: 8pt 18pt; margin-bottom: 18pt; padding: 8pt 10pt; background: var(--color-synergi-gray-50); border: 1px solid var(--color-synergi-gray-200); }
.priority { margin-top: 14pt; }
.priority dl div { padding: 6pt 0; border-top: 1px solid var(--color-synergi-gray-200); break-inside: avoid; }
dt { margin-bottom: 2pt; }
footer { border-top: 1px solid var(--color-synergi-gray-200); margin-top: 18pt; padding-top: 6pt; color: var(--color-synergi-gray-500); font-size: 7.5pt; }
@media screen and (max-width: 620px) { main { margin: 0; padding: 24px; } h1 { font-size: 25pt; } }
@page {
  size: Letter portrait;
  margin: .75in .85in;
  @bottom-left { content: 'Synergi Year Ahead · 90-day work plan'; font: 7pt Poppins, sans-serif; color: var(--color-synergi-gray-500); }
  @bottom-right { content: counter(page) ' / ' counter(pages); font: 7pt Poppins, sans-serif; color: var(--color-synergi-gray-500); }
}
@media print {
  body { background: var(--color-synergi-white); print-color-adjust: exact; }
  main { margin: 0; padding: 0; max-width: none; }
  footer { display: none; }
}
</style>
</head>
<body>
<main>
<header>
  <img src="${brand.logo}" width="192" height="48" alt="Synergi AI">
  <p class="eyebrow">${sample ? 'Synergi Year Ahead · Sample · Maya’s bookkeeping firm' : 'Synergi Year Ahead'}</p>
  <h1>90-day work plan</h1>
</header>
${annual}
${timeline}
${sections}
<footer>Synergi Year Ahead · 90-day work plan</footer>
</main>
<pre hidden aria-hidden="true">Embedded typeface licenses
${license}</pre>
</body>
</html>`;
}
