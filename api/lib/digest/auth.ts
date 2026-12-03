import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient, type User } from '@supabase/supabase-js';

export const DIGEST_SESSION_COOKIE = '__Host-digest_session';
export const DIGEST_FLOW_COOKIE = '__Host-digest_oauth';
export const googleDigestLogin = () => process.env.DAILY_DIGEST_AUTH_MODE === 'google';

export function digestAuthConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  const ownerId = process.env.DAILY_DIGEST_OWNER_AUTH_ID;
  const ownerEmail = process.env.DAILY_DIGEST_OWNER_EMAIL?.trim().toLowerCase();
  const origin = process.env.DAILY_DIGEST_APP_ORIGIN;
  if (!url || !key || !ownerId || !ownerEmail || !origin || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(ownerId)) {
    throw new Error('Google sign-in is not configured');
  }
  const app = new URL(origin);
  const auth = new URL(url);
  if (app.protocol !== 'https:' || app.origin !== origin || auth.protocol !== 'https:' ||
      (auth.origin !== url && auth.origin + '/' !== url)) throw new Error('Exact HTTPS origins are required');
  return { url: auth.origin, key, ownerId, ownerEmail, origin: app.origin };
}
export type DigestAuthConfig = ReturnType<typeof digestAuthConfig>;

export function digestCookie(name: string, value: string, maxAge: number, sameSite: 'Strict' | 'Lax' = 'Strict') {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=${sameSite}; Max-Age=${Math.max(0, Math.floor(maxAge))}`;
}

export function readDigestCookie(header: string, name: string): string | undefined {
  const matches = header.split(';').map(x => x.trim()).filter(x => x.startsWith(name + '='));
  if (matches.length !== 1) return;
  try { return decodeURIComponent(matches[0].slice(name.length + 1)); } catch { return; }
}

export function isDigestOwner(user: User | null, { ownerId, ownerEmail }: DigestAuthConfig) {
  return Boolean(user?.id === ownerId && user.email_confirmed_at && user.email?.toLowerCase() === ownerEmail &&
    user.identities?.some(identity =>
      identity.provider === 'google' &&
      typeof identity.identity_data?.email === 'string' &&
      identity.identity_data.email.toLowerCase() === ownerEmail &&
      identity.identity_data.email_verified === true
    ));
}

// Supabase verifies the JWT first. Claims decoded from that same token then narrow access to an owner OAuth session.
export async function verifyDigestSession(token: string, config: DigestAuthConfig): Promise<number | null> {
  if (!token || token.length > 3800 || token.split('.').length !== 3) return null;
  const client = createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !isDigestOwner(data.user, config)) return null;
  try {
    const { iss, sub, aud, exp, amr } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    const seconds = Math.floor(exp - Date.now() / 1000);
    return iss === config.url + '/auth/v1' && sub === config.ownerId && aud === 'authenticated' &&
      Number.isFinite(exp) && seconds > 0 && Array.isArray(amr) &&
      amr.some((entry: { method?: string } | null) => entry?.method === 'oauth') ? Math.min(seconds, 3600) : null;
  } catch { return null; }
}

export async function requireDigestOwner(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Vary', 'Cookie');
  const token = readDigestCookie(req.headers.cookie ?? '', DIGEST_SESSION_COOKIE);
  if (!token) { res.status(401).json({ error: 'Google sign-in required' }); return false; }
  try {
    if (await verifyDigestSession(token, digestAuthConfig())) return true;
    res.status(401).json({ error: 'Google sign-in required' });
  } catch {
    res.status(503).json({ error: 'Google sign-in unavailable' });
  }
  return false;
}
