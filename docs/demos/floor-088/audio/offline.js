// ai_assisted: true · ai_role: 合成音配方與播放 · human_curator: "@iotya" · human_reviewed: false
// 不靠瀏覽器把配方算成波形，給測試與頻譜檢查用。濾波係數照 Web Audio 規範的 BiquadFilterNode。
import { lengthOf } from './recipes.js';

/** 折線參數在 t 秒的值；數字直接回傳。段內走指數，跟 exponentialRampToValueAtTime 一致。 */
export function valueAt(param, t) {
  if (!Array.isArray(param)) return param;
  if (t <= param[0][0]) return param[0][1];
  for (let i = 1; i < param.length; i++) {
    const [t1, v1] = param[i], [t0, v0] = param[i - 1];
    if (t < t1) return v0 * (v1 / v0) ** ((t - t0) / (t1 - t0));
  }
  return param.at(-1)[1];
}
export function envelopeAt(l, t) {
  if (t < 0) return 0;
  if (t < l.a) return l.g * t / l.a;
  if (t < l.a + l.h) return l.g;
  const k = (t - l.a - l.h) / l.d;
  return k < 1 ? l.g * 0.001 ** k : 0;
}
function coefficients(type, f, q, rate) {
  const w = 2 * Math.PI * Math.min(f, rate * 0.49) / rate, c = Math.cos(w), s = Math.sin(w);
  const alpha = s / 2 / (type === 'bandpass' ? q : 10 ** (q / 20)), a0 = 1 + alpha;
  const b = type === 'lowpass' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : type === 'highpass' ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [alpha, 0, -alpha];
  return [b[0] / a0, b[1] / a0, b[2] / a0, -2 * c / a0, (1 - alpha) / a0];
}
const WAVES = {
  sine: p => Math.sin(p * 2 * Math.PI), square: p => (p % 1 < 0.5 ? 1 : -1),
  sawtooth: p => 2 * (p % 1) - 1, triangle: p => 1 - 4 * Math.abs((p + 0.25) % 1 - 0.5),
};

export function renderOffline(layers, { rate = 44100, rng }) {
  const out = new Float32Array(Math.ceil((lengthOf(layers) + 0.02) * rate));
  for (const l of layers) {
    const start = Math.round(l.at * rate), n = Math.min(out.length - start, Math.ceil((l.a + l.h + l.d) * rate));
    const memory = l.filters.map(() => [0, 0, 0, 0]);
    let phase = 0, coef = [];
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      let v = l.wave === 'noise' ? rng() * 2 - 1 : WAVES[l.wave](phase);
      if (l.wave !== 'noise') phase += valueAt(l.f, t) * (1 + (l.vib ? l.vib.depth * Math.sin(2 * Math.PI * l.vib.hz * t) : 0)) / rate;
      if (i % 32 === 0) coef = l.filters.map(f => coefficients(f.type, valueAt(f.f, t), f.q, rate));
      coef.forEach(([b0, b1, b2, a1, a2], k) => {
        const m = memory[k], y = b0 * v + b1 * m[0] + b2 * m[1] - a1 * m[2] - a2 * m[3];
        m[1] = m[0]; m[0] = v; m[3] = m[2]; m[2] = y; v = y;
      });
      const am = l.am ? 1 - l.am.depth / 2 + l.am.depth / 2 * Math.sin(2 * Math.PI * l.am.hz * t) : 1;
      out[start + i] += v * envelopeAt(l, t) * am;
    }
  }
  return out;
}
export const peakOf = samples => samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
