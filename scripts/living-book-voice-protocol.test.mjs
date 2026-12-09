import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { books } from '../public/scripts/living-book/catalog.js';
import { pcm16Bytes, pcm16Floats, audioMessage, base64Decode, socketUrl, validHandoff, contextMessage } from '../public/scripts/living-book/voice-protocol.js';

test('mono audio is clamped and encoded as signed 16-bit little-endian PCM', () => {
  const data = pcm16Bytes(new Float32Array([-2, -1, 0, .5, 1, 2]));
  const view = new DataView(data.buffer);
  assert.deepEqual(Array.from({ length: 6 }, (_, i) => view.getInt16(i * 2, true)), [-32768, -32768, 0, 16384, 32767, 32767]);
  const message = audioMessage(data, 16000);
  assert.equal(message.realtimeInput.audio.mimeType, 'audio/pcm;rate=16000');
  assert.deepEqual(base64Decode(message.realtimeInput.audio.data), data);
  assert.equal(pcm16Floats(data)[3], .5);
});

test('the browser uses constrained ephemeral auth and only permits explicit guide tool actions', () => {
  const url = new URL(socketUrl('auth_tokens/example+token'));
  assert.equal(url.protocol, 'wss:');
  assert.ok(url.pathname.endsWith('BidiGenerateContentConstrained'));
  assert.equal(url.searchParams.get('access_token'), 'auth_tokens/example+token');
  assert.equal(url.searchParams.has('key'), false);
  assert.equal(validHandoff({ name: 'request_guide', id: '1', args: { guide: 'expert' } }), true);
  assert.equal(validHandoff({ name: 'save_answer', id: '2', args: { guide: 'expert' } }), false);
  assert.equal(validHandoff({ name: 'request_guide', id: '3', args: { guide: 'unknown' } }), false);
  assert.equal(contextMessage('goal', 'My aim').clientContent.turnComplete, false);
});

test('the generated server voice source stays synchronized with book quotations and question limits', () => {
  const pack = JSON.parse(readFileSync(new URL('../api/lib/livingBookVoiceSource.json', import.meta.url), 'utf8'));
  for (const book of books) for (const session of book.sessions || [book.session]) {
    const entry = pack.find(item => item.id === book.id && item.sessionId === session.id);
    assert.deepEqual(entry.source.passages, session.source.document.passages);
    for (const field of session.steps.flatMap(step => step.fields || [])) {
      const question = entry.questions.find(item => item.id === field.id);
      assert.equal(question.max, field.max || 100);
      assert.equal(question.quoteId, field.guidance?.quote?.id || null);
    }
  }
});
