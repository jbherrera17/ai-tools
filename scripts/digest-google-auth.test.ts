import test from 'node:test';
import assert from 'node:assert/strict';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import auth from '../api/digest-auth.js';
import digest from '../api/daily-digest.js';
import { digestAuthConfig, DIGEST_FLOW_COOKIE, DIGEST_SESSION_COOKIE, readDigestCookie } from '../api/lib/digest/auth.js';

const settings = {
  DAILY_DIGEST_AUTH_MODE: 'google',
  DAILY_DIGEST_APP_ORIGIN: 'https://digest.example',
  DAILY_DIGEST_OWNER_AUTH_ID: '26491a5d-06c2-4c62-a1d3-d5051798e137',
  DAILY_DIGEST_OWNER_EMAIL: 'owner@example.com',
  DAILY_DIGEST_ADMIN_TOKEN: 'legacy-token',
  ADMIN_API_TOKEN: 'full-token',
  SUPABASE_URL: 'https://auth.example',
  SUPABASE_ANON_KEY: 'public-key',
  SUPABASE_PUBLISHABLE_KEY: 'publishable-key',
};
const originalEnv = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
const originalFetch = globalThis.fetch;
const owner = {
  id: settings.DAILY_DIGEST_OWNER_AUTH_ID,
  email: settings.DAILY_DIGEST_OWNER_EMAIL,
  email_confirmed_at: '2026-01-01',
  identities: [{ provider: 'google', identity_data: { email: settings.DAILY_DIGEST_OWNER_EMAIL, email_verified: true } }],
};
function scenario(name: string, run: () => Promise<void>) {
  test(name, async () => {
    Object.assign(process.env, settings);
    try { await run(); } finally {
      for (const [key, value] of Object.entries(originalEnv)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      globalThis.fetch = originalFetch;
    }
  });
}

function call(method = 'GET', query = {}, headers = {}) {
  return { method, query, headers } as unknown as VercelRequest;
}
function response() {
  const state = { status: 200, headers: {} as Record<string, string | string[]>, body: {} as Record<string, unknown>, location: '' };
  const res = {
    setHeader(key: string, value: string | string[]) { state.headers[key] = value; return res; },
    status(code: number) { state.status = code; return res; },
    json(value: Record<string, unknown>) { state.body = value; return res; },
    redirect(code: number, location: string) { state.status = code; state.location = location; return res; },
  } as unknown as VercelResponse;
  return { res, state };
}
function jwt(extra = {}) {
  const claims = {
    iss: settings.SUPABASE_URL + '/auth/v1', sub: owner.id, aud: 'authenticated',
    exp: Math.floor(Date.now() / 1000) + 4200, amr: [{ method: 'oauth' }], ...extra,
  };
  return 'header.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.signature';
}
async function start() {
  const r = response();
  await auth(call('POST', {}, { origin: settings.DAILY_DIGEST_APP_ORIGIN }), r.res);
  const target = new URL(String(r.state.body.url));
  const callback = new URL(target.searchParams.get('redirect_to')!);
  const flowCookie = String(r.state.headers['Set-Cookie']).split(';')[0];
  return { ...r, target, callback, flowCookie };
}

scenario('mode is staged: token mode does not start Google login and exposes no configuration', async () => {
  delete process.env.DAILY_DIGEST_AUTH_MODE;
  const m = response();
  await auth(call(), m.res);
  assert.deepEqual(m.state.body, { mode: 'token' });
  const start = response();
  await auth(call('POST'), start.res);
  assert.equal(start.state.status, 404);
});

scenario('sign-in requires exact HTTPS setup and same-origin initiation', async () => {
  const forbidden = response();
  await auth(call('POST', {}, { origin: 'https://other.example' }), forbidden.res);
  assert.equal(forbidden.state.status, 403);
  const enabled = await start();
  assert.equal(enabled.target.origin, settings.SUPABASE_URL);
  assert.equal(enabled.target.searchParams.get('provider'), 'google');
  assert.equal(enabled.target.searchParams.get('scopes'), 'openid email profile');
  assert.equal(enabled.target.searchParams.get('code_challenge_method'), 's256');
  assert.equal(enabled.callback.origin, settings.DAILY_DIGEST_APP_ORIGIN);
  assert.equal(enabled.callback.pathname, '/api/digest-auth');
  assert.match(String(enabled.state.headers['Set-Cookie']), /HttpOnly; Secure; SameSite=Lax; Max-Age=600/);
  assert.ok(!String(enabled.state.body.url).includes(owner.email));
  process.env.DAILY_DIGEST_APP_ORIGIN = 'http://digest.example';
  assert.throws(digestAuthConfig);
});

scenario('callback verifies same-browser state before PKCE exchange, pins owner, and retains only access cookie', async () => {
  const began = await start();
  const flow = JSON.parse(Buffer.from(readDigestCookie(began.flowCookie, DIGEST_FLOW_COOKIE)!, 'base64url').toString());
  let exchanges = 0;
  globalThis.fetch = (async (url, options) => {
    const path = new URL(String(url)).pathname;
    if (path.endsWith('/token')) {
      exchanges++;
      assert.deepEqual(JSON.parse(String(options?.body)), { auth_code: 'test-code', code_verifier: flow.verifier });
      return Response.json({ access_token: jwt(), refresh_token: 'never keep this', provider_token: 'nor this' });
    }
    assert.equal(path, '/auth/v1/user');
    return Response.json(owner);
  }) as typeof fetch;
  const wrong = response();
  await auth(call('GET', { action: 'callback', code: 'test-code', state: 'x'.repeat(43) }, { cookie: began.flowCookie }), wrong.res);
  assert.equal(exchanges, 0);
  assert.match(wrong.state.location, /error=signin$/);
  const right = response();
  await auth(call('GET', { action: 'callback', code: 'test-code', state: flow.state }, { cookie: began.flowCookie }), right.res);
  assert.equal(exchanges, 1);
  assert.equal(right.state.location, settings.DAILY_DIGEST_APP_ORIGIN + '/admin?section=daily-digest');
  assert.match(String(right.state.headers['Set-Cookie']), /__Host-digest_session=.*HttpOnly; Secure; SameSite=Strict; Max-Age=3600/);
  assert.doesNotMatch(JSON.stringify(right.state), /never keep this|nor this/);
});

scenario('private digest requires a live owner OAuth session, even when old tokens are configured', async () => {
  for (const authorization of ['Bearer legacy-token', 'Bearer full-token']) {
    const legacy = response();
    await digest(call('GET', { action: 'admin' }, { authorization }), legacy.res);
    assert.equal(legacy.state.status, 401);
  }
  for (const [profile, claims, expected] of [
    [owner, {}, 200],
    [{ ...owner, id: 'another-user' }, {}, 401],
    [{ ...owner, email_confirmed_at: null }, {}, 401],
    [{ ...owner, identities: [{ provider: 'google', identity_data: { email: owner.email, email_verified: false } }] }, {}, 401],
    [owner, { iss: 'https://unexpected.example/auth/v1' }, 401],
    [owner, { amr: [{ method: 'password' }] }, 401],
    [owner, { exp: 1 }, 401],
  ] as const) {
    globalThis.fetch = (async () => Response.json(profile)) as typeof fetch;
    const session = response();
    await digest(call('GET', { action: 'admin-session' }, { cookie: DIGEST_SESSION_COOKIE + '=' + jwt(claims) }), session.res);
    assert.equal(session.state.status, expected);
    if (expected === 200) assert.deepEqual(session.state.body, { access: 'digest' });
  }
});

scenario('sign-out uses the exact app origin and clears only Digest cookies', async () => {
  const wrong = response();
  await auth(call('DELETE', {}, { origin: 'https://other.example' }), wrong.res);
  assert.equal(wrong.state.status, 403);
  const right = response();
  await auth(call('DELETE', {}, { origin: settings.DAILY_DIGEST_APP_ORIGIN }), right.res);
  assert.equal(right.state.status, 200);
  const values = right.state.headers['Set-Cookie'] as string[];
  assert.equal(values.length, 2);
  assert.ok(values.every(cookie => cookie.includes('Max-Age=0') && cookie.startsWith('__Host-digest_')));
});

scenario('Studio sign-in keeps only its allowlisted return destination',async()=>{
 const result=response();const req=call('POST',{}, {origin:settings.DAILY_DIGEST_APP_ORIGIN});req.body={returnTo:'/living-book/studio'};
 await auth(req,result.res);const raw=readDigestCookie(String(result.state.headers['Set-Cookie']).split(';')[0],DIGEST_FLOW_COOKIE)!;
 assert.equal(JSON.parse(Buffer.from(raw,'base64url').toString()).destination,'/living-book/studio');
 const rejected=response();req.body={returnTo:'https://attacker.invalid'};await auth(req,rejected.res);
 const safe=readDigestCookie(String(rejected.state.headers['Set-Cookie']).split(';')[0],DIGEST_FLOW_COOKIE)!;
 assert.equal(JSON.parse(Buffer.from(safe,'base64url').toString()).destination,'/admin?section=daily-digest');
});

scenario('Studio native form redirects through the existing PKCE flow without a JavaScript fetch',async()=>{
 for(const body of [{returnTo:'/living-book/studio'},'returnTo=%2Fliving-book%2Fstudio']){
  const req=call('POST',{}, {origin:settings.DAILY_DIGEST_APP_ORIGIN,'content-type':'application/x-www-form-urlencoded; charset=UTF-8'});req.body=body;
  const result=response();await auth(req,result.res);assert.equal(result.state.status,303);
  const target=new URL(result.state.location);assert.equal(target.origin,settings.SUPABASE_URL);assert.equal(target.pathname,'/auth/v1/authorize');assert.equal(target.searchParams.get('code_challenge_method'),'s256');
  const raw=readDigestCookie(String(result.state.headers['Set-Cookie']).split(';')[0],DIGEST_FLOW_COOKIE)!;assert.equal(JSON.parse(Buffer.from(raw,'base64url').toString()).destination,'/living-book/studio');
 }
 const wrong=call('POST',{}, {origin:'https://attacker.invalid','content-type':'application/x-www-form-urlencoded'});wrong.body='returnTo=%2Fliving-book%2Fstudio';const forbidden=response();await auth(wrong,forbidden.res);assert.equal(forbidden.state.status,403);
});

scenario('Google sign-in returns the registry owner to /skills on success or failure', async () => {
  const req = call('POST', {}, { origin: settings.DAILY_DIGEST_APP_ORIGIN });
  req.body = { returnTo: '/skills' };
  const began = response();
  await auth(req, began.res);
  const cookie = String(began.state.headers['Set-Cookie']).split(';')[0];
  const callback = new URL(new URL(String(began.state.body.url)).searchParams.get('redirect_to')!);
  for (const ok of [true, false]) {
    globalThis.fetch = async url => String(url).includes('/token')
      ? Response.json({ access_token: jwt() }) : Response.json(ok ? owner : {});
    const result = response();
    await auth(call('GET', { action: 'callback', state: callback.searchParams.get('state'), code: 'test' },
      { cookie }), result.res);
    assert.equal(result.state.location, settings.DAILY_DIGEST_APP_ORIGIN + (ok ? '/skills' : '/skills?error=signin'));
  }
});
