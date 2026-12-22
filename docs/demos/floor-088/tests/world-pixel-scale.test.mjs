// 動態解析度：鎖在 33 fps 時不會一路變糊；真的跑不動時才降；下限 0.7。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPixelScale, RULE } from '../logic/pixel-scale.js';

/** frame(scale) 回傳這個解析度下每格幾毫秒。 */
function run(frame, seconds, scale = createPixelScale({ now: 0 }), from = 0) { let t = from, low = 1; const end = from + seconds * 1000; while (t < end) { const ms = frame(scale.scale, t); t += ms; scale.sample(t, ms); low = Math.min(low, scale.scale); } return { scale, low, t }; }

test('瀏覽器鎖在 33 fps：試降兩級沒有變快就回到 1，之後不再動', () => { const a = run(() => 30.3, 20); assert.equal(a.scale.scale, 1); assert.ok(a.low >= 0.8 - 1e-9); const b = run(() => 30.3, 60, a.scale, a.t); assert.equal(b.low, 1); assert.ok(Math.abs(a.scale.pace - 30.3) < 0.1); });
test('GPU 真的跑不動：降到夠快為止，停在那裡', () => { const a = run((s) => 8 + 20 * s * s, 30); assert.ok(a.scale.scale < 1 && a.scale.scale >= RULE.floor); assert.equal(a.scale.pace, 0); });
test('再慢也不低於下限', () => { const a = run((s) => 10 + 70 * s * s, 60); assert.ok(a.low >= RULE.floor); });
test('鎖解除之後回到平常規則', () => { const a = run(() => 30.3, 20), b = run(() => 16.7, 10, a.scale, a.t); assert.equal(b.scale.pace, 0); assert.equal(b.scale.scale, 1); });
test('關掉就完全不動', () => { const calls = [], s = createPixelScale({ on: false, apply: (v) => calls.push(v) }); run(() => 60, 10, s); assert.deepEqual(calls, []); });
