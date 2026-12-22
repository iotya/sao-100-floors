// 場景在 Node 裡建得起來；用視錐剔除估每個視角的繪製次數與三角面（含陰影，不含共用天空與後處理）。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWorldPlan } from '../logic/world-plan.js';
import { createWorld } from '../world/index.js';
import { createFallbackDeck, createStageSwitch } from '../world/fallback-deck.js';
import { createChipsView } from '../world/chips-view.js';
import { createViewModel } from '../player/viewmodel.js';
import { createCameraRig } from '../player/camera.js';
import { loadModules, buildParts } from '../logic/modules.js';
import { createRng } from '../logic/rng.js';
import { CAMERAS } from '../config/route.js';
import { QUALITY } from '../config/look.js';
import { toThree } from '../logic/coords.js';

const stageSwitch = createStageSwitch(), LIMIT = { calls: 200, triangles: 1_000_000 };
const plan = createWorldPlan(), ctx = { THREE, quality: QUALITY.standard }, world = createWorld(ctx, plan), errors = [];
const mods = await loadModules(errors, (p) => import(new URL(p, new URL('../logic/modules.js', import.meta.url)).href)), parts = buildParts(mods, { plan, ctx, rng: createRng(1) });
const scene = new THREE.Scene(), far = createFallbackDeck(world.mats).group; scene.add(world.group, far); for (const k of ['creatures', 'boss']) if (parts[k]) scene.add(parts[k].group);

const frustum = new THREE.Frustum(), M = new THREE.Matrix4();
function measure(camera, shadow) {
  frustum.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); let calls = 0, triangles = 0;
  scene.traverseVisible((o) => {
    if (!(o.isMesh || o.isPoints || o.isLine) || (shadow && !o.castShadow) || (o.isInstancedMesh && !o.count)) return;
    if (o.frustumCulled) { if (o.isInstancedMesh && !o.boundingSphere) o.computeBoundingSphere(); if (!frustum.intersectsObject(o)) return; }
    calls += Array.isArray(o.material) ? o.geometry.groups.length : 1; const g = o.geometry; if (o.isMesh) triangles += (g.index ?? g.attributes.position).count / 3 * (o.isInstancedMesh ? o.count : 1);
  });
  return { calls, triangles };
}
export function look(eye, at) {
  const p = { x: eye.x, y: eye.y - 1.6, z: eye.z };
  world.update(1 / 60, { player: p, yaw: 0, calm: false }); scene.updateMatrixWorld(true);
  const cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.08, 3000); cam.position.copy(eye); cam.lookAt(at.x, at.y, at.z); cam.updateMatrixWorld();
  const on = stageSwitch(cam, Boolean(parts.boss), parts.boss?.view().guardians); far.visible = on.far; if (parts.boss) { parts.boss.group.visible = on.boss; parts.boss.guardians.group.visible = on.guardians; }
  const sun = world.lights.sun; sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); sun.shadow.updateMatrices(sun); const a = measure(cam, false), b = measure(sun.shadow.camera, true);
  return { calls: a.calls + b.calls, triangles: Math.round(a.triangles + b.triangles) };
}
const views = [...CAMERAS.map((c) => [`${c.id} ${c.name}`, c.eye, c.look]), ['町內往北', [0, 60, 6], [0, 120, 8]], ['板原往北', [0, 268, 7.6], [0, 340, 4]], ['坂口回望', [-6, 432, 13.6], [0, 300, 4]], ['舞台回望', [80, 180, 17.2], [0, 120, 8]], ['奧舞台', [50, 624, 43.6], [70, 624, 44]], ['柱門往南', [35, 630.6, 43.6], [35, 500, 43.6]], ['升降梯往外', [31.2, 635.6, 43.6], [50, 600, 43.6]]];
for (const [name, eye, at] of views) test(`${name}：繪製次數與三角面在上限內`, (t) => {
  const m = look(new THREE.Vector3().copy(toThree(...eye)), toThree(...at)); t.diagnostic(`${m.calls} draw calls、${m.triangles} 三角面`);
  assert.ok(m.calls < LIMIT.calls, `${m.calls} draw calls`); assert.ok(m.triangles < LIMIT.triangles, `${m.triangles} 三角面`);
});

test('所有頂點都是有限值；實例沒有歪掉', () => {
  scene.traverse((o) => { if (!o.isMesh) return; const a = o.geometry.attributes.position.array; for (let i = 0; i < a.length; i += 97) assert.ok(Number.isFinite(a[i]), o.name); if (o.isInstancedMesh) for (let i = 0; i < o.count * 16; i++) assert.ok(Number.isFinite(o.instanceMatrix.array[i]), o.name); });
});

test('兩尊只在還沒開戰或已經打完、又不在畫面裡時不畫；戰鬥中一律照畫', () => {
  const cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.08, 3000), both = [{ pos: { x: 70, z: -634 } }, { pos: { x: 70, z: -614 } }], at = (x, z) => { cam.position.set(50, 43.6, -624); cam.lookAt(x, 43.6, z); cam.updateMatrixWorld(); };
  at(20, -624); assert.deepEqual(stageSwitch(cam, true, both), { far: false, boss: true, guardians: false }); assert.equal(stageSwitch(cam, true).guardians, true); at(70, -624); assert.equal(stageSwitch(cam, true, both).guardians, true);
});

test('切塊之後，板的下沉與換色仍找得到對的那一片', () => {
  const p = plan.field.plates.find((q) => q.material === 'wood' && q.state === 'tuned'), m = new THREE.Matrix4(); let hit = null; const find = () => { hit = null; world.plain.group.traverse((o) => { if (!o.isInstancedMesh || !o.name.startsWith('plain:wood')) return; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); if (Math.abs(m.elements[12] - p.x) < 1e-3 && Math.abs(m.elements[14] - p.z) < 1e-3) hit = m.elements[13]; } }); return hit; };
  assert.ok(Math.abs(find() - p.y) < 1e-4); world.plain.press(p.id, 1); assert.ok(find() < p.y - 0.01); world.plain.press(p.id, 0); assert.ok(Math.abs(find() - p.y) < 1e-4);
});

test('手、木片與鏡頭可以逐格更新', () => {
  const chips = createChipsView(world.mats), hands = createViewModel(world.mats), cam = new THREE.PerspectiveCamera(), rig = createCameraRig(cam); rig.snap();
  chips.update([{ x: 1, y: 2, z: 3, t: 0.2 }], Array.from({ length: 17 }, (_, i) => ({ x: i, y: 1, z: 0 }))); assert.equal(chips.group.children[0].count, 1); chips.update([], null); assert.equal(chips.group.children[1].visible, false);
  for (let i = 0; i < 30; i++) { hands.update(1 / 60, { armed: i > 10, combat: parts.combat?.view(), speed: 2, calm: false, dYaw: 0 }); rig.update(1 / 60, { x: 0, y: 0, z: -3, yaw: 0.4, pitch: 0.1, speed: 2 }, { sneak: i > 20, dead: false, calm: false, shake: null }); }
  assert.ok(Math.abs(cam.position.y - 1.6) < 0.5 && Number.isFinite(cam.quaternion.x));
});
