// Lake polygon in local coordinates: the lake outline (closed Catmull-Rom) with the south-west cove
// replaced by the detailed, rounded shoreline of the block.
import { LAKE_OUTLINE, SHORELINE } from './floor-data.js';
import { floorToLocal } from './coords.js';
import { catmull, roundCorners, inPolygon } from './geom2d.js';

export const SHORE = roundCorners(SHORELINE, 22);

function buildPolygon() {
  const P = LAKE_OUTLINE.map(([x, y]) => { const l = floorToLocal(x, y); return [l.x, l.y]; }), n = P.length, out = [];
  for (let i = 1; i < n - 1; i++) { // north cove end, clockwise round the lake, to the east cove end
    const steps = 12;
    for (let k = 0; k < steps; k++) out.push(catmull(P[(i - 1 + n) % n], P[i], P[(i + 1) % n], P[(i + 2) % n], k / steps));
  }
  for (let i = SHORE.length - 1; i > 0; i--) out.push(SHORE[i]);
  return out;
}
export const LAKE = buildPolygon();

// Flat segment tables: [ax, ay, dx, dy, 1/len2]. Near the block only the cove counts.
const table = keep => {
  const out = [];
  LAKE.forEach((p, i) => {
    const q = LAKE[(i + 1) % LAKE.length], dx = q[0] - p[0], dy = q[1] - p[1];
    if (keep(p, q)) out.push(p[0], p[1], dx, dy, 1 / Math.max(dx * dx + dy * dy, 1e-9));
  });
  return Float64Array.from(out);
};
const ALL = table(() => true), COVE = table((p, q) => Math.min(Math.hypot(...p), Math.hypot(...q)) < 420);

function signed(x, y, T, full) {
  let best = Infinity, inside = false;
  for (let i = 0; i < T.length; i += 5) {
    const px = x - T[i], py = y - T[i + 1], dx = T[i + 2], dy = T[i + 3];
    let t = (px * dx + py * dy) * T[i + 4]; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = px - dx * t, ey = py - dy * t, d = ex * ex + ey * ey;
    if (d < best) best = d;
    // even-odd crossing test (only complete on the full table)
    if (full && (T[i + 1] + dy > y) !== (T[i + 1] > y) && x < dx * (y - T[i + 1]) / dy + T[i]) inside = !inside;
  }
  return inside ? -Math.sqrt(best) : Math.sqrt(best);
}
// Around the block the polygon is replaced by the cove shore closed far out over the lake.
const cove = LAKE.filter(p => Math.hypot(...p) < 420), first = cove[0];
const start = LAKE.findIndex((p, i) => Math.hypot(...p) < 420 && Math.hypot(...LAKE[(i - 1 + LAKE.length) % LAKE.length]) >= 420);
const ring = Array.from({ length: cove.length }, (_, i) => LAKE[(start + i) % LAKE.length]);
const NEAR_POLY = first ? [...ring, [ring[ring.length - 1][0], 900], [900, 900], [900, ring[0][1]]] : LAKE;

/** Signed distance to the lake shore: positive on land, negative in the water. */
export function shoreDistance(x, y) {
  if (Math.abs(x) > 190 || Math.abs(y) > 190) return signed(x, y, ALL, true);
  const d = signed(x, y, COVE, false);
  return inPolygon(x, y, NEAR_POLY) ? -d : d;
}
