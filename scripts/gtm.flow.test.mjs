import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { results } from '../public/scripts/gtm-core.mjs';

const bank = JSON.parse(readFileSync(new URL('../public/scripts/gtm-bank.json', import.meta.url), 'utf8'));
const KEY = 'revgen-gtm-session-v1';

// A minimal DOM double to exercise real controller handlers without a browser dependency.
// This is a controller test, not a substitute for browser layout or live model checks.
class Element {
  constructor(tag, text='') { this.tag=tag; this.ownText=text; this.children=[]; this.events={}; this.attrs={}; }
  set textContent(text) { this.ownText=String(text); this.children=[]; }
  get textContent() { return this.ownText+this.children.map(c=>c.textContent).join(''); }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children=[...children]; this.ownText=''; }
  addEventListener(name, callback) { this.events[name]=callback; }
  setAttribute(name, value) { this.attrs[name]=value; }
  click() { assert(!this.disabled,'Button must be enabled'); return this.events.click?.(); }
  scrollIntoView() {}
}
async function harness({ modelFails=false }={}) {
  const root=new Element('root'), values=new Map(), requests=[];
  globalThis.document={ querySelector:()=>root, createElement:tag=>new Element(tag),createTextNode:text=>new Element('#text',text) };
  globalThis.sessionStorage={ getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key) };
  globalThis.confirm=()=>true;
  globalThis.fetch=async(url,options)=>{
    if(url==='/scripts/gtm-bank.json')return {ok:true,json:async()=>bank};
    assert.equal(url,'/api/gtm');
    const data=JSON.parse(options.body);requests.push(data);
    if(modelFails)return {ok:false,json:async()=>({error:'AI analysis is temporarily unavailable.'})};
    if(data.action==='score')return {ok:true,json:async()=>({score:5,rationale:'Synthetic strong practice.'})};
    const zones=Array.from(new Set(data.answers.map(a=>Number(a.id[1]))));
    return {ok:true,json:async()=>({executiveSummary:'Synthetic report.',zones:zones.map(id=>({id,findings:['Synthetic finding.'],recommendations:['Synthetic recommendation.']})),conclusion:'Synthetic conclusion.'})};
  };
  const reload=async()=>{await import('../public/scripts/gtm.mjs?test='+Math.random());};
  const all=(pred,node=root)=>[...(pred(node)?[node]:[]),...node.children.flatMap(c=>all(pred,c))];
  const button=text=>{const match=all(n=>n.tag==='button'&&n.textContent===text);assert.equal(match.length,1,'Unique button: '+text);return match[0];};
  const state=()=>JSON.parse(values.get(KEY));
  const choice=(index)=>all(n=>n.className==='gtm-choice')[index];
  const consent=()=>{const c=all(n=>n.tag==='input'&&n.type==='checkbox').at(-1);c.checked=true;c.events.change();};
  const chooseRating=async (score=5)=>{const q=all(n=>n.className==='gtm-choice');assert(q.length);await choice(q.length===10?(score===5?9:score===3?4:0):(score===5?0:score===3?1:2)).click();await button('Continue').click();};
  await reload();
  return {root,requests,all,button,state,choice,consent,chooseRating,reload};
}

test('full self-assessment completes, edits without duplicate scores, restores and renders the report',async()=>{
  const h=await harness();await h.button('Begin assessment').click();
  for(let i=0;i<40;i++)await h.chooseRating();
  assert.equal(results(bank,h.state()).score,200);
  assert.match(h.root.textContent,/All 40 questions are complete/);
  await h.all(n=>n.tag==='button'&&n.textContent==='Edit')[0].click();
  const opts=h.all(n=>n.className==='gtm-choice');await h.choice(opts.length===10?0:2).click();await h.button('Save answer').click();
  assert.equal(Object.keys(h.state().answers).length,40);
  assert.equal(results(bank,h.state()).score,196);
  await h.button('Generate report').click();assert.match(h.root.textContent,/196 \/ 200/);
  assert.equal(h.all(n=>n.tag==='h2'&&n.textContent.startsWith('Zone ')).length,8);
  assert.match(h.root.textContent,/Scoring Details/);assert.match(h.root.textContent,/Conclusion/);
  await h.reload();assert.match(h.root.textContent,/196 \/ 200/);assert.equal(h.requests.length,0);
});

test('quick AI assessment sends synthetic responses and produces three-zone scoped report',async()=>{
  const h=await harness();await h.button('Quick assessment3 zones · 15 questions').click();h.consent();await h.button('Begin assessment').click();
  for(let i=0;i<15;i++){
    const q=h.all(n=>n.className==='gtm-choice');
    if(q.length)await h.chooseRating();
    else {const a=h.all(n=>n.tag==='textarea')[0];a.value='Synthetic strong practice for QA only.';a.events.input();await h.button('Continue').click();}
  }
  assert.equal(results(bank,h.state()).score,75);assert(h.requests.some(r=>r.action==='score'));
  await h.button('Generate AI report').click();assert.match(h.root.textContent,/75 \/ 75/);
  assert.equal(h.all(n=>n.tag==='h2'&&n.textContent.startsWith('Zone ')).length,3);
  assert.equal(h.requests.at(-1).answers.length,15);assert.match(h.root.textContent,/AI-assisted narrative/);
});

test('model outage does not score or advance; user can finish with explicit self-rating',async()=>{
  const h=await harness({modelFails:true});h.consent();await h.button('Begin assessment').click();
  while(h.all(n=>n.className==='gtm-choice').length)await h.chooseRating();
  const before=Object.keys(h.state().answers).length;
  const a=h.all(n=>n.tag==='textarea')[0];a.value='Synthetic test.';a.events.input();await h.button('Continue').click();
  assert.equal(Object.keys(h.state().answers).length,before);
  assert.match(h.root.textContent,/temporarily unavailable/);
  await h.button('Choose a self-rating').click();await h.chooseRating();
  assert.equal(Object.keys(h.state().answers).length,before+1);
});
