// ai_assisted: true · ai_role: 合成音配方與播放 · human_curator: "@iotya" · human_reviewed: false
// 全部合成音的配方。配方是純資料：瀏覽器用 graph.js 接成 Web Audio 節點，Node 用 offline.js 算成波形。
//
// 一層 = { wave, f, g, at, a, h, d, filters, am, vib }
//   wave  sine｜triangle｜sawtooth｜square｜noise
//   f     頻率，數字或 [[秒, Hz], …]（段與段之間走指數滑音）；noise 不用
//   g     峰值；at 延後幾秒；a 線性起音、h 持平、d 指數衰減到千分之一
//   filters [{ type, f, q }]，f 同樣可以是折線；low/highpass 的 q 是 dB，bandpass 的 q 是倍率（照 Web Audio）
//   am    { hz, depth } 音量抖動；vib { hz, depth } 頻率抖動，depth 是比例
const layer = (wave, f, g, d, extra = {}) => ({ wave, f, g, at: 0, a: 0.003, h: 0, d, filters: [], ...extra });
const tone = (f, g, d, extra) => layer('sine', f, g, d, extra);
const hiss = (g, d, filters, extra) => layer('noise', null, g, d, { filters, ...extra });
const bp = (f, q = 1) => ({ type: 'bandpass', f, q });
const lp = (f, q = 0) => ({ type: 'lowpass', f, q });
const hp = (f, q = 0) => ({ type: 'highpass', f, q });
const glide = (f, ...points) => points.map(([t, k]) => [t, f * k]);
const later = (layers, at) => layers.map(l => ({ ...l, at: l.at + at }));
const louder = (layers, k) => layers.map(l => ({ ...l, g: l.g * k }));
const between = (rng, lo, hi) => lo + rng() * (hi - lo);
export const lengthOf = layers => layers.reduce((s, l) => Math.max(s, l.at + l.a + l.h + l.d), 0);

// ───────── 板鳴 ─────────
/** 正音的上滑：40 ms 滑到 1.33 倍，再 80 ms 回落到 1.2 倍。 */
const RISE = [[0, 1], [0.04, 1.33], [0.12, 1.2]];
const knock = (f, g, d = 0.07) => [tone(glide(f, [0, 1.5], [0.02, 1]), g, d, { a: 0.001 }), hiss(g * 0.5, 0.018, [bp(f * 5, 1.2)], { a: 0.001 })];

/**
 * 一聲板鳴。hz 是事件給的音高（已含音高帶、走音與每片的偏差），body 是踩踏的重量（0–1，決定底下的木頭聲）。
 * 只有正弦波會像電子嗶聲；鳥鳴的感覺來自三處：上滑、扣件擦過的氣聲跟著音高走、滑音途中極快的顫動。
 */
export function chirp({ hz, state = 'tuned', body = 0.5, rng }) {
  const f = hz * 2 ** (between(rng, -15, 15) / 1200), out = [];
  if (state === 'frost_muffled') {
    // 沒有上滑、悶、−8 dB
    const cut = [lp(1200)];
    out.push(tone(f, 0.13, 0.09, { a: 0.004, filters: cut }), tone(f / 2, 0.05, 0.07, { a: 0.004, filters: cut }), hiss(0.05, 0.04, [bp(700, 1.1)]));
  } else {
    const flat = state === 'detuned_flat', decay = flat ? 0.22 : 0.11, am = flat ? { hz: 22, depth: 0.7 } : undefined;
    const vib = { hz: between(rng, 62, 78), depth: 0.018 };
    out.push(
      tone(glide(f, ...RISE), 0.3, decay, { a: 0.004, am, vib }),
      tone(glide(f * 2, ...RISE), 0.09, decay * 0.8, { a: 0.004, am, vib }),
      hiss(0.16, 0.03, [bp(between(rng, 3300, 4600), 1.4)], { a: 0.001 }),
      hiss(0.2, decay * 0.8, [bp(glide(f, ...RISE), 9)], { a: 0.006, am }),
    );
    if (state === 'detuned_sharp') out.push(tone(glide(f * 1.06, ...RISE), 0.2, 0.12, { a: 0.004 }), layer('triangle', 6000, 0.1, 0.02, { a: 0.001 }), tone(6370, 0.05, 0.05, { a: 0.001 }));
    if (flat) for (let i = 0; i < 4; i++) out.push(hiss(0.1, 0.012, [bp(between(rng, 1400, 2600), 3)], { at: 0.05 + i * 0.045 + rng() * 0.012, a: 0.001 }));   // 喀啦聲
  }
  if (body > 0) out.push(...knock(between(rng, 165, 190), 0.24 * body));
  if (state === 'nest') {
    out.push(tone(120, 0.3, 0.09, { a: 0.002 }));
    for (let i = 0; i < 16; i++) out.push(hiss(between(rng, 0.03, 0.09), between(rng, 0.006, 0.016), [bp(between(rng, 4200, 7800), 4)], { at: 0.09 + rng() * 0.48, a: 0.001 }));
  }
  return out;
}
/** 離板的回音：同一片板，比踩下去輕 12 dB。設計書寫五成，連著走太密，再降 6 dB。 */
export const release = p => louder(chirp({ ...p, body: 0 }), 0.25);

export const stoneStep = ({ weight = 1, rng }) => [
  hiss(0.22 * weight, 0.015, [hp(2000)], { a: 0.001 }), tone(glide(90, [0, 1.3], [0.03, 1]), 0.34 * weight, 0.06, { a: 0.002 }), hiss(0.07 * weight, 0.06, [bp(between(rng, 500, 800), 1)], { at: 0.012 }),
];
export const dullStep = ({ rng }) => [...knock(between(rng, 120, 140), 0.26, 0.06)];
export const steelStep = ({ rng }) => [...stoneStep({ weight: 0.6, rng }), tone(1130, 0.05, 0.18), tone(1790, 0.03, 0.12)];
export const chipLand = ({ rng }) => [0, 0.07, 0.12].flatMap((at, i) => later([...knock(between(rng, 620, 760), 0.24 / (i + 1), 0.04)], at));
/** 連響：一串板鳴還沒停就疊上的木頭共振，聽得出「整片原野都聽到了」。 */
export const rapid = ({ rng }) => [0, 0.09, 0.18, 0.27].flatMap((at, i) => later(knock(between(rng, 230, 260) - i * 18, 0.13 - i * 0.02, 0.16), at));

// ───────── 梵鐘與風 ─────────
const PARTIALS = [[1, 0.3, 9], [2, 0.2, 6], [2.76, 0.12, 2], [3.3, 0.09, 1.7], [4.1, 0.06, 1.3], [5.4, 0.045, 0.9]];
export const bell = () => [
  ...PARTIALS.map(([k, g, d]) => tone(120 * k, g, d, { a: 0.006 })),
  tone(120.7, 0.22, 9, { a: 0.006 }), tone(240.9, 0.1, 6, { a: 0.006 }),
  hiss(0.4, 0.04, [bp(420, 1.2)], { a: 0.001 }), tone(glide(85, [0, 1.4], [0.04, 1]), 0.3, 0.12, { a: 0.001 }),
];
export const bellRope = ({ rng }) => creak({ f: 210, seconds: 0.9, g: 0.1, rng });

/** 木頭受力的吱呀：低頻鋸齒一格一格地滑，間隔忽長忽短。 */
export function creak({ f, seconds, g, rng, bend = 1.25 }) {
  const out = [];
  for (let t = 0; t < seconds; t += between(rng, 0.09, 0.2)) {
    const k = 1 + (bend - 1) * (t / seconds) + between(rng, -0.05, 0.05), d = between(rng, 0.1, 0.24);
    out.push(layer('sawtooth', [[0, f * k], [d, f * k * between(rng, 1.03, 1.12)]], g * between(rng, 0.5, 1), d, { at: t, a: 0.02, filters: [bp(f * 4.2 * k, 5)], am: { hz: between(rng, 24, 40), depth: 0.8 } }));
  }
  out.push(hiss(g * 0.35, seconds * 0.6, [bp(f * 2, 2)], { a: seconds * 0.35 }));
  return out;
}
const splinter = (rng, n, seconds, g) => Array.from({ length: n }, () => hiss(g * between(rng, 0.4, 1), between(rng, 0.012, 0.05), [bp(between(rng, 700, 3400), 2.4)], { at: rng() ** 1.6 * seconds, a: 0.001 }));
const crumbs = (rng, n, seconds, g) => Array.from({ length: n }, () => hiss(g * between(rng, 0.3, 1), between(rng, 0.008, 0.03), [bp(between(rng, 5200, 9000), 3)], { at: rng() * seconds, a: 0.001 }));
const boom = (f, g, d) => [tone(glide(f, [0, 2.1], [0.06, 1]), g, d, { a: 0.002 }), hiss(g * 0.55, 0.05, [lp(900)], { a: 0.001 })];
const whoosh = (lo, hi, g, seconds, at = 0) => hiss(g, seconds * 0.55, [bp([[0, lo], [seconds * 0.45, hi], [seconds, lo * 1.2]], 1.6)], { at, a: seconds * 0.45 });
const ring = (partials, g, d) => partials.map((f, i) => tone(f, g / (1 + i * 0.6), d / (1 + i * 0.35), { a: 0.001 }));

// ───────── 怪物 ─────────
const skitter = (rng, n, seconds, g) => Array.from({ length: n }, (_, i) => hiss(g * between(rng, 0.5, 1), 0.01, [bp(between(rng, 2600, 4400), 5)], { at: (i + rng() * 0.6) / n * seconds, a: 0.001 }));
/** 喉音：鋸齒過兩個共振峰，口型由 mouth 決定。 */
const voice = (f, g, a, d, mouth, extra = {}) => mouth.map(([hz, k, q = 6]) => layer('sawtooth', f, g * k, d, { a, filters: [bp(hz, q)], ...extra }));

export const mite = {
  alert: ({ rng }) => [...skitter(rng, 14, 0.42, 0.13), tone(120, 0.12, 0.08)],
  telegraph: ({ seconds = 0.8, rng }) => [...skitter(rng, 26, seconds, 0.11), layer('sawtooth', [[0, 300], [seconds, 720]], 0.09, 0.08, { a: seconds, filters: [bp(2400, 4)], am: { hz: 44, depth: 0.9 } })],
  attack: ({ rng }) => [0, 0.05, 0.09].flatMap(at => later([hiss(0.2, 0.014, [bp(between(rng, 1900, 2900), 4)], { a: 0.001 })], at)),
  hurt: ({ rng }) => [hiss(0.26, 0.03, [bp(1700, 2)], { a: 0.001 }), ...crumbs(rng, 5, 0.1, 0.1)],
  dead: ({ rng }) => [hiss(0.34, 0.05, [bp(1250, 1.6)], { a: 0.001 }), ...splinter(rng, 6, 0.16, 0.18), ...crumbs(rng, 10, 0.5, 0.07)],
};
export const weasel = {
  /** 停下腳步的一聲鼻息，接著兩聲短促的喉音。 */
  alert: ({ rng }) => [hiss(0.13, 0.09, [bp(1500, 1.4)], { a: 0.02 }), ...[0.15, 0.27].flatMap(at => later(voice(glide(between(rng, 330, 380), [0, 1], [0.05, 1.3]), 0.5, 0.008, 0.07, [[900, 1], [2300, 0.6]]), at))],
  ankle_snap: ({ seconds = 0.8, rng }) => [...voice([[0, 105], [seconds, 150]], 0.62, seconds * 0.7, seconds * 0.3, [[480, 1], [1300, 0.6]], { am: { hz: between(rng, 26, 32), depth: 0.75 } }), hiss(0.07, seconds * 0.4, [bp(2600, 1.2)], { a: seconds * 0.6 })],
  /** 撲躍比咬踝低、長，尾段壓著木板吱一聲，閉著眼也分得出來。 */
  pounce: ({ seconds = 1, rng }) => [...voice([[0, 82], [seconds * 0.8, 70], [seconds, 128]], 0.75, seconds * 0.8, seconds * 0.2, [[330, 1], [880, 0.75], [1900, 0.3]], { am: { hz: 21, depth: 0.8 } }), ...later(creak({ f: 170, seconds: 0.32, g: 0.12, rng }), seconds * 0.6)],
  snap: ({ rng }) => [hiss(0.34, 0.016, [bp(2100, 3)], { a: 0.001 }), ...later([hiss(0.2, 0.012, [bp(between(rng, 1500, 1800), 3)], { a: 0.001 })], 0.022), whoosh(500, 1500, 0.12, 0.14)],
  land: ({ rng }) => [...boom(95, 0.42, 0.13), ...skitter(rng, 9, 0.3, 0.16), hiss(0.1, 0.26, [bp([[0, 2600], [0.3, 1200]], 2)], { at: 0.03, a: 0.02 })],
  hurt: ({ rng }) => [...impact(rng), ...later(voice(glide(between(rng, 560, 660), [0, 1], [0.04, 1.5], [0.16, 0.8]), 0.6, 0.006, 0.17, [[1200, 1], [2700, 0.7]]), 0.02)],
  /** 牠死前的這一聲會叫來簷鴞，所以比別的都尖、都長。 */
  dead: ({ rng }) => [...impact(rng), ...voice(glide(700, [0, 1], [0.1, 1.75], [0.55, 1.4], [0.95, 0.6]), 0.75, 0.03, 0.92, [[1500, 1, 4], [3100, 0.8, 5]], { am: { hz: 17, depth: 0.45 } }), ...later(crumbs(rng, 22, 0.8, 0.07), 1.2)],
};
export const owl = {
  /** 鬆爪：門楣上一聲木裂，接著霜屑落下來。牠自己不出聲。 */
  alert: ({ rng }) => [...knock(310, 0.36, 0.09), ...later(creak({ f: 260, seconds: 0.3, g: 0.12, rng }), 0.05)],
  telegraph: ({ seconds = 1.4, rng }) => [...crumbs(rng, 40, seconds * 0.7, 0.11), hiss(0.16, 0.2, [bp([[0, 140], [seconds, 340]], 1.4)], { at: seconds * 0.3, a: seconds * 0.7 })],
  attack: ({ rng }) => [...boom(70, 0.6, 0.2), ...splinter(rng, 12, 0.22, 0.34), whoosh(180, 620, 0.3, 0.34)],
  hurt: ({ rng }) => [...impact(rng), hiss(0.24, 0.26, [bp([[0, 3400], [0.3, 1900]], 1.8)], { at: 0.03, a: 0.03 })],
  dead: ({ rng }) => [...impact(rng), hiss(0.32, 0.8, [bp([[0, 3600], [0.9, 900]], 1.6)], { a: 0.06 }), ...later(boom(60, 0.5, 0.3), 0.7), ...later(crumbs(rng, 26, 1, 0.08), 1.4)],
};
function impact(rng) { return [hiss(0.3, 0.04, [bp(between(rng, 1000, 1400), 1.2)], { a: 0.001 }), tone(glide(130, [0, 1.6], [0.04, 1]), 0.3, 0.08, { a: 0.001 })]; }

// ───────── 玩家 ─────────
export const player = {
  /** 三連斬一刀比一刀低、長。 */
  swing: ({ n = 1, rng }) => { const k = 1 - (n - 1) * 0.16, s = 0.2 + (n - 1) * 0.05; return [whoosh(700 * k, 2600 * k * between(rng, 0.94, 1.06), 0.34, s), hiss(0.06, s * 0.4, [bp(5200 * k, 3)], { at: s * 0.3, a: s * 0.2 })]; },
  skill: ({ rng }) => [whoosh(500, 3400, 0.42, 0.34), whoosh(260, 900, 0.34, 0.42, 0.05), ...later(ring([2350, 3530, 5270], 0.06, 0.5), 0.12), hiss(0.05, 0.3, [bp(between(rng, 6500, 7500), 2)], { at: 0.14, a: 0.05 })],
  hurt: ({ rng }) => [...boom(88, 0.55, 0.14), hiss(0.26, 0.05, [bp(between(rng, 700, 950), 1)], { a: 0.001 }), layer('sawtooth', [[0, 190], [0.16, 120]], 0.3, 0.13, { at: 0.02, a: 0.012, filters: [bp(620, 3)] })],
  guard: ({ rng }) => [...boom(120, 0.42, 0.1), ...ring([between(rng, 760, 800), 1210, 2040], 0.16, 0.16), hiss(0.24, 0.03, [bp(2400, 1.5)], { a: 0.001 })],
  /** 彈反：高、亮、拖尾長，跟格擋的悶響一聽就分得開。 */
  parry: () => [hiss(0.36, 0.022, [hp(3000)], { a: 0.001 }), ...ring([1870, 2805, 4110, 5630], 0.26, 0.9), tone(1878, 0.12, 0.9, { a: 0.001 })],
  sidestep: ({ rng }) => [whoosh(320, 1100, 0.24, 0.22), ...later(knock(between(rng, 130, 150), 0.18), 0.17)],
  evade: () => [whoosh(1200, 3600, 0.16, 0.18), tone([[0, 1320], [0.16, 1760]], 0.05, 0.16, { a: 0.01 })],
  potion: ({ rng }) => [...knock(900, 0.14, 0.03), ...[0.12, 0.26, 0.4].map(at => tone([[0, between(rng, 260, 300)], [0.09, 430]], 0.16, 0.05, { at, a: 0.03 })), tone(523, 0.06, 0.5, { at: 0.55, a: 0.08 }), tone(784, 0.05, 0.5, { at: 0.62, a: 0.08 })],
  crystal: () => [...ring([1318, 1976, 2637, 3951], 0.13, 1.1), hiss(0.06, 0.6, [hp(5000)], { a: 0.2 })],
  fell: ({ rng }) => [...splinter(rng, 8, 0.25, 0.3), hiss(0.4, 0.7, [bp([[0, 900], [1.4, 220]], 1.2)], { at: 0.12, a: 0.6 })],
  dead: () => [...boom(52, 0.6, 0.6), tone([[0, 220], [1.4, 104]], 0.2, 1.1, { a: 0.3 }), tone([[0, 262], [1.4, 123]], 0.12, 1.1, { a: 0.3 })],
};

// ───────── 雙仁王 ─────────
/** 鎖：短促的「喀」。開：拖長的「鏘」。第二階段唯一可靠的線索，兩者的長度差五倍。 */
export const latchLock = () => [hiss(0.75, 0.07, [bp(2500, 14)], { a: 0.001 }), hiss(0.3, 0.012, [hp(3500)], { a: 0.001 }), layer('square', 900, 0.16, 0.035, { a: 0.001, filters: [bp(900, 3)] }), tone(190, 0.3, 0.06, { a: 0.001 })];
export const latchOpen = () => [
  hiss(1.1, 0.12, [bp([[0, 3000], [0.38, 1200]], 11)], { a: 0.012, h: 0.26 }), hiss(0.5, 0.1, [bp([[0, 4500], [0.38, 1800]], 12)], { a: 0.012, h: 0.24, am: { hz: 58, depth: 0.7 } }),
  ...later(ring([1240, 1865, 2790], 0.2, 0.26), 0.36), tone(150, 0.16, 0.08, { at: 0.37, a: 0.001 }),
];
export const roarInhale = ({ seconds = 1.5 }) => [
  layer('sawtooth', [[0, 110], [seconds, 170]], 0.55, 0.05, { a: seconds, filters: [bp([[0, 600], [seconds, 1800]], 7)] }),
  tone([[0, 600], [seconds, 1800]], 0.16, 0.05, { a: seconds, vib: { hz: 7, depth: 0.012 } }),
  hiss(0.34, 0.05, [bp([[0, 600], [seconds, 1800]], 3)], { a: seconds }),
];
export const roar = () => [[400, 1, 4], [900, 0.8, 5], [2200, 0.42, 6]].flatMap(([hz, k, q]) => [
  layer('sawtooth', [[0, 78], [0.12, 70], [0.9, 58]], 0.95 * k, 0.35, { a: 0.02, h: 0.53, filters: [bp(hz, q)], am: { hz: 31, depth: 0.35 } }),
  hiss(0.55 * k, 0.35, [bp(hz, q * 0.6)], { a: 0.02, h: 0.53 }),
]).concat(tone([[0, 70], [0.9, 50]], 0.35, 0.4, { a: 0.02, h: 0.5 }));
const joints = (rng, seconds, g = 0.2) => creak({ f: 88, seconds, g, rng, bend: 1.4 });
export const boss = {
  start: ({ rng }) => [...joints(rng, 0.8, 0.26), ...later(crumbs(rng, 30, 0.7, 0.1), 0.1), ...later(knock(140, 0.4, 0.12), 0.78)],
  /** 腳步：板鳴降一個八度，底下是 60 Hz 的木頭撞擊。 */
  step: ({ hz = 740, rng }) => [...louder(chirp({ hz: hz / 2, body: 0, rng }), 0.75), ...boom(60, 0.5, 0.16), ...knock(150, 0.22, 0.1)],
  arm_sweep: ({ seconds = 0.9, rng }) => [...joints(rng, seconds, 0.24), hiss(0.14, 0.05, [bp([[0, 260], [seconds, 700]], 2)], { a: seconds })],
  /** 閉口架：鋼片一片片扣上，不是揮擊的聲音。 */
  closed_guard: ({ seconds = 0.8, rng }) => [0, 0.3, 0.52, 0.68].flatMap((k, i) => later([...ring([520 + i * 70, 1330 + i * 90], 0.14, 0.2), ...knock(170, 0.16)], k * seconds)).concat(joints(rng, seconds, 0.1)),
  return_palm: ({ seconds = 0.8 }) => [layer('sawtooth', [[0, 62], [seconds, 124]], 0.42, 0.06, { a: seconds, filters: [bp(300, 3)] }), hiss(0.2, 0.05, [bp([[0, 500], [seconds, 1500]], 3)], { a: seconds })],
  /** 踏破前搖：落點的板先叫，偏低走音三聲，一聲比一聲悶。 */
  stomp: ({ hz = 740, rng }) => [0, 1, 2].flatMap(i => later(louder(chirp({ hz: hz * 0.7 * (1 - i * 0.09), state: 'detuned_flat', body: 0.5, rng }).map(l => ({ ...l, filters: [...l.filters, lp([3400, 1700, 850][i])] })), 1.5), i * 0.2)),
  twin_stomp: ({ hz = 740, rng }) => [...boss.stomp({ hz, rng }), ...later(boss.stomp({ hz: hz * 0.84, rng }), 0.7)],
  /** 棍尾拖過木板，沿途的板連續鳴響，由遠而近。 */
  pillar_sweep: ({ seconds = 1.2, hz = 740, rng }) => [...Array.from({ length: 7 }, (_, i) => later(louder(chirp({ hz: hz * (0.72 + i * 0.05), body: 0.2, rng }), 0.35 + i * 0.13), i / 7 * seconds)).flat(), hiss(0.22, 0.08, [bp(420, 1.6)], { a: seconds, am: { hz: 19, depth: 0.7 } })],
  pillar_slam: ({ seconds = 1.5, rng }) => [...joints(rng, seconds * 0.8, 0.28), tone([[0, 48], [seconds, 92]], 0.3, 0.06, { a: seconds })],
  sweepHit: () => [whoosh(150, 780, 0.7, 0.42), whoosh(420, 1700, 0.24, 0.36, 0.03)],
  palmHit: ({ rng }) => [...boom(74, 0.75, 0.24), ...ring([410, 655, 1090], 0.18, 0.3), ...splinter(rng, 6, 0.1, 0.24)],
  stompHit: ({ rng }) => [...boom(48, 0.9, 0.42), ...splinter(rng, 10, 0.25, 0.32)],
  poleHit: ({ rng }) => [...boom(42, 0.95, 0.6), ...ring([233, 377, 611, 940], 0.2, 0.9), ...splinter(rng, 14, 0.4, 0.34)],
  veil: ({ rng }) => [hiss(0.32, 1.1, [bp([[0, 500], [1.4, 2600], [2.4, 900]], 0.9)], { a: 1.2 }), ...crumbs(rng, 40, 2, 0.08), ...later(joints(rng, 2.6, 0.13), 0.5)],
  settle: ({ rng }) => [...boom(56, 0.55, 0.22), ...later(boom(60, 0.5, 0.2), 0.16), ...later(crumbs(rng, 14, 0.5, 0.07), 0.1)],
  /** 鎖階：胸腹鋼殼扣合，三片依序。 */
  lock: () => [0, 0.11, 0.2].flatMap((at, i) => later([...ring([330 - i * 40, 700 - i * 60, 1480], 0.2, 0.34), hiss(0.34, 0.03, [bp(1800, 4)], { a: 0.001 })], at)),
  enrage: ({ rng }) => [...crumbs(rng, 60, 0.8, 0.14), ...boom(66, 0.5, 0.4), layer('sawtooth', [[0, 2700], [0.6, 3100]], 0.12, 0.5, { a: 0.3, filters: [bp(3000, 8)], am: { hz: 33, depth: 0.9 } })],
  phase: () => [...boom(46, 0.7, 0.9), ...ring([98, 196, 271, 323], 0.22, 2.4)],
  pull: ({ rng }) => [...joints(rng, 3, 0.34), ...later(splinter(rng, 40, 1.2, 0.42), 2.4), ...later(boom(40, 0.8, 0.8), 2.9), ...later(ring([311, 502, 811], 0.14, 1.6), 3)],
  /** 舞台傾斜：整片木構在受力，低、長、一格一格。 */
  tilt: ({ seconds = 4, rng }) => [...creak({ f: 58, seconds, g: 0.42, rng, bend: 0.72 }), ...creak({ f: 131, seconds: seconds * 0.9, g: 0.2, rng, bend: 1.3 }), ...later(boom(38, 0.7, 0.9), seconds - 0.2)],
  rest: ({ rng }) => [...joints(rng, 1.4, 0.16), ...crumbs(rng, 30, 1.6, 0.07)],
  defeated: ({ rng }) => [...boom(44, 0.9, 1), ...later(boom(40, 0.85, 1.1), 0.35), ...later(ring([110, 220, 304, 363], 0.24, 4), 0.4), ...later(crumbs(rng, 60, 2.4, 0.09), 0.5)],
};
export const wood = {
  break: ({ cells = 4, rng }) => [...boom(64, 0.7, 0.3), ...splinter(rng, Math.min(34, 12 + cells * 2), 0.5, 0.5), ...later(joints(rng, 0.5, 0.18), 0.08), ...later(chipLand({ rng }), 0.45)],
  rail: ({ rng }) => [hiss(0.5, 0.03, [bp(1500, 1.4)], { a: 0.001 }), ...splinter(rng, 18, 0.35, 0.45), ...boom(110, 0.42, 0.12), ...later(knock(300, 0.2), 0.42), ...later(knock(260, 0.12), 0.63)],
};
