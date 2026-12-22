// ai_assisted: true · ai_role: 雙仁王的姿勢表與招式時間軸 · human_curator: "@iotya" · human_reviewed: false
// 角度是度，順序 [俯仰, 轉身, 側傾]：俯仰正值後仰、轉身正值向左、側傾正值倒向左邊。
// 手的位置寫在胸節點的座標裡（肩在 (±1.22, 0.6, 0)，-Z 是正面）；e 是手肘的方向，f 是指尖方向，n 是掌心方向，g 是握拳程度。
// 腳不在這裡：腳由 gait 決定，姿勢只管骨盆、跪不跪。
import { Vector3 } from 'three';
import { blendHand } from './guardian-rig.js';
import { MOVES, BOSS } from './moves.js';

const SH = { L: [-1.22, 0.6, 0], R: [1.22, 0.6, 0] };
const H = (p, e, n, g = 0, f = null, bend = 1) => ({ p, e, n, g, f, bend });
const P = o => ({
  pelvis: { x: 0, y: 0, z: 0, r: [0, 0, 0], ...o.pelvis }, spine1: o.spine1 ?? [0, 0, 0], spine2: o.spine2 ?? [0, 0, 0], neck: o.neck ?? [0, 0, 0], head: o.head ?? [0, 0, 0],
  jaw: o.jaw ?? 0, clasp: o.clasp ?? 1, chest: o.chest ?? 0, ribs: o.ribs ?? 0, reed: o.reed ?? 0, look: o.look ?? 1,
  handL: o.handL, handR: o.handR, pole: o.pole ?? null, hold: o.pole ? o.hold ?? 1 : 0, leftGrip: o.leftGrip ?? 1, flip: o.flip ?? 1,
  heel: { L: 0, R: 0, ...o.heel }, knee: { L: 0, R: 0, ...o.knee }
});
// 左右鏡射：踏破用左腳或右腳都要成立。
const flipV = ([x, y, z]) => [-x, y, z], flipR = ([a, b, c]) => [a, -b, -c];
const flipH = h => h && { ...h, p: flipV(h.p), e: flipV(h.e), n: flipV(h.n), f: h.f && flipV(h.f) };
const mirror = p => ({
  ...p, pelvis: { ...p.pelvis, x: -p.pelvis.x, r: flipR(p.pelvis.r) }, spine1: flipR(p.spine1), spine2: flipR(p.spine2), neck: flipR(p.neck), head: flipR(p.head),
  handL: flipH(p.handR), handR: flipH(p.handL), heel: { L: p.heel.R, R: p.heel.L }, knee: { L: p.knee.R, R: p.knee.L }
});

const OPEN = { jaw: 28, clasp: 0 }, SHUT = { jaw: 0, clasp: 1 };
const fist = 1;

export const POSES = {
  // 開口站姿：腰扭向左、髖送向右；右拳高舉在頭側，左掌向下張開。
  open: P({
    ...OPEN, pelvis: { x: 0.25, y: -0.06, r: [0, -9, -5] }, spine1: [0, 13, 8], spine2: [3, 12, 6], head: [0, 0, -7],
    handR: H([1.98, 1.72, -0.30], [1, 0.05, 0.25], [-0.5, 0.1, -0.9], fist), handL: H([-2.15, -1.02, -0.72], [-0.7, 0.1, 0.8], [0.15, -1, -0.1], 0, [-0.55, -0.1, -0.85])
  }),
  // 閉口站姿：反向扭腰；右掌在髖高往前推，左拳收在胸前。
  closed: P({
    ...SHUT, pelvis: { x: -0.24, y: -0.08, r: [0, 9, 5] }, spine1: [0, -13, -8], spine2: [3, -12, -6], head: [-3, 0, 7],
    handR: H([1.72, -1.28, -1.05], [0.9, 0.1, 0.8], [0.05, -0.35, -1], 0.05, [0.25, 0.9, -0.35]), handL: H([-0.72, 0.08, -1.22], [-1, -0.25, 0.1], [0.35, -0.2, 1], fist)
  }),
  roarIn: P({
    ...OPEN, jaw: 40, chest: 1, ribs: 1, reed: 1, pelvis: { y: -0.12, z: 0.10, r: [3, 0, 0] }, spine1: [7, 0, 0], spine2: [9, 0, 0], neck: [6, 0, 0], head: [6, 0, 0],
    handR: H([2.55, -0.55, 0.85], [0.4, 0.2, 1], [0.4, 0, -1], 0.35), handL: H([-2.55, -0.55, 0.85], [-0.4, 0.2, 1], [-0.4, 0, -1], 0.35)
  }),
  roarOut: P({
    ...OPEN, jaw: 42, chest: 1, ribs: 1, reed: 0.5, pelvis: { y: -0.32, z: -0.32, r: [-8, 0, 0] }, spine1: [-12, 0, 0], spine2: [-10, 0, 0], neck: [6, 0, 0], head: [16, 0, 0],
    handR: H([1.95, -1.30, -0.85], [1, 0.3, 0.5], [-0.5, -0.4, 0.6], fist), handL: H([-1.95, -1.30, -0.85], [-1, 0.3, 0.5], [0.5, -0.4, 0.6], fist)
  }),
  roarSpent: P({
    ...OPEN, jaw: 22, chest: 1, ribs: 1, pelvis: { y: -0.30, z: -0.10, r: [-6, 0, 0] }, spine1: [-14, 0, 0], spine2: [-12, 0, 0], neck: [-10, 0, 0], head: [-14, 0, 0], look: 0.25,
    handR: H([1.62, -1.62, -0.55], [0.9, 0, 0.7], [-1, 0, 0.1], 0.3), handL: H([-1.62, -1.62, -0.55], [-0.9, 0, 0.7], [1, 0, 0.1], 0.3)
  }),
  // 橫臂掃：蓄力時右肩拉到身後；掃的時候整個上身壓低，手臂才掃得到人的高度。
  sweepWind: P({
    ...OPEN, pelvis: { x: 0.18, y: -0.22, z: 0.10, r: [0, -20, 0] }, spine1: [-4, -24, 0], spine2: [0, -24, -4], look: 0.9,
    handR: H([2.75, -0.45, 1.05], [0.6, 0.5, 0.6], [-0.2, 0, -1], 0.1), handL: H([-1.25, -0.30, -1.55], [-1, -0.3, 0], [0.2, -0.8, -0.5], 0.4)
  }),
  sweepMid: P({
    ...OPEN, jaw: 34, pelvis: { y: -0.52, z: -0.22, r: [-14, 4, 0] }, spine1: [-20, 6, 2], spine2: [-16, 8, 4], head: [20, 0, 0], look: 0.6,
    handR: H([2.30, -1.02, -1.45], [0.6, 0.8, 0.5], [-0.9, 0, 0], 0.05), handL: H([-2.25, -0.10, 0.50], [-0.6, -0.4, 0.6], [0.3, -1, 0], 0.3)
  }),
  sweepEnd: P({
    ...OPEN, pelvis: { x: -0.12, y: -0.46, z: -0.18, r: [-10, 24, 0] }, spine1: [-14, 24, 2], spine2: [-10, 22, 4], head: [14, 0, 0], look: 0.4,
    handR: H([0.72, -0.98, -2.05], [0.9, 0.5, -0.1], [-1, 0, 0.3], 0.1), handL: H([-2.25, -0.40, 0.80], [-0.6, -0.4, 0.6], [0.3, -1, 0], 0.3)
  }),
  // 閉口架：雙臂交叉，左前臂在外；沉肩、屈膝。
  guard: P({
    ...SHUT, pelvis: { y: -0.40, z: 0.06, r: [-3, 0, 0] }, spine1: [-5, 0, 0], spine2: [-4, 0, 0], head: [4, 0, 0],
    handR: H([-0.30, 0.80, -1.10], [0.9, -1, -0.1], [-0.25, 0, 1], fist), handL: H([0.24, 0.72, -1.82], [-0.9, -1, -0.3], [0.25, 0, 1], fist)
  }),
  // 收臂的中間點：左臂先往外讓，右臂才從裡面穿過去，兩條前臂不會互撞。
  guardIn: P({
    ...SHUT, pelvis: { y: -0.24, z: 0.04, r: [-1, 0, 0] }, spine1: [-2, -4, 0], spine2: [-1, -4, 0],
    handR: H([1.35, 0.10, -1.35], [0.9, -0.9, 0], [-0.4, 0, 0.8], 0.7), handL: H([-0.72, 0.62, -1.95], [-0.9, -0.9, -0.2], [0.3, 0, 1], fist)
  }),
  palmFling: P({
    ...SHUT, pelvis: { y: -0.36, z: 0.14, r: [2, 0, 0] }, spine1: [4, -6, 0], spine2: [6, -8, 0],
    handR: H([2.25, 0.72, -1.05], [0.8, -0.8, 0.4], [0.2, 0, -1], 0, [0.4, 0.9, 0]), handL: H([-2.25, 0.62, -1.05], [-0.8, -0.8, 0.4], [-0.2, 0, -1], 0, [-0.4, 0.9, 0])
  }),
  palmCock: P({
    ...SHUT, pelvis: { x: 0.14, y: -0.42, z: 0.18, r: [0, -22, 0] }, spine1: [0, -20, 0], spine2: [2, -16, 0], look: 1,
    handR: H([2.02, -0.32, -0.30], [0.6, -0.2, 1], [-0.1, 0, -1], 0, [0.1, 1, 0]), handL: H([-1.45, 0.10, -1.60], [-1, -0.4, 0], [0, -0.3, -1], 0.1, [-0.2, 0.9, -0.2])
  }),
  palmHit: P({
    ...SHUT, pelvis: { y: -0.62, z: -0.38, r: [-12, 16, 0] }, spine1: [-16, 14, 0], spine2: [-12, 14, 0], neck: [6, 0, 0], head: [16, 0, 0], look: 0.6,
    handR: H([1.05, -0.78, -2.00], [0.9, 0.3, 0.2], [0, -0.15, -1], 0, [0.1, 1, -0.1]), handL: H([-2.05, -0.35, 0.95], [-0.7, 0.1, 0.9], [0, -0.4, 1], fist)
  }),
  // 返掌落空：被自己的力道拖得前傾，整片背露出來。
  palmSpent: P({
    ...SHUT, pelvis: { y: -0.66, z: -0.42, r: [-22, 10, 0] }, spine1: [-24, 8, 4], spine2: [-18, 6, 4], neck: [-4, 0, 0], head: [-2, 0, 0], look: 0.15,
    handR: H([1.75, -1.22, -1.15], [0.9, 0, 0.4], [-0.6, -0.4, 0.5], 0.2), handL: H([-1.95, -1.05, -0.45], [-0.9, 0.2, 0.6], [0.6, -0.4, 0.4], 0.3)
  }),
  // 踏擊（寫右腳抬起的版本，左腳鏡射）。
  stompUp: P({
    ...SHUT, pelvis: { x: -0.46, y: -0.10, z: 0.10, r: [6, 4, 6] }, spine1: [2, -4, -6], spine2: [4, -4, -4], head: [-10, 0, 0],
    handR: H([2.35, 0.62, -0.75], [0.5, -0.9, 0.5], [0.2, -0.6, -1], 0, [0.8, 0.5, -0.2]), handL: H([-2.30, 0.95, -0.65], [-0.5, -0.9, 0.5], [-0.2, -0.6, -1], 0, [-0.7, 0.7, -0.2])
  }),
  stompHit: P({
    ...SHUT, pelvis: { x: 0.14, y: -0.62, z: -0.22, r: [-12, -4, -2] }, spine1: [-12, 2, 0], spine2: [-10, 2, 0], head: [10, 0, 0], look: 0.7,
    handR: H([2.05, -0.95, -0.95], [0.9, 0.4, 0.4], [0, -1, 0], 0.5), handL: H([-2.10, -0.75, 0.55], [-0.9, 0.2, 0.7], [0, -1, 0], 0.5)
  }),
  exchange: P({
    ...SHUT, pelvis: { y: -0.16, z: 0.02, r: [2, 0, 0] }, spine1: [2, 0, 0], spine2: [3, 0, 0], look: 0.2,
    handR: H([1.98, -1.10, -0.95], [1, 0, 0.6], [-0.2, -0.3, -1], 0.1, [0.4, 0.8, -0.4]), handL: H([-1.98, -1.10, -0.95], [-1, 0, 0.6], [0.2, -0.3, -1], 0.1, [-0.4, 0.8, -0.4])
  }),
  // 拔柱：跪、抱、拔。棍的 az 是水平方位（左正），el 是仰角；-90 就是棍頭朝下插在板緣外。
  pullReach: P({
    ...SHUT, pelvis: { y: -1.18, z: -0.30, r: [-26, 0, 0] }, spine1: [-20, 0, 0], spine2: [-14, 0, 0], neck: [8, 0, 0], head: [14, 0, 0], look: 0, heel: { R: 38 }, knee: { R: 0.9 },
    pole: { g: [0, 1.15, -2.36], az: 0, el: -90 }, hold: 0,
    handR: H([1.45, -0.75, -1.70], [1, 0.3, 0.2], [-0.8, 0, -0.4], 0.1), handL: H([-1.45, -0.55, -1.70], [-1, 0.3, 0.2], [0.8, 0, -0.4], 0.1)
  }),
  pullStrain: P({
    ...SHUT, pelvis: { y: -1.06, z: -0.16, r: [-18, 0, 0] }, spine1: [-12, 0, 0], spine2: [-8, 0, 0], neck: [4, 0, 0], head: [8, 0, 0], look: 0, heel: { R: 38 }, knee: { R: 0.9 },
    pole: { g: [0, 1.32, -2.34], az: 0, el: -90 },
    handR: H([1.45, -0.75, -1.70], [1, 0.3, 0.2], [-0.8, 0, -0.4], 0.4), handL: H([-1.45, -0.55, -1.70], [-1, 0.3, 0.2], [0.8, 0, -0.4], 0.4)
  }),
  pullRise: P({
    ...SHUT, pelvis: { y: -0.22, z: 0.02, r: [4, 0, 0] }, spine1: [4, 0, 0], spine2: [4, 0, 0], look: 0,
    pole: { g: [0.35, 3.15, -1.95], az: 0, el: -62 },
    handR: H([1.45, -0.75, -1.70], [1, 0.3, 0.2], [-0.8, 0, -0.4], 0.4), handL: H([-1.45, -0.55, -1.70], [-1, 0.3, 0.2], [0.8, 0, -0.4], 0.4)
  }),
  // 持棍：棍斜過身前指向左上方。
  pole: P({
    ...SHUT, pelvis: { x: 0.10, y: -0.18, r: [0, -8, 0] }, spine1: [0, -8, 0], spine2: [2, -6, 0],
    pole: { g: [0.55, 3.20, -1.85], az: 34, el: 34 },
    handR: H([1.6, -0.6, -1.4], [1, -0.4, 0.2], [0, 0, -1], 0.5), handL: H([-0.6, -1.2, -1.4], [-1, 0, 0.3], [0, 0, -1], 0.5)
  }),
  poleDrag: P({
    ...SHUT, pelvis: { x: 0.12, y: -0.34, z: 0.05, r: [-4, -26, 0] }, spine1: [-6, -22, 0], spine2: [-4, -20, 0], look: 0.9,
    pole: { g: [1.50, 2.42, 0.0], az: -118, el: -16 },
    handR: H([2.0, -1.2, 0.3], [0.9, 0.4, 0.6], [0, 0, -1], 0.5), handL: H([0.4, -1.4, -1.4], [-0.6, 0.6, -0.4], [0, 0, -1], 0.5)
  }),
  // 從身前轉到身後、再從身後掃回來，棍都要先往外讓，左前臂才不會穿過肚子。
  poleTurn: P({
    ...SHUT, pelvis: { x: 0.12, y: -0.26, z: 0.02, r: [-2, -20, 0] }, spine1: [-3, -18, 0], spine2: [-2, -16, 0], look: 0.9,
    pole: { g: [1.27, 2.95, -1.50], az: -42, el: 8 },
    handR: H([1.9, -0.8, -0.9], [1, 0, 0.6], [0, 0, -1], 0.5), handL: H([-0.2, -1.2, -1.5], [-1, 0.2, 0], [0, 0, -1], 0.5)
  }),
  poleSweepIn: P({
    ...SHUT, pelvis: { x: 0.06, y: -0.42, z: -0.08, r: [-6, -14, 0] }, spine1: [-8, -12, 0], spine2: [-6, -10, 0], head: [4, 0, 0], look: 0.8,
    pole: { g: [1.32, 2.42, -1.55], az: -56, el: -13.5 },
    handR: H([1.9, -1.2, -0.9], [1, 0.3, 0.6], [0, 0, -1], 0.5), handL: H([-0.2, -1.3, -1.5], [-1, 0.3, 0], [0, 0, -1], 0.5)
  }),
  poleSweepOut: P({
    ...SHUT, pelvis: { x: -0.05, y: -0.44, z: -0.15, r: [-8, 18, 0] }, spine1: [-9, 14, 0], spine2: [-7, 11, 0], head: [8, 0, 0], look: 0.5,
    pole: { g: [-0.55, 2.38, -2.10], az: 44, el: -11 }, leftGrip: 0,
    handR: H([1.0, -1.2, -1.9], [1, 0.4, 0], [0, 0, -1], 0.5), handL: H([-1.55, -0.75, -1.60], [-0.9, 0.2, 0.4], [0.3, -0.8, -0.4], 0.3)
  }),
  poleSwingMid: P({
    ...SHUT, pelvis: { y: -0.46, z: -0.18, r: [-8, 4, 0] }, spine1: [-10, 4, 0], spine2: [-8, 2, 0], head: [8, 0, 0], look: 0.6,
    pole: { g: [0.42, 2.35, -2.02], az: 0, el: -11.5 },
    handR: H([1.2, -1.2, -1.8], [1, 0.3, 0.2], [0, 0, -1], 0.5), handL: H([-0.4, -1.3, -1.2], [-1, 0.3, 0.2], [0, 0, -1], 0.5)
  }),
  poleSwingEnd: P({
    ...SHUT, pelvis: { x: -0.10, y: -0.40, z: -0.10, r: [-6, 34, 0] }, spine1: [-8, 26, 0], spine2: [-6, 22, 0], head: [8, 0, 0], look: 0.4,
    pole: { g: [-1.75, 2.45, -1.45], az: 98, el: -10 }, leftGrip: 0,
    handR: H([0.6, -1.2, -1.9], [1, 0.4, -0.2], [0, 0, -1], 0.5), handL: H([-2.05, -0.45, -1.05], [-0.8, 0.1, 0.6], [0.3, -0.8, -0.4], 0.3)
  }),
  poleHigh: P({
    ...SHUT, jaw: 6, pelvis: { y: -0.10, z: 0.16, r: [6, 0, 0] }, spine1: [6, 0, 0], spine2: [7, 0, 0], head: [-14, 0, 0], look: 0.6,
    pole: { g: [0.24, 6.30, -0.62], az: 0, el: 122 },
    handR: H([0.7, 2.3, -0.7], [1, 0.2, -0.3], [0, 0, -1], 0.5), handL: H([-0.4, 1.7, -1.0], [-1, 0.2, -0.3], [0, 0, -1], 0.5)
  }),
  poleFall: P({
    ...SHUT, pelvis: { y: -0.34, z: -0.12, r: [-6, 0, 0] }, spine1: [-6, 0, 0], spine2: [-4, 0, 0], look: 0.6,
    pole: { g: [0.22, 4.95, -2.35], az: 0, el: 48 },
    handR: H([0.9, 1.0, -2.0], [1, 0, 0], [0, 0, -1], 0.5), handL: H([-0.5, 0.6, -1.6], [-1, 0, 0], [0, 0, -1], 0.5)
  }),
  poleSlam: P({
    ...SHUT, pelvis: { y: -0.78, z: -0.30, r: [-18, 0, 0] }, spine1: [-20, 0, 0], spine2: [-14, 0, 0], neck: [6, 0, 0], head: [16, 0, 0], look: 0.5,
    pole: { g: [0.16, 1.62, -2.42], az: 0, el: -14.5 },
    handR: H([1.0, -1.0, -1.9], [1, 0.3, 0.1], [0, 0, -1], 0.5), handL: H([-0.7, -1.2, -1.3], [-1, 0.3, 0.1], [0, 0, -1], 0.5)
  }),
  poleTug: P({
    ...SHUT, pelvis: { y: -0.58, z: 0.02, r: [-8, 0, 0] }, spine1: [-12, 0, 0], spine2: [-8, 0, 0], neck: [2, 0, 0], head: [8, 0, 0], look: 0.4,
    pole: { g: [0.16, 1.80, -2.12], az: 0, el: -15.4 },
    handR: H([1.0, -1.0, -1.9], [1, 0.3, 0.1], [0, 0, -1], 0.5), handL: H([-0.7, -1.2, -1.3], [-1, 0.3, 0.1], [0, 0, -1], 0.5)
  }),
  kneel: P({
    ...SHUT, pelvis: { y: -1.24, z: -0.10, r: [-10, 0, 0] }, spine1: [-16, 0, 0], spine2: [-12, 0, 0], neck: [-14, 0, 0], head: [-20, 0, 0], look: 0, heel: { R: 38 }, knee: { R: 0.9 },
    handR: H([1.60, -1.42, -0.75], [0.9, 0, 0.6], [-0.6, -0.6, 0], 0.4), handL: H([-1.45, -1.05, -1.25], [-0.9, 0.2, 0.4], [0, -1, 0], 0.15, [0.1, -0.5, -0.8])
  })
};
export const FLIPPED = { stompUp: mirror(POSES.stompUp), stompHit: mirror(POSES.stompHit) };

const lerp = (a, b, k) => a + (b - a) * k, lerp3 = (a, b, k) => a.map((x, i) => lerp(x, b[i], k));
export function blend(a, b, k) {
  if (k <= 0) return a; if (k >= 1) return b;
  const pole = a.pole && b.pole ? { g: lerp3(a.pole.g, b.pole.g, k), az: lerp(a.pole.az, b.pole.az, k), el: lerp(a.pole.el, b.pole.el, k) } : k < 0.5 ? a.pole ?? b.pole : b.pole ?? a.pole;
  const knee = { L: lerp(a.knee.L, b.knee.L, k), R: lerp(a.knee.R, b.knee.R, k) }, heel = { L: lerp(a.heel.L, b.heel.L, k), R: lerp(a.heel.R, b.heel.R, k) };
  const out = {
    pelvis: { x: lerp(a.pelvis.x, b.pelvis.x, k), y: lerp(a.pelvis.y, b.pelvis.y, k), z: lerp(a.pelvis.z, b.pelvis.z, k), r: lerp3(a.pelvis.r, b.pelvis.r, k) },
    spine1: lerp3(a.spine1, b.spine1, k), spine2: lerp3(a.spine2, b.spine2, k), neck: lerp3(a.neck, b.neck, k), head: lerp3(a.head, b.head, k),
    handL: blendHand(a.handL, b.handL, k, V3(SH.L)), handR: blendHand(a.handR, b.handR, k, V3(SH.R)), pole, knee, heel, flip: b.flip
  };
  for (const key of ['jaw', 'clasp', 'chest', 'ribs', 'reed', 'look', 'hold', 'leftGrip']) out[key] = lerp(a[key], b[key], k);
  if (!a.pole !== !b.pole) out.hold = Math.min(a.pole ? a.hold : 0, b.pole ? b.hold : 0);
  return out;
}
const V3 = p => new Vector3(...p);

export const EASE = {
  io: k => k * k * (3 - 2 * k), out: k => 1 - (1 - k) ** 3, in: k => k ** 3, lin: k => k,
  // 重的東西先慢後快、到底一頓。
  hit: k => 1 - (1 - k) ** 2.2, swing: k => k * k * (2.2 - 1.2 * k)
};

// 時間軸：[秒, 姿勢, 緩動]。秒從招式開始算，第一格之前接著原來的姿勢。
const T = id => MOVES[id], S = (id, extra = 0) => MOVES[id].telegraph + extra;
const TRACKS = {
  open_roar: [[1.25, 'roarIn', 'io'], [S('open_roar'), 'roarIn', 'lin'], [S('open_roar', 0.16), 'roarOut', 'hit'], [S('open_roar', T('open_roar').active), 'roarOut', 'lin'], [S('open_roar', 1.5), 'roarSpent', 'io'], [S('open_roar', 3.5), 'roarSpent', 'lin'], [S('open_roar', 3.9), 'open', 'io']],
  arm_sweep: [[0.62, 'sweepWind', 'io'], [S('arm_sweep', -0.06), 'sweepWind', 'lin'], [S('arm_sweep', 0.14), 'sweepMid', 'swing'], [S('arm_sweep', 0.30), 'sweepEnd', 'hit'], [S('arm_sweep', 0.62), 'sweepEnd', 'lin'], [S('arm_sweep', 1.28), 'open', 'io']],
  closed_guard: [[0.24, 'guardIn', 'io'], [0.62, 'guard', 'out'], [BOSS.stance.raise + BOSS.stance.hold, 'guard', 'lin']],
  // 沒被引出反掌、自己收架：原路收回，不從另一條前臂中間穿過去。
  guard_lower: [[0.30, 'guardIn', 'swing'], [0.62, 'base', 'out']],
  return_palm: [[0.26, 'palmFling', 'out'], [0.62, 'palmCock', 'io'], [S('return_palm', -0.05), 'palmCock', 'lin'], [S('return_palm', 0.09), 'palmHit', 'hit'], [S('return_palm', 0.24), 'palmHit', 'lin'], [S('return_palm', 0.58), 'palmSpent', 'io'], [S('return_palm', 1.6), 'palmSpent', 'lin'], [S('return_palm', 2.18), 'closed', 'io']],
  stomp_break: [[0.72, 'stompUp', 'io'], [S('stomp_break', -0.16), 'stompUp', 'lin'], [S('stomp_break', 0.04), 'stompHit', 'in'], [S('stomp_break', 0.45), 'stompHit', 'lin'], [S('stomp_break', 1.35), 'base', 'io']],
  twin_stomp: [[0.90, 'stompUp', 'io'], [S('twin_stomp', -0.16), 'stompUp', 'lin'], [S('twin_stomp', 0.04), 'stompHit', 'in'], [S('twin_stomp', 0.5), 'stompHit', 'lin'], [S('twin_stomp', 1.65), 'base', 'io']],
  pillar_sweep: [[0.36, 'poleTurn', 'swing'], [0.74, 'poleDrag', 'out'], [S('pillar_sweep'), 'poleDrag', 'lin'], [S('pillar_sweep', 0.13), 'poleSweepIn', 'lin'], [S('pillar_sweep', 0.25), 'poleSwingMid', 'lin'], [S('pillar_sweep', 0.36), 'poleSweepOut', 'lin'], [S('pillar_sweep', 0.5), 'poleSwingEnd', 'lin'], [S('pillar_sweep', 0.8), 'poleSwingEnd', 'lin'], [S('pillar_sweep', 1.9), 'pole', 'io']],
  pillar_slam: [[1.05, 'poleHigh', 'io'], [S('pillar_slam', -0.20), 'poleHigh', 'lin'], [S('pillar_slam', -0.07), 'poleFall', 'in'], [S('pillar_slam', 0.03), 'poleSlam', 'lin'], [S('pillar_slam', 0.45), 'poleSlam', 'lin'], [S('pillar_slam', 1.1), 'poleTug', 'io'], [S('pillar_slam', 1.5), 'poleSlam', 'io'], [S('pillar_slam', 2.1), 'poleTug', 'io'], [S('pillar_slam', 2.5), 'poleTug', 'lin'], [S('pillar_slam', 3.18), 'pole', 'io']],
  pull: [[1.4, 'pullReach', 'io'], [2.0, 'pullStrain', 'io'], [3.2, 'pullStrain', 'lin'], [5.6, 'pullRise', 'io'], [6.2, 'pullRise', 'lin'], [7.8, 'pole', 'io']],
  defeat: [[1.1, 'kneel', 'io'], [99, 'kneel', 'lin']]
};
export const TRACK_IDS = Object.keys(TRACKS);

// 吼之後胸甲留著不關，木骨由上往下一對一對合回去：這三秒就是弱點窗口，要看得出還剩多少。
function roarChest(pose, t) {
  const M = MOVES.open_roar, end = M.telegraph + M.active + M.recover, since = t - M.telegraph - M.active;
  if (t < M.telegraph) { const k = Math.min(1, t / 1.35); return { ...pose, ribs: k, reed: k, chest: EASE.io(k), jaw: 28 + 14 * k * k }; }
  if (since <= 0) return pose;
  const left = Math.max(0, (end - t) / M.recover);
  return { ...pose, ribs: left, chest: Math.min(1, left * 3), reed: 0 };
}

// t：招式已經過的秒數；from：招式開始那一刻的姿勢；side：踏擊用哪一腳；base：做完回到哪個站姿。
export function sampleTrack(id, t, { from, side = 1, base }) {
  const track = TRACKS[id], get = name => (name === 'base' ? base : side < 0 && FLIPPED[name] ? FLIPPED[name] : POSES[name]);
  let prev = from, at = 0, pose = null;
  for (const [end, name, ease] of track) {
    const next = get(name);
    if (t < end) { pose = blend(prev, next, EASE[ease]((t - at) / (end - at))); break; }
    prev = next; at = end;
  }
  pose ??= prev;
  if (id === 'open_roar') pose = roarChest(pose, t);
  // 踏擊時嘴維持原本的開閉，不因為姿勢表而改口。
  if (id.endsWith('stomp') || id === 'stomp_break') pose = { ...pose, jaw: base.jaw, clasp: base.clasp };
  return pose;
}

// 呼吸與行走疊在站姿上：吸吐讓胸與肩起伏；走路時髖左右送、上身反向擺。
export function breathe(pose, t, gait = null) {
  const b = Math.sin(t * 2 * Math.PI / 2.6), s = gait ? gait.sway : 0, d = gait ? gait.dip : 0;
  return {
    ...pose, pelvis: { x: pose.pelvis.x + s * 0.2, y: pose.pelvis.y + b * 0.012 - d * 0.12, z: pose.pelvis.z, r: [pose.pelvis.r[0], pose.pelvis.r[1] + s * 5, pose.pelvis.r[2] - s * 3] },
    spine1: [pose.spine1[0] + b * 0.5, pose.spine1[1] - s * 4, pose.spine1[2] + s * 2], spine2: [pose.spine2[0] + b * 0.9, pose.spine2[1] - s * 4, pose.spine2[2] + s * 1.5],
    chest: Math.max(pose.chest, 0.04 + 0.04 * b)
  };
}
