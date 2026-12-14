import { readerContext, voiceRoute, LimitError } from "./lib/living-book/providers.js";
import { publishedBook } from './lib/living-book/storage.js';
import { slugSchema } from './lib/living-book/types.js';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { allowVoiceAttempt, publishedVoiceSource, gatewaySessionConfig, sessionSetup, validAccessCode, voiceConfig } from './lib/livingBookVoice.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  let config;
  try { config = voiceConfig(); } catch { return res.status(503).json({ error: 'Voice pilot configuration needs attention.' }); }
  if (req.method === 'GET') return res.status(200).json({ available: config.available, accessCodeRequired: true, model: config.model, provider: config.provider, maxSessionSeconds: 300 });
  if (req.method !== 'POST') return res.status(405).setHeader('Allow', 'GET, POST').json({ error: 'Method not allowed.' });
  if (req.headers.origin !== config.origin) return res.status(403).json({ error: 'Start voice from the Living Book page.' });
  if (!config.available) return res.status(503).json({ error: 'Live voice is not activated yet. Reading and written responses remain available.' });
  const identity = String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || 'unknown').split(',')[0].trim();
  if (!allowVoiceAttempt(identity, config.code)) return res.status(429).json({ error: 'Please wait before starting another voice connection.' });
  let data;
  try { data = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch { return res.status(400).json({ error: 'Invalid voice request.' }); }
  if (!data || !validAccessCode(data.accessCode, config.code)) return res.status(401).json({ error: 'Enter the invited-tester access code.' });
  if (data.consent !== true) return res.status(400).json({ error: 'Confirm that you want to share this conversation with Google.' });
  let setup, documentForVoice;
  try {
    if(!slugSchema.safeParse(data.bookId).success || (data.sessionId && !slugSchema.safeParse(data.sessionId).success))throw new Error('Invalid book');
    let document;
    if(process.env.SUPABASE_URL && (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY)) {
      try { document=await publishedBook(data.bookId); } catch { if(data.bookId!=='think-and-grow-rich')throw new Error('Library unavailable'); }
    }
    if(document && data.bookVersion && document.version!==data.bookVersion)throw new Error('Edition changed');
    const trusted=document?publishedVoiceSource(document,data.sessionId||document.session.id):undefined;
    if(document&&!trusted)throw new Error('Session not published');
    documentForVoice=trusted;
    setup = sessionSetup(data, config, trusted);
  } catch { return res.status(400).json({ error: 'Refresh the book and choose a published session, question, and guide.' }); }
  const seconds = Number.isFinite(data.remainingSeconds) ? Math.max(10, Math.min(300, Math.floor(data.remainingSeconds))) : 300;
  const expires = new Date(Date.now() + seconds * 1000).toISOString();
  try {
    if (process.env.SUPABASE_URL && (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY)) {
      const ctx=await readerContext(data.bookId,identity);
      const credential=await voiceRoute(ctx,seconds);
      if(credential){
        config={...config,provider:"google",key:credential,model:config.model.replace(/^google\//,"")};
        setup=sessionSetup(data,config,documentForVoice);
      }
    }
    if (config.provider === 'gateway') {
      // Vercel emits this function as CommonJS; Gateway v4 is ESM-only.
      const { gateway } = await import('@ai-sdk/gateway');
      const secret = await gateway.experimental_realtime.getToken({ model: config.model, api: 'realtime', expiresAfterSeconds: 60 });
      const model = gateway.experimental_realtime(config.model, { api: 'realtime' });
      const socket = model.getWebSocketConfig(secret);
      return res.status(200).json({ provider: 'gateway', socket, config: gatewaySessionConfig(setup), maxSessionSeconds: seconds });
    }
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
      method: 'POST', redirect:'error', headers: { 'x-goog-api-key': config.key!, 'Content-Type': 'application/json' },
      body: JSON.stringify({ uses: 1, expireTime: expires, newSessionExpireTime: new Date(Date.now() + Math.min(60, seconds) * 1000).toISOString(), bidiGenerateContentSetup: setup }),
      signal: AbortSignal.timeout(15_000)
    });
    const result = await response.json();
    if (!response.ok || typeof result.name !== 'string') return res.status(502).json({ error: 'Google could not start this voice session. Check the project key, model access, billing, and quota.' });
    return res.status(200).json({ token: result.name, setup, expires, maxSessionSeconds: seconds });
  } catch (error) {
    if(error instanceof LimitError)return res.status(429).json({error:error.message});
    // Operational classification only: never log credentials, context or provider response bodies.
    const failure = error as { statusCode?: number; type?: string; message?: string };
    const hint = /verification|payment.method|verify/i.test(failure.message || '') ? 'account_verification' : /oidc|api.key/i.test(failure.message || '') ? 'credential_requirement' : /credit|fund|quota|budget/i.test(failure.message || '') ? 'billing_or_quota' : /policy|denied|forbidden|not.allowed/i.test(failure.message || '') ? 'access_policy' : 'unknown';
    const kinds = ['authentication_error', 'insufficient_funds', 'rate_limit_error', 'invalid_request_error', 'internal_server_error', 'forbidden', 'access_policy_denied', 'response_error'];
    console.error('Living Book voice token failed', { provider: config.provider, hint, status: Number.isInteger(failure.statusCode) ? failure.statusCode : null, kind: kinds.includes(failure.type || '') ? failure.type : 'connection_error' });
    return res.status(502).json({ error: 'Google voice is unavailable right now. Your written work is safe.' });
  }
}
