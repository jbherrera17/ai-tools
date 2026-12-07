/** Book-specific content lives here; the session engine has no Hill-specific logic. */
const book = {
  id: 'think-and-grow-rich', version: 1,
  title: 'Think and Grow Rich', author: 'Napoleon Hill', year: '1937',
  subtitle: 'Timeless ideas. A personal conversation. A practical next step.',
  coverLines: ['THINK', 'AND GROW', 'RICH'],
  description: 'A book about achievement becomes a space to understand what you want—and begin working toward it.',
  principles: ['Desire', 'Faith', 'Autosuggestion', 'Specialized Knowledge', 'Imagination', 'Organized Planning', 'Decision', 'Persistence', 'Power of the Mastermind', 'Sex Transmutation', 'The Subconscious Mind', 'The Brain', 'The Sixth Sense'],
  session: {
    id: 'desire', title: 'Desire', number: '01', duration: '10–15 minutes',
    headline: 'Give your ambition a definite shape.',
    description: 'Move from “I wish” to a clear aim, a reason that matters, and one action you can take.',
    takeaway: 'A clear desire becomes useful when you connect it to a plan and begin.',
    teachingLabels: { author: 'Hill-inspired rationale', teacher: 'Learning Expert · in today’s terms' },
    voices: [
      { id: 'author', name: 'Hill-inspired guide', label: 'A literary interpretation · not a quotation', initials: 'NH', paragraphs: [
        'Begin with a definite purpose. What is it that you desire, and what are you prepared to give in return? A wish may visit your mind and leave it unchanged. Give that wish a clear form, and you have something toward which you can direct your efforts.',
        'Set down your aim in writing. Choose a time toward which you will work, form a practical plan, and begin with the means available to you. Your first plan need not be your final plan. Return to your purpose, learn from your attempts, and adjust your course.'
      ] },
      { id: 'expert', name: 'Learning Expert', label: 'A modern, practical perspective', initials: 'LE', paragraphs: [
        'Treat Desire as a practice in clarity. Name an outcome you can recognize, explain why it matters to you, and choose a small action within your control. Motivation can help you start; a concrete plan helps you follow through.',
        'You do not need absolute certainty or constant enthusiasm. Start with a manageable experiment and review what happens. Hill’s philosophy offers a lens for reflection, not a guarantee of wealth or a scientific law.'
      ] }
    ],
    source: {
      title: 'Desire — The Starting Point of All Achievement',
      reference: 'Napoleon Hill · Think and Grow Rich · first published 1937',
      note: 'This demo uses original editorial summaries and an imagined teaching voice. It does not reproduce an edition of the book or present generated prose as Hill’s actual words. Chapter numbering varies by edition.',
      points: ['Define specifically what you want to achieve.', 'Consider what effort or value you will give in return.', 'Choose a target date.', 'Make a plan and begin.', 'Write a clear statement of your aim and plan.', 'Revisit that statement regularly.'],
      adaptation: 'Hill presents these steps in the context of a financial aim. This session adapts them to career, creative, and personal goals. The action cue and reflection exercises are modern additions.',
    },
    question: { prompt: 'What turns a wish into a useful starting point?', options: [
      { text: 'Waiting until I feel completely confident.', correct: false, feedback: 'Confidence can grow through action. Try the answer that connects your aim to a plan.' },
      { text: 'A specific aim, a reason, and an action I can take.', correct: true, feedback: 'Exactly. Clarity gives your effort a direction. Now let’s make it personal.' },
      { text: 'Wanting the outcome intensely enough to guarantee it.', correct: false, feedback: 'Intensity cannot guarantee an outcome. Focus on what you can clarify and do.' }
    ] },
    steps: [
      { id: 'learn', nav: 'Understand', title: 'An idea worth making your own.', intro: 'Two perspectives on the same principle. Read both, then check your understanding.', kind: 'lesson' },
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
    author: 'An earnest conversation begins with knowing whom we are addressing. Share the name by which you wish to be called, if you are comfortable doing so.',
    teacher: 'A first name makes this feel more personal. You can also leave it blank; the work is yours either way.'
  },
  goal: {
    author: 'Give your desire a definite form. When you say precisely what you intend to accomplish, you give your thought and effort a direction. What achievement are you prepared to work toward?',
    teacher: 'Choose one outcome you could recognize in real life. “Build my business” is broad; “find my first three consulting clients” gives you something concrete to plan around.'
  },
  why: {
    author: 'A purpose borrowed from another person will seldom sustain your effort through difficulty. Look beneath the result you seek. What makes this desire your own?',
    teacher: 'Name what this would make possible for you: independence, service, time with family, or the satisfaction of creating something worthwhile. Your reason can be simple and personal.'
  },
  contribution: {
    author: 'Desire calls for something in return: preparation, useful service, and persistent effort. Consider what you will bring to the undertaking, rather than dwelling only upon what you hope to receive.',
    teacher: 'Choose a realistic commitment you control, such as two hours of practice each week or one useful conversation a day. Protect your health and essential responsibilities as you make that commitment.'
  },
  targetDate: {
    author: 'Appoint a time toward which you will direct your efforts. A definite date gives your plan a point of reference and asks you to reckon honestly with the work before you.',
    teacher: 'Pick a target date that fits the work and your circumstances. It is a planning milestone, not a verdict on your worth. You can revise it when experience gives you better information.'
  },
  action: {
    author: 'Begin with the means now at your disposal. Do not postpone all action until your plan appears perfect; the first useful step can reveal what your next plan must contain.',
    teacher: 'Choose something small enough to do within 48 hours. Send one message, draft one paragraph, or book one conversation. Describe an action, rather than the result you hope it produces.'
  },
  cue: {
    author: 'Return to your written purpose regularly, until it becomes a familiar guide to your conduct. Give it a place in your day, and let that reminder lead you toward useful action.',
    teacher: 'Attach your first action to a moment and a place you already know: “After breakfast tomorrow, at my desk.” This is a modern planning exercise inspired by Hill’s practice of revisiting a written aim.'
  },
  reflection: {
    author: 'Now examine the purpose you have set upon the page. What has become more definite? What uncertainty remains? Let honest reflection improve your plan, and then return to the work.',
    teacher: 'Notice one thing that is clearer and one thing you may still need to learn. You do not need to feel transformed. A more workable next step is meaningful progress.'
  }
};
for (const step of book.session.steps) {
  for (const field of step.fields || []) field.guidance = guidance[field.id];
}
book.session.question.guidance = {
  author: 'Before you proceed, distinguish a passing wish from a definite purpose. A desire begins to guide your conduct when you join it to a plan and a willingness to act.',
  teacher: 'There is no magic threshold of motivation. Look for the answer that brings together a clear aim and an action you can control.'
};
export default book;
