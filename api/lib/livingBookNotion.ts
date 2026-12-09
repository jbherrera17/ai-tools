import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const bytes = (value: ArrayLike<number>) => Uint8Array.from(value);
const concat = (...values: ArrayLike<number>[]) => Uint8Array.from(values.flatMap(value => Array.from(value)));

export const sessionCookie = '__Host-living-book-notion';
export const flowCookie = '__Host-living-book-notion-flow';
export function notionConfig() {
  const clientId = process.env.LIVING_BOOK_NOTION_CLIENT_ID;
  const clientSecret = process.env.LIVING_BOOK_NOTION_CLIENT_SECRET;
  const origin = process.env.LIVING_BOOK_APP_ORIGIN || 'https://ai.jbherrera.com';
  if (!clientId || !clientSecret) return null;
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.origin !== origin) throw new Error('Invalid app origin');
  return { clientId, clientSecret, origin, redirect: origin + '/api/living-book-notion?action=callback' };
}
export function seal(value: object, secret: string): string {
  const iv = bytes(randomBytes(12));
  const cipher = createCipheriv('aes-256-gcm', bytes(createHash('sha256').update(secret).digest()), iv);
  const encrypted = concat(cipher.update(JSON.stringify(value), 'utf8'), cipher.final());
  return Buffer.from(concat(iv, cipher.getAuthTag(), encrypted)).toString('base64url');
}
export function unseal(value: string, secret: string): Record<string, any> | null {
  try {
    if (!/^[A-Za-z0-9_-]{20,3800}$/.test(value)) return null;
    const raw = Buffer.from(value, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', bytes(createHash('sha256').update(secret).digest()), bytes(raw.subarray(0, 12)));
    decipher.setAuthTag(bytes(raw.subarray(12, 28)));
    const parsed = JSON.parse(new TextDecoder().decode(concat(decipher.update(bytes(raw.subarray(28))), decipher.final())));
    return typeof parsed.expires === 'number' && parsed.expires > Date.now() ? parsed : null;
  } catch { return null; }
}
export function readCookie(header: string, name: string) {
  return header.split(';').map(s => s.trim()).find(s => s.startsWith(name + '='))?.slice(name.length + 1) || '';
}
export const cookie = (name: string, value: string, seconds: number) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${seconds}`;
export function equalToken(a: unknown, b: unknown): boolean {
  return typeof a === 'string' && typeof b === 'string' && /^[A-Za-z0-9_-]{32,100}$/.test(a) && /^[A-Za-z0-9_-]{32,100}$/.test(b) && a.length === b.length && timingSafeEqual(new TextEncoder().encode(a), new TextEncoder().encode(b));
}
type RichText = { type: 'text'; text: { content: string }; annotations?: { bold: boolean } };
function richText(value: string): RichText[] {
  // Protect escaped punctuation before interpreting the exporter’s bold labels.
  const escaped: string[] = [];
  const safe = value.replace(/\\([\\`*_{}\[\]()<>#+.!|~>-])/g, (_, c: string) => `\u0000${escaped.push(c) - 1}\u0000`);
  const restore = (s: string) => s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => escaped[Number(i)] || '');
  return safe.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).flatMap(part => {
    const bold = part.startsWith('**') && part.endsWith('**');
    const text = restore(bold ? part.slice(2, -2) : part);
    return Array.from({ length: Math.ceil(text.length / 1800) }, (_, i) => ({ type: 'text' as const, text: { content: text.slice(i * 1800, (i + 1) * 1800) }, ...(bold ? { annotations: { bold: true } } : {}) }));
  });
}
export function markdownBlocks(markdown: string) {
  if (markdown.length > 60_000 || markdown.includes('\u0000')) throw new Error('Document too large or invalid');
  const blocks: object[] = [];
  for (const paragraph of markdown.trim().split(/\n\s*\n/)) {
    if (!paragraph.trim()) continue;
    const heading = paragraph.match(/^(#{1,3}) (.*)$/s);
    if (heading) {
      const type = `heading_${heading[1].length}`;
      blocks.push({ object: 'block', type, [type]: { rich_text: richText(heading[2]) } });
    } else if (paragraph.startsWith('> ')) {
      blocks.push({ object: 'block', type: 'quote', quote: { rich_text: richText(paragraph.replace(/^> ?/gm, '')) } });
    } else if (/^\d+\. /.test(paragraph)) {
      for (const line of paragraph.split('\n')) blocks.push({ object: 'block', type: 'numbered_list_item', numbered_list_item: { rich_text: richText(line.replace(/^\d+\. /, '')) } });
    } else blocks.push({ object: 'block', type: 'paragraph', paragraph: { rich_text: richText(paragraph) } });
  }
  if (blocks.length > 250) throw new Error('Document has too many sections');
  return blocks;
}

/** OAuth returns only to a public book/session path; never accepts a host or private draft. */
export function notionReturnPath(value:unknown):string {
 if(typeof value!=='string'||value.length>250)return '/living-book/think-and-grow-rich';
 return /^\/living-book\/(?:sites\/)?[a-z0-9]+(?:-[a-z0-9]+)*(?:\?session=[a-z0-9]+(?:-[a-z0-9]+)*)?$/.test(value)?value:'/living-book/think-and-grow-rich';
}
