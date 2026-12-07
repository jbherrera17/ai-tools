import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { source } from '../public/scripts/living-book/books/think-and-grow-rich-source.js';

const pdf = process.argv[2];
if (!pdf) throw new Error('Usage: node scripts/verify-living-book-source.mjs /path/to/source.pdf');
const fixture = JSON.parse(readFileSync(new URL('./fixtures/think-and-grow-rich-desire-pages.json', import.meta.url), 'utf8'));
const digest = createHash('sha256').update(readFileSync(pdf)).digest('hex');
if (digest !== fixture.sha256) throw new Error('PDF differs from the verified source edition. Review before updating quotations.');
const pages = execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8' }).split('\f');
const normalize = value => value.replace(/\s+/g, ' ').trim();
for (const quote of source.passages) {
  if (!normalize(pages[quote.pdfPage - 1]).includes(normalize(quote.text))) throw new Error('Source mismatch: ' + quote.id);
}
console.log(`Verified ${source.passages.length} exact quotations against the fingerprinted source PDF.`);
