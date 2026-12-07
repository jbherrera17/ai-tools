import { readFileSync } from 'node:fs';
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

test('questions use verified source passages or clearly identified session setup', () => {
  for (const field of book.session.steps.flatMap(step => step.fields || [])) {
    if (field.id === 'name') assert.ok(field.guidance.editorialNote);
    else assert.equal(field.guidance.author, field.guidance.quote.text);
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
  assert.ok(markdown.includes('Napoleon Hill'));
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


test('every source quotation matches its cited PDF page after line-wrap normalization', () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/think-and-grow-rich-desire-pages.json', import.meta.url), 'utf8'));
  const normalize = value => value.replace(/\s+/g, ' ').trim();
  for (const quote of book.session.source.document.passages) {
    assert.ok(normalize(fixture.pages[quote.pdfPage]).includes(normalize(quote.text)), quote.id);
    assert.ok(quote.printedPage > 0);
  }
  assert.equal(book.session.source.document.url, fixture.url);
  const state = complete();
  const markdown = sessionMarkdown(book, state);
  assert.ok(markdown.includes('> First. Fix in your mind'));
  assert.ok(markdown.includes('#page=35'));
  assert.ok(!markdown.includes('Author-inspired passages are literary interpretations'));
  assert.ok(sessionReportHtml(book, state).includes('lb-report-source-quote'));
});
