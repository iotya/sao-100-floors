// 一棟町屋：石基、柱樑、腰板與格子、灰泥二樓、庇、大屋頂。局部座標正面是 −Z。
import { addRoof } from './roof.js';
import { PALETTE as P } from '../config/look.js';
import { createRng } from '../logic/rng.js';

const NOREN = ['#26374f', '#6b2a22', '#3f4a3a', '#5a4632'];

/** out：格子條、暖簾、招牌、燈籠與亮窗的收集器，最後各自做成一個 InstancedMesh。 */
export function buildHouse(kit, h, i, out) {
  const rng = createRng(9000 + i), { w, d } = h, two = h.floors === 2, H1 = two ? 2.75 : 3.0, H2 = two ? h.h - H1 - 0.6 : 0.5, wood = rng() < 0.5 ? P.townWood : '#46331f';
  const wx = (lx, lz) => [h.x + lx * Math.cos(h.yaw) + lz * Math.sin(h.yaw), h.y + lx * Math.sin(h.yaw) - lz * Math.cos(h.yaw)];   // 局部 → 規格 (x, y)
  kit.frame(h.x, h.z, -h.y, h.yaw);
  const F = -d / 2, bays = Math.max(3, Math.round(w / 1.85)), bw = w / bays, door = 1 + Math.floor(rng() * (bays - 2));
  // 石基兩層，第二層略縮
  const deep = h.z - h.base;
  kit.piece('stone', P.stoneDark, w + 0.5, deep, d + 0.5, 0, -deep / 2 - 0.12, 0, { bevel: 0.06 });
  kit.piece('slab', P.stone, w + 0.3, 0.16, d + 0.3, 0, -0.06, 0, { bevel: 0.03 });
  // 牆芯：下半深色木、上半灰泥
  kit.piece('wood', wood, w - 0.16, H1, d - 0.16, 0, H1 / 2, 0, { bevel: 0, jitter: 0.1 });
  if (two) kit.piece('plaster', P.plaster, w - 0.2, H2, d - 0.2, 0, H1 + H2 / 2 + 0.12, 0, { bevel: 0, jitter: 0.04 });
  // 柱、地袱、差鴨居、軒桁
  for (let k = 0; k <= bays; k++) for (const s of [-1, 1]) {
    kit.piece('wood', wood, 0.17, H1 + (two ? H2 : 0) + 0.2, 0.17, -w / 2 + k * bw, (H1 + (two ? H2 : 0)) / 2 + 0.05, s * d / 2, { bevel: 0.018 });
    kit.piece('slab', P.stone, 0.3, 0.1, 0.3, -w / 2 + k * bw, 0.05, s * d / 2, { bevel: 0.03 });
  }
  for (const y of two ? [0.12, H1 - 0.05, H1 + H2 * 0.55, H1 + H2 + 0.1] : [0.12, H1 - 0.05]) {
    for (const s of [-1, 1]) kit.piece('wood', wood, w + 0.22, 0.2, 0.16, 0, y, s * d / 2, { bevel: 0.02 });
    for (const s of [-1, 1]) kit.piece('wood', wood, 0.16, 0.2, d + 0.1, s * w / 2, y, 0, { bevel: 0.02 });
  }
  // 側面的豎押緣與腰板
  for (const s of [-1, 1]) for (let k = 0, n = Math.round(d / 0.55); k <= n; k++) kit.piece('wood', wood, 0.05, H1 - 0.3, 0.05, s * (w / 2 - 0.06), H1 / 2, -d / 2 + 0.2 + k / n * (d - 0.4), { bevel: 0 });
  // 正面各開間
  for (let k = 0; k < bays; k++) {
    const x = -w / 2 + (k + 0.5) * bw, inner = bw - 0.2;
    if (k === door) {
      kit.piece('wood', '#120d0a', inner, 2.05, 0.08, x, 1.12, F + 0.06, { bevel: 0, jitter: 0 });
      for (const s of [-1, 1]) { kit.piece('wood', '#5b432e', inner / 2, 2.0, 0.05, x + s * inner * 0.24, 1.1, F + (s > 0 ? 0.0 : 0.045), { bevel: 0.01 }); for (let r = 0; r < 4; r++) kit.piece('wood', '#2e2118', inner / 2 - 0.06, 0.035, 0.03, x + s * inner * 0.24, 0.5 + r * 0.42, F - 0.03, { bevel: 0 }); }
      kit.piece('slab', P.stoneLight, bw, 0.18, 0.7, x, -0.1, F - 0.5, { bevel: 0.05 });
      const [nx, ny] = wx(x, F - 0.2);
      out.noren.push({ x: nx, y: ny, z: h.z + 2.28, yaw: h.yaw, w: inner, color: NOREN[h.noren], seed: rng() });
      const [lx, ly] = wx(x + bw * 0.62, F - 0.42);
      out.lantern(lx, ly, h.z + 2.5, i);
      kit.piece('wood', wood, 0.05, 0.05, 0.46, x + bw * 0.62, 2.52, F - 0.22, { bevel: 0 });
    } else {
      kit.piece('wood', wood, inner, 0.72, 0.07, x, 0.48, F, { bevel: 0.012 });
      kit.piece('plaster', '#f0dcb4', inner, 1.42, 0.04, x, 1.62, F + 0.05, { bevel: 0, jitter: 0.02 });
      kit.piece('wood', wood, inner, 0.08, 0.14, x, 0.88, F - 0.03, { bevel: 0.015 });
      const n = Math.floor(inner / 0.105);
      for (let b = 0; b <= n; b++) out.bar(x - inner / 2 + b / n * inner, 1.62, F - 0.035, 0.036, 1.42, 0.05, h, wood);
      for (const y of [1.25, 1.95]) kit.piece('wood', wood, inner, 0.035, 0.03, x, y, F + 0.0, { bevel: 0 });
    }
    if (two) {   // 蟲籠窗
      const y = H1 + H2 * 0.52, wh = Math.min(1.05, H2 * 0.55), ww = bw * 0.68;
      if (rng() < 0.78) {
        kit.piece(rng() < 0.45 ? 'paperWall' : 'wood', rng() < 0.5 ? '#ffd9a0' : '#241a14', ww, wh, 0.05, x, y, F + 0.02, { bevel: 0, jitter: 0.02 });
        kit.piece('wood', wood, ww + 0.16, 0.08, 0.12, x, y - wh / 2 - 0.03, F - 0.02, { bevel: 0.015 }); kit.piece('wood', wood, ww + 0.16, 0.08, 0.12, x, y + wh / 2 + 0.03, F - 0.02, { bevel: 0.015 });
        for (let b = 0, n = 7; b <= n; b++) out.bar(x - ww / 2 + b / n * ww, y, F - 0.02, 0.055, wh, 0.06, h, wood);
      }
    }
  }
  // 庇：一樓上緣的小屋簷，帶腕木
  if (two) {
    kit.piece('tile', P.tile, w + 0.7, 0.1, 1.25, 0, H1 + 0.1, F - 0.5, { pitch: -0.34, bevel: 0.03 });
    for (let k = 0, n = Math.round(w / 0.42); k <= n; k++) kit.piece('tile', P.tile, 0.11, 0.1, 1.22, -w / 2 - 0.25 + k / n * (w + 0.5), H1 + 0.17, F - 0.5, { pitch: -0.34, bevel: 0 });
    kit.piece('slab', P.frost, w + 0.72, 0.06, 0.1, 0, H1 - 0.1, F - 1.1, { bevel: 0.02, jitter: 0.02 });
    for (let k = 0; k <= bays; k++) kit.piece('wood', wood, 0.09, 0.1, 1.05, -w / 2 + k * bw, H1 - 0.1, F - 0.5, { pitch: -0.34, bevel: 0.01 });
  }
  const top = H1 + (two ? H2 : 0) + 0.28;
  // 妻壁：填滿屋頂下的三角
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const t = k / 5; kit.piece('plaster', P.plaster, 0.12, 0.34, (d - 0.2) * (1 - t) * 0.86, s * (w / 2 - 0.1), top + 0.1 + k * 0.29, 0, { bevel: 0, jitter: 0.02 }); }
  const rise = 1.75 + rng() * 0.45;
  addRoof(kit, { width: w + 1.5, depth: d + 1.9, rise, lift: 0.4 + rng() * 0.2, y: top - 0.12, wood });
  if (h.sign) {   // 立看板
    const s = rng() < 0.5 ? 1 : -1, x = s * (w / 2 - 0.35);
    kit.piece('wood', '#6d5136', 0.09, 1.35, 0.46, x, 2.0, F - 0.42, { bevel: 0.02 });
    kit.piece('tile', P.tile, 0.24, 0.07, 0.62, x, 2.72, F - 0.42, { bevel: 0.02 });
    out.sign.push({ h, x, y: 2.0, z: F - 0.42, k: Math.floor(rng() * 6) });
  }
  // 門前雜物：水桶、疊箱、柴堆
  const px = -w / 2 + bw * (door === bays - 1 ? 0.5 : bays - 0.5), kind = Math.floor(rng() * 3);
  if (kind === 0) for (let k = 0; k < 3; k++) { kit.post('hinoki', P.hinokiOld, 0.17, 0.36, px + (k - 1) * 0.38, -0.02, F - 0.42, { top: 0.2, seg: 12 }); kit.post('rope', P.rope, 0.19, 0.04, px + (k - 1) * 0.38, 0.2, F - 0.42, { top: 0.195, seg: 12 }); }
  if (kind === 1) for (let k = 0; k < 3; k++) kit.piece('wood', '#6d5136', 0.62 - k * 0.06, 0.32, 0.42, px + k * 0.05, 0.15 + k * 0.33, F - 0.4, { yaw: (rng() - 0.5) * 0.3, bevel: 0.02 });
  if (kind === 2) for (let r = 0; r < 4; r++) for (let k = 0; k < 7 - r; k++) kit.on('wood').tint('#7a5b3c', 0.2).push(px + (k - 3 + r / 2) * 0.13, 0.04 + r * 0.115, F - 0.45, 0, Math.PI / 2, 0).cyl(0.062, 0.062, 0.5, 7).pop();
  kit.end();
}
