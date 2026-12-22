// 動態解析度：沿用全塔共用的降升規則，外面再加一道「有沒有用」的檢查。
// 瀏覽器或 30 Hz 螢幕把畫面鎖在約 33 fps 時，降解析度不會變快；共用規則會一路降到底，白白變糊。
// 所以每次往下都當成試驗：連降兩級還是一樣慢，就回到試驗前的解析度，並接受這個步調。
import { DEFAULTS, createState, step } from '../../../shared/dynres/dynres.js';

export const RULE = Object.freeze({
  floor: 0.7,      // 解析度下限
  tries: 2,        // 降幾級還沒變快就放棄
  faster: 0.9,     // 每格時間要少到原本的 0.9 倍以下才算變快
  tolerate: 1.3,   // 接受某個步調後，慢到它的 1.3 倍才再試
  recover: 0.8,    // 快到它的 0.8 倍以下，表示鎖解除了，回到平常規則
  judge: 800,      // 降一級之後看多久再判斷（毫秒，要比共用規則的取樣窗短）
});
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;

export function createPixelScale({ on = true, apply = () => {}, now = 0 } = {}) {
  const cfg = { ...DEFAULTS, floor: RULE.floor }, state = createState(now, cfg);
  let frames = [], test = null, pace = 0;   // frames：[時刻, 毫秒]；test：{ from, was, tries, at }；pace：已接受的每格毫秒
  const typical = () => middle(frames.map((f) => f[1]));
  const accept = (ms) => { pace = ms; cfg.high = ms ? Math.max(DEFAULTS.high, ms * RULE.tolerate) : DEFAULTS.high; };
  const clear = (t) => { frames = []; state.samples.length = 0; state.since = t; state.calm = null; };
  return {
    on, get scale() { return state.scale; }, get pace() { return pace; },
    sample(t, ms) {
      if (!on) return;
      if (ms > cfg.pause) { frames = []; if (test) test.at = t; step(state, t, ms, cfg); return; }   // 卡一大下是載入或切分頁，不算慢
      frames.push([t, ms]); while (t - frames[0][0] > cfg.window) frames.shift();
      if (pace && frames.length > 20 && typical() < pace * RULE.recover) { accept(0); clear(t); return; }
      if (test && frames.length >= 10 && t - test.at >= RULE.judge) {
        const ms1 = typical();
        if (ms1 < test.was * RULE.faster) test = null;
        else if (test.tries >= RULE.tries || state.scale <= cfg.floor) { state.scale = test.from; test = null; accept(ms1); clear(t); apply(state.scale); return; }
      }
      const before = state.scale, was = typical(); step(state, t, ms, cfg);
      if (state.scale === before) return;
      if (state.scale < before) { test ??= { from: before, was, tries: 0 }; test.tries++; test.at = t; frames = []; } else test = null;
      apply(state.scale);
    },
    /** 暫停、開選單、切回分頁之後呼叫。 */
    reset(t) { clear(t); if (test) test.at = t; },
  };
}
