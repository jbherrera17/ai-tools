import { newDraft, suggestedReview } from './year-ahead-core.mjs';

export function mayaExample() {
  const start = '2027-01-04';
  return {
    ...newDraft(2026),
    role: 'executive',
    authority: 'I can change approval rules and make hiring decisions. I want the operations lead’s buy-in before changing who owns exceptions.',
    notes: {
      work: 'I run an eight-person bookkeeping firm. Revenue grew 14%. Our last 20 client onboardings took a median of 15 business days.',
      life: 'I worked 11 evenings in the last eight weeks of the year.',
      patterns: 'Routine exceptions often waited for my sign-off. I thought we needed another hire, but the way approvals are routed could explain part of the delay.',
      costs: 'I used evenings to catch up on routine approvals.',
      evidence: 'Twelve of the 20 onboardings waited at least two business days for my approval. Late client documents delayed several others.',
      lessons: 'Approval wait is a real bottleneck. Delegation will not solve document collection.',
      options: 'I could hire, delegate routine approvals, or slow new-client intake. Delegation lets us test the approval bottleneck without adding fixed cost.',
      protect: 'Protect Tuesday and Thursday evenings and maintain first-close quality.',
      priorities: 'Delegate routine approvals first. Keep exceptions outside the guide with me.',
      lifeOutcome: 'Reclaim Tuesday and Thursday evenings. Block them on the calendar.',
      stop: 'Stop reviewing routine exceptions after hours.',
    },
    work: {
      annualOutcome: 'Reduce median onboarding to seven business days by year-end without increasing first-close rework.',
      start,
      review: suggestedReview(start),
      cadence: 'Fridays, 15 minutes. Review onboarding time, approval waits, and first-close rework.',
      commitments: [{
        outcome: 'Pilot delegated approvals on the next 10 client onboardings.',
        measure: 'Bring median onboarding from 15 to 10 business days or fewer, with no increase in first-close rework.',
        action: 'Review the last 20 onboardings and write a one-page guide defining which approvals the team owns and which still escalate to Maya.',
        owner: 'Operations lead. Maya approves the escalation rules.',
        fallback: 'If an exception falls outside the guide, log it and escalate it to Maya for a same-business-day decision.',
      }],
    },
  };
}
