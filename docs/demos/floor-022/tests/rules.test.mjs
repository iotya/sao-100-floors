// Wind, time, zones, music choice, captions, preferences, sound levels.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readRoot } from './three-loader.mjs';
import { WIND_MAX, WIND_MIN, windAt } from '../logic/wind.js';
import { PERIODS, PERIOD_HOURS, periodOf, periodWeights, sunAt } from '../logic/periods.js';
import { createClock, shortWay } from '../logic/clock.js';
import { trackFor, zoneAt } from '../logic/zones.js';
import { DEFAULTS, PREFS_KEY, cleanPrefs, createPrefs } from '../logic/prefs.js';
import { createScents } from '../ui/hud.js';
import { levelsAt, panOf } from '../audio/mix.js';
import { CABINS } from '../logic/floor-data.js';

test('wind stays inside the floor spec and does rise and fall', () => {
  const [, a, b] = readRoot('floors/floor-022/environment.yaml').match(/speed_m_s_range: \[([\d.]+), ([\d.]+)\]/); assert.deepEqual([WIND_MIN, WIND_MAX], [+a, +b]);
  let lo = 9, hi = 0, jump = 0, last = windAt(0); for (let t = 0; t < 3600; t += 0.1) { const v = windAt(t); assert.ok(v >= 1.5 && v <= 4.2, `${v} at ${t}`); lo = Math.min(lo, v); hi = Math.max(hi, v); jump = Math.max(jump, Math.abs(v - last)); last = v; } assert.ok(lo < 1.7 && hi > 3.9, `${lo} ${hi}`); assert.ok(jump < 0.25, `jump ${jump}`);
});
test('the four periods are defined by the sun', () => {
  const el = p => sunAt(PERIOD_HOURS[p]).el; assert.ok(Math.abs(el('dawn') - 4) < 0.05 && Math.abs(el('dusk') - 5) < 0.05 && el('night') <= -18 && el('day') > 70);
  for (const p of PERIODS) { assert.equal(periodOf(PERIOD_HOURS[p]), p); assert.ok(periodWeights(PERIOD_HOURS[p])[p] > 0.6, p); }
  for (let h = 0; h < 24; h += 0.1) assert.ok(Math.abs(Object.values(periodWeights(h)).reduce((a, b) => a + b) - 1) < 1e-9);
});
test('the clock fades between periods, runs fast while seated, then holds', () => {
  const c = createClock({ mode: 'dawn' }), run = (s, o) => { for (let i = 0; i < s * 60; i++) c.update(1 / 60, o); };
  run(60, { seated: true }); assert.ok(Math.abs(c.hour - PERIOD_HOURS.dawn - 1) < 0.01, `an hour a minute, got ${c.hour}`); const h = c.hour; run(60, { seated: false }); assert.ok(c.hour - h < 0.02); run(10, { seated: true, flow: false }); assert.ok(c.hour - h < 0.021);
  c.setMode('dusk'); assert.ok(c.moving); let last = c.hour; for (let i = 0; i < 181; i++) { c.update(1 / 60); assert.ok(Math.abs(shortWay(last, c.hour)) < 0.12); last = c.hour; } assert.equal(c.moving, false); assert.ok(Math.abs(c.hour - PERIOD_HOURS.dusk) < 0.01);
  const r = createClock({ mode: 'real', now: () => 14.5 }); r.update(1 / 60); assert.equal(r.hour, 14.5); assert.equal(shortWay(23, 1), 2); assert.equal(shortWay(1, 23), -2);
});
test('zones choose the score', () => {
  assert.equal(zoneAt(-86, -36), 'cabins'); assert.equal(zoneAt(-20, 24, 'deck'), 'cabins'); assert.equal(zoneAt(13, 66, 'pierEnd'), 'lake'); assert.equal(zoneAt(56, 5, 'boardwalk'), 'lake'); assert.equal(zoneAt(-70, 88), 'lake'); assert.equal(zoneAt(42, -102), 'forest'); assert.equal(zoneAt(-32, -104), 'forest'); assert.equal(zoneAt(-46, 26), 'indoor');
  assert.deepEqual(['day', 'dusk', 'dawn', 'night'].map(p => trackFor('cabins', p)), ['town', 'town', 'town_quiet', 'town_quiet']); assert.deepEqual(['day', 'dusk', 'dawn', 'night'].map(p => trackFor('lake', p)), ['field', 'field', 'field_night', 'field_night']); for (const p of PERIODS) assert.equal(trackFor('indoor', p), 'town_quiet');
});
test('each scent line shows once for five seconds', () => {
  const s = createScents(), run = (sec, zone, on = true) => { let shown = 0; for (let i = 0; i < sec * 60; i++) if (s.update(1 / 60, zone, on)) shown++; return shown / 60; };
  assert.ok(Math.abs(run(20, 'cabins') - 5) < 0.1); assert.equal(run(20, 'cabins'), 0); assert.equal(run(1, 'forest'), 0); assert.ok(run(20, 'lake') > 4.8); assert.equal(run(20, 'forest', false), 0); assert.ok(run(20, 'forest') > 4.8); assert.equal(run(20, 'indoor'), 0);
});
test('window light: nine houses at night, five at dusk', () => { assert.equal(CABINS.filter(c => c.lit.includes('night')).length, 9); assert.equal(CABINS.filter(c => c.lit.includes('dusk')).length, 5); assert.ok(CABINS.filter(c => c.smoke.includes('dawn')).length >= 3); });
test('preferences survive bad data and blocked storage', () => {
  assert.equal(PREFS_KEY, 'f022.demo.prefs.v1'); assert.deepEqual(cleanPrefs(null), { ...DEFAULTS }); assert.deepEqual(cleanPrefs({ music: 7, lang: 'xx', quality: 'ultra', timeMode: 'noon', sensitivity: -1, junk: 1 }), { ...DEFAULTS });
  const m = new Map(), store = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; createPrefs(store).set({ lang: 'en', music: 0.2 }); assert.deepEqual([...m.keys()], [PREFS_KEY]); assert.equal(createPrefs(store).value.lang, 'en');
  const seen = [], bad = createPrefs({ getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } }, w => seen.push(w)); bad.set({ muted: true }); assert.equal(bad.value.muted, true); assert.deepEqual(seen, ['prefs read', 'prefs write']);
});
test('sound levels follow place, wind and period', () => {
  const at = (x, y, zone, p = 'day', more = {}) => levelsAt({ x, y, bearing: 0, zone, t: 5, weights: periodWeights(PERIOD_HOURS[p]), ...more });
  assert.ok(at(13, 66, 'lake').lake > 0.7); assert.ok(at(-86, -36, 'cabins').lake < 0.05); assert.ok(at(90, -80, 'forest').stream > 0.5); assert.equal(at(90, -80, 'forest', 'day', { proposed: false }).stream, 0); assert.equal(at(-46, 26, 'indoor', 'dusk', { proposed: false }).fire, 0); assert.ok(at(-46, 26, 'indoor', 'dusk').fire > 0.3);
  assert.ok(at(0, 0, 'cabins', 'night').birds < 0.01); assert.ok(at(-90, -36, 'cabins', 'day').work > 0.2); assert.ok(at(-90, -36, 'cabins', 'night').work < 0.01); assert.equal(at(-46, 26, 'indoor').outdoorCut, 900); assert.ok(at(40, -80, 'forest').outdoorCut <= 6000);
  assert.ok(panOf({ x: 0, y: 0, bearing: 0 }, 10, 0) > 0.5 && panOf({ x: 0, y: 0, bearing: 0 }, -10, 0) < -0.5);
  for (let t = 0; t < 60; t += 3) for (const v of Object.values(levelsAt({ x: 3, y: 4, bearing: 20, zone: 'cabins', t, weights: periodWeights(t / 3) }))) assert.ok(typeof v === 'boolean' || Number.isFinite(v));
});
