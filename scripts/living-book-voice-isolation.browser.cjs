// Fully isolated controller regression: fictional book, fake audio, fake transport, no server.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const origin = 'http://127.0.0.1:4187';
const fakeAudio = `
window.mock = { connections: [], audios: [], saved: [], messages: [] };
export class VoiceAudio {
  constructor(onInput) { this.onInput = onInput; window.mock.audios.push(this); }
  async start(microphone) { this.microphone = microphone; }
  async stop() { this.stopped = true; }
  interrupt() {} mute(value) { this.muted = value; } play() { window.mock.played = (window.mock.played || 0) + 1; }
}
export class GoogleLiveConnection {
  constructor(callbacks) { this.callbacks = callbacks; window.mock.connections.push(this); }
  async connect() {} close() { this.closed = true; }
  send(message) { window.mock.messages.push(message); return true; }
  sendAudio() { window.mock.audioFrames = (window.mock.audioFrames || 0) + 1; }
}`;
const fixture = `<!doctype html><html><body><div id="slot"></div><script type="module">
import { createVoiceSession } from '/voice-session.js';
window.WebSocket = class { constructor() { throw new Error('Real WebSockets forbidden in isolation test'); } };
const book = { id: 'fictional-book', author: 'Fictional Author', version: 1, session: { id: 'fictional-practice', title: 'Fictional Practice', steps: [{ fields: [{ id: 'goal', label: 'Fictional aim', type: 'text', max: 500 }] }] } };
window.controller = createVoiceSession(book, () => ({ fields: { goal: 'Fictional written aim' } }), (id, text) => { window.mock.saved.push({ id, text }); });
window.controller.mount(document.querySelector('#slot')); window.controller.follow('goal'); window.controller.open();
</script></body></html>`;
(async () => {
 const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE || '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
 try {
  const context = await browser.newContext({ acceptDownloads: true, reducedMotion: 'reduce' });
  const requests = [], blocked = [], errors = [];
  let rejectHandoff;
  await context.route('**/*', async route => {
   const url = new URL(route.request().url());
   if (url.origin !== origin) { blocked.push(url.origin); return route.abort(); }
   if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: fixture });
   if (url.pathname === '/voice-audio.js') return route.fulfill({ contentType: 'text/javascript', body: fakeAudio });
   if (['/voice-session.js', '/voice-protocol.js', '/report.js'].includes(url.pathname)) return route.fulfill({ contentType: 'text/javascript', body: await fs.readFile(path.join(__dirname, '../public/scripts/living-book', url.pathname.slice(1)), 'utf8') });
   if (url.pathname === '/api/living-book-voice') {
    if (route.request().method() === 'GET') return route.fulfill({ json: { available: true } });
    const data = route.request().postDataJSON(); requests.push(data);
    if (data.accessCode !== 'fictional-test-code') return route.fulfill({ status: 401, json: { error: 'Fixture access rejected' } });
    if (rejectHandoff && data.guide === 'expert') { const gate = rejectHandoff; rejectHandoff = null; gate.entered(); await gate.promise; return route.abort(); }
    return route.fulfill({ json: { fixture: true } });
   }
   blocked.push(url.pathname); return route.abort();
  });
  const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin); await page.locator('[data-voice=keyboard]:enabled').waitFor();
  const start = async (microphone = false) => {
   await page.locator('#lb-voice-code').fill('fictional-test-code');
   await page.locator(`[data-voice=${microphone ? 'start' : 'keyboard'}]`).click();
   await page.locator('[data-voice-guide=hill]:enabled').waitFor();
  };
  const emit = async (speaker, text, index = -1) => page.evaluate(({speaker,text,index}) => window.mock.connections.at(index).callbacks.transcript(speaker,text,true), {speaker,text,index});
  const handoff = async () => { await page.locator('[data-voice-guide=expert]').click(); await page.locator('[data-voice-guide=expert][aria-pressed=true]:enabled').waitFor(); };
  const end = async () => { await page.locator('[data-voice=end]').click(); await page.locator('[data-voice=keyboard]:enabled').waitFor(); };
  const send = async text => { await page.locator('#lb-voice-text').fill(text); await page.locator('.lb-voice-message-form button').click(); };
  const privacy = await page.locator('.lb-voice-privacy').innerText();
  assert.match(privacy, /Typed messages and microphone audio are sent/);
  assert.match(privacy, /does not delete data already sent to providers/);
  await start(); assert.deepEqual(requests.at(-1).history, []);
  await send('Fictional session A typed note'); await emit('user', 'Fictional session A spoken note'); await emit('guide', 'Fictional session A guide note');
  await handoff();
  assert.ok(requests.at(-1).history.some(t => t.text === 'Fictional session A typed note'));
  assert.ok(requests.at(-1).history.some(t => t.text === 'Fictional session A spoken note'));
  assert.deepEqual(requests.at(-1).fields, {});
  await page.locator('#lb-voice-text').fill('Fictional unsent draft');
  await end(); assert.equal(await page.locator('#lb-voice-text').inputValue(), '');
  const downloadPromise = page.waitForEvent('download'); await page.locator('[data-voice=download]').click();
  const exportText = await fs.readFile(await (await downloadPromise).path(), 'utf8');
  assert.match(exportText, /Fictional session A typed note/); assert.match(exportText, /Fictional session A spoken note/);
  await start(true); assert.deepEqual(requests.at(-1).history, []);
  // A closed connection and its audio callback must not alter the next session.
  await page.evaluate(() => {
   const stale = window.mock.connections[0].callbacks;
   stale.transcript('user','Fictional stale event',true); stale.audio('fixture','fixture'); stale.handoff('expert'); stale.expiring(); stale.closed(); stale.error('Fictional stale error');
   window.mock.audios[0].onInput(new Uint8Array([0,0]),16000);
  });
  assert.equal(await page.locator('#lb-voice-transcript').getByText('Fictional stale event').count(), 0);
  assert.equal(await page.evaluate(() => window.mock.audioFrames || 0), 0);
  assert.equal(await page.evaluate(() => window.mock.played || 0), 0);
  await send('Fictional session B typed note'); await emit('user', 'Fictional session B spoken note');
  await handoff();
  assert.ok(requests.at(-1).history.some(t => t.text === 'Fictional session B spoken note'));
  assert.ok(requests.at(-1).history.every(t => !t.text.includes('session A') && !t.text.includes('stale')));
  await page.locator('[data-voice=clear]').click();
  await page.evaluate(() => window.mock.connections.at(-1).callbacks.handoff('hill'));
  await page.locator('[data-voice-guide=hill][aria-pressed=true]:enabled').waitFor();
  assert.ok(requests.at(-1).history.some(t => t.text === 'Fictional session B typed note'));
  // A handoff that fails after End must not terminate a subsequent session.
  let release, entered;
  const pendingHandoff = new Promise(resolve => { entered = resolve; });
  rejectHandoff = { promise: new Promise(resolve => { release = resolve; }), entered: () => entered() };
  const requestCount = requests.length;
  await page.locator('[data-voice-guide=expert]').click();
  await pendingHandoff;
  assert.equal(requests.length, requestCount + 1);
  await end(); await start(); assert.deepEqual(requests.at(-1).history, []);
  const failedHandoff = page.waitForEvent('requestfailed', request => request.url().endsWith('/api/living-book-voice'));
  release(); await failedHandoff;
  await page.evaluate(() => new Promise(requestAnimationFrame));
  assert.equal(await page.locator('[data-voice=end]').isEnabled(), true);
  await end();
  await page.locator('#lb-voice-code').fill('fictional-wrong-code'); await page.locator('[data-voice=keyboard]').click();
  await page.getByText('Fixture access rejected', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.mock.saved.length), 0);
  assert.deepEqual(blocked, []); assert.deepEqual(errors, []);
  console.log('PASS: fresh typed/microphone starts; same-session button/request continuity; export isolation; late callback/frame/handoff rejection; typed/audio disclosure; invite gate; no written saves or external requests.');
 } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
