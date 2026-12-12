import { books as bundledBooks, getBook } from './catalog.js';
import { sessionMarkdown, sessionReportHtml } from './report.js';
import { openNotionExport } from './notion.js';
import { createTeacherDialog } from './teacher-dialog.js';
import { createVoiceSession } from './voice-session.js';
import { blankSession, storageKey, restoreSession, validateStep, localDate } from './session.js';

let books = [...bundledBooks];
const standalone = location.pathname.startsWith('/living-book/sites/');
const previewId = new URLSearchParams(location.search).get('preview');
const root = document.getElementById('living-book-app');
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M12 5v16M3 4c4-1 6 0 9 2 3-2 5-3 9-2v15c-4-1-6 0-9 2-3-2-5-3-9-2z"/></svg>';
const cover = book => `<div class="lb-cover" aria-label="${escape(book.title)} by ${escape(book.author)}"><span class="lb-cover-author">${escape(book.author)}</span><span class="lb-cover-rule"></span><span class="lb-cover-title">${book.coverLines.map(escape).join('<br>')}</span><span class="lb-cover-ornament" aria-hidden="true">✦</span><span class="lb-cover-foot">A LIVING BOOK EXPERIENCE</span></div>`;
function sourceCitation(quote, book) {
  const label = `${escape(book.session.title)} · ${quote.printedPage ? `printed p. ${quote.printedPage}` : `PDF page ${quote.pdfPage}`}`;
  return book.session.source.document.url ? `<a class="lb-quote-citation" href="${escape(book.session.source.document.url)}#page=${quote.pdfPage}" target="_blank" rel="noopener noreferrer">${label} <span aria-hidden="true">↗</span></a>` : `<span class="lb-quote-citation">${label} · publisher-uploaded source</span>`;
}
function guidanceCards(guidance, book, key) {
  if (!guidance) return '';
  return `<div class="lb-question-guidance">${guidance.quote ? `<article class="lb-question-hill"><span class="lb-guidance-label">${escape(book.author.toUpperCase())} · FROM THE BOOK</span><blockquote>${escape(guidance.quote.text)}</blockquote>${sourceCitation(guidance.quote, book)}</article>` : `<p class="text-caption">${escape(guidance.editorialNote || '')}</p>`}<button type="button" class="btn btn-secondary lb-teacher-trigger" data-teacher-key="${escape(key)}" aria-controls="lb-teacher-dialog" aria-expanded="false">Learning Expert’s take <span aria-hidden="true">↗</span></button></div>`;
}
const brand = `<div class="lb-masthead"><a href="/living-book" class="lb-wordmark">${icon}<span>The Living Book<span class="lb-wordmark-note">Ideas that grow with you.</span></span></a><span class="lb-demo"><span aria-hidden="true">◉</span> PUBLIC DEMO · NO SIGN-IN</span></div>`;

function library() {
  root.innerHTML = `<div class="lb-shell">${brand}<header class="lb-library-intro"><p class="text-eyebrow">BEYOND THE LAST PAGE</p><h1 class="text-display">A book you don’t just read.<br><em>A book you put into practice.</em></h1><p>Explore an idea. Make it personal. Take a step that matters.<br>Welcome to a different kind of reading experience.</p></header><section class="lb-library-grid" aria-label="Your living library">${books.map(book => `<article class="lb-library-book">${cover(book)}<div><span class="lb-tag">IN THE LIVING LIBRARY</span><h2 class="text-h2">${escape(book.title)}</h2><p class="lb-byline">${escape(book.author)} · ${escape(book.year)}</p><p>${escape(book.description)}</p><div class="lb-library-meta"><span>${book.sessionCount || book.sessions?.length || 1} guided sessions · ${escape(book.session.title)}</span><span>${escape(book.session.duration)}</span></div><a class="btn btn-primary" href="/living-book/${escape(book.id)}">Explore ${escape(book.session.title)} <span aria-hidden="true">↗</span></a><p class="text-caption">Free guided session · Progress stays in this browser</p></div></article>`).join('')}</section><div class="lb-library-values"><div><span>01</span><h3 class="text-h3">Understand the idea</h3><p>Read the author’s words, with a modern learning guide available when you want one.</p></div><div><span>02</span><h3 class="text-h3">Make it your own</h3><p>Connect what you read to something you want to change or create.</p></div><div><span>03</span><h3 class="text-h3">Carry it forward</h3><p>Leave with a clear aim and a small, practical next step.</p></div></div><p class="lb-library-foot text-caption">A growing framework for books and the people who bring them to life. More books will follow. <a href="/living-book/studio">Publisher Studio ↗</a></p></div>`;
}

async function loadLibrary() {
  try {
    const response = await fetch('/api/living-book-library', { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return;
    const data = await response.json();
    books = [...books.filter(b => !(data.hiddenBundledBooks || []).includes(b.id) && !data.books.some(p => p.id === b.id)), ...data.books];
  } catch { /* The bundled book remains readable if the publishing API is unavailable. */ }
}
async function openRoute() {
 const route = location.pathname.replace(/\/+$/, '').split('/');
 const bookId = route[1] === 'living-book' ? route[standalone ? 3 : 2] : null;
 if (!bookId) { await loadLibrary(); library(); return; }
 let book, fallbackAllowed = true;
 if (previewId) {
  try {
   const response = await fetch('/api/living-book-studio?id=' + encodeURIComponent(previewId), { credentials: 'same-origin', cache: 'no-store' });
   const data = await response.json();
   if (!response.ok || !data.book?.draft || data.book.slug !== bookId) throw new Error('Sign in to Studio to preview this saved draft.');
   book = data.book.draft;
  } catch {
   root.innerHTML = `<div class="lb-shell">${brand}<h1>Private draft preview</h1><p>Sign in to Publisher Studio and save the draft before previewing it.</p><a href="/living-book/studio">Open Studio</a></div>`; return;
  }
 } else {
  try {
   const response = await fetch('/api/living-book-library?slug=' + encodeURIComponent(bookId), { signal: AbortSignal.timeout(8000) });
   if (response.ok) book = (await response.json()).book;
   else if (response.status === 410) fallbackAllowed = false;
  } catch { /* Bundled editions are available offline. */ }
  if (!book && fallbackAllowed) book = getBook(bookId);
 }
 if (!book) { root.innerHTML = `<div class="lb-shell">${brand}<section class="lb-library-intro"><h1 class="text-h1">This book isn’t on the shelf yet.</h1><p>Choose an available book to begin.</p><a class="btn btn-primary" href="/living-book">Back to the library</a></section></div>`; return; }
 const sessions = book.sessions || [book.session];
 const requested = new URLSearchParams(location.search).get('session');
 const session = sessions.find(s => s.id === requested) || sessions[0];
 if (standalone) { document.body.classList.add('lb-standalone'); if(book.branding?.accent) document.documentElement.style.setProperty('--color-book-ink',book.branding.accent); }
 startBook({ ...book, sessions, session, ...(previewId ? { previewDraftId: previewId } : {}) });
}
openRoute().catch(() => { root.innerHTML = '<div class="lb-shell"><h1>The book could not be opened.</h1><a href="/living-book">Back to the library</a></div>'; });
function sessionLinks(book) {
 return `<nav class="lb-session-picker" aria-label="Book sessions"><label for="lb-session-select">Choose a session</label><select id="lb-session-select">${book.sessions.map(s=>`<option value="${escape(s.id)}" ${s.id===book.session.id?'selected':''}>${escape(s.number)} · ${escape(s.title)}</option>`).join('')}</select></nav>`;
}
function sessionUrl(id) { const query = new URLSearchParams(location.search); query.set('session', id); return location.pathname+'?'+query.toString()+'#lb-guided-session'; }
function readerBrand(book) { return `${previewId ? '<p class="lb-preview-banner">PRIVATE DRAFT PREVIEW · Not published · Voice unavailable</p>' : ''}${standalone ? `<div class="lb-masthead"><a class="lb-wordmark" href="${escape(location.pathname)}">${icon}<span>${escape(book.branding?.siteTitle || book.title)}<span class="lb-wordmark-note">${escape(book.branding?.tagline || 'A Living Book experience')}</span></span></a><a href="/living-book">The library ↗</a></div>` : brand}`; }

function bookIntroduction(book, state) {
  const intro = book.introduction;
  if (!intro) return '';
  const prefaceLink = book.preface ? '<a class="lb-source-link" href="#lb-preface" data-action="read-preface">Read the Author’s Preface <span aria-hidden="true">↓</span></a>' : '';
  const returning = state.step > 0 || state.answer !== null || Object.values(state.fields).some(Boolean);
  return `<section class="lb-book-intro" aria-labelledby="lb-book-title"><div class="lb-book-intro-main"><p class="text-eyebrow">${escape(intro.eyebrow)}</p><h1 id="lb-book-title">${escape(book.title)}</h1><p class="lb-intro-byline">${escape(book.author)} <span aria-hidden="true">·</span> ${escape(book.year)}</p><p class="lb-intro-summary">${escape(intro.summary)}</p><div class="lb-intro-actions"><a class="btn btn-primary" href="#lb-guided-session" data-action="begin-session">${escape(state.completed ? `Review your ${book.session.title} plan` : returning ? `Resume the ${book.session.title} session` : `Begin the ${book.session.title} session`)} <span aria-hidden="true">↓</span></a>${prefaceLink}</div><p class="lb-intro-meta">${escape(book.principles.length)} ${book.id === 'think-and-grow-rich' ? 'principles in the book' : 'guided sessions'} <span aria-hidden="true">·</span> Start with ${escape(book.session.title)} <span aria-hidden="true">·</span> ${escape(book.session.duration)}</p></div><aside class="lb-intro-invitation" aria-label="About ${escape(book.title)}"><span class="lb-intro-flourish" aria-hidden="true">✦</span><p class="text-eyebrow">ABOUT THE BOOK</p><h2>${escape(intro.invitation)}</h2><p>${escape(intro.origin)}</p><div class="lb-preface-context"><h3 class="lb-preface-context-title">Begin with ${escape(book.session.title)}</h3><p>${escape(intro.context)}</p><p class="text-caption">${book.preface ? 'An editorial introduction based on the preface. Read the author’s text below.' : 'An editorial introduction to the book. Choose a session to explore the author’s words.'}</p></div></aside></section>`;
}

function bookPreface(book) {
  if (!book.preface) return '';
  const { title, complete, paragraphs } = book.preface;
  return `<section class="lb-preface-section" id="lb-preface" aria-labelledby="lb-preface-title"><header><p class="text-eyebrow">BEFORE ${escape(book.session.title).toUpperCase()}</p><h2 id="lb-preface-title">${escape(title)}</h2><p class="lb-preface-byline">${escape(book.author)} · ${escape(book.year)}</p></header><p class="text-caption" id="lb-preface-status">${complete ? 'Read the preface here, then begin your session.' : 'Opening fragment supplied. The remaining preface text has not been added yet.'}</p><p class="text-caption" id="lb-preface-help">Focus this reading area to scroll with the arrow keys or Page Down. On touch screens, swipe within it.</p><div class="lb-preface-reader" id="lb-preface-reader" role="region" tabindex="0" aria-label="${escape(title)} reading area" aria-describedby="lb-preface-status lb-preface-help">${paragraphs.map(paragraph => `<p>${escape(paragraph)}</p>`).join('')}</div></section>`;
}

function startBook(book) {
  document.title = `${book.title} · The Living Book`;
  const teacher = createTeacherDialog(book);
  let state = blankSession(book);
  let storageAvailable = true;
  try { state = restoreSession(book, localStorage.getItem(storageKey(book))); } catch { storageAvailable = false; }
  let errors = {};
  const voice = createVoiceSession(book, () => state, (id, text) => {
    const field = book.session.steps.flatMap(step => step.fields || []).find(item => item.id === id);
    const input = document.getElementById(`field-${id}`);
    if (!field || !input) return 'Open the written question before saving this answer.';
    if (field.type === 'date') return 'Enter the target date using the calendar field.';
    if (text.length > (field.max || 100)) return 'This spoken answer is too long for the field. Copy and edit a shorter version.';
    input.value = text; input.dispatchEvent(new Event('input', { bubbles: true })); input.focus();
    return null;
  });
  const save = () => {
    try { localStorage.setItem(storageKey(book), JSON.stringify(state)); storageAvailable = true; } catch { storageAvailable = false; }
    const status = document.getElementById('lb-save-status');
    if (status) status.textContent = storageAvailable ? 'Saved in this browser' : 'Storage unavailable. Keep this tab open and download your plan.';
  };
  let announcementTimer;
  const announce = message => {
    clearTimeout(announcementTimer);
    const status = document.getElementById('lb-announcement');
    status.textContent = message;
    announcementTimer = setTimeout(() => { status.textContent = ''; }, 5000);
  };
  const fields = step => (step.fields || []).map(field => {
    const error = errors[field.id];
    const value = state.fields[field.id] || '';
    const attrs = `id="field-${field.id}" name="${field.id}" ${field.required ? 'required' : ''} maxlength="${field.max || 100}" placeholder="${escape(field.placeholder || '')}" aria-describedby="hint-${field.id}${error ? ` error-${field.id}` : ''}" ${error ? 'aria-invalid="true"' : ''}`;
    const control = field.type === 'textarea' ? `<textarea class="textarea" rows="3" ${attrs}>${escape(value)}</textarea>` : `<input class="input" type="${field.type}" ${attrs} ${field.type === 'date' ? `min="${localDate()}"` : ''} value="${escape(value)}">`;
    return `<section class="lb-field"><label class="label" for="field-${field.id}">${escape(field.label)}${field.required ? '<span aria-hidden="true"> *</span>' : ''}</label>${guidanceCards(field.guidance, book, field.id)}${control}<p class="text-caption" id="hint-${field.id}">${escape(field.hint || (field.required ? 'Required for your personal plan.' : 'Optional.'))}</p>${error ? `<p class="lb-error text-caption" id="error-${field.id}">${escape(error)}</p>` : ''}</section>`;
  }).join('');
  const originalDesire = book.id === 'think-and-grow-rich' && book.session.id === 'desire';
  const fieldLabel = id => book.session.steps.flatMap(s => s.fields || []).find(f => f.id === id)?.label || id;
  const aimCard = () => `<div class="lb-aim"><p class="text-eyebrow">${escape(originalDesire ? 'MY DEFINITE AIM' : fieldLabel('goal'))}</p><p>${escape(state.fields.goal || '')}</p>${originalDesire ? `<p class="text-body-sm">Because ${escape(state.fields.why || '')}</p>` : `<p class="text-eyebrow">${escape(fieldLabel('why'))}</p><p>${escape(state.fields.why || '')}</p>`}<div class="lb-aim-details">${['contribution','targetDate','action','cue'].map(id => `<span>${escape(originalDesire ? ({contribution:'MY CONTRIBUTION',targetDate:'TARGET DATE',action:'MY NEXT STEP',cue:'WHEN & WHERE'})[id] : fieldLabel(id))}</span><p>${escape(state.fields[id] || '')}</p>`).join('')}</div></div>`;
  function lesson() {
    const q = book.session.question;
    const author = book.session.voices.find(voice => voice.id === 'author');
    return `<article class="lb-voice lb-voice-author"><header><span class="lb-avatar">${escape(author.initials)}</span><div><h3 class="text-body-sm">${escape(author.name)}</h3><p class="text-caption">${escape(author.label)}</p></div></header>${(author.quoteIds || []).map(id => { const quote = book.session.source.document.passages.find(p => p.id === id); return `<blockquote class="lb-original-passage">${escape(quote.text)}</blockquote>${sourceCitation(quote, book)}`; }).join('')}<button type="button" class="btn btn-secondary lb-teacher-trigger" data-teacher-key="introduction" aria-controls="lb-teacher-dialog" aria-expanded="false">Learning Expert’s take <span aria-hidden="true">↗</span></button></article><button type="button" class="lb-source-link" data-action="sources">↗ Explore the source & teaching notes</button><fieldset class="lb-quiz"><legend>Pause for a moment</legend><p>${escape(q.prompt)}</p>${guidanceCards(q.guidance, book, 'understanding')}${q.options.map((option, index) => `<label class="lb-option"><input type="radio" name="understanding" value="${index}" ${state.answer === index ? 'checked' : ''}><span>${escape(option.text)}</span></label>`).join('')}<p class="lb-feedback text-body-sm" id="lb-feedback" role="status">${state.answer === null ? 'A quick reflection—not a test. Choose the answer that fits.' : escape(q.options[state.answer].feedback)}</p></fieldset>`;
  }
  function render(focus = false) {
    const step = book.session.steps[state.step];
    root.innerHTML = `<div class="lb-shell">${readerBrand(book)}<div class="lb-breadcrumb"><a href="/living-book">The library</a><span>/</span><span>${escape(book.title)}</span></div>${bookIntroduction(book, state)}${bookPreface(book)}${sessionLinks(book)}<div class="lb-workspace"><aside class="lb-book-sidebar" aria-label="About the book">${cover(book)}<p class="lb-sidebar-caption">An invitation to turn<br>understanding into action.</p><div class="lb-sidebar-rule"></div><p class="text-eyebrow">${book.id === 'think-and-grow-rich' ? 'THE PRINCIPLES' : 'THE SESSIONS'}</p><ol class="lb-principles">${book.sessions.map((s, i) => `<li class="${s.id === book.session.id ? 'current' : ''}"><span>${String(i + 1).padStart(2, '0')}</span><a href="${escape(sessionUrl(s.id))}" ${s.id === book.session.id ? 'aria-current="page"' : ''}>${escape(s.title)}</a>${s.id === book.session.id ? '<span class="lb-current-dot" aria-label="Current session">●</span>' : ''}</li>`).join('')}</ol><p class="text-caption">${book.sessions.length} guided sessions.<br>Progress is saved separately for each session.</p></aside><section class="lb-session" id="lb-guided-session" aria-label="${escape(book.session.title)} guided session"><header class="lb-session-header"><div class="lb-session-meta"><span class="lb-tag">${book.id === 'think-and-grow-rich' ? 'PRINCIPLE' : 'SESSION'} ${escape(book.session.number)} · ${escape(book.session.title).toUpperCase()}</span><span>${escape(book.session.duration)}</span></div><h2 class="text-display" id="lb-session-title" tabindex="-1">${escape(book.session.headline)}</h2><p>${escape(book.session.description)}</p></header><button type="button" class="btn btn-secondary lb-open-voice" data-action="voice" ${previewId ? 'hidden' : ''}>Talk through ${escape(book.session.title)} · Voice prototype</button><div id="lb-voice-slot"></div><nav class="lb-steps" aria-label="Session steps">${book.session.steps.map((s, i) => `<button data-step="${i}" ${i === state.step && !state.completed ? 'aria-current="step"' : ''} ${i > state.step && !state.completed ? 'disabled' : ''}><span>${state.completed || i < state.step ? '✓' : i + 1}</span>${escape(s.nav)}</button>`).join('')}</nav><div class="lb-session-body"><p class="text-eyebrow">${state.completed ? 'A MOMENT OF CLARITY' : `PART ${state.step + 1} OF ${book.session.steps.length}`}</p><h2 class="text-h2" id="lb-step-title" tabindex="-1">${state.completed ? `${state.fields.name ? escape(state.fields.name) + ', y' : 'Y'}ou’ve given your desire a direction.` : escape(step.title)}</h2><p class="lb-step-intro">${state.completed ? 'You have a clear aim and a next step. Your progress now begins with what you do.' : escape(step.intro)}</p>${state.completed ? `<div class="lb-complete-mark" aria-hidden="true">✦</div>${aimCard()}<div class="lb-reflection-result"><p class="text-eyebrow">YOUR REFLECTION</p><p>${escape(state.fields.reflection)}</p></div><div class="lb-completion-actions"><button class="btn btn-primary" data-action="print">Print / Save PDF</button><button class="btn btn-secondary" data-action="download">Download Markdown ↓</button><button class="btn btn-secondary" data-action="notion">Export to Notion</button><button class="btn btn-ghost" data-action="copy">Copy Markdown</button></div><p class="lb-parting">${escape(book.session.takeaway)}</p><button class="lb-source-link" data-action="review">Review my responses</button>` : `<form id="lb-step-form" novalidate>${step.kind === 'lesson' ? lesson() : ''}${step.kind === 'reflection' ? aimCard() : ''}${fields(step)}<div class="lb-step-actions">${state.step > 0 ? '<button type="button" class="btn btn-ghost" data-action="back">← Back</button>' : '<span class="text-caption">Your first step starts here.</span>'}<button type="submit" class="btn btn-primary">${state.step === book.session.steps.length - 1 ? 'Complete my session' : 'Continue'} <span aria-hidden="true">→</span></button></div></form>`}</div></section><aside class="lb-notebook" aria-label="Session notebook"><div class="lb-notebook-top"><span aria-hidden="true">✎</span><h2 class="text-h3">Your field notes</h2></div><p class="text-body-sm">A little space for a big idea.</p><div class="lb-note-entry"><p class="text-eyebrow">THE IDEA TO KEEP</p><p class="lb-note-quote">${escape(book.session.takeaway)}</p></div><div class="lb-note-entry"><p class="text-eyebrow">YOUR AIM</p><p id="lb-note-goal">${escape(state.fields.goal || 'Your aim will take shape as you work through the session.')}</p></div><div class="lb-note-entry"><p class="text-eyebrow">YOUR NEXT STEP</p><p id="lb-note-action">${escape(state.fields.action || 'One small action. Something you can begin within 48 hours.')}</p></div><div class="lb-progress"><div><span>Session progress</span><span>${state.completed ? '4' : state.step} / 4</span></div><progress max="4" value="${state.completed ? 4 : state.step}" aria-label="Completed session steps"></progress></div><p class="lb-storage text-caption" id="lb-save-status">${storageAvailable ? 'Saved in this browser' : 'Storage unavailable. Keep this tab open and download your plan.'}</p><p class="text-caption">No account needed for learning. Responses stay here unless you choose to export them. On a shared device, clear your session when you finish.</p><button class="lb-source-link" data-action="reset">Clear this session</button><div class="lb-demo-note"><span class="text-eyebrow">ABOUT THIS EXPERIENCE</span><p class="text-caption">The author’s words lead the session. Open the Learning Expert for a modern interpretation, and keep it beside your writing. Optional voice uses the published session’s source passages and requires the invited-tester code.</p></div></aside></div></div><div class="lb-announcement" id="lb-announcement" role="status" aria-live="polite"></div><dialog class="lb-dialog" id="lb-source-dialog" aria-labelledby="lb-source-title"><button class="lb-close btn btn-secondary" data-close="lb-source-dialog" aria-label="Close source notes">×</button><p class="text-eyebrow">BEHIND THE TEACHING</p><h2 class="text-h2" id="lb-source-title">${escape(book.session.source.title)}</h2><p class="text-caption">${escape(book.session.source.reference)}</p><p>${escape(book.session.source.note)}</p>${book.session.source.document.url ? `<p><a href="${escape(book.session.source.document.url)}" target="_blank" rel="noopener noreferrer">Read the cited digital edition</a></p>` : '<p class="text-caption">The publisher’s source PDF is private. Citations identify its PDF pages.</p>'}<ol>${book.session.source.points.map(p => `<li>${escape(p)}</li>`).join('')}</ol><p class="text-body-sm">${escape(book.session.source.adaptation)}</p></dialog><dialog class="lb-dialog" id="lb-reset-dialog" aria-labelledby="lb-reset-title"><h2 class="text-h2" id="lb-reset-title">Start with a fresh page?</h2><p>This clears your responses and progress for this session from this browser. Download your plan first if you want to keep it.</p><div class="lb-completion-actions"><button class="btn btn-secondary" data-close="lb-reset-dialog">Keep my session</button><button class="btn btn-primary" data-action="confirm-reset">Clear session</button></div></dialog>`;
    root.insertAdjacentHTML('beforeend', `<dialog class="lb-dialog" id="lb-notion-dialog" aria-labelledby="lb-notion-title"><button class="lb-close btn btn-secondary" data-close="lb-notion-dialog" aria-label="Close Notion export">×</button><p class="text-eyebrow">KEEP YOUR LEARNING CLOSE</p><h2 class="text-h2" id="lb-notion-title">Take your plan to Notion</h2><p>Your Markdown file contains both teaching voices, every question, and your responses.</p><ol><li>Download the Markdown file below.</li><li>In Notion, choose <strong>Import → Text & Markdown</strong>.</li><li>Select the file and move the imported page where you want to keep it.</li></ol><p class="text-body-sm">This import works today. A direct workspace connection will be available once the Notion integration is configured.</p><div class="lb-completion-actions"><button class="btn btn-primary" data-action="download">Download Markdown</button><a class="btn btn-secondary" href="https://www.notion.so" target="_blank" rel="noopener noreferrer">Open Notion</a></div></dialog><div id="lb-print-document">${state.completed ? sessionReportHtml(book, state) : ''}</div>`);
    document.documentElement.style.setProperty('--lb-report-footer', JSON.stringify(`${state.fields.name || 'Reader'} · ${book.session.title}`));
    document.getElementById('lb-session-select').addEventListener('change', async event => { await voice.stop(); location.assign(sessionUrl(event.target.value)); });
    bind();
    teacher.refresh(step);
    voice.mount(document.getElementById('lb-voice-slot'));
    voice.follow(step.fields?.[0]?.id || 'introduction');
    if (focus) document.getElementById('lb-step-title').focus();
  }
  function go(index) { state.step = index; state.completed = false; errors = {}; save(); render(true); }
  function bind() {
    root.querySelectorAll('[data-teacher-key]').forEach(button => button.addEventListener('click', () => teacher.open(button.dataset.teacherKey, button)));
    root.querySelectorAll('[id^="field-"]').forEach(input => input.addEventListener('focus', () => { teacher.follow(input.name, input); voice.follow(input.name); }));

    root.querySelectorAll('[data-step]').forEach(button => button.addEventListener('click', () => {
      const target = Number(button.dataset.step);
      for (let i = 0; i < target; i++) {
        const found = validateStep(book, state, i);
        if (Object.keys(found).length) { state.step = i; state.completed = false; errors = found; render(true); return; }
      }
      go(target);
    }));
    root.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => document.getElementById(button.dataset.close).close()));
    root.querySelectorAll('[data-action]').forEach(button => button.addEventListener('click', async event => {
      switch (button.dataset.action) {
        case 'read-preface': {
          event.preventDefault();
          document.getElementById('lb-preface-reader')?.focus({ preventScroll: true });
          document.getElementById('lb-preface')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
          break;
        }
        case 'begin-session': {
          event.preventDefault();
          const target = document.getElementById('lb-session-title');
          target.focus({ preventScroll: true });
          document.getElementById('lb-guided-session').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
          break;
        }
        case 'voice': if (previewId) { announce('Voice is available only in a published edition.'); break; } voice.open(); break;
        case 'sources': document.getElementById('lb-source-dialog').showModal(); break;
        case 'reset': document.getElementById('lb-reset-dialog').showModal(); break;
        case 'confirm-reset':
          teacher.close();
          await voice.reset();
          try { localStorage.removeItem(storageKey(book)); } catch { /* Session still clears in memory. */ }
          state = blankSession(book); errors = {}; render(true); announce('Your session has been cleared.'); break;
        case 'back': go(state.step - 1); break;
        case 'review': go(1); break;
        case 'notion': await openNotionExport(book, state, () => root.querySelector('[data-action=download]').click()); break;
        case 'print': {
          await voice.stop();
          document.getElementById('lb-print-document').innerHTML = sessionReportHtml(book, state);
          await document.fonts.ready;
          await Promise.all([...document.querySelectorAll('#lb-print-document img')].map(img => img.decode().catch(() => {})));
          window.print(); break;
        }
        case 'download': {
          const url = URL.createObjectURL(new Blob([sessionMarkdown(book, state)], { type: 'text/markdown;charset=utf-8' }));
          const link = document.createElement('a'); link.href = url; link.download = `${book.id}-${book.session.id}-plan.md`; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); announce('Your plan is ready to download.'); break;
        }
        case 'copy':
          try { await navigator.clipboard.writeText(sessionMarkdown(book, state)); announce('Your Markdown document has been copied.'); }
          catch { announce('Clipboard access is unavailable. Use Download Markdown to keep a copy.'); }
          break;
      }
    }));
    root.querySelectorAll('[name="understanding"]').forEach(input => input.addEventListener('change', () => { state.answer = Number(input.value); save(); document.getElementById('lb-feedback').textContent = book.session.question.options[state.answer].feedback; }));
    root.querySelectorAll('[id^="field-"]').forEach(input => input.addEventListener('input', () => {
      state.fields[input.name] = input.value; save();
      const note = document.getElementById(`lb-note-${input.name}`); if (note) note.textContent = input.value || (input.name === 'goal' ? 'Your aim will take shape as you work through the session.' : 'One small action. Something you can begin within 48 hours.');
      input.removeAttribute('aria-invalid'); document.getElementById(`error-${input.name}`)?.remove();
    }));
    document.getElementById('lb-step-form')?.addEventListener('submit', event => {
      event.preventDefault(); errors = {};
      // Check the entire path, including a target date that may have aged since a saved visit.
      for (let i = 0; i <= state.step; i++) {
        const found = validateStep(book, state, i);
        if (Object.keys(found).length) { state.step = i; errors = found; render(); document.getElementById(`field-${Object.keys(found)[0]}`).focus(); return; }
      }
      if (state.step === book.session.steps.length - 1) { state.completed = true; save(); render(true); }
      else go(state.step + 1);
    });
  }
  window.addEventListener('beforeprint', () => {
    voice.stop();
    document.getElementById('lb-print-document').innerHTML = sessionReportHtml(book, state);
  });
  render();
  const notionResult = new URLSearchParams(location.search).get('notion');
  if (notionResult) {
    const cleanQuery = new URLSearchParams(location.search); cleanQuery.delete('notion'); history.replaceState(null, '', location.pathname + (cleanQuery.size ? '?' + cleanQuery : ''));
    if (notionResult === 'connected' && state.completed) openNotionExport(book, state, () => root.querySelector('[data-action=download]').click());
    else announce(notionResult === 'connected' ? 'Notion connected. You can export when your session is complete.' : 'Notion connection was not completed. Your local work is safe.');
  }
}
