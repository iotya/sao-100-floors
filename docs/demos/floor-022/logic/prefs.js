// Preferences only; no progress is stored. One key, owned by this floor.
import { FLAGS } from './floor-data.js';
import { qualityOf } from './quality.js';
import { PERIODS } from './periods.js';

export const PREFS_KEY = 'f022.demo.prefs.v1';
export const DEFAULTS = Object.freeze({
  lang: 'zh', quality: 'standard', music: 0.5, ambience: 0.8, muted: false, timeMode: 'dawn', seatTime: true, scents: true,
  proposedSounds: FLAGS.proposedSounds, reduceFlicker: 'auto', sensitivity: 1,
});
const num = (v, d) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d), bool = (v, d) => (typeof v === 'boolean' ? v : d);

/** Any object in, a complete and valid preference set out. */
export function cleanPrefs(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}, d = DEFAULTS;
  return {
    lang: r.lang === 'en' ? 'en' : 'zh', quality: qualityOf(r.quality), music: num(r.music, d.music), ambience: num(r.ambience, d.ambience), muted: bool(r.muted, d.muted),
    timeMode: r.timeMode === 'real' || PERIODS.includes(r.timeMode) ? r.timeMode : d.timeMode, seatTime: bool(r.seatTime, d.seatTime), scents: bool(r.scents, d.scents),
    proposedSounds: bool(r.proposedSounds, d.proposedSounds), reduceFlicker: bool(r.reduceFlicker, d.reduceFlicker),
    sensitivity: typeof r.sensitivity === 'number' && r.sensitivity >= 0.3 && r.sensitivity <= 2.5 ? r.sensitivity : 1,
  };
}
/** storage: localStorage-like. Unreadable or blocked storage reports through onError and falls back to defaults. */
export function createPrefs(storage, onError = () => {}) {
  let value = cleanPrefs(null);
  try { value = cleanPrefs(JSON.parse(storage?.getItem(PREFS_KEY) ?? 'null')); } catch (e) { onError('prefs read', e); }
  return {
    get value() { return value; },
    set(patch) {
      value = cleanPrefs({ ...value, ...patch });
      try { storage?.setItem(PREFS_KEY, JSON.stringify(value)); } catch (e) { onError('prefs write', e); }
      return value;
    },
  };
}
