// Browser-only import of independently reviewed answer observations.
export const columns = ["run_id", "prompt_id", "platform", "surface", "locale", "status",
    "mentioned", "cited_owned_url", "recommended", "material_error", "model_mode", "citation_urls", "notes"];

function parseCSV(text) {
    const records = [];
    let row = [], field = "", quoted = false, endedQuote = false;
    text = text.replace(/^\uFEFF/, "");
    function endField() {
        row.push(field);
        field = "";
        endedQuote = false;
    }
    function endRow() {
        endField();
        if (row.some((value) => value.trim())) records.push(row);
        row = [];
    }
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (quoted) {
            if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
            else if (ch === '"') { quoted = false; endedQuote = true; }
            else field += ch;
        } else if (ch === ",") endField();
        else if (ch === "\r" || ch === "\n") {
            if (ch === "\r" && text[i + 1] === "\n") i++;
            endRow();
        } else if (ch === '"' && !field && !endedQuote) quoted = true;
        else if (endedQuote || ch === '"') throw new Error("Check the CSV quoting.");
        else field += ch;
    }
    if (quoted) throw new Error("A CSV field has no closing quote.");
    if (field || row.length || endedQuote) endRow();
    return records;
}

export function summarizeCSV(text, prompts) {
    const [header, ...rows] = parseCSV(text);
    if (!header || new Set(header).size !== header.length || !columns.slice(0, 10).every((c) => header.includes(c))) {
        throw new Error("Use the review CSV template. Required columns are missing or duplicated.");
    }
    const definitions = new Map(prompts.map((prompt) => [prompt.id, prompt]));
    const groups = new Map(), seen = new Set();
    for (const [index, values] of rows.entries()) {
        const fail = (why) => { throw new Error("Observation " + (index + 1) + ": " + why); };
        if (values.length !== header.length) fail("column count does not match the header.");
        const row = Object.fromEntries(header.map((key, i) => [key, values[i].trim()]));
        const { run_id: run, platform, locale, surface, status } = row;
        // Ignore untouched placeholders in the blank review template.
        if (status === "skipped" && !run && !platform &&
            columns.slice(6).every((column) => !row[column])) continue;
        const prompt = definitions.get(row.prompt_id);
        if (!run || !platform || !locale || !["consumer", "api"].includes(surface) || !prompt) {
            fail("supply a run ID, supported prompt ID, platform, locale, and consumer or api.");
        }
        const scope = [run, platform.toLowerCase(), surface, locale.toLowerCase()];
        const key = JSON.stringify([...scope, prompt.id]);
        if (seen.has(key)) fail("duplicate run, platform, surface, locale and prompt.");
        seen.add(key);
        const groupKey = JSON.stringify([...scope, prompt.brand, prompt.mode]);
        const group = groups.get(groupKey) || {
            run, platform, surface, locale, brand: prompt.brand, mode: prompt.mode,
            measured: 0, mentions: 0, owned_citations: 0, recommendations: 0, material_errors: 0, not_measured: 0
        };
        if (status === "error" || status === "skipped") group.not_measured++;
        else if (status === "ok") {
            const flags = columns.slice(6, 10).map((key) => row[key].toLowerCase());
            if (flags.some((flag) => !["yes", "no"].includes(flag))) fail("reviewed flags must be yes or no.");
            if (flags[2] === "yes" && flags[0] === "no") fail("a recommendation must also be a mention.");
            group.measured++;
            ["mentions", "owned_citations", "recommendations", "material_errors"].forEach((key, i) => {
                group[key] += Number(flags[i] === "yes");
            });
        } else fail("status must be ok, skipped, or error.");
        groups.set(groupKey, group);
    }
    return [...groups.values()];
}
