// Collision shapes in local coordinates: circles and oriented boxes with a height range.
import { ALL_HOUSES, DECKS, BRIDGE_DIR, PLAY_AREA } from './layout.js';
import { FLAGS, HOUSE, PLACES } from './floor-data.js';
import { WALLS, ROOM, canEnter, openingsOf, solidSpans, wallFrame } from './house-plan.js';
import { polyAt, polyLength, polygonSigned, segDist } from './geom2d.js';
import { terrainAt } from './terrain.js';
import { FURNITURE } from './props-data.js';

const box = (id, x, y, ux, uy, hu, hv, z0, z1, extra = {}) => ({ type: 'box', id, x, y, ux, uy, hu, hv, z0, z1, on: true, ...extra });
const bar = (id, a, b, half, z0, z1) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return box(id, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[0] - a[0]) / l, (b[1] - a[1]) / l, l / 2, half, z0, z1); };

function houseSolids() {
  const out = [];
  for (const h of ALL_HOUSES) {
    const inHouse = (id, f, r, hf, hr, z0, z1, extra) => { const [x, y] = h.at(f, r); return box(`${h.id}:${id}`, x, y, h.fx, h.fy, hf, hr, z0, z1, extra); };
    if (!canEnter(h)) out.push(inHouse('body', 0, 0, h.d / 2, h.w / 2, h.z - 1, h.z + 6));
    else {
      const open = openingsOf(h);
      for (const wall of WALLS) for (const [u0, u1, z0, z1] of solidSpans(h, wall, open)) {
        if (u1 - u0 < 0.02 || z1 - z0 < 0.02) continue;
        const w = wallFrame(h, wall), u = (u0 + u1) / 2, l = (u1 - u0) / 2;
        out.push(inHouse(`wall:${wall}`, w.f + w.uf * u, w.r + w.ur * u, w.uf ? l : HOUSE.log / 2, w.ur ? l : HOUSE.log / 2, h.floorZ + z0, h.floorZ + z1));
      }
      const door = open.find(o => o.type === 'door'), w = wallFrame(h, 'front');
      out.push(inHouse('door', w.f, door.u, 0.06, door.w / 2, h.floorZ, h.floorZ + door.h, { door: true }));
      for (const [id, o] of Object.entries(ROOM)) for (const [i, p] of [o].flat().entries()) {
        const s = { df: 0.36, dr: 0.36, dz: 0.45, z: 0, ...p };
        out.push(inHouse(`${id}${i}`, s.f, s.r, s.df / 2, s.dr / 2, h.floorZ + s.z, h.floorZ + s.z + s.dz));
      }
    }
    if (h.annex) { const side = h.chimney === 'l' ? 1 : -1; out.push(inHouse('annex', -h.d / 2 + 2.6, side * (h.w / 2 + h.annex / 2), 2.4, h.annex / 2, h.z - 1, h.z + 2.6)); }
    if (h.chimney) { const side = h.chimney === 'l' ? -1 : 1; out.push(inHouse('chimney', 0, side * (h.w / 2 + 0.35), 0.62, 0.5, h.z - 1, h.z + 8)); }
    if (h.porch) for (const s of [-1, 1]) { const [x, y] = h.at(h.d / 2 + h.porch - 0.18, s * (h.w / 2 - 0.45)); out.push({ type: 'circle', id: `${h.id}:post`, x, y, r: 0.12, z0: h.z, z1: h.z + 3.5, on: true }); }
  }
  return out;
}

/** Rail runs on the land side of the boardwalk: arc length ranges, with gaps for the hut walk and the landing. */
export const RAIL_RUNS = (() => {
  const b = DECKS.find(d => d.id === 'boardwalk'), at = p => { let best = 0, bd = 1e9; for (let s = 0; s < polyLength(b.pts); s += 0.25) { const q = polyAt(b.pts, s), d = Math.hypot(q.x - p[0], q.y - p[1]); if (d < bd) { bd = d; best = s; } } return best; };
  const hut = at([38, 9.9]), land = at([PLACES.landing.x, PLACES.landing.y]);
  return [[2.6, hut - 1.3], [hut + 1.3, land - 1.3], [land + 1.3, polyLength(b.pts) - 0.6]];
})();
export function railPoint(s, side = 1.02) { // the boardwalk runs east with the land on its right
  const b = DECKS.find(d => d.id === 'boardwalk'), p = polyAt(b.pts, s);
  return [p.x + p.ty * side, p.y - p.tx * side];
}
export const EAST_GATE = { x: 122, y: -17 };

function siteSolids() {
  const out = [];
  for (const [s0, s1] of RAIL_RUNS) {
    const n = Math.ceil((s1 - s0) / 3);
    for (let i = 0; i < n; i++) out.push(bar('rail', railPoint(s0 + (s1 - s0) * i / n), railPoint(s0 + (s1 - s0) * (i + 1) / n), 0.06, 0.7, 1.95));
  }
  const b = DECKS.find(d => d.id === 'boardwalk'), end = polyAt(b.pts, polyLength(b.pts) - 16);
  out.push(box('gate', EAST_GATE.x, EAST_GATE.y, end.tx, end.ty, 0.12, 1.25, 0.5, 2.3));
  if (FLAGS.hasStream) {
    const g = PLACES.logBridge, side = [-BRIDGE_DIR[1], BRIDGE_DIR[0]], c = [g.x + side[0] * 0.62, g.y + side[1] * 0.62];
    out.push(box('bridgeRail', c[0], c[1], BRIDGE_DIR[0], BRIDGE_DIR[1], 3.3, 0.05, 6.2, 7.3));
  }
  for (const f of FURNITURE) {
    const z = f.z ?? terrainAt(f.x, f.y);
    if (f.r) out.push({ type: 'circle', id: f.id, x: f.x, y: f.y, r: f.r, z0: z - 0.5, z1: z + f.h, on: true });
    else { const [ux, uy] = f.axis; out.push(box(f.id, f.x, f.y, ux, uy, f.hu, f.hv, z - 0.5, z + f.h)); }
  }
  return out;
}

const CELL = 8;
/** Collider set with a uniform grid. addCircles() takes tree trunks. */
export function createSolids(circles = []) {
  const all = [...houseSolids(), ...siteSolids(), ...circles.map(c => ({ type: 'circle', on: true, z0: -2, z1: 99, ...c }))], grid = new Map();
  all.forEach(s => {
    const g = s.type === 'circle' ? s.r : Math.hypot(s.hu, s.hv);
    for (let i = Math.floor((s.x - g - 1) / CELL); i <= Math.floor((s.x + g + 1) / CELL); i++)
      for (let j = Math.floor((s.y - g - 1) / CELL); j <= Math.floor((s.y + g + 1) / CELL); j++) {
        const k = i * 4096 + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s);
      }
  });
  const near = (x, y) => grid.get(Math.floor(x / CELL) * 4096 + Math.floor(y / CELL)) ?? [];
  return {
    all, near,
    door: all.find(s => s.door) ?? null,
    /** Push a body circle out of everything it overlaps. Mutates and returns p = { x, y }. */
    resolve(p, r, z0, z1) {
      for (let pass = 0; pass < 3; pass++) {
        let hit = false;
        for (const s of near(p.x, p.y)) {
          if (!s.on || z1 < s.z0 || z0 + 0.3 > s.z1) continue;
          const dx = p.x - s.x, dy = p.y - s.y;
          if (s.type === 'circle') {
            const d = Math.hypot(dx, dy), need = r + s.r;
            if (d < need) { const k = d > 1e-6 ? need / d : 0; p.x = s.x + (k ? dx * k : need); p.y = s.y + dy * k; hit = true; }
            continue;
          }
          const u = dx * s.ux + dy * s.uy, v = -dx * s.uy + dy * s.ux;
          const cu = Math.max(-s.hu, Math.min(s.hu, u)), cv = Math.max(-s.hv, Math.min(s.hv, v));
          let nu = u, nv = v;
          if (cu === u && cv === v) { // centre inside: leave through the nearest face
            if (s.hu - Math.abs(u) < s.hv - Math.abs(v)) nu = Math.sign(u || 1) * (s.hu + r); else nv = Math.sign(v || 1) * (s.hv + r);
          } else {
            const d = Math.hypot(u - cu, v - cv);
            if (d >= r) continue;
            nu = cu + (u - cu) / d * r; nv = cv + (v - cv) / d * r;
          }
          p.x = s.x + nu * s.ux - nv * s.uy; p.y = s.y + nu * s.uy + nv * s.ux; hit = true;
        }
        if (!hit) break;
      }
      return p;
    },
    /** True when a body at (x, y) overlaps something. */
    hits(x, y, r, z0, z1) { const p = this.resolve({ x, y }, r, z0, z1); return Math.hypot(p.x - x, p.y - y) > 1e-4; },
    /** Distance to the first solid along a level ray at height z, up to max. */
    ray(x, y, dx, dy, z, max) {
      for (let t = 0; t <= max; t += 0.04) {
        const px = x + dx * t, py = y + dy * t;
        for (const s of near(px, py)) {
          if (!s.on || z < s.z0 || z > s.z1) continue;
          const ex = px - s.x, ey = py - s.y;
          if (s.type === 'circle' ? Math.hypot(ex, ey) < s.r : Math.abs(ex * s.ux + ey * s.uy) < s.hu && Math.abs(-ex * s.uy + ey * s.ux) < s.hv) return t;
        }
      }
      return max;
    },
  };
}

/** Metres left to the edge of v0.1 (positive inside). */
export const edgeRoom = (x, y) => polygonSigned(x, y, PLAY_AREA);
/** Unit vector from (x, y) toward the inside, away from the nearest edge. */
export function edgeInward(x, y) {
  let best = Infinity, n = [0, 0];
  PLAY_AREA.forEach((a, i) => {
    const b = PLAY_AREA[(i + 1) % PLAY_AREA.length], r = segDist(x, y, a[0], a[1], b[0], b[1]);
    if (r.d < best) { best = r.d; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }
  });
  const p = polygonSigned(x + n[0] * 0.01, y + n[1] * 0.01, PLAY_AREA) > polygonSigned(x, y, PLAY_AREA) ? 1 : -1;
  return [n[0] * p, n[1] * p];
}
