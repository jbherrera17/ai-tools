/** Book-specific content lives here; the session engine has no Hill-specific logic. */
export default {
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
