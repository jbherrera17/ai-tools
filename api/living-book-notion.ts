import type { VercelRequest, VercelResponse } from '@vercel/node';
import { randomBytes } from 'node:crypto';
import { cookie, equalToken, flowCookie, markdownBlocks, notionReturnPath, notionConfig, readCookie, seal, sessionCookie, unseal } from './lib/livingBookNotion.js';

const api = 'https://api.notion.com/v1';
const notionHeaders = (token: string) => ({ Authorization: `Bearer ${token}`, 'Notion-Version': '2025-09-03', 'Content-Type': 'application/json' });
const randomToken = () => randomBytes(32).toString('base64url');
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  let config;
  try { config = notionConfig(); } catch { return res.status(503).json({ error: 'Notion connection is not configured correctly.' }); }
  const action = typeof req.query.action === 'string' ? req.query.action : 'status';
  if (!config) return req.method === 'GET' && action === 'status' ? res.status(200).json({ available: false, connected: false }) : res.status(503).json({ error: 'Direct Notion connection is not configured. Download Markdown and import it into Notion.' });
  const session = unseal(readCookie(req.headers.cookie || '', sessionCookie), config.clientSecret);
  if (req.method === 'GET' && action === 'status') return res.status(200).json({ available: true, connected: !!session, workspace: session?.workspace, csrf: session?.csrf });
  if (req.method === 'GET' && action === 'callback') {
    const flow = unseal(readCookie(req.headers.cookie || '', flowCookie), config.clientSecret);
    res.setHeader('Set-Cookie', cookie(flowCookie, '', 0));
    const destination = notionReturnPath(flow?.returnTo);
    const resultPath = (result:string) => destination + (destination.includes('?')?'&':'?')+'notion='+result;
    if (!flow || !equalToken(flow.state, req.query.state) || typeof req.query.code !== 'string' || req.query.code.length > 4096) return res.redirect(303, config.origin + resultPath('cancelled'));
    try {
      const response = await fetch(api + '/oauth/token', {
        method: 'POST', headers: { Authorization: `Basic ${Buffer.from(config.clientId + ':' + config.clientSecret).toString('base64')}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ grant_type: 'authorization_code', code: req.query.code, redirect_uri: config.redirect }), signal: AbortSignal.timeout(15_000)
      });
      const result = await response.json();
      if (!response.ok || typeof result.access_token !== 'string' || result.access_token.length > 1000) throw new Error('Connection failed');
      const duration = Math.min(Number(result.expires_in) || 86400, 86400);
      if (duration < 1) throw new Error('Connection expired');
      const value = seal({ token: result.access_token, workspace: String(result.workspace_name || 'Your workspace').slice(0, 150), csrf: randomToken(), expires: Date.now() + duration * 1000 }, config.clientSecret);
      res.setHeader('Set-Cookie', [cookie(flowCookie, '', 0), cookie(sessionCookie, value, duration)]);
      return res.redirect(303, config.origin + resultPath('connected'));
    } catch { return res.redirect(303, config.origin + resultPath('error')); }
  }
  if (['POST', 'DELETE'].includes(req.method || '') && req.headers.origin !== config.origin) return res.status(403).json({ error: 'Request must come from this app.' });
  if (req.method === 'POST' && action === 'connect') {
    const state = randomToken();
    res.setHeader('Set-Cookie', cookie(flowCookie, seal({ state, returnTo: notionReturnPath(req.body?.returnTo), expires: Date.now() + 600_000 }, config.clientSecret), 600));
    const url = new URL(api + '/oauth/authorize');
    url.search = new URLSearchParams({ client_id: config.clientId, response_type: 'code', owner: 'user', redirect_uri: config.redirect, state }).toString();
    return res.status(200).json({ url: url.toString() });
  }
  if (!session || typeof session.token !== 'string') return res.status(401).json({ error: 'Connect your Notion workspace to continue.' });
  if (!equalToken(req.headers['x-living-book-csrf'], session.csrf)) return res.status(403).json({ error: 'Refresh your Notion connection and try again.' });
  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', cookie(sessionCookie, '', 0));
    return res.status(200).json({ disconnected: true });
  }
  try {
    if (req.method === 'GET' && action === 'pages') {
      const query = typeof req.query.q === 'string' ? req.query.q.slice(0, 100) : '';
      const response = await fetch(api + '/search', { method: 'POST', headers: notionHeaders(session.token), body: JSON.stringify({ query, filter: { value: 'page', property: 'object' }, page_size: 100, sort: { direction: 'descending', timestamp: 'last_edited_time' } }), signal: AbortSignal.timeout(15_000) });
      const result = await response.json();
      if (!response.ok) return res.status(response.status === 401 ? 401 : 502).json({ error: 'Could not list pages. Check the pages shared with your Notion connection.' });
      return res.status(200).json({ pages: result.results.map((page: any) => ({ id: page.id, title: ((Object.values(page.properties || {}) as any[]).find(p => p.type === 'title')?.title || []).map((t: any) => t.plain_text || t.text?.content || '').join('') || 'Untitled page' })), hasMore: result.has_more });
    }
    if (req.method === 'POST' && action === 'export') {
      const data = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (!data || typeof data.parentPageId !== 'string' || !/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(data.parentPageId) || typeof data.markdown !== 'string' || !data.markdown.trim() || typeof data.title !== 'string' || !data.title.trim() || data.title.length > 200) return res.status(400).json({ error: 'Choose a destination page and a valid document.' });
      let blocks;
      try { blocks = markdownBlocks(data.markdown); } catch { return res.status(400).json({ error: 'Document is too large. Use Markdown import instead.' }); }
      const response = await fetch(api + '/pages', { method: 'POST', headers: notionHeaders(session.token), body: JSON.stringify({ parent: { type: 'page_id', page_id: data.parentPageId }, properties: { title: { type: 'title', title: [{ type: 'text', text: { content: data.title.trim() } }] } }, children: blocks.slice(0, 100) }), signal: AbortSignal.timeout(20_000) });
      const page = await response.json();
      if (!response.ok) return res.status(response.status === 401 ? 401 : 502).json({ error: 'Notion could not create the page. Check that you have permission to add subpages there.' });
      // Return a usable link if a later append fails; never blindly recreate a partial page.
      let complete = true;
      for (let i = 100; i < blocks.length; i += 100) {
        try {
          const append = await fetch(api + `/blocks/${page.id}/children`, { method: 'PATCH', headers: notionHeaders(session.token), body: JSON.stringify({ children: blocks.slice(i, i + 100) }), signal: AbortSignal.timeout(15_000) });
          if (!append.ok) { complete = false; break; }
        } catch { complete = false; break; }
      }
      return res.status(200).json({ url: page.url, complete });
    }
    return res.status(405).setHeader('Allow', 'GET, POST, DELETE').json({ error: 'Method not allowed.' });
  } catch { return res.status(502).json({ error: 'Notion is unavailable right now. Your responses are still in this browser; Markdown export is available.' }); }
}
