import { source, passage } from './think-and-grow-rich-source.js';
import additionalSessions from './think-and-grow-rich-sessions.js';
import { preface } from './think-and-grow-rich-preface.js';
/** Book-specific content lives here; the session engine has no Hill-specific logic. */
const book = {
  id: 'think-and-grow-rich', version: 1,
  title: 'Think and Grow Rich', author: 'Napoleon Hill', year: '1937',
  subtitle: 'Timeless ideas. A personal conversation. A practical next step.',
  coverLines: ['THINK', 'AND GROW', 'RICH'],
  description: 'A book about achievement becomes a space to understand what you want—and begin working toward it.',
  introduction: {
    eyebrow: 'A CLASSIC, BROUGHT INTO YOUR LIFE',
    summary: 'An invitation to turn an idea into a definite aim—and take the first practical step toward it.',
    origin: 'In his preface, Hill traces this book to a challenge from Andrew Carnegie: explore how people turn ambition into achievement. He invites readers to discover the ideas through their own experience.',
    prefaceTitle: 'Author’s Preface',
    invitation: 'Read with a purpose of your own.',
    invitationText: 'Bring something you want to create, change, or understand. Read closely, ask questions, and see what the ideas ask of you.',
    context: 'The preface reaches beyond the pursuit of money to the reader’s hopes, livelihood, and freedom. This Living Book begins with Desire: a chance to name what matters to you and decide how to begin.',
    sourceLabel: 'Author’s Preface · printed pp. 10–15',
    sourceUrl: source.url + '#page=14'
  },
  preface,
  principles: ['Desire', 'Faith', 'Autosuggestion', 'Specialized Knowledge', 'Imagination', 'Organized Planning', 'Decision', 'Persistence', 'Power of the Mastermind', 'Sex Transmutation', 'The Subconscious Mind', 'The Brain', 'The Sixth Sense'],
  session: {
    id: 'desire', title: 'Desire', number: '01', duration: '10–15 minutes',
    headline: 'The Starting Point of All Achievement',
    description: 'The First Step toward Riches',
    takeaway: 'A clear desire becomes useful when you connect it to a plan and begin.',
    teachingLabels: { author: 'Napoleon Hill · from the book', teacher: 'Learning Expert · optional modern interpretation' },
    voices: [
      { id: 'author', name: 'Napoleon Hill', label: 'Direct quotations · Desire · 1937 text', initials: 'NH', quoteIds: ['desire-method', 'desire-wishing'], paragraphs: [passage('desire-method').text, passage('desire-wishing').text] },
      { id: 'expert', name: 'Learning Expert', label: 'A modern, practical perspective', initials: 'LE', paragraphs: [
        'Treat Desire as a practice in clarity. Name an outcome you can recognize, explain why it matters to you, and choose a small action within your control. Motivation can help you start; a concrete plan helps you follow through.',
        'You do not need absolute certainty or constant enthusiasm. Start with a manageable experiment and review what happens. Hill’s philosophy offers a lens for reflection, not a guarantee of wealth or a scientific law.'
      ] }
    ],
    source: {
      title: 'Desire — The Starting Point of All Achievement',
      reference: 'Napoleon Hill · Think and Grow Rich · 1937 text, 2007 digital reproduction',
      note: 'Quotations are checked against the 2007 free digital eBook reproduction of the 1937 text. Wording, punctuation, and capitalization are preserved; line wrapping is normalized. Printed page numbers and PDF page links refer to that reproduction. Questions and modern explanations are added by The Living Book.',
      points: ['Define specifically what you want to achieve.', 'Consider what effort or value you will give in return.', 'Choose a target date.', 'Make a plan and begin.', 'Write a clear statement of your aim and plan.', 'Revisit that statement regularly.'],
      adaptation: 'Hill presents these steps in the context of a financial aim. This session adapts them to career, creative, and personal goals. The action cue and reflection exercises are modern additions.',
    },
    question: { prompt: 'What turns a wish into a useful starting point?', options: [
      { text: 'Waiting until I feel completely confident.', correct: false, feedback: 'Confidence can grow through action. Try the answer that connects your aim to a plan.' },
      { text: 'A specific aim, a reason, and an action I can take.', correct: true, feedback: 'Exactly. Clarity gives your effort a direction. Now let’s make it personal.' },
      { text: 'Wanting the outcome intensely enough to guarantee it.', correct: false, feedback: 'Intensity cannot guarantee an outcome. Focus on what you can clarify and do.' }
    ] },
    steps: [
      { id: 'learn', nav: 'Understand', title: 'An idea worth making your own.', intro: 'Read Hill’s words. Open the Learning Expert when you want a contemporary interpretation.', kind: 'lesson' },
      { id: 'connect', nav: 'Make it personal', title: 'What do you really want?', intro: 'Choose one aim for this session. It can be modest. It only needs to matter to you.', kind: 'fields', fields: [
        { id: 'name', label: 'What should we call you?', placeholder: 'First name (optional)', type: 'text', max: 60 },
        { id: 'goal', label: 'My definite aim', placeholder: 'e.g. Find my first three consulting clients', type: 'textarea', required: true, max: 600, hint: 'Describe an outcome you could recognize when it happens.' },
        { id: 'why', label: 'Why this matters to me', placeholder: 'What would achieving this make possible?', type: 'textarea', required: true, max: 800 }
      ] },
      { id: 'plan', nav: 'Put it into practice', title: 'Give your desire a direction.', intro: 'Build a plan around effort you control. You can revise it as you learn.', kind: 'fields', fields: [
        { id: 'contribution', label: 'What I am willing to give', placeholder: 'e.g. Two focused hours each week to talk with potential clients', type: 'textarea', required: true, max: 800, hint: 'Think time, practice, service, or effort—not a sacrifice you cannot afford.' },
        { id: 'targetDate', label: 'My target date', type: 'date', required: true, hint: 'A planning milestone, not a promise. Choose today or a future date.' },
        { id: 'action', label: 'One action I can take in the next 48 hours', placeholder: 'e.g. Write to one former colleague and ask about their current challenges', type: 'textarea', required: true, max: 800 },
        { id: 'cue', label: 'When and where I will start', placeholder: 'e.g. Tomorrow, after breakfast, at my desk', type: 'text', required: true, max: 300 }
      ] },
      { id: 'reflect', nav: 'Reflect & take it with you', title: 'Make this the beginning.', intro: 'Read your aim, notice what changed, and take your next step into the world.', kind: 'reflection', fields: [
        { id: 'reflection', label: 'What feels clearer now?', placeholder: 'An insight, a doubt you want to explore, or something you want to remember…', type: 'textarea', required: true, max: 1600 }
      ] }
    ]
  }
};


// The teaching belongs beside the question, so every book can supply both voices.
const guidance = {
  name: {
    teacher: 'A first name makes this feel more personal. You can also leave it blank; the work is yours either way.'
  },
  goal: {
    teacher: 'Choose one outcome you could recognize in real life. “Build my business” is broad; “find my first three consulting clients” gives you something concrete to plan around.'
  },
  why: {
    teacher: 'Name what this would make possible for you: independence, service, time with family, or the satisfaction of creating something worthwhile. Your reason can be simple and personal.'
  },
  contribution: {
    teacher: 'Choose a realistic commitment you control, such as two hours of practice each week or one useful conversation a day. Protect your health and essential responsibilities as you make that commitment.'
  },
  targetDate: {
    teacher: 'Pick a target date that fits the work and your circumstances. It is a planning milestone, not a verdict on your worth. You can revise it when experience gives you better information.'
  },
  action: {
    teacher: 'Choose something small enough to do within 48 hours. Send one message, draft one paragraph, or book one conversation. Describe an action, rather than the result you hope it produces.'
  },
  cue: {
    teacher: 'Attach your first action to a moment and a place you already know: “After breakfast tomorrow, at my desk.” This is a modern planning exercise inspired by Hill’s practice of revisiting a written aim.'
  },
  reflection: {
    teacher: 'Notice one thing that is clearer and one thing you may still need to learn. You do not need to feel transformed. A more workable next step is meaningful progress.'
  }
};
for (const step of book.session.steps) {
  for (const field of step.fields || []) field.guidance = guidance[field.id];
}
book.session.question.guidance = {
  teacher: 'There is no magic threshold of motivation. Look for the answer that brings together a clear aim and an action you can control.'
};
const fieldPassages = {
  goal: 'desire-first', why: 'desire-to-be-and-do', contribution: 'desire-second',
  targetDate: 'desire-third', action: 'desire-fourth', cue: 'desire-sixth', reflection: 'desire-fifth'
};
for (const step of book.session.steps) for (const field of step.fields || []) {
  if (fieldPassages[field.id]) {
    field.guidance.quote = passage(fieldPassages[field.id]);
    field.guidance.author = field.guidance.quote.text;
  } else field.guidance.editorialNote = 'Optional session setup · not part of Hill’s text.';
}
book.session.question.guidance.quote = passage('desire-wishing');
book.session.question.guidance.author = passage('desire-wishing').text;
book.session.source.document = source;
book.session.takeaway = passage('desire-fourth').text;
book.sessions = [book.session, ...additionalSessions];
export default book;
