import { pcm16Bytes, pcm16Floats, base64Decode, audioMessage, socketUrl, validHandoff } from './voice-protocol.js';

export class VoiceAudio {
  constructor(onInput) { this.onInput = onInput; this.sources = new Set(); this.nextTime = 0; }
  async start(microphone) {
    this.cancelled = false;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) throw new Error('This browser does not support voice playback.');
    this.output = new Context({ sampleRate: 24000 });
    await this.output.resume();
    if (this.cancelled) return;
    if (!microphone) return;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone access needs HTTPS and a supported browser. You can use Type instead.');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    if (this.cancelled) { stream.getTracks().forEach(track => track.stop()); return; }
    this.stream = stream;
    this.input = new Context({ sampleRate: 16000 });
    await this.input.audioWorklet.addModule('/scripts/living-book/voice-pcm-worklet.js');
    if (this.cancelled) return;
    this.node = new AudioWorkletNode(this.input, 'living-book-capture');
    this.node.port.onmessage = event => { if (!this.cancelled && this.input) this.onInput(pcm16Bytes(new Float32Array(event.data)), this.input.sampleRate); };
    this.source = this.input.createMediaStreamSource(this.stream);
    this.silent = this.input.createGain(); this.silent.gain.value = 0;
    this.source.connect(this.node); this.node.connect(this.silent); this.silent.connect(this.input.destination);
    await this.input.resume();
  }
  mute(muted) { this.stream?.getAudioTracks().forEach(track => { track.enabled = !muted; }); }
  play(base64, mimeType) {
    if (!this.output || this.output.state === 'closed') return;
    const samples = pcm16Floats(base64Decode(base64));
    if (!samples.length) return;
    const rate = Number(/rate=(\d+)/.exec(mimeType || '')?.[1]) || 24000;
    if (rate < 8000 || rate > 96000) return;
    const buffer = this.output.createBuffer(1, samples.length, rate); buffer.copyToChannel(samples, 0);
    const node = this.output.createBufferSource(); node.buffer = buffer; node.connect(this.output.destination);
    const start = Math.max(this.output.currentTime + .02, this.nextTime);
    // Do not accumulate unbounded playback if the tab or network falls behind.
    if (start - this.output.currentTime > 12) { this.interrupt(); return; }
    this.nextTime = start + buffer.duration;
    this.sources.add(node); node.onended = () => this.sources.delete(node); node.start(start);
  }
  interrupt() { for (const node of this.sources) { try { node.stop(); } catch {} } this.sources.clear(); this.nextTime = 0; }
  async stop() {
    this.cancelled = true;
    this.stream?.getTracks().forEach(track => track.stop());
    if (this.node) this.node.port.onmessage = null;
    this.node?.disconnect(); this.source?.disconnect(); this.silent?.disconnect();
    this.interrupt();
    await Promise.allSettled([this.input?.close(), this.output?.close()].filter(Boolean));
    this.stream = null; this.input = null; this.output = null;
  }
}

/** Raw Google Live protocol; only short-lived constrained tokens enter this class. */
export class GoogleLiveConnection {
  constructor(callbacks = {}) { this.callbacks = callbacks; }
  connect(session) {
    this.close();
    return new Promise((resolve, reject) => {
      this.gateway = session.provider === 'gateway';
      if (this.gateway && (new URL(session.socket.url).origin !== 'wss://ai-gateway.vercel.sh' || !new URL(session.socket.url).pathname.endsWith('/realtime-model'))) { reject(new Error('Unexpected voice endpoint.')); return; }
      const socket = this.gateway ? new WebSocket(session.socket.url, session.socket.protocols) : new WebSocket(socketUrl(session.token));
      socket.binaryType = 'arraybuffer'; this.socket = socket; this.ready = false;
      let settled = false;
      this.rejectPending = () => { if (!settled) { settled = true; reject(new Error('Voice connection cancelled.')); } };
      const fail = message => { if (!settled) { settled = true; reject(new Error(message)); } this.callbacks.error?.(message); this.close(); };
      const timer = setTimeout(() => { if (this.socket === socket && !this.ready) fail('Google did not finish connecting. Please try again.'); }, 15000);
      this.timer = timer;
      socket.onopen = () => { if (this.socket === socket) socket.send(JSON.stringify(this.gateway ? { type: 'session-update', config: session.config } : { setup: session.setup })); };
      socket.onmessage = event => {
        if (this.socket !== socket) return;
        let message;
        try { message = JSON.parse(typeof event.data === 'string' ? event.data : new TextDecoder().decode(event.data)); }
        catch { fail('Google sent an unreadable voice response.'); return; }
        if (this.gateway) message = fromGateway(message);
        if (message.error) { fail('Google could not continue this voice connection.'); return; }
        if (message.setupComplete) { this.ready = true; clearTimeout(timer); settled = true; this.rejectPending = null; resolve(); }
        const content = message.serverContent;
        if (content?.interrupted) this.callbacks.interrupted?.();
        if (content?.inputTranscription?.text) this.callbacks.transcript?.('user', content.inputTranscription.text, !!content.inputTranscription.finished);
        if (content?.outputTranscription?.text) this.callbacks.transcript?.('guide', content.outputTranscription.text, !!content.outputTranscription.finished);
        for (const part of content?.interrupted ? [] : (content?.modelTurn?.parts || [])) if (part.inlineData?.mimeType?.startsWith('audio/pcm')) this.callbacks.audio?.(part.inlineData.data, part.inlineData.mimeType);
        if (content?.turnComplete) this.callbacks.turnDone?.();
        for (const call of message.toolCall?.functionCalls || []) {
          const allowed = validHandoff(call);
          this.send({ toolResponse: { functionResponses: [{ id: call.id, name: call.name, response: allowed ? { accepted: true, guide: call.args.guide } : { error: 'Unsupported action. No changes were made.' } }] } });
          if (allowed) this.callbacks.handoff?.(call.args.guide);
        }
        if (message.goAway) this.callbacks.expiring?.();
      };
      socket.onerror = () => { if (this.socket === socket) fail('The Google voice connection could not be established.'); };
      socket.onclose = () => {
        clearTimeout(timer);
        if (this.socket !== socket) return;
        this.socket = null; this.ready = false;
        if (!settled) { settled = true; reject(new Error('The voice connection closed before it was ready.')); }
        this.callbacks.closed?.();
      };
    });
  }
  send(message) {
    if (!this.ready || this.socket?.readyState !== WebSocket.OPEN) return false;
    if (this.socket.bufferedAmount > 262144) { this.callbacks.error?.('The network cannot keep up with audio. End the session and reconnect.'); this.close(); return false; }
    for (const event of this.gateway ? toGateway(message) : [message]) this.socket.send(JSON.stringify(event)); return true;
  }
  sendAudio(bytes, rate) { return this.send(audioMessage(bytes, rate)); }
  close() {
    this.rejectPending?.(); this.rejectPending = null;
    clearTimeout(this.timer); const socket = this.socket; this.socket = null; this.ready = false;
    if (socket) { socket.onclose = null; socket.onerror = null; socket.close(); }
  }
}

// Mappings follow @ai-sdk/provider v4 normalized realtime event types.
export function toGateway(message) {
  if (message.realtimeInput?.audio) return [{ type: 'input-audio-append', audio: message.realtimeInput.audio.data }];
  if (message.realtimeInput?.audioStreamEnd) return [{ type: 'input-audio-commit' }];
  if (message.realtimeInput?.text) return [{ type: 'conversation-item-create', item: { type: 'text-message', role: 'user', text: message.realtimeInput.text } }];
  if (message.clientContent) return [{ type: 'conversation-item-create', item: { type: 'text-message', role: 'user', text: message.clientContent.turns.flatMap(turn => turn.parts.map(part => part.text || '')).join('\n') } }];
  if (message.toolResponse) return message.toolResponse.functionResponses.map(call => ({ type: 'conversation-item-create', item: { type: 'function-call-output', callId: call.id, name: call.name, output: JSON.stringify(call.response) } }));
  return [];
}
export function fromGateway(event) {
  switch (event.type) {
    case 'session-created':
    case 'session-updated': return { setupComplete: {} };
    case 'error': return { error: true };
    case 'custom': return event.rawType === 'goAway' ? { goAway: true } : {};
    case 'speech-started': return { serverContent: { interrupted: true } };
    case 'input-transcription-completed': return { serverContent: { inputTranscription: { text: event.transcript, finished: true } } };
    case 'audio-transcript-delta': return { serverContent: { outputTranscription: { text: event.delta } } };
    case 'audio-delta': return { serverContent: { modelTurn: { parts: [{ inlineData: { data: event.delta, mimeType: 'audio/pcm;rate=24000' } }] } } };
    case 'response-done': return { serverContent: { turnComplete: true } };
    case 'function-call-arguments-done': {
      let args; try { args = JSON.parse(event.arguments); } catch { args = {}; }
      return { toolCall: { functionCalls: [{ id: event.callId, name: event.name, args }] } };
    }
    default: return {};
  }
}
