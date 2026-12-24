import { STORAGE_KEY, MAX_COMMITMENTS, ROLES, PRIVATE_STEPS, COMMITMENT_FIELDS, blankCommitment, newDraft, readDraft, suggestedReview, workPlanText } from './year-ahead-core.mjs';
import { mayaExample } from './year-ahead-example.mjs';
import { workPlanReport } from './year-ahead-report.mjs';

const byId = id => document.getElementById(id);
const panel = byId('yaPanel');
const stages = [
  { phase: 'Align', verb: 'Role & scope', title: 'What role are you planning from?', intro: 'Choose the role you’re planning from today. If you wear several hats, pick the one this plan is for. Your choice changes the work prompts, and you can change it anytime.' },
  ...PRIVATE_STEPS,
  { phase: 'Execute', verb: 'Act', title: 'Build your first 90 days', intro: 'Choose up to three work commitments that move you toward your year-end outcome. Start with what you can do or test in 90 days. Nothing from your private review is copied here.' },
  { phase: 'Execute', verb: 'Plan preview', title: 'Review your work plan', intro: 'Only what appears in this preview will be copied or downloaded. Double-check it before sharing.' },
];
const planStep = PRIVATE_STEPS.length + 1;
const decideStep = planStep - 1;
const previewStep = planStep + 1;
let draft = newDraft();
let personalDraft = null;
let canSave = true;
try { draft = readDraft(localStorage.getItem(STORAGE_KEY)); } catch { canSave = false; }

function make(tag, className = '', value = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value) node.textContent = value;
  return node;
}

function save() {
  if (personalDraft) return;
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

function field(key, label, hint, value, update, type = 'textarea', options = []) {
  const node = make('div', 'ya-field');
  const name = make('label', 'label', label);
  name.htmlFor = key;
  const tag = type === 'textarea' || type === 'select' ? type : 'input';
  const input = make(tag, tag);
  input.id = key;
  if (tag === 'input') input.type = type;
  for (const [value, label] of options) {
    const option = make('option', '', label);
    option.value = value;
    input.append(option);
  }
  if (type === 'number') { input.min = '1000'; input.max = '9999'; }
  input.value = value;
  if (personalDraft) {
    if (tag === 'select') input.disabled = true;
    else input.readOnly = true;
  }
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

function go(step, fieldId) {
  draft.step = Math.max(0, Math.min(step, previewStep));
  save();
  render(!fieldId);
  if (fieldId) byId(fieldId).focus();
}

function render(focus = false) {
  const index = draft.step;
  const stage = stages[index];
  const showingExample = personalDraft !== null;
  byId('yaTryExample').hidden = showingExample;
  byId('yaExample').hidden = !showingExample;
  byId('yaPrivacy').hidden = showingExample;
  byId('yaReset').disabled = showingExample;
  byId('yaSamplePlan').disabled = index === previewStep;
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
  byId('yaStepCount').textContent = index === previewStep ? 'Plan preview' : index === 0 ? 'Getting started' : 'Step ' + index + ' of ' + planStep;
  const heading = make('h2', 'text-h1', stage.title);
  heading.id = 'yaHeading';
  heading.tabIndex = -1;
  const badge = make('span', 'ya-step-tag text-eyebrow', stage.phase + ' / ' + stage.verb);
  panel.replaceChildren(badge, heading, make('p', 'ya-intro', stage.intro));

  const role = ROLES[draft.role];
  if (role?.prompts[stage.verb]) {
    const guide = make('aside', 'ya-context');
    guide.append(
      make('p', 'text-eyebrow', (showingExample ? 'Maya’s role · ' : 'For your role · ') + role.label),
      make('p', 'text-body-sm', role.prompts[stage.verb])
    );
    panel.append(guide);
  }

  if (draft.authority.trim() && ['Evaluate', 'Decide', 'Act'].includes(stage.verb)) {
    const scope = make('details', 'ya-scope');
    scope.append(
      make('summary', 'text-body-sm', 'Revisit your decision authority · private'),
      make('p', 'text-body-sm', draft.authority)
    );
    panel.append(scope);
  }

  if (index === 0) {
    renderIntake();
  } else if (index < planStep) {
    for (const [key, label, hint] of stage.fields) {
      panel.append(field(key, label, hint, draft.notes[key] || '', value => { draft.notes[key] = value; }));
    }
    if (index === decideStep) renderAnnualOutcome();
  } else if (index === planStep) {
    renderPlanFields();
  } else {
    renderPreview();
  }

  const back = byId('yaBack');
  back.hidden = index === 0;
  back.textContent = index === previewStep ? (showingExample ? 'Back to Maya’s plan' : 'Edit work plan') : 'Back';
  const next = byId('yaNext');
  next.hidden = index === previewStep;
  next.textContent = index === planStep ? 'Preview work plan' : 'Continue';
  if (focus) {
    heading.focus({ preventScroll: true });
    document.querySelector('.ya-workspace').scrollIntoView({ block: 'start' });
  }
}

function renderIntake() {
  panel.append(
    field('yaRole', 'Leadership role', '', draft.role, value => { draft.role = value; }, 'select',
      [['', 'Choose a role or use general prompts'], ...Object.entries(ROLES).map(([key, role]) => [key, role.label])]),
    field('yaAuthority', 'What can you decide directly, and where do you need buy-in?',
      'Consider decisions about people, priorities, spending, or process. This note is private and not exported.',
      draft.authority, value => { draft.authority = value; }),
    field('yaYear', 'Year you’re reviewing', '', draft.year, value => { draft.year = value; }, 'number')
  );
}

function renderAnnualOutcome() {
  const section = make('section', 'ya-commitment ya-annual');
  section.append(
    make('h3', 'text-h3', 'What your team can see'),
    field('yaAnnualOutcome', 'Year-end work outcome',
      'What result would tell you the year was a success? This field appears in the shareable plan. Leave it blank if you want to share only the first 90 days.',
      draft.work.annualOutcome, value => { draft.work.annualOutcome = value; }, 'text')
  );
  panel.append(section);
}

function renderPlanFields() {
  const work = draft.work;
  const annual = make('section', 'ya-context');
  annual.append(
    make('h3', 'text-eyebrow', 'Year-end work outcome'),
    make('p', 'text-body-sm', work.annualOutcome.trim() || 'No year-end work outcome added yet.')
  );
  if (!personalDraft) {
    annual.append(button(work.annualOutcome.trim() ? 'Edit year-end outcome' : 'Add year-end outcome', 'ghost', () => go(decideStep, 'yaAnnualOutcome')));
  }
  panel.append(annual);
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
    if (!personalDraft && work.commitments.length > 1) {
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
  if (!personalDraft && work.commitments.length < MAX_COMMITMENTS) {
    panel.append(button('Add a work priority', 'secondary', () => {
      work.commitments.push(blankCommitment());
      save();
      render();
      byId('priority-' + (work.commitments.length - 1)).focus();
    }));
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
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
    const sample = personalDraft !== null;
    const work = structuredClone(draft.work);
    const filename = sample ? 'synergi-maya-90-day-work-plan' : 'synergi-90-day-work-plan';
    let pdf;
    function getPdf() {
      pdf ??= import('./year-ahead-pdf.mjs')
        .then(module => module.workPlanPdf(work, sample))
        .catch(error => { pdf = undefined; throw error; });
      return pdf;
    }
    tools.append(
      button('Download PDF', 'primary', async event => {
        const control = event.currentTarget;
        control.disabled = true;
        status.textContent = 'Preparing the Synergi PDF…';
        try {
          downloadBlob(await getPdf(), filename + '.pdf');
          status.textContent = 'PDF download started.';
        } catch {
          status.textContent = 'The PDF could not be prepared. Try again or download the HTML plan.';
        } finally {
          control.disabled = false;
        }
      }),
      button('Open PDF in browser', 'secondary', async event => {
        const control = event.currentTarget;
        const tab = window.open('about:blank', '_blank');
        if (!tab) {
          status.textContent = 'Your browser blocked the new tab. Download the PDF or allow pop-ups to open it in a new tab.';
          return;
        }
        tab.opener = null;
        control.disabled = true;
        status.textContent = 'Preparing the Synergi PDF…';
        try {
          const blob = await getPdf();
          if (tab.closed) {
            status.textContent = 'The PDF tab was closed.';
          } else {
            tab.location.replace(URL.createObjectURL(blob));
            status.textContent = 'PDF opened in a new tab.';
          }
        } catch {
          tab.close();
          status.textContent = 'The PDF could not be opened. Try again or download the HTML plan.';
        } finally {
          control.disabled = false;
        }
      }),
      button('Copy work plan', 'ghost', async () => {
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
      button('Download HTML', 'ghost', async event => {
        const download = event.currentTarget;
        download.disabled = true;
        status.textContent = 'Preparing the Synergi document…';
        try {
          const report = await workPlanReport(work, sample);
          downloadBlob(new Blob([report], { type: 'text/html;charset=utf-8' }), filename + '.html');
          status.textContent = 'Synergi work plan download started.';
        } catch {
          status.textContent = 'The branded download could not be prepared. Try again or copy the work plan.';
        } finally {
          download.disabled = false;
        }
      })
    );
    panel.append(preview, tools, status);
  } else {
    panel.append(make('p', 'ya-preview', 'Add a work priority to create a shareable plan.'));
  }
  if (personalDraft) return;
  const checkIn = make('section', 'ya-checkin');
  checkIn.append(
    make('h3', 'text-h3', 'At your 90-day review'),
    field('yaCheckIn', 'Private check-in notes', 'What happened, and what did it teach you? Is the year-end outcome still right? What will you keep, change, or test in the next 90 days? These notes are not exported.', draft.checkIn,
      value => { draft.checkIn = value; })
  );
  panel.append(checkIn);
}

byId('yaTryExample').addEventListener('click', () => {
  if (personalDraft) return;
  personalDraft = draft;
  draft = mayaExample();
  render(true);
});

byId('yaSamplePlan').addEventListener('click', () => go(previewStep));
byId('yaExitExample').addEventListener('click', () => {
  if (!personalDraft) return;
  draft = personalDraft;
  personalDraft = null;
  if (canSave) {
    try { draft = readDraft(localStorage.getItem(STORAGE_KEY)); } catch { /* Keep the in-memory draft. */ }
  }
  render(true);
});

byId('yaBack').addEventListener('click', () => go(draft.step - 1));
byId('yaNext').addEventListener('click', () => go(draft.step + 1));
byId('yaReset').addEventListener('click', () => {
  if (personalDraft || !window.confirm('Permanently clear your private notes and work plan from this browser?')) return;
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
