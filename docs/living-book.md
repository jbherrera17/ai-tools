# The Living Book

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

Teaching is curated, original editorial material, not an LLM response or live book retrieval.
The Hill-inspired guide is a labeled literary interpretation. There are no purported exact
quotes, edition-specific page citations, fabricated testimonials, or claims of guaranteed wealth.
Source notes identify the Desire section and distinguish the modern exercises.
The Notion brief has no verified licensed edition attached to the implementation; full-text
reading and passage retrieval remain future work after content and rights verification.

Responses are saved synchronously to localStorage, isolated by book, session, and version.
Invalid or blocked storage falls back to in-memory use; a persistent message encourages
download. Reset removes only this session. User text is escaped before HTML rendering.
Nothing in the Living Book code uploads journal content or calls an AI service.
The site's existing third-party Insight 360 widget is retained as required by the site template;
the Living Book does not send responses to it. On shared devices users should clear the session.

## Next extensions

Add licensed source passages and retrieval, server-side AI with grounded citations and abuse/cost
controls, optional accounts for cross-device continuity, and additional session schemas for fiction
or reference books. The current reflection schema suits practical nonfiction. Community,
payments, audio, and reminders are outside this first demo.
