// ai_assisted: true · ai_role: 板音規則、鐘與木片的純邏輯 · human_curator: "@iotya" · human_reviewed: false
// 梵鐘：Demo 每 0.6 秒一數、一百數一響。每 interval 秒一響，響後 masking 秒內鼬與鴞伏低。純邏輯。
const EPS = 1e-6;

export function createBell({ interval = 60, masking = 8, countSeconds = 0.6, pos = { x: 26, y: 20, z: -184 } } = {}) {
  let t = 0, counted = 0, mask = 0;
  const pending = [];
  const at = type => ({ type, ...pos });

  function strike() {
    t = 0; counted = 0; mask = masking;
    pending.push({ ...at('bell-ring'), masking });
  }

  return {
    update(dt) {
      if (mask > 0) {
        mask -= dt;
        if (mask <= EPS) { mask = 0; pending.push(at('bell-mask-end')); }
      }
      t += dt;
      const count = Math.floor(t / countSeconds + EPS), last = Math.round(interval / countSeconds);
      while (counted < Math.min(count, last)) pending.push({ ...at('bell-count'), count: ++counted, total: last });
      if (t >= interval - EPS) { const over = t - interval; strike(); t = Math.max(0, over); mask -= t; }
      return pending.splice(0);
    },
    /** 立刻撞一響，從一重新數起。事件在下一次 update 送出。 */
    ring() { strike(); },
    view: () => ({ count: counted, toNext: Math.max(0, interval - t), masked: mask > 0, maskLeft: mask }),
  };
}
