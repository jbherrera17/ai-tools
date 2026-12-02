export const blank = {
    context: {subject:"",audience:"",shiftDate:"",shiftSource:"",shiftNote:""},
    product: [],
    distribution: [],
    content: [],
    test: {channel:"",start:"",hypothesis:"",metric:"",direction:"higher",baseline:"",target:"",actual:"",guardrail:""},
    example: false
};
const DAY = 86400000;
const clean = (v) => String(v ?? "").trim();
const num = (v) => clean(v) && /^\d+(?:\.\d+)?$/.test(clean(v)) && Number.isFinite(Number(v)) ? Number(v) : null;
const date = (value) => {
    const s = clean(value);
    if (!/^\d{4}-\d\d-\d\d$/.test(s)) return null;
    const ms = Date.parse(s);
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10) === s ? ms : null;
};
const stamp = (ms) => new Date(ms).toISOString().slice(0,10);
const display = (n) => Number(n.toPrecision(7)).toString();

export function publicLink(value) {
    try {
        const u = new URL(clean(value));
        return ["http:","https:"].includes(u.protocol) && !u.username && !u.password ? u.href : "";
    } catch { return ""; }
}
export function relativeMove(move, anchor) {
    const m = date(move), a = date(anchor);
    if (m === null || a === null) return "Timing unknown";
    const gap = (m-a)/DAY;
    return gap ? Math.abs(gap) + (Math.abs(gap) === 1 ? " day " : " days ") + (gap < 0 ? "before" : "after") + " the shift" : "Same day as the shift";
}
export function contentSignal(row) {
    const candidate = num(row.views);
    const raw = clean(row.recent);
    const parts = raw ? raw.split(/[,;\s]+/) : [];
    const values = parts.map(num);
    if (candidate === null || values.length < 3 || values.length > 100 || values.includes(null)) {
        return {text:"Enter candidate views and 3–100 comparable counts (no thousands separators).",ratio:null};
    }
    values.sort((a,b) => a-b);
    const middle = Math.floor(values.length/2);
    const med = values.length % 2 ? values[middle] : values[middle-1]/2 + values[middle]/2;
    if (!med) return {text:"Median is zero; no comparison ratio.",ratio:null};
    const ratio = candidate/med;
    if (!Number.isFinite(ratio)) return {text:"Counts exceed the supported range.",ratio:null};
    return {ratio,text:"Median " + display(med) + " (" + values.length + " videos) · " + display(ratio) +
        "× · " + (ratio >= 2 ? "shortlist signal" : "below 2× shortlist threshold")};
}
export function repeats(rows) {
    const formats = new Map();
    for (const row of rows) {
        const format = clean(row.format), channel = clean(row.channel).toLowerCase(),
            source = publicLink(row.source);
        if (!format || !channel || !source || !(contentSignal(row).ratio >= 2)) continue;
        const key = format.toLowerCase(), v = formats.get(key) || {format, channels:new Map()};
        if (![...v.channels.values()].includes(source)) v.channels.set(channel,source);
        formats.set(key,v);
    }
    return [...formats.values()].filter(f=>f.channels.size>=2).map(f=>f.format);
}
export function experiment(test) {
    const start = date(test.start);
    const window = start === null ? "" : stamp(start) + " through " + stamp(start + 13*DAY) +
        " inclusive; review " + stamp(start + 14*DAY);
    const baseline = num(test.baseline), target = num(test.target), actual = num(test.actual);
    if (baseline === null || target === null) return {window,text:"Set a comparable baseline and success threshold."};
    const lower = test.direction === "lower";
    if (lower ? target >= baseline : target <= baseline) return {window,text:"Set a threshold that improves on the baseline."};
    if (!window || ![test.channel,test.hypothesis,test.metric,test.guardrail].every(clean)) {
        return {window,text:"Complete the test plan before interpreting results."};
    }
    if (actual === null) return {window,text:"Test defined. Record the measured result after the window closes."};
    const met = lower ? actual <= target : actual >= target;
    return {window,text:(met ? "Threshold met." : "Threshold not met.") + " Review the guardrail and comparable window before deciding what to do next."};
}
function md(value) {
    return clean(value).replace(/\s+/g," ").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
        .replace(/[\\`*_{}\[\]()#+!|]/g, "\\$&");
}
const def = (value) => md(value) || "Not recorded";
const link = (value) => {const u=publicLink(value);return u ? "<" + u.replaceAll("<","%3C").replaceAll(">","%3E") + ">" : "No public URL supplied";};
const use = (rows) => rows.filter(r=>Object.values(r).some(clean));
const confidence = (row, needsDate=false) => row.confidence === "inferred" ? "Inference"
    : row.confidence === "observed" && publicLink(row.source) && (!needsDate || date(row.date) !== null)
        ? "Observed (source supplied; verify it)" : "Unverified";

export function brief(state) {
    const c=state.context, t=state.test, x=experiment(t);
    const product=use(state.product), moves=use(state.distribution), content=use(state.content);
    const format=repeats(content);
    const rows = [
        "# Growth Pattern Lab: " + (md(c.subject) || "Untitled study"), "",
        ...(state.example ? ["> Based on a fictional example. Entries and numbers are illustrative, not competitor or Synergi AI results.", ""] : []),
        "**Our offer and audience:** " + def(c.audience), "",
        "## Product evidence", "",
        ...(product.length ? product.flatMap(r=>["- **"+confidence(r)+":** "+def(r.note)+" ("+link(r.source)+")",
            "  - What might transfer: "+def(r.transfer)]) : ["No product evidence entered."]), "",
        "## Distribution timeline", "",
        "**Reported shift:** " + def(c.shiftDate) + " · " + def(c.shiftNote) + " · " + link(c.shiftSource), "",
        "Timing is not attribution. Estimate, source scope and missing channels matter.", "",
        ...(moves.length ? [...moves].sort((a,b)=>(date(a.date) ?? Infinity)-(date(b.date) ?? Infinity)).map(r=>
            "- **"+def(r.date)+" · "+def(r.channel)+" · "+confidence(r,true)+":** "+def(r.note)+" ("+
             relativeMove(r.date,c.shiftDate)+"; "+link(r.source)+")") : ["No dated moves entered."]), "",
        "## Content benchmarks", "",
        ...(content.length ? content.map(r=>"- **"+def(r.channel)+" · "+def(r.format)+":** "+contentSignal(r).text+
            " ("+link(r.source)+"); fit or dependencies: "+def(r.fit)) : ["No content entered."]),
        "Cross-channel shortlist: " + (format.map(md).join(", ") || "No format yet clears 2× on two distinct sourced channels."),
        "View outliers are not proof of conversions or repeatability.", "", "## 14-day experiment", "",
        "- Channel: "+def(t.channel), "- Hypothesis and own angle: "+def(t.hypothesis),
        "- Window: "+(x.window||"Not set"), "- One metric: "+def(t.metric), "- Direction: "+(t.direction==="lower"?"lower":"higher")+" is better",
        "- Comparable baseline: "+def(t.baseline), "- Success threshold: "+def(t.target), "- Observed result: "+def(t.actual),
        "- Guardrail and measurement: "+def(t.guardrail), "- Review: "+x.text, "",
        "Method inspired by [Simon Scrapes’s video](https://www.youtube.com/watch?v=xTTSg5qeJ6w).", ""
    ];
    return rows.join("\n");
}
