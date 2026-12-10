# Synergi Year Ahead

The annual workbook lives at `/year-ahead`. It adapts Insight 360's Align → Strategize → Execute and the four levels used in [Collaborative Capitalism](https://collaborativecapitalism.guide/book). The application treats Evaluate as an explicit comparison of tradeoffs and Act as the practical extension of the decision. The private check-in returns the leader to what they observed and learned.

## Privacy and export

The workbook is static and does not send responses to any server or AI model. Drafts are stored in browser local storage under `synergi-year-ahead:v1`, scoped to the site and browser profile. No sign-in, sync, or encryption is provided. Clearing the draft removes that key and resets the in-memory session. The workbook deliberately omits the site-wide third-party chatbot and uses a page-specific content security policy.

Only the independently written work plan is exported as Markdown or copied to the clipboard. The exporter accepts the work-plan object, not the full draft, and explicitly selects its allowed fields. The preview displays the same text that is copied and downloaded. Private review and check-in text, review year, and UI state never enter that object.

## Tests

Run `node --test scripts/year-ahead.test.mjs` for model and export checks. With the site running and Chromium installed, run `node scripts/year-ahead.browser.cjs` for the actual user flow.
