// ai_assisted: true · ai_role: C 包測試 · human_curator: "@iotya" · human_reviewed: false
// C 包測試共用：把真正的地形、碰撞、板音、鐘、怪物與玩家戰鬥接成一個可推進的小世界。
import { createWorldPlan } from '../logic/world-plan.js';
import { createRng } from '../logic/rng.js';
import { createAcoustics, createStepTracker } from '../acoustics/chirp.js';
import { createBell } from '../acoustics/bell.js';
import { createChips } from '../acoustics/chip.js';
import { createCreatureLogic } from '../creatures/logic.js';
import { demoSpawns } from '../creatures/spawns.js';
import { createPlayerCombat } from '../combat/player-combat.js';

export const SPEED = { still: 0, sneak: 1.2, walk: 2.4, run: 4.8 };
let shared = null;
export const plan = () => (shared ??= createWorldPlan());

export function createSim({ seed = 1, at = [14, 262], bellAt = 0, spawns = demoSpawns(), world = plan() } = {}) {
  const { field, groundAt, moveCircle } = world, acoustics = createAcoustics({ field }), bell = createBell(), chips = createChips({ acoustics, field, groundAt });
  for (let t = 0; t < bellAt; t += 0.05) bell.update(0.05);
  const creatures = createCreatureLogic({ field, groundAt, moveCircle, acoustics, bell, rng: createRng(seed), spawns });
  const combat = createPlayerCombat(), tracker = createStepTracker();
  const player = { x: at[0], y: groundAt(at[0], -at[1], 0).y, z: -at[1], yaw: 0, onWood: false, still: true };
  const sim = {
    world, field, acoustics, bell, chips, creatures, combat, tracker, player, log: [], t: 0,
    /** 推進一幀：mode 是步法，dir 是 Three 的水平單位方向。 */
    frame(dt, mode = 'still', dir = null) {
      const events = [...combat.update(dt, { pos: player, yaw: player.yaw })];
      if (dir && mode !== 'still') {
        const v = SPEED[mode] * combat.view().moveScale * dt, to = moveCircle(player, { x: dir.x * v, z: dir.z * v }, 0.35);
        Object.assign(player, { x: to.x, y: to.y, z: to.z, yaw: Math.atan2(-dir.x, -dir.z) });
      }
      const plate = field.plateAt(player.x, player.z);
      player.onWood = plate?.material === 'wood'; player.still = mode === 'still' || !dir;
      events.push(...acoustics.update(dt), ...bell.update(dt), ...chips.update(dt));
      const loudness = tracker.update(plate?.id ?? null, player.still ? 'still' : mode, false, dt);
      if (loudness != null) { const c = acoustics.step({ actor: 'player', x: player.x, z: player.z, loudness, plate }); if (c) events.push(c); }
      for (const e of events) if (e.type === 'chirp') creatures.onChirp(e);
      events.push(...creatures.update(dt, { player, combat }));
      sim.t += dt;
      for (const e of events) sim.log.push({ ...e, t: sim.t });
      return events;
    },
    wait(seconds, dt = 1 / 60) { for (let left = seconds; left > 1e-9; left -= dt) sim.frame(Math.min(dt, left)); },
    /** 依規格座標的折線走。policy(sim) 可以改步法，或回 'still' 停下來等。 */
    walk(points, mode, { policy = null, limit = 600, dt = 1 / 60, radius = 0.4 } = {}) {
      const end = sim.t + limit;
      for (const [x, y] of points) {
        for (;;) {
          const dx = x - player.x, dz = -y - player.z, d = Math.hypot(dx, dz);
          if (d < radius) break;
          if (sim.t > end || combat.view().hp <= 0) return false;
          sim.frame(dt, policy?.(sim) ?? mode, { x: dx / d, z: dz / d });
        }
      }
      return true;
    },
    count: (type, test = () => true) => sim.log.filter(e => e.type === type && test(e)).length,
    view: id => creatures.view().find(v => v.id === id),
    pack: id => creatures.env.packs.find(p => p.id === id),
  };
  return sim;
}
