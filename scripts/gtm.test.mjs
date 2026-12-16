import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {selectQuestions,questionFor,scaleScore,light,results,fallbackNarrative,reportMarkdown} from '../public/scripts/gtm-core.mjs';
const bank=JSON.parse(readFileSync(new URL('../public/scripts/gtm-bank.json',import.meta.url),'utf8'));
test('all 56 source questions, unique IDs, all 3 rubrics',()=>{
 assert.equal(bank.zones.length,8);
 assert.equal(new Set(bank.zones.flatMap(z=>z.questions.map(q=>q.id))).size,56);
 for(const z of bank.zones){assert.equal(z.questions.length,7);for(const q of z.questions) assert.deepEqual(Object.keys(q.rubric),['1','3','5']);}
});
test('full and quick select five unique questions per zone',()=>{
 for(const zones of [[1,2,3,4,5,6,7,8],[1,4,8]]){
  const chosen=selectQuestions(bank,zones,()=>.5);
  assert.equal(chosen.length,zones.length*5);assert.equal(new Set(chosen).size,chosen.length);
  for(const id of zones) assert.equal(chosen.filter(q=>questionFor(bank,q).zoneId===id).length,5);
 }
 assert.throws(()=>selectQuestions(bank,[1,2]));
});
test('thresholds, scale range, incomplete zones',()=>{
 assert.equal(light(21),'Green');assert.equal(light(19),'Yellow');assert.equal(light(13),'Red');assert.equal(light(25,4),'Not assessed');
 assert.equal(scaleScore(8),5);assert.equal(scaleScore(4),3);assert.equal(scaleScore(1),1);assert.throws(()=>scaleScore(11));assert.throws(()=>scaleScore(0));
});
test('scores recomputed, quick excludes unassessed zones, report includes question evidence',()=>{
 const selected=selectQuestions(bank,[1,4,8],()=>.5),answers={};
 let result=results(bank,{selected,answers});assert.equal(result.complete,false);assert.equal(result.matrix.length,3);
 for(const id of selected)answers[id]={answer:'Confirmed',score:5,rationale:'Reported strong practice',method:'Self-rating'};
 result=results(bank,{selected,answers});assert.equal(result.score,75);assert.equal(result.max,75);assert.equal(result.complete,true);
 answers[selected[0]].score=1;result=results(bank,{selected,answers});assert.equal(result.score,71);
 const md=reportMarkdown(result,fallbackNarrative(result.matrix),'Test Company','quick','Standard');assert.match(md,/71\/75/);assert.match(md,/other zones not assessed/);assert.match(md,/Scoring Details/);assert.match(md,/Green \/ Yellow \/ Red Matrix/);assert.match(md,/Confirmed/);
});
test('uncertainty remains uncertainty even if a model supplies overconfident recommendations',()=>{
 const selected=selectQuestions(bank,[1,2,3],()=>.5),answers={};
 for(const id of selected)answers[id]={answer:'Not sure',score:3,rationale:'Respondent was unsure; the framework assigns 3 points.',method:'Not sure'};
 answers[selected[0]]={answer:'Documented fact',score:5,rationale:'Reported strong practice',method:'AI'};
 answers[selected[1]]={answer:"I don't know.",score:3,rationale:'Uncertain',method:'AI'};
 const r=results(bank,{selected,answers});
 const n=fallbackNarrative(r.matrix,[{id:1,recommendations:['Maintain the confirmed practice.']},{id:2,recommendations:['Invented absence of marketing.']}]);
 assert.equal(r.score,47);
 assert.match(n.executiveSummary,/14 of 15 answers were uncertain/);
 assert.match(n.executiveSummary,/does not establish a practice or a gap/);
 assert.equal(n.zones[1].findings.length,5);
 assert(n.zones[1].findings.every(v=>v.startsWith('Evidence not established')));
 assert(n.zones[1].recommendations.every(v=>v.startsWith('Verify current practice')));
 assert(!JSON.stringify(n).includes('Invented absence'));
 assert.equal(n.zones[0].recommendations.length,5);
 assert.match(n.conclusion,/First confirm the uncertain answers/);
});
