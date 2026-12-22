// Heights, what stands where, and what the feet report.
import test from 'node:test';
import assert from 'node:assert/strict';
import './three-loader.mjs';
import { PLACES, WATER_Z } from '../logic/floor-data.js';
import { ALL_HOUSES, DECKS, OPEN_HOUSE, PATHS } from '../logic/layout.js';
import { SURFACES, groundAt, walkAt } from '../logic/walk.js';
import { STREAM_LINE, shoreDistance, streamAt, streamHalfWidth, terrainAt } from '../logic/terrain.js';
import { polyDist } from '../logic/geom2d.js';
import { buildRocks, buildTrees, buildUndergrowth } from '../logic/forest.js';
import { BOATS, FURNITURE } from '../logic/props-data.js';
const { buildPosts } = await import('../world/decks.js');

const near = (v, want, tol, what) => assert.ok(Math.abs(v - want) <= tol, `${what}: ${v.toFixed(2)}, expected ${want} +/- ${tol}`);
const corners = (h, grow = 0) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([f, r]) => h.at(f * (h.d / 2 + grow), r * (h.w / 2 + grow)));
const outline = (h, grow = 0) => { const c = corners(h, grow), out = []; c.forEach((a, i) => { const b = c[(i + 1) % 4]; for (let k = 0; k < 8; k++) out.push([a[0] + (b[0] - a[0]) * k / 8, a[1] + (b[1] - a[1]) * k / 8]); }); return out; };

test('checkpoints of the design', () => {
  const P = PLACES; near(terrainAt(-86, -36), 4.0, 0.3, 'plaza'); near(terrainAt(-76, -30), 3.4, 0.3, 'lane top'); near(terrainAt(-30, 14), 1.1, 0.3, 'lane bottom'); near(terrainAt(-32, -104), 12.1, 0.3, 'clearing'); near(terrainAt(13, 66), -3.7, 0.3, 'bed at the pier end');
  P.forestTrail.pts.forEach(([x, y], i) => near(i === 4 ? walkAt(x, y).z - 0.3 : terrainAt(x, y), P.forestTrail.z[i], 0.3, `trail ${i}`)); // point 4 is the bridge deck, 0.3 above its banks
});
test('no holes, no NaN, no cliffs', () => {
  for (let y = -130; y <= 130; y += 1.3) { let last = null; for (let x = -130; x <= 130; x += 0.5) { const z = terrainAt(x, y); assert.ok(Number.isFinite(z), `${x},${y}`); if (last !== null) assert.ok(Math.abs(z - last) < 0.6, `step of ${(z - last).toFixed(2)} at ${x},${y}`); last = z; } }
  for (let a = 0; a < 360; a += 3) for (let r = 130; r < 3600; r += 90) assert.ok(Number.isFinite(terrainAt(Math.sin(a) * r, Math.cos(a) * r)));
  assert.equal(groundAt(-86, 36), walkAt(-86, -36).z, 'Three wrapper flips the sign of y');
});
test('houses stand on dry land, apart, clear of paths and stream', () => {
  assert.equal(ALL_HOUSES.length, 13);
  ALL_HOUSES.forEach((h, i) => {
    for (const [x, y] of outline(h)) {
      assert.ok(shoreDistance(x, y) > 1.5, `${h.id} too near the lake`); assert.ok(Math.abs(terrainAt(x, y) - h.z) < 0.35, `${h.id} ground ${terrainAt(x, y).toFixed(2)} against ${h.z}`);
      for (const p of PATHS) if (p.kind !== 'track') assert.ok(polyDist(x, y, p.pts).d > p.half, `${h.id} on ${p.id}`);
      assert.ok(polyDist(x, y, STREAM_LINE).d > 3, `${h.id} in the stream`);
      for (const o of ALL_HOUSES.slice(i + 1)) { const [f, r] = o.to(x, y); assert.ok(Math.abs(f) > o.d / 2 + 1 || Math.abs(r) > o.w / 2 + 1, `${h.id} meets ${o.id}`); }
    }
  });
});
test('pier and boardwalk posts stand in water and reach the bed', () => {
  const posts = buildPosts(), at = id => { const d = DECKS.find(k => k.id === id); return posts.filter(p => p.deck === d.z && (d.kind === 'strip' ? polyDist(p.x, p.y, d.pts).d < d.half + 0.1 : Math.hypot(p.x - d.x, p.y - d.y) < 4.6)); };
  for (const p of posts) assert.ok(p.bottom < terrainAt(p.x, p.y) - 0.2 && p.top > p.deck);
  const pier = at('pier').filter(p => Math.hypot(p.x + 20, p.y - 24) > 9), walk = at('boardwalk').filter(p => p.x > -3 && p.x < 121); // map.yaml starts the boardwalk on the beach beside the deck, so its first 9 m stand on sand
  assert.ok(pier.length >= 16 && walk.length >= 60, `${pier.length} pier, ${walk.length} boardwalk`);
  for (const p of [...pier, ...at('pierEnd')]) assert.ok(terrainAt(p.x, p.y) < WATER_Z - 0.1, `pier post dry at ${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  const dry = walk.filter(p => terrainAt(p.x, p.y) >= WATER_Z); assert.ok(dry.length === 0, `dry boardwalk posts: ${dry.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)}`);
});
test('nothing floats', () => {
  for (const t of buildTrees()) { const d = t.z - terrainAt(t.x, t.y); assert.ok(d <= 0.02 && d > -0.6, `tree ${d.toFixed(2)}`); assert.ok(shoreDistance(t.x, t.y) > 1); }
  for (const o of buildUndergrowth()) assert.ok(Math.abs(o.z - terrainAt(o.x, o.y)) < 0.03);
  for (const o of buildRocks()) { const under = o.z - o.s[1] - terrainAt(o.x, o.y); assert.ok(under < 0, `rock ${under.toFixed(2)}`); }
  for (const f of FURNITURE) if (f.z !== undefined) near(walkAt(f.x, f.y).z, f.z, 0.02, f.id);
  for (const b of BOATS) assert.ok(terrainAt(b.x, b.y) < -0.35, `${b.id} aground`);
});
test('the stream runs downhill inside its bed', () => {
  let last = Infinity;
  for (let s = 0; s < 118; s += 2) { const p = STREAM_LINE, q = polyDist(...pointAt(p, s), p), st = streamAt(...pointAt(p, s)); if (!st) continue; assert.ok(st.level <= last + 1e-6, `uphill at ${s}`); last = st.level; assert.ok(terrainAt(...pointAt(p, s)) < st.level, `dry at ${s}`); assert.ok(streamHalfWidth(s) >= 0.7 && streamHalfWidth(s) <= 1.25); assert.ok(q.d < 1e-6); }
});
function pointAt(pts, s) { for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (s <= l) return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * s / l, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * s / l]; s -= l; } return pts.at(-1); }
test('five kinds of ground', () => {
  const kind = (x, y, name, friction, z) => { const w = walkAt(x, y, z); assert.equal(w.surface, name, `${x},${y}`); assert.equal(SURFACES[w.surface].friction, friction); };
  kind(56, 5, 'boardwalk', 0.7); kind(-20, 24, 'boardwalk', 0.7); kind(13, 66, 'boardwalk', 0.7); kind(84, -87, 'boardwalk', 0.7);
  kind(42, -102, 'needles', 0.6); kind(40, -60, 'needles', 0.6); kind(-58, 58, 'shallows', 0.45); kind(-86, -36, 'dirt', 0.7); kind(-53, -8, 'dirt', 0.7);
  kind(...OPEN_HOUSE.at(-0.5, 0.6), 'floor', 0.7); assert.equal(walkAt(-86, -36).id, 'terrain'); assert.equal(SURFACES.dirt.proposed, true);
});
