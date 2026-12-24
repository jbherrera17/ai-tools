# Answer visibility audit (AEO prototype)

Run from this repository's root with Python 3.10+:

```sh
python3 scripts/aeo-visibility/audit.py
python3 scripts/aeo-visibility/audit.py --live > /tmp/aeo-baseline.md
python3 scripts/aeo-visibility/audit.py --live --format json > /tmp/aeo-baseline.json
python3 scripts/aeo-visibility/audit.py --observations /path/to/reviewed.csv
python3 -m unittest discover -s scripts/aeo-visibility -v
```

The default command produces a prompt panel without a network request. The optional live audit makes a bounded, sequential set of HTTPS requests to the listed public Synergi AI and Collaborative Capitalism pages, never follows redirects, and uses its own audit identity. It does not crawl links, publish, upload prompts or responses, or use any paid services. It won't fetch a page if its own robots policy is blocked or unknown. 404/410 on robots.txt are treated as no rules; redirects and other unverified statuses stay unknown. A blocked GPTBot is not a blocked OAI-SearchBot. The tool checks the served file; it cannot impersonate a crawler, verify its access through a CDN, or prove indexing. For live access and indexing, verify key URLs through Google Search Console, Bing Webmaster Tools, and authenticated first-party logs if already available. No need to change any crawler policy just to make this report green.

The report reads raw HTML, not a rendered browser. Word counts include navigation and ordinary HTML text that CSS might hide. This is a way to spot a thin initial response, not a target or scoring rule. Check canonical intent and bot-specific scope of directives before treating a flag as a bug. An alias redirect can be correct. The CLI and legacy GET benchmark retain their fixed host list.

## Measure answers, not only access

Copy `scripts/aeo-visibility/observations-example.csv` and replace the synthetic rows. Run the same prompts in the same search-enabled consumer product, locale, and date window, using fresh sessions. Record the run ID as a date/time or a comparable window; log model/mode, observed citation URLs and a short reviewer note in the optional evidence fields. No results are generated in this tool. Don't import private customer examples or transcript excerpts. Keep notes and reports outside the repository unless intentionally cleared.

- **Discovery:** the prompt does not name the brand. Count mentions, recommendations and citations separately. A source link is not a recommendation.
- **Branded accuracy:** use an authoritative current page to check pricing, positioning and availability. Don't merge this bucket into discovery. Set material_error to yes only for a verified material error, not for declining to guess.
- **Owned citation:** inspect a link to an approved domain for the brand, not a link to your competitor or a third-party marketplace. Preserve useful third-party links in evidence notes separately. Flags are entered by a human; the importer does not verify their truth or replay sessions.
- **Unmeasured:** label unavailable or interrupted runs error/skipped and leave the flags blank. A valid answer with no hit is ok with no flags set to yes. API versus consumer, locales and run IDs are separate. With only a few prompts, fractions are directional, not market share; one repeated answer is not proof that an edit changed visibility.
- Next: fix the highest-value verified issue, add a clear answer on one key page, and repeat the identical panel. Track qualified visits or inquiries separately from mentions.

## Take on the Jam post

[The original X post](https://x.com/spreadjam/status/2126441489412808894) proposes a useful operating loop: discover real buyer questions, distinguish branded accuracy from unbranded discovery, separate citations from recommendations, audit access, fix concrete problems and rerun comparable tests. It's also a sales pitch. Neither the size of its checklist nor the subscription pitch proves you need hundreds of prompts, new tools or automated outreach. Don't treat API output as the same as consumer search. Don't infer why a model prefers a source just because that source appears.

Start with these two brands and ten prompts, an inspection of owned pages, and a human check of what answers get wrong. Invest in first-party evidence and clear, crawlable copy before tooling. [Google's guidance](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) says there is no special generative-search schema or llms.txt requirement. [OpenAI's publisher guidance](https://help.openai.com/en/articles/12627856-publishers-and-developers-faq) identifies OAI-SearchBot for search and explains referral attribution. Crawl permission is eligibility, not a promise of inclusion. This read-only prototype does not change website settings, buy placement, post content, or automate consumer apps.

## Web page

Enter a domain or page URL in [AI Search Visibility](https://ai.jbherrera.com/ai-search-visibility). **Build my profile** submits the address to POST `/api/aeo-visibility` as JSON (`{"url":"example.com"}`). It checks one public page over HTTPS on port 443. Queries and fragments are dropped. The server rejects credentials, custom ports, IP literals and nonpublic DNS results. Connections use a validated address with the original TLS hostname. Up to two same-host or www alias redirects are checked, with fresh DNS and robots checks at each step. Other destinations must be submitted separately. Each response has a 768 KiB read budget. Custom audit responses use no-store.

The public form returns partial results when crawler access is uncertain. If /robots.txt returns HTTP 200 with HTML and no apparent crawler directives, the auditor can inspect the submitted page while leaving permissions unknown. An explicit block, potentially mislabeled rules, a truncated policy or a server/network error stops page inspection. The report includes troubleshooting steps and retains policy warnings from earlier redirect hops. The CLI and legacy benchmark still skip pages when the policy is unknown.

## Automated answer benchmark

The form requests a short-lived signed audit ticket. POST /api/aeo-benchmark with action "profile" drafts the editable business name, service, audience, industry and public business location without starting web searches. A location suggestion requires a matching page quote. The target market starts blank and is the only geographic field used to target discovery questions and outreach. Leaving it empty adds no geographic filter. The report records both fields for repeat runs. Review the sample question, edit the form or restore the original draft. Only **Run 15 AI searches** submits action "search" with the confirmed profile. The server validates the profile before reserving search capacity, then streams progress and the report as newline-delimited JSON. On confirmation the browser refreshes the signed audit using the edited topic. Changing the website clears both profile and report. Profile extraction uses up to 5,500 characters from the submitted page. Comparison also receives up to 3,000 characters per sampled internal page. Each of 15 separate AI Gateway conversations gets just its own question with Perplexity web search. Keep the tab open. The first six questions include the identity. The other nine are generic discovery, recommendation and comparison queries. A topic override should be a service or subject without the brand name.

The score averages the unbranded mention and owned citation rates with equal weights. At least six successful unbranded answers are needed. Citation URLs must appear in the answer and in search results. Source domains are not necessarily competitors. AI checks endorsements and flags possible contradictions with the page excerpt for human verification. A failed review leaves those measures unavailable. API outputs vary across runs and are not consumer product rankings. JSON and PDF are created for the current run. The legacy CLI still accepts CSV.

Deployment uses Vercel AI Gateway OIDC or AI_GATEWAY_API_KEY, AEO_MODEL (default anthropic/claude-haiku-4.5), AEO_SIGNING_SECRET (defaults to domain-separated HMAC with CRON_SECRET) and POSTGRES_URL. The quota transaction creates a private aeo_private.usage_counts table on first use. It keeps daily counts keyed by HMAC of the client IP, deletes prior days on the next reservation, and caps attempts at four per IP and thirty total per database day. Profile drafts have a separate limit of twelve per IP and ninety total per day. No report, raw IP or page data is saved in that table. Provider usage is billable. Without quota storage or signing, technical checks still work.

## Action plan and sources

The action plan checks for explicit search crawler blocks and indexing restrictions first. A missing or HTML robots response alone does not establish a block. The report prioritizes specific offer descriptions, primary evidence and independent coverage before routine crawler housekeeping. Compare the same questions after updating the site.

The confirmed topic guides a sample of up to four same-host HTTPS pages from sitemap entries and submitted-page links. The auditor checks robots.txt declarations and falls back to /sitemap.xml. It can sample two children of a sitemap index. Counts cover eligible URLs in the sample, excluding restricted paths. Internal redirects are skipped. Unknown crawler policy stops discovery. The report lists reviewed pages, and a missing match cannot prove content is absent.

The assessment compares reviewed excerpts with unbranded answers in three batches. It checks service quotes against the excerpt and examples against the relevant answer. Fit, comparisons and drafts are interpretations for review. They cannot establish why an answer engine chose an option. The assessment can perform one separate search for potential outreach partners. Its results do not count toward the 15 questions or the score. Confirm program details and editorial requirements directly. The tool sends no outreach and makes no site changes.
