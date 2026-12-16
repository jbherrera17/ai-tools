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
        node("p", r.compared ? `${r.conflicts} possible factual discrepancies in ${r.compared} branded answers compared with the page excerpt. Verify flagged claims before editing.`
            : "Fact comparison unavailable. Review the source links before acting."));
    const actions = node("ol");
    r.actions.forEach(a => actions.append(node("li", a)));
    target.append(node("h3", "Priority actions"), actions);
    if (r.domains.length) {
        target.append(node("h3","Other sources cited in unbranded answers"),
            node("p", r.domains.map(([domain, n]) => domain + " (" + n + ")").join(" · ")));
    }
    target.append(node("h3","Questions and evidence"),
        node("p", r.model + " · " + r.provider + " · " + new Date(r.created).toLocaleString(), "aeo-status"),
        node("p","Mentions use the detected name or domain. Citation links match web search results. Recommendations and possible discrepancies are AI assessments."));
    for (const a of r.answers) {
        const row = node("details");
        row.append(node("summary", a.id + ". " + a.category + " · " + a.query));
        if (a.error) row.append(node("p", a.error));
        else {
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

function handleEvent(event) {
    if (event.error) throw new Error(event.error);
    if (event.status) auditStatus.textContent = event.status;
    if (event.profile) {
        const p = event.profile;
        $("profile").append(node("h3", p.name), node("p", "Focus · " + p.topic),
            node("p", "Audience · " + p.audience), node("p", "Industry · " + p.industry + " · Market · " + p.market));
        $("progress").value = 0;
    }
    if (event.count) $("progress").value = event.count;
    if (event.report) {
        benchmark = event.report;
        showReport(benchmark);
        auditStatus.textContent = benchmark.measured + " of 15 search answers measured. " +
            (benchmark.measured < 15 ? "Partial report available." : "Your report is ready.");
    }
    if (event.pdf) {
        documentData = event.pdf;
        pdf.disabled = false;
    }
}

async function assess(ticket, topic) {
    if (!ticket) throw new Error("AI search is unavailable. Technical results are ready.");
    const response = await fetch("/api/aeo-benchmark", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...ticket,topic}), signal:AbortSignal.timeout(295000)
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
    if (!documentData) auditStatus.textContent += " PDF unavailable. Download JSON instead.";
}

$("audit-form").addEventListener("submit", async event => {
    event.preventDefault();
    if (run.disabled) return;
    const website = $("website"), topic = $("topic");
    run.disabled = website.disabled = topic.disabled = pdf.disabled = save.disabled = true;
    auditReport = benchmark = documentData = null;
    $("benchmark").hidden = $("technical").hidden = true;
    $("progress").hidden = false;
    $("progress").removeAttribute("value");
    for (const el of [auditResults, $("profile"), $("report")]) el.replaceChildren();
    auditStatus.textContent = "Checking the website. Keep this tab open for a few minutes.";
    try {
        const response = await fetch("/api/aeo-visibility", {
            method:"POST", headers:{"Content-Type":"application/json"},
            body:JSON.stringify({url:website.value.trim().split(/[?#]/)[0], benchmark:true}),
            signal:AbortSignal.timeout(65000)
        });
        const {ticket, ...report} = await response.json();
        if (!response.ok) throw new Error(report.error);
        showAudit(report);
        auditReport = report;
        $("technical").hidden = false;
        $("technical").open = false;
        await assess(ticket, topic.value.trim());
    } catch (error) {
        auditStatus.textContent = error.constructor === Error ? error.message :
            "The assessment was interrupted. Please retry later.";
        $("technical").open = true;
    } finally {
        run.disabled = website.disabled = topic.disabled = false;
        save.disabled = !auditReport;
        $("progress").hidden = true;
    }
});
save.addEventListener("click", () => download("ai-search-visibility.json",
    JSON.stringify({technical_audit:auditReport, benchmark}, null, 2), "application/json"));
pdf.addEventListener("click", () => download("ai-search-visibility.pdf",
    Uint8Array.from(atob(documentData), c => c.charCodeAt(0)), "application/pdf"));
