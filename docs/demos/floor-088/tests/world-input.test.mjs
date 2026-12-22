// 輸入：失焦清掉、打字時不觸發、Esc 一定關得掉、指標鎖定被拒只算一次、觸控鍵在非遊玩狀態不收。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInput } from '../player/input.js';

function rig({ refuse = false } = {}) {
  const win = new EventTarget(), root = Object.assign(new EventTarget(), { hidden: false, pointerLockElement: null, exitPointerLock() {} }), canvas = Object.assign(new EventTarget(), { setPointerCapture() {} }), log = { menu: 0, next: 0, asked: 0 }, state = { playing: true, refuse };
  Object.assign(globalThis, { window: win, matchMedia: () => ({ matches: false }) });
  // 被拒時瀏覽器會同時送 pointerlockerror 與 promise 拒絕
  canvas.requestPointerLock = () => { log.asked++; if (state.refuse) { root.dispatchEvent(new Event('pointerlockerror')); return Promise.reject(new Error('refused')); } root.pointerLockElement = canvas; root.dispatchEvent(new Event('pointerlockchange')); return Promise.resolve(); };
  const input = createInput({ canvas, root, settings: () => ({ sensitivity: 1, invertY: false }), isPlaying: () => state.playing, onMenu: () => { log.menu++; }, onNext: () => { log.next++; return true; } });
  const send = (to, type, more = {}) => { const e = new Event(type, { cancelable: true }); for (const [k, v] of Object.entries(more)) Object.defineProperty(e, k, { value: v }); to.dispatchEvent(e); };
  const key = (code, target = null, type = 'keydown') => send(win, type, target ? { code, target } : { code }), click = async () => { send(canvas, 'pointerdown', { pointerType: 'mouse', button: 0, clientX: 5, clientY: 5, pointerId: 1 }); send(canvas, 'pointerup', { pointerType: 'mouse', button: 0, clientX: 5, clientY: 5, pointerId: 1 }); await new Promise((r) => { setImmediate(r); }); };
  return { win, root, canvas, log, state, input, send, key, click };
}
const FIELDS = ['INPUT', 'SELECT', 'TEXTAREA'].map((tagName) => ({ tagName }));

test('視窗失焦與切到背景：按著的鍵、格擋、還沒讀走的按鍵全部清掉', () => {
  for (const leave of [(r) => r.send(r.win, 'blur'), (r) => { r.root.hidden = true; r.send(r.root, 'visibilitychange'); }]) {
    const r = rig(); r.key('KeyW'); r.key('ShiftLeft'); r.key('KeyF'); r.key('KeyR'); r.input.touch.button('guard', true); leave(r); const i = r.input.read(); assert.deepEqual([i.moveY, i.run, i.throwHeld, i.skill, i.guard], [0, false, false, false, false]); assert.ok(i.throwCancel, '手上的木片收回，不丟出去');
  }
});
test('焦點在輸入框、下拉框時，快捷鍵不會動到遊戲', () => { for (const t of FIELDS) { const r = rig(); for (const k of ['KeyW', 'KeyE', 'KeyR', 'KeyZ', 'Space']) r.key(k, t); const i = r.input.read(); assert.deepEqual([i.moveY, i.interact, i.skill, i.sneak, i.sidestep], [0, false, false, false, false], t.tagName); r.state.playing = false; r.key('Enter', t); assert.equal(r.log.next, 0); } });
test('焦點在輸入框、下拉框時，Esc 仍然開關選單', () => { for (const t of FIELDS) { const r = rig(); r.state.playing = false; r.key('Escape', t); assert.equal(r.log.menu, 1, t.tagName); } });
test('指標鎖定被拒：那一下算攻擊一次，下次點畫布會再試，鎖得到就正常', async () => {
  const r = rig({ refuse: true }); await r.click(); assert.equal(r.log.asked, 1); assert.ok(r.input.read().attack); assert.equal(r.input.read().attack, false, '不會因為兩種通知而攻擊兩次'); await r.click(); assert.equal(r.log.asked, 2); assert.ok(r.input.read().attack);
  r.state.refuse = false; await r.click(); assert.equal(r.log.asked, 3); assert.equal(r.input.read().attack, false, '鎖定成功的那一下不攻擊'); r.root.pointerLockElement = null; r.send(r.root, 'pointerlockchange'); assert.equal(r.log.menu, 1, '遊玩中失去鎖定就開選單');
});
test('開場自動鎖定被拒：不攻擊、不開選單', async () => { const r = rig({ refuse: true }); r.input.lock(); await new Promise((d) => { setImmediate(d); }); assert.equal(r.input.read().attack, false); assert.equal(r.log.menu, 0); });
test('觸控：非遊玩狀態不收戰鬥鍵，放開照收，選單鍵照常', () => {
  const r = rig(), t = r.input.touch, all = ['attack', 'skill', 'sidestep', 'tap', 'interact', 'potion', 'guard', 'throwHeld', 'sneak']; r.state.playing = false; for (const n of all) assert.equal(Boolean(t.button(n, true)), false, n); t.button('menu', true); assert.equal(r.log.menu, 1); r.state.playing = true;
  let i = r.input.read(); for (const n of all) assert.equal(i[n], false, n); t.button('guard', true); r.state.playing = false; t.button('guard', false); r.state.playing = true; i = r.input.read(); assert.equal(i.guard, false); t.button('attack', true); assert.ok(r.input.read().attack);
});
