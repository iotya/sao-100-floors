// ai_assisted: true · ai_role: C 包測試 · human_curator: "@iotya" · human_reviewed: false
// 怪物的畫面：三角形與 draw call 上限、腳踩在地上、耳朵各自轉向聲源、收翅與展翅的寬度、影子先到。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCreatures } from '../creatures/index.js';
import { weaselGeometry, createWeaselModel, weaselMaterial } from '../creatures/weasel-model.js';
import { poseWeasel, newPoseState, POSES } from '../creatures/weasel-pose.js';
import { owlGeometry, createOwlModel, owlMaterial } from '../creatures/owl-model.js';
import { poseOwl, newOwlPose } from '../creatures/owl-pose.js';
import { miteTriangles } from '../creatures/mite-model.js';
import { createAcoustics } from '../acoustics/chirp.js';
import { createBell } from '../acoustics/bell.js';
import { createRng } from '../logic/rng.js';
import { plan } from './creatures-support.mjs';

const triangles = g => g.index.count / 3;
/** 蒙皮後的頂點範圍；only 篩選主要跟著哪些骨頭的頂點。 */
function extent(mesh, only = () => true) {
  mesh.updateMatrixWorld(true);
  const p = mesh.geometry.attributes.position, s = mesh.geometry.attributes.skinIndex, v = new THREE.Vector3(), box = new THREE.Box3();
  for (let i = 0; i < p.count; i++) {
    if (!only(mesh.skeleton.bones[s.getX(i)].name)) continue;
    mesh.applyBoneTransform(i, v.fromBufferAttribute(p, i));
    assert.ok(Number.isFinite(v.x + v.y + v.z));
    box.expandByPoint(v);
  }
  return box;
}
function weasel(v, seconds = 2) {
  const model = createWeaselModel(weaselMaterial()), s = newPoseState(0.3), lows = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    poseWeasel(s, model.bones, { speed: 0, turn: 0, listen: null, hurt: 0, ...v }, 1 / 60);
    if (t > 1 && lows.length < 12) lows.push(extent(model.mesh, n => /wrist|ankle/.test(n)).min.y);
  }
  return { ...model, lows, s };
}
function scene() {
  const { field, groundAt, moveCircle } = plan(), acoustics = createAcoustics({ field }), bell = createBell();
  const creatures = createCreatures({ THREE, quality: 'standard' }, { field, groundAt, moveCircle, acoustics, bell, rng: createRng(5) });
  const draws = () => { let n = 0; creatures.group.traverse(o => { if ((o.isMesh || o.isPoints) && o.visible) n += o.castShadow ? 2 : 1; }); return n; };
  return { creatures, acoustics, bell, field, draws };
}
const chirpAt = (acoustics, field, x, z, loudness = 80) => acoustics.step({ actor: 'player', x, z, loudness, plate: field.plateAt(x, z) });

test('三角形：鼬 ≤ 6,000、鴞 ≤ 8,000、蟲 ≤ 800', () => {
  assert.ok(triangles(weaselGeometry()) <= 6000, `鼬 ${triangles(weaselGeometry())}`);
  assert.ok(triangles(owlGeometry()) <= 8000, `鴞 ${triangles(owlGeometry())}`);
  assert.ok(miteTriangles() <= 800, `蟲 ${miteTriangles()}`);
});

test('全部怪物都在畫面上時 draw call 不超過 30（含陰影）', () => {
  const { creatures, draws, acoustics, field } = scene(), { env } = creatures.logic;
  const player = { x: 0, y: 12, z: -340, yaw: 0, onWood: false, still: true };
  for (const nest of env.nests) creatures.onChirp(chirpAt(acoustics, field, nest.x, nest.z));
  let most = 0;
  for (let i = 0; i < 240; i++) { creatures.update(1 / 60, { player, combat: null }); most = Math.max(most, draws()); }
  // 坂裡的伏擊離原野太遠，正常不會同時畫；這裡把距離剔除的也全打開算最壞情況
  creatures.group.traverse(o => { if (o.isMesh || o.isPoints) o.visible = true; });
  const worst = draws();
  assert.ok(most > 5 && worst <= 30, `實際 ${most}、最壞 ${worst}`);
  creatures.dispose();
});

test('鼬的每種姿勢都有限，站著與走動時腳掌貼地', () => {
  for (const [name, speed] of [['patrol', 0], ['patrol', 2], ['rush', 7], ['circle', 3], ['crouch', 0], ['alert', 0], ['search', 2], ['feast', 0]]) {
    const { lows } = weasel({ state: name, speed });
    assert.ok(Math.min(...lows) > -0.04, `${name} 腳穿地 ${Math.min(...lows).toFixed(3)}`);
    assert.ok(Math.min(...lows) < 0.03, `${name} 腳離地 ${Math.min(...lows).toFixed(3)}`);
  }
  for (const name of Object.keys(POSES)) extent(weasel({ state: name }).mesh);
});

test('姿勢分得出來：警覺立起、伏低貼地、撲躍前弓背', () => {
  const height = v => extent(weasel(v).mesh, n => /^(head|neck|chest|spine)/.test(n)).max.y;
  const stand = height({ state: 'patrol' });
  assert.ok(height({ state: 'alert' }) > stand + 0.2); assert.ok(height({ state: 'crouch' }) < stand - 0.04);
  assert.ok(extent(weasel({ state: 'telegraph', move: 'pounce' }).mesh, n => /spine/.test(n)).max.y > extent(weasel({ state: 'crouch' }).mesh, n => /spine/.test(n)).max.y + 0.05);
});

test('兩片耳殼各自轉向聲源，貼耳時不轉', () => {
  const left = weasel({ state: 'circle', listen: { yaw: 1.4 } }), right = weasel({ state: 'circle', listen: { yaw: -1.4 } });
  assert.ok(left.s.earL > 0.3 && right.s.earR < -0.3, `${left.s.earL} ${right.s.earR}`);
  assert.ok(Math.abs(left.s.earL - left.s.earR) > 0.05, '兩片的角度不同');
  const first = createWeaselModel(weaselMaterial()), s = newPoseState(0.3);
  for (let i = 0; i < 6; i++) poseWeasel(s, first.bones, { state: 'patrol', speed: 2, turn: 0, hurt: 0, listen: { yaw: 0.45 } }, 1 / 60);
  assert.notEqual(s.earL.toFixed(3), s.earR.toFixed(3), '不同步');
  assert.ok(Math.abs(weasel({ state: 'telegraph', move: 'ankle_snap', listen: { yaw: 1.4 } }).s.earL) < 0.1);
});

test('鴞：收翅寬度不到 0.6 m，展翅約 3.2 m，停棲時腳在門楣上', () => {
  const width = (state, spread) => { const m = createOwlModel(owlMaterial()), s = newOwlPose(); for (let i = 0; i < 120; i++) poseOwl(s, m.bones, { state, t: 1.2, spread, listen: null, hurt: 0 }, 1 / 60); const b = extent(m.mesh); return { w: b.max.x - b.min.x, low: b.min.y + s.lift }; };
  const perch = width('perch', 0), open = width('telegraph', 1);
  assert.ok(perch.w < 0.6, `收翅 ${perch.w}`); assert.ok(open.w > 2.9 && open.w < 3.6, `展翅 ${open.w}`);
  assert.ok(Math.abs(perch.low) < 0.03, `腳離門楣 ${perch.low}`);
});

test('鴞的影子在牠到之前就掃到落點', () => {
  const { creatures, acoustics, field } = scene(), { env } = creatures.logic, shade = creatures.group.getObjectByName('owl-shadow');
  const player = { x: 0, y: 12, z: -400, yaw: 0, onWood: true, still: false };
  let reached = null, arrived = null;
  for (let i = 0, t = 0; i < 400 && arrived == null; i++, t += 1 / 60) {
    if (i % 18 === 0 && t < 2) { const x = i % 36 ? 0.9 : 0; const c = [0, 1, 2, 3].map(k => field.plateAt(x, -400 + k * 1.8)).find(p => p?.material === 'wood'); if (c) { const e = chirpAt(acoustics, field, c.x, c.z); if (e) creatures.onChirp(e); } }
    creatures.update(1 / 60, { player, combat: null });
    const o = env.owl;
    if (reached == null && shade.visible && Math.hypot(shade.position.x - o.target.x, shade.position.z - o.target.z) < 1) reached = t;
    if (o.target && Math.hypot(o.x - o.target.x, o.z - o.target.z) < 1) arrived = t;
  }
  assert.ok(reached != null && arrived != null, `影子 ${reached}、本體 ${arrived}`);
  assert.ok(arrived - reached > 0.2, `影子早到 ${(arrived - reached).toFixed(2)} 秒`);
});

test('打死之後會化成霜，重置後回到原樣', () => {
  const { creatures } = scene(), { env } = creatures.logic, m = env.packs[0].members[0], mesh = creatures.group.getObjectByName('weasel-pack-a-0');
  const player = { x: m.x, y: m.y, z: m.z + 6, yaw: 0, onWood: false, still: true }, run = s => { for (let i = 0; i < s * 60; i++) creatures.update(1 / 60, { player, combat: null }); };
  run(0.1);
  assert.equal(mesh.visible, true);
  creatures.applyPlayerHit({ shape: { kind: 'circle', radius: 1.5 }, pos: { x: m.x, y: m.y, z: m.z }, yaw: 0, damage: 99999, attackId: 'x' });
  assert.equal(m.state, 'dead');
  run(1); assert.equal(mesh.visible, true); run(1.4); assert.equal(mesh.visible, false);
  creatures.reset(); run(0.1); assert.equal(mesh.visible, true); assert.equal(mesh.scale.y, 1);
  assert.deepEqual(creatures.view().map(v => v.kind).filter((k, i, a) => a.indexOf(k) === i).sort(), ['mite', 'owl', 'weasel']);
  creatures.dispose();
});
