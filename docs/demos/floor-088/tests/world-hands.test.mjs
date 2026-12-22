// 手與劍：命中的那一格對得上戰鬥判定、刃有指向前方、手不遮畫面中央、每種狀態都有自己的動作。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createMaterials } from '../world/materials.js';
import { createViewModel } from '../player/viewmodel.js';
import { TRACKS, trackEnd } from '../player/motions.js';
import { PLAYER, createPlayerCombat } from '../combat/player-combat.js';
import { TAP } from '../logic/session.js';

const DT = 1 / 60, mats = createMaterials({ THREE });
function stage() {
  const combat = createPlayerCombat(), hands = createViewModel(mats); let tap = null;
  const tick = (input = {}, extra = {}) => { const events = combat.update(DT, input); for (const e of events) hands.event(e.type); if (tap && (tap.t += DT) >= TAP.seconds) tap = null; hands.update(DT, { armed: true, combat: combat.view(), speed: 0, calm: true, dYaw: 0, tap, ...extra }); return events; };
  for (let i = 0; i < 90; i++) tick();
  return { combat, hands, tick, tap() { tap = { t: 0 }; } };
}
/** 柄心在畫面上的位置（−1…1，1920×945）。 */
const screen = (v) => { const h = Math.tan(31 * Math.PI / 180) * -v.z; return [v.x / (h * 1920 / 945), v.y / h]; };

test('三段斬、板目三連與敲板的命中時間等於判定時間', () => {
  for (const n of [1, 2, 3]) assert.deepEqual(TRACKS[`slash${n}`].hits, [PLAYER.slash.hitAt]);
  assert.deepEqual(TRACKS.skill.hits, PLAYER.skill.hits.map((h) => h.at)); assert.equal(trackEnd('skill'), PLAYER.skill.hits.at(-1).at + PLAYER.skill.post); assert.deepEqual(TRACKS.tap.hits, [TAP.seconds]);
  for (const [name, t] of Object.entries(TRACKS)) for (const hit of t.hits) assert.ok(t.keys.some(([at]) => at === hit), `${name} 在 ${hit} 秒沒有關鍵格`);
});
test('判定那一格，刃指向正前方', () => {
  const { tick, hands } = stage(); let hits = 0;
  const run = (input, frames) => { for (let i = 0; i < frames; i++) if (tick(i ? {} : input).some((e) => e.type === 'player-hitbox')) { hits++; const b = hands.view().blade; assert.ok(b.z < -0.85, `第 ${hits} 下的刃朝向 ${b.toArray().map((x) => x.toFixed(2))}`); } };
  const seen = []; for (let i = 0; i < 3; i++) { run({ attack: true }, 26); seen.push(hits); } assert.deepEqual(seen, [1, 2, 3]); run({}, 60); run({ skill: true }, 100); assert.equal(hits, 6);
});
test('每種狀態各有動作，而且手不遮住畫面中央', () => {
  const g = stage(), { tick, hands, combat } = g, names = new Set(), check = () => { const v = hands.view(); names.add(v.right ?? '-').add(v.left ?? '-'); for (const [on, p] of [[v.rightShown, v.hand], [v.leftShown, v.leftHand]]) { if (!on || p.z > -0.1) continue; const [x, y] = screen(p); assert.ok(Math.hypot(x * 1920 / 945, y) > 0.2, `${v.right}/${v.left} 的手在 (${x.toFixed(2)}, ${y.toFixed(2)})`); } };
  const run = (n, input, extra) => { for (let i = 0; i < n; i++) { tick(typeof input === 'function' ? input(i) : input, extra); check(); } };
  for (let i = 0; i < 3; i++) run(26, (k) => (k ? {} : { attack: true })); run(80, {}); run(100, (k) => (k ? {} : { skill: true }));
  run(4, { guard: true }); assert.equal(combat.receive({ damage: 100, guardable: true, parryable: true }).result, 'parried'); run(40, { guard: true }); assert.equal(combat.receive({ damage: 100, guardable: true }).result, 'guarded'); run(30, { guard: true }); run(40, {});
  combat.receive({ damage: 3000 }); run(40, {}); run(60, (k) => (k ? {} : { potion: true })); combat.receive({ damage: 3000 }); run(40, {}); run(60, (k) => (k ? {} : { crystal: true })); run(30, (k) => (k ? {} : { sidestep: true }));
  g.tap(); run(70, {}); run(30, {}, { throwing: true }); assert.equal(hands.view().held, 'chip'); hands.event('ui-throw'); run(1, {}); assert.equal(hands.view().held, null, '脫手的木片由場景畫，手上不能再有一片'); run(30, {});
  for (const n of ['slash1', 'slash2', 'slash3', 'skill', 'parry', 'jolt', 'hurt', 'drink', 'crystal', 'tap', 'throw']) assert.ok(names.has(n), `沒有播到 ${n}`);
});
test('離開戰鬥區：劍入鞘、右手放低；回來再拔出', () => {
  const { tick, hands } = stage(); assert.equal(hands.view().drawn, 1); for (let i = 0; i < 90; i++) tick({}, { armed: false });
  const v = hands.view(); assert.equal(v.drawn, 0); assert.equal(v.rightShown, false); assert.equal(v.held, 'full'); assert.ok(screen(v.leftHand)[1] < -0.9, '按鞘的手應該在畫面下緣'); for (let i = 0; i < 60; i++) tick(); assert.ok(hands.view().rightShown && hands.view().drawn === 1);
});
test('待機會呼吸、走路會擺動；減少動態時兩者都停', () => {
  const span = (extra) => { const { tick, hands } = stage(), ys = []; for (let i = 0; i < 240; i++) { tick({}, extra); ys.push(hands.view().hand.y); } return Math.max(...ys.slice(60)) - Math.min(...ys.slice(60)); };
  const still = span({ calm: true, speed: 4 }), idle = span({ calm: false, speed: 0 }), walk = span({ calm: false, speed: 4 }); assert.ok(still < 1e-4); assert.ok(idle > 0.002 && walk > idle * 1.5, `${idle} ${walk}`);
});
