// ai_assisted: true · ai_role: 雙仁王的骨架節點與比例 · human_curator: "@iotya" · human_reviewed: false
// 靜止姿勢：直立、雙臂下垂、面向 -Z、所有節點旋轉為零。右手邊是 +X。單位公尺。
import * as THREE from 'three';

export const SIZE = Object.freeze({
  hip: Object.freeze([0.54, -0.20, 0]), thigh: 1.34, shin: 1.28, ankle: 0.30, toe: 0.70,
  shoulder: Object.freeze([1.22, 0.60, 0]), upper: 1.25, fore: 1.15,
  pelvisY: 2.95, headScale: 1.16
});

const SKIRTS = 10;
export const skirtAngle = i => (i + 0.5) / SKIRTS * Math.PI * 2;
export const WAIST = Object.freeze({ rx: 0.86, rz: 0.66 });

// [名稱, 父節點, 位移]
const list = [
  ['root', null, [0, 0, 0]],
  ['pelvis', 'root', [0, SIZE.pelvisY, 0]],
  ['spine1', 'pelvis', [0, 0.20, 0]],
  ['spine2', 'spine1', [0, 0.80, 0.02]],
  ['neck', 'spine2', [0, 0.93, 0.02]],
  ['head', 'neck', [0, 0.16, -0.05]],
  ['jaw', 'head', [0, 0.17, 0.02]],
  ['reed', 'head', [0, 0.02, -0.18]],
  ['halo', 'spine2', [0, 0.70, 0.62]],
  ['pole', 'root', [0, 2.4, -1]]
];
for (const [s, k] of [['L', -1], ['R', 1]]) {
  list.push(
    [`clasp${s}`, 'head', [k * 0.425, 0.27, -0.06]],
    [`chest${s}`, 'spine2', [k * 0.95, 0.36, -0.28]],
    [`paul${s}`, 'spine2', [k * SIZE.shoulder[0], SIZE.shoulder[1], 0]],
    [`shoulder${s}`, 'spine2', [k * SIZE.shoulder[0], SIZE.shoulder[1], 0]],
    [`elbow${s}`, `shoulder${s}`, [0, -SIZE.upper, 0]],
    [`wrist${s}`, `elbow${s}`, [0, -SIZE.fore, 0]],
    [`fingA${s}`, `wrist${s}`, [0, -0.37, 0]],
    [`fingB${s}`, `fingA${s}`, [0, -0.19, 0]],
    [`thumb${s}`, `wrist${s}`, [k * 0.19, -0.12, -0.05]],
    [`hip${s}`, 'pelvis', [k * SIZE.hip[0], SIZE.hip[1], SIZE.hip[2]]],
    [`knee${s}`, `hip${s}`, [0, -SIZE.thigh, 0]],
    [`ankle${s}`, `knee${s}`, [0, -SIZE.shin, 0]],
    [`tassel${s}`, 'pelvis', [k * 0.10, 0.06, -0.80]],
    [`dropA${s}`, 'halo', [k * 1.06, -0.16, 0.06]],
    [`dropB${s}`, `dropA${s}`, [0, -0.52, 0]],
    [`dropC${s}`, `dropB${s}`, [0, -0.52, 0]]
  );
  for (let i = 0; i < 6; i++) list.push([`rib${s}${i}`, 'spine2', [k * 0.06, -0.02 + i * 0.145, 0.42]]);
}
for (let i = 0; i < SKIRTS; i++) {
  const a = skirtAngle(i);
  list.push([`skirt${i}`, 'pelvis', [Math.sin(a) * WAIST.rx, -0.03, -Math.cos(a) * WAIST.rz]]);
}
export const SKIRT_COUNT = SKIRTS;

const rest = new Map(), order = new Map();
list.forEach(([name, parent, p], i) => {
  const base = parent ? rest.get(parent) : { x: 0, y: 0, z: 0 };
  rest.set(name, { x: base.x + p[0], y: base.y + p[1], z: base.z + p[2] });
  order.set(name, i);
});
export const boneIndex = name => { if (!order.has(name)) throw new Error(`no bone ${name}`); return order.get(name); };
export const restOf = name => rest.get(name);

export function createSkeleton() {
  const bones = {}, all = [];
  for (const [name, parent, p] of list) {
    const b = new THREE.Bone();
    b.name = name; b.position.set(...p);
    bones[name] = b; all.push(b);
    if (parent) bones[parent].add(b);
  }
  const inverses = list.map(([name]) => { const r = rest.get(name); return new THREE.Matrix4().makeTranslation(-r.x, -r.y, -r.z); });
  return { bones, skeleton: new THREE.Skeleton(all, inverses) };
}
