// 轉移門廣場、門前町坡道、板屋。
import * as THREE from 'three';
import { Kit } from './geo.js';
import { addRoof } from './roof.js';
import { splitMerged } from './chunks.js';
import { buildHouse } from './house.js';
import { pavedStrip, floorRect, floorQuad, stoneRail } from './paths.js';
import { PLAZA, SLOPE } from '../config/zones.js';
import { slopeCenterX, slopeHeight, slopeRamp, cliffX, SHOP } from '../logic/town-plan.js';
import { SAMPLE_BOARDS } from '../logic/world-plan.js';
import { PALETTE as P } from '../config/look.js';
import { signCanvas } from './canvas-textures.js';
import { createRng } from '../logic/rng.js';

const SIGNS = ['霜宿', '線香', '麻繩', '燈油', '木桶', '湯'];

export function createTown(ctx, plan, mats, lanterns) {
  const group = new THREE.Group(); group.name = 'town';
  const kit = new Kit(mats, 1), rng = createRng(8820), bars = [], noren = [], sign = [];
  const out = {
    noren, sign,
    bar(x, y, z, w, h, d, house, color) { bars.push({ x, y, z, w, h, d, house, color }); },
    lantern(x, y, z, i) { lanterns.add(x, y, z, { on: i % 7 !== 3, scale: 0.95 }); },
  };
  plan.houses.forEach((h, i) => buildHouse(kit, h, i, out));

  // 廣場鋪面：外框、環形嵌石與轉移門的石壇
  const Z = PLAZA;
  floorRect(kit, 'paving', P.stone, { x0: Z.x0, x1: Z.x1, y0: Z.y0, y1: Z.y1 }, 0);
  for (const [a, b] of [[2.9, 3.25], [5.4, 5.6], [7.6, 8.0]]) for (let i = 0; i < 40; i++) {
    const t = i / 40 * 6.2832, u = (i + 1) / 40 * 6.2832, q = (r, k) => [Math.sin(k) * r, Math.cos(k) * r, 0.012];
    if (b < 8.1) floorQuad(kit, 'slab', b < 3.3 ? P.steelBright : P.stoneDark, [q(a, u), q(a, t), q(b, t), q(b, u)].reverse());
  }
  for (const [x0, x1, y0, y1] of [[Z.x0 - 0.3, Z.x0 + 0.2, Z.y0, Z.y1], [Z.x1 - 0.2, Z.x1 + 0.5, Z.y0, Z.y1], [Z.x0, Z.x1, Z.y0 - 0.3, Z.y0 + 0.2]]) kit.piece('stone', P.stoneDark, x1 - x0, 1.6, y1 - y0, (x0 + x1) / 2, -0.72, -(y0 + y1) / 2, { bevel: 0.05 });
  // 轉移門：兩根鉚接鋼柱夾檜木門楣，門後地面嵌一圈亮鋼
  for (const s of [-1, 1]) {
    kit.piece('stone', P.stoneDark, 1.0, 0.5, 1.0, s * 2.5, 0.2, 0.8, { bevel: 0.08 });
    kit.post('steel', P.steel, 0.27, 4.5, s * 2.5, 0.4, 0.8, { top: 0.22, seg: 12 });
    for (const y of [0.7, 2.2, 3.7]) kit.post('bright', P.steelBright, 0.31, 0.12, s * 2.5, y, 0.8, { seg: 16 });
    for (let r = 0; r < 3; r++) for (let k = 0; k < 8; k++) kit.piece('bright', P.rivet, 0.05, 0.05, 0.05, s * 2.5 + Math.sin(k * 0.785) * 0.27, 1.2 + r * 0.9, 0.8 + Math.cos(k * 0.785) * 0.27, { yaw: k * 0.785, bevel: 0.015 });
  }
  kit.piece('hinoki', P.hinokiOld, 6.8, 0.36, 0.42, 0, 5.0, 0.8, { bevel: 0.05 }); kit.piece('lacquer', P.lacquer, 7.5, 0.2, 0.62, 0, 5.3, 0.8, { bevel: 0.05 });
  kit.piece('hinoki', P.hinokiOld, 5.4, 0.24, 0.24, 0, 4.2, 0.8, { bevel: 0.03 });
  kit.piece('wood', '#5a4632', 1.2, 0.62, 0.1, 0, 4.62, 0.52, { bevel: 0.03 });
  for (const s of [-1, 1]) lanterns.add(s * 1.7, -0.8, 4.1, { scale: 1.2 });
  // 下層階梯亭：封板的方亭，裝飾用
  kit.frame(-12, 0, 4);
  kit.piece('stone', P.stoneDark, 4.9, 0.5, 4.9, 0, 0.1, 0, { bevel: 0.08 });
  for (const a of [-1, 1]) for (const b of [-1, 1]) { kit.post('wood', P.townWood, 0.14, 2.9, a * 2.05, 0.35, b * 2.05, { seg: 10 }); kit.piece('slab', P.stone, 0.44, 0.16, 0.44, a * 2.05, 0.4, b * 2.05, { bevel: 0.05 }); }
  for (let k = 0; k < 9; k++) kit.piece('wood', '#4d3826', 0.4, 0.1, 3.4, (k - 4) * 0.42, 0.42, 0, { bevel: 0.015 });
  for (const s of [-1, 1]) kit.piece('steel', P.steel, 3.9, 0.07, 0.16, 0, 0.5, s * 1.0, { bevel: 0.02 });
  for (const s of [-1, 1]) { kit.piece('wood', P.townWood, 4.3, 0.16, 0.14, 0, 3.15, s * 2.05, { bevel: 0.02 }); kit.piece('wood', P.townWood, 0.14, 0.16, 4.3, s * 2.05, 3.15, 0, { bevel: 0.02 }); }
  addRoof(kit, { width: 6.2, depth: 6.0, rise: 1.5, lift: 0.5, y: 3.35 });
  kit.end();

  // 坡道
  const west = (y) => (y > SHOP.yardY0 && y < SHOP.yardY1 ? SHOP.x1 - 0.2 : slopeCenterX(y) - 5.4), east = (y) => (y < 60 ? Math.min(15.7, cliffX(y) - 0.4) : slopeCenterX(y) + 5.4);
  pavedStrip(kit, { y0: 22, y1: 75.6, left: west, right: east, height: slopeHeight, flights: SLOPE.flights.slice(0, 1) });
  pavedStrip(kit, { y0: 75.6, y1: 85.4, left: () => SHOP.x1 - 0.2, right: east, height: slopeHeight });
  pavedStrip(kit, { y0: 85.4, y1: 140, left: west, right: east, height: slopeHeight, flights: SLOPE.flights.slice(1, 2) });
  // 緣石與排水溝沿兩側走
  for (let y = 22; y < 140; y += 2) for (const s of [-1, 1]) {
    if (s < 0 && y > 74 && y < 86) continue;
    if ((y >= 53.5 && y < 60.5) || (y >= 95.5 && y < 104.5)) continue;
    const a = [slopeCenterX(y) + s * 4.05, y], b = [slopeCenterX(y + 2) + s * 4.05, y + 2], za = slopeRamp(y), zb = slopeRamp(y + 2);
    kit.piece('stone', P.stoneLight, 0.24, 0.16, Math.hypot(2, b[0] - a[0], zb - za) - 0.03, (a[0] + b[0]) / 2, (za + zb) / 2 + 0.01, -(y + 1), { yaw: Math.atan2(-(b[0] - a[0]), 2), pitch: Math.atan2(zb - za, 2), bevel: 0.04 });
  }
  // 崖邊石欄杆與立燈
  stoneRail(kit, [15.7, Z.y0, 0], [15.7, 22, 0], { h: 1.05 });
  for (const [a, b] of [[22, 38], [38, 54], [54, 60]]) stoneRail(kit, [15.7 + (cliffX(60) - 0.45 - 15.7) * (a - 22) / 38, a, slopeRamp(a)], [15.7 + (cliffX(60) - 0.45 - 15.7) * (b - 22) / 38, b, slopeRamp(b)], { h: 1.05 });
  const standing = [];
  for (let y = 3; y <= 58; y += 6) if (y > 22) standing.push([Math.min(15.05, cliffX(y) - 1.1), y, slopeHeight(y)]);
  standing.push([-7.4, 9.5, 0]);
  for (const [x, y, z] of standing) {
    kit.piece('stone', P.stoneDark, 0.44, 0.4, 0.44, x, z + 0.1, -y, { bevel: 0.06 });
    kit.post('wood', P.townWood, 0.065, 2.6, x, z + 0.2, -y, { seg: 8 });
    kit.piece('wood', P.townWood, 0.07, 0.07, 0.7, x, z + 2.7, -y + 0.2, { bevel: 0.015 }); kit.piece('tile', P.tile, 0.5, 0.08, 0.95, x, z + 2.86, -y + 0.18, { bevel: 0.03 });
    lanterns.add(x, y - 0.42, z + 2.66, { scale: 1.05 });
  }
  // 屋與屋之間的板圍
  const inHouse = (x, y) => plan.houses.some((h) => { const c = Math.cos(h.yaw), s = Math.sin(h.yaw), dx = x - h.x, dz = -y + h.y; return Math.abs(dx * c - dz * s) < h.w / 2 + 0.1 && Math.abs(dx * s + dz * c) < h.d / 2 + 0.5; });
  for (let y = 23; y < 140; y += 0.5) for (const s of [-1, 1]) {
    if ((s > 0 && y < 60.4) || (s < 0 && y > 74.6 && y < 86)) continue;
    const x = slopeCenterX(y) + s * 5.5; if (inHouse(x, y) || inHouse(x + s * 0.6, y)) continue;
    const z = slopeRamp(y);
    kit.piece('wood', '#5b4632', 0.06, 1.75 + rng() * 0.08, 0.46, x, z + 0.75, -y, { bevel: 0.01, jitter: 0.16 });
    if (Math.round(y * 2) % 4 === 0) kit.piece('wood', P.townWood, 0.14, 2.1, 0.14, x + s * 0.08, z + 0.8, -y, { bevel: 0.02 });
    kit.piece('wood', P.townWood, 0.12, 0.08, 0.54, x, z + 1.66, -y, { bevel: 0.015 });
  }
  for (const s of [-1, 1]) for (let x = 5.6; x < 15.5; x += 0.52) if (s < 0) kit.piece('wood', '#5b4632', 0.48, 1.5, 0.06, s * x, 0.7, -22.2, { bevel: 0.01, jitter: 0.16 });

  buildShop(kit, lanterns, rng);
  const triangles = kit.finish(group, { name: 'town' });
  for (const m of [...group.children]) if (/^town:(wood|tile|slab)$/.test(m.name)) splitMerged(m, group, 48);

  // 格子條
  const box = new THREE.BoxGeometry(1, 1, 1), grid = new THREE.InstancedMesh(box, mats.instWood, bars.length), o = new THREE.Object3D(), p = new THREE.Object3D(), c = new THREE.Color();
  p.rotation.order = 'YXZ'; p.add(o);
  bars.forEach((b, i) => {
    p.position.set(b.house.x, b.house.z, -b.house.y); p.rotation.y = b.house.yaw; o.position.set(b.x, b.y, b.z); o.scale.set(b.w, b.h, b.d); p.updateMatrixWorld(true);
    grid.setMatrixAt(i, o.matrixWorld); grid.setColorAt(i, c.set(b.color).multiplyScalar(0.85 + rng() * 0.3));
  });
  grid.name = 'town:lattice'; grid.receiveShadow = true; grid.computeBoundingSphere(); group.add(grid);

  // 暖簾：每面五片布條，頂端固定，隨風擺
  const uTime = { value: 0 }, strips = noren.flatMap((n) => Array.from({ length: 5 }, (_, k) => ({ ...n, k })));
  const cloth = mats.cloth.clone(); cloth.vertexColors = false;
  cloth.onBeforeCompile = (s) => { s.uniforms.uTime = uTime; s.vertexShader = `uniform float uTime;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat k = -position.y; float ph = instanceMatrix[3].x * 2.1 + instanceMatrix[3].z * 1.7; transformed.z += k * k * (sin(uTime * 1.6 + ph) * .22 + sin(uTime * 3.7 + ph * 1.9 + k * 3.) * .06);'); };
  cloth.customProgramCacheKey = () => 'f088-noren';
  const plane = new THREE.PlaneGeometry(1, 1, 1, 6); plane.translate(0, -0.5, 0);
  const flags = new THREE.InstancedMesh(plane, cloth, Math.max(1, strips.length));
  strips.forEach((s, i) => { p.position.set(s.x, s.z, -s.y); p.rotation.y = s.yaw; o.position.set((s.k - 2) * s.w / 5, 0, 0); o.scale.set(s.w / 5 * 0.96, 0.78 + (s.k === 2 ? 0.05 : 0), 1); p.updateMatrixWorld(true); flags.setMatrixAt(i, o.matrixWorld); flags.setColorAt(i, c.set(s.color).multiplyScalar(0.92 + (s.k % 2) * 0.12)); });
  flags.name = 'town:noren'; flags.computeBoundingSphere(); group.add(flags);

  // 招牌字：六個詞做成一張圖集
  const atlas = ctx.makeCanvas?.(768, 256);
  if (atlas) {
    const g = atlas.getContext('2d');
    SIGNS.forEach((t, i) => g.drawImage(signCanvas(ctx.makeCanvas, t, { w: 128, h: 256, bg: '#6d5136', fg: '#17110c', size: 92, vertical: true }), i * 128, 0));
    const tex = new THREE.CanvasTexture(atlas); tex.colorSpace = THREE.SRGBColorSpace;
    const pos = [], uv = [], q = new THREE.Vector3();
    for (const s of sign) for (const side of [-1, 1]) {
      p.position.set(s.h.x, s.h.z, -s.h.y); p.rotation.y = s.h.yaw; p.updateMatrixWorld(true);
      const x = s.x + side * 0.052, v = [[-0.2, -0.6], [0.2, -0.6], [0.2, 0.6], [-0.2, -0.6], [0.2, 0.6], [-0.2, 0.6]];
      for (const [a, b] of v) { q.set(x, s.y + b, s.z - a * side).applyMatrix4(p.matrixWorld); pos.push(q.x, q.y, q.z); uv.push((s.k + (a + 0.2) / 0.4) / 6, (b + 0.6) / 1.2); }
    }
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g2.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g2.computeVertexNormals();
    const m = new THREE.Mesh(g2, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })); m.name = 'town:signs'; group.add(m);
  }
  return { group, triangles, update(dt, state) { if (!state.calm) uTime.value += dt; } };
}

/** 板屋：敞口的刨板工坊。門面朝東，門口一排三片樣板。 */
function buildShop(kit, lanterns, rng) {
  const S = SHOP, cx = (S.x0 + S.x1) / 2, cy = (S.y0 + S.y1) / 2, w = S.x1 - S.x0, d = S.y1 - S.y0, z = S.z, W = P.townWood, H = 3.3;
  kit.piece('stone', P.stoneDark, w + 0.5, 2.6, d + 0.5, cx, z - 1.42, -cy, { bevel: 0.06 });
  for (let i = 0; i < 21; i++) kit.piece('hinoki', P.hinokiOld, w - 0.1, 0.12, d / 21 - 0.015, cx, z - 0.06, -(S.y0 + (i + 0.5) * d / 21), { bevel: 0.012, jitter: 0.14 });
  const post = (x, y) => { kit.piece('wood', W, 0.24, H + 0.3, 0.24, x, z + H / 2, -y, { bevel: 0.03 }); kit.piece('slab', P.stone, 0.42, 0.12, 0.42, x, z + 0.04, -y, { bevel: 0.04 }); };
  for (const x of [S.x0 + 0.1, S.x0 + w / 3, S.x0 + w * 2 / 3, S.x1 - 0.1]) for (const y of [S.y0 + 0.1, S.y1 - 0.1]) post(x, y);
  post(S.x1 - 0.1, S.doorY0 - 0.12); post(S.x1 - 0.1, S.doorY1 + 0.12);
  // 牆：北、南、西為橫板，東面門口兩側半牆
  for (let r = 0; r < 11; r++) {
    const y = z + 0.2 + r * 0.29;
    for (const yy of [S.y0, S.y1]) kit.piece('wood', '#5b4632', w - 0.1, 0.275, 0.09, cx, y, -yy, { bevel: 0.012, jitter: 0.14 });
    kit.piece('wood', '#5b4632', 0.09, 0.275, d - 0.1, S.x0, y, -cy, { bevel: 0.012, jitter: 0.14 });
    for (const [a, b] of [[S.y0, S.doorY0 - 0.2], [S.doorY1 + 0.2, S.y1]]) kit.piece('wood', '#5b4632', 0.09, 0.275, b - a, S.x1, y, -(a + b) / 2, { bevel: 0.012, jitter: 0.14 });
  }
  for (const y of [S.y0, S.y1, cy]) kit.piece('wood', W, w + 0.5, 0.3, 0.24, cx, z + H, -y, { bevel: 0.03 });
  for (const x of [S.x0, cx, S.x1]) kit.piece('wood', W, 0.24, 0.3, d + 0.5, x, z + H - 0.05, -cy, { bevel: 0.03 });
  addRoof(kit, { width: d + 1.8, depth: w + 2.4, rise: 2.5, lift: 0.5, x: cx, y: z + H + 0.3, z: -cy, yaw: Math.PI / 2 });
  kit.piece('stone', P.stoneLight, 1.0, 0.24, S.doorY1 - S.doorY0, S.x1 + 0.45, (z + slopeHeight(81)) / 2 - 0.12, -(S.doorY0 + S.doorY1) / 2, { bevel: 0.05 });
  // 刨台、刨花、成疊的板
  kit.piece('wood', '#7a5b3c', 0.5, 0.14, 2.7, -4.4, z + 0.76, -80.4, { bevel: 0.03 });
  for (const s of [-1, 1]) for (const k of [-1, 1]) kit.piece('wood', '#5b4632', 0.1, 0.74, 0.1, -4.4 + k * 0.17, z + 0.36, -80.4 + s * 1.1, { roll: k * 0.12, bevel: 0.015 });
  kit.piece('hinoki', P.hinokiNew, 0.4, 0.07, 1.9, -4.4, z + 0.87, -80.4, { bevel: 0.012 });
  for (let i = 0; i < 46; i++) { const r = 0.03 + rng() * 0.04, a = rng() * 6.28; kit.on('hinoki').tint(P.hinokiNew, 0.15).push(-4.2 + (rng() - 0.3) * 1.5, z + 0.03 + rng() * 0.03, -80.4 + (rng() - 0.5) * 2.6, a, Math.PI / 2 * (rng() < 0.6 ? 1 : 0.4)).loft([{ y: -0.03, rx: r, rz: r }, { y: 0.03, rx: r * 0.9, rz: r * 0.9 }], 7, false, false, 1, 4.6, a).pop(); }
  for (const [x, y, n] of [[-9.6, 76.6, 9], [-7.2, 76.5, 6], [-9.7, 83.4, 7]]) for (let k = 0; k < n; k++) kit.piece('hinoki', k % 3 ? P.hinokiNew : P.hinokiOld, 1.8, 0.085, 0.84, x + (rng() - 0.5) * 0.06, z + 0.09 + k * 0.105, -y + (rng() - 0.5) * 0.05, { bevel: 0.012, yaw: (rng() - 0.5) * 0.04 });
  for (let k = 0; k < 9; k++) kit.piece('hinoki', k % 2 ? P.hinokiNew : P.hinokiOld, 0.62, 2.5, 0.07, S.x0 + 0.5 + k * 0.68, z + 1.24, -(S.y1 - 0.45) + 0.14, { pitch: -0.13, bevel: 0.012 });
  // 牆上的工具：鋸、槌、T 形調音鍵
  for (let k = 0; k < 6; k++) { const x = -6.6 + k * 0.62, y = -(S.y0 + 0.12); kit.piece('wood', '#7a5b3c', 0.045, 0.5, 0.045, x, z + 1.75, y, { bevel: 0.01 }); kit.piece('steel', P.rivet, k % 3 === 0 ? 0.3 : 0.14, k % 3 === 1 ? 0.42 : 0.08, 0.05, x, z + (k % 3 === 1 ? 1.36 : 2.0), y, { bevel: 0.012 }); }
  kit.piece('wood', W, 4.2, 0.08, 0.1, -5.0, z + 2.12, -(S.y0 + 0.1), { bevel: 0.015 });
  // 樣板架
  SAMPLE_BOARDS.shop.forEach(([x, y, gz]) => {
    for (const s of [-1, 1]) { kit.piece('wood', W, 0.09, 0.74, 0.09, x - 0.24, gz + 0.32, -y + s * 0.34, { roll: 0.1, bevel: 0.012 }); kit.piece('wood', W, 0.09, 0.74, 0.09, x + 0.24, gz + 0.32, -y + s * 0.34, { roll: -0.1, bevel: 0.012 }); kit.piece('wood', W, 0.6, 0.07, 0.08, x, gz + 0.66, -y + s * 0.34, { bevel: 0.012 }); }
  });
  kit.piece('wood', '#6d5136', 0.12, 0.62, 1.9, S.x1 + 0.12, z + 2.86, -(S.doorY0 + S.doorY1) / 2, { bevel: 0.03 });
  lanterns.add(S.x1 + 0.5, S.doorY1 + 0.1, z + 2.75, { scale: 1.05 }); lanterns.add(-5.2, 78.2, z + 2.9, { scale: 0.9 });
}
