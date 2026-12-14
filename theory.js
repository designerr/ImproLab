'use strict';
// ================= Базова теорія музики =================
const PC_SHARP = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const PC_FLAT  = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const PC_SOLFEGE = ['До','До♯','Ре','Ре♯','Мі','Фа','Фа♯','Соль','Соль♯','Ля','Ля♯','Сі'];
const LETTER_PC = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const mod12 = n => ((n % 12) + 12) % 12;
const pcName = (pc, flats) => (flats ? PC_FLAT : PC_SHARP)[mod12(pc)];
const midiName = (m, flats) => pcName(m, flats) + (Math.floor(m / 12) - 1);

function parseNote(s) {
  const m = /^([A-Ga-g])([#b♯♭]?)/.exec(s);
  if (!m) return null;
  let pc = LETTER_PC[m[1].toUpperCase()];
  if (m[2] === '#' || m[2] === '♯') pc++;
  else if (m[2] === 'b' || m[2] === '♭') pc--;
  return { pc: mod12(pc), len: m[0].length };
}

// ---------- Гами / лади ----------
// rel: на скільки півтонів від тоніки лежить «батьківський» мажор (для вибору бемолів/дієзів)
const SCALES = {
  major:     {n:'Мажор (іонійський)', iv:[0,2,4,5,7,9,11], rel:0,  d:'Основа західної музики: світлий, стабільний, «щасливий». Від нього рахують ступені I–VII.', use:'поп, фолк, кантрі, класика'},
  minor:     {n:'Натуральний мінор (еолійський)', iv:[0,2,3,5,7,8,10], rel:3, minor:true, d:'Сумний, ліричний. Ті самі ноти, що й у мажорі на 3 півтони вище (Am = C), але «дім» інший.', use:'рок, балади, метал'},
  majPent:   {n:'Мажорна пентатоніка', iv:[0,2,4,7,9], rel:0, d:'Мажор без «гострих» 4 і 7 ступенів — 5 нот, які майже неможливо зіграти фальшиво. Найкращий старт.', use:'кантрі, фолк, поп, соул'},
  minPent:   {n:'Мінорна пентатоніка', iv:[0,3,5,7,10], rel:3, minor:true, d:'Головна гама рок- і блюз-гітари. 5 нот, зручні «коробочки» на грифі.', use:'рок, блюз, фанк'},
  blues:     {n:'Блюзова гама', iv:[0,3,5,6,7,10], rel:3, minor:true, harmony:'major', blue:6, d:'Мінорна пентатоніка + «блюзова нота» b5. Працює навіть над мажорними 7-акордами блюзу — у цьому і є блюзовий звук.', use:'блюз, рок, джаз-блюз'},
  majBlues:  {n:'Мажорна блюзова', iv:[0,2,3,4,7,9], rel:0, blue:3, d:'Мажорна пентатоніка + b3, яка «сповзає» у 3. Кантрі-, соул- і госпел-звучання.', use:'кантрі, соул, госпел'},
  dorian:    {n:'Дорійський', iv:[0,2,3,5,7,9,10], rel:10, minor:true, d:'Мінор зі світлою великою сектою (6). Менш сумний, «грувовий».', use:'фанк, джаз (на m7), кельтська музика, латина'},
  phrygian:  {n:'Фригійський', iv:[0,1,3,5,7,8,10], rel:8, minor:true, d:'Мінор з пониженою 2-ю (b2): темний, «іспанський/східний» колорит.', use:'метал, фламенко'},
  lydian:    {n:'Лідійський', iv:[0,2,4,6,7,9,11], rel:7, d:'Мажор з підвищеною 4-ю (#4): мрійливий, «кінематографічний», ширяючий.', use:'саундтреки, ф’южн, на IVmaj7'},
  mixolydian:{n:'Міксолідійський', iv:[0,2,4,5,7,9,10], rel:5, d:'Мажор з малою септимою (b7): впевнений, роковий, блюзовий.', use:'рок, блюз, кантрі, на акордах «7»'},
  locrian:   {n:'Локрійський', iv:[0,1,3,5,6,8,10], rel:1, minor:true, d:'Найнестійкіший лад (зменшена квінта). Як основа пісні рідкісний, але ідеально лягає на напівзменшений акорд (ø).', use:'джаз (на ø), метал'},
  harmMinor: {n:'Гармонічний мінор', iv:[0,2,3,5,7,8,11], rel:3, minor:true, d:'Мінор з високою 7-ю: «східний» стрибок b6→7 і мажорна домінанта V7.', use:'класика, неокласичний метал, циганський джаз'},
  melMinor:  {n:'Мелодичний (джазовий) мінор', iv:[0,2,3,5,7,9,11], rel:3, minor:true, d:'Мінор з великими 6 і 7. Джазовий «чарівний» звук, з нього походять лідійська домінанта та альтерована гама.', use:'джаз, ф’южн'},
  phrygDom:  {n:'Фригійська домінанта (іспанська)', iv:[0,1,4,5,7,8,10], rel:8, d:'5-й лад гармонічного мінору: мажорна терція + b2 + b6. Фламенко, клезмер, «східний» звук; ідеальна на V7 у мінорі.', use:'фламенко, метал, на V7 у мінорі'},
  bebopDom:  {n:'Бібоп домінантова', iv:[0,2,4,5,7,9,10,11], rel:5, d:'Міксолідійський + хроматична 7. При русі вісімками ноти акорду падають на сильні долі.', use:'джаз'},
  altered:   {n:'Альтерована', iv:[0,1,3,4,6,8,10], rel:1, d:'Максимальна напруга на V7 перед розв’язанням: b9, #9, b5, #5.', use:'джаз (V7alt)'},
  wholeTone: {n:'Цілотонова', iv:[0,2,4,6,8,10], rel:0, d:'Тільки цілі тони: «казковий», без тяжіння. Для aug і 7#5.', use:'джаз, імпресіонізм'},
  dimHW:     {n:'Зменшена (півтон–тон)', iv:[0,1,3,4,6,7,9,10], rel:0, d:'Симетрична гама для 7b9: напружена, «трилерна».', use:'джаз, метал'},
  dimWH:     {n:'Зменшена (тон–півтон)', iv:[0,2,3,5,6,8,9,11], rel:0, d:'Симетрична гама для зменшених акордів (dim7).', use:'джаз, класика'},
};
const SCALE_GROUPS = [
  ['Основні', ['major','minor','majPent','minPent','blues','majBlues']],
  ['Лади (моди)', ['dorian','phrygian','lydian','mixolydian','locrian']],
  ['Мінорні варіанти', ['harmMinor','melMinor','phrygDom']],
  ['Джаз', ['bebopDom','altered','wholeTone','dimHW','dimWH']],
];
const FLAT_MAJOR_KEYS = new Set([5,10,3,8,1,6]); // F Bb Eb Ab Db Gb
function keyUsesFlats(root, scaleId) {
  const sc = SCALES[scaleId] || SCALES.major;
  return FLAT_MAJOR_KEYS.has(mod12(root + sc.rel));
}
const scalePcs = (root, id) => new Set((SCALES[id] || SCALES.major).iv.map(i => mod12(root + i)));

function identifyScale(root, pcsSet) {
  const rel = [...pcsSet].map(p => mod12(p - root)).sort((a,b)=>a-b).join(',');
  for (const [id, s] of Object.entries(SCALES)) if (s.iv.join(',') === rel) return id;
  return null;
}

// ---------- Акорди ----------
const CHORD_TYPES = {
  '':     {iv:[0,4,7], n:'мажор', d:'Мажорний тризвук: світлий і стабільний.'},
  'm':    {iv:[0,3,7], n:'мінор', d:'Мінорний тризвук: сумніший, м’якший.'},
  '5':    {iv:[0,7], n:'пауер-акорд', d:'Лише корінь і квінта — ні мажор, ні мінор. Рок і метал: над ним працюють і мажорні, і мінорні ноти.'},
  'dim':  {iv:[0,3,6], n:'зменшений', d:'Напружений, нестійкий — хоче кудись рухатися.'},
  'aug':  {iv:[0,4,8], n:'збільшений', d:'Таємничий, «підвішений». Часто прохідний.'},
  'sus2': {iv:[0,2,7], n:'sus2', d:'Терцію замінено на 2: відкритий, «повітряний».'},
  'sus4': {iv:[0,5,7], n:'sus4', d:'Терцію замінено на 4: напруга, яка хоче розв’язатися в мажор.'},
  '6':    {iv:[0,4,7,9], n:'мажорний з сектою', d:'Мажор + 6: ретро, свінг, «солодкий» звук.'},
  'm6':   {iv:[0,3,7,9], n:'мінорний з сектою', d:'Мінор з великою сектою: дорійський, циганський джаз.'},
  '7':    {iv:[0,4,7,10], n:'домінантсептакорд', d:'Мажор + мала септима: основа блюзу. Як V7 — тягне до тоніки.'},
  'maj7': {iv:[0,4,7,11], n:'великий мажорний септакорд', d:'М’який, «джазово-романтичний».'},
  'm7':   {iv:[0,3,7,10], n:'мінорний септакорд', d:'Мінор із септимою: м’який, грувовий. У джазі — ii7.'},
  'm7b5': {iv:[0,3,6,10], n:'напівзменшений (ø)', d:'ii-акорд у мінорній ii–V–i. Темний, нестійкий.'},
  'dim7': {iv:[0,3,6,9], n:'зменшений септакорд', d:'Симетричний (усі малі терції). Сильний прохідний акорд.'},
  'mMaj7':{iv:[0,3,7,11], n:'мінор з великою септимою', d:'«Шпигунський», нуарний звук.'},
  '7sus4':{iv:[0,5,7,10], n:'домінанта з sus4', d:'Домінанта з підвішеною терцією: модальний, фанк/ф’южн.'},
  'add9': {iv:[0,4,7,14], n:'мажор з ноною', d:'Мажор + 9: сучасний поп-блиск.'},
  '9':    {iv:[0,4,7,10,14], n:'домінантовий нонакорд', d:'Домінанта з 9: фанк, соул, блюз.'},
  'maj9': {iv:[0,4,7,11,14], n:'мажорний нонакорд', d:'Розкішний, «неосоул».'},
  'm9':   {iv:[0,3,7,10,14], n:'мінорний нонакорд', d:'Мінор з 9: м’який, R&B/неосоул.'},
  '7b9':  {iv:[0,4,7,10,13], n:'домінанта з b9', d:'Напружена домінанта, яка тягне в мінор.'},
  '7#9':  {iv:[0,4,7,10,15], n:'домінанта з #9', d:'«Гендріксівський» акорд: мажорна і мінорна терція одночасно.'},
  '13':   {iv:[0,4,7,10,14,21], n:'тринадцятий', d:'Багата домінанта: джаз, фанк, госпел.'},
};
const CHORD_ALIASES = {
  'M':'', 'maj':'', 'Maj':'', 'min':'m', '-':'m', 'mi':'m', 'M7':'maj7', 'Δ':'maj7', 'Δ7':'maj7', 'ma7':'maj7',
  '-7':'m7', 'min7':'m7', 'ø':'m7b5', 'ø7':'m7b5', 'm7-5':'m7b5', '°':'dim', 'o':'dim', '°7':'dim7', 'o7':'dim7',
  '+':'aug', 'sus':'sus4', '7sus':'7sus4', 'dom7':'7', 'm(maj7)':'mMaj7', 'mmaj7':'mMaj7', '2':'sus2', 'add2':'add9',
  'maj13':'maj9', 'm11':'m9', '11':'9', '7alt':'7#9',
};
function makeChord(root, type, bass) {
  const t = CHORD_TYPES[type] || CHORD_TYPES[''];
  return { root: mod12(root), type: CHORD_TYPES[type] ? type : '', iv: t.iv, bass: bass ?? null,
           pcs: [...new Set(t.iv.map(i => mod12(root + i)))] };
}
function parseChord(sym) {
  if (!sym) return null;
  sym = sym.trim().replace('♯', '#').replace('♭', 'b');
  if (!/^[A-G]/.test(sym)) return null;
  const n = parseNote(sym);
  let rest = sym.slice(n.len), bass = null;
  const sl = rest.indexOf('/');
  if (sl >= 0) { const bn = parseNote(rest.slice(sl + 1)); if (bn) bass = bn.pc; rest = rest.slice(0, sl); }
  const type = rest in CHORD_TYPES ? rest : CHORD_ALIASES[rest];
  if (type === undefined) return null;
  return makeChord(n.pc, type, bass);
}
function identifyType(rel) {
  const key = [...new Set(rel.map(mod12))].sort((a,b)=>a-b).join(',');
  for (const [t, c] of Object.entries(CHORD_TYPES))
    if ([...new Set(c.iv.map(mod12))].sort((a,b)=>a-b).join(',') === key) return t;
  return null;
}

// ---------- Римські цифри ----------
const MAJOR_STEPS = [0,2,4,5,7,9,11];
function parseRoman(tok, keyRoot) {
  const m = /^([b#♭♯]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/.exec(tok.trim());
  if (!m) return null;
  const acc = (m[1] === 'b' || m[1] === '♭') ? -1 : (m[1] ? 1 : 0);
  const num = m[2], upper = num === num.toUpperCase();
  const deg = ['I','II','III','IV','V','VI','VII'].indexOf(num.toUpperCase());
  let suf = m[3], bass = null;
  const sl = suf.indexOf('/');
  if (sl >= 0) suf = suf.slice(0, sl);
  let type = null;
  if (/^[°o]7/.test(suf)) type = 'dim7';
  else if (/^[°o]/.test(suf)) type = 'dim';
  else if (/^ø/.test(suf)) type = 'm7b5';
  else if (['5','sus2','sus4','7sus4'].includes(suf)) type = suf;
  else if (upper) type = suf in CHORD_TYPES ? suf : (CHORD_ALIASES[suf] ?? null);
  else {
    const mm = { '':'m', '7':'m7', '6':'m6', '9':'m9', 'maj7':'mMaj7', '11':'m9' };
    type = suf in mm ? mm[suf] : (('m' + suf) in CHORD_TYPES ? 'm' + suf : null);
  }
  if (type == null) return null;
  return makeChord(keyRoot + MAJOR_STEPS[deg] + acc, type, bass);
}
const ROMAN_BY_SEMI = ['I','bII','II','bIII','III','IV','#IV','V','bVI','VI','bVII','VII'];
function romanOf(c, key) {
  if (!c) return '';
  let r = ROMAN_BY_SEMI[mod12(c.root - key)];
  const minorish = c.iv.includes(3) && !c.iv.includes(4);
  if (minorish) r = r.replace(/[IV]+/, x => x.toLowerCase());
  const suf = {'':'', m:'', dim:'°', aug:'+', m7b5:'ø7', dim7:'°7', m7:'7', m6:'6', m9:'9', mMaj7:'(maj7)'}[c.type];
  return r + (suf !== undefined ? suf : c.type);
}
const DOMINANTS = new Set(['7','9','13','7b9','7#9','7sus4']);
function functionOf(c, key, minorKey) {
  if (!c) return '';
  const s = mod12(c.root - key);
  if (DOMINANTS.has(c.type) && s !== 7 && !(s === 0 && minorKey === false && false)) {
    if (s === 0) return 'тоніка-домінанта (блюз)';
    if (s === 5) return 'субдомінанта (блюзова IV7)';
    if (s === 1) return 'тритонова заміна V';
    return 'вторинна домінанта → ' + ROMAN_BY_SEMI[mod12(s + 5)];
  }
  const table = minorKey
    ? {0:'Т — тоніка, «дім»', 3:'Т — паралельний мажор', 2:'С — субдомінанта', 5:'С — субдомінанта', 7:'Д — домінанта, напруга', 8:'С — VI ступінь', 10:'VII — «рокова» домінанта', 11:'Д — вступний тон', 1:'неаполітанський акорд'}
    : {0:'Т — тоніка, «дім»', 9:'Т — заміна тоніки (паралельний мінор)', 4:'Т/Д — iii ступінь', 2:'С — субдомінанта', 5:'С — субдомінанта', 7:'Д — домінанта, напруга', 11:'Д — вступний акорд', 10:'запозичений bVII (міксолідійський)', 8:'запозичений bVI (з мінору)', 3:'запозичений bIII (з мінору)', 1:'bII — тритонова заміна / неаполітанський'};
  if (!minorKey && s === 5 && c.iv.includes(3)) return 'запозичений iv (з мінору) — ностальгія';
  return table[s] || 'хроматичний акорд';
}

// ---------- Діатонічні акорди ----------
function parentScaleId(id) {
  const s = SCALES[id] || SCALES.major;
  if (s.harmony) return s.harmony; // блюзова гама звучить над мажорною (домінантовою) гармонією
  if (s.iv.length === 7) return id;
  if (id === 'bebopDom') return 'mixolydian';
  return s.minor ? 'minor' : 'major';
}
function diatonicChords(keyRoot, scaleId, sevenths) {
  const pid = parentScaleId(scaleId);
  const iv = SCALES[pid].iv;
  if (iv.length !== 7) return [];
  return iv.map((_, d) => {
    const steps = sevenths ? [0,2,4,6] : [0,2,4];
    const tones = steps.map(k => iv[(d + k) % 7] + (d + k >= 7 ? 12 : 0));
    const type = identifyType(tones.map(t => t - iv[d])) ?? '';
    return { ...makeChord(keyRoot + iv[d], type), deg: d };
  });
}

// ---------- Ролі нот для підсвітки ----------
function computeRoles(chord, scRoot, scId) {
  const sc = SCALES[scId] || SCALES.major;
  const spcs = scalePcs(scRoot, scId);
  const cp = chord ? new Set(chord.pcs) : new Set();
  const root = chord ? chord.root : mod12(scRoot);
  const blue = sc.blue != null ? mod12(scRoot + sc.blue) : null;
  const roles = [];
  for (let pc = 0; pc < 12; pc++) {
    if (pc === root) roles.push('root');
    else if (cp.has(pc)) roles.push('chord');
    else if (spcs.has(pc)) {
      if (pc === blue) roles.push('blue');
      else if (chord && [...cp].some(c => mod12(pc - c) === 1)) roles.push('tension');
      else roles.push('scale');
    } else roles.push('out');
  }
  return roles;
}

// ---------- Автоматичний вибір гами під акорд ----------
const TYPE_SCALE = {'':'major','6':'major','add9':'major','maj7':'major','maj9':'major','sus2':'major',
  'm':'dorian','m7':'dorian','m6':'dorian','m9':'dorian','7':'mixolydian','9':'mixolydian','13':'mixolydian',
  '7sus4':'mixolydian','sus4':'mixolydian','m7b5':'locrian','dim':'dimWH','dim7':'dimWH','aug':'wholeTone',
  '7b9':'phrygDom','7#9':'altered','mMaj7':'melMinor','5':'minPent'};
function autoScaleFor(c, key, scId) {
  if (!c) return { root: key, id: scId };
  const s = SCALES[scId] || SCALES.major;
  const isMinorKey = !!s.minor;
  if (DOMINANTS.has(c.type) && mod12(c.root - key) === 7 && isMinorKey) return { root: c.root, id: 'phrygDom' };
  if (s.iv.length === 7) {
    const kp = scalePcs(key, scId);
    if (c.pcs.every(p => kp.has(p))) { const id = identifyScale(c.root, kp); if (id) return { root: c.root, id }; }
  }
  // блюзова тональність: на I7/IV7 лишаємо міксолідійський, на мінорних — дорійський
  return { root: c.root, id: TYPE_SCALE[c.type] || 'major' };
}

// ---------- Підказки наступного акорду ----------
const FUNC_OF_DEG = ['T','S','T','S','D','T','D'];
const MAJ_MOVES = {0:[3,4,5,1],1:[4,6,3],2:[5,3],3:[4,0,1],4:[0,5],5:[1,3,4],6:[0,2]};
const MIN_MOVES = {0:[3,5,6,4],1:[4],2:[5,3],3:[4,0,6],4:[0,5],5:[6,3,1],6:[2,0]};
function suggestNext(prev, key, scId, level, flats) {
  const minorKey = !!SCALES[parentScaleId(scId)].minor;
  const dia = diatonicChords(key, minorKey ? 'minor' : 'major', level >= 2);
  if (minorKey) dia[4] = { ...makeChord(key + 7, level >= 2 ? '7' : ''), deg: 4 };
  const out = [];
  const sym = c => pcName(c.root, flats) + c.type;
  const add = (c, why, tag) => { if (!out.some(o => o.root === c.root && o.type === c.type)) out.push({ ...c, why, tag }); };
  const funcText = {T:'тоніка — стійкість, «повернення додому»', S:'субдомінанта — відхід від дому, м’який рух', D:'домінанта — напруга, що тягне назад до тоніки'};
  let d = prev ? dia.findIndex(c => c.root === prev.root) : 0;
  if (prev && d < 0) {
    if (DOMINANTS.has(prev.type)) {
      const tr = mod12(prev.root + 5); const t = dia.find(c => c.root === tr);
      add(t || makeChord(tr, ''), 'Домінантсептакорд розв’язується на кварту вгору — найсильніший рух у гармонії', 'розв’язання');
    }
    add(dia[0], 'Повернення до тоніки після «чужого» акорду', 'тоніка');
  }
  if (d >= 0) {
    for (const t of (minorKey ? MIN_MOVES : MAJ_MOVES)[d]) {
      const c = dia[t];
      let why = funcText[FUNC_OF_DEG[t]];
      if (d === 4 && t === 0) why = 'Розв’язання V→I — найсильніше «повернувся додому»';
      else if (d === 4 && t === 5) why = 'Перервана каденція: замість очікуваної тоніки — її мінорний «двійник». Ефект несподіванки';
      else if (mod12(c.root - dia[d].root) === 5) why += '; корінь іде по квінтах вниз — найприродніший рух';
      add(c, why, FUNC_OF_DEG[t]);
    }
  }
  if (level >= 3) {
    const targets = minorKey ? [3,5,2] : [1,3,4,5];
    for (const t of targets.slice(0, 3)) {
      const tg = dia[t];
      add(makeChord(tg.root + 7, '7'), `V7/${romanOf(tg, key)} — вторинна домінанта: на мить робить ${sym(tg)} «тонікою», після неї грай ${sym(tg)}`, 'вторинна');
    }
    if (!minorKey) {
      add(makeChord(key + 5, level >= 2 ? 'm7' : 'm'), 'iv з мінору — запозичений акорд, ностальгійний «сум» у мажорі', 'запозичений');
      add(makeChord(key + 10, ''), 'bVII — запозичений, роковий/епічний колір (міксолідійський)', 'запозичений');
      add(makeChord(key + 8, level >= 4 ? 'maj7' : ''), 'bVI — запозичений, «кінематографічний» підйом', 'запозичений');
    } else {
      add(makeChord(key + 5, ''), 'IV мажорний — дорійський колір у мінорі (фанк, Santana-стиль)', 'запозичений');
      add(makeChord(key + 1, ''), 'bII — неаполітанський акорд, драматичний підхід до V', 'запозичений');
    }
  }
  if (level >= 4) {
    if (prev && DOMINANTS.has(prev.type)) add(makeChord(prev.root + 6, '7'), `Тритонова заміна ${sym(prev)}: ті самі опорні ноти, бас іде хроматично`, 'джаз');
    add(makeChord(key + 1, '7'), 'bII7 — тритонова заміна V7, бас спускається півтоном до тоніки', 'джаз');
    add(makeChord(key + 1, 'dim7'), '#I°7 — прохідний зменшений: веде бас хроматично від I до ii', 'джаз');
    if (prev) add(makeChord(prev.root + 7, 'm7'), `ii7 до наступного V: «ii–V у будь-що» — підготовка будь-якого акорду`, 'джаз');
  }
  return out.slice(0, 10);
}
