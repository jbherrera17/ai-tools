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

The report reads raw HTML, not a rendered browser. Word counts include navigation and ordinary HTML text that CSS might hide. This is a way to spot a thin initial response, not a target or scoring rule. Check canonical intent and bot-specific scope of directives before treating a flag as a bug. An alias redirect can be correct. Hostnames are approved explicitly in code; there is no public endpoint or arbitrary fetch feature.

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

Open [AI Search Visibility](https://ai.jbherrera.com/ai-search-visibility) in AI Tools. Use **Run live audit** for raw-HTML and robots checks, or copy one of the ten benchmark prompts to your chosen search-enabled surface. The technical report shows when its results were checked and can be served from a short-lived shared cache. An intentional move from the apex book hostname to www remains a redirect in the audit; the two www checks evaluate the real served policy separately.

Use **Download review CSV template** to record verified answers, then import it on the same page. Fill in run ID and platform for each observation; unused template rows are ignored. The importer computes counts in the browser, never uploads the CSV, and does not persist it across page loads. Save the original CSV separately if you want to retain citations or reviewer notes. **Download report** saves the technical results and any reviewed aggregate counts to JSON. The API has no arbitrary URL input, does not follow redirects, does not run AI models and requires no new keys.
