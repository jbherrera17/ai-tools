import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createHmac, timingSafeEqual } from 'node:crypto';
import postgres from 'postgres';
import { guidanceFor, outreachFor, profileFor, profileSchema, questions, review, search, summarize, type Answer, type Evidence } from './lib/aeoBenchmark.js';
import { renderReport } from './lib/aeoPdf.js';

const key = () => process.env.AEO_SIGNING_SECRET || process.env.CRON_SECRET;
function digest(value: string) {
  return createHmac('sha256', key()!).update(value).digest();
}
export function verify(evidence: string, signature: string): Evidence | null {
  if (!key() || typeof evidence !== 'string' || evidence.length > 85000 ||
      typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature) ||
      !timingSafeEqual(Uint8Array.from(digest('aeo-v2:'+evidence)), Uint8Array.from(Buffer.from(signature,'hex')))) return null;
  const data = JSON.parse(evidence);
  return Math.abs(Date.now()/1000-data.time) < 600 ? data : null;
}

// Atomic daily quotas across serverless instances. Never store URLs or raw IPs.
let sql: ReturnType<typeof postgres> | undefined;
async function reserve(ip: string, draft: boolean) {
  if (!process.env.POSTGRES_URL) throw new Error('Missing quota store');
  const db = sql ||= postgres(process.env.POSTGRES_URL, { max: 1, prepare:false, idle_timeout:10, connect_timeout:8 });
  return db.begin(async tx => {
    await tx`select pg_advisory_xact_lock(46100294)`;
    await tx`create schema if not exists aeo_private`;
    await tx`create table if not exists aeo_private.usage_counts (
      day date not null, bucket text not null, runs int not null, primary key(day,bucket))`;
    await tx`delete from aeo_private.usage_counts where day < current_date`;
    const prefix = draft ? 'profile:' : '';
    const bucket = prefix + digest('aeo-ip:'+ip).toString('hex');
    const [counts] = await tx`select coalesce(sum(runs),0) as total,
      coalesce(max(runs) filter(where bucket=${bucket}),0) as own from aeo_private.usage_counts
      where (bucket like 'profile:%') = ${draft}`;
    if (Number(counts.total) >= (draft ? 90 : 30) || Number(counts.own) >= (draft ? 12 : 4)) return false;
    await tx`insert into aeo_private.usage_counts values(current_date,${bucket},1)
      on conflict(day,bucket) do update set runs=usage_counts.runs+1`;
    return true;
  });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control','no-store');
  if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json'))
    return res.status(405).json({error:'Use a website assessment.'});
  const { evidence, signature, action, profile: input } = req.body || {};
  const e = verify(evidence, signature);
  if (!e) return res.status(400).json({error:'This website check expired. Check the website again.'});
  const host = new URL(e.url).hostname.replace(/^www\./,'');
  const draft = action === 'profile';
  const parsed = profileSchema.safeParse(input);
  let panel: ReturnType<typeof questions> = [];
  if (!draft) {
    if (action !== 'search' || !parsed.success || /^unknown$/i.test(parsed.data.name))
      return res.status(400).json({error:'Review the business profile and fill in the name and service before searching.'});
    try { panel = questions(parsed.data,host); }
    catch {
      return res.status(400).json({error:'Use a specific service. Keep the business name and domain out of the service, industry, market and audience.'});
    }
  }
  try {
    const ip = String(req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || req.socket.remoteAddress);
    if (!await reserve(ip,draft))
      return res.status(429).json({error:draft ? 'Daily profile limit reached. Try tomorrow.' :
        'Daily benchmark limit reached. Try tomorrow. Your technical report is still available.'});
  } catch (err) {
    console.error('AEO quota', (err as {code?: string}).code);
    return res.status(503).json({error:'Search capacity is unavailable. Please retry later.'});
  }

  if (draft) {
    try { return res.json({profile:await profileFor(e)}); }
    catch {
      // Keep manual entry available when profile inference fails.
      return res.json({profile:{name:host}, manual:true});
    }
  }
  if (!parsed.success) return res.status(400).end();
  const profile = parsed.data;
  res.setHeader('Content-Type','application/x-ndjson; charset=utf-8');
  const emit = (event: object) => res.write(JSON.stringify(event)+'\n');
  try {
    emit({profile,status:'Running 15 independent web searches…'});
    const answers: Answer[] = [];
    let next = 0;
    const deadline = Date.now()+175000;
    async function worker() {
      while (next < panel.length && !res.destroyed) {
        const q = panel[next++];
        const a = Date.now() < deadline ? await search(q, profile.name, host)
          : {...q,sources:[],error:'Time limit reached. Excluded from scores.'};
        answers.push(a);
        emit({status:`Processed ${answers.length} of 15 questions…`,count:answers.length});
      }
    }
    await Promise.all(Array.from({length:4},worker));
    if (res.destroyed) return;
    answers.sort((a,b)=>a.id-b.id);
    emit({status:'Comparing offers, drafting page edits and researching outreach opportunities…'});
    const needsOutreach = answers.some(a=>!a.branded && a.answer && (!a.cited || !a.mentioned));
    const [guidance, outreach] = await Promise.all([
      guidanceFor(e,profile,answers),
      needsOutreach ? outreachFor(profile,host) : undefined,
      review(e,profile,answers).catch(()=>console.warn('AEO review unavailable')),
    ]);
    guidance.outreach = outreach;
    const report = summarize(e,profile,answers,guidance);
    emit({report});
    try { emit({pdf:await renderReport(report,e)}); } catch { console.warn('AEO PDF unavailable'); }
  } catch (error) {
    console.warn('AEO benchmark', error instanceof Error ? error.name : 'unknown', (error as {statusCode?: number})?.statusCode);
    emit({error:'The searches could not complete. Your technical results are available. Try again later.'});
  }
  res.end();
}
