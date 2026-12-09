# The Living Book

The publishing release adds a private PDF Studio, all 13 guided principles, published book editions, and session-specific voice grounding. See [Living Book publishing](living-book-publishing.md) for the current architecture, operational limits, and pilot status. The notes below describe the original Desire prototype.

Source brief: https://app.notion.com/p/15cbaf031ec880c3ba0ae16d007faa20

Public, no-sign-in guided demo. `/living-book` is the library;
`/living-book/think-and-grow-rich` opens the complete Desire session.
The Vercel rewrites serve both from `public/living-book.html`.

## Run and check

- `npm run dev:start` for the full app with Vercel.
- `python3 scripts/preview-living-book.py` for a dependency-free static preview on port 3000.
  This previews page routes and assets; it does not emulate serverless APIs or external redirects.
- `npm run test:living-book` for session validation, resume, export, and book isolation.
- `npm run typecheck` for the existing app.

For browser checks, start either server above, install a Chromium browser with
`npx playwright install chromium`, then run `npm run test:living-book:browser`.
Alternatively set `BROWSER_EXECUTABLE=/usr/bin/chromium` to use an installed browser.
`LIVING_BOOK_BASE_URL` overrides the default `http://127.0.0.1:3000`;
`LIVING_BOOK_ARTIFACTS` overrides the screenshot/export folder (default `/tmp/living-book-test-artifacts`).
The test blocks the external chatbot widget to keep the checks independent of that service.

Verify the full four-step session, field errors, reload/resume, source dialog and Escape,
download/copy, clear/cancel, mobile layout, dark theme, library card, and navigation.

## Add another book

1. Create a module under `public/scripts/living-book/books/` following `think-and-grow-rich.js`.
2. Give it a unique `id`, integer `version`, metadata, cover lines, principle list, and session.
3. A session has its own `id`, voices, source notes, comprehension question, and steps.
   Supported step kinds are `lesson`, `fields`, and `reflection`. Fields support text,
   textarea, and date, with a unique ID, label, maximum length, and required flag.
   Keep `goal`, `why`, `contribution`, `targetDate`, `action`, `cue`, and `reflection`
   as the common reflection schema; labels and teaching content are book-specific.
4. Import and register it in `catalog.js`. The library and book route use that registry.
5. Validate sources and usage rights before adding excerpts. Increment `version` for
   incompatible field or content changes; earlier saved responses will not migrate automatically.

The engine lives in `session.js`, the DOM renderer in `app.js`, and page styles in
`styles/living-book.css`. No content branching on book IDs exists in the renderer.
The second-book unit fixture checks state isolation and common schema reuse.

## Content and privacy boundaries

Hill passages now come from a cited 2007 free eBook reproduction of the 1937 text.
The reproduction identifies the underlying text as public domain and allows educational
excerpts. `think-and-grow-rich-source.js` records exact excerpts, stable passage IDs,
printed page numbers, PDF page numbers, and the source URL. Word choice, punctuation,
and capitalization are preserved; only line wrapping is normalized. The archived test
fixture contains the actual cited PDF-page text and the downloaded PDF's SHA-256.
The optional reader name has no invented Hill quote; it is labeled as session setup.

The Learning Expert supplies contemporary interpretations, clearly separated from source
quotations. These explanations appear only after the reader opens the floating dialog.
No modern explanation is attributed to Hill. PDF, Markdown, and Notion exports retain the
quotations and citations, with the teacher notes labeled as optional reference material.

Responses are saved synchronously to localStorage, isolated by book, session, and version.
Invalid or blocked storage falls back to in-memory use; a persistent message encourages
download. Reset removes only this session. User text is escaped before HTML rendering.
The Living Book calls no AI service. A document is uploaded only when the reader explicitly sends it to their connected Notion workspace.
The site's existing third-party Insight 360 widget is retained as required by the site template;
the Living Book does not send responses to it. On shared devices users should clear the session.

## Next extensions

Add licensed source passages and retrieval, server-side AI with grounded citations and abuse/cost
controls, optional accounts for cross-device continuity, and additional session schemas for fiction
or reference books. The current reflection schema suits practical nonfiction. Community,
payments, audio, and reminders are outside this first demo.

## Guided questions and document exports

Every substantive question supplies `guidance.quote` and `guidance.teacher`. The source
quotation appears before its input. A **Learning Expert’s take** button opens a modeless
dialog with the contemporary interpretation. All existing responses
and storage keys are preserved because the field schema has not changed.

`public/scripts/living-book/report.js` provides one document model for HTML print,
Markdown download, and Notion. The report carries both voices, the questions, the
reader's responses, and source notes. The print stylesheet uses US Letter,
0.75-inch vertical / 0.85-inch horizontal margins, cover, contents, Why/How panels,
section breaks, and page/total footers. Print / Save PDF opens the browser print dialog.

### Canonical brand assets

`brand-sources.json` pins the Synergi brand key and manifest revision. The upstream
`document_template` and `tokens` entries govern the report. The current repository
uses **Prompt** headings (replacing the Notion mirror's older Roboto guidance),
Poppins body, and Roboto's variable width axis for condensed labels. Fonts and their
OFL licenses are self-hosted so exports work without Google Fonts requests.

To regenerate the deployable assets from a checkout of the canonical revision:

```sh
python3 scripts/sync-living-book-brand.py /path/to/synergi-brand
```

The generated CSS, logo/font distribution files, and provenance record are runtime
build output. Do not edit brand content in AI Tools; update the canonical repository
and review the pointer before regenerating. The Prompt font files and OFL are fetched
from Google's font repository when absent locally.

### Optional personal Notion connection

The application connection is separate from Codex's connected Notion account.
Each reader authorizes their own workspace. Learning, printing, and Markdown remain
public and do not require this connection. No document is uploaded during OAuth;
readers choose a parent page and explicitly click **Send to Notion**.

To activate the direct connection, a Notion owner must register a public OAuth
integration with read, insert, and update content capabilities and this exact redirect:

```text
https://ai.jbherrera.com/api/living-book-notion?action=callback
```

Set these in the AI Tools Vercel project (production, and preview only if needed):

```text
LIVING_BOOK_APP_ORIGIN=https://ai.jbherrera.com
LIVING_BOOK_NOTION_CLIENT_ID=<OAuth client ID>
LIVING_BOOK_NOTION_CLIENT_SECRET=<OAuth client secret>
```

Store the secret as an encrypted/sensitive server-side environment variable; never
put it in the frontend or chat. Redeploy after configuration. For a different test
origin, register its exact callback with Notion and set `LIVING_BOOK_APP_ORIGIN` to
the matching HTTPS origin. Never point a preview at the production callback.

`api/living-book-notion.ts` handles OAuth and export. Access tokens stay in AES-GCM
encrypted, HttpOnly, Secure, SameSite cookies for at most 24 hours. OAuth state,
origin checks, and per-session CSRF tokens protect the flow. Browser storage contains
only learning responses. Disconnect clears this browser's connection; revoke the
integration in Notion to remove its workspace grant. Source content and Notion API
errors are never logged. Partial page writes return a page link instead of silently
creating duplicate pages.

Without OAuth configuration the Notion dialog offers the complete Markdown import
workflow. This is an explicit fallback, not a claim of a working direct connection.

Run `npm run test:living-book:notion` for cookie tampering/expiry, origin/CSRF, Markdown
conversion, and partial-upload behavior. These tests mock Notion; an owner must also
complete an OAuth round trip with a real workspace after configuration.


## Persistent Learning Expert dialog

`teacher-dialog.js` uses `dialog.show()`, not `showModal()`: a true modal would block
editing the underlying form. The dialog has an accessible title, close button, Escape
handling, and no focus trap or dimming overlay. It follows the focused question, remains
open across validation and step navigation, and returns focus to the reader's editor on
close. Desktop layouts reserve space at the right; mobile uses a compact bottom panel
and scrolls the focused editor above it. Nothing is uploaded when the reader opens it.

## Voice conversation — future phase

The source passage IDs are the content boundary for future conversation. A voice session
should receive the active book/principle, focused question, relevant cited passages, and
only the reader's explicitly shared context. Keep author quotations and the contemporary
teacher as distinct roles in both text and audio. Audio generated for an author role must
be identified as an AI interpretation, not an original recording.

A Google live voice service is a candidate. Choose the provider/model after checking its
current streaming, interruption, grounding, credential, privacy, and cost behavior. Keep
provider audio/session transport outside the book configuration and teacher UI. Voice is
not implemented or represented as available in this revision. It should be opt-in, with
clear microphone controls and no background recording.

The optional Google voice pilot is implemented in `voice-session.js`, `voice-audio.js` and `/api/living-book-voice`. See [voice setup and design](living-book-voice.md) for the comparison, privacy behavior, activation and pilot limitations. It uses the existing book catalog and exact Desire source pack, with explicit Hill/Expert handoffs and opt-in saving of spoken answers.
