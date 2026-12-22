// ai_assisted: true · ai_role: 把戰鬥與 Boss 事件接到共用打擊手感 · human_curator: "@iotya" · human_reviewed: false
// 頓幀、相機震動與手機震動全部走 docs/shared/feel；這裡只決定「哪個事件用哪個強度」。
import { createFeel, hitStop } from '../../../shared/feel/feel.js';

const EVENTS = {
  parry: { trauma: 0.3, punch: 2, buzz: 'crit' },
  stepNear: { trauma: 0.1, punch: 0 },
  quake: { trauma: 0.5, punch: 0, buzz: 'slam' },
  roar: { trauma: 0.45, punch: 1, buzz: 'burst' }
};
const BY_EVENT = { 'player-guard': 'guard', 'player-parry': 'parry', 'rail-break': 'heavy' };
const STRIKES = { open_roar: 'roar', stomp_break: 'quake', twin_stomp: 'quake', pillar_slam: 'quake', pillar_sweep: 'stepNear' };

export function createCombatFeel(options = {}) {
  const feel = createFeel({ ...options, events: { ...EVENTS, ...options.events } });
  let freeze = 0;
  return {
    feel,
    // listener：玩家位置。腳步與震擊離得遠就不震，最遠 16 m。
    handle(event, listener) {
      if (event.type === 'player-hurt' && event.result === 'hit') return feel.emit('hurt');
      if (BY_EVENT[event.type]) {
        if (event.type === 'player-parry') freeze = Math.max(freeze, hitStop({ heavy: true }) / 60);
        return feel.emit(BY_EVENT[event.type]);
      }
      const far = listener && event.x !== undefined ? Math.hypot(event.x - listener.x, event.z - listener.z) : 0;
      if (event.type === 'boss-step' && far < 7) return feel.emit('stepNear');
      if (event.type === 'boss-strike' && STRIKES[event.moveId] && far < 16) return feel.emit(STRIKES[event.moveId]);
      return false;
    },
    // hits：twins.applyPlayerHit 的回傳；hitbox：原本的 player-hitbox 事件。
    landed(hits, hitbox = {}) {
      const real = hits.filter(h => h.damage > 0);
      if (!real.length) return;
      const crit = real.some(h => h.weak), last = Boolean(hitbox.last), skill = hitbox.move === 'skill';
      freeze = Math.max(freeze, hitStop({ crit, last, skill }) / 60);
      feel.landed({ crit, last, heavy: skill && last });
    },
    // 回傳 { camera, scale }：camera 是相機偏移，scale 是這一幀邏輯時間要乘的倍率（頓幀時為 0.05）。
    step(dt, hold = false) {
      freeze = Math.max(0, freeze - dt);
      return { camera: feel.step(dt, hold), scale: freeze > 0 ? 0.05 : 1 };
    },
    clear() { freeze = 0; feel.clear(); }
  };
}
