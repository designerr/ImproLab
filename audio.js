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
    this.buses.master = master;
    this.buildSpace(comp);      // тремтіння + ревер → компресор
    this.buildRadio();          // майстер → радіо → this.out (вхід «простору»)
    this.setRadio(); this.setSpace();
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
  // ---------- «Простір»: тремтіння (wow/flutter) і ревер ----------
  buildSpace(dest) {
    const ctx = this.ctx;
    this.out = ctx.createGain();
    // тремтіння: коротка затримка, час якої «плаває» від двох повільних генераторів
    const dl = ctx.createDelay(.1); dl.delayTime.value = .012;
    this.wobble = [];
    for (const [f, k] of [[.55, 1], [5.3, .25]]) {
      const lfo = ctx.createOscillator(), g = ctx.createGain(); lfo.frequency.value = f; g.gain.value = 0;
      lfo.connect(g).connect(dl.delayTime); lfo.start(); this.wobble.push([g, k]);
    }
    this.out.connect(dl);
    this.revDry = ctx.createGain(); this.revWet = ctx.createGain(); this.revWet.gain.value = 0;
    this.conv = ctx.createConvolver();
    dl.connect(this.revDry).connect(dest);
    dl.connect(this.conv).connect(this.revWet).connect(dest);
    this.irCache = {}; this.curRoom = null;
  },
  // імпульсна характеристика приміщення, згенерована з шуму
  makeIR(id) {
    const r = ROOMS[id], ctx = this.ctx, sr = ctx.sampleRate, len = Math.floor(sr * (r.len + r.pre));
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch); let lp = 0;
      const pre = Math.floor(r.pre * sr);
      for (let i = pre; i < len; i++) {
        const t = (i - pre) / sr, env = Math.exp(-t * 6.9 / r.len);
        const damp = Math.min(.97, r.damp + t * r.darken);          // з часом відлуння темнішає
        lp = lp * damp + (Math.random() * 2 - 1) * (1 - damp);
        let v = (r.bright * (Math.random() * 2 - 1) + (1 - r.bright) * lp * 3) * env;
        if (r.echo && Math.floor(t / r.echo) !== Math.floor((t - 1 / sr) / r.echo)) v += (Math.random() < .5 ? -1 : 1) * env * r.echoAmt; // флаттер-відлуння
        d[i] = v;
      }
      for (let i = 0; i < Math.min(len, 64); i++) d[i] *= i / 64;
    }
    return buf;
  },
  setSpace() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, id = state.room || 'none', wet = id === 'none' ? 0 : (state.reverb ?? .3);
    if (id !== 'none' && this.curRoom !== id) {
      this.conv.buffer = this.irCache[id] || (this.irCache[id] = this.makeIR(id));
      this.curRoom = id;
    }
    this.revWet.gain.setTargetAtTime(wet * 1.4, t, .05);
    this.revDry.gain.setTargetAtTime(1 - wet * .5, t, .05);
    const w = state.wobble ?? 0;
    for (const [g, k] of this.wobble) g.gain.setTargetAtTime(w * .0035 * k, t, .1);
  },
  // «Старе радіо»: суміш чистого і «радійного» сигналу + тріск.
  // Тріск іде через загальну гучність і фільтр радіо, і звучить лише під час гри.
  buildRadio() {
    const ctx = this.ctx;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 320;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3400;
    const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1500; pk.gain.value = 4; pk.Q.value = .8;
    const ws = ctx.createWaveShaper(), curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 1.6) / Math.tanh(1.6); }
    ws.curve = curve;
    this.dry = ctx.createGain(); this.wet = ctx.createGain(); this.wet.gain.value = 0;
    this.buses.master.connect(this.dry).connect(this.out);
    this.buses.master.connect(hp); hp.connect(pk).connect(lp).connect(ws).connect(this.wet).connect(this.out);
    const len = ctx.sampleRate * 3, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * .02 + (Math.random() < .00015 ? (Math.random() * 2 - 1) * .25 : 0);
    const n = ctx.createBufferSource(); n.buffer = b; n.loop = true;
    this.crackle = ctx.createGain(); this.crackle.gain.value = 0;
    n.connect(this.crackle).connect(this.buses.master); n.start();
    this.crackleOn = false;
  },
  // сила ефекту 0..1 і гучність тріску 0..1 беруться зі state
  setRadio() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, on = !!state.radio, a = on ? (state.radioAmt ?? .6) : 0;
    this.wet.gain.setTargetAtTime(a, t, .05);
    this.dry.gain.setTargetAtTime(1 - a, t, .05);
    this.setCrackle(this.crackleOn);
  },
  setCrackle(active) {
    if (!this.ctx) return;
    this.crackleOn = active;
    const v = active && state.radio ? volCurve(state.crackle ?? .15) * .5 : 0;
    this.crackle.gain.setTargetAtTime(v, this.ctx.currentTime, .1);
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
