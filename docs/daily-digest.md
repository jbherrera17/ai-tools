# Daily AI Digest

The daily edition is the default view at `/digest`. **Explore sources** opens the existing manual feed picker. Only published editions appear in the public archive and Markdown export. **[Admin → Daily Digest](https://ai.jbherrera.com/admin?section=daily-digest)** shows the latest private draft and source audit. Google sign-in uses the same approved owner account as Higgins 2.0 and opens this view without loading the legacy Admin panels.

## Run a live trial

From the repository root:

```bash
npm ci
npm run digest:preview
npm run digest:preview -- --json --out /tmp/ai-digest.json
npm run digest:preview -- --audit --out /tmp/ai-digest-audit.json
npm run test:digest
npm run typecheck
```

The preview fetches public sources and does not call Supabase, publish, or send anything. If the shell requires an HTTPS proxy, use Node 24 with `NODE_USE_ENV_PROXY=1 NODE_USE_SYSTEM_CA=1`. The optional Gateway path uses `AI_GATEWAY_API_KEY` locally or Vercel OIDC in production. Without it, the preview uses direct sources and labels the rules-based fallback. Run the preview with Gateway credentials too before enabling publication.

## First deployment

1. Apply [the daily digest migration](../db/migrations/20261202224557_daily_digest.sql) to the app's Supabase project. Keep both tables server-only.
2. Set `CRON_SECRET` and either `DAILY_DIGEST_ADMIN_TOKEN` (digest-only) or the existing `ADMIN_API_TOKEN` in Vercel Production alongside the Supabase service credentials. Keep `DAILY_DIGEST_PUBLISH=false` or unset. The daily pipeline uses `DAILY_DIGEST_MODEL` via AI Gateway. Explore Sources Decision Briefs use grounded rules unless an optional Gateway model is configured separately with `DECISION_BRIEF_MODEL`.
3. Deploy to production when ready to start collecting drafts. Vercel's UTC schedule runs the daily edition at 15:00 UTC, the audit Mondays at 17:00 UTC, and a health check at 19:00 UTC daily. The edition is dated in Pacific time. On Hobby, each run can arrive within its scheduled hour.
4. Review drafts and audit findings for a week. Check missed material, repeat stories, and unsupported or unhelpful summaries. Set `DAILY_DIGEST_PUBLISH=true` and redeploy only when the drafts meet that bar. This enables publication for new editions and does not expose draft history. It does not send email.

The health job returns a failure for a missing edition, a lab-level direct coverage gap, a failed Gateway stage, or a draft that could not publish in publish mode. Wire the Vercel runtime failure logs or a health integration to the team's alert channel if active notification is needed. A missed day is covered by the following run's overlapping lookback, up to 14 days depending on saved history. Dates are unique in the database, so rerunning the same date will not create an extra edition.

## Source and evidence rules

- The [registry](../api/lib/digest/sources.ts) records the frontier lab roster, publisher domains, and feeds, changelogs, or official model-card listings. Basic technical releases, retirements, access changes, pricing, and licensing are in scope.
- Techmeme provides story clusters. AI Weekly's RSS feed points to newsletter issues whose outbound links we follow. Neither aggregator is proof of a claim. Original articles on recognized domains can qualify after direct collection or dated, domain-scoped search. Other domains are review leads.
- Independent evaluations are associated with the exact model version where possible. Later evaluations appear as follow-ups and can link to the archived release. Lab scores are kept separate. The report says when independent testing did not turn up.
- **Worth your time** draws up to two useful pieces from a 14-day window, with author, access, and reading time if available. Opinion is labeled when identifiable. Lightweight excerpts or notes are attributed when Gateway editing is unavailable.
- Source health records dated entries, fetch failures, and coverage gaps. The weekly audit applies a permanent move only when the destination is on the registered publisher's approved hosts and parses as expected. It surfaces repeated discovery leads and unresponsive sources in Admin. Review publisher additions or removals in the registry rather than promoting any linked domain automatically.

Corrections to the registry or parsers are code changes. Vercel does not retry failed invocations automatically. A private draft is kept when too few core sources can be read, and the latest published edition remains visible.


## Google sign-in

Digest Admin shares the existing Supabase Google provider with Higgins 2.0. The same verified owner email and pinned Supabase Auth user UUID are required. The callback uses PKCE and browser-bound state, and returns an HttpOnly, Secure, host-only session cookie. The browser receives no Supabase refresh token or Google token.

1. In the shared Supabase project's **Auth → URL Configuration**, add only the exact Digest host and callback path pattern `https://ai.jbherrera.com/api/digest-auth?**` under **Redirect URLs**. Leave the existing Higgins entries and Site URL unchanged. The per-sign-in state and provider parameters are query values.
2. Set production `DAILY_DIGEST_APP_ORIGIN=https://ai.jbherrera.com` then use the independently verified Higgins owner UUID and email for `DAILY_DIGEST_OWNER_AUTH_ID` and `DAILY_DIGEST_OWNER_EMAIL`. The existing `SUPABASE_URL` and publishable or anon key are sufficient. Do not change Google provider scopes or use a service key for session verification.
3. Verify that the provider will return to this exact callback, then set production `DAILY_DIGEST_AUTH_MODE=google` and redeploy. Until activation the token login remains available. After activation neither the digest token nor the legacy Admin token can authenticate the private digest endpoint, and Google does not grant access to the legacy Admin panels.
4. Visit [Digest Admin](https://ai.jbherrera.com/admin?section=daily-digest) and sign in as the approved owner. Confirm the saved draft and audit load, then sign out. The cron secret and public archive settings do not change.


## Explore Sources recaps and decisions

- **TL;DR** appears directly on the article card using short publisher-feed excerpts. It is labeled **From the feed**, excludes a repeated headline, and does not imply that the whole article was read.
- **Decision Brief** opens on demand with a verdict of Act, Test, Watch, or No action, who it affects, the article evidence, a next step, and a caveat. The article link remains available in every result.
- The brief reads public article text from approved lab, evaluation, and news publishers. Short excerpts, unsupported or unreadable sources, and paywalled text do not produce a recommendation. Common decision types work without an AI key. `DECISION_BRIEF_MODEL` optionally enables structured analysis via AI Gateway, while the narrow article-based rules remain available if generation fails.
