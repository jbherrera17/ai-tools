import { htmlEscape as e } from './report.js';

/** Modeless by design: the reader can write in the form while this dialog stays open. */
export function createTeacherDialog(book) {
  document.getElementById('lb-teacher-dialog')?.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'lb-teacher-dialog';
  dialog.className = 'lb-teacher-dialog';
  dialog.setAttribute('aria-labelledby', 'lb-teacher-title');
  dialog.setAttribute('aria-modal', 'false');
  document.body.append(dialog);
  let currentKey = null;
  let opener = null;
  let returnFocus = null;
  const contexts = () => [
    { id: 'introduction', label: `The principle of ${book.session.title}`, teacher: book.session.voices.find(v => v.id === 'expert')?.paragraphs.join('\n\n') || '' },
    { id: 'understanding', label: book.session.question.prompt, ...book.session.question.guidance },
    ...book.session.steps.flatMap(step => (step.fields || []).map(field => ({ id: field.id, label: field.label, ...field.guidance })))
  ];
  function syncButtons() {
    document.querySelectorAll('[data-teacher-key]').forEach(button => button.setAttribute('aria-expanded', String(dialog.open && button.dataset.teacherKey === currentKey)));
  }
  function draw(key) {
    const context = contexts().find(item => item.id === key) || contexts()[0];
    currentKey = context.id;
    dialog.innerHTML = `<header class="lb-teacher-titlebar"><div><p class="text-eyebrow">A CONTEMPORARY PERSPECTIVE</p><h2 id="lb-teacher-title">Learning Expert</h2></div><button type="button" class="btn btn-secondary lb-teacher-close" aria-label="Close Learning Expert">×</button></header><div class="lb-teacher-body"><p class="lb-teacher-context">${e(context.label)}</p>${context.quote ? `<details class="lb-teacher-original"><summary>${e(book.author)}’s words</summary><blockquote>${e(context.quote.text)}</blockquote><p class="text-caption">${e(book.session.title)} · ${context.quote.printedPage ? `p. ${e(context.quote.printedPage)}` : `PDF page ${e(context.quote.pdfPage)}`}</p></details>` : ''}<p class="lb-teacher-explanation">${e(context.teacher)}</p><p class="lb-teacher-hint">Keep this open while you write. The explanation follows the question you’re editing.</p></div>`;
    dialog.querySelector('button').onclick = () => close(true);
    syncButtons();
  }
  function close(restoreFocus) {
    dialog.close();
    document.body.classList.remove('lb-teacher-open');
    syncButtons();
    if (restoreFocus) {
      const target = returnFocus?.isConnected ? returnFocus : opener?.isConnected ? opener : document.querySelector('[id^="field-"]');
      target?.focus({ preventScroll: true });
    }
  }
  function open(key, button) {
    opener = button;
    returnFocus = document.activeElement;
    draw(key);
    document.body.classList.add('lb-teacher-open');
    if (!dialog.open) dialog.show();
    syncButtons();
    dialog.querySelector('.lb-teacher-close').focus({ preventScroll: true });
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && dialog.open && !document.querySelector('dialog:modal')) { event.preventDefault(); close(true); }
  });
  // If a native close action occurs, clear the reserved layout too.
  dialog.addEventListener('close', () => { document.body.classList.remove('lb-teacher-open'); syncButtons(); });
  return {
    open,
    follow(key, input) {
      if (!dialog.open) return;
      returnFocus = input || returnFocus;
      if (key !== currentKey) draw(key);
      if (input && matchMedia('(max-width: 700px)').matches) input.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    },
    refresh(step) {
      if (dialog.open) draw((step.fields || []).find(field => field.id === currentKey)?.id || step.fields?.[0]?.id || (step.kind === 'lesson' ? 'introduction' : currentKey));
      syncButtons();
    },
    close: () => close(false)
  };
}
