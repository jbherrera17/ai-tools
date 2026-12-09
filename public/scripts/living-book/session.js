/** Pure session helpers, shared by the browser UI and Node tests. */
export const blankSession = book => ({ version: book.version, bookId: book.id, sessionId: book.session.id, step: 0, completed: false, answer: null, fields: {} });
export const storageKey = book => `living-book:${book.id}:${book.session.id}:v${book.version}${book.previewDraftId ? `:preview:${book.previewDraftId}` : ''}`;
export const localDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
export function validateStep(book, state, index, today = localDate()) {
  const errors = {};
  for (const field of book.session.steps[index]?.fields || []) {
    const value = (state.fields[field.id] || '').trim();
    if (field.required && !value) errors[field.id] = 'Add a response to continue.';
    else if (field.type === 'date' && value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) !== value || value < today)) errors[field.id] = 'Choose today or a future date.';
    else if (value.length > (field.max || 100)) errors[field.id] = 'Please shorten your response.';
  }
  return errors;
}
export function restoreSession(book, raw) {
  const fresh = blankSession(book);
  try {
    const saved = JSON.parse(raw);
    if (saved?.version !== book.version || saved.bookId !== book.id || saved.sessionId !== book.session.id) return fresh;
    for (const field of book.session.steps.flatMap(step => step.fields || [])) {
      if (typeof saved.fields?.[field.id] === 'string') fresh.fields[field.id] = saved.fields[field.id].slice(0, field.max || 100);
    }
    fresh.answer = Number.isInteger(saved.answer) && book.session.question.options[saved.answer] ? saved.answer : null;
    fresh.step = Number.isInteger(saved.step) ? Math.max(0, Math.min(saved.step, book.session.steps.length - 1)) : 0;
    // Invalid or edited storage must never bypass required earlier steps.
    for (let i = 0; i < fresh.step; i++) if (Object.keys(validateStep(book, fresh, i, '0000-01-01')).length) { fresh.step = i; break; }
    fresh.completed = saved.completed === true && book.session.steps.every((_, i) => !Object.keys(validateStep(book, fresh, i, '0000-01-01')).length);
    return fresh;
  } catch { return fresh; }
}
export function sessionSummary(book, state) {
  const f = state.fields;
  return `${book.title} — ${book.session.title}\nThe Living Book\n\n${f.name ? `Prepared for ${f.name}\n\n` : ''}MY DEFINITE AIM\n${f.goal || ''}\n\nWHY IT MATTERS\n${f.why || ''}\n\nWHAT I WILL GIVE\n${f.contribution || ''}\n\nTARGET DATE\n${f.targetDate || ''}\n\nMY NEXT ACTION\n${f.action || ''}\n\nWHEN AND WHERE\n${f.cue || ''}\n\nREFLECTION\n${f.reflection || ''}\n\nTAKEAWAY\n${book.session.takeaway}\n\nSOURCE NOTE\n${book.session.source.reference}\n${book.session.source.note}\n\nAn educational reflection, not a guarantee of results.\n`;
}
