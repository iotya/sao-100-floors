// main.js 的接線：每幀時間上限、靜音、背景暫停聲音、自動存檔、存檔失敗提示、對話收劍、傳送清狀態、結算、繪圖資源遺失。
import test from 'node:test';
import assert from 'node:assert/strict';
import { useFakeThree, installBrowser } from './world-fake-browser.mjs';
import { FakeAudioContext } from './acoustics-fake-context.mjs';
import { LIFT } from '../config/zones.js';

globalThis.AudioContext = FakeAudioContext; useFakeThree(); const page = installBrowser(); await import('../main.js'); const h = await page.ready(), $ = page.ids, KEY = 'sao100_f088_demo_v1', sound = () => FakeAudioContext.last;
const event = (target, type, more = {}) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), more)), saved = () => JSON.parse(page.store.get(KEY)), idle = () => new Promise((r) => { setTimeout(r, 5); });
$.title.querySelector('.actions').all('button')[0].click(); page.frames(10);

test('一幀隔很久（切回分頁、卡頓）時，最多只推進 0.05 秒', () => { const t = h.state.stats.time; page.frames(1, 3000); assert.ok(Math.abs(h.state.stats.time - t - 0.05) < 1e-6, `${h.state.stats.time - t}`); });
test('開選單靜音，關掉恢復原音量', () => { page.key('Escape'); assert.equal($.menu.hidden, false); assert.equal(sound().targets.at(-1), 0); page.key('Escape'); assert.ok($.menu.hidden); assert.equal(sound().targets.at(-1), 0.8); });
test('切到背景停掉 AudioContext，回來再接著播', () => { assert.equal(sound().state, 'running'); document.hidden = true; event(document, 'visibilitychange'); assert.equal(sound().state, 'suspended'); document.hidden = false; event(document, 'visibilitychange'); assert.equal(sound().state, 'running'); });
test('每 10 秒自動存檔', () => { page.store.delete(KEY); page.frames(60 * 8); page.store.delete(KEY); page.frames(60 * 11); assert.ok(page.store.has(KEY)); assert.ok(saved().stats.time > 9); });
test('對話中把劍放低，談完再舉起', () => {
  h.setFlag('flag_f088_board_survey_done', true); h.teleport(-5.6, -440.2, 90); h.step(2); const up = h.sword(); assert.ok(up > 0.99, '坂口本來舉著劍'); h.talk('yura'); page.frames(90); assert.ok(h.sword() < 0.01, `${h.sword()}`);
  for (let i = 0; i < 12 && $.dialogue.all('button').length < 2; i++) page.key('Enter'); $.dialogue.all('button')[0].click(); for (let i = 0; i < 12; i++) page.key('Enter'); assert.ok($.dialogue.hidden); page.frames(90); assert.ok(h.sword() > 0.99);
});
test('按著前進時開始對話，談完不會自己往前走', () => {
  h.teleport(-3.4, -80.4, 90); h.step(0.1); page.key('KeyW'); h.talk('soji'); page.frames(2); for (let i = 0; i < 12; i++) page.key('Enter'); assert.ok($.dialogue.hidden); const a = h.state.position; page.frames(40); const b = h.state.position; assert.ok(Math.hypot(b.x - a.x, b.z - a.z) < 0.02); page.key('KeyW', 'keyup');
});
test('傳送會清掉爬梯、倒地與黑幕', () => {
  h.teleport(50, -624, -90); h.boss.skipTo(1); h.step(0.2); h.hurt(1e9); h.step(1.2); assert.equal(h.state.combat.state, 'dead'); assert.equal($.fade.style.opacity, 1); h.teleport('cp-steps'); assert.equal($.fade.style.opacity, 0); assert.notEqual(h.state.combat.state, 'dead'); const at = h.state.position; h.step(4); assert.ok(Math.hypot(h.state.position.x - at.x, h.state.position.z - at.z) < 0.1, '沒有再被送回存檔點');
});
test('擊破之後走到柱門互動，結算面板打開', () => {
  h.setFlag('flag_f088_twin_guardians_defeated', true); const [x, y] = LIFT.at(3); h.teleport(x, -y, LIFT.yaw * 180 / Math.PI); h.step(1.6, { moveY: 1 }); page.frames(2); page.key('KeyE'); page.frames(2); assert.equal($.result.hidden, false); assert.equal(h.state.playing, false); $.result.all('button')[0].click(); page.frames(2); assert.ok($.result.hidden); assert.ok(h.state.playing);
});
test('存檔寫不進去時，畫面只提示一次，並列進 errors', () => {
  assert.deepEqual(h.errors, []); const real = localStorage.setItem; localStorage.setItem = () => { throw new Error('滿了'); }; page.frames(60 * 11); assert.match($.hud.querySelector('.subs').textContent, /存不進/); page.frames(60 * 10); assert.doesNotMatch($.hud.querySelector('.subs').textContent, /存不進/, '第二次失敗不再提示'); page.frames(60 * 11); assert.equal(h.errors.length, 1); assert.match(h.errors[0].message, /滿了/); localStorage.setItem = real; h.errors.length = 0;
});
test('繪圖資源被收走：停下來、存檔、說明原因、給重新載入', async () => {
  page.store.delete(KEY); page.key('KeyW'); event($.view, 'webglcontextlost'); await idle(); assert.equal($.lost.hidden, false); assert.match($.lost.textContent, /顯示卡/); assert.match($.lost.textContent, /進度已存好/); assert.ok(page.store.has(KEY)); assert.equal(sound().state, 'suspended'); assert.equal(h.errors.at(-1).type, 'webgl');
  const t = h.state.stats.time; page.frames(30); assert.equal(h.state.stats.time, t); page.key('Escape'); assert.ok($.menu.hidden); event(document, 'visibilitychange'); assert.equal(sound().state, 'suspended', '停下來之後切分頁也不會再出聲'); globalThis.__reloaded = false; $.lost.all('button')[0].click(); assert.ok(globalThis.__reloaded);
});
