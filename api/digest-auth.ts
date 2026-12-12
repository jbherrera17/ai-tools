import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  DIGEST_FLOW_COOKIE, DIGEST_SESSION_COOKIE, digestAuthConfig,
  digestCookie, googleDigestLogin, readDigestCookie, verifyDigestSession,
} from './lib/digest/auth.js';

const destination = '/admin?section=daily-digest';
const flowValue = /^[A-Za-z0-9_-]{43}$/;
const clearFlow = () => digestCookie(DIGEST_FLOW_COOKIE, '', 0, 'Lax');

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (req.method === 'GET' && req.query.action === undefined) {
    return res.status(200).json({ mode: googleDigestLogin() ? 'google' : 'token' });
  }
  if (!googleDigestLogin()) return res.status(404).json({ error: 'Google sign-in is not enabled' });
  let config: ReturnType<typeof digestAuthConfig>;
  try { config = digestAuthConfig(); } catch { return res.status(503).json({ error: 'Google sign-in is not configured' }); }
  if (req.method === 'POST' || req.method === 'DELETE') {
    if (req.headers.origin !== config.origin) return res.status(403).json({ error: 'Forbidden' });
    if (req.method === 'DELETE') {
      res.setHeader('Set-Cookie', [clearFlow(), digestCookie(DIGEST_SESSION_COOKIE, '', 0)]);
      return res.status(200).json({ signedOut: true });
    }
    const nativeForm = req.headers['content-type']?.split(';')[0].trim().toLowerCase() === 'application/x-www-form-urlencoded';
    const input = nativeForm && typeof req.body === 'string' ? Object.fromEntries(new URLSearchParams(req.body)) : req.body;
    const verifier = randomBytes(32).toString('base64url');
    const state = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const flow = Buffer.from(JSON.stringify({ verifier, state, expires: Date.now() + 600_000, destination: input?.returnTo === "/living-book/studio" ? "/living-book/studio" : destination })).toString('base64url');
    const callback = new URL('/api/digest-auth', config.origin);
    callback.search = new URLSearchParams({ action: 'callback', state }).toString();
    const target = new URL('/auth/v1/authorize', config.url);
    target.search = new URLSearchParams({
      provider: 'google', redirect_to: callback.toString(), code_challenge: challenge,
      code_challenge_method: 's256', scopes: 'openid email profile', prompt: 'select_account',
    }).toString();
    res.setHeader('Set-Cookie', digestCookie(DIGEST_FLOW_COOKIE, flow, 600, 'Lax'));
    if(nativeForm) return res.redirect(303, target.toString());
    return res.status(200).json({ url: target.toString() });
  }
  if (req.method !== 'GET' || req.query.action !== 'callback') {
    return res.status(405).setHeader('Allow', 'GET, POST, DELETE').json({ error: 'Method not allowed' });
  }

  res.setHeader('Set-Cookie', clearFlow());
  let failureDestination = destination;
  try {
    const raw = readDigestCookie(req.headers.cookie ?? '', DIGEST_FLOW_COOKIE);
    const state = req.query.state;
    const code = req.query.code;
    if (!raw || raw.length > 400 || typeof state !== 'string' || !flowValue.test(state) ||
        typeof code !== 'string' || !code || code.length > 4096) throw new Error('Invalid callback');
    const flow = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (typeof flow.verifier !== 'string' || !flowValue.test(flow.verifier) || typeof flow.state !== 'string' ||
        !flowValue.test(flow.state) || !Number.isFinite(flow.expires) || flow.expires < Date.now() ||
        !timingSafeEqual(new TextEncoder().encode(state), new TextEncoder().encode(flow.state))) throw new Error('Invalid sign-in');
    if (flow.destination === '/living-book/studio') failureDestination = flow.destination;
    const response = await fetch(config.url + '/auth/v1/token?grant_type=pkce', {
      method: 'POST', headers: { apikey: config.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ auth_code: code, code_verifier: flow.verifier }), signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) throw new Error('Sign-in exchange failed');
    const { access_token: token } = await response.json();
    const duration = typeof token === 'string' ? await verifyDigestSession(token, config) : null;
    if (!duration) throw new Error('Not the configured owner');
    res.setHeader('Set-Cookie', [clearFlow(), digestCookie(DIGEST_SESSION_COOKIE, token, duration)]);
    return res.redirect(303, config.origin + (flow.destination === "/living-book/studio" ? flow.destination : destination));
  } catch {
    return res.redirect(303, config.origin + failureDestination + (failureDestination.includes('?') ? '&' : '?') + 'error=signin');
  }
}
