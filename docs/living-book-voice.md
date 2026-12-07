# Desire voice prototype

The Living Book has an optional Google speech-to-speech pilot. The written session remains public with no account. Voice uses an invited-tester code and a five-minute client timer. The Hill-inspired guide uses the Charon preset and the Learning Expert uses Kore. These are synthetic educational interpretations, not an original Hill recording or a voice clone.

## Options reviewed (December 7, 2026)

| Option | Fit |
| --- | --- |
| Gemini Live through Vercel AI Gateway (`google/gemini-3.8-live`) | Pilot default: existing deployment OIDC authentication, short-lived browser connection secrets, streaming audio and transcripts. |
| Direct Gemini Live (`gemini-4-live`) | Alternative with a Google API key; server mints single-use Google ephemeral tokens constrained to the source, role and voice configuration. |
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

Audio travels from the browser to Google, through Vercel for Gateway mode. The app does not record or persist audio. The transcript stays in browser memory (up to forty bounded turns), can be downloaded as Markdown, and is cleared on reload. Do not configure request-body or WebSocket payload logging. Provider service terms and retention still apply. Written answers are excluded unless the reader opts in. A user transcript enters the existing local written plan only through **Use as my answer**. Clear transcript clears the visible text; End is needed to discard the live model's context.

## Configuration

Set `LIVING_BOOK_VOICE_ENABLED=true`, a random `LIVING_BOOK_VOICE_ACCESS_CODE` of at least twelve characters, and `LIVING_BOOK_APP_ORIGIN` if the canonical origin differs from `https://ai.jbherrera.com`.

Gateway: set `LIVING_BOOK_VOICE_PROVIDER=gateway` and `LIVING_BOOK_VOICE_MODEL=google/gemini-3.8-live`. Vercel supplies OIDC; local development needs `AI_GATEWAY_API_KEY` or a valid locally pulled OIDC token. Server-only `@ai-sdk/gateway` mints a sixty-second connection secret. The browser speaks the normalized realtime protocol, using the SDK-generated WebSocket URL and subprotocols. The UI uses a five-minute timer; Gateway's own session cap is longer. The minted Gateway secret binds the model, not immutable prompt instructions. This is a private pilot, not a hardened public spending boundary.

Direct Google: set `LIVING_BOOK_VOICE_PROVIDER=google`, `LIVING_BOOK_VOICE_MODEL=gemini-4-live`, and server-only `GEMINI_API_KEY`. Google tokens are single-use, have at most a sixty-second new-connection window and at most five-minute expiry, and lock the complete setup. Never send permanent keys to the browser.

Optional preset overrides: `LIVING_BOOK_VOICE_HILL_VOICE` and `LIVING_BOOK_VOICE_EXPERT_VOICE`. A restart/handoff obtains a new connection token and retains the original client timer.

The access code is not stored in localStorage or source control. Origin checks, a constant-time code comparison and per-instance attempt limits protect token minting. These limits are not a distributed quota or a hard spend cap. Before anonymous voice access, add durable per-user/session quotas, concurrency limits, abuse monitoring and a project budget. Do not raise account budgets automatically.

## Verification

`npm run build:living-book:voice-source` regenerates the server source pack after changing a book.

`npm run test:living-book:voice` verifies token boundaries, grounding, opt-in context, protocol encoding and source consistency. `npm run test:living-book:voice:browser` exercises mocked Gateway WebSocket sessions, typed and microphone modes, both button and tool handoffs, explicit answer saving, mute/end track cleanup, access rejection and mobile width. Simulated transport tests do not establish live voice quality or latency. A real provider smoke test is recorded separately during deployment; listening quality and conversational evaluation require an actual pilot conversation.

## Deployment verification status

December 7, 2026: deployed the prototype to AI Tools and verified the existing written session still passes its full browser suite. TypeScript, 28 unit tests (including 12 voice checks), and the simulated voice browser suite pass. Google SDK source verification established that setup completion maps to `session-created`; both normalized ready events are supported.

The real Gateway token-mint request returned HTTP 403. The connected Vercel account also cannot read Gateway access rules or project budgets, and no authenticated Vercel CLI fallback is available. No real generated audio or live handoff was observed. Voice activation is disabled until provider access is resolved; no mocked response is presented as a live conversation.

Recommended next activation: add a server-only `GEMINI_API_KEY` in Vercel using a Google project with Live model access and billing/quota, set provider `google` and model `gemini-4-live`, then enable and redeploy. Keep the existing tester code private. Alternatively, resolve the team's Gateway access and repeat the live test before enabling it. Never paste permanent keys into chat or committed files.
