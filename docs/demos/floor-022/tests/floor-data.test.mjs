// The demo's coordinates against floors/floor-022/map.yaml, compared as text values.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readRoot } from './three-loader.mjs';
import { CABINS, LAKE_OUTLINE, PLACES, REGISTRY_HUT, SEATS, SHORELINE, SPAWN, BLOCK } from '../logic/floor-data.js';
import { BLOCK_ORIGIN, bearingOf, bearingVec, floorToLocal, localToFloor, toLocal, toThree } from '../logic/coords.js';

const map = readRoot('floors/floor-022/map.yaml'), demo = map.slice(map.indexOf('\ndemo_v0_1:'));
assert.ok(demo.length > 1000, 'demo_v0_1 found');
const line = id => { const l = demo.split('\n').find(s => s.includes(`id: "${id}"`)); assert.ok(l, id); return l; };
const num = (l, k) => { const m = l.match(new RegExp(`[{ ,]${k}: (-?[\\d.]+)`)); assert.ok(m, `${k} in ${l}`); return +m[1]; };
const list = (l, k) => { const m = l.match(new RegExp(`${k}: (\\[\\[.*?\\]\\]|\\[[^\\]]*\\])`)); assert.ok(m, `${k} in ${l}`); return JSON.parse(m[1]); };

test('spawn, block and shoreline', () => {
  const s = demo.split('\n').find(l => l.startsWith('  spawn:')), o = demo.split('\n').find(l => l.includes('origin_in_floor_coords'));
  assert.deepEqual([SPAWN.x, SPAWN.y, SPAWN.z, SPAWN.bearing], [num(s, 'x'), num(s, 'y'), num(s, 'z'), num(s, 'facing_bearing_deg')]);
  assert.deepEqual([BLOCK_ORIGIN.x, BLOCK_ORIGIN.y], [num(o, 'x'), num(o, 'y')]); assert.deepEqual(list(demo, 'size_m'), [BLOCK.half * 2, BLOCK.half * 2]);
  assert.deepEqual(SHORELINE, list(demo.slice(demo.indexOf('shoreline:')), 'points'));
});
test('lake outline', () => {
  const part = map.slice(map.indexOf('control_points:'), map.indexOf('  approx:')), pts = [...part.matchAll(/x: (-?\d+), y: (-?\d+)/g)].map(m => [+m[1], +m[2]]);
  assert.equal(pts.length, 18); assert.deepEqual(LAKE_OUTLINE, pts);
});
test('twelve cabins and the registry hut', () => {
  assert.equal(CABINS.length, 12);
  for (const c of CABINS) { const l = line(c.id); assert.deepEqual([c.x, c.y, c.z, c.door], [num(l, 'x'), num(l, 'y'), num(l, 'z'), num(l, 'door_bearing_deg')], c.id); assert.equal(Boolean(c.enterable), l.includes('enterable: true')); }
  const h = line('return_registry_hut'), p = REGISTRY_HUT.position;
  assert.deepEqual([p.x, p.y, p.z, REGISTRY_HUT.door], [num(h, 'x'), num(h, 'y'), num(h, 'z'), num(h, 'door_bearing_deg')]); assert.deepEqual(REGISTRY_HUT.size, list(h, 'footprint_m')); assert.equal(REGISTRY_HUT.signText, '');
});
test('seats', () => { assert.equal(SEATS.length, 4); for (const s of SEATS) { const l = line(s.id); assert.deepEqual([s.x, s.y, s.z, s.facing], [num(l, 'x'), num(l, 'y'), num(l, 'z'), num(l, 'facing_bearing_deg')], s.id); } });
test('paths, piers, stream', () => {
  const P = PLACES, two = (id, o) => assert.deepEqual(o.pts, [list(line(id), 'from'), list(line(id), 'to')], id);
  two('village_lane', P.villageLane); two('main_pier', P.mainPier); two('side_pier', P.sidePier);
  assert.deepEqual(P.mainPier.end, list(line('main_pier'), 'end_platform_m')); assert.equal(P.mainPier.width, num(line('main_pier'), 'width_m')); assert.equal(P.mainPier.z, num(line('main_pier'), 'deck_z'));
  assert.deepEqual(P.westShorePath.pts, list(line('west_shore_path'), 'waypoints')); assert.deepEqual(P.boardwalk.pts, list(line('lakeshore_boardwalk'), 'waypoints')); assert.equal(P.boardwalk.z, num(line('lakeshore_boardwalk'), 'deck_z'));
  assert.deepEqual(P.stream.pts, list(line('stream'), 'centerline')); assert.deepEqual(P.stream.width, list(line('stream'), 'width_m'));
  assert.deepEqual(P.forestTrail.pts, list(line('forest_trail'), 'waypoints')); assert.deepEqual(P.forestTrail.z, list(line('forest_trail'), 'z'));
  for (const [id, o] of [['transfer_gate_plaza', P.plaza], ['waterfront_deck', P.deck], ['boardwalk_landing', P.landing], ['log_bridge', P.logBridge], ['forest_clearing', P.clearing]]) assert.deepEqual([o.x, o.y], [num(line(id), 'x'), num(line(id), 'y')], id);
});
test('one coordinate system', () => {
  assert.deepEqual(toThree(3, 5, 2), { x: 3, y: 2, z: -5 }); assert.deepEqual(toLocal(3, 2, -5), { x: 3, y: 5, z: 2 }); assert.deepEqual(floorToLocal(...Object.values(localToFloor(7, -9))), { x: 7, y: -9 });
  for (const b of [0, 47, 90, 180, 300]) assert.ok(Math.abs(bearingOf(...bearingVec(b)) - b) < 1e-9);
});
