/* Recoge el micrófono y lo entrega en trozos de un cuarto de segundo (16 bits, 16 kHz). */
registerProcessor('micro', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Int16Array(4000); this.n = 0; }
  process(e) {
    const c = e[0][0];
    if (c) for (const x of c) {
      this.b[this.n++] = Math.max(-1, Math.min(1, x)) * 32767;
      if (this.n === this.b.length) { this.port.postMessage(this.b.buffer, [this.b.buffer]); this.b = new Int16Array(4000); this.n = 0; }
    }
    return true;
  }
});
