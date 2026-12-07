export const liveEndpoint = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
export function socketUrl(token) { return liveEndpoint + '?access_token=' + encodeURIComponent(token); }
export function pcm16Bytes(samples) {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  samples.forEach((sample, i) => { const value = Math.max(-1, Math.min(1, sample)); view.setInt16(i * 2, Math.round(value * (value < 0 ? 32768 : 32767)), true); });
  return bytes;
}
export function pcm16Floats(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return Float32Array.from({ length: Math.floor(bytes.length / 2) }, (_, i) => view.getInt16(i * 2, true) / 32768);
}
export function base64Encode(bytes) {
  let value = ''; for (const byte of bytes) value += String.fromCharCode(byte);
  return btoa(value);
}
export const base64Decode = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
export const audioMessage = (bytes, rate) => ({ realtimeInput: { audio: { data: base64Encode(bytes), mimeType: `audio/pcm;rate=${rate}` } } });
export const textMessage = text => ({ realtimeInput: { text } });
export const contextMessage = (questionId, label) => ({ clientContent: { turns: [{ role: 'user', parts: [{ text: `CONTEXT UPDATE ONLY: the active question is ${questionId}: ${label}. Wait for the reader's next utterance before replying.` }] }], turnComplete: false } });
export function validHandoff(call) { return call?.name === 'request_guide' && ['hill', 'expert'].includes(call.args?.guide) && typeof call.id === 'string'; }
