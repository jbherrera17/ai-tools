/** Captures short mono frames only. It never records or stores an audio file. */
class LivingBookCapture extends AudioWorkletProcessor {
  constructor() { super(); this.pending = []; this.size = 0; this.chunk = Math.round(sampleRate * 0.04); }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    this.pending.push(new Float32Array(channel)); this.size += channel.length;
    if (this.size >= this.chunk) {
      const data = new Float32Array(this.size); let offset = 0;
      for (const part of this.pending) { data.set(part, offset); offset += part.length; }
      this.port.postMessage(data.buffer, [data.buffer]); this.pending = []; this.size = 0;
    }
    return true;
  }
}
registerProcessor('living-book-capture', LivingBookCapture);
