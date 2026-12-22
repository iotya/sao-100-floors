// 大舞台：980 片正音板、三面欄杆、30 根懸造立柱與三層貫材；6 根剝皮露出鋼芯。
import * as THREE from 'three';
import { Batch, Kit } from './geo.js';
import { woodRail } from './paths.js';
import { TEMPLE as T } from '../config/zones.js';
import { columnFoot } from '../logic/land.js';
import { hash2 } from '../logic/rng.js';
import { PALETTE as P } from '../config/look.js';

/** 一片板：實際尺寸的倒角薄板，頂面 UV 用整張板紋。woodRatio 讓相鄰板略有縫。 */
/** 板：頂面用整張板紋；側面取板紋中段的端木紋、壓暗去彩，不會取到扣件。 */
export function plankGeometry(w, h, d) {
  const g = new THREE.BoxGeometry(w - 0.016, h, d - 0.02), n = g.attributes.normal, uv = g.attributes.uv;
  const col = new Float32Array(n.count * 3).fill(1);
  for (let i = 0; i < n.count; i++) if (Math.abs(n.getY(i)) < 0.5) {
    const end = Math.abs(n.getZ(i)) > 0.5, low = uv.getY(i) < 0.5 ? 0.72 : 1;
    // 端面：三片板的直紋；長邊：順著板長的細紋
    if (end) uv.setXY(i, uv.getX(i), 0.42 + uv.getY(i) * 0.1); else uv.setXY(i, 0.05 + uv.getY(i) * 0.2, 0.12 + uv.getX(i) * 0.74);
    col.set(end ? [0.4 * low, 0.405 * low, 0.42 * low] : [0.46 * low, 0.46 * low, 0.475 * low], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const idx = Array.from(g.index.array), keep = [];
  for (let i = 0; i < idx.length; i += 3) if (n.getY(idx[i]) > -0.5) keep.push(idx[i], idx[i + 1], idx[i + 2]);   // 底面看不到
  g.setIndex(keep); g.translate(0, -h / 2, 0);
  return g;
}

export function createStage(ctx, plan, mats) {
  const group = new THREE.Group(); group.name = 'stage';
  const S = T.stage, boards = plan.stageBoards, geo = plankGeometry(boards.cell.x, 0.14, boards.cell.y);
  const deck = new THREE.InstancedMesh(geo, mats.plateWood, boards.plates.length), o = new THREE.Object3D(), c = new THREE.Color(), a = new THREE.Color(P.hinokiNew), b = new THREE.Color(P.hinokiOld);
  boards.plates.forEach((p, i) => {
    o.position.set(p.x, p.y, p.z); o.rotation.set(0, hash2(p.ix, p.iy, 2) < 0.5 ? Math.PI : 0, 0); o.updateMatrix(); deck.setMatrixAt(i, o.matrix);
    deck.setColorAt(i, c.copy(a).lerp(b, 0.25 + hash2(p.ix, p.iy, 5) * 0.75).multiplyScalar(0.86 + hash2(p.ix, p.iy, 6) * 0.22));
  });
  deck.receiveShadow = true; deck.castShadow = true; deck.name = 'stage:deck'; deck.computeBoundingSphere(); group.add(deck);

  const kit = new Kit(mats, 55), e = 0.25, z = S.z;
  woodRail(kit, [S.x0, S.y0 + e, z], [S.x1 - e, S.y0 + e, z]); woodRail(kit, [S.x0, S.y1 - e, z], [S.x1 - e, S.y1 - e, z]); woodRail(kit, [S.x1 - e, S.y0 + e, z], [S.x1 - e, S.y1 - e, z]);
  woodRail(kit, [S.x0, S.y0, z], [S.x0, 163, z]); woodRail(kit, [S.x0, 181, z], [S.x0, S.y1, z]);
  // 板下：根太、大引、端木
  for (let y = S.y0 + 0.9; y < S.y1; y += 1.8) kit.piece('hinoki', P.hinokiOld, S.x1 - S.x0 + 0.5, 0.26, 0.2, (S.x0 + S.x1) / 2 + 0.1, z - 0.28, -y, { bevel: 0.02 });
  for (let i = 0; i < 6; i++) kit.piece('hinoki', '#7a6244', 0.44, 0.62, S.y1 - S.y0 + 1.6, Math.min(S.x1 - 0.5, S.x0 + 0.5 + i * T.columns.dx), z - 0.72, -(S.y0 + S.y1) / 2, { bevel: 0.05 });
  for (const s of [S.y0 - 0.1, S.y1 + 0.1]) kit.piece('hinoki', P.hinokiOld, S.x1 - S.x0 + 0.6, 0.5, 0.16, (S.x0 + S.x1) / 2, z - 0.24, -s, { bevel: 0.03 });
  kit.piece('hinoki', P.hinokiOld, 0.16, 0.5, S.y1 - S.y0 + 0.5, S.x1 + 0.12, z - 0.24, -(S.y0 + S.y1) / 2, { bevel: 0.03 });

  // 立柱。北側（靠町外石階）外排 6 根剝皮：中段木皮縮進去，露出鋼芯與鉚釘
  const { nx, ny, dx, dy } = T.columns, at = (i, j) => [Math.min(S.x1 - 0.5, S.x0 + 0.5 + i * dx), Math.min(S.y1 - 0.6, S.y0 + 0.6 + j * dy)], R = 0.45, rivets = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const [x, y] = at(i, j), foot = columnFoot(i) - 0.6, top = z - 1.03, peel = j === ny - 1;
    const wood = hash2(i, j, 3) < 0.5 ? P.hinokiOld : '#8d6f49';
    if (peel) {
      const mid = [8.6, 7.4, 6.6, 5.4, 6.2, 7.0][i], h = 2.6 + hash2(i, 2, 9) * 1.2, lo = Math.max(foot + 0.8, mid - h / 2), hi = lo + h;
      if (lo > foot) kit.post('hinoki', wood, R, lo - foot, x, foot, -y, { seg: 18 });
      kit.post('hinoki', wood, R, top - hi, x, hi, -y, { seg: 18 });
      kit.post('steel', P.steel, R * 0.8, h + 0.3, x, lo - 0.15, -y, { seg: 18 });
      // 參差的木皮斷口
      for (const [zz, s] of [[lo, 1], [hi, -1]]) for (let k = 0; k < 11; k++) { const q = k / 11 * 6.283, L = 0.18 + hash2(i * 13 + k, s + 4, 7) * 0.5; kit.piece('hinoki', '#c9a06a', 0.21, L, 0.075, x + Math.sin(q) * (R - 0.035), zz + s * L * 0.42, -y + Math.cos(q) * (R - 0.035), { yaw: q, bevel: 0.015, jitter: 0.2 }); }
      for (let r = 0; r < Math.floor(h / 0.72); r++) { const zz = lo + 0.4 + r * 0.72; kit.post('bright', P.steelBright, R * 0.835, 0.1, x, zz - 0.17, -y, { seg: 18 }); for (let k = 0; k < 12; k++) { const q = k / 12 * 6.283; rivets.push([x + Math.sin(q) * R * 0.82, zz, -y + Math.cos(q) * R * 0.82]); } }
    } else kit.post('hinoki', wood, R, top - foot, x, foot, -y, { seg: 14 });
    // 柱腳：前四排石座，外側兩排鋼靴
    if (i < 4) kit.post('stone', P.stoneDark, 0.95, 0.9, x, foot - 0.1, -y, { top: 0.72, seg: 12 });
    else { kit.piece('steel', P.steel, 1.7, 0.35, 1.7, x, foot + 0.1, -y, { bevel: 0.05 }); kit.post('steel', P.steel, 0.62, 1.1, x, foot + 0.2, -y, { top: 0.52, seg: 14 }); for (let k = 0; k < 8; k++) rivets.push([x + Math.sin(k * 0.785) * 0.7, foot + 0.32, -y + Math.cos(k * 0.785) * 0.7]); }
    kit.piece('hinoki', '#7a6244', 1.25, 0.34, 0.5, x, z - 1.18, -y, { bevel: 0.04 }); kit.piece('hinoki', '#7a6244', 0.5, 0.3, 1.25, x, z - 1.42, -y, { bevel: 0.04 });
  }
  // 貫：三層雙向，端頭穿出柱外並打楔
  for (const lv of T.tieLevels) {
    for (let j = 0; j < ny; j++) {
      const i0 = [0, 1, 2, 3, 4].find((i) => columnFoot(i) < lv - 0.5) ?? 9; if (i0 > 4) continue;
      const [x0, y] = at(i0, j), x1 = at(nx - 1, j)[0];
      kit.piece('hinoki', '#8d6f49', x1 - x0 + 2.2, 0.42, 0.24, (x0 + x1) / 2, lv, -y, { bevel: 0.03 });
    }
    for (let i = 0; i < nx; i++) {
      if (columnFoot(i) > lv - 0.5) continue;
      const [x, y0] = at(i, 0), y1 = at(i, ny - 1)[1];
      kit.piece('hinoki', '#8d6f49', 0.24, 0.42, y1 - y0 + 2.2, x, lv - 0.46, -(y0 + y1) / 2, { bevel: 0.03 });
      for (let j = 0; j < ny; j++) { const y = at(i, j)[1]; for (const s of [-1, 1]) { kit.piece('hinoki', P.hinokiNew, 0.44, 0.13, 0.3, x + s * 0.56, lv + 0.27, -y, { roll: s * 0.14, bevel: 0.02 }); kit.piece('hinoki', P.hinokiNew, 0.3, 0.13, 0.44, x, lv - 0.19, -y + s * 0.56, { pitch: -s * 0.14, bevel: 0.02 }); } }
    }
  }
  const triangles = kit.finish(group, { name: 'stage' });

  const rb = new Batch(4); rb.loft([{ y: 0, rx: 0.055, rz: 0.055 }, { y: 0.03, rx: 0.045, rz: 0.045 }, { y: 0.048, rx: 0.004, rz: 0.004 }], 7, false, false);
  const rm = new THREE.InstancedMesh(rb.geometry(), mats.rivet, rivets.length), up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  rivets.forEach(([x, y, z2], i) => {
    const [cx, cy] = at(Math.round((x - S.x0 - 0.5) / dx), Math.round((-z2 - S.y0 - 0.6) / dy)); dir.set(x - cx, 0, z2 + cy).normalize();
    o.position.set(x, y, z2); o.scale.setScalar(1.25); o.quaternion.setFromUnitVectors(up, dir); o.updateMatrix(); rm.setMatrixAt(i, o.matrix); rm.setColorAt(i, c.set(P.rivet));
  });
  rm.name = 'stage:rivets'; rm.computeBoundingSphere(); group.add(rm);
  return { group, triangles, deck, rivets: rm };
}
