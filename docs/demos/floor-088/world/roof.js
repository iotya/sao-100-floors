// 整座屋頂：曲面、筒瓦肋、屋脊、霜簷、椽與懸魚。町屋、山門、本堂、鐘樓、燈棚共用。
import * as THREE from 'three';
import { makeRoof, roofY } from './geo.js';
import { PALETTE as P } from '../config/look.js';

/** 中心在簷口高度 (x, y, z)，屋脊沿局部 X。detail < 1 時減少瓦肋。 */
export function addRoof(kit, { width, depth, rise, lift, x = 0, y = 0, z = 0, yaw = 0, color = P.tile, wood = P.townWood, material = 'tile', ribs = 0.46, rafters = 0.62, thick = 0.16, ridge = 0.34, woodMat = 'wood' }) {
  kit.frame(x, y, z, yaw);
  kit.on(material).tint(color, 0.05).add(makeRoof(width, depth, rise, lift, thick));
  const pt = (u, k, dy = 0) => [u * width / 2 * (1 + 0.02 * Math.abs(k)), roofY(u, Math.abs(k), rise, lift) + dy, k * depth / 2];
  // 筒瓦肋：沿坡面四段
  if (ribs) for (let i = 0, n = Math.round(width / ribs); i <= n; i++) {
    const u = (i / n * 2 - 1) * 0.985, b = kit.on(material).tint(color, 0.12), r = 0.065;
    for (const side of [-1, 1]) for (let j = 0; j < 4; j++) {
      const a = pt(u, side * j / 4), c = pt(u, side * (j + 1) / 4);
      const A = new THREE.Vector3(...a), C = new THREE.Vector3(...c), up = new THREE.Vector3(0, r * 1.5, 0), s = new THREE.Vector3(r * side, 0, 0);
      const q = (p1, p2, p3, p4) => b.poly([p1, p2, p3, p4], [0, 0, 1]);
      const Al = A.clone().sub(s), Ar = A.clone().add(s), At = A.clone().add(up), Cl = C.clone().sub(s), Cr = C.clone().add(s), Ct = C.clone().add(up);
      q(Al, Cl, Ct, At); q(At, Ct, Cr, Ar);
      if (j === 3) b.poly([Cl, Cr, Ct]);
    }
  }
  // 霜簷與封簷板，分八段貼著翹曲走
  for (const side of [-1, 1]) for (let i = 0; i < 8; i++) {
    const a = pt(i / 4 - 1, side), c = pt((i + 1) / 4 - 1, side), len = Math.hypot(c[0] - a[0], c[1] - a[1]) + 0.02, roll = Math.atan2(c[1] - a[1], c[0] - a[0]);
    kit.piece(woodMat, wood, len, 0.17, 0.07, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2 - thick - 0.06, a[2] - side * 0.06, { roll, bevel: 0.012 });
    kit.piece('slab', P.frost, len, 0.05, 0.12, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2 + 0.02, a[2] - side * 0.03, { roll, bevel: 0.015, jitter: 0.03 });
  }
  // 椽：簷下露出的端頭
  if (rafters) for (let i = 0, n = Math.round(width / rafters); i <= n; i++) for (const side of [-1, 1]) {
    const u = (i / n * 2 - 1) * 0.97, a = pt(u, side * 0.52, -thick - 0.07), c = pt(u, side * 0.965, -thick - 0.07);
    kit.piece(woodMat, wood, 0.09, 0.11, Math.hypot(c[2] - a[2], c[1] - a[1]), (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2, { pitch: -Math.atan2(c[1] - a[1], c[2] - a[2]), bevel: 0 });
  }
  // 屋脊：八段疊瓦加兩端鬼瓦
  for (let i = 0; i < 8; i++) {
    const a = pt(i / 4 - 1, 0), c = pt((i + 1) / 4 - 1, 0), len = Math.hypot(c[0] - a[0], c[1] - a[1]) + 0.03, roll = Math.atan2(c[1] - a[1], c[0] - a[0]);
    kit.piece(material, color, len, ridge, 0.3, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2 + ridge / 2 - 0.04, 0, { roll, bevel: 0.05 });
    kit.piece(material, color, len, 0.1, 0.44, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2 + ridge + 0.02, 0, { roll, bevel: 0.04 });
  }
  for (const s of [-1, 1]) {
    const e = pt(s, 0);
    kit.piece(material, color, 0.16, ridge * 1.9, 0.62, e[0], e[1] + ridge * 0.6, 0, { bevel: 0.06 });
    // 破風板與懸魚
    for (const side of [-1, 1]) for (let j = 0; j < 4; j++) {
      const a = pt(s, side * j / 4, -thick - 0.1), c = pt(s, side * (j + 1) / 4, -thick - 0.1);
      kit.piece(woodMat, wood, 0.08, 0.26, Math.hypot(c[2] - a[2], c[1] - a[1]) + 0.03, a[0] - s * 0.1, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2, { pitch: -Math.atan2(c[1] - a[1], c[2] - a[2]), bevel: 0.015 });
    }
    kit.piece(woodMat, wood, 0.06, 0.55, 0.34, e[0] - s * 0.02, e[1] - thick - 0.42, 0, { bevel: 0.05 });
  }
  kit.end();
}
