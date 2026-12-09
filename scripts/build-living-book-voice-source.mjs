import { writeFileSync } from 'node:fs';
import { books } from '../public/scripts/living-book/catalog.js';
const pack = books.flatMap(book => (book.sessions || [book.session]).map(session => ({
  id: book.id, title: book.title, author: book.author,
  sessionId: session.id, principle: session.title,
  source: session.source.document,
  questions: session.steps.flatMap(step => (step.fields || []).map(field => ({ id: field.id, label: field.label, max: field.max || 100, quoteId: field.guidance?.quote?.id || null, teacher: field.guidance?.teacher || '' }))),
  introduction: session.voices.find(v => v.id === 'expert')?.paragraphs.join('\n\n') || ''
})));
writeFileSync(new URL('../api/lib/livingBookVoiceSource.json', import.meta.url), JSON.stringify(pack, null, 2) + '\n');
console.log('Generated server voice source from the book catalog.');
