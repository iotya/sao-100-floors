// The clock: four fixed periods, or the visitor's own time of day. Runs 60 times faster while seated.
import { PERIOD_HOURS, periodOf } from './periods.js';

export const FADE = 3;          // seconds for a change of period
export const SEAT_RATE = 60;    // one minute on the bench is one hour of sky
const wrap = h => ((h % 24) + 24) % 24;
/** Signed shortest way from a to b on a 24 h dial. */
export const shortWay = (a, b) => ((b - a + 36) % 24 + 24) % 24 - 12;
const ease = t => t * t * (3 - 2 * t);

/** now(): real time of day in hours. mode: a period name or 'real'. */
export function createClock({ mode = 'dawn', now = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; } } = {}) {
  let hour = mode === 'real' ? now() : PERIOD_HOURS[mode], glide = null, was = false;
  const target = () => (mode === 'real' ? now() : PERIOD_HOURS[mode]);
  const start = to => { glide = { from: hour, by: shortWay(hour, to), t: 0 }; };
  return {
    get hour() { return hour; }, get mode() { return mode; }, get period() { return periodOf(hour); },
    /** True while the light is on its way to another period. */
    get moving() { return glide !== null; },
    setMode(m) { mode = m; start(target()); },
    /** Jump without a fade (review handle). */
    jump(h) { hour = wrap(h); glide = null; },
    update(dt, { seated = false, flow = true } = {}) {
      const fast = seated && flow;
      if (glide) { glide.t = Math.min(1, glide.t + dt / FADE); hour = wrap(glide.from + glide.by * ease(glide.t)); if (glide.t >= 1) glide = null; }
      else if (fast) hour = wrap(hour + dt * SEAT_RATE / 3600);
      else if (mode === 'real') { if (was) start(now()); else hour = wrap(now()); }
      else hour = wrap(hour + dt / 3600); // after standing up the sky stays where it got to
      was = fast;
      return hour;
    },
  };
}
