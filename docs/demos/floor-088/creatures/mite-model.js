// ai_assisted: true · ai_role: 怪物行為、程式化模型與動作 · human_curator: "@iotya" · human_reviewed: false
// 板隙蟲的外形：0.35 m 的扁甲蟲，殼色接近結霜的檜木，腹面被霜苔染青。
// 三個 InstancedMesh（身體、兩組各三條腿）畫完全部蟲；兩組腿交替擺動就是六足的三角步態。
import * as THREE from 'three';
import { createMerger, toGeometry, linear, blend } from './skin.js';

const C = { shell: linear('#7d5f3d'), dark: linear('#35281b'), frost: linear('#c9d4da'), moss: linear('#5f8270'), eye: linear('#120e0b') };
const HALF = 0.165;       // 半身長（不含觸角）
const HIP = 0.045;        // 腿根離地高度

/** 殼的輪廓：t 從頭（0）到尾（1）的半寬與拱高。 */
const width = t => 0.112 * Math.pow(Math.sin(Math.min(1, t * 0.93 + 0.05) * Math.PI), 0.55);
const dome = t => 0.062 * Math.pow(Math.sin(Math.min(1, t * 0.9 + 0.07) * Math.PI), 0.7);

function body() {
  const m = createMerger(), top = (u, v) => {
    const a = (u - 0.5) * Math.PI, seam = Math.pow(Math.abs(Math.sin(v * Math.PI * 7)), 0.35);   // 七節背板，節間凹下去
    const ridge = 1 - 0.1 * (1 - seam) - 0.05 * Math.exp(-(((u - 0.5) / 0.035) ** 2));
    return [Math.sin(a) * width(v) * (1 + 0.05 * seam), HIP + Math.cos(a) * dome(v) * ridge, (v - 0.5) * 2 * HALF];
  };
  m.sheet({
    nu: 8, nv: 15, bone: 0, flip: true, point: top,
    paint: (u, v) => {
      const seam = Math.pow(Math.abs(Math.sin(v * Math.PI * 7)), 0.5), up = Math.sin(u * Math.PI);
      let c = blend(C.dark, C.shell, 0.25 + seam * 0.75);
      c = blend(c, C.frost, up ** 4 * 0.42 * seam);
      return blend(c, C.moss, (0.22 - up) * 2.2);
    },
  });
  // 腹面淺淺鼓起，青色
  m.sheet({ nu: 4, nv: 8, bone: 0, point: (u, v) => [(u - 0.5) * 2 * width(v) * 1.02, HIP - 0.018 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI), (v - 0.5) * 2 * HALF], paint: (u, v) => blend(C.moss, C.dark, 0.25 + 0.3 * Math.sin(v * 40)) });
  m.bead({ at: [0, HIP + 0.012, -HALF - 0.008], r: [0.044, 0.026, 0.034], bone: 0, color: C.dark, nu: 7, nv: 4 });
  for (const k of [-1, 1]) {
    m.bead({ at: [k * 0.03, HIP + 0.024, -HALF - 0.022], r: 0.009, bone: 0, color: C.eye, nu: 5, nv: 3 });
    m.claw({ a: [k * 0.016, HIP + 0.004, -HALF - 0.03], b: [k * 0.008, HIP - 0.004, -HALF - 0.075], r: 0.009, bend: [k * 0.02, 0, 0], bone: 0, color: C.eye, sides: 3, rings: 2 });
    m.claw({ a: [k * 0.018, HIP + 0.024, -HALF - 0.03], b: [k * 0.085, HIP + 0.05, -HALF - 0.135], r: 0.004, bend: [k * 0.01, 0.03, 0], bone: 0, color: C.dark, sides: 3, rings: 3 });
  }
  delete m.data.skinIndex;
  return toGeometry(m.data);
}
/** 三條腿一組（一側前後兩條、另一側中間一條）；股節往上拱、脛節落地。 */
function legs(side) {
  const m = createMerger();
  for (const [k, z, fan] of [[side, -0.09, -0.55], [-side, 0.0, 0.05], [side, 0.095, 0.7]]) {
    const root = [k * 0.085, HIP, z], knee = [k * 0.15, HIP + 0.045, z + fan * 0.07], foot = [k * 0.205, 0.002, z + fan * 0.15];
    const leg = (a, b, r0, bend) => m.claw({ a, b, r: r0, bend, bone: 0, color: C.dark, sides: 3, rings: 2 });
    leg([knee[0] + k * 0.004, knee[1], knee[2]], root, 0.013, [0, 0.008, 0]);   // 粗端在膝，細端收進殼下
    leg([knee[0] - k * 0.004, knee[1] + 0.006, knee[2]], foot, 0.012, [k * 0.014, 0.006, 0]);
  }
  delete m.data.skinIndex;
  return toGeometry(m.data);
}

let shared = null;
export const miteGeometry = () => (shared ??= { body: body(), legsA: legs(1), legsB: legs(-1) });
export const miteTriangles = () => { const g = miteGeometry(); return (g.body.index.count + g.legsA.index.count + g.legsB.index.count) / 3; };

export function createMiteSwarm(capacity) {
  const g = miteGeometry();
  const shell = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.05 });
  const limb = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  const meshes = [new THREE.InstancedMesh(g.body, shell, capacity), new THREE.InstancedMesh(g.legsA, limb, capacity), new THREE.InstancedMesh(g.legsB, limb, capacity)];
  meshes.forEach((m, i) => { m.name = ['mite-body', 'mite-legs-a', 'mite-legs-b'][i]; m.count = 0; m.frustumCulled = false; });
  meshes[0].castShadow = true;
  const matrix = new THREE.Matrix4(), rot = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scale = new THREE.Vector3();
  let n = 0;
  const put = (mesh, x, y, z, pitch, yaw, roll, size) => {
    q.setFromEuler(rot.set(pitch, yaw, roll)); mesh.setMatrixAt(n, matrix.compose(pos.set(x, y, z), q, scale.setScalar(size)));
  };
  return {
    meshes,
    begin() { n = 0; },
    /** m：{ x, y, z, yaw, stride（步態相位，0–1）, raise（豎起腹部 0–1）, flip（翻倒 0–1）, size } */
    add({ x, y, z, yaw, stride = 0, raise = 0, flip = 0, size = 1 }) {
      if (n >= capacity) return;
      const s = Math.sin(stride * Math.PI * 2), bob = Math.abs(Math.cos(stride * Math.PI * 2)) * 0.008, roll = flip * Math.PI;
      const tap = raise * Math.sin(stride * 60) * 0.05;
      put(meshes[0], x, y + bob + raise * 0.05 + flip * 0.09, z, -raise * 0.62 + tap, yaw, roll + s * 0.05, size);
      put(meshes[1], x, y + Math.max(0, s) * 0.016 + flip * 0.09, z, -raise * 0.15, yaw + s * 0.24, roll, size);
      put(meshes[2], x, y + Math.max(0, -s) * 0.016 + flip * 0.09, z, -raise * 0.15, yaw - s * 0.24, roll, size);
      n++;
    },
    end() { for (const m of meshes) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; } },
    dispose() { shell.dispose(); limb.dispose(); for (const m of meshes) m.dispose(); },
  };
}
