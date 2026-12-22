// ai_assisted: true · ai_role: 雙仁王規則的測試 · human_curator: "@iotya" · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createArena } from '../boss/arena.js';
import { createTwinGuardians } from '../boss/twin-guardians.js';
import { BOSS, MOVES } from '../boss/moves.js';
import { forwardOf } from '../combat/hit.js';
import { seeded } from '../boss/testkit/sim.mjs';

const STEP = 1 / 60, BAR = 32000;
const dummy = (result = 'evaded') => ({ receive: () => ({ result, damage: 0 }), view: () => ({ hpMax: 21582, hp: 21582, state: 'idle' }) });
function setup({ seed = 5, result, player = { x: 46, z: -624 } } = {}) {
  const arena = createArena(), t = createTwinGuardians({ arena, rng: seeded(seed) }), combat = dummy(result), log = [], me = { yaw: 0, alive: true, ...player };
  const run = (seconds, each) => { for (let i = 0; i < Math.round(seconds / STEP); i++) { me.y = arena.surfaceAt(me.x, me.z)?.y ?? 42; log.push(...t.update(STEP, { player: me, combat })); if (each?.(t.view())) return true; } return false; };
  return { arena, t, log, me, run };
}
// 只打中指定的那一尊：貼著它、用一個 0.3 公尺的小圓。
const cut = (s, i, damage, side = 1) => {
  const g = s.t.view().guardians[i], f = forwardOf(g.yaw);
  return s.t.applyPlayerHit({ shape: { kind: 'circle', radius: 0.3 }, pos: { x: g.pos.x + f.x * 1.3 * side, y: 42, z: g.pos.z + f.z * 1.3 * side }, yaw: 0, damage }).find(h => h.id === g.id);
};
const began = s => { s.t.start(); s.run(20, v => !v.sequence); s.me.alive = false; s.run(6); return s; };

test('均衡臨界：剛好差 1.0 條不狂暴，多 1 點就狂暴，追平就解除', () => {
  const s = began(setup());
  cut(s, 0, BAR); s.run(0.1);
  let v = s.t.view();
  assert.equal(v.guardians[1].enraged, false); assert.ok(Math.abs(v.balance + 1) < 1e-9);
  cut(s, 0, 1); s.run(0.1); v = s.t.view();
  assert.equal(v.guardians[1].enraged, true, '血多的那尊狂暴'); assert.equal(v.guardians[0].enraged, false);
  cut(s, 1, 1); s.run(0.1);
  assert.equal(s.t.view().guardians[1].enraged, false);
  assert.deepEqual(s.log.filter(e => e.type === 'boss-enrage').map(e => [e.id, e.on]), [['silent', true], ['silent', false]]);
});

test('鎖階：打到第 2 條的底就不再掉血也不狂暴，等另一尊也到才轉階', () => {
  const s = began(setup());
  cut(s, 1, BAR);
  assert.equal(cut(s, 0, BAR * 3).damage, BAR * 2); s.run(0.1);
  assert.equal(s.t.view().guardians[0].locked, true); assert.equal(s.log.filter(e => e.type === 'boss-lock').length, 1);
  const hit = cut(s, 0, 5000); assert.equal(hit.damage, 0); assert.equal(hit.locked, true); s.run(0.1);
  let v = s.t.view(); assert.equal(v.guardians[0].enraged, false); assert.equal(v.phase, 1); assert.equal(v.guardians[0].bars, 2);
  cut(s, 1, BAR); s.run(0.1); v = s.t.view();
  assert.equal(v.phase, 2); assert.equal(v.sequence.type, 'exchange'); assert.equal(v.guardians[0].locked, false);
});

test('鎖階的一尊即使落後很多也不會狂暴', () => {
  const s = began(setup());
  cut(s, 0, BAR * 2); s.run(0.1);
  const v = s.t.view();
  assert.equal(v.guardians[0].enraged, false); assert.equal(v.guardians[1].enraged, true);
});

test('閉口舉架：正面 0 傷害並引出反掌，繞到背後打得到', () => {
  const s = setup(); s.t.start(); s.run(20, v => !v.sequence);
  Object.assign(s.me, { x: 66, z: -614 });
  const held = s.run(40, v => { const g = v.guardians[1]; const f = forwardOf(g.yaw); s.me.x = g.pos.x + f.x * 3; s.me.z = g.pos.z + f.z * 3; return g.stage === 'hold'; });
  assert.ok(held);
  assert.equal(cut(s, 1, 1250, -1).damage, 1250);
  const front = cut(s, 1, 1250); assert.equal(front.damage, 0); assert.equal(front.blocked, true);
  assert.ok(s.run(8, v => v.guardians[1].move === 'return_palm'));
  assert.ok(s.run(2, v => v.guardians[1].stage === 'recover'));
  const back = cut(s, 1, 1000, -1); assert.equal(back.damage, 1500); assert.equal(back.weak, true);
});

test('開口吼完三秒：正面打胸 ×1.5，背後沒有加成', () => {
  const s = setup(); s.t.start(); s.run(20, v => !v.sequence);
  assert.ok(s.run(60, v => { const g = v.guardians[0], f = forwardOf(g.yaw); if (g.move !== 'open_roar') { s.me.x = Math.max(45, Math.min(82, g.pos.x + f.x * 9)); s.me.z = Math.max(-643, Math.min(-605, g.pos.z + f.z * 9)); } return g.move === 'open_roar' && g.stage === 'recover'; }));
  assert.equal(cut(s, 0, 1000).damage, 1500); assert.equal(cut(s, 0, 1000, -1).damage, 1000);
});

test('第 2 階段：35 秒交位一次，六秒內背對背互換開閉', () => {
  const s = began(setup()); s.t.debug.skipTo(2); s.run(20, v => !v.sequence && v.phase === 2);
  const roles = s.t.view().guardians.map(g => g.role); s.log.length = 0;
  assert.ok(s.run(60, v => v.sequence?.type === 'exchange'));
  s.run(20, v => !v.sequence);
  assert.deepEqual(s.t.view().guardians.map(g => g.role), roles.map(r => (r === 'open' ? 'closed' : 'open')));
  const ex = s.log.filter(e => e.type === 'boss-exchange').map(e => e.stage); assert.deepEqual(ex, ['gather', 'begin', 'end']);
});

test('第 3 階段：拔柱 8 秒、板面斜 8 度、共用一條血、拔柱期間最多掉 25%', () => {
  const s = began(setup()); s.t.debug.skipTo(3); s.run(12, v => v.sequence?.stage === 'pull');
  let t = 0; s.run(20, v => { t += STEP; if (v.sequence) cut(s, 0, 3000); return !v.sequence; });
  assert.ok(Math.abs(t - 8) < 0.1, `${t}`);
  let v = s.t.view(); assert.equal(v.sharedHp, BAR * 0.75); assert.equal(v.tilt, 8); assert.ok(v.poles);
  cut(s, 1, 1000); assert.equal(s.t.view().sharedHp, BAR * 0.75 - 1000);
  cut(s, 0, BAR); s.run(1); v = s.t.view(); assert.ok(v.defeated); assert.equal(s.log.filter(e => e.type === 'boss-defeated').length, 1);
});

test('第 3 階段：一刀同時砍中兩尊，共用的血只扣一次', () => {
  const s = began(setup()); s.t.debug.skipTo(3); s.run(40, v => v.phase === 3 && !v.sequence); const before = s.t.view().sharedHp;
  const hits = s.t.applyPlayerHit({ shape: { kind: 'circle', radius: 60 }, pos: { x: 64, y: 42, z: -624 }, yaw: 0, damage: 1000 }).filter(h => h.damage > 0 || h.shared);
  assert.equal(hits.length, 2); assert.equal(hits.filter(h => h.shared).length, 1); assert.equal(before - s.t.view().sharedHp, Math.max(...hits.map(h => h.damage)));
});

test('第 2 階段：上一次交位開始轉身，到下一次開始集合，正好 35 秒', () => {
  const s = began(setup()); let t = 0, begin = null, gather = null; s.t.debug.skipTo(2);
  s.run(90, () => { t += STEP; for (const e of s.log.splice(0)) if (e.type === 'boss-exchange') { if (e.stage === 'begin') begin ??= t; if (e.stage === 'gather' && begin !== null) gather ??= t; } return gather !== null; });
  assert.ok(Math.abs(gather - begin - 35) < 0.05, `${gather - begin}`);
});

test('招式、墜洞、交位、格擋的數值與 design-spec 對得上', () => {
  const spec = fs.readFileSync(new URL('../../../../floors/floor-088/design-spec.yaml', import.meta.url), 'utf8').replaceAll('\r', ''), demo = spec.slice(spec.indexOf('\n  solo_demo:'), spec.indexOf('\nrewards:')), one = (text, re) => Number(text.match(re)[1]);
  const listed = Object.fromEntries([...demo.slice(demo.indexOf('    damage:'), demo.indexOf('    attack_token')).matchAll(/^ {6}(\w+): (\d+)$/gm)].map(m => [m[1], Number(m[2])]));
  assert.deepEqual(Object.fromEntries(Object.entries(MOVES).map(([id, m]) => [id, m.damage])), listed); assert.equal(Object.keys(listed).length, 7);
  for (const [id, m] of Object.entries(MOVES)) assert.equal(m.damage, Math.round(one(spec, new RegExp(`- id: "${id}"[\\s\\S]*?raid: (\\d+)`)) * 0.55 / 100) * 100, `${id} 等於 raid × 0.55`);
  assert.equal(BOSS.fall.pct, one(demo, /fall_damage_pct: (\d+)/)); assert.equal(BOSS.fall.climb, one(demo, /climb_back_s: ([\d.]+)/)); assert.equal(BOSS.exchange.every, one(demo, /exchange_every_s: ([\d.]+)/)); assert.equal(BOSS.hpPerBar, one(demo, /hp_per_bar: (\d+)/));
});

test('死亡重試：回到階段開頭，前一階段的血量不回復，破板保留', () => {
  const s = began(setup()); s.arena.breakCircle(60, -620, 3); const n = s.arena.brokenCells().length;
  s.t.debug.skipTo(2); s.run(20, v => !v.sequence && v.phase === 2); cut(s, 0, 9000);
  s.t.resetToPhase(2); const v = s.t.view();
  assert.equal(v.phase, 2); assert.ok(v.guardians.every(g => g.bars === 2 && g.hpInBar === BAR)); assert.equal(s.arena.brokenCells().length, n);
});

test('招式資料：每招前搖至少 0.8 秒', () => { for (const [id, m] of Object.entries(MOVES)) assert.ok(m.telegraph >= 0.8, id); assert.ok(BOSS.stance.raise >= 0.8); });

test('事件與 dt 切法無關', () => {
  const play = (parts, seed) => {
    const arena = createArena(), t = createTwinGuardians({ arena, rng: seeded(seed) }), combat = dummy('hit'), rng = seeded(seed + 7), log = [];
    let me = { x: 50, y: 42, z: -624, yaw: 0, alive: true };
    t.start();
    for (let i = 0; i < 1600; i++) {
      if (i === 500) t.debug.skipTo(2); if (i === 1000) t.debug.skipTo(3);
      if (i % 12 === 0) me = { ...me, x: 48 + rng() * 32, z: -640 + rng() * 32 };
      if (i % 9 === 0) t.applyPlayerHit({ shape: { kind: 'circle', radius: 9 }, pos: me, yaw: 0, damage: 400 });
      // 呼叫端的責任：收到 player-moved 就把玩家搬過去，下一次 update 才不會送回舊位置。
      for (const w of parts) for (const e of t.update(0.1 * w, { player: me, combat })) { log.push(e); if (e.type === 'player-moved') me = { ...me, x: e.x, y: e.y, z: e.z }; }
    }
    const v = t.view(); return JSON.stringify([log, v.sharedHp, v.guardians.map(g => [g.pos, g.yaw, g.feet])]);
  };
  for (const seed of [3, 11]) { const base = play([1], seed); for (const p of [[0.5, 0.5], Array(6).fill(1 / 6), [0.13, 0.31, 0.07, 0.49]]) assert.ok(play(p, seed) === base, `種子 ${seed}`); }
});
