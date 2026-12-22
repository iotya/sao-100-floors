// ai_assisted: true · ai_role: 玩家戰鬥邏輯的測試 · human_curator: "@iotya" · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYER, STEP, createPlayerCombat } from '../combat/player-combat.js';
import { bearing, forwardOf, hitTest, turnToward, wrapAngle, yawTo } from '../combat/hit.js';
import { createCombatFeel } from '../combat/feel-bridge.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≉ ${b}`);
// 跑 seconds 秒；press 在第一格按下，hold 每一格都帶著。
function run(c, seconds, hold = {}, press = {}) {
  const out = [];
  for (let i = 0, n = Math.round(seconds / STEP); i < n; i++) for (const e of c.update(STEP, { ...hold, ...(i ? {} : press) })) out.push({ ...e, at: (i + 1) * STEP });
  return out;
}

test('朝向：yaw 0 面向 -Z，往逆時針增加；bearing 與 yawTo 同一套', () => {
  const f = forwardOf(0); near(f.x, 0); near(f.z, -1);
  near(yawTo(-1, 0), Math.PI / 2); near(yawTo(0, -1), 0);
  near(bearing({ x: 0, z: 0 }, 0, { x: -1, z: -1 }), Math.PI / 4);
  near(Math.abs(wrapAngle(3 * Math.PI)), Math.PI, 1e-9); near(turnToward(0, 1, 0.25), 0.25);
});

test('判定形狀：扇形、內側安全、直線、方框、圓', () => {
  const o = { x: 0, z: 0 }, at = (x, z, radius = 0) => ({ x, z, radius });
  assert.ok(hitTest({ kind: 'arc', angle: 150, radius: 7.5 }, o, 0, at(0, -7)));
  assert.ok(!hitTest({ kind: 'arc', angle: 150, radius: 7.5 }, o, 0, at(0, 3)));
  const ring = { kind: 'arc', angle: 200, radius: 11, safeInner: 2.5 };
  assert.ok(!hitTest(ring, o, 0, at(0, -2))); assert.ok(hitTest(ring, o, 0, at(0, -3)));
  const line = { kind: 'line', length: 14, width: 2.4 };
  assert.ok(hitTest(line, o, 0, at(1.1, -13))); assert.ok(!hitTest(line, o, 0, at(1.6, -13))); assert.ok(!hitTest(line, o, 0, at(0, 1)));
  assert.ok(hitTest({ kind: 'box', length: 5, width: 3 }, o, 0, at(1.4, -4.9)));
  assert.ok(hitTest({ kind: 'circle', radius: 4 }, o, 2, at(3.9, 0)));
});

test('三連輕斬：1250、1250、1700，每下 0.42 秒，不接就從第一下重來', () => {
  const c = createPlayerCombat();
  const hits = [];
  for (let i = 0; i < 3; i++) hits.push(...run(c, 0.42, {}, { attack: true }).filter(e => e.type === 'player-hitbox'));
  assert.deepEqual(hits.map(h => h.damage), [1250, 1250, 1700]);
  assert.deepEqual(hits.map(h => h.last), [false, false, true]);
  assert.equal(new Set(hits.map(h => h.attackId)).size, 3);
  run(c, 1);
  assert.equal(run(c, 0.42, {}, { attack: true }).find(e => e.type === 'player-swing').n, 1);
});

test('板目三連：0.30、0.48、0.72 秒三下，冷卻 4 秒', () => {
  const c = createPlayerCombat(), ev = run(c, 1.5, {}, { skill: true });
  const hits = ev.filter(e => e.type === 'player-hitbox');
  assert.deepEqual(hits.map(h => h.damage), [1500, 1500, 2400]);
  hits.forEach((h, i) => near(h.at, [0.30, 0.48, 0.72][i], 2 * STEP + 1e-9));
  assert.equal(run(c, 0.5, {}, { skill: true }).some(e => e.type === 'player-skill'), false);
  run(c, 2.5);
  assert.ok(run(c, 0.5, {}, { skill: true }).some(e => e.type === 'player-skill'));
});

const blow = { damage: 3500, guardable: true, parryable: true, fromPos: { x: 0, z: -3 }, sourceId: 'roarer', moveId: 'arm_sweep' };
test('彈反窗 0.18 秒：窗內 0 傷害，窗外格擋減 70%', () => {
  for (const [wait, result] of [[0.05, 'parried'], [0.17, 'parried'], [0.25, 'guarded']]) {
    const c = createPlayerCombat();
    run(c, wait, { guard: true });
    const r = c.receive(blow);
    assert.equal(r.result, result, `舉架 ${wait} 秒`);
    assert.equal(r.damage, result === 'parried' ? 0 : 1050);
  }
});

test('格擋只擋正面；不可格擋的招照吃；連點格擋不會一直有彈反窗', () => {
  let c = createPlayerCombat();
  run(c, 0.05, { guard: true });
  assert.equal(c.receive({ ...blow, fromPos: { x: 0, z: 3 } }).result, 'hit');
  c = createPlayerCombat(); run(c, 0.05, { guard: true });
  assert.equal(c.receive({ ...blow, guardable: false, parryable: false }).damage, 3500);
  c = createPlayerCombat();
  run(c, 0.3, { guard: true }); run(c, 0.1); run(c, 0.05, { guard: true });
  assert.equal(c.receive(blow).result, 'guarded');
});

test('側步 3.5 公尺、無敵 0.20 秒、冷卻 0.9 秒', () => {
  const c = createPlayerCombat();
  let moved = 0, safe = 0;
  for (let i = 0; i < 40; i++) { c.update(STEP, { sidestep: i === 0, moveX: 1, moveZ: 0 }); const v = c.view(); if (v.dash) moved += v.dash.vx * STEP; if (v.invulnerable) safe += STEP; }
  near(moved, 3.5, 0.2); near(safe, 0.20, STEP + 1e-9);
  assert.equal(run(c, 0.1, {}, { sidestep: true }).length, 0);
  const d = createPlayerCombat(); d.update(STEP, { sidestep: true });
  assert.equal(d.receive(blow).result, 'evaded');
});

test('藥水 5 瓶、6 秒補 30%；結晶一顆補滿；復活補滿道具，爬回來不補', () => {
  const c = createPlayerCombat();
  c.receive({ damage: 15000, unavoidable: true }); run(c, 0.6);
  const before = c.view().hp;
  run(c, 7, {}, { potion: true });
  near(c.view().hp - before, PLAYER.hpMax * 0.3, 2);
  assert.equal(c.view().potions, 4);
  run(c, 1, {}, { crystal: true });
  assert.equal(c.view().hp, PLAYER.hpMax); assert.equal(c.view().crystal, 0);
  c.revive({}); assert.equal(c.view().potions, 4);
  c.receive({ damage: 1e9, unavoidable: true }); assert.equal(c.view().state, 'dead');
  assert.equal(c.receive(blow).result, 'ignored');
  c.revive({}); assert.equal(c.view().potions, 5); assert.equal(c.view().crystal, 1); assert.equal(c.view().hp, PLAYER.hpMax);
});

test('減速會疊、會過期；擊倒期間不能動，起身有保護', () => {
  const c = createPlayerCombat(), slow = { mult: 0.8, seconds: 2, maxStacks: 2 };
  for (let i = 0; i < 3; i++) c.receive({ damage: 1, slow });
  near(c.view().slow, 0.36); run(c, 2.1); near(c.view().slow, 0);
  c.receive({ damage: 100, knockdown: true }); assert.equal(c.view().moveScale, 0);
  run(c, 1.05); assert.ok(c.view().invulnerable);
});

test('戰鬥事件與 dt 切法無關', () => {
  const play = parts => {
    const c = createPlayerCombat(), log = [];
    for (let i = 0; i < 400; i++) {
      const input = { attack: i % 5 === 0, skill: i % 37 === 0, sidestep: i % 23 === 0, guard: i % 11 > 7, moveX: Math.sin(i), moveZ: Math.cos(i), potion: i % 90 === 40, yaw: i * 0.1 };
      if (i % 29 === 0) log.push(c.receive(blow));
      parts.forEach((w, k) => log.push(...c.update(0.1 * w, k ? { ...input, attack: false, skill: false, sidestep: false, potion: false } : input)));
    }
    return JSON.stringify([log, c.view().hp]);
  };
  const base = play([1]);
  assert.equal(play([0.5, 0.5]), base); assert.equal(play(Array(6).fill(1 / 6)), base); assert.equal(play([0.13, 0.31, 0.07, 0.49]), base);
});

test('手感橋接：彈反與命中有頓幀，遠處的踏擊不震', () => {
  const f = createCombatFeel({});
  assert.equal(f.step(STEP).scale, 1);
  f.handle({ type: 'player-parry', x: 0, z: 0 }, { x: 0, z: 0 });
  assert.ok(f.step(STEP).scale < 1);
  f.clear();
  assert.equal(f.handle({ type: 'boss-strike', moveId: 'stomp_break', x: 40, z: 0 }, { x: 0, z: 0 }), false);
  f.landed([{ damage: 0 }], {}); assert.equal(f.step(STEP).scale, 1);
  f.landed([{ damage: 100, weak: true }], {}); assert.ok(f.step(STEP).scale < 1);
});
