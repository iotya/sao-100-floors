// 其他包的模組用動態載入；載不到就記下原因，畫面與 __f088.errors 都看得到，不默默略過。
import { BELL } from '../config/field-spec.js';

export async function loadModules(errors, load = (p) => import(p)) {
  const missing = [], get = async (name, paths) => {
    const got = await Promise.allSettled(paths.map(load)), bad = got.filter((r) => r.status === 'rejected');
    if (!bad.length) return Object.assign({}, ...got.map((r) => r.value));
    missing.push(name); for (const b of bad) errors.push({ type: 'missing-module', module: name, message: String(b.reason?.message ?? b.reason) });
    return null;
  };
  const [combat, acoustics, creatures, boss, audio] = await Promise.all([
    get('combat', ['../combat/player-combat.js', '../combat/feel-bridge.js']), get('acoustics', ['../acoustics/chirp.js', '../acoustics/bell.js', '../acoustics/chip.js']),
    get('creatures', ['../creatures/index.js']), get('boss', ['../boss/index.js', '../boss/arena.js']), get('audio', ['../audio/index.js']),
  ]);
  return { combat, acoustics, creatures, boss, audio, missing };
}
/** 依載到的模組組出 session 要的零件。ctx 為 null 時只建邏輯（測試用）。 */
export function buildParts(mods, { plan, ctx, rng }) {
  const parts = {};
  if (mods.combat) parts.combat = mods.combat.createPlayerCombat({ rng });
  if (mods.acoustics) {
    parts.acoustics = mods.acoustics.createAcoustics({ field: plan.field, rng }); parts.bell = mods.acoustics.createBell({ ...BELL }); parts.tracker = mods.acoustics.createStepTracker();
    parts.chips = mods.acoustics.createChips({ acoustics: parts.acoustics, field: plan.field, groundAt: plan.groundAt });
  }
  if (mods.creatures && parts.acoustics) {
    const o = { field: plan.field, groundAt: plan.groundAt, moveCircle: plan.moveCircle, acoustics: parts.acoustics, bell: parts.bell, rng, spawns: mods.creatures.demoSpawns?.() };
    parts.creatures = ctx ? mods.creatures.createCreatures(ctx, o) : mods.creatures.createCreatureLogic(o);
  }
  if (mods.boss && parts.combat) { parts.arena = mods.boss.createArena({ rng }); plan.setArena(parts.arena); parts.boss = mods.boss.createBossEncounter(ctx ?? {}, { arena: parts.arena, rng }); }
  return parts;
}
