// ai_assisted: true · ai_role: 整場模擬：不變量與兩種打法 · human_curator: "@iotya" · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import { connected, createSim, mashPolicy, rulesPolicy, seeded } from '../boss/testkit/sim.mjs';
import { BOSS, MOVES } from '../boss/moves.js';

const STEP = 1 / 60;
// 亂走、亂砍、亂擋、亂側步；一半時間朝最近的一尊走，才真的打得到。
function randomPolicy(seed) {
  const rng = seeded(seed); let move = { x: 0, z: 0 }, yaw = 0, left = 0, guard = false;
  return { act(api) {
    if ((left -= STEP) <= 0) {
      left = 0.2 + rng() * 0.8; guard = rng() < 0.25;
      const g = api.twins.view().guardians[rng() < 0.5 ? 0 : 1], dx = g.pos.x - api.me.x, dz = g.pos.z - api.me.z, d = Math.hypot(dx, dz) || 1, a = rng() * Math.PI * 2;
      move = rng() < 0.5 ? { x: dx / d, z: dz / d } : { x: Math.cos(a), z: Math.sin(a) }; yaw = Math.atan2(-dx, -dz);
    }
    return { moveX: move.x, moveZ: move.z, yaw, guard, attack: !guard && rng() < 0.1, skill: rng() < 0.01, sidestep: rng() < 0.01, potion: rng() < 0.004 };
  } };
}

function watch() {
  const last = {}, count = { telegraph: 0, enrage: 0, lock: 0, broken: 0 }; let prev = null, freeAt = -1, restarted = false;
  return { count, onEvent(e) {
    if (e.type === 'boss-telegraph') { count.telegraph++; assert.ok(e.seconds >= 0.8 - 1e-9, e.moveId); }
    if (e.type === 'boss-phase') restarted = true;            // 轉階或重試：兩尊的計時都重新開始
    if (e.type === 'boss-enrage' && e.on) count.enrage++; if (e.type === 'boss-lock') count.lock++;
    if (e.type === 'board-break') count.broken += e.cells.length;
  }, onTick(api) {
    const v = api.twins.view(), busy = v.guardians.filter(g => g.move && g.move !== 'closed_guard' && g.stage !== 'recover');
    if (busy.length > 1) assert.ok(busy.every(g => g.move === 'twin_stomp'), `同時出招：${busy.map(g => g.move)}`);
    const reset = restarted; restarted = false;
    if (reset) for (const i of [0, 1]) delete last[i];
    for (const [i, g] of v.guardians.entries()) {
      const p = prev?.guardians[i];
      if (p?.locked && g.locked && v.phase < 3) assert.equal(g.bars * BOSS.hpPerBar + g.hpInBar, p.bars * BOSS.hpPerBar + p.hpInBar, '鎖階中掉血');
      if (g.locked) assert.equal(g.enraged, false);
      const M = MOVES[g.move], fresh = M && g.stage === 'telegraph' && !(p?.move === g.move && p.stage === 'telegraph');
      g.began = fresh ? v.time : p?.began;
      if (fresh && !reset && v.time > 1) {
        if (!(g.move === 'twin_stomp' && i === 1)) assert.ok(v.time - freeAt >= BOSS.tokenGap[v.phase] - 2.1 * STEP, `令牌只隔了 ${v.time - freeAt}`);
        if (g.move !== 'return_palm' && last[i] !== undefined) {
          const need = BOSS.interval[v.phase] * (p?.enraged || g.enraged ? BOSS.enrageInterval : 1);
          assert.ok(v.time - last[i] >= need - 2.1 * STEP, `${g.id} 隔 ${v.time - last[i]} 秒，規定 ${need}`);
        }
      }
      if (M && g.stage === 'active' && p?.stage === 'telegraph') { assert.ok(v.time - g.began >= 0.8 - STEP); last[i] = v.time; }
      if (M && g.stage === 'recover' && p?.stage === 'active') freeAt = v.time;
      for (const c of [g.pos.x - 44, 84 - g.pos.x, g.pos.z + 644, -604 - g.pos.z]) assert.ok(c > 0 && Number.isFinite(c));
    }
    assert.ok(api.arena.brokenFraction() <= 0.35);
    prev = v;
  } };
}

test('長時間亂數模擬：令牌、間隔、前搖、鎖階、破板、連通', () => {
  const total = { telegraph: 0, enrage: 0, lock: 0, broken: 0 };
  for (let seed = 1; seed <= 6; seed++) {
    const w = watch(), sim = createSim({ seed: seed * 31, policy: randomPolicy(seed), onEvent: w.onEvent, onTick: w.onTick });
    sim.twins.start();
    for (const phase of [1, 2, 3]) { if (phase > 1) sim.twins.debug.skipTo(phase); const end = sim.stats.seconds + 200; while (sim.stats.seconds < end && !sim.twins.view().defeated) sim.tick(); }
    assert.ok(connected(sim.arena)); for (const k in total) total[k] += w.count[k];
  }
  assert.ok(total.telegraph > 600, `只出了 ${total.telegraph} 招`); assert.ok(total.enrage > 0); assert.ok(total.broken > 0);
});

const minutes = list => list.map(r => r.seconds / 60).sort((a, b) => a - b);
test('照規則打：全部打得贏，中位數落在 6 到 9 分鐘', t => {
  const runs = Array.from({ length: 20 }, (_, i) => createSim({ seed: (i + 1) * 101, policy: rulesPolicy({ seed: (i + 1) * 13 }) }).run(1200)), m = minutes(runs), inside = m.filter(x => x >= 6 && x <= 9).length;
  t.diagnostic(`分鐘 ${m.map(x => x.toFixed(2)).join(' ')}；死亡合計 ${runs.reduce((s, r) => s + r.deaths, 0)}；墜落合計 ${runs.reduce((s, r) => s + r.falls, 0)}`);
  assert.ok(runs.every(r => r.won)); assert.ok(m[10] >= 6 && m[10] <= 9); assert.ok(inside >= 16, `只有 ${inside}/20 場落在區間`);
  assert.ok(runs.every(r => r.deaths <= 3));
});

test('站著亂砍：二十分鐘打不過，一直死', t => {
  for (let i = 1; i <= 3; i++) {
    const r = createSim({ seed: i * 101, policy: mashPolicy() }).run(1200);
    t.diagnostic(`種子 ${i * 101}：死 ${r.deaths} 次，走到第 ${Math.max(...Object.keys(r.phaseAt))} 階段`);
    assert.equal(r.won, false); assert.ok(r.deaths >= 10);
  }
});
