// ai_assisted: true · ai_role: 雙仁王模型、姿勢、繪製次數的測試 · human_curator: "@iotya" · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createBossEncounter } from '../boss/index.js';
import { buildGuardianGeometry } from '../boss/guardian-geometry.js';
import { createRig } from '../boss/guardian-rig.js';
import { FLIPPED, POSES } from '../boss/guardian-poses.js';
import { homeOf } from '../boss/gait.js';
import { gripGaps, penetration, soleGaps } from '../boss/testkit/body-check.mjs';
import { createSim, rulesPolicy, seeded } from '../boss/testkit/sim.mjs';
import { createGuardianView } from '../boss/guardian-view.js';
import { createFx } from '../boss/fx.js';

const D = Math.PI / 180, geo = buildGuardianGeometry();
const drawCalls = root => { let n = 0; root.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine) && o.visible) n += Array.isArray(o.material) ? o.geometry.groups.length : 1; }); return n; };

function stand(name, pose, tilt) {
  const rig = createRig(), kneel = /pull(Reach|Strain)|kneel/.test(name), lead = /closed|guard|palm/.test(name) ? 1 : -1;
  const stance = kneel ? { width: 0.8, stagger: 0.72, lead: -1 } : { width: 1.02, stagger: 0.34, lead }, up = /stompUp/.test(name) ? (/-L$/.test(name) ? -1 : 1) : 0;
  const feet = [-1, 1].map(side => ({ side, ...homeOf({ x: 0, z: 0 }, 0.6, side, stance), yaw: 0.6, lift: side === up ? 1.35 : 0 })), ground = x => -x * Math.tan(tilt * D);
  rig.solve(pose, { x: 0, y: 0, z: 0, yaw: 0.6, tilt: tilt * D, feet, ground, look: 0, time: 0, dt: 0 });
  return { rig, feet, ground };
}

test('每尊不超過 25,000 個三角形、沒有壞掉的頂點', t => {
  t.diagnostic(`三角形 ${geo.userData.triangles}，鉚釘 ${geo.userData.rivets}`);
  assert.ok(geo.index.count / 3 <= 25000); assert.equal(geo.index.count / 3, geo.userData.triangles);
  for (const a of ['position', 'normal']) assert.ok(geo.attributes[a].array.every(Number.isFinite), a);
});

test('站姿身高 6.0 ± 0.1 公尺（不含背後的風帶與舉起的手）', () => {
  for (const name of ['open', 'closed']) {
    const { rig } = stand(name, POSES[name], 0), names = rig.skeleton.bones.map(b => b.name), skin = geo.attributes.skinIndex, p = new THREE.Vector3(), M = rig.skeleton.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, rig.skeleton.boneInverses[i]));
    let top = -Infinity, bottom = Infinity;
    for (let i = 0; i < geo.attributes.position.count; i++) { const k = skin.getX(i); if (!/^(head|jaw|neck|spine|pelvis|ankle|knee|hip)/.test(names[k])) continue; p.fromBufferAttribute(geo.attributes.position, i).applyMatrix4(M[k]); top = Math.max(top, p.y); bottom = Math.min(bottom, p.y); }
    assert.ok(Math.abs(top - bottom - 6) <= 0.1, `${name} ${(top - bottom).toFixed(3)}`);
  }
});

test('每個姿勢、平放與斜 8 度：腳底離板面不超過 5 公分，手臂不穿身體，雙手握得到棍', () => {
  const list = [...Object.entries(POSES), ['stompUp-L', FLIPPED.stompUp], ['stompHit-L', FLIPPED.stompHit]];
  for (const tilt of [0, 8]) for (const [name, pose] of list) {
    const { rig, feet, ground } = stand(name, pose, tilt), p = penetration(rig), tag = `${name} 斜 ${tilt} 度`;
    for (const s of soleGaps(rig, geo, feet, ground)) assert.ok(Math.abs(s.gap) <= 0.05, `${tag} 腳底 ${s.gap.toFixed(3)}`);
    assert.ok(p.trunk <= 0.06, `${tag} ${p.where} ${p.trunk.toFixed(2)}`); assert.ok(p.arms <= 0.2, `${tag} 雙臂 ${p.arms.toFixed(2)}`); assert.ok(p.thigh <= 0.2 && p.legs <= 0.02, `${tag} 腿`);
    if (pose.pole && pose.hold === 1) for (const g of gripGaps(rig)) if (g.side === 'R' || pose.leftGrip > 0.99) assert.ok(Math.abs(g.gap) <= 0.1, `${tag} ${g.side} 手離棍 ${g.gap.toFixed(2)}`);
  }
});

test('整場實戰逐格檢查：踩著的腳不滑、不浮；手臂不穿身體；小腿交疊少於 1%', t => {
  let view, n = 0, crossed = 0, samples = 0, trunk = 0, sole = 0, slip = 0; 
  const before = [{}, {}];         // 重試時整尊被搬回起點，那一格不算滑步
  const sim = createSim({ seed: 202, policy: rulesPolicy({ seed: 26 }), onTick(api) {
    view ??= createGuardianView({}, { arena: api.arena, fx: createFx({ rng: seeded(1), floorAt: () => 42 }) });
    const state = api.twins.view(); view.update(1 / 60, state);
    for (const [i, g] of state.guardians.entries()) for (const f of g.feet) { const b = before[i][f.side]; if (b && !b.swinging && !f.swinging && Math.hypot(g.pos.x - b.px, g.pos.z - b.pz) < 0.5) slip = Math.max(slip, Math.hypot(f.x - b.x, f.z - b.z)); before[i][f.side] = { ...f, px: g.pos.x, pz: g.pos.z }; }
    if (n++ % 6) return;
    const ground = (x, z) => api.arena.surfaceAt(Math.min(84, Math.max(44, x)), Math.min(-604, Math.max(-644, z))).y;
    for (const [i, g] of state.guardians.entries()) {
      const { rig } = view.actors[i], p = penetration(rig); samples++;
      trunk = Math.max(trunk, p.trunk); if (p.legs > 0.2) crossed++;
      for (const s of soleGaps(rig, geo, g.feet.filter(f => !api.arena.surfaceAt(f.x, f.z).broken), ground)) sole = Math.max(sole, Math.abs(s.gap));
    }
  } });
  const r = sim.run(900);
  t.diagnostic(`取樣 ${samples} 格；軀幹最深 ${trunk.toFixed(3)} m；腳底最大 ${sole.toFixed(3)} m；滑步最大 ${slip.toFixed(4)} m；小腿交疊 ${crossed} 格`);
  assert.ok(r.won); assert.ok(sole <= 0.05); assert.ok(trunk <= 0.2); assert.ok(slip < 1e-6); assert.ok(crossed / samples < 0.01);
});

test('兩尊加場地的繪製次數不超過 60；全程更新不丟例外、沒有 NaN', t => {
  const enc = createBossEncounter({}, { rng: seeded(4) }), combat = { receive: () => ({ result: 'hit', damage: 0 }), view: () => ({ hpMax: 21582 }) }, camera = new THREE.PerspectiveCamera();
  let most = drawCalls(enc.group), me = { x: 52, y: 42, z: -624, yaw: 0, alive: true };
  const run = s => { for (let i = 0; i < s * 60; i++) { for (const e of enc.update(1 / 60, { player: me, combat, camera })) if (e.type === 'player-moved') me = { ...me, x: Math.min(80, Math.max(48, e.x)), z: Math.min(-608, Math.max(-640, e.z)) }; most = Math.max(most, drawCalls(enc.group)); } };
  enc.start(); run(30); enc.logic.debug.forceExchange(true); run(12); enc.logic.debug.skipTo(3); run(40);
  while (!enc.view().defeated) { const g = enc.view().guardians[0]; enc.applyPlayerHit({ shape: { kind: 'circle', radius: 3 }, pos: { x: g.pos.x, y: 42, z: g.pos.z }, yaw: 0, damage: 9000 }); run(0.2); }
  run(6);
  t.diagnostic(`繪製次數最多 ${most}（不含陰影那一輪）`); assert.ok(most <= 60);
  enc.group.updateMatrixWorld(true); enc.group.traverse(o => assert.ok(o.matrixWorld.elements.every(Number.isFinite), o.name));
  const kneel = enc.view().guardians.every(g => g.kneel); assert.ok(kneel); enc.dispose();
});

test('材質注入的著色器片段都對得到 three r170 的原文', () => {
  const enc = createBossEncounter({}, { rng: seeded(4) }), seen = new Set(); let patched = 0;
  enc.group.traverse(o => { for (const m of [o.material].flat()) {
    if (!m || seen.has(m) || !m.isMeshStandardMaterial || m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile) continue;
    seen.add(m); patched++;
    const src = THREE.ShaderLib.standard, sh = { uniforms: {}, vertexShader: src.vertexShader, fragmentShader: src.fragmentShader };
    m.onBeforeCompile(sh);
    assert.notEqual(sh.fragmentShader, src.fragmentShader, m.name); assert.notEqual(sh.vertexShader, src.vertexShader, m.name);
    for (const name of [...(sh.vertexShader + sh.fragmentShader).matchAll(/uniform \w+ (u[A-Z]\w*)/g)].map(q => q[1])) assert.ok(name in sh.uniforms, name);
  } });
  assert.ok(patched > 0); enc.dispose();
});
