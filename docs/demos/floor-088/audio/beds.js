// ai_assisted: true · ai_role: 合成音配方與播放 · human_curator: "@iotya" · human_reviewed: false
// 一直響著的聲音：千門坂的風鳴、露天的微風、狂暴時關節鋼片的顫音。
import { createPanner, place } from './graph.js';

const OPEN_AIR = { gate: 0.035, slope: 0.035, temple: 0.045, stage: 0.07, steps: 0.07, field: 0.06, 'slope-mouth': 0.05, gates: 0, 'inner-stage': 0.06 };
/** 風鳴的目標音量：只在坂裡，依遮蔽係數。風歇時係數掉到 0.1，幾乎聽不到。 */
export const windLevel = (zone, mask) => (zone === 'gates' ? Math.max(0, Math.min(1, mask)) ** 1.4 * 0.95 : 0);

export function createBeds(context, { ambience, boss, noise, rng }) {
  const now = () => context.currentTime, all = [];
  const loop = () => { const s = context.createBufferSource(); s.buffer = noise; s.loop = true; s.start(now(), rng()); all.push(s); return s; };
  const gainOf = (v, out) => { const g = context.createGain(); g.gain.setValueAtTime(v, now()); g.connect(out); return g; };
  const filter = (type, f, q) => { const b = context.createBiquadFilter(); b.type = type; b.frequency.setValueAtTime(f, now()); b.Q.setValueAtTime(q, now()); return b; };

  // 風鳴：白雜訊過 90、180 Hz 兩個共振帶通
  const wind = gainOf(0, ambience), src = loop();
  const bands = [[90, 14, 5.2], [180, 16, 3.2]].map(([f, q, g]) => { const b = filter('bandpass', f, q); src.connect(b); b.connect(gainOf(g, wind)); return { b, f }; });
  const rush = filter('bandpass', 420, 0.8);
  src.connect(rush); rush.connect(gainOf(0.09, wind));
  // 露天：很薄的一層高處的風
  const air = gainOf(0, ambience), airSrc = loop(), thin = filter('bandpass', 380, 0.6);
  airSrc.connect(thin); thin.connect(air);

  const rattles = new Map();
  function rattle(id, pos) {
    const out = gainOf(0, boss), pan = createPanner(context, { pos, ref: 9, rolloff: 0.7, sharp: true }), mix = gainOf(1, pan);
    pan.connect(out);
    const am = context.createGain(), lfo = context.createOscillator(), depth = gainOf(0.45, am.gain);
    am.gain.setValueAtTime(0.55, now()); am.connect(mix);
    lfo.frequency.setValueAtTime(31, now()); lfo.connect(depth); lfo.start(now()); all.push(lfo);
    for (const f of [2870, 3015, 4310]) { const o = context.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(f, now()); o.connect(am); o.start(now()); all.push(o); }
    return { out, pan };
  }
  return {
    update(t, { zone, windMask, clock }) {
      // 0.1 Hz 的慢調變，加上不規則的陣風；陣風來時音高上揚
      const slow = Math.sin(clock * 0.1 * 2 * Math.PI), gust = Math.max(0, Math.sin(clock * 0.37) * Math.sin(clock * 0.143 + 1)) ** 1.5, bend = 1 + slow * 0.05 + gust * 0.22;
      for (const { b, f } of bands) b.frequency.setTargetAtTime(f * bend, t, 0.25);
      const level = windLevel(zone, windMask);
      wind.gain.setTargetAtTime(level * (0.8 + gust * 0.35), t, zone === 'gates' ? 0.5 : 0.08);      // 走出最後一門就停
      air.gain.setTargetAtTime((OPEN_AIR[zone] ?? 0.04) * (0.8 + slow * 0.2 + gust * 0.8), t, 0.6);
    },
    /** 狂暴的顫音跟著那一尊走。 */
    enrage(id, on, pos, t) {
      if (on && !rattles.has(id)) rattles.set(id, rattle(id, pos));
      rattles.get(id)?.out.gain.setTargetAtTime(on ? 0.05 : 0, t, on ? 0.3 : 0.15);
    },
    follow(id, pos, t) { const r = rattles.get(id); if (r) place(r.pan, pos, t); },
    calm(t) { for (const r of rattles.values()) r.out.gain.setTargetAtTime(0, t, 0.1); },
    stop() { for (const s of all) s.stop(); },
  };
}
