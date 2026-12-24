import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {analyze,questions,summarize,applyReview,draftProfile,outreachQuery} from '../../api/lib/aeoBenchmark.js';
import {verify} from '../../api/aeo-benchmark.js';
import {renderReport} from '../../api/lib/aeoPdf.js';
import {PDFDocument} from 'pdf-lib';

const p={name:'J.B. Herrera',industry:'Consulting',topic:'business coaching',audience:'founders',market:'Northern California'};
const e={url:'https://jbherrera.com/',title:p.name,excerpt:'Founder coach',words:2,notes:['Check robots.txt'],bots:{bingbot:null},policy:'unknown',canonical:'',heading:p.name,description:true,directives:[]};
const host='jbherrera.com';
const panel=questions(p,host);
test('questions separate recognition from discovery',()=>{
  assert.equal(new Set(panel.map(q=>q.query)).size,15);
  assert.equal(panel.filter(q=>!q.branded).length,9);
  assert.ok(panel.filter(q=>!q.branded).every(q=>!q.query.includes('Herrera')&&!q.query.includes(host)));
  assert.throws(()=>questions({...p,topic:'JB Herrera'},host));
});
test('source must match both response and search, domain suffix boundaries enforced',()=>{
  const url='https://www.jbherrera.com/work';
  const hit=analyze(panel[6], 'JB Herrera [source]('+url+')',[url],p.name,host);
  assert.ok(hit.mentioned && hit.cited);
  assert.equal(analyze(panel[6],url,[],p.name,host).cited,false);
  const fake='https://fakejbherrera.com/';
  assert.equal(analyze(panel[6],fake,[fake],p.name,host).cited,false);
  assert.equal(analyze(panel[6],url,[url],p.name,host).mentioned,false);
});
test('score excludes branded and missing answers, requires six, PDF paginates', async()=>{
  const answers=panel.map(q=>analyze(q,'J.B. Herrera '+('evidence '.repeat(70)),[],p.name,host));
  assert.equal(summarize(e,p,answers.slice(0,11)).score,null);
  const report=summarize(e,p,answers);
  assert.equal(report.score,50);
  assert.equal(report.reviewed,0);
  const doc=await PDFDocument.load(await renderReport(report,e));
  assert.ok(doc.getPageCount()>2);
});
test('only timely signed audit evidence accepted',()=>{
  process.env.AEO_SIGNING_SECRET='unit-test';
  const sign=(s:string)=>createHmac('sha256','unit-test').update('aeo-v2:'+s).digest('hex');
  const value=JSON.stringify({...e,time:Date.now()/1000});
  assert.equal(verify(value,sign(value))?.title,p.name);
  assert.equal(verify(value+' ',sign(value)),null);
  const past='{"time":1}';
  assert.equal(verify(past,sign(past)),null);
});
test('discrepancies require two verbatim opposing statements and a branded question',()=>{
  const evidence={...e,excerpt:'Founded in 2010.'};
  for (const q of [panel[0],panel[8]]) {
    const a=analyze(q,'J.B. Herrera: Founded in 2012.',[],p.name,host);
    const check={id:q.id,endorsement:'',contradiction:true,answerQuote:'Founded in 2012',websiteQuote:'not on the page'};
    applyReview(evidence,a,check);
    assert.equal(a.discrepancy,undefined);
    assert.equal(a.recommended,false);
    applyReview(evidence,a,{...check,websiteQuote:'Founded in 2010'});
    assert.equal(Boolean(a.discrepancy),q.branded);
  }
});
test('reviewed profile controls branded identity and unbranded targeting',()=>{
  const updated={...p,name:'Example Group',topic:'AI consulting',audience:'shop owners',industry:'retail',market:'Boston'};
  const edited=questions(updated,host);
  assert.ok(edited.filter(q=>q.branded).every(q=>q.query.includes(updated.name)));
  const discovery=edited.filter(q=>!q.branded).map(q=>q.query).join(' ');
  for (const term of ['AI consulting','shop owners','retail','Boston']) assert.ok(discovery.includes(term));
  assert.ok(!discovery.includes(updated.name));
  assert.throws(()=>questions({...updated,industry:'Example Group'},host));
});

import {grounded} from '../../api/lib/aeoPlan.js';
test('service and alternative evidence must match the right page and answer',()=>{
  const a=analyze(panel[6],'Rival provides coaching for new founders.',[],p.name,host);
  const match={id:7,example:'Rival provides coaching',fit:'A concrete service',contrast:'Audience differs',
    placement:'Below the heading',draft:'A new headline'};
  const g=grounded(e,[a],{services:[{offer:'Coaching',quote:e.excerpt},{offer:'Missing',quote:'Made up example'}],
    comparisons:[{...match,example:'A fabricated alternative'},{...match,id:9},match]});
  assert.equal(g.services.length,1);
  assert.deepEqual(g.comparisons,[match]);
  const plan=summarize({...e,policy:'HTML instead of robots text'},p,[a],g).plan;
  assert.equal(plan[0].draft,match.draft);
  assert.ok(plan.findIndex(s=>s.title.includes('independent coverage')) < plan.findIndex(s=>s.title.includes('robots.txt')));
  assert.equal(plan.at(-1)?.title,'Measure again with the same questions');
});
test('explicit search restrictions take priority while training controls remain separate',()=>{
  const a=analyze(panel[6],'Rival provides coaching',[],p.name,host);
  const report=summarize({...e,bots:{'OAI-SearchBot':false},rules:{'OAI-SearchBot':'Disallow: /consulting'}},p,[a]);
  assert.match(report.plan[0].reason,/OAI-SearchBot matches Disallow: \/consulting/);
  const training=summarize({...e,bots:{GPTBot:false}},p,[a]);
  assert.equal(training.plan[0].question,7);
});
test('broad focus gets a separate baseline before editing, outreach does not affect score',()=>{
  const answers=panel.map(q=>analyze(q,'Other source',[],p.name,host));
  const profile={...p,topic:'AI ecosystem design and responsible business scaling'};
  const guidance={services:[],comparisons:[],outreach:{answer:'Local workshop',sources:['https://example.org/']}};
  const report=summarize({...e,policy:'HTML instead of robots text'},profile,answers,guidance);
  assert.equal(report.plan[0].title,'Test one buyer need at a time');
  assert.equal(report.score,0);
  assert.deepEqual(report.domains,[]);
  assert.equal(report.measured,15);
  assert.ok(report.plan.some(step=>step.where==='Local workshop'));
});
test('base requires page evidence and cannot set the desired market',()=>{
  const location='Sacramento';
  const input={...p,location,locationQuote:'Based in Sacramento'};
  assert.equal(draftProfile(e,input).location,'Unknown');
  const draft=draftProfile({...e,excerpt:'Based in Sacramento and serving clients online.'},input);
  assert.equal(draft.location,location);
  assert.equal(draft.market,'Unknown');
  assert.ok(!('locationQuote' in draft));
  assert.doesNotMatch(outreachQuery(draft),/Sacramento|Northern California/);
  assert.doesNotMatch(questions(draft,host)[6].query,/Sacramento|Northern California/);
});
test('changing the business base never changes discovery or outreach targeting',()=>{
  const profile={...p, location:'Sacramento'};
  const changed={...profile,location:'Seattle'};
  assert.deepEqual(questions(profile,host),questions(changed,host));
  assert.equal(outreachQuery(profile),outreachQuery(changed));
  for (const q of [...questions(profile,host).filter(q=>!q.branded).map(q=>q.query),outreachQuery(profile)]) {
    assert.match(q,/Northern California/);
    assert.doesNotMatch(q,/Sacramento/);
  }
});

test('reviewed service and example guide edits without counting as search citations',()=>{
  const offer={url:e.url+'coaching',heading:'Business coaching',title:'Coaching',excerpt:'Book a coaching session',role:'offer',directives:[]};
  const proof={...offer,url:offer.url+'/example',role:'example',heading:'Worked example',excerpt:'A fictional scenario'};
  const evidence={...e,coverage:{status:'Sitemap reviewed',count:2,pages:[offer,proof]}};
  const guidance=grounded(evidence,[],{services:[{offer:'Coaching',quote:offer.excerpt}]});
  assert.equal(guidance.services[0].url,offer.url);
  const report=summarize(evidence,p,panel.map(q=>analyze(q,'Another provider',[],p.name,host)),guidance);
  assert.equal(report.score,0);
  assert.equal(report.citations,0);
  assert.ok(report.plan[0].where.includes(offer.url));
  assert.ok(report.plan[1].where.includes(proof.url));
  assert.ok(!JSON.stringify(report.coverage).includes(proof.excerpt));
});
