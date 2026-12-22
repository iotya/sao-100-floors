// 霜檜懸臺寺：山門、寺境、鐘樓、本堂外陣、北袖門。
import * as THREE from 'three';
import { Kit, Batch } from './geo.js';
import { addRoof } from './roof.js';
import { pavedStrip, floorRect, courtWall, woodRail, giboshi, floorQuad } from './paths.js';
import { TEMPLE as T } from '../config/zones.js';
import { slopeHeight } from '../logic/town-plan.js';
import { GATE_POSTS, HALL_POSTS, BELL_POSTS } from '../logic/world-plan.js';
import { SLOPE } from '../config/zones.js';
import { PALETTE as P } from '../config/look.js';
import { signCanvas } from './canvas-textures.js';

/** 斗栱：柱頭上三層往外挑的方木。 */
function bracket(kit, x, y, z, s = 1, mat = 'hinoki', color = P.hinokiOld) {
  for (let k = 0; k < 3; k++) {
    kit.piece(mat, color, (0.5 + k * 0.42) * s, 0.15 * s, 0.17 * s, x, y + k * 0.24 * s, z, { bevel: 0.02 });
    kit.piece(mat, color, 0.17 * s, 0.15 * s, (0.5 + k * 0.42) * s, x, y + k * 0.24 * s, z, { bevel: 0.02 });
    for (const a of [-1, 1]) { kit.piece(mat, color, 0.2 * s, 0.1 * s, 0.2 * s, x + a * (0.2 + k * 0.2) * s, y + (k * 0.24 + 0.12) * s, z, { bevel: 0.025 }); kit.piece(mat, color, 0.2 * s, 0.1 * s, 0.2 * s, x, y + (k * 0.24 + 0.12) * s, z + a * (0.2 + k * 0.2) * s, { bevel: 0.025 }); }
  }
}
const column = (kit, x, y, z, r, h, color = P.hinokiOld, mat = 'hinoki') => {
  kit.post('stone', P.stone, r * 1.55, 0.22, x, z - 0.04, -y, { top: r * 1.35, seg: 14 });
  kit.post(mat, color, r, h, x, z + 0.1, -y, { top: r * 0.93, seg: 16, jitter: 0.1 });
  kit.post('steel', P.steel, r * 1.05, 0.14, x, z + 0.42, -y, { seg: 16 });
};

export function createTemple(ctx, plan, mats, lanterns) {
  const group = new THREE.Group(); group.name = 'temple';
  const kit = new Kit(mats, 41), C = T.court, G = T.gate;
  // 鋪面：坡道末段石階、山門地坪、中庭
  pavedStrip(kit, { y0: 140, y1: 152, left: () => 25.3, right: () => 36.7, height: slopeHeight, flights: SLOPE.flights.slice(2) });
  floorRect(kit, 'paving', P.stone, C);
  for (const [r, z] of [[{ x0: 28.6, x1: 33.4, y0: 152, y1: 170 }, 15.012], [{ x0: 28.6, x1: 56.9, y0: 169.6, y1: 174.4 }, 15.014]]) floorRect(kit, 'slab', P.stoneLight, r, z);
  for (const [a, b, c, d] of [[C.x0, C.y0, 25.2, C.y0], [36.8, C.y0, C.x1, C.y0], [C.x0, C.y1, 36, C.y1], [40, C.y1, C.x1, C.y1]]) courtWall(kit, [a, b], [c, d], { z: C.z });
  courtWall(kit, [C.x0, C.y0], [C.x0, C.y1], { z: C.z });
  for (const x of [25.3, 36.7]) kit.piece('stone', P.stoneDark, 0.5, 3.4, 10, x, 14.7, -147, { bevel: 0.06 });

  // 山門：兩層，下層八柱、上層欄杆、大屋頂
  for (const [x, y] of GATE_POSTS) { column(kit, x, y, G.z, 0.34, 4.6); bracket(kit, x, G.z + 4.75, -y, 0.8); }
  for (const y of [143.2, 148.8]) for (const z of [G.z + 3.9, G.z + 4.55]) kit.piece('hinoki', P.hinokiOld, 11.8, 0.34, 0.26, G.x, z, -y, { bevel: 0.03 });
  for (const x of [25.8, 29.2, 32.8, 36.2]) kit.piece('hinoki', P.hinokiOld, 0.24, 0.32, 6.2, x, G.z + 4.2, -146, { bevel: 0.03 });
  for (const s of [-1, 1]) {   // 開著的門扇
    kit.piece('wood', '#5b4632', 0.14, 3.5, 1.72, G.x + s * 2.05, G.z + 1.85, -145.4, { bevel: 0.03 });
    for (let r = 0; r < 4; r++) { kit.piece('steel', P.steel, 0.18, 0.12, 1.7, G.x + s * 2.05, G.z + 0.6 + r * 0.85, -145.4, { bevel: 0.02 }); for (let k = 0; k < 5; k++) kit.piece('bright', P.rivet, 0.22, 0.07, 0.07, G.x + s * 2.05, G.z + 0.6 + r * 0.85, -144.7 - k * 0.35, { bevel: 0.025 }); }
    kit.piece('plaster', P.plaster, 3.0, 3.3, 0.16, G.x + s * 3.55, G.z + 1.85, -146, { bevel: 0.01 });
    kit.piece('wood', P.townWood, 3.1, 0.16, 0.24, G.x + s * 3.55, G.z + 1.4, -146, { bevel: 0.02 });
  }
  kit.piece('hinoki', P.hinokiOld, 12.6, 0.3, 8.0, G.x, G.z + 5.65, -146, { bevel: 0.04 });
  kit.frame(0, 0, 0);
  for (const [a, b] of [[[24.9, 142.2], [37.1, 142.2]], [[24.9, 149.8], [37.1, 149.8]], [[24.9, 142.2], [24.9, 149.8]], [[37.1, 142.2], [37.1, 149.8]]]) woodRail(kit, [...a, G.z + 5.8], [...b, G.z + 5.8], { h: 0.95, every: 1.7 });
  kit.end();
  kit.piece('plaster', P.plaster, 9.4, 2.3, 4.6, G.x, G.z + 6.95, -146, { bevel: 0 });
  for (let k = 0; k <= 6; k++) for (const s of [-1, 1]) { kit.piece('hinoki', P.hinokiOld, 0.24, 2.5, 0.24, G.x - 4.7 + k * 1.567, G.z + 7.0, -146 + s * 2.3, { bevel: 0.03 }); if (k < 6 && k % 2 === 0) for (let b = 0; b < 8; b++) kit.piece('wood', P.townWood, 0.05, 1.1, 0.06, G.x - 4.4 + k * 1.567 + b * 0.14, G.z + 7.1, -146 + s * 2.34, { bevel: 0 }); }
  for (let k = 0; k <= 6; k += 2) for (const s of [-1, 1]) bracket(kit, G.x - 4.7 + k * 1.567, G.z + 8.2, -146 + s * 2.3, 0.72);
  addRoof(kit, { width: 14.6, depth: 10.2, rise: 2.9, lift: 0.75, x: G.x, y: G.z + 8.75, z: -146, wood: P.hinokiOld, woodMat: 'hinoki', ribs: 0.5, ridge: 0.5, thick: 0.24 });
  for (const s of [-1, 1]) lanterns.add(G.x + s * 1.9, 142.2, G.z + 3.7, { scale: 1.7 });

  // 香爐
  kit.frame(38, C.z, -172);
  kit.piece('stone', P.stoneDark, 2.0, 0.3, 2.0, 0, 0.12, 0, { bevel: 0.08 });
  kit.on('bronze').tint(P.bronze).push(0, 0.26, 0).loft([{ y: 0, rx: 0.3, rz: 0.3 }, { y: 0.12, rx: 0.42, rz: 0.42 }, { y: 0.3, rx: 0.72, rz: 0.72 }, { y: 0.55, rx: 0.86, rz: 0.86 }, { y: 0.75, rx: 0.84, rz: 0.84 }, { y: 0.82, rx: 0.95, rz: 0.95 }, { y: 0.88, rx: 0.95, rz: 0.95 }, { y: 0.88, rx: 0.74, rz: 0.74 }, { y: 0.76, rx: 0.7, rz: 0.7 }], 20).pop();
  for (let k = 0; k < 3; k++) { const a = k * 2.094; kit.on('bronze').tint(P.bronze).push(Math.sin(a) * 0.5, 0.36, Math.cos(a) * 0.5).loft([{ y: -0.12, rx: 0.1, rz: 0.1 }, { y: 0.1, rx: 0.13, rz: 0.13 }, { y: 0.3, rx: 0.09, rz: 0.09 }], 8).pop(); }
  for (const s of [-1, 1]) kit.on('bronze').tint(P.bronze).tube(Array.from({ length: 9 }, (_, i) => new THREE.Vector3(s * (0.9 + Math.sin(i / 8 * Math.PI) * 0.22), 0.86 + i / 8 * 0.42, 0)), 0.045, 7);
  for (let k = 0; k < 14; k++) kit.piece('wood', '#7d6a4c', 0.018, 0.3, 0.018, Math.sin(k * 2.4) * 0.5 * Math.sqrt(k / 14), 1.15, Math.cos(k * 2.4) * 0.5 * Math.sqrt(k / 14), { bevel: 0, pitch: Math.sin(k) * 0.1 });
  kit.end();
  // 石燈籠四座
  for (const [x, y] of [[26, 160], [36.4, 160], [48, 166], [48, 178]]) {
    kit.frame(x, C.z, -y);
    kit.piece('stone', P.stoneDark, 0.8, 0.2, 0.8, 0, 0.08, 0, { bevel: 0.06 }); kit.post('stone', P.stone, 0.17, 1.0, 0, 0.16, 0, { top: 0.14, seg: 10 });
    kit.piece('stone', P.stone, 0.62, 0.14, 0.62, 0, 1.2, 0, { bevel: 0.05 }); kit.piece('paperWall', '#ffd9a0', 0.3, 0.3, 0.3, 0, 1.42, 0, { bevel: 0.02 });
    for (const a of [-1, 1]) for (const b of [-1, 1]) kit.piece('stone', P.stone, 0.1, 0.34, 0.1, a * 0.18, 1.42, b * 0.18, { bevel: 0.015 });
    kit.on('stone').tint(P.stone).push(0, 1.6, 0).loft([{ y: 0, rx: 0.55, rz: 0.55, pow: 4 }, { y: 0.08, rx: 0.52, rz: 0.52, pow: 4 }, { y: 0.22, rx: 0.26, rz: 0.26, pow: 4 }, { y: 0.34, rx: 0.1, rz: 0.1 }, { y: 0.44, rx: 0.12, rz: 0.12 }, { y: 0.54, rx: 0.02, rz: 0.02 }], 12).pop();
    kit.end();
  }

  // 鐘樓：土台、石階、外斜四柱
  const B = T.bell, bz = B.z, half = B.half, S = 2;
  kit.piece('stone', P.stoneDark, half * 2, S + 0.8, half * 2, B.x, bz - S / 2 - 0.42, -B.y, { bevel: 0.1 });
  floorRect(kit, 'paving', P.stone, { x0: B.x - half, x1: B.x + half, y0: B.y - half, y1: B.y + half }, bz);
  for (let i = 0; i < B.stairs; i++) { const y0 = B.stairY0 + i * (B.y - half - B.stairY0) / B.stairs, dy = (B.y - half - B.stairY0) / B.stairs, z = C.z + (i + 1) * 0.2; kit.piece('slab', P.stoneLight, B.stairX1 - B.stairX0, 0.24 + i * 0.2, dy + 0.02, (B.stairX0 + B.stairX1) / 2, z - (0.24 + i * 0.2) / 2, -(y0 + dy / 2), { bevel: 0.025 }); }
  const bh = half - 0.15;
  for (const [a, b] of [[[-bh, -bh], [B.stairX0 - 0.1 - B.x, -bh]], [[B.stairX1 + 0.1 - B.x, -bh], [bh, -bh]], [[-bh, -bh], [-bh, bh]], [[bh, -bh], [bh, bh]], [[-bh, bh], [bh, bh]]]) woodRail(kit, [B.x + a[0], B.y + a[1], bz], [B.x + b[0], B.y + b[1], bz], { h: 0.9, every: 1.5 });
  for (const [x, y] of BELL_POSTS) {
    const sx = Math.sign(x - B.x), sy = Math.sign(y - B.y), L = 5.2, lean = 0.115;
    kit.piece('stone', P.stone, 0.8, 0.26, 0.8, x, bz + 0.1, -y, { bevel: 0.07 });
    kit.on('hinoki').tint(P.hinokiOld).push(x - sx * lean * L / 2, bz + 0.2 + L / 2, -(y - sy * lean * L / 2), 0, sy * -lean, sx * lean).cyl(0.2, 0.25, L, 14).pop();
  }
  for (const z of [1.4, 4.4]) { const r = 2.75 - 0.115 * z; for (const s of [-1, 1]) { if (z > 2 || s > 0) kit.piece('hinoki', P.hinokiOld, r * 2 + 0.7, 0.26, 0.2, B.x, bz + z, -(B.y + s * r), { bevel: 0.03 }); if (z > 2) kit.piece('hinoki', P.hinokiOld, 0.2, 0.26, r * 2 + 0.7, B.x + s * r, bz + z, -B.y, { bevel: 0.03 }); } }
  kit.piece('hinoki', P.hinokiOld, 5.2, 0.42, 0.42, B.x, bz + 5.0, -B.y, { bevel: 0.04 });
  for (const [x, y] of BELL_POSTS) bracket(kit, B.x + Math.sign(x - B.x) * 2.15, bz + 5.3, -(B.y + Math.sign(y - B.y) * 2.15), 0.62);
  addRoof(kit, { width: 8.2, depth: 7.8, rise: 2.3, lift: 0.7, x: B.x, y: bz + 5.95, z: -B.y, wood: P.hinokiOld, woodMat: 'hinoki', ridge: 0.42, thick: 0.2 });
  kit.post('steel', P.steel, 0.05, 0.75, B.x, bz + 4.1, -B.y, { seg: 8 });

  // 本堂外陣：16 柱、低而大的屋頂、兩側關著的板門
  const H = T.hall, hz = H.z, hw = H.x1 - H.x0;
  floorRect(kit, 'paving', '#6d727c', { x0: H.x0, x1: H.x1, y0: H.y0, y1: H.y1 }, hz);
  for (let i = 0; i < T.hallSteps.n; i++) { const w = (T.hallSteps.x1 - T.hallSteps.x0) / 3; kit.piece('slab', P.stoneLight, w + 0.02, 0.2 * (i + 1) + 0.1, 18, T.hallSteps.x0 + (i + 0.5) * w, C.z + 0.2 * (i + 1) - (0.2 * (i + 1) + 0.1) / 2, -172, { bevel: 0.025 }); }
  for (const [a, b] of [[156, 163], [181, 188]]) kit.piece('stone', P.stoneDark, 0.6, 1.2, b - a, H.x0, hz - 0.5, -(a + b) / 2, { bevel: 0.05 });
  for (const [x, y] of HALL_POSTS) { column(kit, x, y, hz, 0.32, 4.3, '#7a6244'); bracket(kit, x, hz + 4.5, -y, 0.78, 'hinoki', '#7a6244'); }
  for (const y of [163.6, 169, 175, 180.4]) for (const z of [3.5, 4.35]) kit.piece('hinoki', '#7a6244', hw + 0.6, 0.3, 0.24, 66.4, hz + z, -y, { bevel: 0.03 });
  for (const x of [59.6, 64.2, 68.8, 73.2]) kit.piece('hinoki', '#7a6244', 0.24, 0.32, 32, x, hz + 4.05, -172, { bevel: 0.03 });
  for (const [yc, face] of [[159.4, 1], [184.6, -1]]) {
    kit.piece('wood', '#4a3726', 15.8, 4.2, 6.6, 66, hz + 2.1, -yc, { bevel: 0 });
    for (let k = 0; k < 8; k++) {
      const x = 59 + k * 2, f = -(yc + face * 3.34);
      kit.piece('wood', '#5b4632', 1.86, 2.9, 0.1, x, hz + 1.6, f, { bevel: 0.02 });
      for (let r = 0; r < 4; r++) kit.piece('wood', P.townWood, 1.84, 0.09, 0.06, x, hz + 0.45 + r * 0.78, f - face * 0.07, { bevel: 0.012 });
      kit.piece('wood', P.townWood, 0.16, 4.2, 0.18, x - 1, hz + 2.1, f - face * 0.03, { bevel: 0.02 });
      for (let b = 0; b < 9; b++) kit.piece('wood', P.townWood, 0.045, 0.72, 0.05, x - 0.8 + b * 0.2, hz + 3.5, f - face * 0.03, { bevel: 0 });
    }
    kit.piece('slab', P.stone, 16, 0.3, 0.6, 66, hz + 0.05, -(yc + face * 3.5), { bevel: 0.04 });
  }
  kit.piece('wood', '#33261b', hw + 2.2, 0.14, 33.6, 66.2, hz + 5.12, -172, { bevel: 0.02 });   // 天花
  addRoof(kit, { width: 37, depth: 21.5, rise: 5.6, lift: 0.95, x: 66, y: hz + 5.4, z: -172, yaw: Math.PI / 2, wood: '#7a6244', woodMat: 'hinoki', ribs: 0.62, rafters: 0.7, ridge: 0.75, thick: 0.3 });
  for (const y of [166.3, 177.7]) for (const x of [61.8, 71]) lanterns.add(x, y, hz + 3.9, { scale: 1.35 });

  // 北袖門
  for (const s of [-1, 1]) { column(kit, 38 + s * 2, 192, 15, 0.22, 3.3); }
  kit.piece('hinoki', P.hinokiOld, 5.2, 0.28, 0.24, 38, 18.3, -192, { bevel: 0.03 }); kit.piece('hinoki', P.hinokiOld, 4.4, 0.2, 0.18, 38, 17.6, -192, { bevel: 0.03 });
  addRoof(kit, { width: 6.4, depth: 3.0, rise: 0.95, lift: 0.35, x: 38, y: 18.6, z: -192, wood: P.hinokiOld, woodMat: 'hinoki', ridge: 0.26, thick: 0.12 });
  for (const [x, y] of [[C.x0, C.y0], [C.x0, C.y1]]) giboshi(kit, x, C.z + 2.3, y, 1.3);
  floorQuad(kit, 'paving', P.stone, [[36, 191.9, 15], [40, 191.9, 15], [40, 194, 15], [36, 194, 15]]);

  const triangles = kit.finish(group, { name: 'temple' });

  // 梵鐘與撞木：獨立節點，會動
  const bell = new THREE.Mesh(bellGeometry(), mats.bronze); bell.position.set(B.x, bz + 1.55, -B.y); bell.castShadow = true; bell.name = 'temple:bell';
  const log = new THREE.Group(), lg = new Batch(9);
  lg.tint(P.hinokiOld).push(0, -2.0, 0, 0, 0, Math.PI / 2).cyl(0.13, 0.13, 2.5, 12).pop(); lg.tint(P.steel).push(1.2, -2.0, 0, 0, 0, Math.PI / 2).cyl(0.142, 0.142, 0.16, 12).pop();
  const logMesh = new THREE.Mesh(lg.geometry(), mats.hinoki); logMesh.castShadow = true; log.add(logMesh);
  const rg = new Batch(10); rg.tint(P.rope);
  for (const x of [-0.85, 0.75]) for (const s of [-1, 1]) rg.tube([new THREE.Vector3(x, 0, s * 0.25), new THREE.Vector3(x, -1, s * 0.18), new THREE.Vector3(x, -2.0, s * 0.13)], 0.018, 5);
  rg.tube([new THREE.Vector3(-0.5, -2.12, 0), new THREE.Vector3(-0.55, -2.5, 0.05), new THREE.Vector3(-0.52, -2.95, 0.02)], 0.022, 6);
  const ropes = new THREE.Mesh(rg.geometry(), mats.rope); log.add(ropes); log.position.set(B.x - 2.35, bz + 4.25, -B.y); log.name = 'temple:log';
  group.add(bell, log);

  // 山門匾額
  const c = signCanvas(ctx.makeCanvas, '懸臺寺', { w: 384, h: 160, bg: '#1d1712', fg: '#d9b37a', size: 104 });
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.15, 0.14), [0, 1, 2, 3].map(() => mats.instWood).concat(new THREE.MeshStandardMaterial(c ? { map: Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace }), roughness: 0.8 } : { color: '#1d1712' }), mats.instWood));
  plaque.position.set(G.x, G.z + 5.5, -141.75); plaque.rotation.x = 0.16; plaque.name = 'temple:plaque'; group.add(plaque);

  let t = 0, swing = 0, ring = 0, pull = 0;
  return {
    group, triangles, bell, log,
    /** 澄撞鐘：後拉 2 數再放。phase 由鐘的倒數決定。 */
    pull(k) { pull = k; },
    strike() { swing = 1; ring = 1; pull = 0; },
    update(dt, state) {
      if (!state.calm) t += dt;
      swing = Math.max(0, swing - dt * 0.5); ring = Math.max(0, ring - dt * 0.12);
      log.rotation.z = Math.sin(t * 0.9) * 0.02 + Math.sin(t * 2.3) * 0.008 + pull * -0.3 + (swing > 0 ? Math.sin((1 - swing) * 14) * 0.16 * swing : 0);
      bell.rotation.x = Math.sin(t * 6) * 0.006 * ring; bell.rotation.z = Math.cos(t * 5.3) * 0.006 * ring;
    },
  };
}
function bellGeometry() {
  const b = new Batch(8); b.tint(P.bronze, 0.03);
  b.loft([{ y: 0, rx: 0.6, rz: 0.6 }, { y: 0, rx: 0.72, rz: 0.72 }, { y: 0.1, rx: 0.735, rz: 0.735 }, { y: 0.16, rx: 0.69, rz: 0.69 }, { y: 0.5, rx: 0.665, rz: 0.665 }, { y: 0.56, rx: 0.69, rz: 0.69 }, { y: 0.63, rx: 0.665, rz: 0.665 }, { y: 1.15, rx: 0.61, rz: 0.61 }, { y: 1.2, rx: 0.63, rz: 0.63 }, { y: 1.27, rx: 0.6, rz: 0.6 }, { y: 1.55, rx: 0.52, rz: 0.52 }, { y: 1.72, rx: 0.36, rz: 0.36 }, { y: 1.78, rx: 0.12, rz: 0.12 }], 28);
  for (let k = 0; k < 4; k++) for (let i = 0; i < 9; i++) { const a = k * Math.PI / 2 + 0.35 + (i % 3) * 0.28, y = 1.3 + Math.floor(i / 3) * 0.1, r = 0.6 - (y - 1.27) * 0.26; b.push(Math.sin(a) * r, y, Math.cos(a) * r, a).box(0.05, 0.05, 0.06, 0.02).pop(); }
  for (let k = 0; k < 4; k++) b.push(0, 0.85, 0, k * Math.PI / 2 + 0.05).push(0, 0, 0.645).box(0.05, 0.6, 0.03, 0.01).pop().pop();
  b.push(0, 0.36, 0.68).cyl(0.13, 0.13, 0.03, 14).pop(); b.push(-0.7, 0.36, 0, 0, 0, Math.PI / 2).cyl(0.13, 0.15, 0.06, 14).pop();
  b.tube(Array.from({ length: 9 }, (_, i) => new THREE.Vector3(Math.cos(i / 8 * Math.PI) * 0.17, 1.76 + Math.sin(i / 8 * Math.PI) * 0.27, 0)), 0.05, 8);
  return b.geometry();
}
