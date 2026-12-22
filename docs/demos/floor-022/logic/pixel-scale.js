// Dynamic resolution with a second opinion. The shared rule lowers the scale whenever frames are slow; a page the
// browser or a 30 Hz screen holds at ~33 fps is always "slow" and would sink to the floor for nothing. So every
// drop is a trial: if two steps down bring no faster frames, the scale goes back up and that pace is accepted.
import { DEFAULTS, createState, step } from '../../../shared/dynres/dynres.js';

export const SCALE = Object.freeze({ floor: 0.7, trial: 2, gain: 0.9, slack: 1.3, settle: 800 }); // settle: judge a step before the shared rule (1000 ms window) takes the next
const median = a => [...a].sort((p, q) => p - q)[a.length >> 1] ?? 0;

export function createPixelScale({ on = true, apply = () => {}, now = globalThis.performance?.now?.() ?? 0 } = {}) {
  const cfg = { ...DEFAULTS, floor: SCALE.floor }, state = createState(now, cfg);
  let recent = [], trial = null, accepted = 0; // recent: [time, ms]; trial: { from, pace, steps, since }; accepted: ms or 0
  const pace = () => median(recent.map(s => s[1]));
  const accept = ms => { accepted = ms; cfg.high = ms ? Math.max(DEFAULTS.high, ms * SCALE.slack) : DEFAULTS.high; };
  return {
    on,
    get scale() { return state.scale; },
    /** Frame time (ms) accepted as the pace of the browser or screen, 0 while none is. */
    get accepted() { return accepted; },
    sample(t, ms) {
      if (!on) return;
      if (ms > cfg.pause) { recent = []; if (trial) trial.since = t; step(state, t, ms, cfg); return; }
      recent.push([t, ms]); while (recent.length && t - recent[0][0] > cfg.window) recent.shift();
      if (accepted && recent.length > 20 && pace() < accepted * 0.8) { accept(0); state.samples.length = 0; state.since = t; } // frames come faster again: the usual rule returns
      if (trial && t - trial.since >= SCALE.settle && recent.length >= 10) {
        if (pace() < trial.pace * SCALE.gain) trial = null; // it helped: keep it
        else if (trial.steps >= SCALE.trial || state.scale <= cfg.floor) { accept(pace()); state.scale = trial.from; state.samples.length = 0; state.since = t; state.calm = null; trial = null; apply(state.scale); return; }
      }
      const before = state.scale, was = pace(); step(state, t, ms, cfg);
      if (state.scale < before) { if (!trial) trial = { from: before, pace: was, steps: 0 }; trial.steps++; trial.since = t; recent = []; apply(state.scale); return; }
      if (state.scale > before) { trial = null; apply(state.scale); }
    },
    /** After a pause, tab switch or loading. */
    reset(t) { recent = []; state.samples.length = 0; state.since = t; state.calm = null; if (trial) trial.since = t; },
  };
}
