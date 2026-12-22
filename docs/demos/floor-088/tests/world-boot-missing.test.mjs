// Boss 模組載不到：畫面要說缺什麼，errors 要有紀錄，整條路仍然走得完。
import test from 'node:test';
import assert from 'node:assert/strict';
import { useFakeThree, installBrowser } from './world-fake-browser.mjs';

useFakeThree('../boss/'); const page = installBrowser(); await import('../main.js'); const h = await page.ready();
test('缺件寫在畫面上，也寫進 errors', () => { assert.deepEqual(h.missing, ['boss']); assert.ok(h.errors.length > 0 && h.errors.every((e) => e.type === 'missing-module')); assert.equal(page.ids.missing.hidden, false); assert.match(page.ids.missing.textContent, /雙仁王/); });
test('最後一門到奧舞台仍然走得過去', () => { h.begin(); h.teleport('cp-last-gate'); h.step(5, { moveY: 1, yaw: -Math.PI / 2 }); assert.equal(h.state.zone, 'inner-stage'); assert.equal(h.state.boss, null); assert.throws(() => h.boss.skipTo(2), /沒有載入/); });
