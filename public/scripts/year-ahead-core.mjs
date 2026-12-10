export const STORAGE_KEY = 'synergi-year-ahead:v1';
export const MAX_COMMITMENTS = 3;
export const PRIVATE_STEPS = [
  {
    phase: 'Align', verb: 'Experience', title: 'What actually happened?',
    intro: 'Start with what you can observe. Use your calendar, results, or feedback to jog your memory before you explain the year.',
    fields: [
      ['work', 'At work', 'Recall key decisions, outcomes, team or client feedback, and where results differed from expectations.'],
      ['life', 'Outside work', 'Recall significant moments in your health, relationships, finances, community, rest, or other areas that matter to you.'],
    ],
  },
  {
    phase: 'Align', verb: 'Understand', title: 'What pattern do you see?',
    intro: 'Move from individual events to a possible explanation. Keep more than one explanation in play if you need to.',
    fields: [
      ['patterns', 'Patterns across work and life', 'What repeatedly gave you energy, drained it, or brought out your best work? What might explain that?'],
      ['costs', 'The cost of the wins', 'What made your successes possible? What did you, your team, or the people close to you give up?'],
    ],
  },
  {
    phase: 'Align', verb: 'Judge', title: 'Does your explanation hold up?',
    intro: 'Test your interpretation against at least one concrete example. Look for something that could prove you wrong.',
    fields: [
      ['evidence', 'Evidence for and against', 'What supports your explanation? What doesn’t fit? Is there another plausible explanation?'],
      ['lessons', 'What you’re ready to conclude', 'Name one lesson you trust and one thing you still need to learn.'],
    ],
  },
  {
    phase: 'Strategize', verb: 'Evaluate', title: 'What is worth choosing?',
    intro: 'Compare two plausible paths, including doing less or running a small experiment. Consider who benefits and who bears the cost.',
    fields: [
      ['options', 'Options and tradeoffs', 'What would each path ask of your time, energy, team, or life outside work?'],
      ['protect', 'What needs protecting?', 'Name the commitments or limits that should hold even if an opportunity is attractive.'],
    ],
  },
  {
    phase: 'Strategize', verb: 'Decide', title: 'What will you commit to?',
    intro: 'Choose up to three priorities across work and life. You do not need a goal in every area. Some things just need protecting.',
    fields: [
      ['priorities', 'Your work and life priorities', 'What will get your attention, and why? For a personal priority, what first action will make it real?'],
      ['stop', 'What will you stop, delegate, or defer?', 'Free real capacity. Name the activity and what you’ll do about it.'],
    ],
  },
];

export const COMMITMENT_FIELDS = [
  ['outcome', 'Work outcome', 'What will be different in 90 days?'],
  ['measure', 'Sign of progress', 'How will we know this is working?'],
  ['action', 'First action', 'What will happen this week?'],
  ['owner', 'Owner', 'Who will move this forward?'],
  ['fallback', 'If–then plan', 'If this obstacle shows up, what will we do?'],
];

const text = value => typeof value === 'string' ? value : '';
const maxStep = PRIVATE_STEPS.length + 1;
export const blankCommitment = () => Object.fromEntries(COMMITMENT_FIELDS.map(([key]) => [key, '']));

export function newDraft(year = new Date().getFullYear()) {
  return { year: String(year), step: 0, notes: {}, work: { start: '', review: '', cadence: '', commitments: [blankCommitment()] }, checkIn: '' };
}

export function readDraft(serialized, year) {
  const draft = newDraft(year);
  try {
    const data = JSON.parse(serialized);
    if (!data || typeof data !== 'object') return draft;
    if (/^\d{4}$/.test(text(data.year))) draft.year = data.year;
    if (Number.isInteger(data.step)) draft.step = Math.max(0, Math.min(data.step, maxStep));
    for (const { fields } of PRIVATE_STEPS) {
      for (const [key] of fields) draft.notes[key] = text(data.notes?.[key]);
    }
    draft.checkIn = text(data.checkIn);
    const work = data.work;
    if (work && typeof work === 'object') {
      for (const key of ['start', 'review', 'cadence']) draft.work[key] = text(work[key]);
      if (Array.isArray(work.commitments) && work.commitments.length) {
        draft.work.commitments = work.commitments.slice(0, MAX_COMMITMENTS).map(item =>
          Object.fromEntries(COMMITMENT_FIELDS.map(([key]) => [key, text(item?.[key])]))
        );
      }
    }
  } catch { /* A damaged draft must not prevent the workbook opening. */ }
  return draft;
}

export function dateLabel(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const date = new Date(value + 'T12:00:00Z');
  if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== value) return '';
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
}

export function suggestedReview(start) {
  if (!dateLabel(start)) return '';
  const date = new Date(start + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + 90);
  return date.toISOString().slice(0, 10);
}

export function workPlanText(work) {
  // An explicit work-only allowlist. Never serialize the full draft into a share action.
  const list = work.commitments.filter(item => COMMITMENT_FIELDS.some(([key]) => item[key].trim()));
  if (!list.length) return '';
  const lines = ['# 90-day work plan', '', 'Synergi Year Ahead'];
  for (const [label, value] of [['Start', dateLabel(work.start)], ['90-day review', dateLabel(work.review)], ['Check-in cadence', work.cadence.trim()]]) {
    if (value) lines.push(label + ': ' + value);
  }
  for (const [index, item] of list.entries()) {
    lines.push('', '## Priority ' + (index + 1));
    for (const [key, label] of COMMITMENT_FIELDS) {
      if (item[key].trim()) lines.push(label + ': ' + item[key].trim());
    }
  }
  return lines.join('\n') + '\n';
}
