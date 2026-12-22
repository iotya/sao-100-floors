// ai_assisted: true · ai_role: 怪物行為、程式化模型與動作 · human_curator: "@iotya" · human_reviewed: false
// 怪物入口：邏輯（logic.js）加畫面（creature-view.js）。測試只要邏輯時直接用 createCreatureLogic。
import { createCreatureLogic } from './logic.js';
import { createCreatureView } from './creature-view.js';

export { createCreatureLogic } from './logic.js';
export { demoSpawns } from './spawns.js';

export function createCreatures(ctx, options) {
  const logic = createCreatureLogic(options), view = createCreatureView(ctx, logic);
  return {
    group: view.group,
    logic,
    update(dt, input) {
      const events = logic.update(dt, input);
      for (const e of events) view.onEvent(e);
      view.update(dt, input.player);
      return events;
    },
    applyPlayerHit: hitbox => logic.applyPlayerHit(hitbox),
    onChirp(c) { logic.onChirp(c); view.onChirp(c); },
    view: () => logic.view(),
    reset: () => logic.reset(),
    dispose: () => view.dispose(),
  };
}
