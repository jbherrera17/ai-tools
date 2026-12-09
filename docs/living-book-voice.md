# Desire voice prototype

The publishing release adds a private PDF Studio, all 13 guided principles, published book editions, and session-specific voice grounding. See [Living Book publishing](living-book-publishing.md) for the current architecture, operational limits, and pilot status. The notes below describe the original Desire prototype.

The Living Book has an optional Google speech-to-speech pilot. The written session remains public with no account. Voice uses an invited-tester code and a five-minute client timer. The Hill-inspired guide uses the Charon preset and the Learning Expert uses Kore. These are synthetic educational interpretations, not an original Hill recording or a voice clone.

## Options reviewed (December 7, 2026)

| Option | Fit |
| --- | --- |
| Gemini Live through Vercel AI Gateway (`google/gemini-3.8-live`) | Optional alternative with short-lived browser secrets. The available Gateway credentials returned HTTP 403 for token minting; the deployed pilot uses direct Google instead. |
| Direct Gemini Live (`gemini-4-live`) | Selected and live: server-only Google API key; single-use ephemeral tokens constrain the source, role and voice configuration. |
| Vertex AI Live | Appropriate when Google Cloud IAM, regional controls and organizational governance are required; more infrastructure for this demo. |
| Separate Cloud Speech-to-Text, text model and Text-to-Speech | More control over individual components, but requires coordinating three services and adds conversational latency. |

Google's direct Gemini 4 Live pricing page lists audio input at $0.005/minute and audio output at $0.018/minute; text adds cost. This is not a quote for the different model used through Gateway. Check current Gateway pricing and usage before expanding access. Google service-tier data terms differ; do not assume a free direct API tier has the same treatment as paid service.

Sources:
- https://ai.google.dev/gemini-api/docs/live-api
- https://ai.google.dev/gemini-api/docs/live-api/ephemeral-tokens
- https://ai.google.dev/gemini-api/docs/live-api/get-started-websocket
- https://ai.google.dev/gemini-api/docs/live-api/capabilities
- https://ai.google.dev/gemini-api/docs/pricing
- https://cloud.google.com/vertex-ai/generative-ai/docs/live-api
- https://vercel.com/docs/ai-gateway/modalities/realtime
- https://vercel.com/docs/ai-gateway/getting-started/realtime

## Experience and data

Open **Talk through Desire · Voice prototype**, enter the tester code, and choose Start voice or Type instead. Microphone permission is requested only for Start voice. Pause disables microphone tracks; End, panel close, page exit and printing stop them. Hiding the tab pauses the microphone. Browser echo cancellation and Google voice activity detection support interruption; buffered playback is discarded on speech start/interruption.

Guide buttons reconnect with a distinct preset voice. The model may request the same handoff through the sole `request_guide` tool when the reader asks aloud. The next connection receives up to eight recent text turns and the current question. The existing optional written Learning Expert dialog also remains available while editing.

The server builds instructions from the exact cited Desire passages and teacher notes, generated from the reusable book catalog. No unrestricted external tools or form-writing tool is exposed. Grounding is an instruction, not a guarantee against model error; quotations shown in the written session remain the verified reference.

Audio travels from the browser to Google, through Vercel for Gateway mode. The app does not record or persist audio. The transcript stays in browser memory (up to forty bounded turns), can be downloaded as Markdown, and is cleared on reload. Do not configure request-body or WebSocket payload logging. Provider service terms and retention still apply. Written answers are excluded unless the reader opts in. A user transcript enters the existing local written plan only through **Use as my answer**. Typed messages and microphone audio are disclosed as provider inputs. The display/export transcript is separate from active session history. Only deliberate guide switches within a session forward recent active turns. End closes the connection, clears active history and any unsent typed draft, and prevents prior-session callbacks from affecting a new session. An ended transcript can remain available for download, but is not resent on restart. Clear transcript clears visible/export text while the current conversation continues. None of these controls promises deletion of data already sent to providers.

## Configuration

Set `LIVING_BOOK_VOICE_ENABLED=true`, a random `LIVING_BOOK_VOICE_ACCESS_CODE` of at least twelve characters, and `LIVING_BOOK_APP_ORIGIN` if the canonical origin differs from `https://ai.jbherrera.com`.

Optional Gateway mode: set `LIVING_BOOK_VOICE_PROVIDER=gateway` and `LIVING_BOOK_VOICE_MODEL=google/gemini-3.8-live`. Vercel supplies OIDC; local development needs `AI_GATEWAY_API_KEY` or a valid locally pulled OIDC token. Server-only `@ai-sdk/gateway` mints a sixty-second connection secret. The browser speaks the normalized realtime protocol, using the SDK-generated WebSocket URL and subprotocols. The UI uses a five-minute timer; Gateway's own session cap is longer. The minted Gateway secret binds the model, not immutable prompt instructions. This is a private pilot, not a hardened public spending boundary.

Direct Google (deployed): set `LIVING_BOOK_VOICE_PROVIDER=google`, `LIVING_BOOK_VOICE_MODEL=gemini-4-live`, and server-only `GEMINI_API_KEY`. Google tokens are single-use, have at most a sixty-second new-connection window and at most five-minute expiry, and lock the complete setup. Never send permanent keys to the browser.

Optional preset overrides: `LIVING_BOOK_VOICE_HILL_VOICE` and `LIVING_BOOK_VOICE_EXPERT_VOICE`. A restart/handoff obtains a new connection token and retains the original client timer.

The access code is not stored in localStorage or source control. Origin checks, a constant-time code comparison and per-instance attempt limits protect token minting. These limits are not a distributed quota or a hard spend cap. Before anonymous voice access, add durable per-user/session quotas, concurrency limits, abuse monitoring and a project budget. Do not raise account budgets automatically.

## Verification

`npm run build:living-book:voice-source` regenerates the server source pack after changing a book.

`npm run test:living-book:voice` verifies token boundaries, grounding, opt-in context, protocol encoding and source consistency. `npm run test:living-book:voice:browser` exercises mocked Gateway WebSocket sessions, typed and microphone modes, both button and tool handoffs, explicit answer saving, mute/end track cleanup, access rejection and mobile width. Simulated transport tests do not establish live voice quality or latency. A real provider smoke test is recorded separately during deployment; listening quality and conversational evaluation require an actual pilot conversation.

## Deployment verification status

December 7, 2026: direct Gemini Live is active in Production after the owner saved `GEMINI_API_KEY` in Vercel. The permanent key remains server-side. The pilot retains its private access code and five-minute session limit; the written book remains public.

Verified against the actual Google service:
- Both Charon (Hill-inspired) and Kore (Learning Expert) returned PCM speech and text transcripts.
- A synthesized spoken request, "Please bring in the learning expert now," was transcribed correctly and produced the permitted `request_guide` handoff.
- The deployed browser microphone pipeline sent a synthesized speech fixture to Google and completed a real handoff to the Expert; pause and end controls passed. The test loaded the unchanged production audio worklet through a TLS-validated fetch relay because the Cloud test browser does not trust the workspace proxy certificate.
- The deployed browser completed three real Google connections: Hill, Expert by button, and Hill again by explicit request. Audio playback data arrived and no browser errors occurred. Cloud-browser WebSockets were relayed through a TLS-validating workspace connection for this automated check; provider events were not fabricated.

TypeScript, 28 unit tests (12 voice checks), the simulated microphone/control browser suite and the public written-session browser regression pass. Automated tests establish connectivity and controls; subjective voice quality still benefits from a human pilot conversation.

Gateway remains an optional integration; its available credential could not mint connection tokens (HTTP 403). Production uses direct Google and does not depend on Gateway for voice. Preview has no Gemini credential configured and remains inactive.

## Local session-isolation regression

Run `npm run test:living-book:voice:isolation`. This standalone browser harness serves a fictional book and in-memory mock audio/transport through intercepted loopback requests; it does not start the app server, use pilot credentials, read real user data, or make live provider calls. It checks empty history on typed/microphone restarts, same-session handoffs, export retention, ignored stale callbacks/audio frames, a late failed handoff, the invite gate, and explicit typed/audio disclosure. The written-plan save callback must remain untouched unless explicitly chosen.
