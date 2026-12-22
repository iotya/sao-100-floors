// 走道的顯示面：斜坡鋪面、石階、緣石與欄杆。高度一律取自 logic 的同一組函式。
import * as THREE from 'three';
import { PALETTE as P } from '../config/look.js';

const V = (x, y, z) => new THREE.Vector3(x, z, -y);   // 規格座標 → Three

/** 不加隨機偏移的平面，讓鋪面紋理連續。 */
export function floorQuad(kit, mat, color, pts) {
  const b = kit.on(mat).tint(color, 0); b.off = [0, 0];
  b.poly(pts.map(([x, y, z]) => V(x, y, z)), [1, 0, 0]);
}
export const floorRect = (kit, mat, color, r, z = r.z) => floorQuad(kit, mat, color, [[r.x0, r.y0, z], [r.x1, r.y0, z], [r.x1, r.y1, z], [r.x0, r.y1, z]]);

/** 沿 y 走的帶狀路面。left／right(y) 是邊界 x；flights 內畫成石階。 */
export function pavedStrip(kit, { y0, y1, left, right, height, flights = [], mat = 'paving', color = P.stone, step = 2, skirt = 1.4, edge = P.stoneDark }) {
  const cuts = new Set([y0, y1]);
  for (let y = y0; y < y1; y += step) cuts.add(y);
  for (const f of flights) for (let i = 0; i <= f.n; i++) { const y = f.y0 + (f.y1 - f.y0) * i / f.n; if (y >= y0 && y <= y1) cuts.add(y); }
  const ys = [...cuts].sort((a, b) => a - b), e = 1e-4, side = kit;
  for (let i = 0; i < ys.length - 1; i++) {
    const a = ys[i], b = ys[i + 1]; if (b - a < 1e-3) continue;
    const za = height(a + e), zb = height(b - e), la = left(a), lb = left(b), ra = right(a), rb = right(b);
    floorQuad(kit, mat, color, [[la, a, za], [ra, a, za], [rb, b, zb], [lb, b, zb]]);
    // 側裙，擋住鋪面與岩體之間的縫
    side.on('stone').tint(edge, 0.05).poly([V(la, b, zb), V(la, b, zb - skirt), V(la, a, za - skirt), V(la, a, za)]).poly([V(ra, a, za), V(ra, a, za - skirt), V(ra, b, zb - skirt), V(ra, b, zb)]);
    const next = i + 1 < ys.length - 1 ? height(b + e) : zb, dz = next - zb;
    if (Math.abs(dz) > 0.02) {   // 踢面與踏緣
      const [lo, hi] = dz > 0 ? [zb, next] : [next, zb], front = [V(lb, b, lo), V(rb, b, lo), V(rb, b, hi), V(lb, b, hi)];
      kit.on('stone').tint(edge, 0.06).poly(dz > 0 ? front : front.reverse());
      kit.piece('slab', P.stoneLight, rb - lb, 0.07, 0.16, (lb + rb) / 2, hi - 0.02, -(b + (dz > 0 ? 0.06 : -0.06)), { bevel: 0.02, jitter: 0.05 });
    }
  }
}
/** 兩點之間的石欄杆：望柱加兩道橫石。 */
export function stoneRail(kit, a, b, { h = 0.95, every = 2.4, color = P.stone } = {}) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / every)), yaw = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const at = (t) => [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t);
  for (let i = 0; i <= n; i++) {
    const p = at(i / n);
    kit.piece('stone', color, 0.24, h + 0.5, 0.24, p[0], p[2] + h / 2 - 0.2, -p[1], { yaw, bevel: 0.035 });
    kit.piece('slab', P.stoneLight, 0.3, 0.12, 0.3, p[0], p[2] + h + 0.1, -p[1], { yaw, bevel: 0.045 });
    if (i === n) break;
    const q = at((i + 1) / n), m = at((i + 0.5) / n), roll = Math.atan2(q[2] - p[2], len / n), L = Math.hypot(len / n, q[2] - p[2]) - 0.2;
    kit.piece('stone', color, L, 0.16, 0.18, m[0], m[2] + h - 0.12, -m[1], { yaw, roll, bevel: 0.03 });
    kit.piece('stone', color, L, 0.13, 0.13, m[0], m[2] + h * 0.45, -m[1], { yaw, roll, bevel: 0.025 });
  }
}
/** 低矮的土塀：石基、灰泥牆、瓦頂。 */
export function courtWall(kit, a, b, { z, h = 1.9 } = {}) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(b[1] - a[1], b[0] - a[0]), x = (a[0] + b[0]) / 2, y = -(a[1] + b[1]) / 2;
  kit.piece('stone', P.stoneDark, len, 0.9, 0.62, x, z - 0.05, y, { yaw, bevel: 0.04 });
  kit.piece('plaster', P.plaster, len - 0.05, h - 0.55, 0.42, x, z + 0.4 + (h - 0.55) / 2, y, { yaw, bevel: 0.01 });
  for (let i = 0, n = Math.max(1, Math.round(len / 2)); i <= n; i++) kit.piece('wood', P.townWood, 0.12, h - 0.5, 0.5, a[0] + (b[0] - a[0]) * i / n, z + 0.4 + (h - 0.55) / 2, -(a[1] + (b[1] - a[1]) * i / n), { yaw, bevel: 0.015 });
  kit.frame(x, z + h, y, yaw);
  for (const s of [-1, 1]) kit.piece('tile', P.tile, len + 0.1, 0.09, 0.62, 0, -0.02, s * 0.24, { pitch: s * 0.5, bevel: 0.02 });
  for (let i = 0, n = Math.round(len / 0.42); i <= n; i++) for (const s of [-1, 1]) kit.piece('tile', P.tile, 0.1, 0.09, 0.6, -len / 2 + i / n * len, 0.05, s * 0.25, { pitch: s * 0.5, bevel: 0 });
  kit.piece('tile', P.tile, len + 0.14, 0.2, 0.2, 0, 0.2, 0, { bevel: 0.05 });
  kit.end();
}
/** 木欄杆（寺與舞台）：親柱、三道橫木，角柱頂有擬寶珠。 */
export function woodRail(kit, a, b, { h = 1.1, every = 2.2, color = P.hinokiOld, mat = 'hinoki', knobs = 'ends' } = {}) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / every)), yaw = Math.atan2(b[1] - a[1], b[0] - a[0]);
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, end = i === 0 || i === n;
    kit.piece(mat, color, end ? 0.2 : 0.13, h + (end ? 0.12 : 0), end ? 0.2 : 0.13, x, a[2] + h / 2, -y, { yaw, bevel: 0.02 });
    if (end && knobs === 'ends') giboshi(kit, x, a[2] + h + 0.1, y);
  }
  const x = (a[0] + b[0]) / 2, y = -(a[1] + b[1]) / 2;
  for (const [f, w, d] of [[0.98, 0.1, 0.16], [0.62, 0.09, 0.08], [0.2, 0.12, 0.1]]) kit.piece(mat, color, len, w, d, x, a[2] + h * f, y, { yaw, bevel: 0.018 });
}
export function giboshi(kit, x, z, y, s = 1) {
  kit.on('bronze').tint(P.bronze, 0.08).push(x, z, -y, 0, 0, 0, s, s, s).loft([
    { y: 0, rx: 0.12, rz: 0.12 }, { y: 0.05, rx: 0.13, rz: 0.13 }, { y: 0.07, rx: 0.08, rz: 0.08 }, { y: 0.12, rx: 0.08, rz: 0.08 }, { y: 0.16, rx: 0.125, rz: 0.125 },
    { y: 0.23, rx: 0.13, rz: 0.13 }, { y: 0.3, rx: 0.085, rz: 0.085 }, { y: 0.36, rx: 0.025, rz: 0.025 }, { y: 0.4, rx: 0.004, rz: 0.004 }], 12).pop();
}
