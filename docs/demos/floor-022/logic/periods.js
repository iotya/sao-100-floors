// The four times of day, defined by the sun's elevation on the reference date and solved with the shared sky.
import { jstToMs, sunState } from '../../../shared/sky/sky-core.js';

// 21 June: sunrise near 60 deg, sunset near 300 deg. 2023 because the moon is a thin crescent that has set
// by the night preset, so stars and windows are the only light, as environment.yaml:34 asks.
export const REFERENCE = { y: 2023, m: 6, d: 21 };
export const PERIODS = ['dawn', 'day', 'dusk', 'night'];
export const NIGHT_HOUR = 22.6;

export const msAt = hour => jstToMs(REFERENCE.y, REFERENCE.m, REFERENCE.d, 0, 0) + hour * 3600000;
export const sunAt = hour => { const s = sunState(msAt(hour)); return { az: s.az, el: s.el }; };

/** Hour in [a, b] when the sun passes elevation el (monotonic range). */
export function hourOfElevation(el, a, b) {
  const up = sunAt(b).el > sunAt(a).el;
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if ((sunAt(m).el < el) === up) a = m; else b = m; }
  return (a + b) / 2;
}
function noon() { let best = 12, e = -90; for (let h = 10.5; h < 13.5; h += 1 / 60) { const v = sunAt(h).el; if (v > e) { e = v; best = h; } } return best; }

export const PERIOD_HOURS = Object.freeze({ dawn: hourOfElevation(4, 3, 9), day: noon(), dusk: hourOfElevation(5, 14, 21), night: NIGHT_HOUR });

/** Which of the four a clock hour belongs to (music, smoke, window lights). */
export function periodOf(hour) {
  const h = ((hour % 24) + 24) % 24, el = sunAt(h).el;
  if (el < -5) return 'night';
  if (el > 14) return 'day';
  return h < 12 ? 'dawn' : 'dusk';
}
/** Smooth weights used for window lights and smoke: { dawn, day, dusk, night } summing to 1. */
export function periodWeights(hour) {
  const h = ((hour % 24) + 24) % 24, el = sunAt(h).el, s = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const night = 1 - s(-8, -1, el), day = s(10, 20, el), low = Math.max(0, 1 - night - day);
  return { night, day, dawn: h < 12 ? low : 0, dusk: h < 12 ? 0 : low };
}
