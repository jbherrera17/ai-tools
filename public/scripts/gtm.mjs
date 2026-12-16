import { selectQuestions, questionFor, scaleScore, results, isUnknown, fallbackNarrative, reportMarkdown } from './gtm-core.mjs';
const root=document.querySelector('#gtm-app');
const KEY='revgen-gtm-session-v1';
let bank, state, mode='full', selectedZones=[1,2,3], company='', useAI=false, cursor=0, busy=false, message='', draft='', selectedRating=null, manual=false;
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
function add(parent,...children){parent.append(...children);return parent;}
function button(label,fn,cls='btn btn-outline'){const b=el('button',cls,label);b.type='button';b.addEventListener('click',fn);b.disabled=busy;return b;}
function label(text,input){return add(el('label','gtm-label'),el('span','',text),input);}
function card(...children){return add(el('section','gtm-card gtm-stack'),...children);}
function status(text){const p=el('p','gtm-alert',text);p.setAttribute('role','status');return p;}
function dot(color){return el('span','gtm-dot '+color);}
function pill(color){return add(el('span','gtm-pill'),dot(color),el('span','',color));}
function save(){try{sessionStorage.setItem(KEY,JSON.stringify(state));}catch{/* session stays usable in memory */}}
function reset(){if(state&&!confirm('Clear this assessment and all responses from this browser session?'))return;try{sessionStorage.removeItem(KEY);}catch{} state=null;mode='full';company='';useAI=false;cursor=0;message='';draft='';selectedRating=null;manual=false;render();}
function begin(){
 if(mode==='quick'&&selectedZones.length!==3){message='Choose exactly three zones.';render();return;}
 state={version:bank.version,mode,company:company.trim(),useAI,selected:selectQuestions(bank,mode==='full'?bank.zones.map(z=>z.id):selectedZones),answers:{},narrative:null,method:null,stage:'questions'};
 cursor=0;draft='';selectedRating=null;manual=false;message='';save();render();
}
function restore(){
 try{
  const s=JSON.parse(sessionStorage.getItem(KEY)||'null');
  if(!s||s.version!==bank.version||!['full','quick'].includes(s.mode)||!Array.isArray(s.selected)||s.selected.length!==(s.mode==='full'?40:15)||new Set(s.selected).size!==s.selected.length||!s.answers||typeof s.answers!=='object')return;
  const counts={};for(const id of s.selected){const q=questionFor(bank,id);counts[q.zoneId]=(counts[q.zoneId]||0)+1;}
  if(Object.values(counts).some(n=>n!==5)||Object.entries(s.answers).some(([id,a])=>!s.selected.includes(id)||!a||![1,3,5].includes(a.score)||typeof a.answer!=='string'||typeof a.rationale!=='string'))return;
  state=s;cursor=s.selected.findIndex(id=>!s.answers[id]);if(cursor<0)cursor=s.selected.length-1;
  if(!results(bank,s).complete)state.stage='questions';else if(!['review','report'].includes(state.stage))state.stage='review';
 }catch{/* invalid session is discarded */}
}
function selectMode(value){mode=value;message='';render();}
function intro(){
 const choices=el('div','gtm-modes');
 for(const [id,name,description] of [['full','Full assessment','8 zones · 40 questions'],['quick','Quick assessment','3 zones · 15 questions']]){
  const b=button('',()=>selectMode(id),'gtm-mode');b.setAttribute('aria-pressed',String(mode===id));add(b,el('strong','',name),el('span','',description));choices.append(b);
 }
 const name=el('input','gtm-input');name.maxLength=120;name.placeholder='Optional company name';name.value=company;name.addEventListener('input',()=>company=name.value);
 const content=card(el('h2','text-h2','Welcome to RevGen'),el('p','text-muted','We will look at how your go-to-market system works today. Answer from experience, not aspiration. There is no pass or fail.'),choices);
 if(mode==='quick'){
  const zones=el('div','gtm-stack');zones.append(el('p','text-body-sm','Choose three zones to assess.'));
  for(const z of bank.zones){const c=el('input');c.type='checkbox';c.checked=selectedZones.includes(z.id);c.addEventListener('change',()=>{selectedZones=c.checked?[...selectedZones,z.id]:selectedZones.filter(id=>id!==z.id);message='';});zones.append(add(el('label','gtm-check'),c,el('span','',z.name)));}
  content.append(zones);
 }
 const consent=el('input');consent.type='checkbox';consent.checked=useAI;consent.addEventListener('change',()=>useAI=consent.checked);
 content.append(label('Company',name),add(el('label','gtm-check'),consent,el('span','','Enable AI analysis of written answers and final report')),el('p','text-caption','Your answers are held in this browser session. AI analysis sends your answers to the configured model provider. Leave this unchecked for a local self-assessment. Do not enter customer names, credentials, or confidential business data.'),button('Begin assessment',begin,'btn btn-primary'),status(message));
 const aside=card(el('h3','text-h3','What you will receive'),el('p','text-muted','A stoplight view of each assessed zone, specific findings, recommendations, and a record of every answer and score.'),...['Green','Yellow','Red'].map((s,i)=>add(el('div','gtm-zone'),pill(s),el('span','',[ 'Strong practice','Developing practice','Priority gap'][i]))));
 root.append(add(el('div','gtm-grid'),aside,content));
}
function sidebar(result){
 const n=Object.keys(state.answers).length;
 const progress=el('progress','gtm-progress');progress.max=state.selected.length;progress.value=n;progress.setAttribute('aria-label','Assessment progress');
 const list=el('ol','gtm-zones');
 const q=questionFor(bank,state.selected[cursor]);
 for(const z of result.matrix){const li=el('li','gtm-zone'+(z.id===q.zoneId?' is-current':''));add(li,dot(z.rows.length===5?'Green':''),el('span','',z.name),el('span','',z.rows.length+'/5'));list.append(li);}
 return card(el('h3','text-h3','Your assessment'),el('p','text-body-sm',n+' of '+state.selected.length+' answered'),progress,list,el('p','text-caption','Scores stay in the background until you review your report.'),button('Start over',reset,'btn btn-ghost'));
}
function loadCursor(index){cursor=index;const existing=state.answers[state.selected[cursor]];draft=existing?.answer||'';selectedRating=null;manual=!state.useAI||existing?.method==='Self-rating';
 const q=questionFor(bank,state.selected[cursor]);
 if(existing?.method==='Self-rating'){
  if(q.type==='scale'){const rating=existing.answer.match(/^(\d+)\/10/);selectedRating=rating?Number(rating[1]):null;draft=existing.answer.split(' — ').slice(1).join(' — ');}
  else {selectedRating=existing.score;draft=existing.answer.startsWith(q.rubric[existing.score])?existing.answer.slice(q.rubric[existing.score].length).replace(/^ — /,''):existing.answer;}
 }message='';state.stage='questions';save();render();}
async function api(payload){
 const r=await fetch('/api/gtm',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(55000)});
 let data;try{data=await r.json();}catch{throw Error('AI analysis is temporarily unavailable. Your responses are safe.');}if(!r.ok)throw Error(data.error||'AI unavailable.');return data;
}
function record(q,answer,score,rationale,method){
 state.answers[q.id]={answer,score,rationale,method};state.narrative=null;state.method=null;
 if(results(bank,state).complete){state.stage='review';save();render();return;}
 const next=state.selected.findIndex((id,i)=>i>cursor&&!state.answers[id]);loadCursor(next>=0?next:state.selected.findIndex(id=>!state.answers[id]));
}
async function submit(q){
 if(busy)return;
 if(q.type==='scale'){
  if(selectedRating===null){message='Choose a rating from 1 to 10.';render();return;}
  const score=scaleScore(selectedRating);record(q,selectedRating+'/10'+(draft?' — '+draft:''),score,'Self-rating '+selectedRating+'/10 maps to '+score+' points.','Self-rating');return;
 }
 if(manual||!state.useAI){
  if(selectedRating===null){message='Choose the statement that best describes your current practice.';render();return;}
  const score=selectedRating;record(q,q.rubric[score]+(draft?' — '+draft:''),score,'Selected practice: '+q.rubric[score]+'.','Self-rating');return;
 }
 if(!draft.trim()){message='Please enter a response, or choose Not sure.';render();return;}
 busy=true;message='RevGen is reviewing your answer…';render();
 try{const a=await api({action:'score',id:q.id,answer:draft.trim()});if(![1,3,5].includes(a.score)||typeof a.rationale!=='string')throw Error('Invalid score.');busy=false;record(q,draft.trim(),a.score,a.rationale,'AI');}
 catch(e){busy=false;message=e.message+' You can retry or choose a self-rating.';render();}
}
function assessment(){
 const result=results(bank,state),q=questionFor(bank,state.selected[cursor]);
 const content=card(add(el('div','gtm-q-meta'),el('p','text-eyebrow','Zone '+q.zoneId+' · '+q.zoneName),el('p','text-caption','Question '+(cursor+1)+' of '+state.selected.length)),el('h2','gtm-question',q.text));
 const area=el('textarea','gtm-textarea');area.maxLength=800;area.value=draft;area.placeholder=q.type==='scale'||manual||!state.useAI?'Optional context or example':'Describe what happens today. Include a concrete example if you can.';area.disabled=busy;area.addEventListener('input',()=>draft=area.value);
 if(q.type==='scale'||manual||!state.useAI){
  const options=el('div',q.type==='scale'?'gtm-scale':'gtm-stack');
  for(const value of q.type==='scale'?Array.from({length:10},(_,i)=>i+1):[5,3,1]){
   const b=button(q.type==='scale'?String(value):q.rubric[value],()=>{selectedRating=value;message='';render();},'gtm-choice');
   b.setAttribute('aria-pressed',String(selectedRating===value));options.append(b);
  }
  content.append(options,label('Add context (optional)',area));
 }else content.append(label('Your answer',area));
 const actions=el('div','gtm-actions');
 actions.append(button(state.answers[q.id]?'Save answer':'Continue',()=>submit(q),'btn btn-primary'),button('Not sure',()=>record(q,'Not sure',3,'Respondent was unsure; the framework assigns 3 points.','Not sure')));
 if(state.useAI&&q.type!=='scale')actions.append(button(manual?'Use AI scoring':'Choose a self-rating',()=>{manual=!manual;selectedRating=null;message='';render();},'btn btn-ghost'));
 if(cursor>0)actions.append(button('Previous question',()=>loadCursor(cursor-1),'btn btn-ghost'));
 if(state.answers[q.id]&&cursor<state.selected.length-1)actions.append(button('Next question',()=>loadCursor(cursor+1),'btn btn-ghost'));
 if(results(bank,state).complete)actions.append(button('Return to review',()=>{state.stage='review';save();render();},'btn btn-ghost'));
 content.append(actions,status(message));
 root.append(add(el('div','gtm-grid'),sidebar(result),content));
}
function review(){
 const result=results(bank,state);if(!result.complete){state.stage='questions';render();return;}
 const c=card(el('h2','text-h2','Review your answers'),el('p','text-muted','All '+state.selected.length+' questions are complete. Review or edit any answer, then generate your report.'));
 for(const row of result.rows){const i=state.selected.indexOf(row.id);c.append(add(el('div','gtm-review-row'),add(el('div'),el('p','text-body-sm',row.text),el('p','text-caption',row.answer)),button('Edit',()=>loadCursor(i),'btn btn-outline')));}
 c.append(add(el('div','gtm-actions'),button(state.useAI?'Generate AI report':'Generate report',()=>finalize(state.useAI),'btn btn-primary'),...(state.useAI?[button('Generate standard report',()=>finalize(false))]:[]),button('Start over',reset,'btn btn-ghost')),status(message));
 root.append(c);
}
async function finalize(ai){
 if(busy)return;
 const result=results(bank,state);if(!result.complete)return;
 if(ai){
  busy=true;message='RevGen is preparing your findings and recommendations…';render();
  try{if(result.rows.every(isUnknown)){state.narrative=fallbackNarrative(result.matrix);state.method='Standard evidence-based summary (no confirmed responses)';}else{const response=await api({action:'report',company:state.company,answers:result.rows.map(r=>({id:r.id,answer:r.answer,score:r.score,rationale:r.rationale,method:r.method}))});state.narrative=fallbackNarrative(result.matrix,response.zones);state.method='AI-assisted narrative';}}
  catch(e){busy=false;message=e.message+' Retry or generate a standard report.';render();return;}
 }else{state.narrative=fallbackNarrative(result.matrix);state.method='Standard evidence-based summary';}
 busy=false;message='';state.stage='report';save();render();root.scrollIntoView({behavior:'smooth'});
}
function table(headers,rows){
 const t=el('table','gtm-table'),head=el('thead'),body=el('tbody');
 head.append(add(el('tr'),...headers.map(s=>el('th','',s))));
 for(const row of rows){const tr=el('tr');for(const v of row)tr.append(add(el('td'),typeof v==='string'?document.createTextNode(v):v));body.append(tr);}
 return add(el('div','gtm-table-wrap'),add(t,head,body));
}
function bullets(items){return add(el('ul'),...items.map(s=>el('li','',s)));}
function download(text){const url=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));const a=el('a');a.href=url;a.download='revgen-gtm-report.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function report(){
 const result=results(bank,state),n=state.narrative||fallbackNarrative(result.matrix);
 const wrapper=el('div','gtm-report');
 const overview=add(el('div','gtm-overview'),add(el('div'),el('p','text-eyebrow','Assessment score'),el('p','gtm-score',result.score+' / '+result.max),el('p','text-muted',state.mode==='quick'?'Quick assessment · 3 zones; 5 not assessed':'Full assessment · 8 zones')),add(el('div'),...['Green','Yellow','Red'].map(s=>add(el('p','gtm-zone'),pill(s),el('span','',result.matrix.filter(z=>z.status===s).length+' zones')))));
 wrapper.append(card(el('h1','text-h1','RevGen Go-to-Market Assessment Summary Report'),...(state.company?[el('p','text-muted',state.company)]:[]),overview,el('p','text-caption',state.method+' · Self-reported results, not independently verified.'),add(el('div','gtm-actions gtm-no-print'),button('Print / Save PDF',()=>window.print(),'btn btn-primary'),button('Download Markdown',()=>download(reportMarkdown(result,n,state.company,state.mode,state.method))),button('Review answers',()=>{state.stage='review';save();render();}),button('Start over',reset,'btn btn-ghost'))));
 wrapper.append(card(el('h2','text-h2','Executive Summary'),el('p','',n.executiveSummary)));
 for(const zone of result.matrix){
  const narrative=n.zones.find(z=>z.id===zone.id)||fallbackNarrative([zone]).zones[0];
  wrapper.append(card(el('h2','text-h2','Zone '+zone.id+'. '+zone.name),add(el('div','gtm-actions'),pill(zone.status),el('strong','',zone.score+'/25')),el('h3','text-h3','Key Findings'),bullets(narrative.findings),el('h3','text-h3','Recommendations'),bullets(narrative.recommendations)));
 }
 wrapper.append(card(el('h2','text-h2','Green / Yellow / Red Matrix'),el('p','text-caption','Zone score: green 21–25 · yellow 15–20 · red 5–14. Question score: 5 strong · 3 partial or unsure · 1 weak.'),table(['Zone','Score','Stoplight','Question scores'],result.matrix.map(z=>[z.name,z.score+'/25',pill(z.status),add(el('div','gtm-actions'),...z.rows.map(r=>add(el('span','gtm-pill'),dot(r.score===5?'Green':r.score===3?'Yellow':'Red'),el('span','text-caption',r.id+': '+r.score))))]))));
 wrapper.append(card(el('h2','text-h2','Scoring Details'),table(['Question','Answer','Score','Reason','Method'],result.rows.map(r=>[r.id+' · '+r.text,r.answer,String(r.score),r.rationale,r.method]))));
 wrapper.append(card(el('h2','text-h2','Conclusion'),el('p','',n.conclusion)));
 root.append(wrapper);
}
function render(){root.replaceChildren();if(!state)intro();else if(state.stage==='report')report();else if(state.stage==='review')review();else assessment();}
try{const r=await fetch('/scripts/gtm-bank.json');if(!r.ok)throw Error('Question bank unavailable');bank=await r.json();restore();manual=!!state&&!state.useAI;render();}catch(e){root.replaceChildren(status('The assessment could not load. Refresh the page to try again.'));}
