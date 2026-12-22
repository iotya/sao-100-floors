// Where the trees, ferns and grass stand. Seeded, so every visit and every test sees the same forest.
import { BLOCK, FLAGS, PLACES, SHORELINE, SPAWN, TREE_COUNT } from './floor-data.js';
import { ALL_HOUSES, DECKS, PATHS, PLAY_AREA } from './layout.js';
import { openingsOf, wallFrame, windowThrow } from './house-plan.js';
import { FURNITURE } from './props-data.js';
import { bearingOf, angleDiff } from './coords.js';
import { shoreDistance, streamAt, terrainAt } from './terrain.js';
import { polyDist, polygonSigned, rectDist, segDist } from './geom2d.js';
import { fbm2, lerp, rng, smoothstep } from './noise.js';

const C = PLACES.clearing, P = PLACES.plaza;
const houseGap = (x, y) => Math.min(...ALL_HOUSES.map(h => rectDist(x, y, h.rect)));
/** In the wedge kept open so the clearing overlooks the roofs and the lake (35 deg wide, facing NNE). */
export const inClearingView = (x, y, grow = 0) => {
  const d = Math.hypot(x - C.x, y - C.y);
  return d > 1 && Math.abs(angleDiff(bearingOf(x - C.x, y - C.y), 15)) < 20 + grow;
};
const inFirstView = (x, y) => {
  const d = Math.hypot(x - SPAWN.x, y - SPAWN.y), a = angleDiff(bearingOf(x - SPAWN.x, y - SPAWN.y), SPAWN.bearing);
  return d < 125 && a > -14 && a < 22;
};
function nearDeck(x, y, gap) {
  return DECKS.some(d => (d.kind === 'strip' ? polyDist(x, y, d.pts).d - d.half : rectDist(x, y, d)) < gap);
}

function canGrow(x, y, tall, crown) {
  const d = shoreDistance(x, y);
  if (d < (tall ? 4.5 : 3)) return false;
  if (houseGap(x, y) < (tall ? crown + 1.6 : 2)) return false;
  if (Math.hypot(x - P.x, y - P.y) < P.diameter / 2 + (tall ? 2 : 1.5)) return false;
  if (Math.hypot(x - C.x, y - C.y) < C.radius + (tall ? 2 : 0.5)) return false;
  if (inClearingView(x, y, tall ? 3 : 0)) return false;
  if (tall && inFirstView(x, y)) return false;
  for (const p of PATHS) {
    const gap = p.id === 'villageLane' ? 6.5 : p.kind === 'trail' ? (tall ? 1.1 : 0.9) : 1.8;
    if (polyDist(x, y, p.pts).d < p.half + gap) return false;
  }
  const s = streamAt(x, y);
  if (s && s.d < s.half + (tall ? 1.6 : 1)) return false;
  if (nearDeck(x, y, tall ? 3 : 1.6)) return false;
  return !FURNITURE.some(f => Math.hypot(x - f.x, y - f.y) < (f.hu ?? f.r) + 1.2);
}

function scatter(r, { want, box, tries, spacing, accept, make, grid = new Map(), cell = 5 }) {
  const out = [], key = (i, j) => i * 8192 + j;
  for (let n = 0; n < tries && out.length < want; n++) {
    const x = lerp(box[0], box[2], r()), y = lerp(box[1], box[3], r()), gap = spacing(x, y, r);
    const i = Math.floor(x / cell), j = Math.floor(y / cell), reach = Math.ceil((gap + 2) / cell);
    let free = true;
    for (let a = -reach; free && a <= reach; a++) for (let b = -reach; free && b <= reach; b++)
      for (const q of grid.get(key(i + a, j + b)) ?? []) if (Math.hypot(q.x - x, q.y - y) < Math.min(gap, q.gap + 1.5)) { free = false; break; }
    if (!free || !accept(x, y, r)) continue;
    const item = { x, y, gap, ...make(x, y, r) };
    out.push(item);
    const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(item);
  }
  return out;
}

/** Trees inside the block: { x, y, z, form, h, r (trunk), yaw, tilt, tiltDir, tone, young }. */
export function buildTrees() {
  const r = rng(22022), grid = new Map(), b = BLOCK.half;
  const shape = (x, y, h, young) => ({
    z: terrainAt(x, y) - 0.12, h, young, form: Math.floor(r() * 3), r: young ? 0.05 + h * 0.008 : lerp(0.175, 0.35, (h - 16) / 14),
    yaw: r() * Math.PI * 2, tilt: r() * r() * 0.052, tiltDir: r() * Math.PI * 2, tone: r(),
  });
  // a few old trees the village kept
  const kept = [[-99.5, -45.5, 27], [-92.5, -20.6, 25], [-73, -46, 28], [-88.5, -52.8, 24], [-24, -20, 22], [46, -24, 23], [-70, 24, 26]]
    .filter(([x, y]) => canGrow(x, y, true, 2) || Math.hypot(x - P.x, y - P.y) > 13).map(([x, y, h]) => {
      const t = { x, y, gap: 5, ...shape(x, y, h, false) }; const k = Math.floor(x / 5) * 8192 + Math.floor(y / 5);
      if (!grid.has(k)) grid.set(k, []); grid.get(k).push(t); return t;
    }).filter(t => houseGap(t.x, t.y) > 2.2);
  const wild = (x, y) => smoothstep(7, 19, houseGap(x, y)) * smoothstep(3, 14, shoreDistance(x, y) + 4);
  const tall = scatter(r, {
    want: TREE_COUNT - 165 - kept.length, box: [-b, -b, b, b], tries: 60000, grid,
    spacing: (x, y) => lerp(2.9, 8.4, fbm2(x / 21, y / 21, 3, 41) ** 1.2),
    accept: (x, y) => r() < wild(x, y) && canGrow(x, y, true, 3),
    make: (x, y) => shape(x, y, 16 + 14 * Math.pow(r(), 0.8), false),
  });
  const edge = (x, y) => { // dense saplings just outside the play area; loose ones along trail, stream and wood edge
    const e = polygonSigned(x, y, PLAY_AREA);
    if (e < -0.6 && e > -8) return 0.95;
    const s = streamAt(x, y); if (s) return 0.5;
    return e > 0 ? 0.10 + 0.25 * smoothstep(0.55, 0.7, fbm2(x / 13, y / 13, 2, 77)) : 0.15;
  };
  const young = scatter(r, {
    want: 165, box: [-b, -b, b, b], tries: 40000, grid, spacing: () => 1.5 + r() * 1.6,
    accept: (x, y) => r() < edge(x, y) * smoothstep(3, 9, houseGap(x, y)) && canGrow(x, y, false, 1),
    make: (x, y) => shape(x, y, 4 + 5 * r(), true),
  });
  return [...kept, ...tall, ...young].slice(0, TREE_COUNT);
}

/** Lighter forest from the block edge outward, so no view ends in bare ground. */
export function buildOuterTrees(count = 1500) {
  const r = rng(9022), b = BLOCK.half;
  return scatter(r, {
    want: count, box: [-430, -430, 430, 430], tries: 90000, cell: 8,
    spacing: (x, y) => lerp(5.5, 10.5, smoothstep(150, 400, Math.hypot(x, y))) * (0.75 + 0.5 * r()),
    accept: (x, y) => (Math.abs(x) > b || Math.abs(y) > b) && Math.hypot(x, y) < 430 && shoreDistance(x, y) > 5 && !(inClearingView(x, y) && y < 0),
    make: (x, y) => ({ z: terrainAt(x, y) - 0.2, h: 17 + 12 * r(), form: Math.floor(r() * 3), yaw: r() * 6.28, tilt: 0, tiltDir: 0, tone: r(), r: 0.3, outer: true }),
  });
}

/** True where a lit house's window throws its light: people walk there, and a tuft would cut a hard edge into the glow. */
export function inWindowLight(x, y, margin = 0.35) {
  for (const h of ALL_HOUSES) {
    if (!h.lit.length || Math.hypot(x - h.x, y - h.y) > 13) continue;
    const [f, r] = h.to(x, y);
    for (const o of openingsOf(h)) {
      if (o.type !== 'window') continue; const w = wallFrame(h, o.wall), { near, far, half } = windowThrow(o), d = (f - w.f) * w.nf + (r - w.r) * w.nr, u = f * w.uf + r * w.ur, t = (d - near) / (far - near);
      if (t > -0.2 && t < 1 + margin / far && Math.abs(u - o.u) < half(Math.min(Math.max(t, 0), 1)) + margin) return true;
    }
  }
  return false;
}
/** Grass, ferns, heather-like scrub, cones, sticks and roots: { kind, x, y, z, s, yaw, tone }. */
export function buildUndergrowth() {
  const r = rng(515), out = [], b = BLOCK.half - 2;
  const put = (kind, x, y, s) => out.push({ kind, x, y, z: terrainAt(x, y), s, yaw: r() * 6.283, tone: r() });
  const pathGap = (x, y) => Math.min(...PATHS.map(p => polyDist(x, y, p.pts).d - p.half), Math.hypot(x - P.x, y - P.y) - P.diameter / 2);
  const clear = (x, y) => houseGap(x, y) > 0.5 && !nearDeck(x, y, 0.15) && shoreDistance(x, y) > 1.2;
  for (let n = 0; n < 60000 && out.length < 9000; n++) { // grass: path verges, meadow between the houses, shore
    const x = lerp(-b, b, r()), y = lerp(-b, b, r()), g = pathGap(x, y);
    if (g < 0.05 || !clear(x, y)) continue;
    const s = streamAt(x, y); if (s && s.d < s.half + 0.5) continue;
    const verge = 1 - smoothstep(0.2, 2.6, g), village = 1 - smoothstep(9, 22, houseGap(x, y)), shore = 1 - smoothstep(4, 13, shoreDistance(x, y));
    const patch = smoothstep(0.38, 0.62, fbm2(x / 6, y / 6, 3, 9));
    if (r() < Math.max(verge * 0.8, village * patch, shore * (0.25 + 0.6 * patch), 0.05 * patch)) put('grass', x, y, 0.55 + 0.6 * r());
  }
  const ferns = [];
  for (let n = 0; n < 9000 && ferns.length < 620; n++) { // ferns: stream banks, fallen wood, damp hollows
    const x = lerp(55, 114, r()), y = lerp(-b, -16, r()), s = streamAt(x, y);
    if (!s || s.d < s.half + 0.7 || pathGap(x, y) < 0.2 || r() > 1.1 - s.d / 6) continue;
    ferns.push(1); put('fern', x, y, 0.6 + 0.7 * r());
  }
  for (const f of FURNITURE) if (['sitLog', 'pile', 'stump', 'fallen'].includes(f.kind)) for (let i = 0; i < 6; i++) {
    const a = r() * 6.283, d = (f.hu ?? f.r) * 0.7 + 0.5 + r() * 0.7, x = f.x + Math.cos(a) * d, y = f.y + Math.sin(a) * d;
    if (clear(x, y) && pathGap(x, y) > 0.1) put(r() < 0.5 ? 'fern' : 'grass', x, y, 0.5 + 0.4 * r());
  }
  let twigs = 0;
  for (let n = 0; n < 30000 && twigs < 1500; n++) { // forest floor litter, thickest near the trail where it is seen
    const x = lerp(-b, b, r()), y = lerp(-b, 40, r()), d = shoreDistance(x, y), h = houseGap(x, y);
    if (d < 8 || h < 6) continue;
    const g = polyDist(x, y, PATHS.find(p => p.id === 'forestTrail').pts).d;
    if (r() > (g < 14 ? 0.9 : 0.12)) continue;
    const s = streamAt(x, y); if (s && s.d < s.half + 1) continue;
    twigs++; put(r() < 0.55 ? 'cone' : 'stick', x, y, 0.7 + 0.6 * r());
  }
  return out.filter(o => (o.kind !== 'grass' && o.kind !== 'fern') || !inWindowLight(o.x, o.y));
}

/** Boulders in and beside the stream and along the shore: { x, y, z, s: [a, b, c], yaw, wet }. */
export function buildRocks() {
  const r = rng(808), out = [];
  if (FLAGS.hasStream) {
    const pts = PLACES.stream.pts;
    for (let n = 0; n < 1500 && out.length < 190; n++) {
      const x = lerp(62, 106, r()), y = lerp(-128, -14, r()), s = streamAt(x, y);
      if (!s || s.d > s.half + 1.3 || Math.hypot(x - 84, y + 87) < 1.4) continue;
      if (Math.min(...pts.slice(1).map((p, i) => segDist(x, y, pts[i][0], pts[i][1], p[0], p[1]).d)) > 3) continue;
      const k = 0.1 + 0.38 * r() ** 2.4;
      out.push({ x, y, z: terrainAt(x, y) + k * 0.1, s: [k * (0.9 + r() * 0.6), k * (0.55 + r() * 0.3), k * (0.8 + r() * 0.5)], yaw: r() * 6.28, wet: s.d < s.half ? 1 : 0.3, tone: r() });
    }
  }
  for (let n = 0; n < 3000 && out.length < 470; n++) { // shore stones
    const i = Math.floor(r() * (SHORELINE.length - 1)), t = r(), a = SHORELINE[i], c = SHORELINE[i + 1];
    const x = lerp(a[0], c[0], t) + (r() - 0.5) * 12, y = lerp(a[1], c[1], t) + (r() - 0.5) * 12, d = shoreDistance(x, y);
    if (d < -5 || d > 2.6 || nearDeck(x, y, 0.5)) continue;
    const k = 0.09 + 0.3 * r() ** 2.6;
    out.push({ x, y, z: terrainAt(x, y) + k * 0.05, s: [k * (1 + r() * 0.6), k * (0.5 + r() * 0.3), k * (0.9 + r() * 0.5)], yaw: r() * 6.28, wet: d < 0.3 ? 1 : 0, tone: r() });
  }
  return out;
}

/** Trunk circles for the colliders. */
export const trunkSolids = trees => trees.map(t => ({ id: t.young ? 'sapling' : 'tree', x: t.x, y: t.y, r: t.young ? 0.12 : t.r + 0.04 }));
