// ai_assisted: true · ai_role: 雙仁王的招式與節奏資料 · human_curator: "@iotya" · human_reviewed: false
// 數字取自 floors/floor-088/design-spec.yaml 的 boss_spec 與 solo_demo；規格沒寫的欄位在行尾註明。

const deep = o => { Object.values(o).forEach(v => v && typeof v === 'object' && deep(v)); return Object.freeze(o); };

export const BOSS = deep({
  hpPerBar: 32000, barsEach: 4,
  height: 6, bodyRadius: 1.25,                   // 判定用的身體半徑，規格未定
  walkSpeed: 2.2, hurrySpeed: 3.4,               // hurry 只用在交位集合與走向板緣，規格未定
  stepInterval: 1.1, turnRate: 70,
  interval: { 1: 4.5, 2: 3.8, 3: 3.2 },
  tokenGap: { 1: 1.0, 2: 0.6, 3: 0.4 },
  enrageOver: 1.0, enrageInterval: 0.65,
  keep: { open: [8, 14], closed: 5, pole: [5.5, 9] },
  stance: { raise: 0.8, hold: 4.0, cooldown: 3.0, arc: 140, turn: 30 },
  exchange: {
    every: 35, duration: 6, spin: [0.8, 4.2], veil: [1.5, 3.0], clasps: [4.35, 4.85], apart: 4.85, backGap: 1.0
  },
  pull: { duration: 8, tiltAt: 3.2, tiltOver: 4, edgeX: 82.1, z: [-634, -614], damageCap: 0.25 },
  intro: { turn: 0.8, push: 12 },
  fall: { pct: 12, climb: 8 },
  start: [{ x: 70, z: -634 }, { x: 70, z: -614 }],
  weak: { chest: 1.5, back: 1.5, blunt: 1.25, chestArc: 200, backArc: 220 }
});

// telegraph／active／recover 是秒。damage 已乘 0.55。lock 是前搖開始後多久鎖定方向。
// lunge 是出手時身體往前送的距離（規格未定）；判定的原點固定在出手前站的位置，不跟著身體前移。
export const MOVES = deep({
  open_roar: {
    telegraph: 1.5, active: 0.9, recover: 3.0, damage: 700, guardable: true, parryable: false,
    shape: { kind: 'cone', angle: 120, radius: 22 }, knock: 9, lock: 0.3
  },
  arm_sweep: {
    telegraph: 0.9, active: 0.28, recover: 1.0, damage: 3500, guardable: true, parryable: true,
    shape: { kind: 'arc', angle: 150, radius: 7.5 }, swing: 1, lunge: 1.5, lock: 0.4
  },
  return_palm: {
    telegraph: 0.8, active: 0.18, recover: 2.0, recoverHit: 0.8, damage: 5100, guardable: true, parryable: true,
    shape: { kind: 'box', length: 5, width: 3 }, lunge: 1.1, lock: 0.5
  },
  stomp_break: {
    telegraph: 1.2, active: 0.15, recover: 1.2, damage: 2600, guardable: false, parryable: false,
    shape: { kind: 'circle', radius: 4 }, breakRadius: 1.5, reach: [1.5, 2.2], lunge: 1, lock: 0
  },
  twin_stomp: {
    telegraph: 1.5, active: 0.15, recover: 1.5, damage: 3600, guardable: false, parryable: false,
    shape: { kind: 'line', width: 3.2 }, reach: [1.6, 1.6], lunge: 0.4, lock: 0
  },
  pillar_sweep: {
    telegraph: 1.2, active: 0.5, recover: 1.4, damage: 5700, guardable: true, parryable: false,
    shape: { kind: 'arc', angle: 200, radius: 11, safeInner: 2.5 }, swing: 1, lunge: 0.7, knock: 10, lock: 0.5
  },
  pillar_slam: {
    telegraph: 1.5, active: 0.18, recover: 3.0, damage: 6400, guardable: false, parryable: false,
    shape: { kind: 'line', length: 14, width: 2.4 }, lunge: 0.8, lock: 0.5
  }
});
