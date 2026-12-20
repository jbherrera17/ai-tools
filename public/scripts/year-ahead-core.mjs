export const STORAGE_KEY = 'synergi-year-ahead:v1';
export const MAX_COMMITMENTS = 3;
export const ROLES = {
  executive: {
    label: 'Executive or owner',
    prompts: {
      Experience: 'Which company results, resource decisions, or client outcomes differed most from what you expected?',
      Understand: 'Which results depended on you personally? What might that tell you about how decisions move through the business?',
      Judge: 'Which operating data or feedback from your team supports your explanation? What would point to a different cause?',
      Evaluate: 'Which choice would best use the business’s cash, time, and leadership attention? What would it ask of your team?',
      Decide: 'Which year-end outcome matters most to the business, and which decisions genuinely need to stay with you?',
      Act: 'What can someone else own? Name the decisions they can make, when to escalate, and what you’ll review together.',
    },
  },
  director: {
    label: 'Director',
    prompts: {
      Experience: 'Which department outcomes or cross-team handoffs differed most from expectations?',
      Understand: 'Where do priorities, incentives, or dependencies between teams seem to be driving the result?',
      Judge: 'What do partner-team feedback and shared metrics confirm? Where does another team see it differently?',
      Evaluate: 'Which option needs cross-team agreement, a budget decision, or executive sponsorship?',
      Decide: 'Which department outcome would contribute most to the wider strategy? What will you need from other teams?',
      Act: 'Name the teams whose cooperation matters, who can commit for each, and when you’ll check those dependencies.',
    },
  },
  manager: {
    label: 'Manager',
    prompts: {
      Experience: 'What changed in your team’s delivery, workload, or development? Where did results differ from your expectations?',
      Understand: 'Does a recurring problem look like a process, capacity, or coaching issue? What pattern makes you think so?',
      Judge: 'What do delivery records and conversations with team members support? Where do they tell a different story?',
      Evaluate: 'What can your team change without taking on unsustainable work? What needs approval from your manager?',
      Decide: 'What result can your team own by year-end? Where will you need support to keep that commitment?',
      Act: 'Make team ownership and capacity explicit. Who needs coaching, and what should you escalate?',
    },
  },
  contributor: {
    label: 'Individual contributor',
    prompts: {
      Experience: 'Which deliverables, contributions, or feedback best show where your work made a difference?',
      Understand: 'What conditions helped you do your best work? Which recurring dependencies slowed you down?',
      Judge: 'Which outcomes or feedback show your contribution? What might be explained by things outside your control?',
      Evaluate: 'Which option can you try directly, and which needs a manager’s support or a partner’s agreement?',
      Decide: 'What year-end contribution can you own or influence? What support or skill would make it possible?',
      Act: 'Name one action you can take yourself and any agreement, feedback, or support you need to move forward.',
    },
  },
};

export const isRole = value => typeof value === 'string' && Object.hasOwn(ROLES, value);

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
    intro: 'Decide what you want to be true by the end of next year. Choose up to three priorities across work and life. The first 90 days will move you toward those outcomes.',
    fields: [
      ['priorities', 'Private priorities and reasoning', 'What will get your attention, and why? Keep any work or life context that you don’t want to share here.'],
      ['lifeOutcome', 'Personal year-end outcome', 'What do you want to be true outside work by year-end? What first action will make it real?'],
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
const schemaVersion = 2;
const maxStep = PRIVATE_STEPS.length + 2;
export const blankCommitment = () => Object.fromEntries(COMMITMENT_FIELDS.map(([key]) => [key, '']));

export function newDraft(year = new Date().getFullYear()) {
  return {
    version: schemaVersion, year: String(year), step: 0, role: '', authority: '', notes: {}, checkIn: '',
    work: { annualOutcome: '', start: '', review: '', cadence: '', commitments: [blankCommitment()] },
  };
}

export function readDraft(serialized, year) {
  const draft = newDraft(year);
  try {
    const data = JSON.parse(serialized);
    if (!data || typeof data !== 'object') return draft;
    if (/^\d{4}$/.test(text(data.year))) draft.year = data.year;
    if (isRole(data.role)) draft.role = data.role;
    draft.authority = text(data.authority);
    if (Number.isInteger(data.step)) {
      // The role intake was inserted before Experience. Existing drafts keep their place.
      const step = data.version === undefined ? Math.min(data.step, maxStep - 1) + 1 : data.step;
      draft.step = Math.max(0, Math.min(step, maxStep));
    }
    for (const { fields } of PRIVATE_STEPS) {
      for (const [key] of fields) draft.notes[key] = text(data.notes?.[key]);
    }
    draft.checkIn = text(data.checkIn);
    const work = data.work;
    if (work && typeof work === 'object') {
      for (const key of ['annualOutcome', 'start', 'review', 'cadence']) draft.work[key] = text(work[key]);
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

export function workPlanSections(work) {
  // Select only the fields approved for sharing. Private draft fields never enter this model.
  return {
    annualOutcome: work.annualOutcome.trim(),
    schedule: [
      ['Start', dateLabel(work.start)],
      ['90-day review', dateLabel(work.review)],
      ['Check-in cadence', work.cadence.trim()],
    ].filter(([, value]) => value),
    priorities: work.commitments.map(item =>
      COMMITMENT_FIELDS.map(([key, label]) => [label, item[key].trim()]).filter(([, value]) => value)
    ).filter(fields => fields.length),
  };
}

export function workPlanText(work) {
  const { annualOutcome, schedule, priorities } = workPlanSections(work);
  if (!priorities.length) return '';
  const lines = ['# 90-day work plan', '', 'Synergi Year Ahead'];
  if (annualOutcome) lines.push('Year-end work outcome: ' + annualOutcome);
  for (const [label, value] of schedule) lines.push(label + ': ' + value);
  for (const [index, fields] of priorities.entries()) {
    lines.push('', '## Priority ' + (index + 1));
    for (const [label, value] of fields) lines.push(label + ': ' + value);
  }
  return lines.join('\n') + '\n';
}
