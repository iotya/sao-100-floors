// ai_assisted: true · ai_role: 模型的包圍體檢查，只給測試用 · human_curator: "@iotya" · human_reviewed: false
// 用膠囊代表四肢、橢球代表軀幹，量「手臂插進身體多深」；用真正的腳底頂點量離板面多遠。
import * as THREE from 'three';
import { boneIndex } from '../guardian-skeleton.js';
import { POLE } from '../guardian-limbs.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TRUNK = [
  ['spine2', [0, 0.36, -0.06], [0.90, 0.48, 0.64]], ['spine1', [0, 0.28, 0], [0.68, 0.60, 0.52]],
  ['head', [0, 0.26, -0.03], [0.44, 0.50, 0.50]], ['pelvis', [0, -0.05, 0], [0.84, 0.32, 0.64]]
];
// [骨頭, 局部位置, 半徑]
const ARM = s => [
  [`shoulder${s}`, [0, -0.9, 0], 0.24], [`elbow${s}`, [0, 0, 0], 0.20], [`elbow${s}`, [0, -0.35, 0], 0.32], [`elbow${s}`, [0, -0.65, 0], 0.26], [`elbow${s}`, [0, -0.95, 0], 0.19],
  [`wrist${s}`, [0, -0.2, 0], 0.17], [`wrist${s}`, [0, -0.36, 0], 0.15]
];

function intoEllipsoid(p, r) {
  const k = Math.hypot(p.x / r[0], p.y / r[1], p.z / r[2]);
  return k < 1e-6 ? Math.min(...r) : -(k - 1) * p.length() / k;      // 正值：在裡面多深
}

// 每一條手臂對軀幹、對另一條手臂、對大腿的最大插入深度（公尺）。
export function penetration(rig) {
  const b = rig.bones, at = (bone, p) => V(...p).applyMatrix4(b[bone].matrixWorld), inv = new THREE.Matrix4();
  const out = { trunk: 0, arms: 0, thigh: 0, legs: 0, where: '' };
  const pts = { L: ARM('L').map(([bone, p, r]) => ({ bone, r, w: at(bone, p) })), R: ARM('R').map(([bone, p, r]) => ({ bone, r, w: at(bone, p) })) };
  for (const s of ['L', 'R']) for (const q of pts[s]) for (const [bone, c, r] of TRUNK) {
    inv.copy(b[bone].matrixWorld).invert();
    const d = intoEllipsoid(q.w.clone().applyMatrix4(inv).sub(V(...c)), r) + q.r;
    if (d > out.trunk) { out.trunk = d; out.where = `${q.bone} → ${bone}`; }
  }
  for (const p of pts.L.slice(1)) for (const q of pts.R.slice(1)) out.arms = Math.max(out.arms, p.r + q.r - p.w.distanceTo(q.w));
  const line = (a, c, p) => { const d = c.clone().sub(a), t = THREE.MathUtils.clamp(p.clone().sub(a).dot(d) / d.lengthSq(), 0, 1); return a.clone().addScaledVector(d, t).distanceTo(p); };
  const thigh = s => [at(`hip${s}`, [0, -0.3, 0]), at(`knee${s}`, [0, 0, 0])], shin = s => [at(`knee${s}`, [0, -0.2, 0]), at(`ankle${s}`, [0, 0, 0])];
  for (const s of ['L', 'R']) for (const q of pts[s].slice(1)) for (const t of ['L', 'R']) out.thigh = Math.max(out.thigh, q.r + 0.30 - line(...thigh(t), q.w));
  const [a0, a1] = shin('L'), [c0, c1] = shin('R');
  for (let i = 0; i <= 6; i++) out.legs = Math.max(out.legs, 0.48 - line(c0, c1, a0.clone().lerp(a1, i / 6)));
  return out;
}

// 腳底頂點離板面的距離：正值懸空、負值陷進去。只量踩著的腳。
export function soleGaps(rig, geo, feet, ground) {
  const pos = geo.attributes.position, skin = geo.attributes.skinIndex, p = V(0, 0, 0), M = new THREE.Matrix4(), list = [];
  for (const f of feet) {
    if (f.lift > 0.001 || f.swinging) continue;
    const s = f.side < 0 ? 'L' : 'R', k = boneIndex(`ankle${s}`);
    M.multiplyMatrices(rig.bones[`ankle${s}`].matrixWorld, rig.skeleton.boneInverses[k]);
    let low = Infinity;
    for (let i = 0; i < pos.count; i++) if (skin.getX(i) === k) { p.fromBufferAttribute(pos, i).applyMatrix4(M); low = Math.min(low, p.y - ground(p.x, p.z)); }
    list.push({ side: s, gap: low });
  }
  return list;
}

// 握棍的手：掌面中心到棍軸的距離減掉棍的半徑。
export function gripGaps(rig) {
  const inv = new THREE.Matrix4().copy(rig.bones.pole.matrixWorld).invert();
  return ['L', 'R'].map(s => { const p = V(0, -0.22, -0.10).applyMatrix4(rig.bones[`wrist${s}`].matrixWorld).applyMatrix4(inv); return { side: s, gap: Math.hypot(p.x, p.y) - POLE.radius, along: p.z }; });
}
