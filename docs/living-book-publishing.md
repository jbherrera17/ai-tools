# Living Book publishing platform

A private Publisher Studio turns a text-searchable PDF into a reviewed, published reading experience. Public readers need no account. The first release uses the existing configured Google owner account; it does not yet sell publisher accounts or manage subscriptions.

## Routes and publishing workflow

- `/living-book`: public library, merging published editions with the bundled prototype.
- `/living-book/studio`: private owner workspace. Authentication is verified server-side on every request, with an HttpOnly Supabase OAuth session and same-origin CSRF protection. It fails closed when owner authentication is unavailable.
- `/living-book/:slug`: public book and session reader.
- `/living-book/:slug?session=:session`: an individual session; progress is isolated by book, session, and edition.
- `/living-book/:slug?preview=:draft-id`: owner-only saved draft preview. Its browser progress is separate from public editions; voice is disabled for drafts.
- `/living-book/sites/:slug`: the book’s own masthead, accent, and tagline, using the same content and reader engine. This is a separate page path, not a separately deployed app or custom domain.

Upload → extract pages → generate outline → review PDF page ranges → generate one or all remaining sessions → edit → preview → confirm editorial review and publishing rights → publish. Generation runs one bounded server request per step. A lease prevents concurrent builds; saved jobs resume at the last completed section. Pause takes effect after the current request. Failed generation does not overwrite previously saved sessions. There is no unattended queue worker in this release.

Uploads go directly to a private Supabase bucket through a short-lived signed upload URL, avoiding the serverless request-body limit. Only the owner API can access sources, extracted pages, jobs, and drafts. Public APIs return published edition documents and catalog metadata. Source PDFs are not included. Download links are owner-only and expire after five minutes.

Limits: PDF 20 MB, 600 pages, 40 sections, 40 PDF pages and 100,000 extracted characters per generation section. Image scans require OCR before upload. Extraction rejects insufficient text, malformed files, and excessive input. PDF attachments, scripts, and document instructions are not executed. Book content is treated as untrusted data in model requests. Uploading a book does not establish permission to publish it.

## Content and review

The AI drafts an outline and sessions using extracted pages and Google Gemini. Publishers see the provider disclosure before generation. Review is required; no draft is published automatically. Every author quotation must match its cited PDF page after whitespace normalization. Matching verifies text provenance, not the truth of a claim, a printed page label, the quality of an interpretation, or copyright status. The source PDF remains the authority for editorial review.

Each session has a source-led introduction, comprehension reflection, six written prompts, optional modern Learning Expert notes, and a personal plan. Source quotations and modern editorial additions are kept separate. The Learning Expert dialog can stay open while the reader writes. Print/PDF, Markdown, and optional Notion export share the report model. Notion OAuth remains optional and requires its existing integration configuration.

Think and Grow Rich includes the original Desire session and supplied full preface, plus 12 editorial sessions for the remaining principles. The added sessions reuse a verified chapter anchor passage beside the six reflection questions; they do not claim to reproduce a full chapter or six original Hill exercises. Historical spiritual and scientific claims are identified as such in the optional modern interpretation. The prototype’s existing Desire progress key stays at version 1.

Voice now selects the current session’s trusted source pack, or the current published edition for Studio books. Draft content is never accepted from a voice client. The existing invited-tester code, consent, five-minute duration, and explicit answer-saving controls remain. Reading and writing are public; voice is still a pilot, not an unlimited public service. No new live provider charges are incurred by the automated tests.

## Backend setup and operations

Migration: `supabase/migrations/20261209213726_living_book_publishing.sql`, recorded from the applied Supabase migration version. The CLI could not initialize its configuration directory in this Cloud environment, so the migration was applied through the Supabase connector and its actual version was recorded. It adds four tables, a private PDF bucket, and a service-only atomic publication function. Existing tables and records are unchanged. SQL checks confirmed RLS and service-only table/function access, a private PDF-only bucket, atomic publication, stale-version rejection, immutable earlier editions, and unpublishing. The publication test ran inside a rolled-back transaction and left no sample records.

All four tables have RLS enabled, with no direct grants to `PUBLIC`, `anon`, or `authenticated`. APIs use the service role after owner verification. `living_book_publish` locks the book, rejects a stale or different draft and an incomplete/active build, inserts an immutable edition, and switches the public pointer atomically. A restored edition first becomes a private draft. Unpublishing removes the public pointer; cached public content can remain visible for up to 90 seconds. This is publishing control, not a DRM or revocation mechanism for copies readers already obtained.

Required environment variables reuse the existing app setup:

- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (or existing `SUPABASE_SERVICE_KEY`).
- `SUPABASE_PUBLISHABLE_KEY` or `SUPABASE_ANON_KEY` for owner auth and signed direct uploads.
- `DAILY_DIGEST_AUTH_MODE=google`, `DAILY_DIGEST_OWNER_AUTH_ID`, `DAILY_DIGEST_OWNER_EMAIL`, `DAILY_DIGEST_APP_ORIGIN`. Studio reuses this verified owner auth, with an allowlisted Studio return destination.
- `GEMINI_API_KEY` for draft generation. Optional `LIVING_BOOK_GENERATION_MODEL` pins a text model; otherwise the server discovers an enabled stable Gemini Flash model.
- Existing `LIVING_BOOK_VOICE_*` and optional `LIVING_BOOK_NOTION_*` settings continue to control those integrations.

PDF extraction uses a separately aliased modern pdf-parse dependency with a bundled worker, evaluation disabled, and no remote worker fetch. Existing tools retain their original parser dependency. The app pins Node 24.x to match the configured Vercel project and the tested runtime. An unbounded engine range had caused the initial preview build to select Node 26.x instead of the project’s Node 24.x setting.

PDF extraction and model generation run in a serverless function with a 180-second maximum. Generation is bounded and errors are retained in the job. Original uploaded source retention is indefinite in this release; there is no deletion or replacement UI. Replacing a source requires a new draft book. A production customer launch should add storage lifecycle/deletion controls, distributed spending limits, durable background workers, audit trails, publisher invitations, and monitoring.

## Next product stages

1. Pilot this owner Studio with books the publisher can license and publish. Improve the editor and OCR based on actual source formats.
2. Add publisher organizations, invitations, ownership policies, entitlement and usage budgets, billing, and tenant-level operational controls before opening uploads to customers.
3. Add verified custom-domain bindings to the same published edition; domains should resolve through a verified mapping, never trust an arbitrary Host header or duplicate the application per book.
4. Add richer source navigation and chapter-specific question design, and expand the voice pilot after cost and privacy requirements are set.

## Verification

`npm run typecheck`, existing Living Book, Notion, voice and Digest auth tests, plus `test:living-book:publishing`. Browser checks use Chromium via `BROWSER_EXECUTABLE=/usr/bin/chromium` in Cloud. `test:living-book:publishing:browser` exercises owner gating, signed upload, extraction/outline/session workflow, editing, explicit publication review, library and standalone rendering, responsive layouts, and progress isolation using simulated API/model responses. The unit suite validates real PDF extraction and blocks fabricated citations, overlaps, invalid identifiers, and inconsistent documents. These checks do not constitute a live Gemini generation or a real owner Google login.
