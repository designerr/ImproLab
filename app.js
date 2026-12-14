'use strict';
// ================= Імпро-Лаб: інтерфейс і програвач =================
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
}
const opt = (value, label, sel) => { const o = h('option', { value }, label); if (sel) o.selected = true; return o; };
const help = k => h('button', { class: 'q', 'data-help': k, type: 'button' }, '?');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------- Стан ----------------
const blk = (root, type, beats = 4) => ({ root, type, beats, bass: null, bpm: null, meterId: null, drum: null, comp: null });
const DEFAULT_STATE = {
  view: 'guitar', tuningId: 'std', tuning: [40,45,50,55,59,64], flip: false, lefty: false,
  pianoRange: 'C3-C6', labels: 'notes', showNext: true, zone: '',
  key: 0, scale: 'majPent', scaleMode: 'key',
  bpm: 90, meterId: '4/4', countIn: true,
  click: { on: true, sub: 1, accent: true },
  drum: 'pop', kit: 'synth', comp: 'strum', bass: 'root',
  vol: { master: .85, click: .55, chords: .6, bass: .7, drums: .65, lead: .8 },
  inst: { chords: 'synth:epiano', bass: 'synth:bass', lead: 'synth:pluck' },
  sfBank: 'FluidR3_GM',
  blocks: [blk(0, ''), blk(7, ''), blk(9, 'm'), blk(5, '')],
  sel: 0, loop: { on: true, from: 0, to: 3 },
  trainer: { on: false, inc: 4, every: 2, unit: 'loops', max: 140 },
  level: 1, keepKey: false, saved: [], tab: 'learn', lickOffset: 0, lickView: false,
  radio: false, radioAmt: .6, crackle: .15, room: 'none', reverb: .3, wobble: 0, followKey: true, micGate: .012, genre: 'retro',
  gen: { mode: 'form', bars: 8, keyMode: 'current', rhythm: true, sound: true, spice: true },
  lessons: { done: {}, cur: 'l-root', free: false },
};
function deepMerge(a, b) {
  for (const k of Object.keys(b)) {
    if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) deepMerge(a[k], b[k]);
    else a[k] = b[k];
  }
  return a;
}
function loadState() {
  try { const s = JSON.parse(localStorage.getItem('improlab.state')); if (s) return deepMerge(structuredClone(DEFAULT_STATE), s); } catch (_) {}
  return structuredClone(DEFAULT_STATE);
}
let state = loadState();
let saveTimer;
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(() => localStorage.setItem('improlab.state', JSON.stringify(state)), 250); }

const flats = () => keyUsesFlats(state.key, state.scale);
const meterBeats = id => (METERS[id] || METERS['4/4']).b;
const blockChord = b => b ? makeChord(b.root, b.type, b.bass) : null;
const chordSym = c => c ? pcName(c.root, flats()) + c.type + (c.bass != null && c.bass !== c.root ? '/' + pcName(c.bass, flats()) : '') : '—';
const minorKey = () => !!SCALES[parentScaleId(state.scale)].minor;
function eff(b) {
  return {
    bpm: Math.max(20, (b.bpm || state.bpm) + (P.playing ? P.boost : 0)),
    meter: meterBeats(b.meterId || state.meterId),
    drum: b.drum || state.drum, comp: b.comp || state.comp,
  };
}
function loopRange() {
  const n = state.blocks.length;
  let a = Math.max(0, Math.min(state.loop.from, n - 1)), b = Math.max(0, Math.min(state.loop.to, n - 1));
  if (a > b) [a, b] = [b, a];
  return [a, b];
}
function nextIndex(i) {
  const n = state.blocks.length; if (!n) return 0;
  const [lf, lt] = loopRange();
  if (state.loop.on && i === lt) return lf;
  return (i + 1) % n;
}
const shownIdx = () => (P.playing && P.curBlock != null) ? P.curBlock : state.sel;

// ---------------- Програвач (планувальник з запасом наперед) ----------------
const TICKS = 12; // тіків на долю: ділиться на 2, 3 і 4
const P = { playing: false, timer: null, nextTime: 0, tick: 0, bi: 0, beat: 0, barBeat: 0, countIn: 0, boost: 0, loops: 0, bars: 0, endTime: null, vq: [], vis: null, curBlock: null };

function startPlay(fromIdx) {
  if (!state.blocks.length) return;
  stopLick();
  Snd.resume();
  Object.assign(P, { playing: true, boost: 0, loops: 0, bars: 0, endTime: null, vq: [], vis: null, curBlock: null, tick: 0, beat: 0, barBeat: 0 });
  P.bi = fromIdx != null ? fromIdx : (state.loop.on ? loopRange()[0] : 0);
  P.countIn = state.countIn ? eff(state.blocks[P.bi]).meter : 0;
  P.nextTime = Snd.ctx.currentTime + .08;
  P.timer = setInterval(() => { schedule(); visTick(); }, 25);
  Snd.setCrackle(true);
  schedule();
  updatePlayBtn();
}
function stopPlay() {
  clearInterval(P.timer); P.playing = false; Snd.setCrackle(false); P.curBlock = null; P.vq = []; P.vis = null; P.boost = 0;
  Snd.panic();
  $$('.bprog').forEach(e => e.style.width = '0');
  $('#totalProgress').style.width = '0';
  updatePlayBtn(); refreshCurrent(); renderBeatDots(-1);
}
function schedule() {
  const ctx = Snd.ctx, blocks = state.blocks;
  while (P.playing && P.endTime == null && P.nextTime < ctx.currentTime + .12) {
    if (!blocks.length) { stopPlay(); return; }
    if (P.bi >= blocks.length) P.bi = 0;
    const b = blocks[P.bi], e = eff(b), spb = 60 / e.bpm, td = spb / TICKS, t = P.nextTime;
    if (P.countIn > 0) {
      if (P.tick === 0) { const n = e.meter - P.countIn; Snd.click(t, n === 0, true); P.vq.push({ t, countIn: P.countIn, n, meter: e.meter, spb }); }
    } else scheduleTick(t, b, e, td, spb);
    P.nextTime += td; P.tick++;
    if (P.tick >= TICKS) { P.tick = 0; if (P.countIn > 0) P.countIn--; else advanceBeat(e); }
  }
}
function advanceBeat(e) {
  const blocks = state.blocks, b = blocks[P.bi];
  P.beat++; P.barBeat++;
  if (P.barBeat >= e.meter) { P.barBeat = 0; P.bars++; trainerTick('bars'); }
  if (P.beat >= b.beats) {
    P.beat = 0;
    const [lf, lt] = loopRange();
    let ni = P.bi + 1;
    if (state.loop.on && P.bi === lt) { ni = lf; P.loops++; P.barBeat = 0; trainerTick('loops'); }
    else if (ni >= blocks.length) {
      if (state.loop.on) { ni = lf; P.loops++; P.barBeat = 0; trainerTick('loops'); }
      else { P.endTime = P.nextTime; return; }
    }
    if (eff(blocks[ni]).meter !== e.meter) P.barBeat = 0;
    P.bi = ni;
  }
}
function trainerTick(unit) {
  const tr = state.trainer;
  if (!tr.on || tr.unit !== unit) return;
  const n = unit === 'loops' ? P.loops : P.bars;
  if (n > 0 && n % tr.every === 0 && state.bpm + P.boost < tr.max) {
    P.boost = Math.min(P.boost + tr.inc, tr.max - state.bpm);
    const el = $('#bpmNow'); el.classList.remove('hidden'); el.textContent = '⚡ ' + (state.bpm + P.boost) + ' BPM';
  }
}
function scheduleTick(t, b, e, td, spb) {
  const tick = P.tick, chord = blockChord(b);
  if (tick === 0) P.vq.push({ t, bi: P.bi, beat: P.beat, barBeat: P.barBeat, meter: e.meter, spb });
  if (state.click.on) {
    const s = state.click.sub;
    if (tick % (TICKS / s) === 0) Snd.click(t, tick === 0 && P.barBeat === 0 && state.click.accent, tick === 0);
  }
  const dp = DRUM_PATTERNS[e.drum];
  if (dp && dp.sub) {
    const step = TICKS / dp.sub;
    if (tick % step === 0) {
      const idx = (P.barBeat * dp.sub + tick / step) % (dp.beats * dp.sub);
      for (const lane of DRUM_LANES) {
        const str = dp[lane]; if (!str) continue;
        const ch = str[idx % str.length];
        if (ch && ch !== '.') Snd.drum(lane, t, ch === 'X' ? 1 : ch === 'g' ? .3 : .72, dp.kit || state.kit);
      }
    }
  }
  if (chord) { scheduleComp(t, b, e, td, spb, chord); scheduleBass(t, b, e, td, spb, chord); }
}
function voice(c) {
  let iv = c.iv;
  if (iv.length > 4) iv = iv.filter(x => x !== 7);
  return [...new Set(iv.map(i => 52 + mod12(c.root + i - 52)))].sort((a, b) => a - b);
}
function scheduleComp(t, b, e, td, spb, chord) {
  const cp = COMP_PATTERNS[e.comp];
  if (!cp || e.comp === 'none') return;
  const inst = state.inst.chords, remTicks = (b.beats - P.beat) * TICKS - P.tick, v = voice(chord);
  if (cp.special === 'whole') {
    if (P.tick === 0 && (P.beat === 0 || P.barBeat === 0)) {
      const dur = Math.min((e.meter - P.barBeat) * TICKS, remTicks) * td;
      v.forEach((m, i) => Snd.note(inst, m, t + i * .008, dur * .97, .5, 'chords'));
    }
    return;
  }
  const step = TICKS / cp.sub;
  if (P.tick % step) return;
  const len = cp.beats * cp.sub, idx = (P.barBeat * cp.sub + P.tick / step) % len;
  const ch = cp.h[idx];
  if (!ch || ch === '.') return;
  const gapDur = cp.gaps[idx] * step * td;
  let dur = cp.short ? Math.min(.14, gapDur) : Math.min(gapDur * .95, remTicks * td);
  if (ch === 'a') {
    const ups = [...v, v[0] + 12, v[1] + 12];
    const k = cp.arp[idx % cp.arp.length];
    Snd.note(inst, ups[Math.min(k, ups.length - 1)], t, Math.min(remTicks * td, spb * 2), .5, 'chords');
    return;
  }
  const up = ch === 'u', notes = up ? [...v].reverse().slice(0, 3) : v;
  const vel = up ? .32 : idx === 0 ? .58 : .48;
  notes.forEach((m, i) => Snd.note(inst, m, t + i * (cp.strum ? .012 : .004), dur, vel, 'chords'));
}
function scheduleBass(t, b, e, td, spb, chord) {
  const st = state.bass; if (st === 'none') return;
  const inst = state.inst.bass, r = 36 + mod12(chord.bass ?? chord.root);
  const beatsLeft = b.beats - P.beat, tk = P.tick, v = .8;
  const third = chord.iv.includes(3) && !chord.iv.includes(4) ? 3 : 4;
  const fifth = chord.iv.includes(7) ? 7 : chord.iv.includes(6) ? 6 : chord.iv.includes(8) ? 8 : 7;
  const n = (m, d) => Snd.note(inst, m, t, d, v, 'bass');
  switch (st) {
    case 'root':
      if (tk === 0 && (P.beat === 0 || P.barBeat === 0)) n(r, Math.min(e.meter - P.barBeat, beatsLeft) * spb * .95); break;
    case 'roots8': if (tk % 6 === 0) n(r, spb * .45); break;
    case 'rootfifth':
      if (tk === 0) {
        const half = e.meter >= 4 ? 2 : 1;
        if (P.barBeat % half === 0 || P.beat === 0) {
          const isFifth = P.beat !== 0 && (P.barBeat / half) % 2 === 1;
          const f5 = r + fifth > 47 ? r + fifth - 12 : r + fifth;
          n(isFifth ? f5 : r, spb * half * .9);
        }
      } break;
    case 'walking':
      if (tk === 0) {
        let m;
        if (beatsLeft === 1 && b.beats > 1) {
          const nc = blockChord(state.blocks[nextIndex(P.bi)]);
          m = 36 + mod12(nc.bass ?? nc.root) + (P.beat % 2 ? 1 : -1);
        } else {
          const seq = [0, third, fifth, chord.iv[3] ?? 9];
          m = r + seq[P.beat % 4];
        }
        n(m, spb * .9);
      } break;
    case 'boogie':
      if (tk === 0 || tk === 8) {
        const k = P.barBeat * 2 + (tk === 8 ? 1 : 0), seq = [0, third, 7, 9, 10, 9, 7, third];
        n(r + seq[k % 8], (tk === 0 ? 8 : 4) * td * .9);
      } break;
    case 'octave': if (tk % 6 === 0) n(r + (tk === 6 ? 12 : 0), spb * .35); break;
  }
}

// ---------------- Візуалізація часу ----------------
let blockStarts = [], totalBeats = 1;
function visTick() {
  if (!P.playing || !Snd.ctx) return;
  const now = Snd.ctx.currentTime;
  while (P.vq.length && P.vq[0].t <= now) onVisEvent(P.vq.shift());
  if (P.vis && P.vis.bi != null) updateProgress(now);
  if (P.endTime != null && now > P.endTime + .05) stopPlay();
}
function frame() { visTick(); requestAnimationFrame(frame); }
function onVisEvent(ev) {
  const prev = P.vis; P.vis = ev;
  if (ev.countIn) {
    $('#nowChord').innerHTML = `<span class="countin">${ev.n + 1}</span>`;
    renderBeatDots(ev.n, ev.meter);
    return;
  }
  if (P.curBlock !== ev.bi) {
    if (prev && prev.bi != null) { const pb = $(`.blk[data-i="${prev.bi}"] .bprog`); if (pb) pb.style.width = '0'; }
    P.curBlock = ev.bi; refreshCurrent();
  }
  renderBeatDots(ev.barBeat, ev.meter);
}
function updateProgress(now) {
  const ev = P.vis, b = state.blocks[ev.bi]; if (!b) return;
  const frac = Math.min(1, (now - ev.t) / ev.spb);
  const el = $(`.blk[data-i="${ev.bi}"] .bprog`);
  if (el) el.style.width = ((ev.beat + frac) / b.beats * 100) + '%';
  $('#totalProgress').style.width = (((blockStarts[ev.bi] || 0) + ev.beat + frac) / totalBeats * 100) + '%';
}
function renderBeatDots(active, meter) {
  meter = meter || meterBeats(state.meterId);
  const el = $('#beatDots'); el.innerHTML = '';
  for (let i = 0; i < meter; i++) el.append(h('i', { class: (i === active ? 'on' : '') + (i === 0 ? ' first' : '') }));
}
function updatePlayBtn() {
  const b = $('#btnPlay');
  b.textContent = P.playing ? '■ Стоп' : '▶ Грати';
  b.classList.toggle('stop', P.playing);
  if (!P.playing) $('#bpmNow').classList.add('hidden');
}
function refreshCurrent() { renderInstrument(); renderNow(); markCurrentBlock(); }

// ---------------- Підсвітка ----------------
function activeScale(c) {
  return state.scaleMode === 'auto' && c ? autoScaleFor(c, state.key, state.scale) : { root: state.key, id: state.scale };
}
function buildCtx() {
  const i = shownIdx(), c = blockChord(state.blocks[i]), sc = activeScale(c);
  const nb = state.blocks.length > 1 ? blockChord(state.blocks[nextIndex(i)]) : null;
  return { c, sc, roles: computeRoles(c, sc.root, sc.id), next: state.showNext && nb ? new Set(nb.pcs) : new Set() };
}
const CHORD_LBL = ['1','b9','2','b3','3','4','b5','5','#5','6','b7','7'];
const TENS_LBL = ['1','b9','9','#9','3','11','#11','5','b13','13','b7','7'];
const DEG_LBL = ['1','b2','2','b3','3','4','#4','5','b6','6','b7','7'];
function labelFor(midi, ctx) {
  const pc = mod12(midi);
  switch (state.labels) {
    case 'solfege': return PC_SOLFEGE[pc];
    case 'chord': {
      if (!ctx.c) return DEG_LBL[mod12(pc - state.key)];
      const iv = mod12(pc - ctx.c.root);
      return ctx.c.iv.map(mod12).includes(iv) ? CHORD_LBL[iv] : TENS_LBL[iv];
    }
    case 'key': return DEG_LBL[mod12(pc - state.key)];
    default: return pcName(pc, flats());
  }
}
function zoneRange() {
  if (!state.zone) return null;
  const [lo, hi] = state.zone.split('-').map(Number);
  return { lo, hi };
}
function renderInstrument() {
  const ctx = buildCtx();
  if (state.view === 'piano') renderPiano(ctx); else renderGuitar(ctx);
}
function renderGuitar(ctx) {
  const tun = state.tuning, n = tun.length, F = 24, W = 1520, L = 44, R = 10, T = 18, SP = 27;
  const H = T * 2 + (n - 1) * SP + 16, fw = (W - L - R) / F;
  const X = x => state.lefty ? W - x : x;
  const noteX = f => f === 0 ? L / 2 : L + (f - .5) * fw;
  const yOf = i => state.flip ? T + i * SP : T + (n - 1 - i) * SP;
  const zone = zoneRange(), lk = lickOverlay();
  let s = `<svg viewBox="0 0 ${W} ${H}" class="fb${lk ? ' faded' : ''}">`;
  s += `<rect class="board" x="${state.lefty ? R : L}" y="${T - 10}" width="${W - L - R}" height="${(n - 1) * SP + 20}" rx="3"/>`;
  const midY = T + (n - 1) * SP / 2;
  for (const f of [3, 5, 7, 9, 15, 17, 19, 21]) s += `<circle class="inlay" cx="${X(noteX(f))}" cy="${midY}" r="6"/>`;
  for (const f of [12, 24]) for (const k of [.25, .75]) s += `<circle class="inlay" cx="${X(noteX(f))}" cy="${T + (n - 1) * SP * k}" r="6"/>`;
  for (let f = 0; f <= F; f++) { const x = X(L + f * fw); s += `<line class="${f ? 'fret' : 'nut'}" x1="${x}" x2="${x}" y1="${T - 10}" y2="${T + (n - 1) * SP + 10}"/>`; }
  for (let i = 0; i < n; i++) {
    const y = yOf(i), sw = 1 + Math.max(0, (60 - tun[i])) * .07;
    s += `<line class="str" x1="${X(L)}" x2="${X(W - R)}" y1="${y}" y2="${y}" stroke-width="${sw.toFixed(2)}"/>`;
  }
  for (let f = 1; f <= F; f++) s += `<text class="fnum${[3,5,7,9,12,15,17,19,21,24].includes(f) ? ' mk' : ''}" x="${X(noteX(f))}" y="${H - 3}">${f}</text>`;
  for (let i = 0; i < n; i++) for (let f = 0; f <= F; f++) {
    const midi = tun[i] + f, pc = mod12(midi), role = ctx.roles[pc];
    const dim = zone && (f < zone.lo || f > zone.hi);
    const nx = ctx.next.has(pc) ? `<circle class="nx" r="13.5"/>` : '';
    s += `<g class="nt r-${role}${dim ? ' dim' : ''}" data-m="${midi}" transform="translate(${X(noteX(f)).toFixed(1)},${yOf(i)})">${nx}<circle class="b" r="11"/><text dy="4">${esc(labelFor(midi, ctx))}</text></g>`;
  }
  if (lk && lk.pos) lk.pos.forEach((p, k) => {
    if (!p) return;
    s += `<g class="lk${k === lickCur ? ' cur' : ''}" transform="translate(${X(noteX(p.f)).toFixed(1)},${yOf(p.i)})"><circle r="12"/><text dy="4">${lk.num[k]}</text></g>`;
  });
  $('#instrument').innerHTML = s + '</svg>';
}
const isBlack = m => [1, 3, 6, 8, 10].includes(mod12(m));
function renderPiano(ctx) {
  const [lo, hi] = PIANO_RANGES[state.pianoRange] || PIANO_RANGES['C3-C6'];
  const WW = 36, WH = 170, BW = 22, BH = 105;
  let wi = 0; const whites = [], blacks = [];
  for (let m = lo; m <= hi; m++) { if (isBlack(m)) blacks.push([m, wi * WW - BW / 2]); else whites.push([m, wi++ * WW]); }
  const W = wi * WW, lk = lickOverlay();
  const lkIdx = {};
  if (lk) lk.midis.forEach((m, k) => { if (m != null) (lkIdx[m] = lkIdx[m] || []).push(k); });
  let s = `<svg viewBox="0 0 ${W} ${WH + 2}" class="pn${lk ? ' faded' : ''}">`;
  const marker = (m, x, w, yc, r, black) => {
    const role = ctx.roles[mod12(m)], nx = ctx.next.has(mod12(m)) ? `<circle class="nx" r="${r + 2.5}"/>` : '';
    let out = `<g class="nt r-${role}" data-m="${m}" transform="translate(${x + w / 2},${yc})">${nx}<circle class="b" r="${r}"/><text dy="4" style="font-size:${black ? 9 : 11}px">${esc(labelFor(m, ctx))}</text></g>`;
    if (lkIdx[m]) out += `<g class="lk${lkIdx[m].includes(lickCur) ? ' cur' : ''}" transform="translate(${x + w / 2},${yc - r * 2 - 4})"><circle r="10"/><text dy="4">${lkIdx[m].map(k => lk.num[k]).slice(0, 2).join(',')}</text></g>`;
    return out;
  };
  for (const [m, x] of whites) s += `<g class="pk" data-m="${m}"><rect class="wk" x="${x}" y="0" width="${WW}" height="${WH}" rx="3"/></g>` + marker(m, x, WW, WH - 22, 12, false);
  for (const [m, x] of blacks) s += `<g class="pk" data-m="${m}"><rect class="bk" x="${x}" y="0" width="${BW}" height="${BH}" rx="2"/></g>` + marker(m, x, BW, BH - 16, 9.5, true);
  $('#instrument').innerHTML = s + '</svg>';
}
function renderLegend() {
  const items = [['root', 'Корінь акорду — «дім» акорду'], ['chord', 'Ноти акорду — завжди звучать добре, на них зупиняйся'],
    ['scale', 'Ноти ладу — для руху між нотами акорду'], ['tension', 'Напружені — грай коротко й рухайся далі'],
    ['blue', 'Блюзова нота — «брудна» прохідна'], ['out', 'Поза ладом — лише швидкі хроматичні прохідні']];
  const el = $('#legend'); el.innerHTML = '';
  for (const [r, t] of items) el.append(h('span', {}, h('i', { style: `background:var(--${r === 'out' ? 'out' : r})` }), t));
  el.append(h('span', {}, h('i', { style: 'border:2px dashed #fff;background:transparent' }), 'Ноти наступного акорду'), help('chordTones'), help('tension'));
}

// ---------------- Поточний акорд ----------------
function renderNow() {
  const i = shownIdx(), b = state.blocks[i], c = blockChord(b);
  if (!(P.playing && P.vis && P.vis.countIn)) $('#nowChord').textContent = chordSym(c);
  $('#nowRoman').textContent = c ? `${romanOf(c, state.key)} · ${functionOf(c, state.key, minorKey())}` : '';
  const nb = state.blocks.length ? blockChord(state.blocks[nextIndex(i)]) : null;
  $('#nowNext').textContent = nb ? chordSym(nb) : '—';
  const info = $('#nowInfo'); info.innerHTML = '';
  if (!c) { info.textContent = 'Додай акорди в послідовність або обери готову в «Бібліотеці».'; return; }
  const sc = activeScale(c), fl = flats();
  const scNotes = SCALES[sc.id].iv.map(x => pcName(sc.root + x, fl)).join(' ');
  const g3 = c.iv.find(x => x === 3 || x === 4), g7 = c.iv.find(x => x === 10 || x === 11 || x === 9);
  const guide = [g3, g7].filter(x => x != null).map(x => pcName(c.root + x, fl));
  info.append(
    h('div', {}, 'Грай: ', h('b', {}, `${pcName(sc.root, fl)} ${SCALES[sc.id].n}`), ` — ${scNotes} `, help('scale')),
    h('div', {}, 'Ноти акорду: ', h('b', {}, c.pcs.map(p => pcName(p, fl)).join(' ')),
      guide.length ? [' · опорні (3/7): ', h('b', {}, guide.join(', ')), ' ', help('guideTones')] : ''),
    h('div', { class: 'mut' }, `${chordSym(c)} — ${CHORD_TYPES[c.type].n}. ${CHORD_TYPES[c.type].d}`),
  );
}

// ---------------- Таймлайн ----------------
function computeStarts() {
  blockStarts = []; let acc = 0;
  for (const b of state.blocks) { blockStarts.push(acc); acc += b.beats; }
  totalBeats = Math.max(1, acc);
}
let dragFrom = null;
function renderTimeline() {
  computeStarts();
  const tl = $('#timeline'); tl.innerHTML = '';
  const [lf, lt] = loopRange(), perRow = meterBeats(state.meterId) * 4;
  state.blocks.forEach((b, i) => {
    const c = blockChord(b), m = meterBeats(b.meterId || state.meterId);
    const badges = [];
    if (b.bpm) badges.push('♩' + b.bpm);
    if (b.meterId) badges.push(b.meterId);
    if (b.drum) badges.push('🥁' + DRUM_PATTERNS[b.drum].n);
    if (b.comp) badges.push('🎹' + COMP_PATTERNS[b.comp].n);
    const bars = b.beats / m;
    const cls = ['blk', i === state.sel && 'sel', state.loop.on && i >= lf && i <= lt && 'inloop', state.loop.on && (i < lf || i > lt) && 'outloop'].filter(Boolean).join(' ');
    const el = h('div', {
      class: cls, 'data-i': i, draggable: 'true',
      style: `flex:0 0 calc(${(b.beats / perRow * 100).toFixed(3)}% - 6px);min-width:58px`,
      onclick: () => selectBlock(i, true),
      ondragstart: ev => { dragFrom = i; ev.currentTarget.classList.add('drag'); ev.dataTransfer.effectAllowed = 'move'; },
      ondragend: ev => ev.currentTarget.classList.remove('drag'),
      ondragover: ev => ev.preventDefault(),
      ondrop: ev => { ev.preventDefault(); if (dragFrom != null && dragFrom !== i) moveBlock(dragFrom, i); dragFrom = null; },
    },
      h('div', { class: 'bprog' }),
      h('div', { class: 'bchord' }, chordSym(c)),
      h('div', { class: 'broman' }, romanOf(c, state.key)),
      h('div', { class: 'bmeta' }, (Number.isInteger(bars) ? `${bars} т.` : `${b.beats} д.`) + (badges.length ? ' · ' + badges.join(' ') : '')),
      h('div', { class: 'bticks' }, Array.from({ length: b.beats }, (_, k) => h('i', { class: (blockStarts[i] + k) % m === 0 ? 'bar' : '' }))),
    );
    tl.append(el);
  });
  markCurrentBlock();
  // діапазон повтору
  for (const id of ['#loopFrom', '#loopTo']) {
    const s = $(id); s.innerHTML = '';
    state.blocks.forEach((b, i) => s.append(opt(i, `${i + 1} ${chordSym(blockChord(b))}`)));
  }
  $('#loopFrom').value = lf; $('#loopTo').value = lt;
}
function markCurrentBlock() {
  $$('.blk').forEach(e => e.classList.toggle('cur', P.playing && +e.dataset.i === P.curBlock));
}
function selectBlock(i, preview) {
  state.sel = i; save();
  $$('.blk').forEach(e => e.classList.toggle('sel', +e.dataset.i === i));
  renderEditor();
  if (!P.playing) { renderInstrument(); renderNow(); if (preview) previewChord(blockChord(state.blocks[i])); }
}
function previewChord(c) {
  if (!c) return;
  Snd.resume();
  const t = Snd.ctx.currentTime + .02;
  voice(c).forEach((m, k) => Snd.note(state.inst.chords, m, t + k * .02, .9, .45, 'chords'));
  Snd.note(state.inst.bass, 36 + mod12(c.bass ?? c.root), t, .9, .7, 'bass');
}
function moveBlock(from, to) {
  const [b] = state.blocks.splice(from, 1);
  state.blocks.splice(to, 0, b);
  state.sel = to; afterBlocksChanged();
}
function afterBlocksChanged() {
  const n = state.blocks.length;
  state.sel = Math.max(0, Math.min(state.sel, n - 1));
  state.loop.from = Math.min(state.loop.from, Math.max(0, n - 1));
  state.loop.to = Math.min(state.loop.to, Math.max(0, n - 1));
  save(); renderTimeline(); renderEditor(); renderInstrument(); renderNow();
}
function insertBlock(c, at, beats) {
  const b = blk(c.root, c.type, beats || meterBeats(state.meterId));
  b.bass = c.bass ?? null;
  const pos = at ?? state.blocks.length;
  state.blocks.splice(pos, 0, b);
  if (state.loop.to >= pos - 1 && state.loop.to === state.blocks.length - 2) state.loop.to = state.blocks.length - 1;
  state.sel = pos;
  afterBlocksChanged();
}

// ---------------- Текстове введення ----------------
function parseProgression(text) {
  const M = meterBeats(state.meterId), out = [], errs = [];
  text = text.replace(/[\n,;]/g, ' ').trim();
  if (!text) return { out, errs };
  const hasBars = text.includes('|');
  const bars = hasBars ? text.split('|').map(s => s.trim()).filter(Boolean) : text.split(/\s+/);
  for (const bar of bars) {
    const toks = hasBars ? bar.split(/\s+/) : [bar];
    const per = Math.max(1, Math.round(M / toks.length));
    for (let tok of toks) {
      if (tok === '%') { if (out.length) out[out.length - 1].beats += M; continue; }
      let rep = 1;
      const rm = /^(.+?)\*(\d+(?:\.\d+)?)$/.exec(tok);
      if (rm) { tok = rm[1]; rep = parseFloat(rm[2]); }
      const c = parseChord(tok) || parseRoman(tok, state.key);
      if (!c) { errs.push(tok); continue; }
      const b = blk(c.root, c.type, Math.max(1, Math.round(per * rep))); b.bass = c.bass; out.push(b);
    }
  }
  return { out, errs };
}
function blocksToText() {
  const M = meterBeats(state.meterId), out = []; let bar = [], acc = 0;
  for (const b of state.blocks) {
    const s = chordSym(blockChord(b));
    if (acc === 0 && b.beats % M === 0) { out.push(b.beats === M ? s : `${s}*${b.beats / M}`); continue; }
    bar.push(s); acc += b.beats;
    if (acc >= M) { out.push(bar.join(' ')); bar = []; acc = 0; }
  }
  if (bar.length) out.push(bar.join(' '));
  return out.join(' | ');
}
function applyText(append) {
  const { out, errs } = parseProgression($('#progText').value);
  $('#textErr').textContent = errs.length ? 'Не зрозумів: ' + errs.join(', ') + ' (приклади: Am, F#m7, Bb7, Cmaj7, G/B, ii7, V7, bVII)' : '';
  if (!out.length) return;
  if (P.playing) stopPlay();
  if (append) { state.blocks.push(...out); }
  else { state.blocks = out; state.sel = 0; state.loop.from = 0; state.loop.to = out.length - 1; }
  if (append && state.loop.on) state.loop.to = state.blocks.length - 1;
  afterBlocksChanged();
}

// ---------------- Редактор блоку ----------------
function renderEditor() {
  const card = $('#editorCard'); card.innerHTML = '';
  const i = state.sel, b = state.blocks[i], fl = flats();
  if (!b) {
    card.append(h('h3', {}, 'Почни з акорду тональності 👇'));
    renderPalette(card); return;
  }
  const c = blockChord(b);
  const upd = fn => { fn(); save(); renderTimeline(); renderEditor(); renderInstrument(); renderNow(); };
  const rootSel = h('select', { onchange: e => upd(() => { b.root = +e.target.value; previewChord(blockChord(b)); }) },
    Array.from({ length: 12 }, (_, p) => opt(p, pcName(p, fl), p === b.root)));
  const typeSel = h('select', { onchange: e => upd(() => { b.type = e.target.value; previewChord(blockChord(b)); }) },
    Object.entries(CHORD_TYPES).map(([t, d]) => opt(t, `${pcName(b.root, fl)}${t} — ${d.n}`, t === b.type)));
  const bassSel = h('select', { onchange: e => upd(() => { b.bass = e.target.value === '' ? null : +e.target.value; }) },
    opt('', '— корінь —', b.bass == null), Array.from({ length: 12 }, (_, p) => opt(p, '/' + pcName(p, fl), p === b.bass)));
  const m = meterBeats(b.meterId || state.meterId);
  const ovSel = (list, cur, key, label) => h('label', {}, label, h('select', { onchange: e => upd(() => { b[key] = e.target.value || null; }) },
    opt('', '— як у всіх —', !cur), Object.entries(list).map(([k, v]) => opt(k, typeof v === 'string' ? v : v.n, k === cur))));
  card.append(
    h('div', { class: 'row between' },
      h('h3', {}, `Блок ${i + 1}: ${chordSym(c)} `, h('span', { class: 'mut' }, romanOf(c, state.key))),
      h('div', { class: 'row' },
        h('button', { class: 'btn sm', title: 'Вліво', onclick: () => { if (i > 0) moveBlock(i, i - 1); } }, '◀'),
        h('button', { class: 'btn sm', title: 'Вправо', onclick: () => { if (i < state.blocks.length - 1) moveBlock(i, i + 1); } }, '▶'),
        h('button', { class: 'btn sm', title: 'Дублювати', onclick: () => { state.blocks.splice(i + 1, 0, structuredClone(b)); state.sel = i + 1; afterBlocksChanged(); } }, '⧉ копія'),
        h('button', { class: 'btn sm', title: 'Повторювати лише цей блок', onclick: () => { state.loop = { on: true, from: i, to: i }; afterBlocksChanged(); syncControls(); } }, '🔁 лише цей'),
        h('button', { class: 'btn sm', title: 'Видалити', onclick: () => { state.blocks.splice(i, 1); afterBlocksChanged(); } }, '🗑'),
      )),
    h('div', { class: 'row wrap' },
      h('label', {}, 'Корінь', rootSel), h('label', {}, 'Тип', typeSel), h('label', {}, 'Бас', bassSel),
      h('label', {}, 'Довжина',
        h('button', { class: 'btn sm', onclick: () => upd(() => { b.beats = Math.max(1, b.beats - 1); }) }, '−'),
        h('b', {}, `${b.beats} д.`),
        h('button', { class: 'btn sm', onclick: () => upd(() => { b.beats += 1; }) }, '+'),
        h('button', { class: 'btn sm', title: '+1 такт', onclick: () => upd(() => { b.beats += m; }) }, '+такт'),
        h('span', { class: 'mut' }, `(${+(b.beats / m).toFixed(2)} т.)`))),
    h('div', { class: 'row wrap mt' },
      h('label', {}, 'Темп', h('input', { type: 'number', min: 30, max: 300, placeholder: state.bpm, value: b.bpm ?? '',
        onchange: e => upd(() => { const v = parseInt(e.target.value); b.bpm = v >= 30 && v <= 300 ? v : null; }) })),
      ovSel(Object.fromEntries(Object.keys(METERS).map(k => [k, k])), b.meterId, 'meterId', 'Розмір'),
      ovSel(DRUM_PATTERNS, b.drum, 'drum', 'Ударні'),
      ovSel(COMP_PATTERNS, b.comp, 'comp', 'Акорди')),
  );
  // підказки
  const sugg = suggestNext(c, state.key, state.scale, state.level, fl);
  card.append(h('h4', {}, `Що далі після ${chordSym(c)}? (рівень ${state.level}) `, help('suggest'), ' ', help('functions')));
  const sg = h('div', { class: 'sugg' });
  for (const s of sugg) {
    const cls = ['T', 'S', 'D'].includes(s.tag) ? s.tag : 'alt';
    sg.append(
      h('button', { class: 'chip ' + cls, title: 'Додати після вибраного', onclick: () => { insertBlock(s, i + 1, b.beats); previewChord(s); } },
        chordSym(s), h('small', {}, romanOf(s, state.key))),
      h('span', { class: 'why' }, s.why));
  }
  card.append(sg);
  renderPalette(card);
}
function renderPalette(card) {
  const dia = diatonicChords(state.key, state.scale, state.level >= 2);
  const fl = flats();
  card.append(h('h4', {}, `Акорди тональності ${pcName(state.key, fl)} ${minorKey() ? 'мінор' : 'мажор'} `, help('degrees')));
  const ch = h('div', { class: 'chips' });
  if (!dia.length) ch.append(h('span', { class: 'mut' }, 'Для цієї гами діатонічних акордів немає — обери мажор/мінор або лад.'));
  for (const c of dia) {
    ch.append(h('button', { class: 'chip ' + FUNC_OF_DEG[c.deg], title: functionOf(c, state.key, minorKey()),
      onclick: () => { insertBlock(c, state.blocks.length ? state.sel + 1 : 0); previewChord(c); } },
      chordSym(c), h('small', {}, romanOf(c, state.key))));
  }
  card.append(ch, h('div', { class: 'desc' }, 'Зелений — тоніка (стійкість), синій — субдомінанта (рух), червоний — домінанта (напруга). Клік — додати після вибраного блоку.'));
}

// ---------------- Вкладки ----------------
function renderTabs() {
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === state.tab));
  $$('.tab').forEach(t => t.classList.toggle('hidden', t.id !== 'tab-' + state.tab));
  ({ sound: renderSoundTab, learn: renderLearnTab, lib: renderLibTab, lick: renderLickTab, train: renderTrainTab })[state.tab]();
}
function instSelect(part) {
  const s = h('select', { onchange: e => { state.inst[part] = e.target.value; save(); ensureSF(); previewInst(part); } },
    h('optgroup', { label: 'Вбудовані синтезатори (без інтернету)' }, SYNTHS.map(([v, n]) => opt(v, n, v === state.inst[part]))),
    h('optgroup', { label: 'GM-банк (завантажується з інтернету)' }, GM_INSTRUMENTS.map(([v, n]) => opt('sf:' + v, n, 'sf:' + v === state.inst[part]))));
  return s;
}
function previewInst(part) {
  Snd.resume(); const t = Snd.ctx.currentTime + .05;
  if (part === 'chords') previewChord(blockChord(state.blocks[state.sel]) || makeChord(state.key, ''));
  else if (part === 'bass') [0, 7, 12].forEach((x, k) => Snd.note(state.inst.bass, 36 + state.key + x, t + k * .25, .22, .8, 'bass'));
  else [0, 4, 7, 12].forEach((x, k) => Snd.note(state.inst.lead, 60 + state.key + x, t + k * .18, .2, .8, 'lead'));
}
async function ensureSF() {
  const st = $('#sfStatus');
  const need = [...new Set(Object.values(state.inst).filter(v => v.startsWith('sf:')).map(v => v.slice(3)))];
  for (const name of need) {
    if (Snd.sf[Snd.sfKey(name)]) continue;
    if (st) st.textContent = `⏳ Завантажую «${name}»…`;
    try {
      await Snd.loadSF(name, p => { if (st) st.textContent = `⏳ «${name}»: ${Math.round(p * 100)}%`; });
      if (st) st.textContent = `✅ «${name}» готовий`;
    } catch (e) {
      if (st) st.textContent = `⚠️ Не вдалося завантажити «${name}» (${e.message}). Поки звучить синтезатор.`;
    }
  }
}
function renderSoundTab() {
  const el = $('#tab-sound'); el.innerHTML = '';
  const names = { master: 'Загальна', click: 'Метроном', chords: 'Акорди', bass: 'Бас', drums: 'Ударні', lead: 'Соло / ноти' };
  const f = h('div', { class: 'form' });
  for (const [k, n] of Object.entries(names)) {
    const val = h('span', { class: 'mut' }, Math.round(state.vol[k] * 100) + '%');
    f.append(h('span', {}, n), h('input', { type: 'range', min: 0, max: 100, value: Math.round(state.vol[k] * 100),
      oninput: e => { state.vol[k] = e.target.value / 100; val.textContent = e.target.value + '%'; Snd.applyVolumes(); save(); } }), val);
  }
  el.append(h('h4', {}, 'Гучність'), f);
  const f2 = h('div', { class: 'form' });
  const row = (label, ctrl, hk) => f2.append(h('span', {}, label), ctrl, hk ? help(hk) : h('span'));
  row('Акорди', instSelect('chords'), 'soundfont');
  row('Бас', instSelect('bass'));
  row('Соло / клік по нотах', instSelect('lead'));
  row('Ефект старого радіо', h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: state.radio, onchange: e => { state.radio = e.target.checked; Snd.init(); Snd.setRadio(); save(); } }), ' 📻 лампове радіо 40–50-х'), 'radio');
  const pctSlider = (key, after) => { const v = h('span', { class: 'mut' }, Math.round(state[key] * 100) + '%');
    return h('span', { class: 'row' }, h('input', { type: 'range', min: 0, max: 100, value: Math.round(state[key] * 100), style: 'flex:1',
      oninput: e => { state[key] = e.target.value / 100; v.textContent = e.target.value + '%'; Snd.init(); after(); save(); } }), v); };
  row('  └ сила ефекту', pctSlider('radioAmt', () => Snd.setRadio()));
  row('  └ тріск ефіру', pctSlider('crackle', () => Snd.setCrackle(Snd.crackleOn)));
  row('Простір (ревер)', h('select', { onchange: e => { state.room = e.target.value; Snd.init(); Snd.setSpace(); save(); } },
    Object.entries(ROOMS).map(([k, v]) => opt(k, v.n, k === state.room))), 'space');
  row('  └ вологість', pctSlider('reverb', () => Snd.setSpace()));
  row('Тремтіння (природність)', pctSlider('wobble', () => Snd.setSpace()));
  row('GM-банк', h('select', { onchange: e => { state.sfBank = e.target.value; save(); ensureSF(); } }, SF_BANKS.map(([v, n]) => opt(v, n, v === state.sfBank))));
  el.append(h('h4', {}, 'Звуки'), f2, h('div', { id: 'sfStatus', class: 'desc' }, 'Синтезатори працюють офлайн. GM-інструменти завантажуються при виборі (кілька МБ).'));
  const f3 = h('div', { class: 'form' });
  const r3 = (label, ctrl, hk) => f3.append(h('span', {}, label), ctrl, hk ? help(hk) : h('span'));
  const simpleSel = (list, key) => h('select', { onchange: e => { state[key] = e.target.value; save(); renderTimeline(); } },
    Object.entries(list).map(([k, v]) => opt(k, typeof v === 'string' ? v : v.n, k === state[key])));
  r3('Ударні (загальні)', simpleSel(DRUM_PATTERNS, 'drum'), 'drums');
  r3('Набір ударних', h('select', { onchange: e => { state.kit = e.target.value; save(); } }, opt('synth', 'Синтезований', state.kit === 'synth'), opt('8bit', '8-біт (чіптюн)', state.kit === '8bit')));
  r3('Акомпанемент', simpleSel(COMP_PATTERNS, 'comp'), 'comp');
  r3('Бас', simpleSel(BASS_STYLES, 'bass'), 'bass');
  el.append(h('h4', {}, 'Ритм-секція'), f3,
    h('div', { class: 'desc' }, 'Для швидкого «8-біт» звуку: акорди — «8-біт пульс», бас — «8-біт бас», ударні — «8-біт грув».'),
    h('button', { class: 'btn sm mt', onclick: () => { Object.assign(state.inst, { chords: 'synth:pulse', bass: 'synth:bass8', lead: 'synth:square' }); state.drum = 'chip'; state.kit = '8bit'; save(); renderSoundTab(); renderTimeline(); } }, '🎮 Увімкнути 8-біт пресет'),
    ' ',
    h('button', { class: 'btn sm mt', onclick: () => { Object.assign(state.inst, { chords: 'sf:acoustic_grand_piano', bass: 'sf:electric_bass_finger', lead: 'sf:electric_guitar_clean' }); state.kit = 'synth'; save(); renderSoundTab(); ensureSF(); } }, '🎹 Реалістичний пресет (GM)'));
}
function applyPreset(p) {
  if (P.playing) stopPlay();
  if (!state.keepKey && p.key != null) state.key = p.key;
  state.scale = p.sc || state.scale; state.scaleMode = p.mode || 'key';
  state.meterId = p.meter || '4/4';
  state.click.sub = METERS[state.meterId].click;
  Object.assign(state, { drum: p.drum, comp: p.comp, bass: p.bass, bpm: p.bpm });
  $('#progText').value = p.p;
  const { out } = parseProgression(p.p);
  state.blocks = out; state.sel = 0; state.loop = { on: true, from: 0, to: out.length - 1 };
  $('#progText').value = blocksToText();
  afterBlocksChanged(); syncControls(); renderTabs();
}
// ---------------- Тональність ----------------
function changeKey(newKey) {
  const d = mod12(newKey - state.key);
  if (state.followKey && d) for (const b of state.blocks) { b.root = mod12(b.root + d); if (b.bass != null) b.bass = mod12(b.bass + d); }
  state.key = newKey; save(); renderAll(); $('#progText').value = blocksToText();
}
const GUITAR_KEYS = [0, 2, 4, 5, 7, 9, 10];
function genKey() {
  const m = state.gen.keyMode;
  if (m === 'current') return state.key;
  if (m === 'random') return pick(GUITAR_KEYS);
  return +m;
}
function toast(msg) {
  const t = h('div', { class: 'toast' }, msg); document.body.append(t);
  setTimeout(() => t.classList.add('show'), 10); setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, 3500);
}

// ---------------- Жанри і генератор ----------------
let lastGen = null;
function applyGenreSound(g, form) {
  const s = g.sound, o = state.gen;
  if (o.rhythm) {
    state.drum = form.drum || s.drum; state.comp = form.comp || s.comp; state.bass = form.bass || s.bass;
    const [a, b] = form.bpm || s.bpm; state.bpm = Math.round(randInt(a, b) / 2) * 2;
  }
  if (o.sound) {
    Object.assign(state.inst, s.inst); state.kit = s.kit || 'synth';
    state.radio = !!s.radio; Snd.init(); Snd.setRadio(); ensureSF();
  }
}
function loadGenerated(res, gid, key) {
  if (P.playing) stopPlay();
  const g = GENRES[gid], form = res.form || {};
  state.key = key; state.scale = form.sc || g.sound.scale; state.scaleMode = form.mode || g.sound.mode;
  state.meterId = res.meterId; state.click.sub = METERS[state.meterId].click;
  applyGenreSound(g, form);
  state.blocks = res.items.map(it => { const b = blk(it.root, it.type, it.beats); b.bass = it.bass ?? null; return b; });
  state.sel = 0; state.loop = { on: true, from: 0, to: state.blocks.length - 1 };
  lastGen = { name: form.n, genre: g.n, notes: res.notes || [] };
  afterBlocksChanged(); syncControls(); $('#progText').value = blocksToText(); renderTabs();
}
let _gk = null;
function generateNow(formIdx, spiceOverride) {
  _gk = genKey();
  const gid = state.genre, o = state.gen;
  try {
    const res = generateProgression(gid, { key: _gk, mode: formIdx != null ? 'form' : o.mode, bars: o.bars, formIdx,
      spice: spiceOverride ?? o.spice, level: state.level });
    loadGenerated(res, gid, _gk);
    previewChord(blockChord(state.blocks[0]));
  } catch (e) { toast('⚠️ ' + e.message); }
}
function varyCurrent() {
  if (!state.blocks.length) return;
  const { items, notes } = varyProgression(state.blocks, state.genre, state.key, state.level);
  if (!notes.length) { toast('Для цього жанру й рівня немає підходящих замін — спробуй вищий рівень або інший жанр'); return; }
  if (P.playing) stopPlay();
  state.blocks = items.map(it => { const b = blk(it.root, it.type, it.beats); b.bass = it.bass ?? null; return b; });
  state.loop = { on: true, from: 0, to: state.blocks.length - 1 };
  lastGen = { name: 'Варіація поточної послідовності', genre: GENRES[state.genre].n, notes };
  afterBlocksChanged(); $('#progText').value = blocksToText(); renderTabs();
}
function renderLibTab() {
  const el = $('#tab-lib'); el.innerHTML = '';
  const g = GENRES[state.genre], o = state.gen, fl = flats();
  const set = (k, v, rerender) => { o[k] = v; save(); if (rerender) renderLibTab(); };
  el.append(
    h('div', { class: 'row wrap' },
      h('label', {}, 'Жанр', h('select', { onchange: e => { state.genre = e.target.value; save(); renderLibTab(); } },
        Object.entries(GENRES).map(([k, v]) => opt(k, v.n, k === state.genre)))), help('genre')),
    h('div', { class: 'desc' }, g.d),
    h('div', { class: 'row wrap mt' },
      h('label', {}, 'Тональність', h('select', { onchange: e => set('keyMode', e.target.value) },
        opt('current', `поточна (${pcName(state.key, fl)})`, o.keyMode === 'current'), opt('random', '🎲 випадкова (зручна для гітари)', o.keyMode === 'random'),
        Array.from({ length: 12 }, (_, p) => opt(p, PC_SHARP[p] === PC_FLAT[p] ? PC_SHARP[p] : `${PC_SHARP[p]} / ${PC_FLAT[p]}`, o.keyMode === String(p))))),
      h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: o.rhythm, onchange: e => set('rhythm', e.target.checked) }), ' ритм і темп жанру'),
      h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: o.sound, onchange: e => set('sound', e.target.checked) }), ' інструменти й ефекти жанру')),
    h('h4', {}, '🎲 Генератор'),
    h('div', { class: 'row wrap' },
      h('label', {}, 'Спосіб', h('select', { onchange: e => set('mode', e.target.value, true) },
        opt('form', 'За формою жанру (перевірені квадрати)', o.mode === 'form'),
        g.moves ? opt('free', 'Вільний ланцюжок за правилами', o.mode === 'free') : null)),
      o.mode === 'free' && g.moves ? h('label', {}, 'Тактів', h('select', { onchange: e => set('bars', +e.target.value) }, [4, 8, 12, 16].map(n => opt(n, n, n === o.bars)))) : null,
      h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: o.spice, onchange: e => set('spice', e.target.checked) }), ` пікантність (заміни рівня ${state.level})`)),
    h('div', { class: 'row wrap mt' },
      h('button', { class: 'btn play', onclick: () => generateNow() }, '🎲 Згенерувати'),
      h('button', { class: 'btn', title: 'Застосувати до поточних акордів заміни, дозволені для жанру', onclick: varyCurrent }, '🎲 Варіація поточної')),
  );
  if (lastGen) el.append(h('div', { class: 'lesson-card mt' },
    h('b', {}, `${lastGen.genre}: ${lastGen.name || ''}`), h('div', { class: 'desc' }, blocksToText()),
    lastGen.notes.length ? h('ul', { class: 'gen-notes' }, lastGen.notes.map(n => h('li', {}, n))) : h('div', { class: 'desc' }, 'Без замін — базова форма жанру.')));
  el.append(h('h4', {}, `Квадрати жанру «${g.n}»`));
  g.forms.forEach((f, k) => {
    el.append(h('div', { class: 'preset' },
      h('div', {}, h('b', {}, f.n), h('div', { class: 'pd' }, f.f.replace(/,/g, ' |').replace(/\//g, ' або ')),
        h('div', { class: 'pd' }, `${SCALES[f.sc || g.sound.scale].n}${f.meter ? ' · ' + f.meter : ''}`)),
      h('div', { class: 'row' },
        h('button', { class: 'btn sm', title: 'Завантажити форму (варіанти тактів обираються випадково)', onclick: () => generateNow(k, false) }, 'Завантажити'),
        h('button', { class: 'btn sm', title: 'З замінами за правилами жанру', onclick: () => generateNow(k, true) }, '🎲'))));
  });
  const det = h('details', { class: 'mt' }, h('summary', {}, 'Класичні пресети (усі жанри)'));
  det.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: state.keepKey, onchange: e => { state.keepKey = e.target.checked; save(); } }), ' Залишати мою тональність'));
  for (const p of PRESETS) det.append(h('div', { class: 'preset' },
    h('div', {}, h('b', {}, `${p.g}: ${p.n}`), h('div', { class: 'pd' }, p.d)),
    h('button', { class: 'btn sm', onclick: () => applyPreset(p) }, 'Завантажити')));
  el.append(det);
  el.append(h('h4', {}, 'Мої послідовності'));
  const name = h('input', { placeholder: 'Назва', class: 'grow' });
  el.append(h('div', { class: 'row' }, name, h('button', { class: 'btn sm', onclick: () => {
    const n = name.value.trim() || `Моя ${state.saved.length + 1}`;
    state.saved.push({ name: n, data: snapshot() }); save(); renderLibTab();
  } }, '💾 Зберегти поточну')));
  for (const [k, s] of state.saved.entries()) {
    el.append(h('div', { class: 'preset' }, h('div', {}, h('b', {}, s.name), h('div', { class: 'pd' }, s.data.text || '')),
      h('div', { class: 'row' },
        h('button', { class: 'btn sm', onclick: () => loadSnapshot(s.data) }, 'Відкрити'),
        h('button', { class: 'btn sm', onclick: () => { state.saved.splice(k, 1); save(); renderLibTab(); } }, '🗑'))));
  }
  el.append(h('h4', {}, 'Файл'), h('div', { class: 'row' },
    h('button', { class: 'btn sm', onclick: exportJSON }, '⬇ Експорт JSON'),
    h('button', { class: 'btn sm', onclick: () => $('#fileImport').click() }, '⬆ Імпорт JSON')));
}

// ---------------- Мікрофон ----------------
const newStats = () => ({ total: 0, hist: [], downbeat: 0, third: 0, guide: 0, deg: Array(12).fill(0) });
let micStats = newStats();
async function toggleMic() {
  const b = $('#btnMic');
  if (Mic.on) { Mic.stop(); b.classList.remove('on'); b.textContent = '🎤 Мікрофон'; $('#micNote').classList.add('hidden'); $('#micStats').classList.add('hidden'); return; }
  try {
    const low = Math.min(...state.tuning);
    Mic.lowF = state.view === 'guitar' ? Math.min(60, 440 * Math.pow(2, (low - 69) / 12) * .9) : 60;
    await Mic.start();
    b.classList.add('on'); b.textContent = '🎤 Слухаю…';
    $('#micStats').classList.remove('hidden'); renderMicStats();
  } catch (e) { toast('⚠️ Немає доступу до мікрофона: ' + e.message); }
}
function onMicFrame(cur) {
  const el = $('#micNote');
  if (!cur) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  el.textContent = `${midiName(cur.midi, flats())} ${cur.cents >= 0 ? '+' : ''}${cur.cents}¢`;
}
function onMicNote(midi, t) {
  const ctx = buildCtx(), pc = mod12(midi), role = ctx.roles[pc], c = ctx.c, s = micStats;
  s.total++;
  const isChord = role === 'root' || role === 'chord';
  s.hist.push({ inScale: role !== 'out', chord: isChord }); if (s.hist.length > 200) s.hist.shift();
  if (c) {
    const iv = mod12(pc - c.root), civ = c.iv.map(mod12);
    if ((iv === 3 || iv === 4) && civ.includes(iv)) s.third++;
    if ([3, 4, 10, 11].includes(iv) && civ.includes(iv)) s.guide++;
  }
  if (P.playing && P.vis && !P.vis.countIn && isChord && P.vis.barBeat === 0 && t - P.vis.t < .18) s.downbeat++;
  s.deg[mod12(pc - state.key)]++;
  $$(`#instrument .nt[data-m="${midi}"]`).forEach(n => { n.classList.add('heard'); setTimeout(() => n.classList.remove('heard'), 400); });
  renderMicStats(); checkLesson();
}
const pctOf = (hist, n, k) => { const w = hist.slice(-n); return w.length ? w.filter(x => x[k]).length / w.length : 0; };
function renderMicStats() {
  const s = micStats, el = $('#micStats'); if (!el) return;
  el.innerHTML = '';
  el.append('🎤 Нот: ', h('b', {}, s.total), ' · у ладу ', h('b', {}, Math.round(pctOf(s.hist, 50, 'inScale') * 100) + '%'),
    ' · ноти акорду ', h('b', {}, Math.round(pctOf(s.hist, 50, 'chord') * 100) + '%'), ' · на «раз» ', h('b', {}, s.downbeat),
    ' · терцій ', h('b', {}, s.third), ' · опорних ', h('b', {}, s.guide), ' (відсотки — за останні 50 нот) ',
    h('button', { class: 'btn sm', onclick: () => { micStats = newStats(); renderMicStats(); if (state.tab === 'learn') renderLearnTab(); } }, '↺'),
    ' поріг ', h('input', { type: 'range', min: 2, max: 60, value: Math.round(state.micGate * 1000), style: 'width:80px;vertical-align:middle',
      oninput: e => { state.micGate = e.target.value / 1000; save(); } }));
}

// ---------------- Навчання ----------------
const curLesson = () => ALL_LESSONS.find(l => l.id === state.lessons.cur) || ALL_LESSONS[0];
function lessonUnlocked(i) {
  if (state.lessons.free || i === 0) return true;
  return !!(state.lessons.done[ALL_LESSONS[i - 1].id] || state.lessons.done[ALL_LESSONS[i].id]);
}
function lessonProgress(l) {
  const g = l.goal, s = micStats;
  const cnt = (v, n) => ({ frac: Math.min(1, v / n), ok: v >= n, txt: `${v} / ${n}` });
  switch (g.kind) {
    case 'deg': return cnt(s.deg[g.deg], g.n);
    case 'downbeat': return cnt(s.downbeat, g.n);
    case 'third': return cnt(s.third, g.n);
    case 'guide': return cnt(s.guide, g.n);
    case 'inScale': case 'chord': {
      const k = g.kind, p = pctOf(s.hist, g.n, k);
      return { frac: Math.min(1, s.total / g.n) * Math.min(1, p / g.p), ok: s.total >= g.n && p >= g.p,
        txt: `нот ${Math.min(s.total, g.n)}/${g.n} · ${k === 'chord' ? 'нот акорду' : 'у ладу'} ${Math.round(p * 100)}% (треба ${Math.round(g.p * 100)}%)` };
    }
    default: return { frac: 0, ok: false, txt: 'Цей урок відмічається вручну' };
  }
}
function checkLesson() {
  const l = curLesson(); if (!l || !state.lessons.started) return;
  const pr = lessonProgress(l);
  if (pr.ok && !state.lessons.done[l.id]) { state.lessons.done[l.id] = Date.now(); save(); toast(`🎉 Урок «${l.n}» виконано! Наступний відкрито.`); if (state.tab === 'learn') renderLearnTab(); }
  const bar = $('#lessonBar'), txt = $('#lessonTxt');
  if (bar) bar.style.width = (pr.frac * 100) + '%';
  if (txt) txt.textContent = pr.txt;
}
function startLesson(l) {
  if (P.playing) stopPlay();
  const s = l.setup;
  state.key = s.key; state.scale = s.scale; state.scaleMode = s.mode || 'key';
  state.meterId = s.meter || '4/4'; state.click.sub = METERS[state.meterId].click;
  Object.assign(state, { drum: s.drum, comp: s.comp, bass: s.bass, bpm: s.bpm });
  if (s.labels) state.labels = s.labels;
  state.radio = !!s.radio; Snd.init(); Snd.setRadio();
  const { out } = parseProgression(s.text);
  state.blocks = out; state.sel = 0; state.loop = { on: true, from: 0, to: out.length - 1 };
  state.lessons.cur = l.id; state.lessons.started = true; state.zone = '';
  micStats = newStats();
  afterBlocksChanged(); syncControls(); $('#progText').value = blocksToText();
  if (s.zone && state.view === 'guitar') { const o = $('#zone').options[s.zone]; if (o) { state.zone = o.value; $('#zone').value = o.value; renderInstrument(); } }
  save(); renderTabs();
  startPlay();
  if (!Mic.on && l.goal.kind !== 'manual') toggleMic();
}
function renderLearnTab() {
  const el = $('#tab-learn'); el.innerHTML = '';
  const done = Object.keys(state.lessons.done).length, l = curLesson(), idx = ALL_LESSONS.indexOf(l);
  el.append(h('div', { class: 'row between' }, h('h4', {}, `Шлях навчання · виконано ${done} з ${ALL_LESSONS.length} `, help('lessons')),
    h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: state.lessons.free, onchange: e => { state.lessons.free = e.target.checked; save(); renderLearnTab(); } }), ' відкрити всі')));
  const pr = lessonProgress(l), isDone = !!state.lessons.done[l.id];
  el.append(h('div', { class: 'lesson-card' },
    h('div', { class: 'mut' }, `Урок ${idx + 1} · рівень ${l.lvl}${isDone ? ' · ✅ виконано' : ''}`),
    h('h3', {}, l.n), h('div', { class: 'desc' }, l.t),
    h('div', { class: 'mt' }, '🎯 ', h('b', {}, l.goal.t)),
    h('div', { class: 'goalbar' }, h('div', { id: 'lessonBar', style: `width:${state.lessons.started ? pr.frac * 100 : 0}%` })),
    h('div', { id: 'lessonTxt', class: 'desc' }, state.lessons.started ? pr.txt : 'Натисни «Почати урок»: програма сама налаштує акорди, лад і ритм, увімкне акомпанемент і мікрофон.'),
    h('div', { class: 'row wrap mt' },
      lessonUnlocked(idx) ? h('button', { class: 'btn play', onclick: () => startLesson(l) }, '▶ Почати урок') : h('span', { class: 'mut' }, '🔒 Спершу виконай попередній урок'),
      h('button', { class: 'btn', onclick: () => { micStats = newStats(); renderMicStats(); checkLesson(); } }, '↺ Лічильники'),
      h('button', { class: 'btn', onclick: () => { state.lessons.done[l.id] = Date.now(); save(); toast('✅ Відмічено'); renderLearnTab(); } }, '✓ Відмітити виконаним'),
      idx < ALL_LESSONS.length - 1 ? h('button', { class: 'btn', onclick: () => { state.lessons.cur = ALL_LESSONS[idx + 1].id; state.lessons.started = false; save(); renderLearnTab(); } }, 'Наступний ▶') : null),
    h('div', { class: 'desc mt' }, '🎧 Грай у навушниках — тоді мікрофон чує лише твій інструмент. Без мікрофона урок можна пройти і відмітити вручну.')));
  let i = 0;
  for (const mod of LESSONS) {
    el.append(h('h4', {}, mod.m));
    for (const x of mod.items) {
      const k = i++, un = lessonUnlocked(k), dn = !!state.lessons.done[x.id];
      el.append(h('div', { class: 'lesson' + (un ? '' : ' locked') + (x.id === l.id ? ' cur' : ''),
        onclick: () => { if (!un) return; state.lessons.cur = x.id; state.lessons.started = false; save(); renderLearnTab(); } },
        h('span', {}, `${k + 1}. ${x.n} `, h('small', { class: 'mut' }, `р.${x.lvl}`)), h('span', { class: 'st' }, dn ? '✅' : un ? '▶' : '🔒')));
    }
  }
  el.append(h('button', { class: 'btn sm mt', onclick: () => { if (confirm('Скинути весь прогрес навчання?')) { state.lessons.done = {}; save(); renderLearnTab(); } } }, 'Скинути прогрес'));
}

function snapshot() {
  const { key, scale, scaleMode, bpm, meterId, drum, comp, bass, blocks, loop } = state;
  return structuredClone({ app: 'improlab', v: 1, key, scale, scaleMode, bpm, meterId, drum, comp, bass, blocks, loop, text: blocksToText() });
}
function loadSnapshot(d) {
  if (!d || !Array.isArray(d.blocks)) return alert('Файл не схожий на послідовність Імпро-Лаб');
  if (P.playing) stopPlay();
  for (const k of ['key', 'scale', 'scaleMode', 'bpm', 'meterId', 'drum', 'comp', 'bass', 'loop']) if (d[k] != null) state[k] = structuredClone(d[k]);
  state.blocks = d.blocks.filter(b => b && CHORD_TYPES[b.type] !== undefined && b.beats > 0).map(b => Object.assign(blk(mod12(b.root), b.type, b.beats), b));
  state.sel = 0; afterBlocksChanged(); syncControls();
}
function exportJSON() {
  const blob = new Blob([JSON.stringify(snapshot(), null, 2)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: 'improlab-' + blocksToText().replace(/[^\w#]+/g, '_').slice(0, 40) + '.json' });
  document.body.append(a); a.click(); a.remove();
}

// ---------------- Лік дня ----------------
let lickCur = -1, lickPlay = null;
function todayLickIndex() {
  const d = new Date(), s = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  let hsh = 0; for (const ch of s) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0;
  return hsh;
}
const currentLick = () => LICKS[(todayLickIndex() + state.lickOffset) % LICKS.length];
function lickPositions(lick) {
  const key = state.key;
  const num = []; let k = 0;
  for (const [s] of lick.notes) num.push(s == null ? null : ++k);
  if (state.view === 'piano') {
    let base = 60 + key; if (base > 66) base -= 12;
    return { midis: lick.notes.map(([s]) => s == null ? null : base + s), pos: null, num };
  }
  const tun = state.tuning; let base = null;
  outer: for (let i = 0; i < tun.length; i++) for (let f = 2; f <= 12; f++) if (mod12(tun[i] + f) === key) { base = { i, f }; break outer; }
  if (!base) base = { i: 0, f: mod12(key - tun[0]) };
  const baseMidi = tun[base.i] + base.f;
  let prevF = base.f; const pos = [], midis = [];
  for (const [s] of lick.notes) {
    if (s == null) { pos.push(null); midis.push(null); continue; }
    const m = baseMidi + s; midis.push(m);
    let best = null, bs = 1e9;
    for (let i = 0; i < tun.length; i++) {
      const f = m - tun[i]; if (f < 0 || f > 24) continue;
      const sc = Math.abs(f - prevF) + (f < base.f - 1 || f > base.f + 4 ? 4 : 0);
      if (sc < bs) { bs = sc; best = { i, f }; }
    }
    pos.push(best); if (best) prevF = best.f;
  }
  return { midis, pos, num };
}
function lickOverlay() { return state.lickView ? lickPositions(currentLick()) : null; }
function lickTab(lp) {
  const tun = state.tuning, lines = tun.map(() => []);
  lp.pos.forEach(p => {
    if (!p) { lines.forEach(l => l.push('-')); return; }
    const w = String(p.f).length;
    lines.forEach((l, i) => l.push(i === p.i ? String(p.f) : '-'.repeat(w)));
  });
  return tun.map((m, i) => pcName(m, flats()).padEnd(2) + '|-' + lines[i].join('-') + '-|').reverse().join('\n');
}
function playLick(lick) {
  stopLick(); if (P.playing) stopPlay();
  Snd.resume();
  const ctx = Snd.ctx, bus = ctx.createGain(); bus.connect(Snd.buses.master);
  const spb = 60 / state.bpm; let t = ctx.currentTime + .1;
  for (let k = 0; k < 4; k++) Snd.click(t + k * spb, k === 0, true);
  t += 4 * spb;
  let bt = t;
  for (const [rn, beats] of lick.backing) {
    const c = parseRoman(rn, state.key);
    voice(c).forEach(m => Snd.note(state.inst.chords, m, bt, beats * spb * .97, .32, bus));
    Snd.note(state.inst.bass, 36 + c.root, bt, beats * spb * .9, .6, bus);
    bt += beats * spb;
  }
  const lp = lickPositions(lick), timers = [];
  let nt = t;
  lick.notes.forEach(([s, d], k) => {
    if (s != null) {
      Snd.note(state.inst.lead, lp.midis[k], nt, d * spb * .95, .85, bus);
      timers.push(setTimeout(() => { lickCur = k; if (state.lickView) renderInstrument(); }, (nt - ctx.currentTime) * 1000));
    }
    nt += d * spb;
  });
  timers.push(setTimeout(() => { lickCur = -1; lickPlay = null; renderInstrument(); renderLickTab(); }, (Math.max(nt, bt) - ctx.currentTime) * 1000 + 150));
  lickPlay = { bus, timers };
  Snd.setCrackle(true); timers.push(setTimeout(() => { if (!P.playing) Snd.setCrackle(false); }, (Math.max(nt, bt) - ctx.currentTime) * 1000 + 150));
  if (!state.lickView) { state.lickView = true; renderInstrument(); }
  renderLickTab();
}
function stopLick() {
  if (!lickPlay) return;
  lickPlay.timers.forEach(clearTimeout);
  const bus = lickPlay.bus; bus.gain.setTargetAtTime(0, Snd.ctx.currentTime, .02); setTimeout(() => bus.disconnect(), 250);
  lickPlay = null; lickCur = -1; if (!P.playing) Snd.setCrackle(false); renderInstrument();
}
function renderLickTab() {
  const el = $('#tab-lick'); if (state.tab !== 'lick') return; el.innerHTML = '';
  const L = currentLick(), fl = flats(), lp = lickPositions(L);
  const names = L.notes.filter(([s]) => s != null).map(([s]) => pcName(state.key + s, fl)).join(' ');
  const d = new Date();
  el.append(h('div', { class: 'lick' },
    h('div', { class: 'mut' }, state.lickOffset === 0 ? `Лік дня · ${d.toLocaleDateString('uk-UA')}` : `Лік ${state.lickOffset > 0 ? '+' : ''}${state.lickOffset} від сьогоднішнього`),
    h('h3', {}, L.n, ' ', help('lick')),
    h('div', { class: 'desc' }, `${L.st} · рівень ${L.lvl} · ${SCALES[L.sc].n} від ${pcName(state.key, fl)} · акомпанемент: ${L.backing.map(([r, b]) => `${chordSym(parseRoman(r, state.key))} (${b} д.)`).join(' → ')}`),
    h('div', { class: 'desc' }, '💡 ', L.tip),
    h('div', { class: 'row wrap mt' },
      lickPlay ? h('button', { class: 'btn', onclick: stopLick }, '■ Стоп') : h('button', { class: 'btn play', onclick: () => playLick(L) }, '▶ Послухати'),
      h('button', { class: 'btn' + (state.lickView ? ' on' : ''), onclick: () => { state.lickView = !state.lickView; save(); renderInstrument(); renderLickTab(); } }, '👁 На інструменті'),
      h('button', { class: 'btn', onclick: () => { state.lickOffset--; save(); renderLickTab(); renderInstrument(); } }, '◀'),
      h('button', { class: 'btn', onclick: () => { state.lickOffset++; save(); renderLickTab(); renderInstrument(); } }, 'Інший ▶'),
      h('button', { class: 'btn', title: 'Покласти акорди ліка в послідовність, щоб імпровізувати в цьому контексті', onclick: () => {
        if (P.playing) stopPlay();
        state.scale = L.sc; state.blocks = L.backing.map(([r, b]) => { const c = parseRoman(r, state.key); return blk(c.root, c.type, b); });
        state.sel = 0; state.loop = { on: true, from: 0, to: state.blocks.length - 1 }; afterBlocksChanged(); syncControls();
      } }, '⇩ Акорди в послідовність')),
    h('div', { class: 'desc mt' }, 'Ноти: ', h('b', {}, names), ' — грається в поточному темпі після відліку в 4 долі. Тональність ліка = тональність програми (зміни її, щоб транспонувати).'),
    state.view === 'guitar' && lp.pos ? h('pre', { class: 'tab' }, lickTab(lp)) : '',
  ));
  el.append(h('h4', {}, 'Усі ліки'));
  const list = h('div', { class: 'chips' });
  LICKS.forEach((x, k) => list.append(h('button', { class: 'chip', onclick: () => {
    const base = todayLickIndex() % LICKS.length; state.lickOffset = k - base; save(); renderLickTab(); renderInstrument();
  } }, x.n, h('small', {}, `${x.st} · р.${x.lvl}`))));
  el.append(list);
}

// ---------------- Тренер ----------------
function renderTrainTab() {
  const el = $('#tab-train'); el.innerHTML = '';
  const tr = state.trainer;
  const num = (key, min, max) => h('input', { type: 'number', min, max, value: tr[key], onchange: e => { tr[key] = Math.max(min, Math.min(max, parseInt(e.target.value) || min)); save(); } });
  el.append(
    h('h4', {}, 'Тренер швидкості ', help('trainer')),
    h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: tr.on, onchange: e => { tr.on = e.target.checked; save(); } }), ' Увімкнено'),
    h('div', { class: 'row wrap mt' },
      h('label', {}, 'Додавати', num('inc', 1, 40), 'BPM'),
      h('label', {}, 'кожні', num('every', 1, 64)),
      h('select', { onchange: e => { tr.unit = e.target.value; save(); } }, opt('loops', 'повторів петлі', tr.unit === 'loops'), opt('bars', 'тактів', tr.unit === 'bars')),
      h('label', {}, 'до', num('max', 40, 300), 'BPM')),
    h('div', { class: 'desc' }, `Старт — з поточного темпу (${state.bpm} BPM). Порада: обери петлю з 1–2 блоків зі складним пасажем, почни на 60–70% від цільового темпу.`),
    h('h4', {}, `Вправи для рівня ${state.level}`),
    h('ul', { class: 'tips' }, PRACTICE[state.level].map(t => h('li', {}, t))),
    h('h4', {}, 'Ідея на сьогодні'),
    h('div', { class: 'desc' }, PRACTICE[state.level][todayLickIndex() % PRACTICE[state.level].length]),
  );
}

// ---------------- Довідка ----------------
function showHelp(key, anchor) {
  const g = GLOSSARY[key]; if (!g) return;
  const pop = $('#pop');
  pop.innerHTML = `<b>${esc(g.t)}</b>${esc(g.d)}`;
  pop.classList.remove('hidden');
  const r = anchor.getBoundingClientRect();
  const left = Math.min(window.scrollX + r.left, window.scrollX + document.documentElement.clientWidth - 380);
  pop.style.left = Math.max(8, left) + 'px'; pop.style.top = (window.scrollY + r.bottom + 6) + 'px';
}
function renderGlossary(filter = '') {
  const el = $('#glossList'); el.innerHTML = ''; const f = filter.toLowerCase();
  for (const g of Object.values(GLOSSARY)) {
    if (f && !(g.t + ' ' + g.d).toLowerCase().includes(f)) continue;
    el.append(h('div', { class: 'gl' }, h('b', {}, g.t), h('div', {}, g.d)));
  }
  el.append(h('h3', { class: 'mt' }, 'Лади і гами'));
  for (const s of Object.values(SCALES)) if (!f || (s.n + s.d).toLowerCase().includes(f))
    el.append(h('div', { class: 'gl' }, h('b', {}, s.n), h('div', {}, s.d), h('div', { class: 'mut' }, 'Де звучить: ' + s.use)));
  el.append(h('h3', { class: 'mt' }, 'Типи акордів'));
  for (const [t, c] of Object.entries(CHORD_TYPES)) if (!f || (c.n + c.d).toLowerCase().includes(f))
    el.append(h('div', { class: 'gl' }, h('b', {}, `C${t} — ${c.n}`), h('div', {}, c.d), h('div', { class: 'mut' }, 'Інтервали: ' + c.iv.map(i => CHORD_LBL[mod12(i)] === '2' && i > 12 ? '9' : (i > 12 ? TENS_LBL[mod12(i)] : CHORD_LBL[i])).join(' '))));
}

// ---------------- Тап-темп ----------------
let taps = [];
function setBpm(v) { state.bpm = Math.max(30, Math.min(300, Math.round(v))); $('#bpm').value = state.bpm; $('#bpmRange').value = state.bpm; save(); }
function tap() {
  const now = performance.now();
  if (taps.length && now - taps[taps.length - 1] > 2000) taps = [];
  taps.push(now); if (taps.length > 6) taps.shift();
  if (taps.length >= 2) setBpm(60000 / ((taps[taps.length - 1] - taps[0]) / (taps.length - 1)));
  Snd.resume(); Snd.click(Snd.ctx.currentTime, taps.length === 1, true);
  const b = $('#btnTap'); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 90);
}

// ---------------- Статичні елементи керування ----------------
function zoneOptions() {
  const s = $('#zone'); s.innerHTML = ''; s.append(opt('', 'Весь гриф'));
  const tun = state.tuning, seen = new Set();
  for (const si of [0, 1]) {
    if (si >= tun.length) continue;
    for (let f = 0; f <= 21; f++) if (mod12(tun[si] + f) === state.key) {
      const lo = Math.max(0, f - (si === 0 ? 1 : 2)), hi = Math.min(24, lo + 5), v = `${lo}-${hi}`;
      if (seen.has(v)) continue; seen.add(v);
      s.append(opt(v, `Лади ${lo}–${hi} (тоніка на ${si + 1}-й знизу струні, лад ${f})`));
    }
  }
  if (![...s.options].some(o => o.value === state.zone)) state.zone = '';
  s.value = state.zone;
}
function syncControls() {
  $$('#viewSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === state.view));
  $$('.g-only').forEach(e => e.classList.toggle('hidden', state.view !== 'guitar'));
  $$('.p-only').forEach(e => e.classList.toggle('hidden', state.view !== 'piano'));
  $('#level').value = state.level;
  $('#tuning').value = state.tuningId;
  $('#flip').checked = state.flip; $('#lefty').checked = state.lefty;
  $('#pianoRange').value = state.pianoRange; $('#labels').value = state.labels; $('#showNext').checked = state.showNext;
  zoneOptions();
  $('#key').value = state.key; $('#scale').value = state.scale; $('#scaleMode').value = state.scaleMode;
  $('#bpm').value = state.bpm; $('#bpmRange').value = state.bpm;
  $('#meter').value = state.meterId; $('#clickOn').checked = state.click.on; $('#clickSub').value = state.click.sub;
  $('#clickAccent').checked = state.click.accent; $('#countIn').checked = state.countIn; $('#loopOn').checked = state.loop.on; $('#followKey').checked = state.followKey;
  const sc = SCALES[state.scale];
  $('#scaleDesc').innerHTML = `<b>${esc(pcName(state.key, flats()))} ${esc(sc.n)}</b>: ${esc(sc.d)} <span class="mut">Де звучить: ${esc(sc.use)}. Ноти: ${sc.iv.map(i => pcName(state.key + i, flats())).join(' ')}</span>`;
  renderBeatDots(-1);
}
function renderAll() { syncControls(); renderLegend(); renderTimeline(); renderEditor(); renderInstrument(); renderNow(); renderTabs(); }

function renderTuningEditor() {
  const el = $('#tuningEditor'); el.innerHTML = '';
  el.append(h('span', { class: 'mut' }, 'Струни (від найнижчої):'));
  state.tuning.forEach((m, i) => {
    el.append(h('span', { class: 'row' },
      h('button', { class: 'btn sm', onclick: () => { state.tuning[i]--; tuningChanged(); } }, '−'),
      h('b', {}, midiName(m, flats())),
      h('button', { class: 'btn sm', onclick: () => { state.tuning[i]++; tuningChanged(); } }, '+')));
  });
  el.append(
    h('button', { class: 'btn sm', onclick: () => { state.tuning.push(state.tuning[state.tuning.length - 1] + 5); tuningChanged(); } }, '+ струна зверху'),
    h('button', { class: 'btn sm', onclick: () => { state.tuning.unshift(state.tuning[0] - 5); tuningChanged(); } }, '+ струна знизу'),
    h('button', { class: 'btn sm', onclick: () => { if (state.tuning.length > 1) { state.tuning.pop(); tuningChanged(); } } }, '− верхня'),
    h('button', { class: 'btn sm', onclick: () => { if (state.tuning.length > 1) { state.tuning.shift(); tuningChanged(); } } }, '− нижня'));
}
function tuningChanged() {
  state.tuningId = TUNINGS.find(t => t.t.join() === state.tuning.join())?.id || 'custom';
  if (state.tuningId === 'custom' && ![...$('#tuning').options].some(o => o.value === 'custom')) $('#tuning').append(opt('custom', 'Свій стрій'));
  save(); renderTuningEditor(); syncControls(); renderInstrument(); if (state.tab === 'lick') renderLickTab();
}

function initStatic() {
  LEVELS.forEach((l, i) => $('#level').append(opt(i + 1, `${l.n} — ${l.d}`)));
  TUNINGS.forEach(t => $('#tuning').append(opt(t.id, t.n)));
  if (state.tuningId === 'custom') $('#tuning').append(opt('custom', 'Свій стрій'));
  Object.keys(PIANO_RANGES).forEach(k => $('#pianoRange').append(opt(k, k.replace('-', '–') + ` (${(PIANO_RANGES[k][1] - PIANO_RANGES[k][0]) / 12} окт.)`)));
  [['notes', 'Назви нот (C D E)'], ['solfege', 'До Ре Мі'], ['chord', 'Інтервали від акорду (1 3 5 b7)'], ['key', 'Ступені тональності (1–7)']].forEach(([v, n]) => $('#labels').append(opt(v, n)));
  for (let p = 0; p < 12; p++) $('#key').append(opt(p, PC_SHARP[p] === PC_FLAT[p] ? PC_SHARP[p] : `${PC_SHARP[p]} / ${PC_FLAT[p]}`));
  for (const [g, ids] of SCALE_GROUPS) $('#scale').append(h('optgroup', { label: g }, ids.map(id => opt(id, SCALES[id].n))));
  Object.keys(METERS).forEach(k => $('#meter').append(opt(k, k)));
  [[1, 'чверті'], [2, 'вісімки'], [3, 'тріолі'], [4, 'шістнадцяті']].forEach(([v, n]) => $('#clickSub').append(opt(v, n)));

  const on = (sel, ev, fn) => $(sel).addEventListener(ev, fn);
  $$('#viewSeg button').forEach(b => b.onclick = () => { state.view = b.dataset.v; save(); syncControls(); renderInstrument(); if (state.tab === 'lick') renderLickTab(); });
  on('#level', 'change', e => { state.level = +e.target.value; save(); renderEditor(); renderTabs(); });
  on('#tuning', 'change', e => { const t = TUNINGS.find(x => x.id === e.target.value); if (t) { state.tuning = [...t.t]; state.tuningId = t.id; } save(); renderTuningEditor(); syncControls(); renderInstrument(); if (state.tab === 'lick') renderLickTab(); });
  on('#btnEditTuning', 'click', () => { $('#tuningEditor').classList.toggle('hidden'); renderTuningEditor(); });
  on('#flip', 'change', e => { state.flip = e.target.checked; save(); renderInstrument(); });
  on('#lefty', 'change', e => { state.lefty = e.target.checked; save(); renderInstrument(); });
  on('#pianoRange', 'change', e => { state.pianoRange = e.target.value; save(); renderInstrument(); });
  on('#labels', 'change', e => { state.labels = e.target.value; save(); renderInstrument(); });
  on('#showNext', 'change', e => { state.showNext = e.target.checked; save(); renderInstrument(); });
  on('#zone', 'change', e => { state.zone = e.target.value; save(); renderInstrument(); });
  on('#key', 'change', e => changeKey(+e.target.value));
  on('#followKey', 'change', e => { state.followKey = e.target.checked; save(); });
  on('#btnMic', 'click', toggleMic);
  on('#scale', 'change', e => { state.scale = e.target.value; save(); renderAll(); });
  on('#scaleMode', 'change', e => { state.scaleMode = e.target.value; save(); renderInstrument(); renderNow(); });
  on('#bpm', 'change', e => setBpm(+e.target.value || state.bpm));
  on('#bpmRange', 'input', e => setBpm(+e.target.value));
  on('#btnTap', 'click', tap);
  on('#meter', 'change', e => { state.meterId = e.target.value; state.click.sub = METERS[state.meterId].click; save(); syncControls(); renderTimeline(); renderEditor(); });
  on('#clickOn', 'change', e => { state.click.on = e.target.checked; save(); });
  on('#clickSub', 'change', e => { state.click.sub = +e.target.value; save(); });
  on('#clickAccent', 'change', e => { state.click.accent = e.target.checked; save(); });
  on('#countIn', 'change', e => { state.countIn = e.target.checked; save(); });
  on('#loopOn', 'change', e => { state.loop.on = e.target.checked; save(); renderTimeline(); renderNow(); renderInstrument(); });
  on('#loopFrom', 'change', e => { state.loop.from = +e.target.value; state.loop.on = true; save(); syncControls(); renderTimeline(); });
  on('#loopTo', 'change', e => { state.loop.to = +e.target.value; state.loop.on = true; save(); syncControls(); renderTimeline(); });
  on('#btnLoopAll', 'click', () => { state.loop = { on: true, from: 0, to: state.blocks.length - 1 }; save(); syncControls(); renderTimeline(); });
  on('#btnPlay', 'click', () => P.playing ? stopPlay() : startPlay());
  on('#btnRewind', 'click', () => { if (P.playing) stopPlay(); startPlay(state.sel); });
  on('#btnAddBlock', 'click', () => {
    const prev = blockChord(state.blocks[state.sel]);
    const s = prev ? suggestNext(prev, state.key, state.scale, state.level, flats())[0] : diatonicChords(state.key, state.scale, false)[0];
    insertBlock(s || makeChord(state.key, ''), state.blocks.length ? state.sel + 1 : 0);
  });
  on('#btnClear', 'click', () => { if (confirm('Очистити всю послідовність?')) { if (P.playing) stopPlay(); state.blocks = []; afterBlocksChanged(); } });
  on('#btnApplyText', 'click', () => applyText(false));
  on('#btnAppendText', 'click', () => applyText(true));
  on('#progText', 'keydown', e => { if (e.key === 'Enter') applyText(false); });
  $$('#tabs button').forEach(b => b.onclick = () => { state.tab = b.dataset.t; save(); renderTabs(); });
  on('#btnGlossary', 'click', () => { $('#modal').classList.remove('hidden'); renderGlossary($('#glossSearch').value); $('#glossSearch').focus(); });
  on('#btnCloseModal', 'click', () => $('#modal').classList.add('hidden'));
  on('#modal', 'click', e => { if (e.target.id === 'modal') $('#modal').classList.add('hidden'); });
  on('#glossSearch', 'input', e => renderGlossary(e.target.value));
  on('#fileImport', 'change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try { loadSnapshot(JSON.parse(await f.text())); } catch (_) { alert('Не вдалося прочитати файл'); }
    e.target.value = '';
  });
  // клік по нотах інструмента
  on('#instrument', 'pointerdown', e => {
    const g = e.target.closest('[data-m]'); if (!g) return;
    Snd.resume(); Snd.note(state.inst.lead, +g.dataset.m, Snd.ctx.currentTime + .01, .7, .85, 'lead');
    const n = g.classList.contains('nt') ? g : g.nextElementSibling;
    if (n) { n.classList.add('flash'); setTimeout(() => n.classList.remove('flash'), 250); }
  });
  // підказки «?»
  document.addEventListener('click', e => {
    const q = e.target.closest('[data-help]');
    if (q) { e.stopPropagation(); showHelp(q.dataset.help, q); return; }
    if (!e.target.closest('#pop')) $('#pop').classList.add('hidden');
  });
  document.addEventListener('keydown', e => {
    if (e.target.matches('input, select, textarea')) return;
    if (e.code === 'Space') { e.preventDefault(); P.playing ? stopPlay() : startPlay(); }
    else if (e.key === 't' || e.key === 'T' || e.key === 'е' || e.key === 'Е') tap();
    else if (e.key === 'ArrowRight' && state.blocks.length) selectBlock(Math.min(state.blocks.length - 1, state.sel + 1), true);
    else if (e.key === 'ArrowLeft' && state.blocks.length) selectBlock(Math.max(0, state.sel - 1), true);
    else if (e.key === 'Escape') { $('#modal').classList.add('hidden'); $('#pop').classList.add('hidden'); }
  });
  // GM-банк: підвантажити після першої взаємодії (браузер вимагає жесту для звуку)
  document.addEventListener('pointerdown', () => { Snd.resume(); ensureSF(); }, { once: true });
}

Mic.onNote = onMicNote; Mic.onFrame = onMicFrame;
initStatic();
renderAll();
$('#progText').value = blocksToText();
requestAnimationFrame(frame);
