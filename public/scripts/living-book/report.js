/** One document model feeds print, Markdown, and the Notion export. */
export const htmlEscape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const md = value => String(value ?? '').replace(/\\/g, '\\\\').replace(/([`*_{}\[\]()<>#+.!|~>-])/g, '\\$1');

export function reportSections(book, state) {
  return book.session.steps.map((step, index) => ({
    number: index + 1, title: step.title, why: step.intro,
    how: step.kind === 'lesson' ? 'Read both teaching voices, then revisit the understanding check.' : 'Read the rationale, consider the contemporary interpretation, and revisit your own response.',
    items: step.kind === 'lesson' ? [
      ...book.session.voices.map(voice => ({ title: voice.name, note: voice.label, paragraphs: [voice.paragraphs[0]] })),
      { title: book.session.question.prompt, guidance: book.session.question.guidance, answer: book.session.question.options[state.answer]?.text || '[Not answered]' }
    ] : (step.fields || []).filter(field => field.id !== 'name' && (field.required || state.fields[field.id])).map(field => ({
      title: field.label, guidance: field.guidance, answer: state.fields[field.id] || '[Not answered]'
    }))
  }));
}

export function sessionMarkdown(book, state, prepared = new Date().toLocaleDateString('en-CA')) {
  const lines = [
    '# The Living Book', `## ${md(book.session.title)} · ${md(book.title)}`,
    '**Synergi AI** · Human Brilliance. Amplified by AI.',
    `Prepared: ${md(prepared)}  \nPrepared for: ${md(state.fields.name || '[Reader]')}  \nStatus: ${state.completed ? 'Completed session' : 'In progress'}`,
    'A personal learning document with your reflections and next steps. Author-inspired passages are literary interpretations, not quotations.',
    '## Contents', ...book.session.steps.map((step, i) => `${i + 1}. ${md(step.title)}`),
    '5. Sources & teaching notes'
  ];
  for (const section of reportSections(book, state)) {
    lines.push(`## ${section.number}. ${md(section.title)}`, `**Why this section:** ${md(section.why)}`, `**How to use it:** ${md(section.how)}`);
    for (const item of section.items) {
      lines.push(`### ${md(item.title)}`);
      if (item.note) lines.push(md(item.note));
      if (item.paragraphs) lines.push(...item.paragraphs.map(md));
      if (item.guidance) lines.push(`**${book.session.teachingLabels?.author || 'Author-inspired rationale'} · literary interpretation**`, md(item.guidance.author), `**${book.session.teachingLabels?.teacher || 'Contemporary interpretation'}**`, md(item.guidance.teacher));
      if (item.answer !== undefined) lines.push('**Your response**', md(item.answer));
    }
  }
  lines.push('## 5. Sources & teaching notes', md(book.session.source.reference), md(book.session.source.note), md(book.session.source.adaptation),
    '**Your takeaway**', md(book.session.takeaway),
    '**Brand reference:** Synergi AI document template and brand tokens, resolved through the synergi-brand manifest.',
    'Advisory brief. The owner decides what changes, who does the work and which AI gets used.',
    'Your responses are personal reflections, not verified claims. This educational session does not guarantee results.');
  return lines.join('\n\n') + '\n';
}

export function sessionReportHtml(book, state, prepared = new Date().toLocaleDateString('en-CA')) {
  const e = htmlEscape;
  const sections = reportSections(book, state);
  return `<article class="lb-report" aria-label="Synergi learning document">
    <section class="lb-report-cover">
      <div class="lb-report-spectrum"></div>
      <img class="lb-report-logo" src="/living-book-assets/synergi-logo.png" alt="Synergi AI">
      <p class="lb-report-eyebrow">THE LIVING BOOK · ${e(book.session.title)} · PERSONAL LEARNING DOCUMENT</p>
      <h1>${e(book.session.title)}<br>From intention to action.</h1>
      <p class="lb-report-subtitle">${e(state.fields.name || '[Reader]')}</p>
      <p>${e(book.title)} · ${e(book.author)}</p>
      <p>A personal learning document with your reflections, a definite aim, and a practical next step.</p>
      <p class="lb-report-meta"><strong>Prepared</strong> ${e(prepared)}<br><strong>Prepared by</strong> Synergi AI · The Living Book<br><strong>Module</strong> ${e(book.session.title)}<br><strong>Mode</strong> Guided learning<br><strong>Review</strong> ${state.completed ? 'Completed session' : 'In progress'}</p>
      <aside class="lb-report-status">Author-inspired passages are literary interpretations, not quotations. Your responses are personal reflections, not verified claims. You decide what to put into practice.</aside>
      <p class="lb-report-tagline">Human Brilliance. Amplified by AI.</p>
    </section>
    <section class="lb-report-page lb-report-contents"><p class="lb-report-eyebrow">CONTENTS</p><h2>Your learning journey</h2><ol>${sections.map(s => `<li>${e(s.title)}</li>`).join('')}<li>Sources & teaching notes</li></ol></section>
    ${sections.map(section => `<section class="lb-report-page"><p class="lb-report-eyebrow">SECTION ${String(section.number).padStart(2, '0')}</p><h2>${e(section.title)}</h2><div class="lb-report-why-how"><div><h3>WHY THIS SECTION</h3><p>${e(section.why)}</p></div><div><h3>HOW TO USE IT</h3><p>${e(section.how)}</p></div></div>${section.items.map(item => `<div class="lb-report-item"><h3>${e(item.title)}</h3>${item.note ? `<p class="lb-report-caption">${e(item.note)}</p>` : ''}${(item.paragraphs || []).map(p => `<p>${e(p)}</p>`).join('')}${item.guidance ? `<div class="lb-report-callout"><h4>${e(book.session.teachingLabels?.author || 'Author-inspired rationale')}</h4><p>${e(item.guidance.author)}</p><p class="lb-report-caption">Literary interpretation · not a quotation</p></div><div class="lb-report-translation"><h4>${e(book.session.teachingLabels?.teacher || 'Contemporary interpretation')}</h4><p>${e(item.guidance.teacher)}</p></div>` : ''}${item.answer !== undefined ? `<div class="lb-report-answer"><h4>YOUR RESPONSE <span class="lb-report-tag">STATED</span></h4><p>${e(item.answer)}</p></div>` : ''}</div>`).join('')}</section>`).join('')}
    <section class="lb-report-page"><p class="lb-report-eyebrow">APPENDIX · SOURCES</p><h2>Sources & teaching notes</h2><p><span class="lb-report-tag">STATED</span> identifies the reader’s own words. Teaching passages are editorial interpretations; no generated passage is presented as a verified quote.</p><ol><li><strong>${e(book.session.source.reference)}</strong><p>${e(book.session.source.note)}</p><p>${e(book.session.source.adaptation)}</p></li><li><strong>Synergi AI · document template & brand tokens</strong><p>Canonical synergi-brand manifest. Prompt headings, Poppins body, brand accents, and the Synergi document layout.</p></li></ol><div class="lb-report-callout"><h3>The idea to keep</h3><p>${e(book.session.takeaway)}</p></div><div class="lb-report-closing"><img class="lb-report-logo" src="/living-book-assets/synergi-logo.png" alt="Synergi AI"><p class="lb-report-caption">Advisory brief. The owner decides what changes, who does the work and which AI gets used.</p><p class="lb-report-caption">An educational reflection, not a guarantee of results.</p></div></section>
  </article>`;
}
