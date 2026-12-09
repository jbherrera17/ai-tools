import { htmlEscape as e } from './report.js';
import { VoiceAudio, GoogleLiveConnection } from './voice-audio.js';
import { textMessage, contextMessage } from './voice-protocol.js';

export function createVoiceSession(book, getState, saveAnswer) {
  const authorGuide = book.author === 'Napoleon Hill' ? 'Hill-inspired guide' : `${book.author}-inspired guide`;
  const guideName = guide => guide === 'hill' ? authorGuide : 'Learning Expert';
  const introduction = `Introduction to ${e(book.session.title)}`;
  const panel = document.createElement('section'); panel.className = 'lb-voice-session'; panel.hidden = true;
  panel.setAttribute('aria-labelledby', 'lb-voice-heading');
  panel.innerHTML = `<header class="lb-voice-heading"><div><p class="text-eyebrow">GOOGLE LIVE VOICE · PROTOTYPE</p><h2 class="text-h3" id="lb-voice-heading">Talk through ${book.session.title}</h2></div><button type="button" class="btn btn-ghost" data-voice="close" aria-label="Close voice prototype">×</button></header><p class="text-body-sm">Speak with an AI guide inspired by ${e(book.author)} and bring in the Learning Expert when you want. These are synthetic preset voices, not an original recording of ${e(book.author)}.</p><p class="lb-voice-privacy">The current question and cited book passages are sent to Google, through Vercel AI Gateway when configured. Typed messages and microphone audio are sent as you use them. The app saves no audio recordings; the transcript stays in this tab for download. Recent conversation text is shared when switching guides within the same session. End resets the conversation context this app sends next time; it does not delete data already sent to providers. Google’s data handling depends on the project’s service tier.</p><div class="lb-voice-access"><label class="label" for="lb-voice-code">Invited-tester access code</label><input class="input" id="lb-voice-code" type="password" autocomplete="off" maxlength="200"><label class="lb-voice-share"><input type="checkbox" id="lb-voice-share"> Include my written answers in this conversation</label></div><div class="lb-voice-controls"><button type="button" class="btn btn-primary" data-voice="start" disabled>Start voice</button><button type="button" class="btn btn-secondary" data-voice="keyboard" disabled>Type instead</button><button type="button" class="btn btn-secondary" data-voice="mute" disabled>Pause microphone</button><button type="button" class="btn btn-secondary" data-voice="end" disabled>End session</button></div><p class="lb-voice-status" id="lb-voice-status" role="status">Checking voice availability…</p><div class="lb-voice-guides" role="group" aria-label="Voice guide"><button type="button" class="btn btn-secondary" data-voice-guide="hill" aria-pressed="true" disabled>${e(authorGuide)}</button><button type="button" class="btn btn-secondary" data-voice-guide="expert" aria-pressed="false" disabled>Bring in Learning Expert</button></div><p class="text-caption" id="lb-voice-question">Current question: ${e(introduction)}</p><div class="lb-voice-transcript" id="lb-voice-transcript" role="log" aria-label="Voice conversation transcript" aria-live="off"><p class="text-caption">Your conversation will appear here.</p></div><form class="lb-voice-message-form"><label class="label" for="lb-voice-text">Ask by typing</label><div><input class="input" id="lb-voice-text" maxlength="1000" placeholder="Ask about this principle…" disabled><button class="btn btn-secondary" type="submit" disabled>Send</button></div></form><div class="lb-voice-footer"><span class="text-caption">Five-minute pilot · Save spoken answers only when you choose.</span><button type="button" class="lb-source-link" data-voice="download" disabled>Download transcript</button><button type="button" class="lb-source-link" data-voice="clear">Clear transcript</button></div>`;
  const $ = selector => panel.querySelector(selector);
  let available = false, checking = false, phase = 'idle', guide = 'hill', microphone = false, muted = false;
  let questionId = 'introduction', audio = null, connection = null, accessCode = '', startTime = 0, timer = null, generation = 0;
  // Export/display history is separate from the current connection session’s context.
  let turns = [], activeTurns = [], streaming = {}, counter = 0;
  const fields = book.session.steps.flatMap(step => step.fields || []);
  function status(message) { $('#lb-voice-status').textContent = message; }
  function controls() {
    const busy = ['connecting', 'live', 'switching'].includes(phase), live = phase === 'live';
    $('[data-voice=start]').disabled = !available || busy;
    $('[data-voice=keyboard]').disabled = !available || busy;
    $('[data-voice=end]').disabled = !busy;
    $('[data-voice=mute]').disabled = !live || !microphone;
    $('[data-voice=mute]').textContent = muted ? 'Resume microphone' : 'Pause microphone';
    $('#lb-voice-code').disabled = busy; $('#lb-voice-share').disabled = busy;
    $('#lb-voice-text').disabled = !live; $('.lb-voice-message-form button').disabled = !live;
    panel.querySelectorAll('[data-voice-guide]').forEach(button => { button.disabled = !live; button.setAttribute('aria-pressed', String(button.dataset.voiceGuide === guide)); });
    $('[data-voice=download]').disabled = !turns.length;
  }
  function currentQuestion() { return fields.find(field => field.id === questionId); }
  function drawTranscript() {
    const log = $('#lb-voice-transcript'); log.replaceChildren();
    if (!turns.length) { const note = document.createElement('p'); note.className = 'text-caption'; note.textContent = 'Your conversation will appear here.'; log.append(note); }
    for (const turn of turns) {
      const item = document.createElement('article'); item.className = 'lb-voice-turn';
      const label = document.createElement('strong'); label.textContent = turn.speaker === 'user' ? 'You' : guideName(turn.speaker);
      const text = document.createElement('p'); text.textContent = turn.text; item.append(label, text);
      if (turn.speaker === 'user' && turn.final && currentQuestion() && currentQuestion().type !== 'date') {
        const button = document.createElement('button'); button.type = 'button'; button.className = 'btn btn-ghost btn-sm';
        button.textContent = `Use as my answer: ${currentQuestion().label}`;
        button.onclick = () => { const result = saveAnswer(questionId, turn.text); status(result || 'Spoken answer saved to the written plan. Review and edit it whenever you like.'); };
        item.append(button);
      }
      log.append(item);
    }
    controls();
  }
  function finalize() { for (const turn of turns) turn.final = true; streaming = {}; drawTranscript(); }
  function transcript(speaker, text, finished) {
    if (speaker === 'guide' && streaming.user) { const user = turns.find(turn => turn.id === streaming.user); if (user) user.final = true; delete streaming.user; }
    const resolved = speaker === 'guide' ? guide : 'user';
    let turn = turns.find(item => item.id === streaming[resolved]);
    if (!turn) { turn = { id: ++counter, speaker: resolved, text: '', final: false }; turns.push(turn); activeTurns.push(turn); streaming[resolved] = turn.id; }
    turn.text = (turn.text + text).slice(0, 8000); turn.final = finished;
    if (finished) delete streaming[resolved];
    turns = turns.slice(-40); activeTurns = activeTurns.slice(-40); drawTranscript();
  }
  async function end(message = 'Voice session ended. A new session starts without this conversation’s context. Your written work is safe.') {
    const attempt = ++generation; phase = 'idle'; clearTimeout(timer); connection?.close(); connection = null;
    const previousAudio = audio; audio = null;
    activeTurns = []; streaming = {};
    accessCode = ''; $('#lb-voice-code').value = ''; $('#lb-voice-text').value = ''; microphone = false; muted = false;
    await previousAudio?.stop();
    if (attempt !== generation) return;
    finalize(); controls(); status(message);
  }
  async function connectGuide(nextGuide, switching = false) {
    const attempt = ++generation; phase = switching ? 'switching' : 'connecting'; guide = nextGuide; controls();
    status(`${switching ? 'Bringing in' : 'Connecting to'} ${guideName(guide)}…`);
    connection?.close(); audio?.interrupt(); finalize();
    const remaining = Math.max(1, Math.floor(300 - (Date.now() - startTime) / 1000));
    if (remaining < 10) { await end('This five-minute pilot session is complete.'); return; }
    const response = await fetch('/api/living-book-voice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify({ bookId: book.id, sessionId: book.session.id, bookVersion: book.version, questionId, guide, consent: true, accessCode, remainingSeconds: remaining, includeWrittenAnswers: $('#lb-voice-share').checked, fields: $('#lb-voice-share').checked ? getState().fields : {}, history: (switching ? activeTurns : []).slice(-8).map(({ speaker, text }) => ({ speaker, text })) }) });
    const session = await response.json();
    if (attempt !== generation) return;
    if (!response.ok) throw new Error(session.error || 'Could not start Google voice.');
    const live = new GoogleLiveConnection({
      transcript: (...args) => { if (attempt === generation) transcript(...args); },
      audio: (data, type) => { if (attempt !== generation) return; audio?.play(data, type); status(`${guideName(guide)} is speaking. You can interrupt or pause the microphone.`); },
      interrupted: () => { if (attempt !== generation) return; audio?.interrupt(); finalize(); status('Listening…'); },
      turnDone: () => { if (attempt !== generation) return; finalize(); status(microphone && !muted ? 'Listening…' : 'Microphone off. Type your next question.'); },
      handoff: requested => { if (attempt === generation && requested !== guide && phase === 'live') switchGuide(requested); },
      expiring: () => { if (attempt === generation) end('Google is ending this connection. You can start another pilot session.'); },
      error: message => { if (attempt === generation) end(message); },
      closed: () => { if (attempt === generation) end('Google closed the connection. Your written work is safe.'); }
    });
    connection = live; await live.connect(session);
    if (attempt !== generation) { live.close(); return; }
    phase = 'live'; controls();
    connection.send(contextMessage(questionId, currentQuestion()?.label || introduction));
    connection.send(textMessage(switching ? `The reader explicitly asked to switch to ${guideName(guide)}. Briefly introduce this perspective and continue with the current question, using the supplied conversation history.` : `Please introduce yourself briefly and help me begin with the current ${book.session.title} question.`));
    status(microphone && !muted ? 'Connected. Listening…' : 'Connected. Microphone off; type to talk.');
  }
  async function begin(useMicrophone) {
    if (!available || phase !== 'idle') return;
    accessCode = $('#lb-voice-code').value;
    if (!accessCode) { status('Enter your invited-tester access code first.'); $('#lb-voice-code').focus(); return; }
    activeTurns = []; streaming = {};
    phase = 'connecting'; controls(); microphone = useMicrophone;
    const attempt = ++generation;
    const sessionAudio = new VoiceAudio((bytes, rate) => { if (phase === 'live' && !muted && audio === sessionAudio) connection?.sendAudio(bytes, rate); });
    audio = sessionAudio;
    try {
      await sessionAudio.start(useMicrophone);
      if (attempt !== generation) { await sessionAudio.stop(); return; }
      startTime = Date.now();
      timer = setTimeout(() => end('This five-minute pilot session is complete.'), 300000);
      await connectGuide('hill');
    } catch (error) { if (audio === sessionAudio) await end(error.name === 'NotAllowedError' ? 'Microphone permission was denied. You can choose Type instead.' : error.message); else await sessionAudio.stop(); }
  }
  async function switchGuide(nextGuide) {
    if (phase !== 'live' || nextGuide === guide) return;
    const attempt = generation + 1;
    try { await connectGuide(nextGuide, true); } catch (error) { if (attempt === generation) await end(error.message); }
  }
  $('[data-voice=start]').onclick = () => begin(true);
  $('[data-voice=keyboard]').onclick = () => begin(false);
  $('[data-voice=end]').onclick = () => end();
  $('[data-voice=close]').onclick = async () => { await end(); panel.hidden = true; };
  $('[data-voice=mute]').onclick = () => { muted = !muted; audio?.mute(muted); if (muted) connection?.send({ realtimeInput: { audioStreamEnd: true } }); controls(); status(muted ? 'Microphone paused. Type a question or resume when ready.' : 'Microphone resumed. Listening…'); };
  panel.querySelectorAll('[data-voice-guide]').forEach(button => { button.onclick = () => switchGuide(button.dataset.voiceGuide); });
  $('.lb-voice-message-form').onsubmit = event => {
    event.preventDefault(); const input = $('#lb-voice-text'), text = input.value.trim();
    if (!text || phase !== 'live') return;
    audio?.interrupt(); transcript('user', text, true); connection.send(textMessage(text)); input.value = '';
  };
  $('[data-voice=download]').onclick = () => {
    const text = `# ${book.session.title} voice conversation\n\nAI-generated author-inspired guide and Learning Expert. This is a conversation transcript, not verified quotations.\n\n` + turns.map(turn => `## ${turn.speaker === 'user' ? 'You' : guideName(turn.speaker)}\n\n${turn.text}`).join('\n\n');
    const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = `${book.id}-${book.session.id}-voice-conversation.md`; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  $('[data-voice=clear]').onclick = () => { turns = []; streaming = {}; drawTranscript(); status('Visible transcript cleared. The active conversation continues until End. Ending resets this app’s next-session context, not provider data.'); };
  async function check() {
    if (checking) return; checking = true;
    try { const response = await fetch('/api/living-book-voice', { cache: 'no-store' }); const result = await response.json(); available = response.ok && result.available; }
    catch { available = false; }
    checking = false; controls();
    status(available ? 'Voice pilot ready. Enter your code, then choose microphone or typing.' : 'Live voice has not been activated yet. You can still read, write, and open the Learning Expert.');
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && microphone && !muted) { muted = true; audio?.mute(true); audio?.interrupt(); connection?.send({ realtimeInput: { audioStreamEnd: true } }); controls(); status('Microphone paused while this tab is hidden. Resume it when you return.'); }
  });
  window.addEventListener('pagehide', () => end());
  return {
    mount(slot) { slot.append(panel); },
    open() { panel.hidden = false; panel.scrollIntoView({ block: 'start', behavior: 'smooth' }); if (phase === 'idle') check(); },
    follow(id) {
      if (id === questionId) return;
      questionId = id; const question = currentQuestion();
      $('#lb-voice-question').textContent = `Current question: ${question?.label || introduction}`;
      if (phase === 'live') connection?.send(contextMessage(id, question?.label || introduction));
      drawTranscript();
    },
    stop: () => end(),
    reset: async () => { await end(); turns = []; streaming = {}; drawTranscript(); panel.hidden = true; }
  };
}
