import { STORAGE_KEY, MAX_COMMITMENTS, PRIVATE_STEPS, COMMITMENT_FIELDS, blankCommitment, newDraft, readDraft, suggestedReview, workPlanText } from './year-ahead-core.mjs';

const byId = id => document.getElementById(id);
const panel = byId('yaPanel');
const stages = [
  ...PRIVATE_STEPS,
  { phase: 'Execute', verb: 'Act', title: 'Build your first 90 days', intro: 'Write up to three work commitments your team can see. Nothing from your private review is copied here.' },
  { phase: 'Execute', verb: 'Plan preview', title: 'Review your work plan', intro: 'Only what appears in this preview will be copied or downloaded. Double-check it before sharing.' },
];
const planStep = PRIVATE_STEPS.length;
const previewStep = planStep + 1;
let draft = newDraft();
let canSave = true;
try { draft = readDraft(localStorage.getItem(STORAGE_KEY)); } catch { canSave = false; }

function make(tag, className = '', value = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value) node.textContent = value;
  return node;
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    canSave = true;
  } catch { canSave = false; }
  setSaveState(canSave ? 'Saved on this browser' : 'Browser storage unavailable. Keep this tab open to retain entries.');
}

function setSaveState(message) {
  const node = byId('yaSave');
  if (node.textContent !== message) node.textContent = message;
}

function button(label, variant, fn) {
  const node = make('button', 'btn btn-' + variant, label);
  node.type = 'button';
  node.addEventListener('click', fn);
  return node;
}

function field(key, label, hint, value, update, type = 'textarea') {
  const node = make('div', 'ya-field');
  const name = make('label', 'label', label);
  name.htmlFor = key;
  const input = make(type === 'textarea' ? 'textarea' : 'input', type === 'textarea' ? 'textarea' : 'input');
  input.id = key;
  if (type !== 'textarea') input.type = type;
  if (type === 'number') { input.min = '1000'; input.max = '9999'; }
  input.value = value;
  if (type === 'textarea' || type === 'text') input.maxLength = type === 'textarea' ? 8000 : 240;
  if (hint) {
    const help = make('p', 'text-caption ya-hint', hint);
    help.id = key + '-hint';
    input.setAttribute('aria-describedby', help.id);
    node.append(name, help, input);
  } else node.append(name, input);
  input.addEventListener('input', () => { update(input.value); save(); });
  return node;
}

function go(step) {
  draft.step = Math.max(0, Math.min(step, previewStep));
  save();
  render(true);
}

function render(focus = false) {
  const index = draft.step;
  const stage = stages[index];
  const steps = byId('yaSteps');
  steps.replaceChildren();
  let group;
  let lastPhase;
  for (const [i, item] of stages.entries()) {
    if (item.phase !== lastPhase) {
      lastPhase = item.phase;
      group = make('div', 'ya-nav-group');
      group.append(make('p', 'text-eyebrow', item.phase));
      steps.append(group);
    }
    const link = button(item.verb, 'ghost', () => go(i));
    if (i === index) link.setAttribute('aria-current', 'step');
    group.append(link);
  }
  byId('yaStepCount').textContent = index === previewStep ? 'Plan preview' : 'Step ' + (index + 1) + ' of 6';
  const heading = make('h2', 'text-h1', stage.title);
  heading.id = 'yaHeading';
  heading.tabIndex = -1;
  const badge = make('span', 'ya-step-tag text-eyebrow', stage.phase + ' / ' + stage.verb);
  panel.replaceChildren(badge, heading, make('p', 'ya-intro', stage.intro));

  if (index < planStep) {
    if (index === 0) panel.append(field('yaYear', 'Year you’re reviewing', '', draft.year, value => { draft.year = value; }, 'number'));
    for (const [key, label, hint] of stage.fields) {
      panel.append(field(key, label, hint, draft.notes[key] || '', value => { draft.notes[key] = value; }));
    }
  } else if (index === planStep) {
    renderPlanFields();
  } else {
    renderPreview();
  }

  const back = byId('yaBack');
  back.hidden = index === 0;
  back.textContent = index === previewStep ? 'Edit work plan' : 'Back';
  const next = byId('yaNext');
  next.hidden = index === previewStep;
  next.textContent = index === planStep ? 'Preview work plan' : 'Continue';
  if (focus) {
    heading.focus({ preventScroll: true });
    document.querySelector('.ya-workspace').scrollIntoView({ block: 'start' });
  }
}

function renderPlanFields() {
  const work = draft.work;
  const schedule = make('div', 'ya-fields-grid');
  schedule.append(
    field('yaStart', 'Plan start date', '', work.start, value => {
      const previousSuggestion = suggestedReview(work.start);
      work.start = value;
      if (!work.review || work.review === previousSuggestion) {
        work.review = suggestedReview(value);
        byId('yaReview').value = work.review;
      }
    }, 'date'),
    field('yaReview', '90-day review date', '', work.review, value => { work.review = value; }, 'date')
  );
  panel.append(schedule, field('yaCadence', 'Check-in cadence', 'For example, a 10-minute review each Friday.', work.cadence, value => { work.cadence = value; }, 'text'));
  for (const [index, item] of work.commitments.entries()) {
    const entry = make('fieldset', 'ya-commitment');
    const legend = make('legend', 'text-h3', 'Work priority ' + (index + 1));
    legend.tabIndex = -1;
    legend.id = 'priority-' + index;
    entry.append(legend);
    for (const [key, label, hint] of COMMITMENT_FIELDS) {
      entry.append(field('priority-' + index + '-' + key, label, hint, item[key], value => { item[key] = value; }, 'text'));
    }
    if (work.commitments.length > 1) {
      entry.append(button('Remove priority ' + (index + 1), 'ghost', () => {
        if (Object.values(item).some(value => value.trim()) && !window.confirm('Remove this work priority and its entries?')) return;
        work.commitments.splice(index, 1);
        save();
        render();
        byId('priority-' + Math.min(index, work.commitments.length - 1)).focus();
      }));
    }
    panel.append(entry);
  }
  if (work.commitments.length < MAX_COMMITMENTS) {
    panel.append(button('Add a work priority', 'secondary', () => {
      work.commitments.push(blankCommitment());
      save();
      render();
      byId('priority-' + (work.commitments.length - 1)).focus();
    }));
  }
}

function renderPreview() {
  const output = workPlanText(draft.work);
  if (output) {
    const preview = make('pre', 'ya-preview', output);
    preview.tabIndex = 0;
    preview.setAttribute('aria-label', 'Work-only plan export');
    const status = make('p', 'text-caption ya-share-status');
    status.setAttribute('role', 'status');
    const tools = make('div', 'ya-export');
    tools.append(
      button('Copy work plan', 'primary', async () => {
        try { await navigator.clipboard.writeText(output); status.textContent = 'Work plan copied.'; }
        catch {
          const selection = window.getSelection();
          const range = document.createRange();
          range.selectNodeContents(preview);
          selection.removeAllRanges();
          selection.addRange(range);
          status.textContent = 'Plan selected. Use your device’s copy command or download the file.';
        }
      }),
      button('Download work plan', 'secondary', () => {
        const url = URL.createObjectURL(new Blob([output], { type: 'text/markdown;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'synergi-90-day-work-plan.md';
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        status.textContent = 'Work plan download started.';
      })
    );
    panel.append(preview, tools, status);
  } else {
    panel.append(make('p', 'ya-preview', 'Add a work priority to create a shareable plan.'));
  }
  const checkIn = make('section', 'ya-checkin');
  checkIn.append(
    make('h3', 'text-h3', 'When you check in'),
    field('yaCheckIn', 'Private check-in notes', 'What happened? What did it teach you? What will you keep, change, or revisit? These notes are not exported.', draft.checkIn,
      value => { draft.checkIn = value; })
  );
  panel.append(checkIn);
}

byId('yaBack').addEventListener('click', () => go(draft.step - 1));
byId('yaNext').addEventListener('click', () => go(draft.step + 1));
byId('yaReset').addEventListener('click', () => {
  if (!window.confirm('Permanently clear your private notes and work plan from this browser?')) return;
  draft = newDraft();
  try {
    localStorage.removeItem(STORAGE_KEY);
    setSaveState('Draft cleared.');
  } catch { setSaveState('Session cleared. This browser did not allow stored data to be removed.'); }
  render(true);
});

byId('themeToggle').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch { /* Apply for this tab only. */ }
});
setSaveState(canSave ? 'Only on this device and browser' : 'Browser storage unavailable. Keep this tab open to retain entries.');
byId('yearAhead').hidden = false;
render();
