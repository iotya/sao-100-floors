// 萬板原（鳴板窪）：約 15,000 片板的位置、材質、音高與狀態。純邏輯，同種子結果相同。
import { FIELD, bandOf } from '../config/field-spec.js';
import { FIELD_ENTRY, NORTH_PLATFORM } from '../config/zones.js';
import { hash2, valueNoise } from './rng.js';
import { projectOnLine, sampleLine } from './polyline.js';

const { ellipse: E, bowl: B, cell: C } = FIELD;
const HIGHLIGHT = new Set(['detuned_sharp', 'detuned_flat', 'nest']);
const inRect = (r, x, y) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;

/** 以窪心正規化的距離（0–1）。 */
export const fieldRho = (x, y) => Math.min(1, Math.hypot((x - B.x) / E.a, (y - B.y) / E.b));
/** 規格的 height_function，未量化。輸入是規格座標。 */
export function fieldHeight(x, y) {
  const phi = Math.atan2(y - B.y, x - B.x);
  return (10 + 2 * Math.sin(phi)) * Math.pow(fieldRho(x, y), 1.25);
}
export const insideEllipse = (x, y) => ((x - E.x) / E.a) ** 2 + ((y - E.y) / E.b) ** 2 <= 1;

/** 每一區各自取分位數當門檻，所以成團之後石板比例仍等於規格值。 */
function assignStone(plates, seed) {
  const { eastRimX, bowlCoreRho, frostBandY } = FIELD.regions, groups = new Map();
  for (const p of plates) {
    const sy = -p.z, S = FIELD.stoneShare;
    const share = p.x > eastRimX ? S.eastRim : fieldRho(p.x, sy) < bowlCoreRho ? S.bowlCore : sy > frostBandY ? S.frostBand : S.elsewhere;
    const g = FIELD.clusterGrid;
    p.noise = valueNoise(p.x / g, sy / g, seed) + (hash2(p.ix, p.iy, seed + 5) - 0.5) * 0.12;
    if (!groups.has(share)) groups.set(share, []);
    groups.get(share).push(p);
  }
  for (const [share, list] of groups) {
    const sorted = list.map((p) => p.noise).sort((a, b) => a - b);
    const cut = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
    for (const p of list) { if (p.noise < cut) p.material = 'stone'; delete p.noise; }
  }
}

export function createField({ seed = FIELD.seed } = {}) {
  const grid = new Map(), byId = new Map(), plates = [];
  const key = (ix, iy) => (ix + 4096) * 65536 + iy;
  const ix0 = Math.floor((E.x - E.a) / C.x), ix1 = Math.ceil((E.x + E.a) / C.x);
  const iy0 = Math.floor((E.y - E.b) / C.y), iy1 = Math.ceil((E.y + E.b) / C.y);
  const covered = (x, y) => inRect(FIELD_ENTRY.platform, x, y) || inRect(FIELD_ENTRY.stairs, x, y) || inRect(NORTH_PLATFORM, x, y);

  for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
    const x = (ix + 0.5) * C.x, sy = (iy + 0.5) * C.y;
    if (!insideEllipse(x, sy) || covered(x, sy)) continue;
    const y = Math.floor(fieldHeight(x, sy) / C.step + 1e-9) / 5;
    const plate = {
      id: `p-${ix}-${iy}`, ix, iy, x, y, z: -sy, material: 'wood', state: 'tuned',
      band: bandOf(y), cents: Math.round((hash2(ix, iy, seed + 9) * 2 - 1) * 30), lip: 0, forced: null,
    };
    grid.set(key(ix, iy), plate); byId.set(plate.id, plate); plates.push(plate);
  }
  const at = (ix, iy) => grid.get(key(ix, iy)) ?? null;
  const plateAt = (x, z) => at(Math.floor(x / C.x), Math.floor(-z / C.y));
  const nearest = (x, z) => {
    let best = plateAt(x, z), d = best ? 0 : Infinity;
    if (!best) for (const p of plates) { const e = Math.hypot(p.x - x, p.z - z); if (e < d) { d = e; best = p; } }
    return best;
  };
  const force = (p, material, why) => { if (p && !(p.forced === 'spec')) { p.material = material; p.forced = why; } };

  assignStone(plates, seed);

  // 窪心石島
  for (const [cx, cy] of FIELD.islands.at) for (const p of plates) {
    if (Math.hypot(p.x - cx, -p.z - cy) <= FIELD.islands.r) force(p, 'stone', 'island');
  }
  // 東緣石徑：線經過的板與線兩側 0.9 m 內的板是石板，缺口改回木板
  const chain = sampleLine(FIELD.chain.line.map(([x, y]) => [x, y, 0]), 0.15);
  const gaps = FIELD.chain.gaps.map((g) => ({ s: projectOnLine(chain, g.at[0], g.at[1]).s, half: g.length / 2 }));
  const crossed = new Set();   // 線實際穿過的板，連只擦過一角的也算
  for (let i = 1; i < chain.length; i++) for (let k = 0; k < 5; k++) { const a = chain[i - 1], b = chain[i], p = plateAt(a.x + (b.x - a.x) * k / 5, -(a.y + (b.y - a.y) * k / 5)); if (p) crossed.add(p); }
  for (const p of plates) {
    const hit = projectOnLine(chain, p.x, -p.z);
    if (hit.d > FIELD.chain.half && !crossed.has(p)) continue;
    const gap = gaps.findIndex((g) => Math.abs(hit.s - g.s) <= g.half);
    if (gap >= 0) p.chainGap = gap;
    force(p, gap >= 0 ? 'wood' : 'stone', gap >= 0 ? 'chain-gap' : 'chain');
  }
  // 霜悶
  for (const p of plates) if (p.material === 'wood') {
    const share = -p.z > FIELD.regions.frostBandY ? FIELD.muffledShare.frostBand : FIELD.muffledShare.elsewhere;
    if (hash2(p.ix, p.iy, seed + 21) < share) p.state = 'frost_muffled';
  }
  // 規格點名的走音板與巢板最後蓋上去，一律是木板
  const pin = (x, y, state) => {
    const p = nearest(x, -y);
    p.material = 'wood'; p.state = state; p.forced = 'spec';
    return p.id;
  };
  const detunedIds = FIELD.detuned.map(([x, y, s]) => pin(x, y, s));
  const nestIds = FIELD.nests.map(([x, y]) => pin(x, y, 'nest'));

  // 北半部每列約升 0.29 m，量化後會出現 0.4 m 的板階；低的那片在鄰邊加一條 0.2 m 高的踏木。
  for (const p of plates) {
    const n = at(p.ix, p.iy + 1), s = at(p.ix, p.iy - 1);
    if (n && n.y - p.y > 0.3) p.lip = 1;
    else if (s && s.y - p.y > 0.3) p.lip = -1;
  }

  const stats = { wood: 0, stone: 0 };
  for (const p of plates) stats[p.material]++;
  let wedge = null;

  /** 從三番石標到北出口，走石板不花錢、走木板花 1 的最短路；路上的木板補到 12 片。 */
  function wedgeRoute() {
    if (wedge) return wedge.slice();
    const [mx, my] = FIELD.markers[2], goalY = NORTH_PLATFORM.y0 - C.y;
    const start = nearest(mx - 1.2, -(my + 1.2)), cost = new Map([[start.id, 0]]), from = new Map(), open = [start], done = new Set();
    let end = null;
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (cost.get(open[i].id) < cost.get(open[bi].id)) bi = i;
      const p = open.splice(bi, 1)[0];
      if (done.has(p.id)) continue;
      done.add(p.id);
      if (-p.z >= goalY && Math.abs(p.x) < 6) { end = p; break; }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const q = at(p.ix + dx, p.iy + dy);
        if (!q || done.has(q.id) || Math.abs(q.x - 4) > 14 || q.forced === 'spec') continue;
        const c = cost.get(p.id) + (q.material === 'wood' ? 1 : 0.02) + (dx ? 0.05 : 0);
        if (c < (cost.get(q.id) ?? Infinity)) { cost.set(q.id, c); from.set(q.id, p); open.push(q); }
      }
    }
    const path = [];
    for (let p = end; p; p = from.get(p.id)) path.unshift(p);
    const picked = path.filter((p) => p.material === 'wood').slice(0, FIELD.wedgeCount), has = new Set(picked.map((p) => p.id));
    for (const p of path) for (const dx of [1, -1]) {
      const q = at(p.ix + dx, p.iy);
      if (picked.length < FIELD.wedgeCount && q && q.material === 'wood' && !has.has(q.id) && q.forced !== 'spec') { picked.push(q); has.add(q.id); }
    }
    wedge = picked.map((p) => p.id);
    wedge.path = path.map((p) => p.id);
    return wedge.slice();
  }

  return {
    seed, plates, stats, detunedIds, nestIds, plateAt, nearest,
    byId: (id) => byId.get(id) ?? null,
    cellAt: at,
    nearby(x, z, radius) {
      const out = [], a = Math.floor((x - radius) / C.x), b = Math.floor((x + radius) / C.x);
      const c = Math.floor((-z - radius) / C.y), d = Math.floor((-z + radius) / C.y);
      for (let iy = c; iy <= d; iy++) for (let ix = a; ix <= b; ix++) {
        const p = at(ix, iy);
        if (p && Math.hypot(p.x - x, p.z - z) <= radius) out.push(p);
      }
      return out;
    },
    setState(id, state) { const p = byId.get(id); if (p) p.state = state; return p ?? null; },
    isHighlight: (p) => HIGHLIGHT.has(p.state),
    wedgeRoute,
    wedgePath() { wedgeRoute(); return wedge.path.slice(); },
  };
}
