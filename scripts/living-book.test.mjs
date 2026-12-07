import test from 'node:test';
import assert from 'node:assert/strict';
import book from '../public/scripts/living-book/books/think-and-grow-rich.js';
import { blankSession, restoreSession, storageKey, validateStep, sessionSummary } from '../public/scripts/living-book/session.js';
import { sessionMarkdown, sessionReportHtml, reportSections } from '../public/scripts/living-book/report.js';

const complete = () => ({ ...blankSession(book), step: 3, completed: true, fields: {
  name: 'Alex', goal: 'Find three clients', why: 'Build an independent business', contribution: 'Two hours weekly',
  targetDate: '2099-12-01', action: 'Contact a former colleague', cue: 'Tomorrow after breakfast', reflection: 'I can start small.'
} });

test('required fields and real future dates gate a completed plan', () => {
  const state = blankSession(book);
  assert.deepEqual(Object.keys(validateStep(book, state, 1)), ['goal', 'why']);
  const filled = complete();
  assert.deepEqual(validateStep(book, filled, 2, '2026-12-05'), {});
  for (const date of ['2025-01-01', '2099-02-30', 'not-a-date']) {
    filled.fields.targetDate = date;
    assert.ok(validateStep(book, filled, 2, '2026-12-05').targetDate);
  }
});

test('resume keeps a completed session, and rejects corrupted or foreign storage', () => {
  const state = complete();
  assert.deepEqual(restoreSession(book, JSON.stringify(state)), state);
  for (const bad of ['{broken', 'null', '{}', JSON.stringify({ ...state, bookId: 'another-book' }), JSON.stringify({ ...state, version: 999 })]) {
    assert.deepEqual(restoreSession(book, bad), blankSession(book));
  }
});

test('tampered progress cannot skip personal aim or reflection', () => {
  const saved = { ...blankSession(book), step: 999, completed: true, answer: 999 };
  const restored = restoreSession(book, JSON.stringify(saved));
  assert.equal(restored.step, 1);
  assert.equal(restored.completed, false);
  assert.equal(restored.answer, null);
});

test('stored input is bounded and summaries retain all personal work', () => {
  const state = complete();
  state.fields.name = 'a'.repeat(300);
  assert.equal(restoreSession(book, JSON.stringify(state)).fields.name.length, 60);
  const summary = sessionSummary(book, complete());
  for (const value of Object.values(complete().fields)) assert.ok(summary.includes(value));
  assert.ok(summary.includes(book.session.source.note));
});

test('the engine isolates another book without Hill-specific state logic', () => {
  const second = { ...book, id: 'another-book', title: 'Another Book', session: { ...book.session, id: 'a-new-idea' } };
  assert.notEqual(storageKey(second), storageKey(book));
  const state = { ...blankSession(second), fields: { goal: 'Practice an idea', why: 'Learn something' } };
  assert.deepEqual(validateStep(second, state, 1), {});
  assert.deepEqual(restoreSession(second, JSON.stringify(state)), state);
  assert.ok(sessionSummary(second, state).startsWith('Another Book'));
});

test('every question carries Hill rationale and a contemporary teaching translation', () => {
  for (const field of book.session.steps.flatMap(step => step.fields || [])) {
    assert.ok(field.guidance.author.length > 40, field.id);
    assert.ok(field.guidance.teacher.length > 40, field.id);
  }
  assert.ok(book.session.question.guidance.author);
});

test('Markdown and print include the same teaching, answers, and source boundaries', () => {
  const state = complete();
  const markdown = sessionMarkdown(book, state, '2026-12-07');
  const html = sessionReportHtml(book, state, '2026-12-07');
  assert.equal(reportSections(book, state).length, book.session.steps.length);
  for (const value of Object.values(state.fields)) {
    assert.ok(markdown.replace(/\\([^\s])/g, '$1').includes(value), value);
    assert.ok(html.includes(value), value);
  }
  assert.ok(markdown.includes('Hill-inspired rationale'));
  assert.ok(html.includes('WHY THIS SECTION'));
  assert.ok(html.includes('synergi-logo.png'));
  assert.ok(html.includes(book.session.source.note));
});

test('exports render reader content literally and do not turn it into HTML or Markdown structure', () => {
  const state = complete();
  state.fields.goal = '<script>alert(1)</script>\n# A forged section\n[link](https://example.com)';
  const html = sessionReportHtml(book, state);
  const markdown = sessionMarkdown(book, state);
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(markdown.includes('\\# A forged section'));
  assert.ok(markdown.includes('\\[link\\]\\('));
});
