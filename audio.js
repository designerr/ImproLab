'use strict';
// ================= Аудіо: синтезатори, ударні, метроном, GM-банк =================
const volCurve = v => v * v;

const Snd = {
  ctx: null, buses: {}, noise: null, noise8: null, pulse: null, sf: {}, loading: {},

  init() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = this.ctx = new AC({ latencyHint: 'interactive' });
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.knee.value = 10; comp.ratio.value = 4;
    comp.attack.value = 0.003; comp.release.value = 0.2;
    comp.connect(ctx.destination);
    const master = ctx.createGain();
    this.out = comp; this.buses.master = master;
    this.buildRadio();
    this.setRadio(!!state.radio);
    for (const k of BUS_NAMES) this.makeBus(k);
    // білий шум і «8-бітний» шум (sample & hold)
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    this.noise8 = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0), d8 = this.noise8.getChannelData(0);
    let v = 0;
    for (let i = 0; i < len; i++) { d[i] = Math.random() * 2 - 1; if (i % 10 === 0) v = Math.random() < .5 ? -1 : 1; d8[i] = v * .8; }
    // пульсова хвиля 25% (як у старих консолях)
    const N = 48, M = 512, re = new Float32Array(N + 1), im = new Float32Array(N + 1);
    for (let n = 1; n <= N; n++) {
      let a = 0, b = 0;
      for (let k = 0; k < M; k++) { const x = k / M < .25 ? 1 : -1; a += x * Math.cos(2 * Math.PI * n * k / M); b += x * Math.sin(2 * Math.PI * n * k / M); }
      re[n] = a * 2 / M; im[n] = b * 2 / M;
    }
    this.pulse = ctx.createPeriodicWave(re, im);
    this.applyVolumes();
    return ctx;
  },
  // «Старе радіо»: смуговий фільтр + легке перевантаження + тріск
  buildRadio() {
    const ctx = this.ctx;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 320;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3400;
    const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1500; pk.gain.value = 5; pk.Q.value = .8;
    const ws = ctx.createWaveShaper(), curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); }
    ws.curve = curve;
    hp.connect(pk).connect(lp).connect(ws).connect(this.out);
    // тріск платівки/ефіру
    const len = ctx.sampleRate * 2, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * .012 + (Math.random() < .0004 ? (Math.random() * 2 - 1) * .6 : 0);
    const n = ctx.createBufferSource(); n.buffer = b; n.loop = true;
    this.crackle = ctx.createGain(); this.crackle.gain.value = 0;
    n.connect(this.crackle).connect(this.out); n.start();
    this.radioIn = hp;
  },
  setRadio(on) {
    if (!this.ctx) return;
    const m = this.buses.master;
    try { m.disconnect(); } catch (_) {}
    m.connect(on ? this.radioIn : this.out);
    this.crackle.gain.setTargetAtTime(on ? .5 : 0, this.ctx.currentTime, .05);
  },
  resume() { this.init(); if (this.ctx.state !== 'running') this.ctx.resume(); },
  makeBus(k) {
    const g = this.ctx.createGain(); g.gain.value = volCurve(state.vol[k]); g.connect(this.buses.master); this.buses[k] = g;
  },
  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.buses.master.gain.setTargetAtTime(volCurve(state.vol.master), t, .02);
    for (const k of BUS_NAMES) this.buses[k].gain.setTargetAtTime(volCurve(state.vol[k]), t, .02);
  },
  // миттєво глушить усе заплановане: старі шини згасають, створюються нові
  panic() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const k of BUS_NAMES) {
      const old = this.buses[k];
      old.gain.cancelScheduledValues(t); old.gain.setTargetAtTime(0, t, .015);
      setTimeout(() => old.disconnect(), 300);
      this.makeBus(k);
    }
  },

  note(inst, midi, t, dur, vel, bus) {
    if (!this.ctx) return;
    const dest = typeof bus === 'string' ? this.buses[bus] : bus;
    if (inst && inst.startsWith('sf:')) {
      const s = this.sf[this.sfKey(inst.slice(3))];
      if (s) return this.sample(s, midi, t, dur, vel, dest);
      inst = 'synth:pluck';
    }
    this.synth((inst || 'synth:pluck').slice(6), midi, t, dur, vel, dest);
  },

  synth(kind, midi, t, dur, vel, dest) {
    const ctx = this.ctx, f = 440 * Math.pow(2, (midi - 69) / 12);
    dur = Math.max(dur, .03);
    const amp = ctx.createGain(); amp.gain.value = 0; amp.connect(dest);
    const end = t + dur; let stop = end + .5; const oscs = [];
    const mk = (type, freq, det = 0) => {
      const o = ctx.createOscillator();
      if (type === 'pulse') o.setPeriodicWave(this.pulse); else o.type = type;
      o.frequency.value = freq; o.detune.value = det; oscs.push(o); return o;
    };
    const env = (a, peak, sus, dec, rel) => {
      const g = amp.gain, e = Math.max(end, t + a + .005);
      g.setValueAtTime(0, t); g.linearRampToValueAtTime(peak, t + a);
      g.setTargetAtTime(peak * sus, t + a, dec);
      g.setTargetAtTime(0, e, rel);
      stop = e + rel * 6;
    };
    switch (kind) {
      case 'square': case 'pulse': mk(kind, f).connect(amp); env(.004, vel * .2, .8, .1, .02); break;
      case 'triangle': mk('triangle', f).connect(amp); env(.004, vel * .5, .8, .1, .02); break;
      case 'sine': mk('sine', f).connect(amp); env(.01, vel * .5, .7, .3, .05); break;
      case 'pluck': {
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
        lp.frequency.setValueAtTime(Math.min(9000, f * 10), t); lp.frequency.setTargetAtTime(f * 1.6, t, .12);
        mk('sawtooth', f).connect(lp).connect(amp); env(.003, vel * .32, .25, .25, .06); break;
      }
      case 'pad': {
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(4000, f * 4 + 300); lp.connect(amp);
        mk('sawtooth', f, -8).connect(lp); mk('sawtooth', f, 8).connect(lp);
        env(.12, vel * .15, .85, .3, .25); break;
      }
      case 'organ':
        for (const [hh, g] of [[1, .4], [2, .25], [3, .12], [4, .08]]) { const gg = ctx.createGain(); gg.gain.value = g; mk('sine', f * hh).connect(gg).connect(amp); }
        env(.01, vel * .45, .95, .1, .04); break;
      case 'epiano': {
        const car = mk('sine', f), mod = mk('sine', f * 2), mg = ctx.createGain();
        mg.gain.setValueAtTime(f * 1.5, t); mg.gain.setTargetAtTime(f * .12, t, .15);
        mod.connect(mg).connect(car.frequency); car.connect(amp);
        env(.004, vel * .45, .3, .6, .12); break;
      }
      case 'bass': {
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 5;
        lp.frequency.setValueAtTime(900, t); lp.frequency.setTargetAtTime(220, t, .08);
        mk('sawtooth', f).connect(lp).connect(amp); mk('sine', f).connect(amp);
        env(.005, vel * .4, .6, .2, .04); break;
      }
      case 'bass8': mk('triangle', f).connect(amp); env(.003, vel * .7, .9, .2, .02); break;
      default: mk('triangle', f).connect(amp); env(.005, vel * .5, .7, .2, .05);
    }
    for (const o of oscs) { o.start(t); o.stop(stop); }
    oscs[0].onended = () => amp.disconnect();
  },

  drum(lane, t, vel, kit) {
    const ctx = this.ctx, dest = this.buses.drums, chip = kit === '8bit';
    const g = ctx.createGain(); g.connect(dest);
    const nb = chip ? this.noise8 : this.noise;
    const noise = () => { const s = ctx.createBufferSource(); s.buffer = nb; return s; };
    if (lane === 'k') {
      const o = ctx.createOscillator(); o.type = chip ? 'square' : 'sine';
      o.frequency.setValueAtTime(chip ? 180 : 150, t); o.frequency.exponentialRampToValueAtTime(chip ? 50 : 42, t + .12);
      g.gain.setValueAtTime(vel * (chip ? .4 : 1), t); g.gain.exponentialRampToValueAtTime(.001, t + .35);
      o.connect(g); o.start(t); o.stop(t + .4);
    } else if (lane === 's') {
      const n = noise(), f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = chip ? 800 : 1500;
      n.connect(f).connect(g); g.gain.setValueAtTime(vel * .55, t); g.gain.exponentialRampToValueAtTime(.001, t + .2);
      n.start(t, Math.random() * .5); n.stop(t + .25);
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'triangle';
      o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(140, t + .08);
      og.gain.setValueAtTime(vel * .4, t); og.gain.exponentialRampToValueAtTime(.001, t + .1);
      o.connect(og).connect(dest); o.start(t); o.stop(t + .12);
    } else if (lane === 'h' || lane === 'o' || lane === 'r') {
      const n = noise(), f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = lane === 'r' ? 5000 : 7000;
      n.connect(f).connect(g);
      const d = lane === 'h' ? .05 : lane === 'o' ? .3 : .45, lv = lane === 'r' ? .16 : .22;
      g.gain.setValueAtTime(vel * lv, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
      n.start(t, Math.random() * .5); n.stop(t + d + .02);
      if (lane === 'r') {
        const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'square'; o.frequency.value = 3150;
        og.gain.setValueAtTime(vel * .03, t); og.gain.exponentialRampToValueAtTime(.001, t + .3);
        o.connect(og).connect(dest); o.start(t); o.stop(t + .32);
      }
    } else if (lane === 'c') {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 1700;
      g.gain.setValueAtTime(vel * .12, t); g.gain.exponentialRampToValueAtTime(.001, t + .035);
      o.connect(g); o.start(t); o.stop(t + .05);
    }
  },

  click(t, accent, main) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = accent ? 1760 : main ? 1250 : 880;
    const v = accent ? .9 : main ? .6 : .28;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .001); g.gain.exponentialRampToValueAtTime(.001, t + .05);
    o.connect(g).connect(this.buses.click); o.start(t); o.stop(t + .06);
  },

  // ---------- GM-банк з інтернету (MIDI.js soundfonts) ----------
  sfKey(name) { return state.sfBank + '/' + name; },
  async loadSF(name, onProgress) {
    this.init();
    const key = this.sfKey(name);
    if (this.sf[key]) return true;
    if (this.loading[key]) return this.loading[key];
    const p = (async () => {
      const url = `https://gleitz.github.io/midi-js-soundfonts/${state.sfBank}/${name}-mp3.js`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const txt = await res.text();
      const s = txt.indexOf('{', txt.indexOf('MIDI.Soundfont.')), e = txt.lastIndexOf('}');
      const obj = JSON.parse(txt.slice(s, e + 1).replace(/,\s*}$/, '}'));
      const keys = Object.keys(obj), buffers = {};
      let done = 0;
      await Promise.all(keys.map(async k => {
        const m = /^([A-G])(b|#)?(-?\d)$/.exec(k);
        if (!m) return;
        const midi = (parseNote(m[1] + (m[2] || '')).pc) + (parseInt(m[3]) + 1) * 12;
        const bin = atob(obj[k].split(',')[1]);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        try { buffers[midi] = await this.ctx.decodeAudioData(arr.buffer); } catch (_) { /* пропускаємо биту ноту */ }
        done++; if (onProgress) onProgress(done / keys.length);
      }));
      const midis = Object.keys(buffers).map(Number).sort((a, b) => a - b);
      if (!midis.length) throw new Error('порожній банк');
      this.sf[key] = { buffers, midis };
      return true;
    })();
    this.loading[key] = p;
    try { return await p; } finally { delete this.loading[key]; }
  },
  sample(sf, midi, t, dur, vel, dest) {
    let best = sf.midis[0];
    for (const m of sf.midis) if (Math.abs(m - midi) < Math.abs(best - midi)) best = m;
    const ctx = this.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = sf.buffers[best]; src.playbackRate.value = Math.pow(2, (midi - best) / 12);
    g.gain.setValueAtTime(vel, t); g.gain.setTargetAtTime(0, t + Math.max(dur, .05), .08);
    src.connect(g).connect(dest); src.start(t); src.stop(t + dur + .6);
  },
};
