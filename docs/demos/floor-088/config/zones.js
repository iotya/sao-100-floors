// 區域 id 與全線幾何常數。數字來自 floors/floor-088/map.yaml 的 demo_v0_1，
// 一律寫成規格座標 (x 東, y 北, z 上)，只在 logic/coords.js 轉成 Three 座標。
export const ZONES = Object.freeze({
  gate: 'gate', slope: 'slope', temple: 'temple', stage: 'stage', steps: 'steps',
  field: 'field', slopeMouth: 'slope-mouth', gates: 'gates', innerStage: 'inner-stage',
});
export const ZONE_IDS = Object.freeze(Object.values(ZONES));

const rect = (x0, x1, y0, y1, z) => Object.freeze({ x0, x1, y0, y1, z });

export const PLAZA = rect(-16, 16, -8, 22, 0);

export const SLOPE = Object.freeze({
  width: 8,
  line: [[0, 22, 0], [8, 60, 4.2], [20, 100, 9], [30, 140, 14]],
  // [y, z] 折線；flights 內改成 0.2 m 一階的石階
  profile: [[22, 0], [54, 2.8], [60, 4.2], [96, 8], [104, 10], [140, 14], [142, 14.5], [150, 14.5], [152, 15]],
  flights: [{ y0: 54, y1: 60, n: 7 }, { y0: 96, y1: 104, n: 10 }, { y0: 140, y1: 142, n: 3 }, { y0: 150, y1: 152, n: 3 }],
});

export const TEMPLE = Object.freeze({
  gate: { x: 31, y: 146, z: 14.5, w: 12, d: 8, h: 11 },
  court: rect(18, 58, 152, 192, 15),
  bell: { x: 26, y: 184, z: 17, half: 4.6, stairX0: 24, stairX1: 28, stairY0: 175.4, stairs: 10 },
  hall: rect(58, 74, 156, 188, 15.6),
  hallSteps: { x0: 56.9, x1: 58, n: 3 },
  stage: rect(74, 118, 154, 190, 15.6),
  northGate: { x: 38, y: 192, z: 15, w: 4 },
  columns: { nx: 6, ny: 5, dx: 8.8, dy: 9 },
  tieLevels: [10, 4, -2],
  ledges: [8, 0, -10],
  revealPoint: [76, 172, 15.6],
  northRail: [100, 189, 15.6],
});

export const STONE_STEPS = Object.freeze({
  width: 4,
  line: [[38, 194, 15], [30, 220, 11.5], [14, 246, 8]],
  profile: [[190, 15], [194, 15], [217, 11.5], [223, 11.5], [246, 8]],
  flights: [{ y0: 194, y1: 217, n: 18 }, { y0: 223, y1: 246, n: 18 }],
  landing: { x: 30, y: 220, r: 3.6, z: 11.5 },
});

// 石階口平台比板原高約 2 m（規格的平台標高與板高公式差出來的），用一段石階接下去。
export const FIELD_ENTRY = Object.freeze({
  platform: rect(6, 22, 246, 258, 8),
  stairs: { x0: 10.8, x1: 18, y0: 258, y1: 262.8, z0: 8, z1: 5.8, n: 11 },
  rack: [18.6, 253.4, 8],
});

export const NORTH_PLATFORM = rect(-8, 8, 426, 434, 12);
export const SLOPE_MOUTH = Object.freeze({
  rect: rect(-12, 12, 434, 446, 12),
  shed: [-8, 440, 12], nightRack: [8, 438, 12], firstGate: [0, 446, 12], firstGateLintel: 5.2,
});

export const THOUSAND_GATES = Object.freeze({
  width: 3.2, spacing: 1.25, shoulder: 0.75, clearHeight: 3.6, postRadius: 0.18, filletRadius: 5,
  line: [[0, 446, 12], [-40, 482, 19], [-30, 530, 26], [36, 548, 34], [30, 592, 40], [36.75, 619, 42]],
  gap: { x: 36, y: 548, z: 34, r: 4.4 },
  crag: { x: 4, y: 545, r: 75, top: 42 },
  ambush: { x: -36, y: 506, weasels: 2, trigger: 9 },
  lampEvery: 8, litFirstMetres: 30,
});

export const LAST_GATE = Object.freeze({ rect: rect(30, 44, 618.6, 630, 42), gate: [41, 624, 42] });
export const INNER_STAGE = Object.freeze({
  rect: rect(44, 84, 604, 644, 42), beamZ: 37,
  roarer: [70, 634, 42], silent: [70, 614, 42],
  ladders: [[48, 608, 42], [48, 640, 42]],
  column: { x: 28, y: 640, z: 42, r: 8 }, tiltDeg: 8,
});
/**
 * 登層鋼柱的門與升降梯間。門朝東南，一段橋板接到最後一門前的平台。
 * 門前的局部座標：u 由門口往外、v 往門的右側（站在門內往外看的左手邊是負），原點在柱面門檻。
 */
export const LIFT = (() => {
  const c = INNER_STAGE.column, yaw = Math.atan2(10, 14), n = [Math.sin(yaw), -Math.cos(yaw)], t = [Math.cos(yaw), Math.sin(yaw)], o = [c.x + n[0] * c.r, c.y + n[1] * c.r];
  const at = (u, v = 0) => [o[0] + n[0] * u + t[0] * v, o[1] + n[1] * u + t[1] * v], edge = LAST_GATE.rect.y1;
  const lead = (v) => (edge - o[1] - t[1] * v) / n[1];   // 橋板在 v 處碰到平台北緣時的 u
  return Object.freeze({
    yaw, z: c.z, half: 1.3, bridge: 1.35, depth: 3.4, height: 4, origin: Object.freeze(o), at, lead,
    local: (x, y) => { const dx = x - o[0], dy = y - o[1]; return { u: dx * n[0] + dy * n[1], v: dx * t[0] + dy * t[1] }; },
    gate: Object.freeze([at(lead(-1.35), -1.35), at(lead(1.35), 1.35)]),
  });
})();
/** 奧舞台傾到最斜時，板面在 x 處的高度；板下的地形與立柱都以它為上限。 */
export const lowestDeck = (x) => INNER_STAGE.rect.z - Math.max(0, x - INNER_STAGE.rect.x0) * Math.tan(INNER_STAGE.tiltDeg * Math.PI / 180);
/** 板底立柱：固定的下段收在樑的最低位置之下，上段（stub）跟著板面傾。 */
export const STAGE_POSTS = Object.freeze(Array.from({ length: 25 }, (_, k) => {
  const i = k % 5, j = (k - i) / 5, x = INNER_STAGE.rect.x0 + 1.4 + i * 9.3;
  return Object.freeze({ i, j, x, y: INNER_STAGE.rect.y0 + 1.2 + j * 9.4, foot: [30, 20, -36, -36, -36][i], top: lowestDeck(x) - 1.4 });
}));

export const CLIFF_LINE = Object.freeze([
  [20, -30], [20, 22], [15, 60], [42, 100], [56, 140], [74, 154], [74, 190], [66, 200],
  [72, 250], [74, 430], [70, 560], [66, 604], [66, 660],
]);
export const WORLD_BOUNDS = Object.freeze({ x0: -110, x1: 130, y0: -30, y1: 670 });
export const CEILING_Z = 216;
export const FLOOR_89 = Object.freeze({ x: -700, y: 330, r: 770 });

export const CHECKPOINTS = Object.freeze({
  'cp-gate': { pos: [0, 3, 0], yaw: 0 },
  'cp-stage': { pos: [70, 172, 15.6], yaw: -Math.PI / 2 },
  'cp-steps': { pos: [14, 250, 8], yaw: 0 },
  'cp-slope-mouth': { pos: [0, 440, 12], yaw: 0 },
  'cp-last-gate': { pos: [36, 624, 42], yaw: -Math.PI / 2 },
});

export const PLAYER = Object.freeze({
  level: 110, hpMax: 21582, eye: 1.6, radius: 0.35,
  speed: { sneak: 1.2, walk: 2.4, run: 4.8 }, chips: 6, stepUp: 0.42, maxDrop: 0.7,
});
export const SAVE_KEY = 'sao100_f088_demo_v1';
