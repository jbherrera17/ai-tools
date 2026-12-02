import { blank, brief, contentSignal, experiment, relativeMove } from "./growth-pattern-core.mjs";

const $ = (id) => document.getElementById(id);
const form = $("growth-study"), key = "ai-tools.growth-pattern-lab.v1";
const rowFields = {
    product: [
        ["confidence","Evidence status","select"],["source","Public source URL","url"],
        ["note","What you saw or infer","textarea"],["transfer","What might transfer to your offer","textarea"]
    ],
    distribution: [
        ["date","Move date","date"],["channel","Channel or move type","text"],
        ["confidence","Evidence status","select"],["source","Public source URL","url"],["note","What happened","textarea"]
    ],
    content: [
        ["channel","Channel name","text"],["format","Format label (use the same label across channels)","text"],
        ["views","Candidate view count","number"],["recent","Comparable view counts, separated by commas","text"],
        ["source","Public candidate video URL","url"],["fit","Why it fits, or what assets it requires","textarea"]
    ]
};
const example = {
    example:true,
    context:{subject:"Northstar Workflow Studio (fictional)",audience:"Insight 360 for small professional services firms",shiftDate:"2026-10-20",shiftSource:"",shiftNote:"Illustrative shift in estimated organic visits; no signup or revenue data."},
    product:[{confidence:"inferred",note:"A sample assessment might lower the cost of taking the first step.",transfer:"Show an original 3-question readiness check and what the results mean."}],
    distribution:[{date:"2026-10-07",channel:"Search / landing page",confidence:"unverified",note:"Fictional launch of a page answering a specific buyer question."},
        {date:"2026-10-25",channel:"Partner newsletter",confidence:"unverified",note:"Fictional mention; referral and conversion data unavailable."}],
    content:[{channel:"Fictional Practice Video",format:"Workflow teardown",views:"4800",recent:"1500,1600,1800,1900,2100",fit:"Use our own example, not their visuals or claims."},
        {channel:"Fictional Operations Notes",format:"Workflow teardown",views:"3600",recent:"1000,1200,1350,1400,1600",fit:"Separate video audiences; treat the format as a lead only."}],
    test:{channel:"LinkedIn organic",start:"2027-01-04",hypothesis:"If we publish two annotated workflow teardowns using our own fictional small-firm example, more qualified leaders will book an Insight 360 diagnostic than in the prior comparable window.",metric:"Qualified diagnostic bookings",direction:"higher",baseline:"2",target:"4",actual:"",guardrail:"Use the same 14-day attribution window and qualification rules. No paid boosts or client-identifiable details."}
};
const fresh = () => structuredClone(blank);
let state = fresh();
let storageAvailable = true;
try {
    const saved = JSON.parse(sessionStorage.getItem(key) || "null");
    if (saved && typeof saved === "object") {
        for (const lane of Object.keys(rowFields)) {
            if (Array.isArray(saved[lane])) state[lane] = saved[lane].slice(0,30).filter(x=>x && typeof x==="object");
        }
        for (const group of ["context","test"]) for (const k of Object.keys(state[group])) {
            if (typeof saved[group]?.[k] === "string") state[group][k] = saved[group][k].slice(0,800);
        }
        state.example = saved.example === true;
    }
} catch { storageAvailable = false; }

function node(tag, text, cls) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    return el;
}
const confidenceLabels = {unverified:"Unverified",observed:"Observed + source",inferred:"Inference"};
const outputs = new Map();
const status = (message) => { $("lab-status").textContent = message; };
const notify = (message) => { $("export-status").textContent = message; };
function persist() {
    if (!storageAvailable) return;
    try { sessionStorage.setItem(key, JSON.stringify(state)); }
    catch { storageAvailable=false; status("Browser storage unavailable. Download the brief to keep your work."); }
}
function addInput(row, [field,name,type], wrapper) {
    const label = node("label",name, type==="textarea" ? "lab-wide" : "");
    const input=node(type==="textarea" ? "textarea" : type==="select" ? "select" : "input");
    if (input.tagName==="INPUT") input.type=type;
    if (type==="select") {
        for (const [v,text] of Object.entries(confidenceLabels)) {
            const op=node("option",text); op.value=v; input.append(op);
        }
    } else if (type==="number") {
        input.min="0"; input.step="1";
    } else if (type!=="date") input.maxLength = type==="textarea" ? 800 : 500;
    input.value = row[field] ?? (type==="select" ? "unverified" : "");
    if(field==="recent") input.placeholder="480, 520, 610";
    if(type==="url") input.placeholder="https://…";
    input.addEventListener("input",()=>{row[field]=input.value; update();});
    label.append(input); wrapper.append(label);
}
function order(lane, focus=false) {
    const wrap=$(lane+"-rows");
    wrap.replaceChildren();
    for (const [i,row] of state[lane].entries()) {
        const item=node("article",null,"lab-row"), head=node("div",null,"lab-row-head"), grid=node("div",null,"lab-grid");
        head.append(node("strong",(lane==="product" ? "Evidence" : lane==="distribution" ? "Move" : "Comparison")+" "+(i+1)));
        const remove=node("button","Remove","btn btn-outline btn-sm");
        remove.type="button"; remove.setAttribute("aria-label","Remove "+lane+" row "+(i+1));
        remove.addEventListener("click",()=>{state[lane].splice(i,1);refreshLane(lane);update(); form.querySelector('[data-add="'+lane+'"]').focus();});
        head.append(remove); item.append(head,grid);
        rowFields[lane].forEach(f=>addInput(row,f,grid));
        const out=node("p"); item.append(out); outputs.get(lane).push([row,out]); wrap.append(item);
    }
    if(focus) wrap.lastElementChild?.querySelector("input, select, textarea")?.focus();
}
function refreshLane(lane, focus=false) { outputs.set(lane,[]); order(lane,focus); }
function update(save=true) {
    for (const [row,el] of outputs.get("content")||[]) el.textContent=contentSignal(row).text;
    for (const [row,el] of outputs.get("distribution")||[]) el.textContent=relativeMove(row.date,state.context.shiftDate);
    for (const [row,el] of outputs.get("product")||[]) el.textContent=row.confidence==="inferred" ? "Hypothesis, not an observed fact." :
        row.confidence==="observed" ? "Verify the public source supports this observation." : "Evidence not yet verified.";
    $("lab-summary").textContent=experiment(state.test).text;
    $("lab-preview").textContent=brief(state);
    if(save) persist();
}
function render() {
    for(const group of ["context","test"]) for(const [field,value] of Object.entries(state[group])) form.elements.namedItem(field).value=value;
    for(const lane of Object.keys(rowFields)) refreshLane(lane);
    update();
}
form.addEventListener("submit",e=>e.preventDefault());
form.addEventListener("input",({target})=>{
    for(const group of ["context","test"]) if(Object.hasOwn(state[group],target.name)) {
        state[group][target.name]=target.value; update();
    }
});
for(const btn of form.querySelectorAll("[data-add]")) btn.addEventListener("click",()=>{
    const lane=btn.dataset.add;
    if(state[lane].length>=30) {status("Each evidence section supports up to 30 rows.");return;}
    state[lane].push({});refreshLane(lane,true);update();
});
function hasWork() {
    return ["product","distribution","content"].some(k=>state[k].some(row=>Object.values(row).some(v=>String(v).trim())))
        || ["context","test"].some(k=>Object.keys(state[k]).some(f=>state[k][f]!==blank[k][f]));
}
$("load-example").addEventListener("click",()=>{
    if(hasWork() && !window.confirm("Replace this worksheet with the fictional example? Download your current brief first if you need to keep it.")) return;
    state=structuredClone(example);render();status("Fictional example loaded. It does not contain real business results.");
});
$("reset-lab").addEventListener("click",()=>{
    if(hasWork() && !window.confirm("Clear this worksheet from this browser tab?")) return;
    state=fresh();render();status("Worksheet cleared.");notify("");
});
$("copy-brief").addEventListener("click",async()=>{
    try {await navigator.clipboard.writeText(brief(state));notify("Copied the Markdown brief.");}
    catch {notify("Copy is unavailable here. Use Download Markdown or select the preview text.");}
});
$("download-brief").addEventListener("click",()=>{
    const url=URL.createObjectURL(new Blob([brief(state)],{type:"text/markdown;charset=utf-8"}));
    const a=node("a");a.href=url;a.download="growth-pattern-brief.md";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);notify("Markdown download started.");
});
render();
if(state.example) status("Based on a fictional example. Entries are not verified results.");
