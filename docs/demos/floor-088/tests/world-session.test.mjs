// 整趟流程：用真的戰鬥、板鳴、怪物、Boss 規則從轉移門走到奧舞台；另外測沒有任何外部模組時也走得完。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorldPlan } from '../logic/world-plan.js';
import { createSave } from '../logic/save.js';
import { createSession } from '../logic/session.js';
import { loadModules, buildParts } from '../logic/modules.js';
import { createRng } from '../logic/rng.js';
import { FLAGS } from '../logic/quest.js';
import { MAIN_ROUTE, GATE_TO_STAGE } from '../config/route.js';
import { FIELD } from '../config/field-spec.js';

const errors = [], mods = await loadModules(errors, (p) => import(new URL(p, new URL('../logic/modules.js', import.meta.url)).href));
const NONE = { combat: null, acoustics: null, creatures: null, boss: null, audio: null };
function game(use) {
  const plan = createWorldPlan(), save = createSave(null), parts = buildParts(use, { plan, ctx: null, rng: createRng(1) }), s = createSession({ plan, save, parts }), seen = new Map();
  const tick = (input = {}) => { for (const e of s.update(1 / 60, { yaw: s.player.yaw, pitch: 0, ...input })) { if (!seen.has(e.type)) seen.set(e.type, []); seen.get(e.type).push(e); } parts.combat?.heal(99999); };
  const go = (points) => { for (const [x, y] of points) { let n = 0; while (Math.hypot(x - s.player.x, -y - s.player.z) > 0.35) { tick({ moveY: 1, run: true, yaw: Math.atan2(-(x - s.player.x), y + s.player.z) }); assert.ok(++n < 7200, `走不到 (${x}, ${y})，停在 (${s.player.x.toFixed(1)}, ${(-s.player.z).toFixed(1)})`); } } };
  const talk = (choice) => { assert.ok(s.interact() !== false); let n = 0; while (s.dialogue.active) { assert.ok(++n < 60); if (s.dialogue.choosing()) s.dialogue.choose(choice); else s.dialogue.next(); tick(); } };
  return { plan, save, parts, s, seen, tick, go, talk };
}
function play(use, method) {
  const g = game(use), { s, plan, save, tick, go, talk } = g;
  go(MAIN_ROUTE.slice(0, 4)); go([[9, 81], [1.9, 81.9], [-0.6, 81.9], [-2.6, 81.4]]); tick({ yaw: Math.PI / 2 + 0.2 }); assert.equal(s.targets.current?.id, 'npc-soji'); talk(); assert.ok(save.data.met.soji);
  go([[-0.6, 81.9], [1.9, 81.9], [9, 81]]); go(MAIN_ROUTE.slice(3, 24)); assert.ok(s.quest.get(FLAGS.firstSight));
  { for (const [x, y] of [...FIELD.detuned, ...FIELD.nests]) { const p = plan.plateAt(x, -y); s.place(p.x, p.z, 0); s.startTap(p); for (let i = 0; i < 40; i++) tick(); } assert.ok(s.quest.get(FLAGS.survey), '三座石標的線索應該量完'); }
  s.place(-5.6, -440.2, Math.PI / 2); tick({ yaw: Math.PI / 2 }); talk(method); assert.equal(s.quest.get(FLAGS.method), method); assert.ok(s.quest.get(FLAGS.open));
  s.toCheckpoint('cp-slope-mouth'); go([[0, 446]]); const path = plan.gatePath, line = []; for (let q = 2; q < path.length; q += 2) { const a = path.at(q); line.push([a.x, a.y]); } go(line); go(GATE_TO_STAGE); go([[46.5, 624]]); for (let i = 0; i < 120; i++) tick(); return g;
}

test('所有模組都載入', () => { assert.deepEqual(errors, []); assert.deepEqual(mods.missing, []); });
test('完整流程走得到雙仁王（留音）', { skip: mods.missing.length > 0 }, async () => {
  const { s, seen, save, plan } = play(mods, 'sung'); assert.ok(s.bossOn); assert.ok(seen.has('chirp') && seen.has('ui-survey') && seen.has('ui-choice') && seen.has('boss-start'));
  for (const id of plan.field.wedgeRoute()) assert.notEqual(plan.field.byId(id).state, 'wedged'); await s.quest.settled(); assert.ok(save.data.stats.steps > 0);
});
test('打楔之後，十二片板踩下去沒有聲音', { skip: mods.missing.length > 0 }, () => {
  const { plan, parts, seen } = play(mods, 'wedged'), ids = plan.field.wedgeRoute(), near = plan.field.plates.find((p) => p.material === 'wood' && p.state === 'tuned'); assert.ok(seen.has('ui-choice'));
  const step = (p) => parts.acoustics.step({ actor: 'player', x: p.x, z: p.z, loudness: 1, plate: p });
  assert.ok(step(near), '一般木板應該會響'); for (const id of ids) { const p = plan.field.byId(id); assert.equal(p.state, 'wedged'); assert.equal(step(p), null, id); }
});
test('沒有任何外部模組也走得完全程', () => { const { s, seen } = play(NONE, 'wedged'); assert.equal(s.player.zone, 'inner-stage'); assert.ok(seen.has('ui-missing-boss')); });
test('Boss 戰倒下，回到存檔點並補滿；選單的回存檔點也一樣', { skip: mods.missing.length > 0 }, () => {
  const { s, parts, tick } = game(mods); s.place(50, -624, -Math.PI / 2, 42); s.joinBoss(); tick(); parts.combat.receive({ damage: 999999, kind: 'fall', unblockable: true }); for (let i = 0; i < 60 * 6; i++) tick(); assert.equal(s.dead, null); assert.equal(parts.combat.view().hp, parts.combat.view().hpMax);
  s.respawn(); tick(); assert.equal(s.dead, null);
});
