// 町外石階、石階口平台、萬板原的板、踏木、石標與邊界的亂石。
import * as THREE from 'three';
import { Batch, Kit } from './geo.js';
import { plankGeometry } from './stage.js';
import { splitInstanced, dropBottom } from './chunks.js';
import { pavedStrip, floorRect, floorQuad, stoneRail, courtWall } from './paths.js';
import { STONE_STEPS as SS, FIELD_ENTRY as FE, NORTH_PLATFORM as NP } from '../config/zones.js';
import { FIELD } from '../config/field-spec.js';
import { profileHeight, cliffX } from '../logic/town-plan.js';
import { LIP_DEPTH } from '../logic/terrain.js';
import { sampleLine, projectOnLine } from '../logic/polyline.js';
import { insideEllipse } from '../logic/field.js';
import { createRng, hash2 } from '../logic/rng.js';
import { PALETTE as P } from '../config/look.js';
import { signCanvas } from './canvas-textures.js';

export function createPlain(ctx, plan, mats, lanterns, land) {
  const group = new THREE.Group(); group.name = 'plain';
  const { field } = plan, rng = createRng(8830), o = new THREE.Object3D(), c = new THREE.Color();

  // 板：木、石各一個 InstancedMesh
  const woods = field.plates.filter((p) => p.material === 'wood'), stones = field.plates.filter((p) => p.material === 'stone');
  const cw = FIELD.cell.x, cd = FIELD.cell.y;
  const wood = new THREE.InstancedMesh(plankGeometry(cw, 0.34, cd), mats.plateWood, woods.length);
  const stoneGeo = new Batch(6); stoneGeo.tint('#ffffff', 0).push(0, -0.2, 0).box(cw - 0.02, 0.4, cd - 0.025, 0.022).pop();
  const flat = (w, h, d, y = 0) => { const b = new Batch(6); b.tint('#ffffff', 0).push(0, y, 0).box(w, h, d, 0).pop(); return b.geometry(); };
  const stone = new THREE.InstancedMesh(dropBottom(stoneGeo.geometry()), mats.plateStone, stones.length);
  const cNew = new THREE.Color(P.hinokiNew), cOld = new THREE.Color(P.hinokiOld), cFrost = new THREE.Color(P.frost), sA = new THREE.Color(P.stoneLight), sB = new THREE.Color(P.stone), sC = new THREE.Color(P.stoneDark);
  const slot = new Map(), wants = [], gray = new THREE.Color();
  const woodColor = (p) => {
    const t = hash2(p.ix, p.iy, 41);
    c.copy(cOld).lerp(cNew, t * t).multiplyScalar(0.8 + hash2(p.ix, p.iy, 42) * 0.28);
    c.lerp(gray.setScalar(c.r * 0.3 + c.g * 0.59 + c.b * 0.11), 0.16);   // 風化：低角度的暖陽會再加一層橘，底色先收
    if (p.state === 'frost_muffled') c.lerp(cFrost, 0.62);
    if (p.state === 'wedged') c.multiplyScalar(0.72);
    return c;
  };
  const put = (mesh, p, i) => {
    wants.push([p.id, mesh, i]);
    o.position.set(p.x, p.y, p.z); o.rotation.set((hash2(p.ix, p.iy, 43) - 0.5) * 0.006, hash2(p.ix, p.iy, 44) < 0.5 ? Math.PI : 0, (hash2(p.ix, p.iy, 45) - 0.5) * 0.008); o.scale.set(1, 1, 1); o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  };
  woods.forEach((p, i) => { put(wood, p, i); wood.setColorAt(i, woodColor(p)); });
  stones.forEach((p, i) => { put(stone, p, i); const t = hash2(p.ix, p.iy, 46); stone.setColorAt(i, (t < 0.35 ? c.copy(sA) : t < 0.8 ? c.copy(sB) : c.copy(sC)).multiplyScalar(0.86 + hash2(p.ix, p.iy, 47) * 0.2)); });
  wood.name = 'plain:wood'; stone.name = 'plain:stone';
  for (const m of [wood, stone]) m.castShadow = m.receiveShadow = true;
  // 木板切成 80 m、石板 50 m 的格子；石板的倒角只在近處畫，遠處五個面就夠
  const woodCells = splitInstanced(wood, group, { size: 80 }), stoneCells = splitInstanced(stone, group, { size: 50, far: dropBottom(flat(cw - 0.02, 0.4, cd - 0.025, -0.2)), farAt: 22 });
  for (const [id, mesh, i] of wants) slot.set(id, (mesh === wood ? woodCells : stoneCells).slot(i));

  // 踏木：0.4 m 高差處的半階
  const lips = field.plates.filter((p) => p.lip), lg = new Batch(7); lg.tint('#ffffff', 0).push(0, 0.1 - 0.11, 0).box(cw - 0.03, 0.22, LIP_DEPTH - 0.02, 0.025).pop();
  const lip = new THREE.InstancedMesh(lg.geometry(), mats.instHinoki, lips.length);
  lips.forEach((p, i) => { o.rotation.set(0, 0, 0); o.position.set(p.x, p.y + 0.1, p.z - p.lip * (cd / 2 - LIP_DEPTH / 2)); o.updateMatrix(); lip.setMatrixAt(i, o.matrix); lip.setColorAt(i, c.set('#8d6f49').multiplyScalar(0.85 + hash2(p.ix, p.iy, 48) * 0.3)); });
  lip.receiveShadow = true; lip.name = 'plain:lips'; const lipCells = splitInstanced(lip, group, { size: 120, far: flat(cw - 0.03, 0.22, LIP_DEPTH - 0.02, -0.01), farAt: 18 });

  // 橢圓外圈：翹起疊壓的石板與舊板，2–4 m 高，走不上去
  const slabs = [];
  for (let i = 0; i < 620; i++) {
    const a = i / 620 * Math.PI * 2, E = FIELD.ellipse;
    for (let k = 0; k < 3; k++) {
      const r = 1.012 + k * 0.022 + rng() * 0.018, x = E.x + Math.cos(a + rng() * 0.01) * E.a * r, y = E.y + Math.sin(a + rng() * 0.01) * E.b * r;
      if (insideEllipse(x, y) || (y < 266 && x > 2 && x < 26) || (y > 420 && Math.abs(x) < 13.5) || x > cliffX(y) - 0.6 || y > 432.5) continue;
      const g = plan.field.nearest(x, -y).y, h = 0.5 + k * 1.05 + rng() * 1.1;
      slabs.push({ x, y, z: g + h * 0.42, h, a, k });
    }
  }
  const sg = new Batch(8); sg.tint('#ffffff', 0).box(1, 1, 1, 0.05);
  const heap = new THREE.InstancedMesh(sg.geometry(), mats.instStone, slabs.length);
  slabs.forEach((s, i) => {
    o.position.set(s.x, s.z, -s.y); o.rotation.set((rng() - 0.5) * 0.7, s.a + Math.PI / 2 + (rng() - 0.5) * 0.8, (rng() - 0.5) * 0.6); o.scale.set(1.1 + rng() * 1.5, s.h + 0.6, 0.35 + rng() * 0.6); o.updateMatrix();
    heap.setMatrixAt(i, o.matrix); heap.setColorAt(i, rng() < 0.05 ? c.set('#6b6155') : c.set(rng() < 0.5 ? P.stone : P.stoneDark).multiplyScalar(0.8 + rng() * 0.3));
  });
  o.scale.set(1, 1, 1);
  heap.receiveShadow = true; heap.name = 'plain:heap'; const heapCells = splitInstanced(heap, group, { size: 80, far: flat(1, 1, 1), farAt: 24 });

  const kit = new Kit(mats, 61);
  // 町外石階：中心線左右各 2 m，級與級之間是石板
  const line = sampleLine([[38, 190, 15], ...SS.line, [14, 247, 8]], 0.5), cx = (y) => { let b = line[0]; for (const p of line) if (Math.abs(p.y - y) < Math.abs(b.y - y)) b = p; return b.x + (y - b.y) * -0.3; };
  const edge = (y, s) => { for (let k = 0, x = cx(y); k < 60; k++) { x += s * 0.05; if (projectOnLine(line, x, y).d >= SS.width / 2) return x; } return cx(y) + s * 2.2; };
  const height = (y) => profileHeight(SS.profile, SS.flights, y);
  pavedStrip(kit, { y0: 194, y1: 246.1, left: (y) => edge(y, -1), right: (y) => edge(y, 1), height, flights: SS.flights, mat: 'paving', step: 1.5 });
  const L = SS.landing;
  for (let i = 0; i < 28; i++) { const a = i / 28 * 6.2832, b = (i + 1) / 28 * 6.2832; floorQuad(kit, 'paving', P.stone, [[L.x, L.y, L.z + 0.004], [L.x + Math.sin(b) * L.r, L.y + Math.cos(b) * L.r, L.z + 0.004], [L.x + Math.sin(a) * L.r, L.y + Math.cos(a) * L.r, L.z + 0.004]].reverse()); kit.piece('stone', P.stoneDark, L.r * 0.235, 1.3, 0.24, L.x + Math.sin((a + b) / 2) * (L.r + 0.02), L.z - 0.62, -(L.y + Math.cos((a + b) / 2) * (L.r + 0.02)), { yaw: (a + b) / 2, bevel: 0.05 }); }
  for (let y = 195; y < 245; y += 2.6) for (const s of [-1, 1]) { if (Math.abs(y - L.y) < 4.6) continue; const x = edge(y, s) + s * 0.18; kit.piece('stone', P.stone, 0.26, 0.9, 0.26, x, height(y) + 0.2, -y, { bevel: 0.05 }); kit.piece('stone', P.stoneLight, 0.32, 0.1, 0.32, x, height(y) + 0.68, -y, { bevel: 0.04 }); }
  for (let y = 195; y < 242.4; y += 2.6) for (const s of [-1, 1]) {   // 麻繩欄
    if (Math.abs(y - L.y) < 5 || Math.abs(y + 2.6 - L.y) < 4.6) continue;
    const a = [edge(y, s) + s * 0.18, y, height(y) + 0.55], b = [edge(y + 2.6, s) + s * 0.18, y + 2.6, height(y + 2.6) + 0.55];
    kit.on('rope').tint(P.rope).tube(Array.from({ length: 6 }, (_, i) => { const t = i / 5; return new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t - Math.sin(t * Math.PI) * 0.16, -(a[1] + (b[1] - a[1]) * t)); }), 0.028, 6);
  }

  // 石階口平台與接到板原的石階
  const E = FE.platform, S = FE.stairs;
  floorRect(kit, 'paving', P.stone, E);
  kit.piece('stone', P.stoneDark, E.x1 - E.x0 + 0.5, 4, E.y1 - E.y0 + 0.4, 14, E.z - 2.02, -252, { bevel: 0.08 });
  for (const [a, b] of [[[E.x0, E.y0], [E.x0, E.y1]], [[E.x1, E.y0], [E.x1, E.y1]], [[E.x0, E.y1], [S.x0, E.y1]], [[S.x1, E.y1], [E.x1, E.y1]], [[E.x0, E.y0], [11.6, E.y0]], [[16.6, E.y0], [E.x1, E.y0]]]) stoneRail(kit, [...a, E.z], [...b, E.z], { h: 0.8, every: 2.6 });
  for (let i = 0; i < S.n; i++) { const d = (S.y1 - S.y0) / S.n, z = S.z0 - i * (S.z0 - S.z1) / S.n; kit.piece('slab', i === S.n - 1 ? P.stoneLight : P.stone, S.x1 - S.x0, 1.4, d + 0.02, (S.x0 + S.x1) / 2, z - 0.7, -(S.y0 + (i + 0.5) * d), { bevel: 0.03 }); }
  for (const x of [S.x0 - 0.02, S.x1 + 0.02]) kit.piece('stone', P.stone, 0.34, 0.5, 5.3, x, 7.2, -(S.y0 + S.y1) / 2, { pitch: -Math.atan2(S.z0 - S.z1, S.y1 - S.y0) * -1, bevel: 0.05 });
  // 告示與試音架
  const [rx, ry] = [18.8, 254.6];
  for (const s of [-1, 1]) { kit.piece('wood', P.townWood, 0.14, 1.5, 0.14, rx + s * 2.15, E.z + 0.72, -ry, { bevel: 0.02 }); kit.piece('wood', P.townWood, 0.12, 0.1, 0.9, rx + s * 2.15, E.z + 0.08, -ry, { bevel: 0.02 }); }
  for (const z of [0.62, 1.42]) kit.piece('wood', P.townWood, 4.6, 0.1, 0.12, rx, E.z + z, -ry, { bevel: 0.02 });
  kit.piece('wood', P.townWood, 0.1, 2.3, 0.1, 9.2, E.z + 1.1, -256.2, { bevel: 0.02 }); kit.piece('tile', P.tile, 1.5, 0.07, 0.42, 9.2, E.z + 2.3, -256.2, { bevel: 0.02 });
  // 石標
  FIELD.markers.forEach(([x, y]) => {
    const z = plan.groundAt(x, -y).y;
    kit.piece('stone', P.stoneLight, 0.42, 1.5, 0.42, x, z + 0.45, -y, { bevel: 0.05, yaw: 0.12 });
    kit.piece('stone', P.stoneDark, 0.72, 0.24, 0.72, x, z + 0.02, -y, { bevel: 0.06, yaw: 0.12 });
    kit.on('rope').tint(P.rope).push(x, z + 0.92, -y, 0.12).loft([{ y: -0.05, rx: 0.25, rz: 0.25, pow: 5 }, { y: 0, rx: 0.28, rz: 0.28, pow: 5 }, { y: 0.05, rx: 0.25, rz: 0.25, pow: 5 }], 16, false, false).pop();
    kit.on('rope').tint(P.rope).tube([new THREE.Vector3(x + 0.1, z + 0.92, -y + 0.27), new THREE.Vector3(x + 0.12, z + 0.72, -y + 0.31), new THREE.Vector3(x + 0.09, z + 0.55, -y + 0.29)], 0.022, 5);
  });
  // 北出口平台與通往坂口的矮牆
  floorRect(kit, 'paving', P.stone, NP);
  kit.piece('stone', P.stoneDark, NP.x1 - NP.x0 + 0.3, 2.4, NP.y1 - NP.y0 + 0.2, 0, NP.z - 1.22, -(NP.y0 + NP.y1) / 2, { bevel: 0.06 });
  for (const [a, b] of [[[-12, 434], [-8, 434]], [[8, 434], [12, 434]]]) courtWall(kit, a, b, { z: 12, h: 1.1 });
  // 崖邊欄杆（板原東緣）
  for (let y = 292; y < 388; y += 12) stoneRail(kit, [Math.min(cliffX(y) - 0.3, 73.3), y, land.at(cliffX(y) - 1.5, y) + 0.2], [Math.min(cliffX(y + 12) - 0.3, 73.3), y + 12, land.at(cliffX(y + 12) - 1.5, y + 12) + 0.2], { h: 0.9, every: 3 });
  const triangles = kit.finish(group, { name: 'plain' });

  // 告示與石標上的字
  const signs = [['路未定　坂口封繩', 9.2, 256.08, E.z + 1.72, 1.1, 0.6, '#d8c39a', '#241a12', 46, Math.PI], ...FIELD.markers.map(([x, y], i) => ['一二三'[i], x, y, plan.groundAt(x, -y).y + 1.206, 0.34, 0.34, '#a9b0ba', '#23272e', 170, null])];
  for (const [t, x, y, z, w, h, bg, fg, size, yaw] of signs) {
    const cv = signCanvas(ctx.makeCanvas, t, { w: yaw == null ? 256 : 512, h: 256, bg, fg, size }), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial(cv ? { map: Object.assign(new THREE.CanvasTexture(cv), { colorSpace: THREE.SRGBColorSpace }), roughness: 0.9 } : { color: bg }));
    m.position.set(x, z, -y); if (yaw == null) m.rotation.set(-Math.PI / 2, 0, 0.12); else m.rotation.y = 0; m.name = 'plain:sign'; group.add(m);
  }
  return {
    group, triangles,
    /** 依玩家位置換遠近幾何；離板原遠時不投影。 */
    update(p, cast) { for (const k of [woodCells, stoneCells, lipCells, heapCells]) k.update(p); woodCells.setCast(cast); stoneCells.setCast(cast); },
    /** 板況改變（打楔）時更新顏色。 */
    refresh(id) { const s = slot.get(id), p = field.byId(id); if (s && p?.material === 'wood') { s.mesh.setColorAt(s.i, woodColor(p)); s.mesh.instanceColor.needsUpdate = true; } },
    /** 踩下去的那片板下沉 1.2 cm 再彈回。 */
    press(id, k) { const s = slot.get(id), p = field.byId(id); if (!s || !p) return; s.mesh.getMatrixAt(s.i, o.matrix); o.matrix.elements[13] = p.y - 0.018 * k; s.mesh.setMatrixAt(s.i, o.matrix); s.mesh.instanceMatrix.needsUpdate = true; },
  };
}
