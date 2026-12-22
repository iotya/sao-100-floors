// Faults found in the independent review: walls and trunks, memory given back, hooks into shared modules, shader anchors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readRoot } from './three-loader.mjs';
import { audioStub } from './page.mjs';
import { ALL_HOUSES } from '../logic/layout.js';
import { canEnter } from '../logic/house-plan.js';
import { SPAWN, UPPER_RIM } from '../logic/floor-data.js';
import { bearingOf, floorToLocal } from '../logic/coords.js';
import { buildTrees, trunkSolids } from '../logic/forest.js';
import { createSolids } from '../logic/solids.js';
import { RADIUS, createBody, placeBody, standing, stepBody } from '../logic/movement.js';
import { STEP_UP, walkAt } from '../logic/walk.js';
import { PERIOD_HOURS } from '../logic/periods.js';
import { QUALITY, pixelRatioOf } from '../logic/quality.js';
import { seatById, seatEye } from '../logic/seats.js';
import { typing } from '../player/input.js';
import { TEXT } from '../ui/text.js';
const T = await import('three'), { createWorld } = await import('../world/world.js'), { createChecks, hookHalfFloat, hookHaze, hookSkyCube } = await import('../world/hooks.js'), { createAudio } = await import('../audio/engine.js');

const trees = buildTrees(), solids = createSolids(trunkSolids(trees));
/** Walks from `from` toward `to` for `seconds`; returns the closest approach to `to`. */
function push(from, to, seconds) { const b = placeBody(createBody(SPAWN), ...from); let near = Infinity; for (let t = 0; t < seconds; t += 1 / 60) { stepBody(b, { forward: 1, strafe: 0, run: true }, bearingOf(to[0] - b.x, to[1] - b.y), 1 / 60, solids); near = Math.min(near, Math.hypot(to[0] - b.x, to[1] - b.y)); } return near; }
test('nobody walks through a closed house', () => {
  const closed = ALL_HOUSES.filter(h => !canEnter(h)); assert.equal(closed.length, 12);
  for (const h of closed) for (const [f, r] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { // from 1.5 m outside each wall toward the middle
    const near = push(h.at(f * (h.d / 2 + 1.5), r * (h.w / 2 + 1.5)), [h.x, h.y], 6); assert.ok(near > Math.min(h.d, h.w) / 2 + RADIUS - 0.05, `${h.id} from ${f},${r}: ${near.toFixed(2)} m from the middle`);
  }
});
test('nobody walks through a tree trunk', () => {
  const reachable = trees.filter(t => !t.young && Math.hypot(t.x, t.y) < 110).slice(0, 80); assert.equal(reachable.length, 80);
  for (const t of reachable) { const near = push([t.x + 1.5, t.y], [t.x, t.y], 2); assert.ok(near > t.r + RADIUS - 0.02, `trunk at ${t.x.toFixed(1)},${t.y.toFixed(1)}: ${near.toFixed(2)}`); }
});
test('a step taller than the legs manage is refused, a low one is not', () => { const b = placeBody(createBody(SPAWN), -86, -36), top = b.z; assert.equal(walkAt(-86, -36, top).z, top); b.z = top - STEP_UP - 0.05; assert.equal(standing(b, -86, -36), null); b.z = top - STEP_UP + 0.05; assert.ok(standing(b, -86, -36)); });

test('keys are held back only while letters go into a text field', () => {
  for (const type of ['radio', 'range', 'checkbox', 'button']) assert.equal(typing({ tagName: 'INPUT', type }), false, type);
  for (const el of [{ tagName: 'INPUT', type: 'text' }, { tagName: 'INPUT', type: 'search' }, { tagName: 'TEXTAREA' }, { tagName: 'SELECT' }, { tagName: 'DIV', isContentEditable: true }]) assert.equal(typing(el), true, el.type ?? el.tagName); assert.equal(typing(null), false);
});

test('muting silences the output, a hidden tab stops the clock of the sound', () => {
  const { Context, made } = audioStub(), before = globalThis.AudioContext; globalThis.AudioContext = Context;
  try {
    const prefs = { muted: false, music: 0.6, ambience: 0.8, proposedSounds: true }, a = createAudio({ base: import.meta.url, prefs: () => prefs, report: (w, e) => assert.fail(`${w}: ${e.message}`) });
    const go = () => a.update(1 / 60, { listener: { x: 0, y: 10, bearing: 0 }, zone: 'lake', period: 'day', weights: { dawn: 0, day: 1, dusk: 0, night: 0 }, t: 1, door: 0, calm: false });
    a.unlock(); go(); const c = made.contexts[0]; assert.equal(c.master, 1); prefs.muted = true; go(); assert.equal(c.master, 0); prefs.muted = false; go(); assert.equal(c.master, 1);
    a.setSilent(true); assert.equal(c.state, 'suspended'); a.unlock(); assert.equal(c.state, 'suspended', 'a key press must not wake a silenced page'); a.setSilent(false); assert.equal(c.state, 'running');
  } finally { globalThis.AudioContext = before; }
});

test('every changed shader still finds its places in this version of three.js', () => {
  const world = createWorld({ quality: QUALITY.standard }), LIB = { MeshStandardMaterial: 'standard', MeshLambertMaterial: 'lambert', MeshBasicMaterial: 'basic', MeshDepthMaterial: 'depth' }, seen = new Map(), plain = T.Material.prototype.onBeforeCompile;
  world.scene.traverse(o => { for (const m of [o.material, o.customDepthMaterial].flat()) if (m && m.onBeforeCompile !== plain && LIB[m.type]) { const { vertexShader, fragmentShader, uniforms } = T.ShaderLib[LIB[m.type]], s = { vertexShader, fragmentShader, uniforms: { ...uniforms } }; m.onBeforeCompile(s); seen.set(m.name, s); } });
  for (const k of ['f022-ground', 'f022-stream', 'f022-tree', 'f022-low', 'f022-rim', 'f022-tree-depth']) assert.ok(seen.has(k), `${k}: ${[...seen.keys()]}`);
  const f = seen.get('f022-stream').fragmentShader, at = t => { const i = f.indexOf(t); assert.ok(i >= 0, t); return i; }; // the colour must exist before the foam changes it, and `white` before roughness reads it
  assert.ok(at('#include <map_fragment>') < at('float r0 = rip(vRun)') && at('float r0 = rip(vRun)') < at('roughnessFactor = mix(0.12') && at('roughnessFactor = mix(0.12') < at('vec2 gr = vec2(rip(')); world.dispose();
});

/** Every material, texture and geometry made while `make` runs: three.js numbers each one with Object.defineProperty(…, 'id'). */
function census(make) {
  const made = new Set(), gone = new Set(), define = Object.defineProperty, dispatch = T.EventDispatcher.prototype.dispatchEvent;
  T.EventDispatcher.prototype.dispatchEvent = function (e) { if (e.type === 'dispose') gone.add(this); return dispatch.call(this, e); };
  Object.defineProperty = (o, k, d) => { if (k === 'id' && o instanceof T.EventDispatcher) made.add(o); return define(o, k, d); };
  let out; try { out = make(); } finally { Object.defineProperty = define; }
  return { out, made, gone, end() { T.EventDispatcher.prototype.dispatchEvent = dispatch; }, left: () => [...made].filter(o => (o.isMaterial || o.isTexture || o.isBufferGeometry) && !gone.has(o)).map(o => `${o.type ?? 'Texture'} ${o.name}`) };
}
const camera = new T.PerspectiveCamera(62, 16 / 9, 0.15, 7000), gateModel = () => { const g = new T.Group(), map = new T.Texture({ width: 1, height: 1, close() { this.closed = true; } }), normalMap = new T.Texture({ width: 1, height: 1 }); g.add(new T.Mesh(new T.BoxGeometry(2, 3, 1), new T.MeshStandardMaterial({ map, normalMap }))); return { scene: g, map }; };
test('dispose gives back everything the world made, and nothing that belongs to the sky', async () => {
  const before = globalThis.document, draw = new Proxy({}, { get: () => () => {}, set: () => true }); globalThis.document = { createElement: () => ({ getContext: () => draw }) }; // lets the signpost letters exist
  let c; try { c = census(() => createWorld({ quality: QUALITY.fine })); } finally { globalThis.document = before; }
  try {
    const world = c.out, model = gateModel(), cube = new T.CubeTexture(), dome = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial({ map: new T.Texture() })), group = new T.Group(), mirror = new T.Texture(); group.add(dome); world.scene.add(group);
    const lighting = { keyDir: new T.Vector3(0.3, 0.8, 0.2).normalize(), sunDir: new T.Vector3(0.3, 0.8, 0.2), keyColor: new T.Color(1, 1, 1), hemiSky: new T.Color(1, 1, 1), night: 0, isMoon: false };
    world.setSky({ lighting, group, applyLighting() {} }, () => cube); world.lake.uniforms.uMirror.value = mirror; world.scene.environment = new T.Texture();
    await world.gate.load({ loadAsync: async () => model }); const env = world.scene.environment, shadow = { disposed: 0, dispose() { this.disposed++; } }; world.sun.shadow.map = shadow;
    world.update(1 / 60, 1, { camera, player: { x: -86, y: -36, z: 4 }, hour: PERIOD_HOURS.day }); assert.equal(world.lake.uniforms.uSkyCube.value, cube); const ghost = world.gate.group.getObjectByName('gate-plain').material; assert.equal(ghost.colorWrite, false, 'the visitor stands near the gate'); world.update(1 / 60, 1, { camera, player: { x: 90, y: -20, z: 1 }, hour: PERIOD_HOURS.day }); assert.notEqual(world.gate.group.getObjectByName('gate-plain').material, ghost, 'and then walks away');
    const names = [...c.made].filter(o => o.isMaterial || o.isTexture).map(o => o.name); for (const k of ['f022-ground', 'f022-window-patch', 'f022-flame', 'f022-smoke', 'f022-rim', 'f022-stream', 'f022-splat', 'f022-detail', 'f022-foliage']) assert.ok(names.includes(k), k); assert.ok([...c.made].some(o => o.isCanvasTexture), 'signpost letters');
    world.dispose(); assert.deepEqual(c.left(), []);
    const part = model.scene.children[0]; for (const o of [ghost, part.geometry, part.material, part.material.map, part.material.normalMap]) assert.ok(c.gone.has(o)); assert.equal(model.map.image.closed, true); assert.equal(shadow.disposed, 1);
    for (const o of [cube, mirror, env, dome.geometry, dome.material, dome.material.map]) assert.ok(!c.gone.has(o), 'belongs to the sky or the frame');
  } finally { c.end(); }
});
test('a gate model that arrives after dispose is thrown away', async () => {
  const c = census(() => createWorld({ quality: QUALITY.smooth })), model = gateModel(); let arrive; const waiting = c.out.gate.load({ loadAsync: () => new Promise(r => { arrive = r; }) });
  try { c.out.dispose(); arrive(model); assert.equal(await waiting, null); const part = model.scene.children[0]; for (const o of [part.geometry, part.material, part.material.map]) assert.ok(c.gone.has(o)); assert.equal(c.out.gate.loaded, false); assert.equal(model.scene.parent, null); } finally { c.end(); }
});

const skyUniforms = () => ({ uFogReal: { value: new T.Vector3() }, uLayerTau: { value: 30 } });
test('haze hook: tints what the sky writes, and notices when the sky writes another way', () => {
  const tick = (u, write) => { const h = hookHaze(u, 0.12); h.tint.set(1, 0.5, 0.25); h.apply(); write(u); return h.check(); }, sent = new T.Vector3(2, 2, 2);
  const u = skyUniforms(); assert.equal(tick(u, v => v.uFogReal.value.copy(sent)), true); assert.deepEqual(u.uFogReal.value.toArray(), [2, 1, 0.5]);
  assert.equal(tick(skyUniforms(), v => v.uFogReal.value.set(2, 2, 2)), false); assert.equal(tick(skyUniforms(), v => { v.uFogReal.value = sent.clone(); }), false); assert.equal(tick(skyUniforms(), v => { v.uFogReal.value.copy(sent); v.uLayerTau.value = 30; }), false); assert.equal(tick(skyUniforms(), v => { v.uFogReal.value.copy(sent); v.uFogReal.value.multiplyScalar(2); }), false);
  assert.throws(() => hookHaze({ uFogReal: { value: new T.Vector3() } }, 0.12), /uLayerTau not found/);
});
test('half float hook: believes the driver, not the setting', () => {
  const run = (answer, target) => { const asked = [], gl = { FRAMEBUFFER: 1, COLOR_ATTACHMENT0: 2, FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE: 3, FLOAT: 5126, UNSIGNED_NORMALIZED: 35863, getFramebufferAttachmentParameter() { asked.push(1); return this[answer]; } }, h = hookHalfFloat({ setRenderTarget() {}, getContext: () => gl, toneMapping: 1 }); for (let i = 0; i < 3; i++) for (const rt of [target, { texture: {} }, null]) h.renderer.setRenderTarget(rt); return { h, asked }; };
  const rt = { texture: { type: T.UnsignedByteType }, depthTexture: {} }, ok = run('FLOAT', rt); assert.equal(rt.texture.type, T.HalfFloatType); assert.equal(ok.h.check(), true); assert.equal(ok.asked.length, 1, 'asks once, not every frame');
  assert.equal(run('UNSIGNED_NORMALIZED', { texture: {}, depthTexture: {} }).h.check(), false); assert.equal(run('FLOAT', { texture: {} }).h.check(), false, 'no target with a depth picture came by');
});
test('sky cube hook: waits for the first capture, then expects the cube', () => {
  let t = 0; const sky = {}, scene = { environment: null }, h = hookSkyCube(sky, scene, () => t); assert.equal(h.check(), null); assert.equal(h.cube(), null); scene.environment = {}; assert.equal(h.check(), false); sky.envCube = { texture: new T.CubeTexture() }; assert.equal(h.check(), true); assert.equal(h.cube(), sky.envCube.texture);
  const never = hookSkyCube({}, { environment: null }, () => t); t = 59000; assert.equal(never.check(), null); t = 61000; assert.equal(never.check(), false);
});
test('a failed check is reported once', () => { const said = []; let answer = null; const c = createChecks({ a: { check: () => answer, lost: 'gone' }, b: { check: () => true, lost: '' } }, (w, e) => said.push(`${w}: ${e.message}`)); c.run(); assert.deepEqual(c.results, { a: null, b: true }); answer = false; c.run(); c.run(); assert.deepEqual(said, ['shared hook a: gone']); });

test('touch screens draw at most 1.25 pixels per point', () => { assert.equal(pixelRatioOf(QUALITY.fine, 3, true), 1.25); assert.equal(pixelRatioOf(QUALITY.standard, 3), 1.55); assert.equal(pixelRatioOf(QUALITY.smooth, 3, true), 1); assert.equal(pixelRatioOf(QUALITY.standard, 1, true), 1); });
test('the English floor name is the keeper\'s', () => { assert.equal(TEXT.en.title, readRoot('floors/floor-022/README.md').match(/^name_en: "(.+)"$/m)[1]); });
test('map.yaml gives the distance and height at which the upper floor\'s edge is seen from the pier', () => {
  const row = readRoot('floors/floor-022/map.yaml').split('\n').find(l => l.includes('底盤邊緣與外圍鋼構')), pair = k => row.match(new RegExp(`${k}: \\[([\\d., ]+)\\]`))[1].split(',').map(Number), [b0, b1] = pair('bearing_deg'), eye = seatEye(seatById('seat_pier_end')), c = floorToLocal(...UPPER_RIM.centerFloor), far = [];
  for (let b = b0; b <= b1 + 360; b++) { const x = Math.sin(b * Math.PI / 180), y = Math.cos(b * Math.PI / 180), along = (eye.x - c.x) * x + (eye.y - c.y) * y, off = (eye.x - c.x) ** 2 + (eye.y - c.y) ** 2; far.push(Math.sqrt(along * along - off + UPPER_RIM.radius ** 2) - along); }
  const near = Math.min(...far), long = Math.max(...far), deg = (z, d) => Math.atan((z - eye.z) / d) * 180 / Math.PI, U = UPPER_RIM, [d0, d1] = pair('distance_m'), [e0, e1] = pair('elevation_deg');
  assert.ok(Math.abs(d0 - near) < 10 && Math.abs(d1 - long) < 10, `${near} ${long}`); assert.ok(Math.abs(e0 - deg(U.z - U.truss, long)) < 0.06 && Math.abs(e1 - deg(U.z + U.slab + U.rail, near)) < 0.06, `${deg(U.z - U.truss, long)} ${deg(U.z + U.slab + U.rail, near)}`);
});
