import { PDFDocument, StandardFonts, rgb, type PDFPage } from 'pdf-lib';
import type { Evidence, Report } from './aeoBenchmark.js';

export async function renderReport(r: Report, e: Evidence) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(.09,.14,.24), blue = rgb(.22,.26,.68), white = rgb(1,1,1);
  let page: PDFPage, y = 0;
  const clean = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^\x20-\x7e]/g, ' ');
  function next() {
    page = doc.addPage([612,792]);
    page.drawRectangle({x:0,y:728,width:612,height:64,color:ink});
    page.drawText('AI.JBHERRERA     /     SEARCH VISIBILITY', {x:42,y:755,size:12,font:bold,color:white});
    page.drawText(r.created.slice(0,10), {x:497,y:755,size:11,font,color:white});
    page.drawText(clean(new URL(e.url).hostname).slice(0,60), {x:42,y:27,size:10,font,color:ink});
    page.drawText('REPORT    /    ' + doc.getPageCount(), {x:484,y:27,size:10,font:bold,color:blue});
    y = 693;
  }
  function write(text: string, size = 11, emphasis = false) {
    const face = emphasis ? bold : font;
    if (y < (emphasis ? 106 : 58)) next();
    let line = '';
    function draw() {
      if (y < 55) next();
      page.drawText(line,{x:42,y,font:face,size,color:emphasis ? blue : ink});
      y -= size + 5;
      line = '';
    }
    for (const word of clean(text).split(/\s+/)) {
      if (face.widthOfTextAtSize(line + word, size) > 526 && line) draw();
      for (const c of word) {
        if (face.widthOfTextAtSize(line+c,size)>526) draw();
        line += c;
      }
      line += ' ';
    }
    if (line) draw();
    y -= 5;
  }
  next();
  write(r.profile.name,23,true);
  write('Focus: ' + r.profile.topic + ' | Industry: ' + r.profile.industry);
  write('Audience: ' + r.profile.audience + ' | Market: ' + r.profile.market);
  write('Visibility   ' + (r.score === null ? 'Unscored' : r.score + ' / 100'),20,true);
  write(r.summary,13);
  write(`Completed ${r.measured}/15    |    Branded mentions ${r.recognized}/${r.branded}    |    Unbranded recommendations ${r.reviewed ? r.recommendations+'/'+r.reviewed : 'unmeasured'}`);
  write(r.compared ? `${r.conflicts} possible discrepancies across ${r.compared} branded answers compared with the page excerpt. Verify before editing.` : 'Fact comparison unavailable.');
  write(r.methodology,10);
  write('Priority actions',16,true);
  r.actions.forEach((a,i) => write((i+1)+'. '+a));
  write('Technical evidence',16,true);
  write(e.url + ' | robots.txt: ' + e.policy);
  write(Object.entries(e.bots).map(([bot,v])=>bot+': '+(v===null?'unknown':v?'allowed':'blocked')).join(' / '));
  if(e.words !== null) write(`Title: ${e.title || 'missing'} | H1: ${e.heading || 'missing'} | ${e.words} initial words | Description: ${e.description ? 'present':'missing'} | Canonical: ${e.canonical || 'missing'} | Restrictions: ${e.directives.join(', ') || 'none detected'}`);
  if (r.domains.length) write('Other cited domains by unbranded answer count: '+ r.domains.map(([d,n])=>d+' ('+n+')').join(', '));
  next();
  write('Answer evidence',19,true);
  write(r.model+' / '+r.provider+' / '+r.created);
  for (const a of r.answers) {
    write(a.id+'. '+a.category+' / '+a.query,12,true);
    if (!a.answer) { write(a.error || 'Unavailable'); continue; }
    write(`Mention: ${a.mentioned?'yes':'no'}    |    Owned citation: ${a.cited?'yes':'no'}    |    Recommended: ${a.recommended ?? 'unmeasured'}`,10);
    write(a.answer.replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g,'$1'));
    if (a.discrepancy) write('Verify: '+a.discrepancy);
    write('Matched sources: '+(a.sources.join('   ') || 'none'),9);
  }
  return doc.saveAsBase64();
}
