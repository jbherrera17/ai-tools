export function selectQuestions(bank, zoneIds, random = Math.random) {
  const ids = [...new Set(zoneIds)];
  if (![3, 8].includes(ids.length) || ids.some(id => !bank.zones.some(z => z.id === id))) throw Error('Select three or eight zones.');
  return bank.zones.filter(z => ids.includes(z.id)).flatMap(z => {
    const pool = [...z.questions];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, bank.questionsPerZone).map(q => q.id);
  });
}
export function questionFor(bank, id) {
  for (const zone of bank.zones) {
    const question = zone.questions.find(q => q.id === id);
    if (question) return { ...question, zoneId: zone.id, zoneName: zone.name };
  }
  throw Error('Unknown question');
}
export function scaleScore(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 10) throw Error('Choose a number between 1 and 10.');
  return n >= 8 ? 5 : n >= 4 ? 3 : 1;
}
export function light(score, count = 5) {
  if (count !== 5) return 'Not assessed';
  return score >= 21 ? 'Green' : score >= 15 ? 'Yellow' : 'Red';
}
export function results(bank, state) {
  const rows = state.selected.map(id => {
    const a = state.answers[id];
    return a ? { ...questionFor(bank, id), ...a } : null;
  }).filter(Boolean);
  const matrix = bank.zones.filter(z => state.selected.some(id => z.questions.some(q => q.id === id))).map(z => {
    const answers = rows.filter(r => r.zoneId === z.id);
    const score = answers.reduce((sum, r) => sum + r.score, 0);
    return { id:z.id, name:z.name, score, status:light(score,answers.length), rows:answers };
  });
  return { rows, matrix, score:matrix.reduce((sum,z)=>sum+z.score,0), max:state.selected.length*5, complete:rows.length===state.selected.length };
}
export function isUnknown(row) {
  return row.method === 'Not sure' || (row.score === 3 && /^(?:i (?:am not sure|don['’]t know|do not know)|not sure|unknown|unsure|no idea|unclear|can't say|cannot say)[.!?\s]*$/i.test(row.answer.trim()));
}
export function fallbackNarrative(matrix, aiZones = []) {
  const list = items => items.map(z=>z.name).join(', ');
  const unknownCount = matrix.reduce((sum,z)=>sum+z.rows.filter(isUnknown).length,0);
  const statuses = ['Green','Yellow','Red'].map(status=>{
    const zones=matrix.filter(z=>z.status===status);
    return status+' scoring zones: '+(zones.length?list(zones):'none')+'. ';
  }).join('');
  const incomplete = matrix.filter(z=>z.rows.some(isUnknown));
  return {
    executiveSummary: 'Confused buyers don’t buy. They stall. '+statuses+
      (unknownCount ? unknownCount+' of '+matrix.reduce((sum,z)=>sum+z.rows.length,0)+' answers were uncertain. Each receives 3 points under the framework; this does not establish a practice or a gap. Confirm the missing evidence in '+list(incomplete)+'. ' : '')+
      'Review the reported strengths and gaps below. Validate these self-reported results with your team before committing resources.',
    zones:matrix.map(z=>{
      const known=z.rows.filter(r=>!isUnknown(r)),unknown=z.rows.filter(isUnknown);
      const suggestions=known.length?aiZones.find(a=>a.id===z.id)?.recommendations:undefined;
      const actions=known.filter(r=>r.score<5).map(r=>r.action);
      return {id:z.id,
        findings:z.rows.map(r=>isUnknown(r)?'Evidence not established; respondent was unsure. ('+r.id+')':r.rationale+' ('+r.id+')'),
        recommendations:[...(suggestions?.length ? suggestions : actions.length ? actions : known.length?['Maintain reported strong practices and validate results at quarterly GTM reviews.']:[]),
          ...unknown.map(r=>'Verify current practice before making changes ('+r.id+'): '+r.text)]};
    }),
    conclusion:(unknownCount?'First confirm the uncertain answers with the relevant process owners. Then prioritize the lowest-scoring validated gaps. ':'Start with the lowest-scoring assessed zone. ')+
      'Assign an owner, agree on a measure of success, and review progress in 30 days. Keep stronger practices in place while aligning the rest of your GTM motion.'
  };
}
export function reportMarkdown(result, narrative, company, mode, method) {
  const escape=s=>String(s).replace(/[\r\n]+/g,' ').replace(/\|/g,'\\|').replace(/[<>]/g,'');
  const bullet=items=>items.map(s=>'- '+String(s).replace(/[\r\n]+/g,' ')).join('\n');
  const lines=['# RevGen Go-to-Market Assessment Summary Report', company ? '**Company:** '+escape(company) : '', 
    '**Scope:** '+(mode==='quick'?'Quick (3 zones; other zones not assessed)':'Full (8 zones)')+' · '+result.score+'/'+result.max,
    '**Analysis:** '+method+' · Self-reported; not independently verified.', '## Executive Summary',narrative.executiveSummary];
  for(const zone of result.matrix){
    const n=narrative.zones.find(z=>z.id===zone.id);
    lines.push('## Zone '+zone.id+'. '+zone.name,'**Stoplight Status:** '+zone.status+' · '+zone.score+'/25','### Key Findings',bullet(n.findings),'### Recommendations',bullet(n.recommendations));
  }
  lines.push('## Green / Yellow / Red Matrix','| Zone | Score | Status | Question scores (ID: score) |','|---|---:|---|---|',...result.matrix.map(z=>'| '+z.name+' | '+z.score+'/25 | '+z.status+' | '+z.rows.map(r=>r.id+': '+r.score).join(', ')+' |'),'## Scoring Details','| Zone / question | Answer | Score | Rationale | Method |','|---|---|---:|---|---|',...result.rows.map(r=>'| '+r.id+' '+escape(r.text)+' | '+escape(r.answer)+' | '+r.score+' | '+escape(r.rationale)+' | '+escape(r.method)+' |'),'## Conclusion',narrative.conclusion);
  return lines.filter(Boolean).join('\n\n').replace(/\n\n(\|)/g,'\n$1');
}
