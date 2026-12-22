// ai_assisted: true · ai_role: 合成音配方與播放 · human_curator: "@iotya" · human_reviewed: false
// 把配方接成 Web Audio 節點。只碰傳進來的 context，所以測試可以給假的。
import { lengthOf } from './recipes.js';

const FLOOR = 0.001;

/** 兩秒的白雜訊，全部聲音共用；每層從隨機位置開始播，聽不出重複。 */
export function noiseBuffer(context, rng) {
  const n = Math.floor(context.sampleRate * 2), buffer = context.createBuffer(1, n, context.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = rng() * 2 - 1;
  return buffer;
}
function automate(param, value, t) {
  if (!Array.isArray(value)) { param.setValueAtTime(value, t); return; }
  param.setValueAtTime(value[0][1], t + value[0][0]);
  for (const [at, v] of value.slice(1)) param.exponentialRampToValueAtTime(v, t + at);
}
const first = v => (Array.isArray(v) ? v[0][1] : v);

function wobble(context, param, hz, amount, t, end) {
  const osc = context.createOscillator(), depth = context.createGain();
  osc.frequency.setValueAtTime(hz, t); depth.gain.setValueAtTime(amount, t);
  osc.connect(depth); depth.connect(param);
  osc.start(t); osc.stop(end);
  return osc;
}

/** 從 when 開始播一份配方，輸出接到 out。回傳 { end, stop(t) }。 */
export function playLayers(context, layers, out, when, { noise, rng }) {
  const sources = [];
  for (const l of layers) {
    const t = when + l.at, peak = t + l.a, hold = peak + l.h, end = hold + l.d;
    let source;
    if (l.wave === 'noise') {
      source = context.createBufferSource();
      source.buffer = noise; source.loop = true;
      source.start(t, rng() * 1.9);
    } else {
      source = context.createOscillator();
      source.type = l.wave;
      automate(source.frequency, l.f, t);
      if (l.vib) sources.push(wobble(context, source.frequency, l.vib.hz, first(l.f) * l.vib.depth, t, end));
      source.start(t);
    }
    source.stop(end + 0.01);
    sources.push(source);
    let node = source;
    for (const f of l.filters) {
      const b = context.createBiquadFilter();
      b.type = f.type; b.Q.setValueAtTime(f.q, t);
      automate(b.frequency, f.f, t);
      node.connect(b); node = b;
    }
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(l.g, peak);
    if (l.h) gain.gain.setValueAtTime(l.g, hold);
    gain.gain.exponentialRampToValueAtTime(l.g * FLOOR, end);
    node.connect(gain); node = gain;
    if (l.am) {
      const am = context.createGain();
      am.gain.setValueAtTime(1 - l.am.depth / 2, t);
      sources.push(wobble(context, am.gain, l.am.hz, l.am.depth / 2, t, end));
      node.connect(am); node = am;
    }
    node.connect(out);
  }
  return { end: when + lengthOf(layers), stop(t) { for (const s of sources) s.stop(t); } };
}

/** 有位置的聲音走 PannerNode。HRTF 才分得出前後；次要的聲音用便宜的算法。 */
export function createPanner(context, { pos, ref, rolloff, sharp }) {
  const p = context.createPanner();
  p.panningModel = sharp ? 'HRTF' : 'equalpower';
  p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = rolloff; p.maxDistance = 10000;
  place(p, pos, context.currentTime);
  return p;
}
export function place(node, { x, y, z }, t) {
  if (node.positionX) { node.positionX.setValueAtTime(x, t); node.positionY.setValueAtTime(y, t); node.positionZ.setValueAtTime(z, t); }
  else node.setPosition(x, y, z);
}
export function orient(listener, yaw, t) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  if (listener.forwardX) {
    listener.forwardX.setValueAtTime(fx, t); listener.forwardY.setValueAtTime(0, t); listener.forwardZ.setValueAtTime(fz, t);
    listener.upX.setValueAtTime(0, t); listener.upY.setValueAtTime(1, t); listener.upZ.setValueAtTime(0, t);
  } else listener.setOrientation(fx, 0, fz, 0, 1, 0);
}
/** 壓縮之後的最後一道保險：超過 ±1 之前就平滑地彎下來，不會削波。 */
export function softClip(context) {
  const n = 2049, curve = new Float32Array(n), shaper = context.createWaveShaper();
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); }
  shaper.curve = curve;
  return shaper;
}
