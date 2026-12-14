'use strict';
// ================= Жанри: «квадрати», правила, генератор =================
// Форма: такти через кому, варіанти такту через «/», два акорди в такті — через пробіл.
// Акорди — ступенями (римські цифри) відносно тональності.
const GENRES = {
  retro: {
    n: 'Ретро-радіо 40–50-х', d: 'Свінг, крунерські балади, ду-воп і регтайм — звук старого лампового радіо, як у радіостанціях постапокаліптичних ігор. Багато септакордів, «кола» вторинних домінант, мінорна субдомінанта (iv6) і прохідні зменшені акорди.',
    sound: { drum: 'swing', comp: 'charleston', bass: 'walking', scale: 'majPent', mode: 'auto', meter: '4/4', bpm: [96, 140], radio: true,
      inst: { chords: 'sf:electric_guitar_jazz', bass: 'sf:acoustic_bass', lead: 'sf:vibraphone' } },
    subs: ['iiV', 'secDom', 'passDim', 'minorIV', 'ext', 'relative', 'tritone'], split: .3,
    forms: [
      { n: 'Крунер-балада', f: 'Imaj7/I6, VI7/vi7, ii7, V7/ii7 V7, Imaj7/I6, I7, IV/IVmaj7, iv6/iv7, I6/Imaj7, VI7, ii7 V7, I6/I6 VI7', bpm: [72, 96] },
      { n: 'Ритм-ченджі (свінг)', f: 'I6 vi7, ii7 V7, I6 vi7/iii7 VI7, ii7 V7, I7, IV7 #iv°7/IV7 iv6, I6 vi7, ii7 V7' },
      { n: 'Регтайм-коло', f: 'I/I6, I/I6, VI7, VI7, II7, II7, V7, V7' },
      { n: 'Ду-воп', f: 'I, vi, IV/ii7, V7, I, vi, IV/ii7, V7', drum: 'ballad', comp: 'arp68', meter: '12/8', bpm: [60, 76] },
      { n: 'Тін-Пен-Еллі бридж', f: 'III7, III7, VI7, VI7, II7, II7, V7, V7/ii7 V7' },
      { n: 'Свінг-блюз (джамп)', f: 'I7, IV7, I7, I7/v7 I7, IV7, #iv°7/IV7, I7, VI7/I7, ii7, V7, I7 VI7, ii7 V7', bpm: [130, 170] },
      { n: '40-ві: прохідний зменшений', f: 'I6 #i°7, ii7 V7, iii7 VI7/I6 #i°7, ii7 V7' },
      { n: 'Мінорний свінг (циганський)', f: 'i6, i6, iv6, iv6/iv7, i6, V7, i6, V7', sc: 'harmMinor' },
    ],
    start: ['I6', 'Imaj7'],
    moves: {
      'I6': [['vi7', 3], ['VI7', 2], ['#i°7', 2], ['I7', 2], ['III7', 1], ['ii7', 1]],
      'Imaj7': [['vi7', 3], ['VI7', 2], ['#i°7', 2], ['I7', 2], ['IVmaj7', 1]],
      'vi7': [['ii7', 4], ['II7', 2]], 'VI7': [['ii7', 4], ['II7', 2]], 'ii7': [['V7', 6]], 'II7': [['V7', 4], ['ii7', 1]],
      'V7': [['I6', 4], ['Imaj7', 2], ['vi7', 1]], '#i°7': [['ii7', 5]], 'I7': [['IV', 3], ['IVmaj7', 2]],
      'IV': [['iv6', 4], ['I6', 2], ['#iv°7', 2]], 'IVmaj7': [['iv6', 3], ['I6', 2]], 'iv6': [['I6', 4], ['V7', 1]],
      '#iv°7': [['I6', 3]], 'III7': [['VI7', 5]],
    },
    cadences: [['ii7 V7'], ['iv6', 'ii7 V7'], ['VI7', 'ii7 V7'], ['V7']],
  },
  country: {
    n: 'Кантрі / вестерн-свінг', d: 'Кантрі 40–50-х, хонкі-тонк і вестерн-свінг: прості мажорні акорди, домінантсептакорди і «кантрі-рег» I–VI7–II7–V7.',
    sound: { drum: 'swing', comp: 'quarters', bass: 'rootfifth', scale: 'majBlues', mode: 'key', meter: '4/4', bpm: [100, 150], radio: true,
      inst: { chords: 'sf:acoustic_guitar_steel', bass: 'sf:acoustic_bass', lead: 'sf:electric_guitar_clean' } },
    subs: ['secDom', 'ext', 'minorIV', 'relative'], split: .15,
    forms: [
      { n: 'Хонкі-тонк', f: 'I, I, IV, IV, V7, V7, I, I/V7', drum: 'shuffle' },
      { n: 'Вестерн-свінг', f: 'I, I7, IV, IV/iv6, I, VI7, II7, V7' },
      { n: 'Кантрі-рег', f: 'I, VI7, II7, V7' },
      { n: 'Кантрі-вальс', f: 'I, I, IV, I, I, V7, V7, I', meter: '3/4', drum: 'waltz', comp: 'waltz', bass: 'root', bpm: [96, 130] },
      { n: 'Ковбойська балада', f: 'I, IV, I, V7, I, IV, I V7, I', drum: 'ballad', comp: 'arp', bpm: [70, 90] },
    ],
    start: ['I'],
    moves: { 'I': [['IV', 4], ['V7', 3], ['I7', 2], ['vi', 1]], 'I7': [['IV', 5]], 'IV': [['I', 4], ['V7', 2], ['iv', 1]], 'iv': [['I', 3]],
      'V7': [['I', 6]], 'vi': [['II7', 2], ['IV', 2]], 'II7': [['V7', 5]], 'VI7': [['II7', 5]] },
    cadences: [['V7'], ['IV', 'V7'], ['II7', 'V7']],
  },
  blues: {
    n: 'Блюз', d: '12- і 8-тактові форми, шафл, бугі-бас. Блюзова гама тоніки звучить на всій формі.',
    sound: { drum: 'shuffle', comp: 'shuffle', bass: 'boogie', scale: 'blues', mode: 'key', meter: '4/4', bpm: [80, 120], radio: false,
      inst: { chords: 'sf:electric_guitar_clean', bass: 'sf:electric_bass_finger', lead: 'sf:overdriven_guitar' } },
    subs: ['iiV', 'secDom', 'passDim', 'ext'], split: 0,
    forms: [
      { n: '12 тактів', f: 'I7, I7/IV7, I7, I7, IV7, IV7/#iv°7, I7, I7/VI7, V7/ii7, IV7/V7, I7/I7 IV7, V7/I7 V7' },
      { n: '8-тактовий блюз', f: 'I7, V7/I7, IV7, IV7/#iv°7, I7, V7/VI7, I7 IV7/ii7 V7, I7 V7' },
      { n: 'Мінорний блюз', f: 'i7, i7/iv7, i7, i7, iv7, iv7, i7, i7, bVI7, V7, i7/i7 bVI7, V7', sc: 'minPent', comp: 'whole', bass: 'root', bpm: [60, 80] },
      { n: 'Повільний блюз 12/8', f: 'I7, IV7, I7, I7, IV7, IV7, I7, I7, V7, IV7, I7, V7', meter: '12/8', drum: 'slowblues', comp: 'arp68', bass: 'root', bpm: [50, 66] },
    ],
  },
  jazz: {
    n: 'Джаз (стандарти)', d: 'ii–V–I, турнараунди, цикл квінт. Режим «Авто» підбирає лад під кожен акорд.',
    sound: { drum: 'swing', comp: 'charleston', bass: 'walking', scale: 'major', mode: 'auto', meter: '4/4', bpm: [110, 170], radio: false,
      inst: { chords: 'sf:electric_piano_1', bass: 'sf:acoustic_bass', lead: 'sf:alto_sax' } },
    subs: ['iiV', 'secDom', 'tritone', 'passDim', 'ext', 'relative'], split: .35,
    forms: [
      { n: 'ii–V–I', f: 'ii7, V7, Imaj7, Imaj7/vi7' },
      { n: 'Турнараунд', f: 'Imaj7 vi7, ii7 V7, iii7 VI7/Imaj7 VI7, ii7 V7' },
      { n: 'Мінорна ii–V–i', f: 'iiø7, V7, i6/i7, i6/iiø7 V7', sc: 'harmMinor' },
      { n: 'Цикл квінт', f: 'ii7, V7, Imaj7, IVmaj7, viiø7, III7, vi7, vi7/ii7 V7' },
      { n: 'Модальний вамп (дорійський)', f: 'i7, i7, i7, i7, IV7, IV7, i7, i7', sc: 'dorian', mode: 'key' },
      { n: 'Боса-джаз', f: 'Imaj7, Imaj7, II7, II7, ii7, V7, Imaj7, Imaj7/ii7 V7', drum: 'bossa', comp: 'bossa', bass: 'rootfifth' },
    ],
    start: ['Imaj7'],
    moves: {
      'Imaj7': [['vi7', 3], ['ii7', 2], ['IVmaj7', 2], ['iii7', 1], ['#i°7', 1]], 'vi7': [['ii7', 5], ['II7', 1]], 'ii7': [['V7', 6], ['bII7', 1]],
      'V7': [['Imaj7', 5], ['vi7', 1], ['iii7', 1]], 'IVmaj7': [['viiø7', 2], ['iv7', 2], ['iii7', 2]], 'iii7': [['VI7', 4], ['vi7', 1]],
      'VI7': [['ii7', 5]], 'bII7': [['Imaj7', 5]], '#i°7': [['ii7', 5]], 'viiø7': [['III7', 5]], 'III7': [['vi7', 5]],
      'iv7': [['bVII7', 4]], 'bVII7': [['Imaj7', 4]], 'II7': [['V7', 3], ['ii7', 2]],
    },
    cadences: [['ii7 V7'], ['iii7 VI7', 'ii7 V7'], ['ii7', 'V7']],
  },
  pop: {
    n: 'Поп', d: 'Чотириакордові «квадрати» сучасного попу і їх варіації.',
    sound: { drum: 'pop', comp: 'strum', bass: 'roots8', scale: 'majPent', mode: 'key', meter: '4/4', bpm: [86, 120], radio: false,
      inst: { chords: 'sf:acoustic_guitar_steel', bass: 'sf:electric_bass_finger', lead: 'sf:electric_guitar_clean' } },
    subs: ['relative', 'minorIV', 'secDom', 'ext'], split: .1,
    forms: [
      { n: '«Чотири акорди» I–V–vi–IV', f: 'I, V, vi, IV' }, { n: '50-ті I–vi–IV–V', f: 'I, vi, IV, V', drum: 'ballad', comp: 'arp' },
      { n: 'Сумний поп vi–IV–I–V', f: 'vi, IV, I, V' }, { n: 'I–IV–vi–V', f: 'I, IV, vi, V' },
      { n: '«Королівська дорога» IV–V–iii–vi', f: 'IV, V, iii, vi', bpm: [80, 100] },
      { n: 'Канон', f: 'I, V, vi, iii, IV, I, IV, V', drum: 'ballad', comp: 'arp' },
      { n: 'Мінорний поп i–VI–III–VII', f: 'i, bVI, bIII, bVII', sc: 'minPent' },
    ],
    start: ['I', 'vi', 'IV'],
    moves: { 'I': [['V', 3], ['IV', 3], ['vi', 3], ['iii', 1]], 'V': [['vi', 3], ['IV', 3], ['I', 2]], 'vi': [['IV', 4], ['V', 2], ['ii', 1], ['iii', 1]],
      'IV': [['I', 3], ['V', 4], ['vi', 1], ['ii', 1]], 'ii': [['V', 4], ['IV', 1]], 'iii': [['IV', 3], ['vi', 2]] },
    cadences: [['IV', 'V'], ['V'], ['ii', 'V'], ['IV']],
  },
  rock: {
    n: 'Рок', d: 'Мажорні й мінорні рокові ходи з «чужими» bVII, bVI, bIII.',
    sound: { drum: 'rock', comp: 'eighths', bass: 'roots8', scale: 'minPent', mode: 'key', meter: '4/4', bpm: [100, 140], radio: false,
      inst: { chords: 'sf:overdriven_guitar', bass: 'sf:electric_bass_pick', lead: 'sf:distortion_guitar' } },
    subs: ['relative', 'backdoor'], split: .1,
    forms: [
      { n: 'Міксолідійський I–bVII–IV–I', f: 'I, bVII, IV, I', sc: 'mixolydian' }, { n: 'Класичний I–IV–V–IV', f: 'I, IV, V, IV', sc: 'majPent' },
      { n: 'Епічний мінор i–bVI–bVII–i', f: 'i, bVI, bVII, i', sc: 'minor' }, { n: 'i–bVII–bVI–bVII', f: 'i, bVII, bVI, bVII', sc: 'minor' },
      { n: 'I–bIII–IV–I', f: 'I, bIII, IV, I', sc: 'blues' }, { n: 'Гімн I–V–IV–IV', f: 'I, V, IV, IV', sc: 'majPent' },
    ],
    start: ['I'],
    moves: { 'I': [['bVII', 3], ['IV', 3], ['V', 2], ['bIII', 1]], 'bVII': [['IV', 4], ['I', 2]], 'IV': [['I', 3], ['V', 2], ['bVII', 1]],
      'V': [['IV', 3], ['I', 2]], 'bIII': [['IV', 3], ['bVII', 2]] },
    cadences: [['IV'], ['bVII', 'IV'], ['V']],
  },
  folk: {
    n: 'Фолк (у т.ч. українські мотиви)', d: 'Від пісень біля багаття до кельтських і слов’янських мінорних ладів, андалузька каденція.',
    sound: { drum: 'ballad', comp: 'strum', bass: 'rootfifth', scale: 'majPent', mode: 'key', meter: '4/4', bpm: [80, 112], radio: false,
      inst: { chords: 'sf:acoustic_guitar_nylon', bass: 'sf:acoustic_bass', lead: 'sf:accordion' } },
    subs: ['relative', 'secDom'], split: .1,
    forms: [
      { n: 'Біля багаття I–IV–I–V', f: 'I, IV, I, V' }, { n: 'I–IV–V–I', f: 'I, IV, V, I' },
      { n: 'Мінорна пісня i–iv–V–i', f: 'i, iv, V, i', sc: 'harmMinor' },
      { n: 'Мінорне коло (слов’янський мотив)', f: 'i, iv, bVII, bIII, iv, V, i, V', sc: 'harmMinor' },
      { n: 'Кельтський дорійський', f: 'i, bVII, i, bVII', sc: 'dorian', meter: '6/8', drum: 'sixeight', comp: 'arp68' },
      { n: 'Андалузька каденція', f: 'i, bVII, bVI, V', sc: 'harmMinor' },
      { n: 'Вальс', f: 'I, IV, V7, I', meter: '3/4', drum: 'waltz', comp: 'waltz', bass: 'root' },
    ],
    start: ['I'],
    moves: { 'I': [['IV', 4], ['V', 4], ['vi', 1]], 'IV': [['I', 4], ['V', 3]], 'V': [['I', 5], ['IV', 1], ['vi', 1]], 'vi': [['IV', 3], ['V', 2]] },
    cadences: [['V'], ['IV', 'V']],
  },
  funk: {
    n: 'Фанк / соул', d: 'Вампи на 1–2 акорди: ритм важливіший за гармонію. Нонакорди, дорійський лад.',
    sound: { drum: 'funk', comp: 'funk', bass: 'octave', scale: 'dorian', mode: 'key', meter: '4/4', bpm: [92, 112], radio: false,
      inst: { chords: 'sf:electric_guitar_muted', bass: 'sf:slap_bass_1', lead: 'sf:electric_piano_1' } },
    subs: ['ext'], split: .2,
    forms: [
      { n: 'Дорійський вамп', f: 'i7, i7, IV7, IV7' }, { n: 'Одноакордовий (I9)', f: 'I9, I9, I9, I9', sc: 'mixolydian' },
      { n: 'i7–bVII', f: 'i7, bVII, i7, bVII' }, { n: 'Неосоул', f: 'ii9, V13, Imaj9, Imaj9', sc: 'major', mode: 'auto', drum: 'ballad', comp: 'whole' },
    ],
  },
  latin: {
    n: 'Латина / боса', d: 'Боса-нова, самба, латинський мінор.',
    sound: { drum: 'bossa', comp: 'bossa', bass: 'rootfifth', scale: 'major', mode: 'auto', meter: '4/4', bpm: [120, 140], radio: false,
      inst: { chords: 'sf:acoustic_guitar_nylon', bass: 'sf:acoustic_bass', lead: 'sf:flute' } },
    subs: ['iiV', 'secDom', 'ext'], split: .2,
    forms: [
      { n: 'Боса I–II7–ii–V', f: 'Imaj7, Imaj7, II7, II7, ii7, V7, Imaj7, Imaj7' }, { n: 'Imaj7–vi7–ii7–V7', f: 'Imaj7, vi7, ii7, V7' },
      { n: 'Латинський мінор', f: 'i, iv, V7, i', sc: 'harmMinor' }, { n: 'Монтуно i7–IV7', f: 'i7, IV7, i7, IV7', sc: 'dorian' },
    ],
  },
  reggae: {
    n: 'Реггі', d: 'Скенк на слабкі долі, бочка на третю.',
    sound: { drum: 'reggae', comp: 'skank', bass: 'root', scale: 'majPent', mode: 'key', meter: '4/4', bpm: [68, 84], radio: false,
      inst: { chords: 'sf:rock_organ', bass: 'sf:electric_bass_finger', lead: 'sf:electric_guitar_clean' } },
    subs: ['relative'], split: 0,
    forms: [{ n: 'I–IV', f: 'I, IV, I, IV' }, { n: 'I–V–vi–IV', f: 'I, V, vi, IV' }, { n: 'Мінорний i–iv', f: 'i, iv, i, iv', sc: 'minPent' }, { n: 'ii–V', f: 'ii, V, ii, V' }],
  },
  metal: {
    n: 'Метал', d: 'Пауер-акорди, фригійський і натуральний мінор.',
    sound: { drum: 'rock', comp: 'eighths', bass: 'roots8', scale: 'phrygian', mode: 'key', meter: '4/4', bpm: [120, 170], radio: false,
      inst: { chords: 'sf:distortion_guitar', bass: 'sf:electric_bass_pick', lead: 'sf:distortion_guitar' } },
    subs: [], split: .1,
    forms: [{ n: 'Фригійський риф', f: 'i5, bII5, i5, bVII5' }, { n: 'i–bVI–bVII–i', f: 'i5, bVI5, bVII5, i5', sc: 'minor' }, { n: 'i–bIII–bVII–i', f: 'i5, bIII5, bVII5, i5', sc: 'minor' }, { n: 'Гармонічний мінор', f: 'i5, bVI5, V, V', sc: 'harmMinor' }],
  },
  chip: {
    n: '8-біт / чіптюн', d: 'Мелодії ігрових приставок: прості квадрати, швидкі арпеджіо.',
    sound: { drum: 'chip', comp: 'arp', bass: 'octave', scale: 'minor', mode: 'key', meter: '4/4', bpm: [130, 160], radio: false, kit: '8bit',
      inst: { chords: 'synth:pulse', bass: 'synth:bass8', lead: 'synth:square' } },
    subs: ['relative'], split: .1,
    forms: [{ n: 'Пригода i–bVI–bIII–bVII', f: 'i, bVI, bIII, bVII' }, { n: 'Героїчний I–V–vi–IV', f: 'I, V, vi, IV', sc: 'major' }, { n: 'Підземелля i–bVII–bVI–V', f: 'i, bVII, bVI, V', sc: 'harmMinor' }, { n: 'Бос-файт i–bII', f: 'i, bII, i, bII', sc: 'phrygian' }],
  },
};

const pick = arr => arr[Math.floor(Math.random() * arr.length)];
function weighted(list) {
  const tot = list.reduce((s, [, w]) => s + w, 0); let r = Math.random() * tot;
  for (const [v, w] of list) { if ((r -= w) <= 0) return v; }
  return list[list.length - 1][0];
}
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

// Перетворення бару («ii7 V7») на блоки
function barToBlocks(bar, key, M) {
  const toks = bar.trim().split(/\s+/);
  const per = toks.length === 1 ? [M] : (M % 2 === 0 ? toks.map(() => M / toks.length) : [Math.ceil(M / 2), Math.floor(M / 2)]);
  return toks.map((t, i) => { const c = parseRoman(t, key); if (!c) throw new Error('Невідомий акорд у формі: ' + t); return { ...c, beats: per[i] || 1 }; });
}

// ---------- Генерація ----------
function generateFromForm(g, form, key) {
  const meterId = form.meter || g.sound.meter, M = meterBeats(meterId);
  const bars = form.f.split(',').map(b => pick(b.split('/')));
  return { items: bars.flatMap(b => barToBlocks(b, key, M)), meterId, form };
}
function generateFree(g, key, nBars) {
  if (!g.moves) return null;
  const meterId = g.sound.meter, M = meterBeats(meterId);
  const cad = pick(g.cadences);
  const body = Math.max(1, nBars - cad.length);
  const bars = []; let cur = pick(g.start), prev = null;
  for (let i = 0; i < body; i++) {
    if (i > 0) {
      let nx = weighted(g.moves[cur] || [[g.start[0], 1]]);
      if (nx === prev && Math.random() < .6) nx = weighted(g.moves[cur] || [[g.start[0], 1]]);
      prev = cur; cur = nx;
    }
    if (i > 0 && Math.random() < g.split && g.moves[cur]) {
      const nx = weighted(g.moves[cur]); bars.push(cur + ' ' + nx); prev = cur; cur = nx;
    } else bars.push(cur);
  }
  bars.push(...cad);
  return { items: bars.flatMap(b => barToBlocks(b, key, M)), meterId, form: { n: 'Вільний ланцюжок за правилами жанру', f: bars.join(', ') } };
}

// ---------- Замінники (правила «пікантності») ----------
const isDom = c => DOMINANTS.has(c.type);
const isMajorTri = c => c.iv.includes(4) && !c.iv.includes(10);
const rel = (c, key) => mod12(c.root - key);
const half = it => Math.max(1, Math.floor(it.beats / 2));
function splitItem(items, i, newChord, where) { // where: 'after' — друга половина такту стає newChord
  const it = items[i], a = half(it), b = it.beats - a;
  if (b < 1) return false;
  it.beats = a; const n = { ...newChord, beats: b };
  items.splice(where === 'before' ? i : i + 1, 0, n);
  if (where === 'before') { n.beats = a; it.beats = b; }
  return true;
}
const SUBS = {
  iiV: { n: 'ii–V: підготовка домінанти', lvl: 2, apply(items, i, key) {
    const it = items[i]; if (!isDom(it) || it.beats < 2) return null;
    const p = items[i - 1]; if (p && p.root === mod12(it.root + 7) && p.type.startsWith('m')) return null;
    const nx = items[i + 1], toMinor = nx && mod12(nx.root - it.root) === 5 && nx.iv.includes(3) && !nx.iv.includes(4);
    const ii = makeChord(it.root + 7, toMinor ? 'm7b5' : 'm7'); // у мінорі ii–V має напівзменшений ii
    if (!splitItem(items, i, ii, 'before')) return null;
    return `${romanOf(it, key)} розбито на ii7–V7: перед домінантою з’явився її «ii»`;
  } },
  secDom: { n: 'Вторинна домінанта', lvl: 3, apply(items, i, key) {
    const t = items[i], p = items[i - 1];
    // ціль — лише діатонічний недомінантовий акорд, щоб не нанизувати «домінанту до домінанти»
    if (!p || p.beats < 2 || rel(t, key) === 0 || isDom(p) || isDom(t) || ![2, 3, 4, 5, 7, 8, 9].includes(rel(t, key))
      || t.type.includes('dim') || t.type === 'm7b5') return null;
    const d = makeChord(t.root + 7, '7');
    if (!splitItem(items, i - 1, d, 'after')) return null;
    return `перед ${romanOf(t, key)} вставлено V7/${romanOf(t, key)} — вона «тягне» в цей акорд`;
  } },
  tritone: { n: 'Тритонова заміна', lvl: 4, apply(items, i, key) {
    const it = items[i], nx = items[i + 1];
    if (!isDom(it) || !nx || mod12(nx.root - it.root) !== 5) return null;
    const old = romanOf(it, key); Object.assign(it, makeChord(it.root + 6, '7'));
    return `${old} замінено тритоновою заміною ${romanOf(it, key)}: бас іде хроматично вниз`;
  } },
  minorIV: { n: 'Мінорна субдомінанта (iv)', lvl: 2, apply(items, i, key) {
    const it = items[i], nx = items[i + 1];
    if (rel(it, key) !== 5 || !isMajorTri(it) || !nx || rel(nx, key) !== 0) return null;
    const iv = makeChord(key + 5, 'm6');
    if (it.beats >= 2) { if (!splitItem(items, i, iv, 'after')) return null; }
    else Object.assign(it, iv);
    return 'після IV — мінорна iv6: ностальгійний «крунерський» сум перед поверненням на I';
  } },
  passDim: { n: 'Прохідний зменшений', lvl: 3, apply(items, i, key) {
    const it = items[i], nx = items[i + 1];
    if (rel(it, key) !== 0 || !nx || rel(nx, key) !== 2 || it.beats < 2) return null;
    if (!splitItem(items, i, makeChord(key + 1, 'dim7'), 'after')) return null;
    return 'між I та ii вставлено #i°7: бас піднімається хроматично';
  } },
  relative: { n: 'Заміна спорідненим акордом', lvl: 1, apply(items, i, key) {
    if (i === 0 || i === items.length - 1) return null;
    const it = items[i], r = rel(it, key);
    if (r === 0 && isMajorTri(it)) { const o = romanOf(it, key); Object.assign(it, makeChord(key + 9, it.iv.length > 3 ? 'm7' : 'm')); return `${o} → ${romanOf(it, key)}: та сама функція (тоніка), але м’якше`; }
    if (r === 5 && isMajorTri(it)) { const o = romanOf(it, key); Object.assign(it, makeChord(key + 2, it.iv.length > 3 ? 'm7' : 'm')); return `${o} → ${romanOf(it, key)}: обидва — субдомінанта`; }
    return null;
  } },
  backdoor: { n: 'Роковий bVII замість V', lvl: 2, apply(items, i, key) {
    const it = items[i]; if (rel(it, key) !== 7 || !isMajorTri(it)) return null;
    const o = romanOf(it, key); Object.assign(it, makeChord(key + 10, '')); return `${o} → bVII: м’якше, «роковіше» повернення до I`;
  } },
  ext: { n: 'Розширення акордів', lvl: 2, apply(items, i, key) {
    const it = items[i], r = rel(it, key), lvl4 = state.level >= 4; let t = null;
    if (it.type === '') t = r === 7 ? '7' : (r === 0 || r === 5) ? pick(['maj7', '6']) : null;
    else if (it.type === 'm') t = 'm7';
    else if (it.type === '7' && lvl4) t = pick(['9', '13']);
    else if (it.type === 'm7' && lvl4) t = 'm9';
    else if (it.type === 'maj7' && lvl4) t = 'maj9';
    if (!t) return null;
    const o = romanOf(it, key); Object.assign(it, makeChord(it.root, t, it.bass)); return `${o} → ${romanOf(it, key)}: багатший колір`;
  } },
};
function spice(items, g, key, level, maxChanges) {
  const allowed = (g.subs || []).filter(k => SUBS[k].lvl <= level);
  const notes = [];
  if (!allowed.length) return notes;
  for (let tries = 0; tries < 40 && notes.length < maxChanges; tries++) {
    const k = pick(allowed), i = randInt(0, items.length - 1);
    if (k === 'ext' && notes.filter(n => n.startsWith(SUBS.ext.n)).length >= 2) continue;
    const r = SUBS[k].apply(items, i, key);
    if (r) notes.push(`${SUBS[k].n}: ${r}`);
  }
  return notes;
}
function generateProgression(genreId, opts) {
  const g = GENRES[genreId], key = opts.key;
  let res = opts.mode === 'free' ? generateFree(g, key, opts.bars) : null;
  if (!res) {
    const forms = opts.formIdx != null ? [g.forms[opts.formIdx]] : g.forms;
    res = generateFromForm(g, pick(forms), key);
  }
  const notes = opts.spice ? spice(res.items, g, key, opts.level, opts.level + 1) : [];
  return { ...res, notes };
}
// Варіація поточної послідовності за правилами жанру
function varyProgression(blocks, genreId, key, level) {
  const g = GENRES[genreId];
  const items = blocks.map(b => ({ ...makeChord(b.root, b.type, b.bass), beats: b.beats }));
  const notes = spice(items, g, key, level, Math.max(2, level + 1));
  return { items, notes };
}
