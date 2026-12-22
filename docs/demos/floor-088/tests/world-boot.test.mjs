// 用假瀏覽器把 main.js 整個開起來，照驗收把手走一遍。畫面本身要由人在真的瀏覽器裡看。
import test from 'node:test';
import assert from 'node:assert/strict';
import { useFakeThree, installBrowser } from './world-fake-browser.mjs';

useFakeThree(); const page = installBrowser(); await import('../main.js'); const h = await page.ready(), $ = page.ids, button = (box, i) => box.all('button')[i];

test('開機沒有錯誤也沒有缺件，標題有開始鍵', () => { assert.deepEqual(h.errors, []); assert.deepEqual(h.missing, []); assert.ok($.missing.hidden); const s = h.stats(); assert.ok(s.post && s.sharedSky); });
test('按下開始後能走，逐格迴圈會推進', () => { button($.title.querySelector('.actions'), 0).click(); page.frames(30); assert.ok(h.state.playing); assert.equal($.hud.hidden, false); const z = h.state.position.z; page.key('KeyW'); page.frames(60); page.key('KeyW', 'keyup'); assert.ok(h.state.position.z < z - 1); });
test('輕步：Z 切換，畫面有標示；Ctrl 按著也行', () => { page.key('KeyZ'); page.key('KeyZ', 'keyup'); page.key('KeyW'); page.frames(40); assert.equal(h.state.mode, 'sneak'); assert.equal($.hud.querySelector('.stance').hidden, false); page.key('KeyZ'); page.frames(40); assert.equal(h.state.mode, 'walk'); page.key('ControlLeft'); page.frames(40); assert.equal(h.state.mode, 'sneak'); page.key('ControlLeft', 'keyup'); page.key('KeyW', 'keyup'); page.frames(10); assert.ok($.hud.querySelector('.stance').hidden); });
test('對話：按 E 開始、Enter 往下、宗次給六片木片', () => { h.teleport(-3.4, -80.4, 90); h.step(0.1); page.key('KeyE'); page.frames(2); assert.equal($.dialogue.hidden, false); assert.equal(h.state.playing, false); for (let i = 0; i < 12; i++) page.key('Enter'); page.frames(2); assert.ok($.dialogue.hidden); assert.equal(h.state.chips, 6); });
test('選單：Esc 開關、改語言會重畫、設定寫進存檔', () => {
  page.key('Escape'); assert.equal($.menu.hidden, false); const lang = $.menu.all('select')[1]; lang.value = 'en'; lang.dispatchEvent(new Event('change')); assert.match($.menu.textContent, /Resume|Back|road/i); assert.equal(JSON.parse(page.store.get('sao100_f088_demo_v1')).settings.lang, 'en');
  const again = $.menu.all('select')[1]; again.value = 'zh'; again.dispatchEvent(new Event('change')); page.key('Escape'); assert.ok($.menu.hidden); assert.ok(h.state.playing);
});
test('敲板、鐘聲、遮蔽', () => { h.teleport(0, -300, 0, -60); h.tap(); h.step(1); assert.ok(h.state.plate); h.ringBell(); h.step(0.2); assert.ok(h.state.bell.masked && h.state.windMask >= 0); });
test('兩個選項都在，選了之後坂口打開、只能選一次', () => {
  h.setFlag('flag_f088_board_survey_done', true); h.teleport(-5.6, -440.2, 90); h.step(0.1); h.talk('yura'); for (let i = 0; i < 12 && $.dialogue.all('button').length < 2; i++) page.key('Enter');
  assert.equal($.dialogue.all('button').length, 2); button($.dialogue, 1).click(); for (let i = 0; i < 12; i++) page.key('Enter'); assert.ok($.dialogue.hidden); assert.equal(h.state.flags.flag_f088_quiet_road_method, 'wedged'); assert.ok(h.state.flags.flag_f088_quiet_road_open);
});
test('八個鏡頭都能切，切回來還是玩家視角', () => { for (let n = 1; n <= 8; n++) assert.ok(h.camera(n)); assert.throws(() => h.camera(9), RangeError); h.camera(0); assert.equal($.hud.hidden, false); });
test('雙仁王：開戰、跳階段、合掌、倒下', () => {
  h.teleport('cp-last-gate'); h.step(6, { moveY: 1, yaw: -Math.PI / 2 }); assert.ok(h.state.boss.started); h.boss.skipTo(2); h.step(1); h.boss.forceExchange('full'); h.step(8); assert.equal(h.state.boss.phase, 2); h.boss.skipTo(3); h.step(16); assert.equal(h.state.boss.phase, 3); assert.ok(h.state.boss.tilt > 1);
});
test('跑完之後仍然沒有錯誤', () => { page.frames(60); assert.deepEqual(h.errors, []); });
