// ai_assisted: true · ai_role: 怪物行為、程式化模型與動作 · human_curator: "@iotya" · human_reviewed: false
// 簷鴞的外形：翼展 3.2 m，羽色是門楣的黑漆。身體是一張連續外皮，飛羽與覆羽一片一片疊上去。
// 每根飛羽有自己的骨頭，收翅時真的一根疊一根合起來。動作在 owl-pose.js。
import * as THREE from 'three';
import { buildSkin, createMerger, createRig, createSkinned, toGeometry, linear, blend } from './skin.js';

export const PRIMARIES = 9, SECONDARIES = 10, TAIL = 7;
/** 覆羽一列一列掛在上臂、前臂、手上；同一列的三層共用一根骨頭。 */
export const COVERTS = { wing: 6, fore: 6, hand: 4 };
/** 模型座標：飛行姿勢，面向 −Z，身體中心在原點。翼在 bind 時全部攤平在 y = WING_Y。 */
const WING_Y = 0.07, SHOULDER = [0.15, WING_Y, -0.13], HUMERUS = 0.36, FOREARM = 0.46, HAND = 0.24;

function table() {
  const t = {
    root: [null, 0, 0, 0], body: ['root', 0, 0, 0], neck: ['body', 0, 0.05, -0.2], head: ['neck', 0, 0.085, -0.31],
    tuftL: ['head', -0.075, 0.2, -0.33], tuftR: ['head', 0.075, 0.2, -0.33], tail: ['body', 0, 0.01, 0.27],
    eyeL: ['head', -0.066, 0.09, -0.462], eyeR: ['head', 0.066, 0.09, -0.462],
  };
  for (const [s, k] of [['L', -1], ['R', 1]]) {
    const x = SHOULDER[0];
    t[`wing${s}`] = ['body', k * x, SHOULDER[1], SHOULDER[2]];
    t[`fore${s}`] = [`wing${s}`, k * (x + HUMERUS), WING_Y, SHOULDER[2]];
    t[`hand${s}`] = [`fore${s}`, k * (x + HUMERUS + FOREARM), WING_Y, SHOULDER[2]];
    for (let i = 0; i < SECONDARIES; i++) t[`sec${s}${i}`] = [`fore${s}`, k * (x + HUMERUS + FOREARM * (i + 0.3) / SECONDARIES), WING_Y, SHOULDER[2] + 0.02];
    for (let i = 0; i < PRIMARIES; i++) t[`pri${s}${i}`] = [`hand${s}`, k * (x + HUMERUS + FOREARM + HAND * (i + 0.5) / PRIMARIES), WING_Y, SHOULDER[2] + 0.02];
    for (const [seg, from, len] of [['wing', x, HUMERUS], ['fore', x + HUMERUS, FOREARM], ['hand', x + HUMERUS + FOREARM, HAND]]) {
      for (let i = 0; i < COVERTS[seg]; i++) t[`cov${seg}${s}${i}`] = [`${seg}${s}`, k * (from + len * (i + 0.35) / COVERTS[seg]), WING_Y, SHOULDER[2]];
    }
    t[`thigh${s}`] = ['body', k * 0.085, -0.09, 0.09];
    t[`foot${s}`] = [`thigh${s}`, k * 0.09, -0.28, 0.07];
  }
  for (let i = 0; i < TAIL; i++) t[`rect${i}`] = ['tail', (i - (TAIL - 1) / 2) * 0.022, 0.01, 0.29];
  return t;
}
const rig = createRig(table()), { indexOf: B, at } = rig;

const INK = { base: linear('#120f0d'), brown: linear('#261e18'), bar: linear('#4d4136'), pale: linear('#6f6353'), frost: linear('#cfd8de'), disc: linear('#3f352b'), beak: linear('#201c18'), eye: linear('#0b0a09'), iris: linear('#8a5218'), foot: linear('#40362c'), talon: linear('#0e0d0c') };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

function parts() {
  const seg = (bone, a, b, ra, rb, k, squash) => ({ bone: B[bone], a: Array.isArray(a) ? a : at(a), b: Array.isArray(b) ? b : at(b), ra, rb, k, squash });
  const list = [
    seg('body', [0, -0.02, -0.12], [0, 0, 0.12], 0.17, 0.14, 0.08, 1.05),
    seg('body', [0, 0, 0.12], [0, 0.005, 0.3], 0.13, 0.05, 0.08, 1.15),
    seg('neck', [0, 0.02, -0.18], [0, 0.07, -0.29], 0.15, 0.13, 0.08, 1.08),
    seg('head', [0, 0.09, -0.32], [0, 0.085, -0.36], 0.142, 0.125, 0.05, 1.18),
  ];
  for (const [s, k] of [['L', -1], ['R', 1]]) {
    const w = at(`wing${s}`), f = at(`fore${s}`), h = at(`hand${s}`);
    list.push(
      seg(`wing${s}`, [w[0] - k * 0.03, w[1], w[2]], f, 0.062, 0.036, 0.09),
      seg(`fore${s}`, f, h, 0.036, 0.026, 0.03), seg(`hand${s}`, h, [h[0] + k * HAND, h[1], h[2]], 0.026, 0.012, 0.02),
      seg(`thigh${s}`, [k * 0.08, -0.07, 0.09], `foot${s}`, 0.07, 0.024, 0.06), seg(`foot${s}`, `foot${s}`, [k * 0.09, -0.31, 0.05], 0.024, 0.024, 0.02),
    );
  }
  return list;
}

function paint(x, y, z, nx, ny, nz) {
  const speck = hash(Math.round(x * 60), Math.round(z * 60)), under = Math.max(0, -ny);
  // 胸腹有橫紋，背上近黑
  let c = blend(INK.base, INK.brown, 0.25 + speck * 0.5);
  if (under > 0.1 && z > -0.3 && Math.abs(x) < 0.2) c = blend(c, INK.bar, under * (0.5 + 0.5 * Math.sin(z * 95 + Math.abs(x) * 30)));
  // 顏盤：收聲音的一圈，外緣一道深色羽領
  if (z < -0.36) {
    const r = Math.hypot(x / 1.12, y - 0.085), side = Math.hypot(Math.abs(x) - 0.066, y - 0.088);
    if (r < 0.128) c = blend(INK.disc, INK.pale, 0.25 + 0.25 * Math.sin(Math.atan2(y - 0.088, Math.abs(x) - 0.066) * 13));
    if (side < 0.04) c = blend(c, INK.base, 1.6 - side * 32);
    if (r > 0.112) c = blend(c, INK.base, (r - 0.112) * 60);
  }
  if (y < -0.22) c = INK.foot;
  if (ny > 0.75 && z > -0.3) c = blend(c, INK.frost, (ny - 0.75) * 0.5 * speck);
  return c;
}

/** 一片羽：從 root 沿 dir 長出去，截面微拱、末端圓。dir 是水平面上的角度（0 = 朝外、π/2 = 朝後）。 */
function feather(m, { bone, root, angle, k, length, width, lift = 0, droop = 0.03, tone = 0, nu = 2, nv = 5 }) {
  const dx = Math.cos(angle) * k, dz = Math.sin(angle), px = -dz * k, pz = Math.cos(angle);
  const seed = hash(root[0] * 91, length * 53 + root[2] * 17);
  m.sheet({
    nu, nv, bone, flip: k > 0,
    point: (u, v) => {
      const a = (u - 0.5) * 2, w = width / 2 * Math.min(1, 0.35 + v * 3) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, v - 0.6) / 0.4, 2.2)));
      const across = a * w + width * 0.12 * v * v;           // 前緣窄、後緣寬
      return [root[0] + dx * length * v + px * across * k, root[1] + lift + (1 - a * a) * width * 0.1 - droop * v * v, root[2] + dz * length * v + pz * across];
    },
    paint: (u, v) => {
      const bars = Math.sin(v * length * 34 + seed * 2) > 0.35 ? 1 : 0;
      let c = blend(INK.base, INK.brown, 0.35 + tone * 0.4 + seed * 0.3);
      if (bars) c = blend(c, INK.bar, 0.42 + tone * 0.25);
      if (v > 0.93) c = blend(c, INK.pale, 0.6);
      return Math.abs(u - 0.5) < 0.1 ? blend(c, INK.base, 0.5) : c;
    },
  });
}

let shared = null;
export function owlGeometry() {
  if (shared) return shared;
  const m = createMerger().add(buildSkin({ parts: parts(), cell: [0.034, 0.03, 0.032], paint, falloff: 0.03 }));
  const back = Math.PI / 2;
  for (const [s, k] of [['L', -1], ['R', 1]]) {
    // 飛羽：bind 時一律朝正後方，攤開的角度交給骨頭
    for (let i = 0; i < SECONDARIES; i++) feather(m, { bone: B[`sec${s}${i}`], root: at(`sec${s}${i}`), angle: back, k, length: 0.4 - Math.abs(i - 4) * 0.006, width: 0.092, lift: -0.012 - i * 0.0035, tone: 0.15 });
    for (let i = 0; i < PRIMARIES; i++) feather(m, { bone: B[`pri${s}${i}`], root: at(`pri${s}${i}`), angle: back, k, length: 0.47 + Math.sin((i + 1) / PRIMARIES * Math.PI * 0.78) * 0.17, width: 0.1 - i * 0.003, lift: -0.018 - i * 0.003, tone: 0.05, nv: 6 });
    // 大覆羽、中覆羽、小覆羽三層，越靠前緣越短越高；上臂那一段最長，把翼與身體之間補滿
    for (const [seg, long] of [['wing', 1.75], ['fore', 1], ['hand', 1]]) for (let i = 0; i < COVERTS[seg]; i++) {
      const bone = B[`cov${seg}${s}${i}`], p = at(`cov${seg}${s}${i}`);
      for (const [row, len, wid, up, dz] of [[0, 0.24, 0.1, 0.012, 0.01], [1, 0.155, 0.09, 0.024, -0.006], [2, 0.09, 0.085, 0.034, -0.022]]) {
        feather(m, { bone, root: [p[0], WING_Y, p[2] + dz], angle: back, k, length: len * (row < 2 ? long : 1), width: wid, lift: up - i * 0.0012, tone: 0.3 + row * 0.2, nv: 3 });
      }
    }
    // 耳簇、眼、腳爪
    const tuft = at(`tuft${s}`);
    for (let i = 0; i < 3; i++) m.claw({ a: [tuft[0] + k * i * 0.012, tuft[1] - 0.03, tuft[2] + i * 0.01], b: [tuft[0] + k * (0.035 + i * 0.03), tuft[1] + 0.1 - i * 0.022, tuft[2] + 0.03 + i * 0.012], r: 0.018, bone: B[`tuft${s}`], color: i ? INK.base : INK.brown, rings: 3 });
    m.bead({ at: [k * 0.066, 0.09, -0.462], r: [0.026, 0.027, 0.017], bone: B[`eye${s}`], color: INK.iris, nu: 10, nv: 6 });
    m.bead({ at: [k * 0.066, 0.09, -0.467], r: [0.018, 0.019, 0.0145], bone: B[`eye${s}`], color: INK.eye, nu: 8, nv: 5 });
    for (const a of [-0.55, 0, 0.55, Math.PI]) {
      const c = at(`foot${s}`), l = a === Math.PI ? 0.06 : 0.085, tx = c[0] + Math.sin(a) * l, tz = 0.05 - Math.cos(a) * l;
      m.claw({ a: [c[0], -0.315, 0.05], b: [tx, -0.335, tz], r: 0.018, bend: [0, 0.018, 0], bone: B[`foot${s}`], color: INK.foot });
      m.claw({ a: [tx, -0.33, tz], b: [tx + Math.sin(a) * 0.03, -0.385, tz - Math.cos(a) * 0.035], r: 0.011, bend: [Math.sin(a) * 0.016, 0.006, -Math.cos(a) * 0.016], bone: B[`foot${s}`], color: INK.talon, rings: 3 });
    }
  }
  m.claw({ a: [0, 0.088, -0.465], b: [0, 0.03, -0.505], r: 0.022, bend: [0, 0.012, -0.022], bone: B.head, color: INK.beak, sides: 5, rings: 4 });
  for (let i = 0; i < TAIL; i++) feather(m, { bone: B[`rect${i}`], root: at(`rect${i}`), angle: back, k: 1, length: 0.33 - Math.abs(i - (TAIL - 1) / 2) * 0.012, width: 0.085, lift: 0.004 - Math.abs(i - (TAIL - 1) / 2) * 0.006, tone: 0.2 });
  return (shared = toGeometry(m.data));
}

/** 漆面般的微光；羽片兩面都要看得到。 */
export const owlMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.02, side: THREE.DoubleSide });
export const createOwlModel = material => createSkinned(rig, owlGeometry(), material, 2.2, [0, 0, 0]);

/** 掃過板面的影子：展翅的剪影，貼地畫一片。 */
export function owlShadowGeometry() {
  const s = new THREE.Shape(), right = [[0, -0.5], [0.12, -0.42], [0.18, -0.2], [0.55, -0.24], [1.0, -0.2], [1.38, -0.02], [1.6, 0.2], [1.42, 0.24], [1.2, 0.3], [0.8, 0.28], [0.4, 0.26], [0.16, 0.24], [0.14, 0.56], [0, 0.6]];
  right.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  for (const [x, y] of right.slice(1, -1).reverse()) s.lineTo(-x, y);
  s.closePath();
  return new THREE.ShapeGeometry(s).rotateX(Math.PI / 2);
}
