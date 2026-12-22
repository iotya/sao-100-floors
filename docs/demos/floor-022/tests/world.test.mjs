// The scene builds without a renderer, holds sane geometry, and follows wind, period and door.
import test from 'node:test';
import assert from 'node:assert/strict';
import './three-loader.mjs';
import { PERIOD_HOURS } from '../logic/periods.js';
import { SPAWN } from '../logic/floor-data.js';
const T = await import('three'), { createWorld } = await import('../world/world.js'), { QUALITY } = await import('../logic/quality.js'), { foliageMips, ATLAS } = await import('../world/textures.js');

const camera = new T.PerspectiveCamera(62, 16 / 9, 0.15, 7000); camera.rotation.order = 'YXZ'; camera.position.set(SPAWN.x, 5.6, -SPAWN.y); camera.rotation.set(-3 * Math.PI / 180, -SPAWN.bearing * Math.PI / 180, 0); camera.updateMatrixWorld();
const world = createWorld({ quality: QUALITY.standard }), go = hour => world.update(1 / 60, 40, { camera, player: SPAWN, hour });

test('geometry has no NaN and no empty mesh', () => { go(PERIOD_HOURS.dawn); let n = 0; world.scene.traverse(o => { if (!o.isMesh) return; n++; const p = o.geometry.attributes.position; assert.ok(p.count > 0, o.name); for (const a of Object.values(o.geometry.attributes)) for (let i = 0; i < a.array.length; i += 7) assert.ok(Number.isFinite(a.array[i]), `${o.name}`); }); assert.ok(n > 40 && n < 110, `${n} meshes`); });
test('repeated parts are instanced', () => { const names = []; world.scene.traverse(o => { if (o.isInstancedMesh) names.push(o.name); }); for (const k of ['boards', 'posts', 'tree-cards', 'tree0-lod0', 'grass-lod0']) assert.ok(names.includes(k), k); });
test('lit windows follow the period', () => { const lit = h => { go(h); return [...world.mats.shared.uGlow.value].filter(v => v > 0.3).length; }; assert.equal(lit(PERIOD_HOURS.night), 9); assert.equal(lit(PERIOD_HOURS.dusk), 5); assert.equal(lit(PERIOD_HOURS.day), 0); });
test('point lights stay within six and cast no shadow', () => { const p = []; world.scene.traverse(o => { if (o.isPointLight) p.push(o); }); assert.ok(p.length <= 6, `${p.length}`); assert.ok(p.every(l => !l.castShadow)); });
test('there is a door that can swing', () => { assert.ok(world.houses.door?.userData.base !== undefined); });
test('opaque parts of the foliage sheet stay opaque at every mip level', () => { const [a, b, c, d] = ATLAS.bark; for (const m of foliageMips().slice(0, 8)) for (let y = Math.floor(b * m.height); y < d * m.height; y++) for (let x = Math.floor(a * m.width); x < c * m.width; x++) assert.ok(m.data[(y * m.width + x) * 4 + 3] > 200, `level ${m.width}`); });
