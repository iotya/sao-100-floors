// 岩體與遠地的顯示高度（只給畫面用，永遠壓在可行走面之下）。輸入輸出都是規格座標。
import { CLIFF_LINE, THOUSAND_GATES, TEMPLE, INNER_STAGE, WORLD_BOUNDS as B, lowestDeck } from '../config/zones.js';
import { cliffX } from './town-plan.js';
import { fbm } from './rng.js';

export const VOID_Z = -38;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// 地勢控制點 [x, y, z]：走道之外的山勢由它們內插
const HILLS = [
  [-40, 0, 5], [-70, 40, 11], [-34, 60, 9], [-80, 95, 21], [-38, 100, 16], [-100, 145, 30], [32, 82, 6], [46, 122, 10],
  [0, 160, 19], [-36, 172, 25], [4, 196, 18], [50, 146, 12.5], [60, 206, 1], [50, 214, 2.5], [44, 236, 2.5], [60, 240, 2], [66, 220, 0],
  [6, 214, 15], [-24, 220, 21], [-70, 232, 24], [-112, 300, 19], [-114, 380, 20], [-92, 440, 21], [-44, 442, 15], [54, 428, 9], [70, 330, 7], [36, 442, 8],
  [-76, 500, 17], [-66, 560, 19], [-66, 640, 24], [18, 662, 35], [56, 664, 34], [8, 616, 34], [58, 588, 26], [58, 500, 6], [68, 550, 8], [16, 640, 37], [50, 624, 35.5],
];
export function hillAt(x, y) {
  let s = 0, w = 0;
  for (const [hx, hy, hz] of HILLS) { const d = Math.hypot(x - hx, y - hy) + 4, k = 1 / (d * d * d); s += hz * k; w += k; }
  const c = THOUSAND_GATES.crag, r = Math.hypot(x - c.x, y - c.y), n = fbm(x / 13, y / 13, 5, 4);
  const crag = r < c.r * 1.15 ? c.top * Math.pow(Math.max(0, 1 - r / (c.r * 1.15)), 0.85) * (0.86 + 0.3 * n) : -99;
  return Math.max(s / w + (n - 0.5) * 6, crag);
}
/** 大舞台底下的三級岩階；最外一排柱落在鋼裙。 */
export const columnFoot = (ix) => [8, 8, 0, 0, -10, -17.6][ix];
const ledge = (x) => (x < 87 ? TEMPLE.ledges[0] : x < 105 ? TEMPLE.ledges[1] : x < 113.5 ? TEMPLE.ledges[2] : VOID_Z);

export function createLand(groundAt, { step = 3 } = {}) {
  const x0 = B.x0 - 21, y0 = B.y0 - 18, nx = Math.round((132 - x0) / step), ny = Math.round((B.y1 + 21 - y0) / step);
  // 可行走面取樣成 2 m 格，之後的查詢只看這張表。兩座舞台懸空，不算地面。
  const q = 2, wx = Math.ceil((nx * step) / q) + 1, wy = Math.ceil((ny * step) / q) + 1, walk = new Float32Array(wx * wy).fill(NaN);
  const S = TEMPLE.stage, I = INNER_STAGE.rect;
  for (let j = 0; j < wy; j++) for (let i = 0; i < wx; i++) {
    const x = x0 + i * q, y = y0 + j * q;
    if (x > S.x0 + 1 && x < S.x1 && y > S.y0 && y < S.y1) continue;
    if (x > I.x0 + 5 && y > I.y0 - 1 && y < I.y1 + 1) continue;
    const g = groundAt(x, -y, 0);
    if (g.kind !== 'none') walk[j * wx + i] = g.y;
  }
  function near(x, y) {
    const ci = Math.round((x - x0) / q), cj = Math.round((y - y0) / q);
    let best = Infinity, bz = 0, low = Infinity;
    for (let r = 0; r <= 12; r++) {
      if (best < (r - 1) * q) break;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const a = ci + i, b = cj + j;
        if (a < 0 || b < 0 || a >= wx || b >= wy) continue;
        const z = walk[b * wx + a];
        if (Number.isNaN(z)) continue;
        const d = Math.hypot(x0 + a * q - x, y0 + b * q - y);
        if (d < best) { best = d; bz = z; }
        if (d < step * 1.6) low = Math.min(low, z);
      }
    }
    return { d: best, z: bz, low };
  }
  // 奧舞台會傾 8 度，板下的岩台要整片讓開：低於最斜時的板面與大樑，再留 1.5 m 以上
  const under = (x, y) => (x > I.x0 - 0.5 && x < I.x1 + 6 && y > I.y0 - 4.5 && y < I.y1 + 4.5 ? lowestDeck(x) - 4.6 : Infinity);
  const h = new Float32Array((nx + 1) * (ny + 1)), dist = new Float32Array(h.length);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * step, y = y0 + j * step, k = j * (nx + 1) + i, w = near(x, y), over = x - cliffX(y);
    dist[k] = w.d;
    if (x > 70 && y > 148 && y < 196 && x > S.x0 - 1) { h[k] = ledge(x) - (y < 152 || y > 192 ? 5 : 0) - fbm(x / 5, y / 5, 9) * 1.2; continue; }
    if (w.low < Infinity) { h[k] = w.low - 0.75; continue; }
    if (over > 0.8) { h[k] = VOID_Z + fbm(x / 9, y / 9, 3) * 8; continue; }
    const base = hillAt(x, y), t = smooth(step * 1.4, 16, w.d);
    h[k] = w.d < Infinity ? (w.z - 0.75) * (1 - t) + base * t : base;
  }
  for (let k = 0; k < h.length; k++) h[k] = Math.min(h[k], under(x0 + (k % (nx + 1)) * step, y0 + Math.floor(k / (nx + 1)) * step));
  return {
    x0, y0, nx, ny, step, h, dist,
    /** 三角形內插後的顯示高度（x、y 為規格座標）。 */
    at(x, y) {
      const fx = Math.max(0, Math.min(nx - 1e-4, (x - x0) / step)), fy = Math.max(0, Math.min(ny - 1e-4, (y - y0) / step));
      const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = (a, b) => h[(j + b) * (nx + 1) + i + a];
      return u + v <= 1 ? k(0, 0) + (k(1, 0) - k(0, 0)) * u + (k(0, 1) - k(0, 0)) * v : k(1, 1) + (k(0, 1) - k(1, 1)) * (1 - u) + (k(1, 0) - k(1, 1)) * (1 - v);
    },
    walkDistance(x, y) { const i = Math.round((x - x0) / step), j = Math.round((y - y0) / step); return i < 0 || j < 0 || i > nx || j > ny ? Infinity : dist[j * (nx + 1) + i]; },
  };
}
/** 近景外的遠地丘陵（粗網格）。 */
export const farHeight = (x, y) => 10 + fbm(x / 90, y / 90, 23, 4) * 34;
export { CLIFF_LINE };
