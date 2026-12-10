import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { newDraft, readDraft, dateLabel, suggestedReview, workPlanText } from '../public/scripts/year-ahead-core.mjs';

test('a persisted draft round-trips writing and restores its place', () => {
  const draft = newDraft(2026);
  draft.step = 3;
  draft.notes.life = 'Private';
  draft.work.commitments[0].outcome = 'Delivery target';
  const saved = readDraft(JSON.stringify(draft));
  assert.equal(saved.year, '2026');
  assert.equal(saved.step, 3);
  assert.equal(saved.notes.life, 'Private');
  assert.equal(saved.work.commitments[0].outcome, 'Delivery target');
});

test('invalid local data cannot prevent opening the workbook', () => {
  assert.deepEqual(readDraft('{broken', 2026), newDraft(2026));
  const draft = readDraft('{"year":0,"step":99,"notes":{"life":false},"work":{"commitments":[{},null,{},{}]}}', 2026);
  assert.equal(draft.step, 6);
  assert.equal(draft.year, '2026');
  assert.equal(draft.notes.life, '');
  assert.equal(draft.work.commitments.length, 3);
});

test('90-day review suggestions handle year boundaries and invalid dates', () => {
  assert.equal(suggestedReview('2026-12-15'), '2027-03-15');
  assert.equal(suggestedReview('2024-01-01'), '2024-03-31');
  assert.equal(suggestedReview('2026-02-30'), '');
  assert.equal(dateLabel('2027-03-15'), 'Mar 15, 2027');
});

test('export includes only allowed work-plan fields and omits empty items', () => {
  const draft = newDraft(2026);
  draft.notes.life = 'PRIVATE-REVIEW';
  draft.checkIn = 'PRIVATE-CHECKIN';
  assert.equal(workPlanText(draft.work), '');
  Object.assign(draft.work, { start: '2027-01-01', review: '2027-04-01', cadence: 'Friday', private: 'PRIVATE-WORK-PROPERTY' });
  draft.work.commitments.push({
    outcome: 'Tighten delivery', measure: 'Two-day turnaround', action: 'Map handoffs',
    owner: 'Team lead', fallback: 'If blocked, run a pilot', private: 'PRIVATE-COMMITMENT-PROPERTY',
  });
  const output = workPlanText(draft.work);
  for (const publicText of ['Jan 1, 2027', 'Apr 1, 2027', 'Friday', 'Tighten delivery', 'Two-day turnaround', 'Map handoffs', 'Team lead', 'run a pilot']) {
    assert.ok(output.includes(publicText), publicText);
  }
  assert.doesNotMatch(output, /PRIVATE-|Priority 2|2026/);
});

test('toolkit card and production rewrite point to the workbook', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.match(read('../public/index.html'), /<a href="\/year-ahead" class="app-card">[\s\S]*?<h3>Synergi Year Ahead<\/h3>/);
  assert.ok(JSON.parse(read('../vercel.json')).rewrites.some(r => r.source === '/year-ahead' && r.destination === '/year-ahead.html'));
  assert.doesNotMatch(read('../public/year-ahead.html'), /<script[^>]+https?:/);
});
