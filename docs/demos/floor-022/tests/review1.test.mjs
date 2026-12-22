// Faults found in the first browser review: silent start-up, needless blur at a locked frame rate, thin steelwork, bark, grass in lamp light.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read } from './three-loader.mjs';
import { SCALE, createPixelScale } from '../logic/pixel-scale.js';
import { buildUndergrowth, inWindowLight } from '../logic/forest.js';
import { UPPER_RIM, PLACES } from '../logic/floor-data.js';
const { rimPixels, rimGeometry } = await import('../world/rim.js'), { barkAt } = await import('../world/textures.js');

/** Runs the plain script of index.html with a stand-in page. */
function guard({ type = 'text/javascript', ok = true, protocol = 'http:' } = {}) {
  const el = { status: { textContent: '' }, failure: { textContent: '', hidden: true } }, on = {}, timers = [], win = {};
  const code = read('index.html').match(/<script>\n([\s\S]*?)<\/script>/)[1];
  vm.runInNewContext(code, { window: win, document: { getElementById: id => el[id] }, location: { protocol }, addEventListener: (k, f) => { on[k] = f; }, setTimeout: (f, ms) => timers.push({ f, ms }), fetch: async () => ({ ok, status: ok ? 200 : 404, headers: { get: () => type } }) });
  return { el, on, timers, boot: win.__f022boot, later: () => new Promise(r => setImmediate(r)) };
}
test('a wrong .mjs type is named on screen, in both languages', async () => {
  const g = guard({ type: 'text/plain' }); g.boot.failed(); assert.equal(g.el.failure.hidden, false); await g.later();
  assert.match(g.el.failure.textContent, /text\/plain/); assert.match(g.el.failure.textContent, /README/); assert.match(g.el.failure.textContent, /refuses to run/); assert.match(g.el.status.textContent, /沒有啟動.*did not start/);
});
test('a missing file, a file:// page, an early error and a long silence all say something', async () => {
  let g = guard({ ok: false }); g.boot.failed(); await g.later(); assert.match(g.el.failure.textContent, /404/);
  g = guard({ protocol: 'file:' }); g.boot.failed(); assert.match(g.el.failure.textContent, /cannot be opened as a file/);
  g = guard(); g.on.error({ message: 'SyntaxError: x', filename: 'http://a/b.js', lineno: 3 }); await g.later(); assert.match(g.el.failure.textContent, /SyntaxError: x \(b\.js:3\)/);
  g = guard(); assert.equal(g.timers[0].ms, 20000); g.timers[0].f(); await g.later(); assert.match(g.el.failure.textContent, /20 秒/); g.boot.started(); assert.equal(g.el.failure.hidden, true);
});
test('the guard is silent once main.js has started, and main.js and the module tag report to it', () => {
  const g = guard(); g.boot.started(); g.timers[0].f(); g.boot.failed(); g.on.error({ message: 'later' }); assert.equal(g.el.failure.hidden, true); assert.equal(g.el.status.textContent, '');
  assert.match(read('main.js'), /window\.__f022boot\?\.started\(\)/); assert.match(read('index.html'), /src="\.\/main\.js" onerror="window\.__f022boot\.failed\(\)"/);
});

/** Feeds frames whose length depends on the scale. Returns the scales seen. */
function play(p, seconds, cost, clock = { t: 0 }) { const seen = []; for (const end = clock.t + seconds * 1000; clock.t < end;) { const ms = cost(p.scale, clock.t); clock.t += ms; p.sample(clock.t, ms); seen.push(p.scale); } return seen; }
test('a page held at 33 fps returns to full size and stays there', () => {
  for (const ms of [30.3, 33.3]) { const clock = { t: 0 }, p = createPixelScale({ now: 0 }), seen = play(p, 12, () => ms, clock); assert.ok(Math.min(...seen) >= 0.8 - 1e-9, `${Math.min(...seen)}`); assert.equal(p.scale, 1); assert.ok(Math.abs(p.accepted - ms) < 0.5); assert.ok(play(p, 120, () => ms, clock).every(s => s === 1)); }
});
test('a slow graphics card still gets fewer pixels, never under the floor', () => {
  const p = createPixelScale({ now: 0 }); play(p, 30, s => 6 + 22 * s * s); assert.ok(p.scale < 1 && p.scale >= SCALE.floor, `${p.scale}`); assert.equal(p.accepted, 0);
  const worse = createPixelScale({ now: 0 }); assert.ok(Math.min(...play(worse, 40, s => 5 + 80 * s * s)) >= SCALE.floor); assert.equal(worse.scale, SCALE.floor);
});
test('real slowness after an accepted pace is still answered, and a faster pace restores the usual rule', () => {
  const clock = { t: 0 }, p = createPixelScale({ now: 0 }); play(p, 12, () => 33.3, clock); assert.equal(p.scale, 1); play(p, 8, s => Math.max(33.3, 70 * s * s), clock); assert.ok(p.scale < 1);
  const q = createPixelScale({ now: 0 }), c2 = { t: 0 }; play(q, 12, () => 33.3, c2); play(q, 3, () => 16.7, c2); assert.equal(q.accepted, 0); assert.equal(q.scale, 1);
  const off = createPixelScale({ on: false, now: 0 }); play(off, 5, () => 60); assert.equal(off.scale, 1);
});

test('the steelwork of the upper floor is wide enough to read from the pier', () => {
  const { bay, rib, slab, truss, z } = UPPER_RIM, g = rimGeometry(), p = g.attributes.position, [ex, ey] = PLACES.mainPier.pts[1], perRad = 720 / (62 * Math.PI / 180); let far = 0; // 720 lines, 62 degrees
  for (let i = 0; i < p.count; i++) far = Math.max(far, Math.hypot(p.getX(i) - ex, -p.getZ(i) - ey));
  assert.ok(bay / far * perRad >= 12, `bay ${(bay / far * perRad).toFixed(1)} px`); assert.ok(rib / far * perRad >= 1.5); assert.ok((slab + truss) / far * perRad >= 14); assert.ok(z - truss > 300);
  const D = rimPixels(); let open = 0, solid = 0, half = 0; for (let i = 3; i < D.length; i += 4) { if (D[i] === 0) open++; else if (D[i] === 255) solid++; else half++; } assert.ok(open > 12000 && solid > 60000 && half > 500, `${open} ${solid} ${half}`);
});
test('bark runs along the trunk and tiles', () => {
  let along = 0, around = 0; const n = 96, h = (a, l) => barkAt(((a % n) + n) % n / n, ((l % n) + n) % n / n, 10, 9, 71)[3];
  for (let a = 0; a < n; a += 3) for (let l = 0; l < n; l += 3) { along += Math.abs(h(a, l) - h(a, l + 3)); around += Math.abs(h(a, l) - h(a + 3, l)); } assert.ok(around > along * 1.4, `${around.toFixed(1)} ${along.toFixed(1)}`);
  for (let k = 0; k < 40; k++) { const t = k / 40; for (const [p, q] of [[[0, t], [0.99999, t]], [[t, 0], [t, 0.99999]]]) assert.ok(Math.abs(barkAt(...p, 10, 9, 71)[0] - barkAt(...q, 10, 9, 71)[0]) < 0.03, `seam at ${t}`); }
});
test('no tuft stands in the light a window throws', () => { const all = buildUndergrowth(); assert.ok(all.filter(o => o.kind === 'grass').length > 2500); assert.ok(all.every(o => (o.kind !== 'grass' && o.kind !== 'fern') || !inWindowLight(o.x, o.y))); });
