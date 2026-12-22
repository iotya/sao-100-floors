// 奧舞台傾斜 0 與 8 度時，板面上方 0.05–2 m 內不得有地形、樹、立柱或其他場景頂點。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWorldPlan } from '../logic/world-plan.js';
import { createWorld } from '../world/index.js';
import { createFallbackDeck } from '../world/fallback-deck.js';
import { createArena } from '../boss/arena.js';
import { createArenaView } from '../boss/arena-view.js';
import { QUALITY } from '../config/look.js';
import { INNER_STAGE as I, STAGE_POSTS, lowestDeck } from '../config/zones.js';

const plan = createWorldPlan(), ctx = { THREE, quality: QUALITY.standard }, world = createWorld(ctx, plan), arena = createArena(), RAD = Math.PI / 180;
/** 走過每一個三角形，在內部取樣，大三角形中間穿出來也抓得到。 */
function eachPoint(root, visit) {
  root.updateMatrixWorld(true); const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3(), m = new THREE.Matrix4();
  root.traverse((mesh) => {
    if (!mesh.isMesh || /sky|veil|ears|ring|light-bar|ambient/.test(mesh.name)) return;
    const g = mesh.geometry, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, count = mesh.isInstancedMesh ? mesh.count : 1;
    for (let i = 0; i < count; i++) {
      m.copy(mesh.matrixWorld); if (mesh.isInstancedMesh) { const l = new THREE.Matrix4(); mesh.getMatrixAt(i, l); m.multiply(l); if (Math.hypot(m.elements[12] - 64, m.elements[14] + 624) > 60) continue; }
      for (let t = 0; t < n; t += 3) {
        [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, ix ? ix.getX(t + k) : t + k).applyMatrix4(m));
        if (Math.max(a.x, b.x, c.x) < I.rect.x0 || Math.min(a.x, b.x, c.x) > I.rect.x1 || Math.max(a.z, b.z, c.z) < -I.rect.y1 || Math.min(a.z, b.z, c.z) > -I.rect.y0) continue;
        const k = Math.min(12, Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.5)));
        for (let u = 0; u <= k; u++) for (let v = 0; v <= k - u; v++) visit(q.copy(a).addScaledVector(b, u / k).addScaledVector(c, v / k).addScaledVector(a, -(u + v) / k), mesh);
      }
    }
  });
}
const inside = (q) => q.x > I.rect.x0 + 0.3 && q.x < I.rect.x1 - 0.1 && q.z > -I.rect.y1 + 0.1 && q.z < -I.rect.y0 - 0.1;

test('場地與世界用同一個傾角', () => { assert.equal(arena.config.tiltDeg, I.tiltDeg); assert.ok(Math.abs(lowestDeck(84) - (42 - 40 * Math.tan(8 * RAD))) < 1e-9); });

for (const tilt of [0, 8]) test(`傾斜 ${tilt} 度：板面上方 0.05–2 m 是空的`, () => {
  const hits = new Map(); let seen = 0;
  eachPoint(world.group, (q, mesh) => { if (!inside(q)) return; seen++; const up = q.y - (42 - (q.x - I.rect.x0) * Math.tan(tilt * RAD)); if (up > 0.05 && up < 2) hits.set(mesh.name, (hits.get(mesh.name) ?? 0) + 1); });
  assert.ok(seen > 200, `只看到 ${seen} 點`); assert.deepEqual([...hits], []);
});

test('立柱上段接得上下段，傾斜時不穿出板面', () => {
  const view = createArenaView(ctx, { arena, fx: null }), legs = view.group.getObjectByName('legs'); assert.equal(legs.count, STAGE_POSTS.length);
  const far = createFallbackDeck(world.mats).group; assert.ok(far.children.length);
  for (const tilt of [0, 8]) {
    view.deck.rotation.z = -tilt * RAD; view.deck.scale.x = 1 / Math.cos(tilt * RAD); const box = [];
    eachPoint({ updateMatrixWorld: () => view.group.updateMatrixWorld(true), traverse: (f) => f(legs) }, (q) => box.push(q.y - (42 - (q.x - I.rect.x0) * Math.tan(tilt * RAD))));
    assert.ok(Math.max(...box) < -0.3, `傾 ${tilt} 度時柱頭在板面 ${Math.max(...box).toFixed(2)} m`);
  }
  for (const o of STAGE_POSTS) assert.ok(o.top < lowestDeck(o.x) - 1.2 && o.top > o.foot);
});
