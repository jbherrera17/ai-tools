import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {analyze,questions,summarize,applyReview} from '../../api/lib/aeoBenchmark.js';
import {verify} from '../../api/aeo-benchmark.js';
import {renderReport} from '../../api/lib/aeoPdf.js';
import {PDFDocument} from 'pdf-lib';

const p={name:'J.B. Herrera',industry:'Consulting',topic:'business coaching',audience:'founders',market:'San Diego'};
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
