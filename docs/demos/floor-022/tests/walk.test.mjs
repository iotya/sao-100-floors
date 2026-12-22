// Walking the whole loop with the real body and colliders, sitting, the door, the edge of the map.
import test from 'node:test';
import assert from 'node:assert/strict';
import './three-loader.mjs';
import { SEATS, SPAWN } from '../logic/floor-data.js';
import { OPEN_HOUSE, ROUTES } from '../logic/layout.js';
import { bearingOf, bearingVec } from '../logic/coords.js';
import { createBody, placeBody, stepBody, WALK } from '../logic/movement.js';
import { createSolids, edgeRoom } from '../logic/solids.js';
import { buildTrees, trunkSolids } from '../logic/forest.js';
import { DOOR_SPOT, createDoor } from '../logic/door.js';
import { seatEye, LOOK_YAW } from '../logic/seats.js';
import { STEP_UP, walkAt } from '../logic/walk.js';
import { polyLength, resample } from '../logic/geom2d.js';
import { createWalker } from '../player/walker.js';

const solids = createSolids(trunkSolids(buildTrees())), DT = 1 / 60, still = { forward: 0, strafe: 0, run: false };
/** Walk to each point in turn. Returns { ok, at, seconds, surfaces }. */
function follow(b, pts, { run = false } = {}) {
  let t = 0; const surfaces = new Set();
  for (const [x, y] of pts) { let best = Infinity, stuck = 0; while (Math.hypot(x - b.x, y - b.y) > 0.7) { stepBody(b, { forward: 1, strafe: 0, run }, bearingOf(x - b.x, y - b.y), DT, solids); t += DT; surfaces.add(b.surface); assert.ok(Number.isFinite(b.z)); const d = Math.hypot(x - b.x, y - b.y); if (d < best - 0.01) { best = d; stuck = 0; } else if ((stuck += DT) > 3) return { ok: false, at: [b.x, b.y, b.z], goal: [x, y] }; } }
  return { ok: true, seconds: t, surfaces };
}
for (const [name, pts] of Object.entries(ROUTES)) test(`route ${name} can be walked both ways`, () => {
  const line = resample(pts, 0.5); let z = walkAt(...line[0]).z; // no step taller than the legs manage
  for (const [x, y] of line) { const w = walkAt(x, y, z + 0.01); assert.ok(Math.abs(w.z - z) <= STEP_UP, `step ${(w.z - z).toFixed(2)} at ${x.toFixed(1)},${y.toFixed(1)}`); z = w.z; }
  for (const way of [pts, [...pts].reverse()]) { const b = placeBody(createBody(SPAWN), ...way[0]), r = follow(b, way.slice(1)); assert.ok(r.ok, `stuck at ${r.at} on the way to ${r.goal}`); assert.ok(r.seconds < polyLength(pts) / WALK * 1.5 + 6, `${name} took ${r.seconds?.toFixed(0)} s`); }
});
test('ground reports change along the way', () => {
  const b = placeBody(createBody(SPAWN), -23, 21), seen = follow(b, [...ROUTES.boardwalk.slice(1), ...ROUTES.boardwalkToClearing.slice(1)]).surfaces; assert.ok(seen.has('boardwalk') && seen.has('needles'), [...seen].join());
  placeBody(b, -29, 21); assert.ok(follow(b, ROUTES.westShore.slice(2)).surfaces.has('shallows'));
});
test('speeds and stopping', () => {
  const b = placeBody(createBody(SPAWN), 20, 15.5), run = (n, input, dir = 108) => { for (let i = 0; i < n; i++) stepBody(b, input, dir, DT, solids); };
  run(60, { forward: 1, strafe: 0, run: false }); assert.ok(Math.abs(b.speed - 1.6) < 0.05, `walk ${b.speed}`); run(60, { forward: 1, strafe: 0, run: true }); assert.ok(Math.abs(b.speed - 3.2) < 0.05, `run ${b.speed}`);
  const slide = (x, y) => { placeBody(b, x, y); run(40, { forward: 1, strafe: 0, run: false }, 336); const p = [b.x, b.y]; run(90, still, 336); return Math.hypot(b.x - p[0], b.y - p[1]); };
  const stones = slide(-58, 58), wood = (() => { placeBody(b, 20, 15.5); run(40, { forward: 1, strafe: 0, run: false }); const p = [b.x, b.y]; run(90, still); return Math.hypot(b.x - p[0], b.y - p[1]); })(); assert.ok(stones > wood + 0.15, `stones ${stones.toFixed(2)} wood ${wood.toFixed(2)}`);
});
test('nobody leaves the decks or the block, or wades past half a metre', () => {
  for (const [x, y, z] of [[13, 66, 1], [-14, 30, 1], [56, 5, 0.9], [-60, 60], [-86, -36], [92, -86], [-32, -104], [-103, -42], [120, -16.5, 0.9]]) for (let a = 0; a < 360; a += 20) {
    const b = placeBody(createBody(SPAWN), x, y, z); for (let i = 0; i < 60 * 22; i++) stepBody(b, { forward: 1, strafe: 0, run: true }, a, DT, solids);
    assert.ok(b.z > -0.55, `sank to ${b.z.toFixed(2)} from ${x},${y} at ${a}`); assert.ok(edgeRoom(b.x, b.y) > -0.05 || b.platform !== 'terrain' || b.z < 0.3, `left the block at ${b.x.toFixed(1)},${b.y.toFixed(1)}`);
  }
});
test('the view from every seat is free for three metres', () => {
  for (const s of SEATS) { const e = seatEye(s); for (const da of [-20, -10, 0, 10, 20]) { const [dx, dy] = bearingVec(s.facing + da), reach = s.cabin && Math.abs(da) > 10 ? 0.6 : 3; const d = solids.ray(e.x, e.y, dx, dy, e.z, reach); assert.ok(d >= reach, `${s.id} at ${da} blocked after ${d.toFixed(2)} m`); } }
});
test('sitting, looking, standing up', () => {
  const w = createWalker(solids);
  for (const s of SEATS) {
    w.teleport(s.x, s.y - 0.1, s.z + 0.3); assert.ok(w.sit(s.id)); for (let i = 0; i < 40; i++) w.update(DT, still);
    assert.ok(Math.abs(w.eye.z - (s.z + s.eye)) < 1e-6 && Math.abs(w.bearing - s.facing) < 1e-6, s.id); w.turn(500, 90); assert.ok(Math.abs(w.bearing - (s.facing + LOOK_YAW)) < 1e-6 && w.pitch === 35);
    assert.equal(w.calm, false); for (let i = 0; i < 250; i++) w.update(DT, still); assert.equal(w.calm, true);
    for (let i = 0; i < 60; i++) w.update(DT, { forward: 1, strafe: 0, run: false }); assert.equal(w.seat, null); assert.ok(!solids.hits(w.body.x, w.body.y, 0.27, w.body.z, w.body.z + 1.7), `${s.id}: stood up inside something`); assert.ok(Math.abs(w.body.z - s.z) < 0.5);
  }
  assert.equal(w.sit('nowhere'), false);
});
test('the cabin door', () => {
  const door = createDoor(solids.door), out = OPEN_HOUSE.at(OPEN_HOUSE.d / 2 + 1.1, 0), into = OPEN_HOUSE.at(1.6, 0), walkIn = () => { const b = placeBody(createBody(SPAWN), ...out); return follow(b, [into]).ok; };
  assert.equal(walkIn(), false, 'shut'); assert.equal(door.toggle({ x: out[0], y: out[1] }), 'open'); for (let i = 0; i < 47; i++) door.update(DT); assert.ok(door.amount < 1); for (let i = 0; i < 3; i++) door.update(DT); assert.equal(door.amount, 1); assert.ok(Math.abs(door.angle - 95 * Math.PI / 180) < 1e-9);
  assert.equal(walkIn(), true, 'open'); assert.equal(door.toggle(DOOR_SPOT), null, 'will not shut on a visitor'); assert.equal(door.toggle({ x: into[0], y: into[1] }), 'close'); assert.equal(solids.door.on, true);
});
