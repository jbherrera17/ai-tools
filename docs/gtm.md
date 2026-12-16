# RevGen GTM Assessment

Open `/gtm` from AI Tools. The app uses the original eight RevGen zones, seven source prompts per zone and five sampled without replacement. The selected question IDs remain fixed throughout each browser session. The full assessment totals 200 possible points; quick mode is scoped to three user-selected zones (75 possible points), with the other five unassessed.

## Scoring and report

- `public/scripts/gtm-bank.json`: question bank transcribed from JB's Questions and Answers with question-specific 5/3/1 rubric anchors and action seeds. The first question in each zone retains its source rubric. Remaining anchors operationalize the source's yes / not sure / no rule; the scale items use 8–10, 4–7 and 1–3. The previously agreed zone thresholds are 21–25 green, 15–20 yellow and 5–14 red.
- `gtm-core.mjs`: sampling, stable scoring math, matrix and Markdown export. Scores are recomputed from individual responses (never cumulative on edits).
- `/api/gtm`: optional server-side AI scoring of written answers and report recommendations grounded in reported practice using the existing AI SDK Gateway and BYOK configuration. All question IDs and report scope are validated; the model cannot assign zone totals. The user can self-rate any question or mark uncertainty as 3. A failed AI request never silently substitutes a score. Explicitly uncertain answers retain 3 points but are excluded from model interpretation of the report; the deterministic findings and summary disclose uncertainty, and unknown items receive verification actions rather than presumed deficiencies. The company label stays in the report and is not used as model context.
- The report follows the supplied sample's heading, executive summary, zone stoplights, key findings, recommendations and conclusion, with the question-level matrix and answer/score/rationale appendix specified in Meta Rules. Print/Save PDF uses the browser's print dialog. Markdown download is built locally.

## Deployment and privacy

No new npm dependencies. Uses existing `POSTGRES_URL` and `GTM_QUOTA_SECRET` (or `CRON_SECRET`) for an atomic daily quota; no raw answers or IP addresses are written to the quota table. The model defaults to `anthropic/claude-haiku-4.5` via the existing Gateway; set `GTM_MODEL` to override. The API fails closed if quota configuration is missing or unavailable. Model analysis requires affirmative opt-in; users can complete the local self-assessment without a model or database. User content is not committed to the repo. No embedded third-party chatbot executes on the GTM page. Session storage holds responses only in the current browser tab. Start over clears them. AI requests send entered answers to the configured model provider; do not enter confidential data.

Verify via `node --test scripts/gtm.test.mjs scripts/gtm.flow.test.mjs` and `npm run typecheck`. On a deployed preview, verify both modes, AI scoring, a model outage fallback, dark mode, responsive layout and print export.
