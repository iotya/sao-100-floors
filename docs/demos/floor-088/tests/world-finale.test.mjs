// 擊破之後的最後一段：只用移動與互動輸入，從奧舞台走過橋板、踏進升降梯，直到結算。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorldPlan } from '../logic/world-plan.js';
import { createSave } from '../logic/save.js';
import { createSession } from '../logic/session.js';
import { loadModules, buildParts } from '../logic/modules.js';
import { createRng } from '../logic/rng.js';
import { FLAGS } from '../logic/quest.js';
import { LAST_GATE, LIFT } from '../config/zones.js';

const mods = await loadModules([], (p) => import(new URL(p, new URL('../logic/modules.js', import.meta.url)).href));
function game(save = createSave(null)) {
  const plan = createWorldPlan(), parts = buildParts(mods, { plan, ctx: null, rng: createRng(1) }), s = createSession({ plan, save, parts }), seen = [];
  const tick = (input = {}) => { for (const e of s.update(1 / 60, { yaw: s.player.yaw, pitch: 0, ...input })) seen.push(e.type); parts.combat.heal(99999); };
  /** 朝 (x, y) 走，走到或卡住 1 秒為止；回傳離目標多遠。 */
  const walk = (x, y) => { let best = Infinity, stuck = 0; for (;;) { const d = Math.hypot(x - s.player.x, -y - s.player.z); if (d < 0.3) return d; if (d < best - 0.01) { best = d; stuck = 0; } else if (++stuck > 60) return d; tick({ moveY: 1, yaw: Math.atan2(-(x - s.player.x), y + s.player.z) }); } };
  return { plan, save, parts, s, seen, tick, walk };
}
const north = (s) => -s.player.z;

test('擊破之前：柵門與柱門都關著，走不出平台，也沒有互動點', () => {
  const g = game(); g.s.toCheckpoint('cp-last-gate'); g.tick(); g.walk(36.4, 628.5); assert.ok(g.walk(...LIFT.at(-1)) > 3);
  assert.ok(north(g.s) < LAST_GATE.rect.y1, `停在北 ${north(g.s).toFixed(2)}`); assert.notEqual(g.s.targets.current?.id, 'column-door'); g.s.interact(); g.tick(); assert.ok(!g.seen.includes('ui-finish'));
});
test('從擊破那一刻走到結算：離開奧舞台、過橋、踏進升降梯、互動', () => {
  const g = game(), { s, parts, tick, walk, seen, save } = g, boss = parts.boss.logic; s.toCheckpoint('cp-last-gate'); tick(); walk(42, 624); walk(47, 624); assert.ok(s.bossOn, '走進奧舞台就開戰');
  boss.debug.skipTo(3); for (let i = 0; i < 60 * 30 && (boss.view().sequence || boss.view().phase < 3); i++) tick(); const at = boss.view().guardians[0].pos;
  for (let i = 0; i < 12 && !boss.view().defeated; i++) { boss.applyPlayerHit({ shape: { kind: 'circle', radius: 3 }, pos: { x: at.x, y: 42, z: at.z }, yaw: 0, damage: 9000 }); tick(); }
  assert.ok(seen.includes('boss-defeated')); assert.equal(save.data.flags[FLAGS.defeated], true); assert.deepEqual(s.quest.objective().at, LIFT.at(0));
  for (let i = 0; i < 60 * 12 && (s.climbing || s.dead || !seen.includes('boss-rest')); i++) tick();   // 兩尊跪下約 3 秒後，進場口的繩才收
  for (const p of [[46, 624], [42, 624], [38, 626], LIFT.at(LIFT.lead(0) + 0.6), LIFT.at(2), LIFT.at(-0.6)]) assert.ok(walk(...p) < 0.3, `走不到 ${p.map((v) => v.toFixed(1))}，停在 ${s.player.x.toFixed(2)}, ${north(s).toFixed(2)}`);
  assert.ok(LIFT.local(s.player.x, north(s)).u < 0, '人在門檻裡面'); assert.ok(Math.abs(s.player.y - LIFT.z) < 0.01); assert.equal(s.targets.current?.id, 'column-door'); assert.ok(!seen.includes('ui-finish')); s.interact(); tick(); assert.equal(seen.filter((t) => t === 'ui-finish').length, 1);
});
test('升降梯間走不穿：四面撞牆仍在裡面；橋板兩側有欄杆', () => {
  const g = game(); g.s.setFlag(FLAGS.defeated, true); const [x, y] = LIFT.at(-1.8); g.s.place(x, -y, 0, LIFT.z); g.tick();
  for (const [u, v] of [[-9, 0], [-1.8, 9], [-1.8, -9]]) { g.walk(...LIFT.at(u, v)); const q = LIFT.local(g.s.player.x, north(g.s)); assert.ok(q.u > -LIFT.depth && Math.abs(q.v) < LIFT.half + 0.1, `${q.u.toFixed(2)}, ${q.v.toFixed(2)}`); assert.ok(Math.abs(g.s.player.y - LIFT.z) < 0.01); g.walk(x, y); }
  for (const side of [-1, 1]) { const [a, b] = LIFT.at(1.6); g.s.place(a, -b, 0, LIFT.z); g.walk(...LIFT.at(1.6, side * 6)); assert.ok(Math.abs(LIFT.local(g.s.player.x, north(g.s)).v) < LIFT.bridge); assert.ok(Math.abs(g.s.player.y - LIFT.z) < 0.01); }
});
test('讀檔時已經擊破：門本來就開著', () => { const box = new Map(), storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }, a = createSave(storage); a.data.flags[FLAGS.defeated] = true; a.data.checkpoint = 'cp-last-gate'; a.write(); const g = game(createSave(storage)); g.tick(); for (const p of [[37, 627], LIFT.at(2), LIFT.at(-0.6)]) assert.ok(g.walk(...p) < 0.3); assert.equal(g.s.targets.current?.id, 'column-door'); });
