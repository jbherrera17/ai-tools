# Synergi Year Ahead

The annual workbook lives at `/year-ahead`. It adapts Insight 360's Align → Strategize → Execute and the four levels used in [Collaborative Capitalism](https://collaborativecapitalism.guide/book). The application treats Evaluate as an explicit comparison of tradeoffs and Act as the practical extension of the decision. Intake asks which role the leader is planning from and what they can decide or need buy-in for. Role-specific prompts run through all six steps, while the authority note can be revisited during Evaluate, Decide, and Act. Decide captures a private personal outcome and a separate shareable year-end work outcome. Act uses that work outcome to frame the first 90 days. The private check-in asks what the results imply for the annual direction and the next 90 days.

## Privacy and export

The workbook is static and does not send responses to any server or AI model. Drafts are stored in browser local storage under `synergi-year-ahead:v1`, scoped to the site and browser profile. No sign-in, sync, or encryption is provided. Clearing the draft removes that key and resets the in-memory session. The workbook deliberately omits the site-wide third-party chatbot and uses a page-specific content security policy.

The workbook generates branded PDFs in the browser for download or opening in a new tab. A standalone HTML download is also available. Both formats use the logo, palette, and fonts from the canonical Synergi brand repository. Only the public brand assets are requested during download. Copy preserves the Markdown form of the plan. Maya’s read-only example runs in memory and returns to the saved workbook without writing to its draft. The exporter accepts the work-plan object, not the full draft, and explicitly selects its allowed fields. The preview, copy, and download use the same work-only fields. The explicitly shareable year-end work outcome appears above the 90-day commitments. The role, decision-authority note, private annual and check-in text, review year, and UI state never enter that object. The storage key is unchanged, and version-one drafts keep their saved entries and resume on the same step.

## Tests

Run `node --test scripts/year-ahead.test.mjs` for model and export checks. Run `npm run build:year-ahead-pdf` before serving the static files locally. With the site running and Chromium installed, run `node scripts/year-ahead.browser.cjs` for the actual user flow.
