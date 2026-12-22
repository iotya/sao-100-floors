// 鳴板窪的數值，逐項抄自 floors/floor-088/design-spec.yaml 的 demo_v0_1.field。
// tests/world-field.test.mjs 會回頭比對 YAML 原文，兩邊不一致就失敗。
export const FIELD = Object.freeze({
  seed: 88,
  ellipse: { x: -10, y: 338, a: 84, b: 92 },
  bowl: { x: -10, y: 330 },
  cell: { x: 0.9, y: 1.8, thick: 0.2, step: 0.2 },
  stoneShare: { eastRim: 0.8, bowlCore: 0.1, frostBand: 0.25, elsewhere: 0.28 },
  regions: { eastRimX: 54, bowlCoreRho: 0.35, frostBandY: 395 },
  clusterGrid: 5.4,
  muffledShare: { frostBand: 0.55, elsewhere: 0.05 },
  safeRadius: 30,
  chain: {
    half: 0.9,
    line: [[14, 256], [40, 270], [60, 300], [64, 350], [56, 392], [30, 416], [4, 428]],
    gaps: [{ at: [62, 322], length: 5.4 }, { at: [61, 368], length: 5.4 }, { at: [42, 405], length: 7.2 }],
  },
  islands: { r: 2.7, at: [[10, 270], [0, 296], [-12, 318], [-6, 356], [2, 378], [4, 412], [-20, 331]] },   // 最後一座是二番石標旁的避難處，不在窪心走法的路上
  markers: [[28, 282], [-22, 336], [8, 398]],
  detuned: [
    [24, 276, 'detuned_sharp'], [33, 286, 'detuned_flat'], [21, 290, 'detuned_sharp'], [36, 277, 'detuned_sharp'],
    [-18, 330, 'detuned_flat'], [-28, 340, 'detuned_sharp'], [-14, 344, 'detuned_flat'], [-30, 328, 'detuned_flat'],
    [-22, 347, 'detuned_sharp'], [4, 392, 'detuned_sharp'], [14, 402, 'detuned_sharp'], [2, 405, 'detuned_sharp'],
    [15, 392, 'detuned_flat'], [9, 408, 'detuned_sharp'],
  ],
  nests: [[30, 275], [-25, 331], [-16, 339], [-9, 326], [-34, 345], [-2, 318], [-20, 312], [11, 395], [20, 352]],
  mitesPerNest: 4,
  packs: [
    // 整群依序走過 route 的點，在每一點周圍 roam 公尺內散開、停 dwell 秒。甲群經過二番石標西側，乙群經過三番石標與窪心之間
    { id: 'pack-a', size: 3, route: [[-57, 326], [-45, 334], [-44, 348]], roam: 3.5, dwell: [5, 10] },
    { id: 'pack-b', size: 3, route: [[42, 374], [29, 386], [27, 370], [38, 358]], roam: 3.5, dwell: [5, 10] },
  ],
  owl: { perch: [0, 446, 17.2] },
  wedgeCount: 12,
});

// design-spec.yaml bell.demo：一百數一響，每數 0.6 秒；響後 8 秒內鼬與鴞伏低
export const BELL = Object.freeze({ interval: 60, countSeconds: 0.6, masking: 8 });

// design-spec.yaml board_acoustics.pitch_bands.demo
export const BANDS = Object.freeze({ zLow: 0, height: 1, count: 12, cents: 30 });
export const bandOf = (y) => Math.max(0, Math.min(BANDS.count - 1, Math.floor((y - BANDS.zLow) / BANDS.height + 1e-6)));
