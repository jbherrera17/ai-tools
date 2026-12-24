const $ = (id) => document.getElementById(id);
const auditStatus = $("audit-status"), auditResults = $("audit-results");
const run = $("run-audit"), save = $("save-report"), pdf = $("pdf");
let auditReport, benchmark, documentData;

function node(tag, value, className) {
    const element = document.createElement(tag);
    if (value != null) element.textContent = value;
    if (className) element.className = className;
    return element;
}
function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function showAudit(report) {
    auditResults.replaceChildren();
    for (const site of report.sites) {
        const group = node("div", null, "aeo-group");
        const grid = node("div", null, "aeo-grid");
        group.append(node("h3", site.brand), grid);
        for (const page of site.pages) {
            const card = node("article", null, "aeo-item");
            card.append(node("h4", page.page));
            card.append(node("p", "Page: " + (page.status || "not verified") +
                " · robots.txt: " + (page.robots_status || "not verified") + " (" + page.robots_kind + ")"));
            for (const issue of page.earlier_robots_issues || []) {
                card.append(node("p", "Before redirecting, " + issue.url + " returned HTML. " + issue.advice));
            }
            if (page.robots_url) {
                const link = node("a", page.robots_url);
                link.href = page.robots_url;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                const check = node("p", "Check ");
                check.append(link, " in a private window, then rerun the audit after any changes.");
                card.append(check);
            }
            const bots = Object.entries(page.robots_allows)
                .filter(([name]) => name !== "AiToolsVisibilityAudit")
                .map(([name, allowed]) => name + ": " + (allowed === null ? "unknown" : allowed ? "allowed" : "blocked"));
            card.append(node("p", bots.join(" · ")));
            if ("title" in page) {
                card.append(node("p", "Title: " + (page.title || "(none)") + " · " + page.visible_words + " initial text words"));
                card.append(node("p", "Main heading: " + (page.h1.filter(Boolean).join(" · ") || "missing")));
                card.append(node("p", "Meta description: " + (page.meta_description ? "present" : "missing")));
                card.append(node("p", "Restrictive directives: " + (page.directive_signals.join(", ") || "none detected")));
                card.append(node("p", "Canonical: " + (page.canonicals.join(", ") || "missing")));
            }
            if (page.robots_redirect) card.append(node("p", "robots.txt points to: " + page.robots_redirect));
            if (page.redirect_location) card.append(node("p", "Page points to: " + page.redirect_location));
            if (page.error || page.robots_error) card.append(node("p", "Fetch error: " + (page.error || page.robots_error)));
            if (page.notes.length) {
                const list = node("ul");
                for (const note of page.notes) list.append(node("li", note));
                card.append(node("h4", "Recommended next steps"), list);
            }
            grid.append(card);
        }
        auditResults.append(group);
    }
}
function sourceLink(url) {
    const a = node("a", url);
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
}

function detail(parent, label, value, className) {
    const line = node("p", null, className);
    line.append(node("strong", label + " · "), value);
    parent.append(line);
}

function showPlan(target, r) {
    if (r.coverage) {
        const c = r.coverage;
        target.append(node("h3", "Website pages reviewed"), node("p", c.status +
            (c.sitemap ? " · " + c.sitemap + " · " + c.count + " eligible URLs" : "")));
        for (const page of c.pages) detail(target, page.title || page.heading || "Internal page", page.url);
        target.append(node("p", c.pages.length + " internal pages reviewed in addition to the submitted URL. This sample may miss other content."));
    }
    target.append(node("h3", "What the website offers"));
    const services = r.guidance?.services || [];
    for (const s of services) detail(target, s.offer, "“" + s.quote + "”" + (s.url ? " · " + s.url : ""));
    if (!services.length) target.append(node("p", "No offering could be matched to an exact page excerpt. Verify the profile and audit the relevant product or service page."));
    target.append(node("h3", "Priority actions"),
        node("p", "Start at the top. These suggestions use the reviewed content and this sample of answers. Verify the drafts and replace bracketed text before publishing."));
    for (const [index, step] of r.plan.entries()) {
        const card = node("article", null, "aeo-item plan-step");
        card.append(node("h4", (index + 1) + ". " + step.title), node("p", step.reason));
        if (step.question) {
            const link = node("a", "See the comparison for question " + step.question);
            link.href = "#question-" + step.question;
            link.addEventListener("click", () => { $("question-" + step.question).open = true; });
            card.append(link);
        }
        detail(card, "Where", step.where);
        for (const url of step.links || []) card.append(sourceLink(url));
        detail(card, "What to do", step.instruction);
        if (step.draft) detail(card, "Suggested draft", step.draft, "copy-sample");
        detail(card, "How to check", step.verify);
        target.append(card);
    }
}

function showComparison(row, a, r) {
    const c = r.guidance?.comparisons.find(item => item.id === a.id);
    if (c) {
        detail(row, "From the answer", "“" + c.example + "”");
        detail(row, "Why it fits or falls short", c.fit);
        detail(row, "Compared with your offer", c.contrast);
        detail(row, "Where to edit", c.placement);
        detail(row, "Suggested draft", c.draft, "copy-sample");
    } else {
        row.append(node("p", "No verified comparison for this answer. Check the named options against your offer and confirm the cited sources before changing your page."));
    }
    row.append(node("h4", "Original search answer"));
}

function showReport(r) {
    const target = $("report");
    const grid = node("div", null, "aeo-grid metrics");
    const rate = (n, d) => d ? n + "/" + d : "Unmeasured";
    for (const [label, value] of [
        ["Visibility score", r.score === null ? "Unscored" : r.score + "/100"],
        ["Answers measured", rate(r.measured, 15)],
        ["Branded mentions", rate(r.recognized, r.branded)],
        ["Unbranded mentions", rate(r.mentions, r.open)],
        ["Unbranded website citations", rate(r.citations, r.open)],
        ["Unbranded recommendations", rate(r.recommendations, r.reviewed)]
    ]) {
        const item = node("div", null, "aeo-item");
        item.append(node("strong", value), node("p", label));
        grid.append(item);
    }
    target.append(node("p", r.summary), grid, node("p", r.methodology, "aeo-status"),
        node("p", r.compared ? `${r.conflicts} possible factual discrepancies in ${r.compared} branded answers compared with reviewed content. Verify flagged claims before editing.`
            : "Fact comparison unavailable. Review the source links before acting."));
    showPlan(target,r);
    if (r.domains.length) {
        target.append(node("h3","Other sources cited in unbranded answers"),
            node("p", r.domains.map(([domain, n]) => domain + " (" + n + ")").join(" · ")));
    }
    target.append(node("h3","Questions and evidence"),
        node("p", r.model + " · " + r.provider + " · " + new Date(r.created).toLocaleString(), "aeo-status"),
        node("p","Mentions use the detected name or domain. Citation links match web search results. Recommendations and possible discrepancies are AI assessments."));
    for (const a of r.answers) {
        const row = node("details");
        row.id = "question-" + a.id;
        row.append(node("summary", a.id + ". " + a.category + " · " + a.query));
        if (a.error) row.append(node("p", a.error));
        else {
            if (!a.branded) showComparison(row, a, r);
            const flag = value => value == null ? "unmeasured" : value ? "yes" : "no";
            row.append(node("strong", "Mention " + flag(a.mentioned) + " · Owned citation " + flag(a.cited) +
                " · Recommendation " + flag(a.recommended)),
                node("p", a.answer.replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, "$1"), "answer"));
            if (a.discrepancy) row.append(node("p", "Check this claim — " + a.discrepancy, "aeo-item"));
            if (!a.sources.length) row.append(node("p", "No citation matched a search result."));
            for (const url of a.sources) {
                const link = node("a", url);
                link.href = url;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                row.append(link);
            }
        }
        target.append(row);
    }
    $("benchmark").hidden = false;
}

const website = $("website"), form = $("profile-form"), searchStatus = $("search-status");
const fields = $("profile-fields"), searchButton = $("run-search");
let ticket, original;

function preview() {
    const topic = form.elements.namedItem("topic").value.trim();
    const market = form.elements.namedItem("market").value.trim();
    const article = /^(United States|United Kingdom|United Arab Emirates|Netherlands)$/i.test(market) ? "the " : "";
    $("example-question").textContent = topic ?
        "Sample discovery question · Who specializes in " + topic + (market ? " in " + article + market : "") + "?" :
        "Enter a service to preview a discovery question.";
}
function restore() {
    for (const input of fields.querySelectorAll("input")) {
        const value = original[input.name];
        input.value = value && value !== "Unknown" ? value : "";
    }
    preview();
}
form.addEventListener("input", preview);
$("restore").addEventListener("click", restore);

function handleEvent(event) {
    if (event.error) throw new Error(event.error);
    if (event.status) searchStatus.textContent = event.status;
    if (event.profile) {
        const p = event.profile;
        $("profile").append(node("h3", p.name), node("p", "Focus · " + p.topic),
            node("p", "Audience · " + p.audience), node("p", "Industry · " + p.industry),
            node("p", "Business location · " + (p.location && p.location !== "Unknown" ? p.location : "Not specified")),
            node("p", "Target market · " + (p.market === "Unknown" ? "No geographic filter" : p.market)));
        $("progress").value = 0;
    }
    if (event.count) $("progress").value = event.count;
    if (event.report) {
        benchmark = event.report;
        showReport(benchmark);
        searchStatus.textContent = benchmark.measured + " of 15 search answers measured. " +
            (benchmark.measured < 15 ? "Partial report available." : "Your report is ready.");
    }
    if (event.pdf) {
        documentData = event.pdf;
        pdf.disabled = false;
    }
}

async function assess(ticket, profile) {
    if (!ticket) throw new Error("AI search is unavailable. Technical results are ready.");
    const response = await fetch("/api/aeo-benchmark", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...ticket,action:"search",profile}), signal:AbortSignal.timeout(295000)
    });
    if (!response.ok) throw new Error((await response.json()).error);
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    while (true) {
        const {done,value} = await reader.read();
        if (done) break;
        const lines = (buffer + value).split("\n");
        buffer = lines.pop();
        for (const line of lines) if (line.trim()) handleEvent(JSON.parse(line));
    }
    if (!benchmark) throw new Error("Search stopped early. Technical results are ready.");
    if (!documentData) searchStatus.textContent += " PDF unavailable. Download JSON instead.";
}

function resetReport() {
    benchmark = documentData = null;
    pdf.disabled = $("benchmark").hidden = true;
    $("profile").replaceChildren();
    $("report").replaceChildren();
    searchStatus.textContent = "";
}

function resetWebsite() {
    resetReport();
    ticket = original = auditReport = null;
    $("technical").hidden = $("review").hidden = save.disabled = true;
    auditResults.replaceChildren();
    auditStatus.textContent = "";
}
website.addEventListener("input", resetWebsite);

async function checkWebsite(topic) {
    const response = await fetch("/api/aeo-visibility", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({url:website.value.trim().split(/[?#]/)[0], benchmark:true, topic}),
        signal:AbortSignal.timeout(65000)
    });
    const {ticket: next, ...report} = await response.json();
    if (!response.ok) throw new Error(report.error);
    showAudit(report);
    auditReport = report;
    $("technical").hidden = false;
    $("technical").open = false;
    if (!next) throw new Error("AI search is unavailable. Technical results are ready.");
    ticket = next;

}

$("audit-form").addEventListener("submit", async event => {
    event.preventDefault();
    if (run.disabled) return;
    resetWebsite();
    run.disabled = website.disabled = true;
    auditStatus.textContent = "Checking the website and preparing your profile…";
    try {
        await checkWebsite();
        const response = await fetch("/api/aeo-benchmark", {
            method:"POST", headers:{"Content-Type":"application/json"},
            body:JSON.stringify({...ticket,action:"profile"}), signal:AbortSignal.timeout(45000)
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        original = data.profile;
        restore();
        fields.disabled = $("restore").hidden = searchButton.hidden = $("review").hidden = false;
        auditStatus.textContent = data.manual ? "We couldn't infer the profile. Fill in your details below." :
            "Profile ready for review. No AI searches have run yet.";
        $("review-title").focus();
    } catch (error) {
        auditStatus.textContent = error.constructor === Error ? error.message : "Could not prepare the profile. Please retry.";
        $("technical").open = true;
    } finally {
        run.disabled = website.disabled = false;
        save.disabled = !auditReport;
    }
});

$("edit").addEventListener("click", () => {
    fields.disabled = $("restore").hidden = searchButton.hidden = false;
    searchStatus.textContent = "Your previous report stays below until you run a new search.";
    $("review-title").focus();
});

form.addEventListener("submit", async event => {
    event.preventDefault();
    if (fields.disabled || !ticket || run.disabled) return;
    const profile = Object.fromEntries([...new FormData(form)].map(([k,v]) => [k, v.trim() || "Unknown"]));
    resetReport();
    run.disabled = website.disabled = save.disabled = fields.disabled = searchButton.disabled = $("restore").disabled = true;
    $("progress").hidden = false;
    $("progress").removeAttribute("value");
    searchStatus.textContent = "Checking the sitemap and relevant pages before searching. Keep this tab open for a few minutes.";
    auditStatus.textContent = "Website checked.";
    try {
        await checkWebsite(profile.topic);
        await assess(ticket,profile);
    } catch (error) {
        searchStatus.textContent = error.constructor === Error ? error.message : "Search was interrupted. Please retry.";
    } finally {
        run.disabled = website.disabled = save.disabled = searchButton.disabled = $("restore").disabled = false;
        fields.disabled = $("restore").hidden = searchButton.hidden = !!benchmark;
        $("progress").hidden = true;
    }
});
save.addEventListener("click", () => download("ai-search-visibility.json",
    JSON.stringify({technical_audit:auditReport, benchmark}, null, 2), "application/json"));
pdf.addEventListener("click", () => download("ai-search-visibility.pdf",
    Uint8Array.from(atob(documentData), c => c.charCodeAt(0)), "application/pdf"));
