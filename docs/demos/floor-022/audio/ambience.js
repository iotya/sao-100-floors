// The outdoor bed and its events. Noise loops follow the shared wind; birds, mallets, ripples and the far tower come at uneven intervals.
const LOOP = 6; // seconds of noise, long enough that no pattern is heard

/** Brownish or white noise that loops without a click. */
function noise(context, soft) {
  const n = Math.floor(context.sampleRate * LOOP), b = context.createBuffer(1, n, context.sampleRate), d = b.getChannelData(0), join = Math.floor(context.sampleRate * 0.4), raw = new Float32Array(n + join); let y = 0;
  for (let i = 0; i < n + join; i++) { const w = Math.random() * 2 - 1; y = soft ? (y + 0.045 * w) / 1.045 : w; raw[i] = soft ? y * 6 : w; }
  for (let i = 0; i < n; i++) { const k = i < join ? i / join : 1; d[i] = raw[i] * Math.sqrt(k) + (k < 1 ? raw[n + i] * Math.sqrt(1 - k) : 0); }
  return b;
}
const between = (a, b) => a + Math.random() * (b - a);

export function createAmbience(context, bank, { outdoor, near }) {
  const soft = noise(context, true), white = noise(context, false);
  /** A looping noise voice: filter, level, pan. */
  const voice = (buffer, type, hz, q, out, rate = 1) => {
    const s = context.createBufferSource(), f = context.createBiquadFilter(), g = context.createGain(), p = context.createStereoPanner(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate; f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0;
    s.connect(f).connect(g).connect(p).connect(out); s.start(0, Math.random() * LOOP); return { f: f.frequency, g: g.gain, p: p.pan };
  };
  const lake = voice(soft, 'lowpass', 600, 0.5, outdoor), lap = voice(white, 'bandpass', 900, 0.9, outdoor, 0.8), wind = voice(white, 'bandpass', 2200, 0.6, outdoor), body = voice(soft, 'bandpass', 420, 0.5, outdoor, 1.2);
  const brook = voice(white, 'bandpass', 1500, 0.8, outdoor, 0.9), gurgle = voice(soft, 'bandpass', 560, 1.6, outdoor, 1.6), hearth = voice(soft, 'lowpass', 340, 0.6, near, 0.9), tower = voice(soft, 'bandpass', 130, 2.2, outdoor, 0.6);
  const to = (p, v, s = 0.4) => p.setTargetAtTime(v, context.currentTime, s / 3);
  let clock = 0, swell = 0; const next = { bird: 2, ripple: 1.5, work: 4, tower: between(25, 60), crackle: 0 }, phrase = { left: 0, gap: 0 };

  function crackle(level, pan) { // a spit of burning wood: a few milliseconds of bright noise
    const s = context.createBufferSource(), f = context.createBiquadFilter(), g = context.createGain(), p = context.createStereoPanner(), t = context.currentTime, len = between(0.004, 0.022); s.buffer = white; f.type = 'bandpass'; f.frequency.value = between(1200, 5200); f.Q.value = 1.2; p.pan.value = pan;
    g.gain.setValueAtTime(level * between(0.15, 0.8), t); g.gain.exponentialRampToValueAtTime(0.0008, t + len + 0.02); s.connect(f).connect(g).connect(p).connect(near); s.start(t, Math.random() * (LOOP - 1), len + 0.03);
  }
  return {
    update(dt, L, play) {
      clock += dt; swell = 0.5 + 0.5 * Math.sin(clock * 0.9 + Math.sin(clock * 0.37) * 1.6); // waves arrive in uneven sets
      to(lake.g, L.lake * 0.30 * (0.7 + 0.3 * swell)); to(lake.f, L.lakeTone); to(lap.g, L.lake * L.lake * 0.05 * swell * swell); to(lap.f, 700 + 700 * swell);
      to(wind.g, L.wind * 0.085, 0.8); to(wind.f, L.windTone, 0.8); to(body.g, L.wind * 0.16, 0.8);
      to(brook.g, L.stream * 0.12); to(gurgle.g, L.stream * 0.34); for (const v of [brook, gurgle]) to(v.p, L.streamPan); to(gurgle.f, 500 + 160 * Math.sin(clock * 2.7) + 90 * Math.sin(clock * 6.1), 0.1);
      to(hearth.g, L.fire * 0.24); to(hearth.p, L.firePan);
      if (L.fire > 0.02 && clock > next.crackle) { crackle(L.fire * 0.5, L.firePan); next.crackle = clock + (Math.random() < 0.35 ? between(0.02, 0.09) : between(0.15, 1.1)); }
      if (L.lake > 0.08 && clock > next.ripple) { play('ripple', { level: L.lake * between(0.12, 0.26), pan: between(-0.6, 0.6), jitter: 0.18, to: 'outdoor' }); next.ripple = clock + between(1.6, 5.2) - L.gust * 0.8; }
      if (clock > next.bird) { // sparse; two or three answers now and then
        if (L.birds > 0.05) play(`bird_${1 + Math.floor(Math.random() * 3)}`, { level: between(0.02, 0.075) * (0.5 + 0.5 * L.birds), pan: between(-0.9, 0.9), jitter: 0.09, to: 'outdoor' });
        next.bird = clock + (Math.random() < 0.3 ? between(0.9, 2) : between(5, 15)) / Math.max(0.25, L.birds);
      }
      if (phrase.left > 0 && clock > phrase.gap) { play(`mallet_${1 + phrase.left % 3}`, { level: L.work * 0.6, pan: L.workPan, jitter: 0.03, to: 'outdoor' }); phrase.left--; phrase.gap = clock + 0.62 + between(-0.02, 0.02); } else if (clock > next.work) { if (L.work > 0.03) { phrase.left = 4 + Math.floor(Math.random() * 5); phrase.gap = clock; } next.work = clock + between(10, 22); }
      if (clock > next.tower) { // one low breath from the labyrinth side
        const t = context.currentTime, g = tower.g; g.cancelScheduledValues(t); g.setValueAtTime(0, t); g.linearRampToValueAtTime(0.32, t + 3.2); g.linearRampToValueAtTime(0.12, t + 4.6); g.linearRampToValueAtTime(0.24, t + 6); g.linearRampToValueAtTime(0, t + 10); tower.f.setTargetAtTime(between(105, 150), t, 2); next.tower = clock + between(90, 150);
      }
      to(tower.p, L.tower, 0.6);
    },
  };
}
