# Initial visibility checks: 2026-12-01T05:42:10+00:00

This is a point-in-time public HTTP observation made from the Mac, not a Search Console or AI-answer benchmark. Time shown is UTC.

| Priority | URL | Observed | Next verification |
| --- | --- | --- | --- |
| First | https://www.collaborativecapitalism.guide/robots.txt | HTTP 200 with `text/html` and the book site's HTML, not a plain-text robots policy. The bare-domain robots URL redirects to this URL. The audit therefore did not fetch the book pages. This is not evidence the site is blocked. | Confirm the intended production hostname and serve a real robots.txt there, or return a deliberate not-found response if there should be no rules. Check index status and canonical URLs for the home and buy pages. |
| First | https://synergiai.com/ | HTTP 200 with a 114-byte shell that sends browsers to `/lander` by JavaScript. There is no Synergi page text or canonical in that response. | Verify whether this domain is meant to represent the brand; if so and ownership is confirmed, make it redirect server-side to the intended primary site. Do not infer who owns or controls it from the response. |
| Next | https://synergiai.io/pricing and https://synergiai.io/mastermind | HTTP 200 with initial HTML text and no HTML canonical declaration on the observed pages. | Check Google’s selected canonical and URL variants; add a self-canonical only if these are the intended unique indexable URLs. No observed exclusion. |
| Baseline | https://synergiai.io/ | HTTP 200 with initial HTML, a self-canonical, and no restrictive snippet/index directives observed. The served robots rules allow Googlebot, Bingbot and OAI-SearchBot for the inspected public .io pages. | Do not assume indexing or ranking from this. Check URLs in the relevant consoles and run the separate branded and discovery answer panel. |

No consumer answer panel was run or scored. Start with the branded questions about Insight 360 scope/pricing and the book's title and availability before comparing discovery. Use consistent product, date and locale; keep the evidence local. [Audit instructions](aeo-visibility-audit.md).
