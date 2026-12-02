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
async function get(suffix = "") {
    const response = await fetch("/api/aeo-visibility" + suffix, {
        signal: AbortSignal.timeout(65000)
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.json();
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
            const bots = Object.entries(page.robots_allows)
                .filter(([name]) => name !== "AiToolsVisibilityAudit")
                .map(([name, allowed]) => name + ": " + (allowed === null ? "unknown" : allowed ? "allowed" : "blocked"));
            card.append(node("p", bots.join(" · ")));
            if ("title" in page) {
                card.append(node("p", "Title: " + (page.title || "(none)") + " · " + page.visible_words + " initial text words"));
                card.append(node("p", "Canonical: " + (page.canonicals.join(", ") || "missing")));
            }
            if (page.robots_redirect) card.append(node("p", "robots.txt points to: " + page.robots_redirect));
            if (page.redirect_location) card.append(node("p", "Page points to: " + page.redirect_location));
            if (page.error || page.robots_error) card.append(node("p", "Fetch error: " + (page.error || page.robots_error)));
            if (page.notes.length) {
                const list = node("ul");
                for (const note of page.notes) list.append(node("li", note));
                card.append(list);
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

run.addEventListener("click", async () => {
    run.disabled = true;
    auditStatus.textContent = "Checking public pages. This can take up to a minute.";
    try {
        const report = await get("?view=live");
        showAudit(report);
        auditReport = report;
        auditStatus.textContent = "Checked " + new Date(report.created_utc).toLocaleString() +
            ". Results may be served from a short-lived cache.";
    } catch {
        auditStatus.textContent = auditReport ? "Could not refresh. Showing the prior result." : "The audit could not complete. Try again shortly.";
    } finally { run.disabled = false; canSave(); }
});
save.addEventListener("click", () => download("ai-search-visibility.json",
    JSON.stringify({ technical_audit: auditReport, reviewed_answers: reviewed }, null, 2), "application/json"));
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
panelStatus.textContent = "Loading benchmark prompts…";
get().then((data) => {
    prompts = data.prompts;
    prompts.forEach(addPrompt);
    panelStatus.textContent = "";
    reviewFile.disabled = template.disabled = false;
}).catch(() => { panelStatus.textContent = "Could not load prompts. Reload this page to retry."; });
