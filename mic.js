'use strict';
// ================= Мікрофон: визначення висоти ноти =================
// Автокореляція (алгоритм ACF2+). Подія onNote спрацьовує, коли нова нота стабільно звучить ~70 мс.
const Mic = {
  on: false, stream: null, src: null, an: null, buf: null, timer: null,
  cur: null, stable: 0, lowF: 60, lastNote: null, silent: 0, onNote: null, onFrame: null, level: 0,

  async start() {
    Snd.resume();
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const ctx = Snd.ctx;
    this.src = ctx.createMediaStreamSource(this.stream);
    this.an = ctx.createAnalyser(); this.an.fftSize = 4096;
    this.src.connect(this.an);
    this.buf = new Float32Array(this.an.fftSize);
    this.on = true; this.lastNote = null; this.stable = 0;
    this.timer = setInterval(() => this.tick(), 35);
  },
  stop() {
    clearInterval(this.timer); this.on = false;
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    if (this.src) this.src.disconnect();
    this.stream = this.src = this.an = null; this.cur = null;
    if (this.onFrame) this.onFrame(null);
  },
  tick() {
    this.an.getFloatTimeDomainData(this.buf);
    const f = this.detect(this.buf, Snd.ctx.sampleRate);
    if (!f) {
      this.silent++; this.stable = 0;
      if (this.silent > 4) { this.lastNote = null; this.cur = null; }
      if (this.onFrame) this.onFrame(null);
      return;
    }
    this.silent = 0;
    const mf = 69 + 12 * Math.log2(f / 440), midi = Math.round(mf), cents = Math.round((mf - midi) * 100);
    if (this.cur && this.cur.midi === midi) this.stable++; else this.stable = 0;
    this.cur = { midi, cents, freq: f };
    if (this.onFrame) this.onFrame(this.cur);
    if (this.stable === 2 && midi !== this.lastNote) {
      this.lastNote = midi;
      if (this.onNote) this.onNote(midi, Snd.ctx.currentTime - .07);
    }
  },
  detect(buf, sr) {
    if (this.lowF >= 60) buf = buf.subarray(0, 2048); // для гітари вистачає 2048 відліків — швидше
    let size = buf.length, rms = 0;
    for (let i = 0; i < size; i++) rms += buf[i] * buf[i];
    rms = Math.sqrt(rms / size); this.level = rms;
    if (rms < (state.micGate ?? .012)) return null;
    // обрізаємо тишу по краях
    let r1 = 0, r2 = size - 1; const th = .2;
    for (let i = 0; i < size / 2; i++) if (Math.abs(buf[i]) < th) { r1 = i; break; }
    for (let i = 1; i < size / 2; i++) if (Math.abs(buf[size - i]) < th) { r2 = size - i; break; }
    const b = buf.slice(r1, r2); size = b.length;
    const minLag = Math.floor(sr / 1400), maxLag = Math.min(size - 1, Math.floor(sr / this.lowF));
    const c = new Float32Array(maxLag + 1);
    for (let lag = 0; lag <= maxLag; lag++) { let s = 0; for (let i = 0; i < size - lag; i++) s += b[i] * b[i + lag]; c[lag] = s; }
    let d = 0; while (d < maxLag && c[d] > c[d + 1]) d++;
    let best = -1, bv = -Infinity;
    for (let i = Math.max(d, minLag); i <= maxLag; i++) if (c[i] > bv) { bv = c[i]; best = i; }
    if (best <= 0 || bv < c[0] * .3) return null;
    // параболічна інтерполяція
    const x1 = c[best - 1] ?? c[best], x2 = c[best], x3 = c[best + 1] ?? c[best];
    const a = (x1 + x3 - 2 * x2) / 2, bb = (x3 - x1) / 2;
    const T0 = a ? best - bb / (2 * a) : best;
    return sr / T0;
  },
};
