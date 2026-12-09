import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/living-book-notion.js';
import { equalToken, markdownBlocks, seal, sessionCookie, unseal } from '../api/lib/livingBookNotion.js';

const secret = 'test-only-not-a-real-notion-secret';
const csrf = 'a'.repeat(43);
const origin = 'https://ai.jbherrera.com';
function sessionHeader() { return `${sessionCookie}=${seal({ token: 'fake-personal-workspace-token', workspace: 'Reader workspace', csrf, expires: Date.now() + 60_000 }, secret)}`; }
async function call(method: string, action: string, options: Record<string, any> = {}) {
  const output = { status: 200, headers: {} as Record<string, any>, body: null as any, redirect: '' };
  const response: any = {
    setHeader(key: string, value: any) { output.headers[key] = value; return this; },
    status(code: number) { output.status = code; return this; },
    json(body: any) { output.body = body; return this; },
    redirect(code: number, url: string) { output.status = code; output.redirect = url; return this; }
  };
  await handler({ method, query: { action, ...options.query }, headers: { origin, ...options.headers }, body: options.body } as any, response);
  return output;
}
const configured = async (fn: () => Promise<void>) => {
  const previous = { ...process.env };
  process.env.LIVING_BOOK_NOTION_CLIENT_ID = 'fake-client-id';
  process.env.LIVING_BOOK_NOTION_CLIENT_SECRET = secret;
  process.env.LIVING_BOOK_APP_ORIGIN = origin;
  try { await fn(); } finally { process.env = previous; }
};

test('tokens are encrypted, authenticated, time-limited, and not compared as arbitrary Unicode', () => {
  const value = seal({ token: 'private-token', expires: Date.now() + 60_000 }, secret);
  assert.ok(!value.includes('private-token'));
  assert.equal(unseal(value, secret)?.token, 'private-token');
  assert.equal(unseal(value, 'wrong-secret'), null);
  assert.equal(unseal(value.slice(0, -3) + 'xxx', secret), null);
  assert.equal(unseal(seal({ expires: 1 }, secret), secret), null);
  assert.equal(equalToken(csrf, csrf), true);
  assert.equal(equalToken('é'.repeat(43), csrf), false);
});

test('missing OAuth configuration leaves learning and Markdown import available', async () => {
  const id = process.env.LIVING_BOOK_NOTION_CLIENT_ID;
  delete process.env.LIVING_BOOK_NOTION_CLIENT_ID;
  try { assert.deepEqual((await call('GET', 'status')).body, { available: false, connected: false }); }
  finally { if (id !== undefined) process.env.LIVING_BOOK_NOTION_CLIENT_ID = id; }
});

test('OAuth uses a fixed redirect and encrypted, expiring flow cookie', async () => configured(async () => {
  const result = await call('POST', 'connect');
  const url = new URL(result.body.url);
  assert.equal(url.origin, 'https://api.notion.com');
  assert.equal(url.searchParams.get('redirect_uri'), origin + '/api/living-book-notion?action=callback');
  assert.match(result.headers['Set-Cookie'], /HttpOnly; Secure; SameSite=Lax/);
  assert.ok(!result.headers['Set-Cookie'].includes(url.searchParams.get('state')!));
  assert.equal((await call('POST', 'connect', { headers: { origin: 'https://attacker.example' } })).status, 403);
  assert.match((await call('GET', 'callback', { query: { state: csrf, code: 'fake-code' } })).redirect, /notion=cancelled$/);
}));

test('connection status exposes no credentials and mutations need CSRF proof', async () => configured(async () => {
  const headers = { cookie: sessionHeader() };
  const status = await call('GET', 'status', { headers });
  assert.equal(status.body.workspace, 'Reader workspace');
  assert.ok(!JSON.stringify(status.body).includes('fake-personal-workspace-token'));
  assert.equal((await call('POST', 'export', { headers, body: {} })).status, 403);
  assert.equal((await call('DELETE', 'disconnect', { headers: { ...headers, 'x-living-book-csrf': csrf } })).body.disconnected, true);
}));

test('Markdown conversion preserves escaped reader content and bounds request size', () => {
  const blocks: any[] = markdownBlocks('# Title\n\n**Your response**\n\n\\# My own heading \\[link\\]\\(https://example.com\\)\n\n' + 'x'.repeat(4500));
  assert.equal(blocks[0].type, 'heading_1');
  assert.equal(blocks[1].paragraph.rich_text[0].annotations.bold, true);
  assert.equal(blocks[2].type, 'paragraph');
  assert.match(blocks[2].paragraph.rich_text.map((v: any) => v.text.content).join(''), /# My own heading \[link\]\(https:\/\/example.com\)/);
  assert.ok(blocks[3].paragraph.rich_text.every((part: any) => part.text.content.length <= 1800));
  assert.throws(() => markdownBlocks('x'.repeat(60_001)));
});

test('Notion exports go only to the selected parent; partial writes return the created page', async () => configured(async () => {
  const original = globalThis.fetch;
  const requests: any[] = [];
  globalThis.fetch = (async (url: any, init: any) => {
    requests.push({ url, body: JSON.parse(init.body), headers: init.headers });
    if (String(url).includes('/blocks/')) throw new Error('Simulated append failure');
    return Response.json({ id: 'new-page', url: 'https://www.notion.so/new-page' });
  }) as any;
  try {
    const result = await call('POST', 'export', { headers: { cookie: sessionHeader(), 'x-living-book-csrf': csrf }, body: { parentPageId: '01234567-89ab-cdef-0123-456789abcdef', title: 'My Desire session', markdown: Array.from({ length: 110 }, (_, i) => `Paragraph ${i}`).join('\n\n') } });
    assert.equal(result.status, 200);
    assert.equal(result.body.complete, false);
    assert.equal(result.body.url, 'https://www.notion.so/new-page');
    assert.equal(requests[0].body.parent.page_id, '01234567-89ab-cdef-0123-456789abcdef');
    assert.equal(requests[0].body.children.length, 100);
    assert.equal(requests.filter(r => r.url.endsWith('/pages')).length, 1);
  } finally { globalThis.fetch = original; }
}));


test('source blockquotes become Notion quote blocks without altering the quoted words', () => {
  const blocks: any[] = markdownBlocks('> Fourth. Create a definite plan for carrying out your desire.');
  assert.equal(blocks[0].type, 'quote');
  assert.equal(blocks[0].quote.rich_text[0].text.content, 'Fourth. Create a definite plan for carrying out your desire.');
});

test('Notion callback returns only to valid public book and session routes',async()=>{
 const {notionReturnPath}=await import('../api/lib/livingBookNotion.js');
 assert.equal(notionReturnPath('/living-book/sites/example-book?session=chapter-one'),'/living-book/sites/example-book?session=chapter-one');
 for(const path of ['https://attacker.invalid','//attacker.invalid','/living-book/example?preview=private','/admin','/living-book/example?session=x&redirect=evil'])assert.equal(notionReturnPath(path),'/living-book/think-and-grow-rich');
});
