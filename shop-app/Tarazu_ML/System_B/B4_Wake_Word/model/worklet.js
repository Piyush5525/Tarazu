/* Passes microphone sound on in 80 ms pieces at 16 kHz. */
registerProcessor('tara-ear', class extends AudioWorkletProcessor {
  constructor() { super(); this.out = new Float32Array(1280); this.n = 0; this.step = sampleRate / 16000; this.at = 0; this.sum = 0; this.c = 0; }
  process([[x]]) {
    if (x) for (let i = 0; i < x.length; i++) {
      this.sum += x[i]; this.c++; this.at += 1;
      if (this.at >= this.step - 1e-6) { this.at -= this.step; this.out[this.n++] = this.sum / this.c * 32767; this.sum = this.c = 0; if (this.n === 1280) { this.port.postMessage(this.out.slice()); this.n = 0; } }
    }
    return true;
  }
});
