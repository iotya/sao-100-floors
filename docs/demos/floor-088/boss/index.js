// ai_assisted: true · ai_role: 雙仁王一戰的組裝入口 · human_curator: "@iotya" · human_reviewed: false
// createBossEncounter(ctx, { arena, rng }) → { group, logic, view, update(dt, input) → events, resolveMove, dispose }
// input：{ player: { x, y, z, yaw, alive }, combat, camera? }。group 已在世界座標，直接加進場景即可。
import * as THREE from 'three';
import { createArena } from './arena.js';
import { createTwinGuardians } from './twin-guardians.js';
import { createArenaView } from './arena-view.js';
import { createGuardianView } from './guardian-view.js';
import { createFx } from './fx.js';

export { createArena } from './arena.js';
export { createTwinGuardians } from './twin-guardians.js';
export { BOSS, MOVES } from './moves.js';

// 畫面用的亂數與規則用的亂數分開：少畫幾顆霜，不能改變 Boss 下一招出什麼。
function visualRng() { let a = 88; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; }

export function createBossEncounter(ctx = {}, { arena = createArena(), rng } = {}) {
  const logic = createTwinGuardians({ arena, rng }), group = new THREE.Group();
  group.name = 'boss-encounter';
  const fx = createFx({ quality: ctx.quality, rng: visualRng(), floorAt: (x, z) => { const s = arena.surfaceAt(x, z); return s && !s.broken ? s.y : null; } });
  const stage = createArenaView(ctx, { arena, fx }), guardians = createGuardianView(ctx, { arena, fx });
  group.add(stage.group, guardians.group, fx.group);

  function draw(dt, events, camera) {
    const state = logic.view();
    for (const e of events) { stage.onEvent(e); guardians.onEvent(e, state); }
    stage.update(dt, state); guardians.update(dt, state); fx.update(dt, camera);
  }
  draw(0, []);

  return {
    group, logic, arena, view: () => logic.view(), stage, guardians, fx,
    start: () => logic.start(),
    applyPlayerHit: hitbox => logic.applyPlayerHit(hitbox),
    update(dt, input = {}) {
      const events = logic.update(dt, input);
      draw(dt, events, input.camera);
      return events;
    },
    // 玩家移動的最後一關：先被兩尊的身體推開，再被欄杆擋住。奧舞台範圍外原樣傳回。
    resolveMove(from, to, radius = 0.35) {
      let { x, z } = to;
      for (const b of logic.bodies()) {
        const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz), min = b.radius + radius;
        if (d < min) { if (d < 1e-4) x = b.x + min; else { x = b.x + dx / d * min; z = b.z + dz / d * min; } }
      }
      return arena.clampMove(from, { ...to, x, z }, radius);
    },
    dispose() { stage.dispose(); guardians.dispose(); fx.dispose(); group.removeFromParent(); }
  };
}
