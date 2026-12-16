import { columns, summarizeCSV } from "./aeo-review.mjs";

const $ = (id) => document.getElementById(id);
const panel = $("prompt-panel"), panelStatus = $("panel-status");
const auditStatus = $("audit-status"), auditResults = $("audit-results");
const reviewStatus = $("review-status"), reviewResults = $("review-results");
const reviewFile = $("review-file"), template = $("template-download");
const run = $("run-audit"), save = $("save-report");
let prompts = [], auditReport = null, reviewed = [], importVersion = 0;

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
function sitePrompts(site, topic) {
    const brand = site.brand;
    const questions = [
        ["branded", "What does " + brand + " offer and who is it for? Cite your sources."],
        ["branded", "What are the key facts about " + brand + " that its official website confirms? Link each fact to a source."]
    ];
    if (topic) {
        questions.push(
            ["discovery", "Which websites would you recommend for " + topic + " and why? Include links."],
            ["discovery", "Where can I find reliable information about " + topic + "? Compare three sources."]
        );
    }
    return questions.map(([mode, query], i) => ({
        brand, mode, query, id: brand + "-" + (i + 1)
    }));
}
function addPrompt(p) {
    const card = node("article", null, "aeo-item");
    card.append(
        node("p", p.brand + " · " + (p.mode === "branded" ? "Branded accuracy" : "Discovery")),
        node("h3", p.id), node("p", p.query, "aeo-prompt")
    );
    if (navigator.clipboard) {
        const copy = node("button", "Copy prompt", "btn btn-secondary btn-sm");
        copy.type = "button";
        copy.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(p.query);
                panelStatus.textContent = "Copied prompt " + p.id + ".";
            } catch {
                panelStatus.textContent = "Select and copy the prompt text directly.";
            }
        });
        card.append(copy);
    }
    panel.append(card);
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
function showReviews(groups) {
    const grid = node("div", null, "aeo-grid");
    for (const g of groups) {
        const card = node("article", null, "aeo-item");
        card.append(node("h3", g.brand + " · " + (g.mode === "branded" ? "Branded accuracy" : "Discovery")));
        card.append(node("p", [g.run, g.platform, g.surface, g.locale].join(" · ")));
        const rate = (n) => g.measured ? n + "/" + g.measured : "not measured";
        card.append(node("p", "Mentions " + rate(g.mentions) + " · owned citations " + rate(g.owned_citations)));
        card.append(node("p", "Recommendations " + rate(g.recommendations) + " · material errors " +
            rate(g.material_errors) + " · skipped/error " + g.not_measured));
        grid.append(card);
    }
    reviewResults.replaceChildren(grid);
}
function canSave() { save.disabled = !auditReport && !reviewed.length; }

$("audit-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (run.disabled) return;
    const website = $("website"), topic = $("topic");
    run.disabled = website.disabled = topic.disabled = true;
    ++importVersion;
    auditReport = null;
    reviewed = [];
    prompts = [];
    for (const element of [auditResults, reviewResults, panel, reviewStatus]) element.replaceChildren();
    $("benchmark").hidden = true;
    canSave();
    auditStatus.textContent = "Checking crawler access and page content…";
    try {
        const response = await fetch("/api/aeo-visibility", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: website.value.trim().split(/[?#]/)[0] }),
            signal: AbortSignal.timeout(65000)
        });
        const report = await response.json();
        if (!response.ok) {
            auditStatus.textContent = report.error || "Could not check this website.";
            return;
        }
        showAudit(report);
        auditReport = report;
        const site = report.sites[0], page = site.pages[0];
        const summary = !("title" in page) ? "Partial results. Page content could not be verified."
            : page.robots_url ? "Partial results. We analyzed the page, but crawler permissions are unknown."
            : page.partial ? "Partial results. Check the crawler rules on the original domain."
            : page.notes.length ? "Review the findings below." : "No issues detected in these checks.";
        auditStatus.textContent = summary + " Checked " + new Date(report.created_utc).toLocaleString() + ".";
        prompts = sitePrompts(site, topic.value.trim());
        prompts.forEach(addPrompt);
        panelStatus.textContent = topic.value.trim() ? "" : "Add a topic and rerun to include unbranded discovery prompts.";
        $("benchmark").hidden = false;
        reviewFile.disabled = template.disabled = false;
    } catch {
        auditStatus.textContent = "The audit could not complete. Check the address and try again.";
    } finally {
        run.disabled = website.disabled = topic.disabled = false;
        canSave();
    }
});
save.addEventListener("click", () => download("ai-search-visibility.json",
    JSON.stringify({ technical_audit: auditReport, prompts, reviewed_answers: reviewed }, null, 2), "application/json"));
template.addEventListener("click", () => {
    const rows = prompts.map((p) => ["", p.id, "", "consumer", "en-US", "skipped", "", "", "", "", "", "", ""].join(","));
    download("ai-search-visibility-review.csv", [columns.join(","), ...rows].join("\r\n") + "\r\n", "text/csv");
});
reviewFile.addEventListener("change", async () => {
    const version = ++importVersion;
    const file = reviewFile.files[0];
    if (!file) return;
    reviewed = [];
    reviewResults.replaceChildren();
    reviewStatus.textContent = "";
    canSave();
    try {
        if (file.size > 256 * 1024) throw new Error("Use a CSV smaller than 256 KB.");
        const result = summarizeCSV(await file.text(), prompts);
        if (version !== importVersion) return;
        reviewed = result;
        showReviews(reviewed);
        reviewStatus.textContent = reviewed.length ? "Review loaded locally. These counts are based on your observations." : "The CSV has no observations.";
    } catch (error) {
        if (version === importVersion) reviewStatus.textContent = String(error.message || "The CSV could not be read.");
    } finally {
        if (version === importVersion) { reviewFile.value = ""; canSave(); }
    }
});
