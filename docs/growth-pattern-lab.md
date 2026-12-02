# Growth Pattern Lab

AI Tools page: `/growth-pattern-lab`. The home card is marked Prototype.

## Review of the source

[Simon Scrapes, Everyone’s Reverse Engineering the Wrong Thing With Claude Code](https://www.youtube.com/watch?v=xTTSg5qeJ6w) demos three separate activities. At [0:38](https://www.youtube.com/watch?v=xTTSg5qeJ6w&t=38s), he separates observed product behavior from how it may work. At [2:20](https://www.youtube.com/watch?v=xTTSg5qeJ6w&t=140s), he describes lining up public distribution events against a sustained change in estimated traffic; his Zernio example also shows why third-party Google estimates can't establish the contribution of creator posts, paid media or buyer conversion. At [7:10](https://www.youtube.com/watch?v=xTTSg5qeJ6w&t=430s), he describes scoring a video against the channel’s own recent median rather than comparing raw views across unequal channels. At [10:53](https://www.youtube.com/watch?v=xTTSg5qeJ6w&t=653s) he cautions that the data describes the past; his wrap-up recommends a measured 14-day trial rather than copying a growth play wholesale.

Recommendation: borrow the evidence-to-test workflow, not the competitor’s design, claims or assets. A traffic change near a campaign is a lead, not attribution. A 2× threshold is a practical shortlist rule, not proof that the format will transfer. Benchmark comparable post age and format, exclude the candidate from its baseline, and watch for sponsorship, special access and distribution differences.

## Use the prototype

1. Name a comparable business and your own offer. Note the source and scope of any reported traffic shift.
2. Add manually reviewed public workflow notes, dates and source URLs. The timeline calculates calendar days around the chosen shift; missing dates or sources are not promoted to facts.
3. For a video candidate, enter its view count and at least three comparable counts from that channel. Reusing the same format label surfaces cross-channel candidates only when two distinct sourced channels meet 2×. This is a convenience flag, not source verification.
4. Define one original 14-day experiment with a primary metric, comparable baseline, success threshold, and guardrail. Enter an actual result only when the window has closed.
5. Copy or download the Markdown for a plan or retrospective. The optional Synergi AI example is fictional and remains labeled as such until replaced with a blank worksheet.

State stays in session storage for the current tab/reloads. No data upload, arbitrary URL fetch, payment, account sign-in, model usage, code inspection, or automatic publication from the worksheet. A public URL is an evidence reference the user reviews, not a request to the app to retrieve it.

`node --test scripts/growth-pattern-lab/core.test.mjs`
