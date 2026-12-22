// ai_assisted: true · ai_role: C 包測試 · human_curator: "@iotya" · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createField } from '../logic/field.js';
import { createAcoustics, createStepTracker, uphillAt } from '../acoustics/chirp.js';
import { LOUDNESS, BAND_WIDTH, hearingRadius, noteHz } from '../acoustics/rules.js';
import { createBell } from '../acoustics/bell.js';
import { createChips, CHIP } from '../acoustics/chip.js';

const field = createField();
const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b} (±${eps})`);
const find = test => field.plates.find(p => p.material === 'wood' && test(p));
const ring = (ac, plate, loudness = 60, actor = 'player') => ac.step({ actor, x: plate.x, z: plate.z, loudness, plate });
/** 平地假板格：全部正音木板，用來測與地形無關的規則。 */
const flat = (state = 'tuned') => {
  const plateAt = (x, z) => ({ id: `${Math.floor(x / 0.9)}:${Math.floor(z / 1.8)}`, x, y: 0, z, material: 'wood', state, band: 0, cents: 0 });
  return { plateAt, nearby: () => [] };
};

test('聽覺半徑等於規格 hearing_radius 的五個範例，音高等於 pitch_bands', () => {
  const yaml = readFileSync(new URL('../../../../floors/floor-088/design-spec.yaml', import.meta.url), 'utf8');
  const loud = { 輕步: LOUDNESS.sneak, 步行: LOUDNESS.walk, 奔跑: LOUDNESS.run, 敲板: LOUDNESS.tap };
  const examples = [...yaml.matchAll(/action: "(.+?)", band: (\d+), radius_m: ([\d.]+)/g)];
  assert.equal(examples.length, 5);
  for (const [, action, band, radius] of examples) near(hearingRadius(loud[action], +band), +radius, 0.05);
  const notes = [...yaml.matchAll(/\{ band: (\d+), note: "\w+", hz: ([\d.]+) \}/g)];
  assert.equal(notes.length, 12);
  for (const [, band, hz] of notes) assert.equal(noteHz(+band), +hz);
});

test('板鳴的音高帶與標高相符；霜悶、走音、啞板、石板照板況處理', () => {
  const ac = createAcoustics({ field });
  for (const state of ['tuned', 'frost_muffled', 'detuned_sharp', 'detuned_flat', 'nest']) {
    const plate = find(p => p.state === state && p.band >= 2 && p.band <= 9), c = ring(ac, plate);
    assert.equal(c.band, Math.min(11, Math.floor(plate.y + 1e-6)));
    const shift = { detuned_sharp: 2, detuned_flat: -2 }[state] ?? 0;
    near(c.hz, noteHz(plate.band + shift) * 2 ** (plate.cents / 1200), 0.01);
    near(c.radius, hearingRadius(60, plate.band, state), 1e-9);
  }
  assert.equal(ring(ac, { ...find(p => p.state === 'tuned'), state: 'wedged' }), null);
  assert.equal(ring(ac, field.plates.find(p => p.material === 'stone')), null);
  assert.deepEqual(ac.update(0.016).filter(e => e.type === 'footstep').map(e => e.ground), ['wedged', 'stone']);
});

test('走音板把聽到的位置沿坡移兩帶：偏高往上、偏低往下，不離開板原', () => {
  const ac = createAcoustics({ field });
  let checked = 0;
  for (const id of field.detunedIds) {
    const plate = field.byId(id), c = ring(ac, plate), up = uphillAt(field, plate.x, plate.z);
    const dx = c.perceived.x - plate.x, dz = c.perceived.z - plate.z, along = dx * up.x + dz * up.z;
    assert.ok(field.plateAt(c.perceived.x, c.perceived.z), `${id} 移出板原`);
    assert.equal(Math.sign(along), plate.state === 'detuned_sharp' ? 1 : -1);
    if (Math.abs(Math.abs(along) - 2 * BAND_WIDTH) < 0.01) checked++;
    const there = field.plateAt(c.perceived.x, c.perceived.z);
    if (plate.state === 'detuned_sharp') assert.ok(there.y > plate.y);
  }
  assert.ok(checked >= 10, `只有 ${checked} 片位移滿 18 m`);
});

test('連響：2 秒 3 聲不算、4 聲算；太遠、太輕、鼬的腳步都不算', () => {
  const run = (gap, n, { spread = 0, loudness = 60, actor = 'player' } = {}) => {
    const ac = createAcoustics({ field: flat() });
    let rapid = 0;
    for (let i = 0; i < n; i++) {
      ac.step({ actor, x: i * spread, z: 0, loudness });
      for (let t = 0; t < gap - 1e-9; t += 0.01) rapid += ac.update(0.01).filter(e => e.type === 'rapid-chirps').length;
    }
    return rapid;
  };
  assert.equal(run(0.6, 3), 0);
  assert.equal(run(0.6, 4), 1);          // 0、0.6、1.2、1.8
  assert.equal(run(0.7, 12), 0);         // 走路的節奏永遠不成連響
  assert.equal(run(0.3, 4, { spread: 5 }), 0);
  assert.equal(run(0.3, 4, { loudness: 35 }), 0);
  assert.equal(run(0.3, 8, { actor: 'weasel' }), 0);
  assert.equal(run(1 / 3, 4, { actor: 'mite', loudness: 45 }), 1);
});

test('敲板不算踩踏：不進連響', () => {
  const ac = createAcoustics({ field: flat() }), plate = flat().plateAt(0, 0);
  for (let i = 0; i < 8; i++) { const c = ac.tap(plate); assert.equal(c.loudness, 30); assert.equal(c.rapid, false); assert.equal(ac.update(0.1).length, 0); }
});

test('換板才響：站著不響；走路任何方向都不成連響，跑步會', () => {
  const cross = (mode, speed, angle, dt = 1 / 60, seconds = 8) => {
    const tracker = createStepTracker(), ac = createAcoustics({ field: flat() }), out = { chirps: 0, rapid: 0 };
    let x = 0.1, z = 0.1;
    for (let t = 0; t < seconds; t += dt) {
      x += Math.cos(angle) * speed * dt; z += Math.sin(angle) * speed * dt;
      const loudness = tracker.update(flat().plateAt(x, z).id, mode, false, dt);
      if (loudness != null) { out.chirps++; ac.step({ actor: 'player', x, z, loudness }); }
      out.rapid += ac.update(dt).filter(e => e.type === 'rapid-chirps').length;
    }
    return out;
  };
  assert.equal(cross('still', 0, 0).chirps, 1);
  for (let a = 0; a < 6.28; a += 0.26) {
    assert.equal(cross('walk', 2.4, a).rapid, 0, `走路角度 ${a}`);
    assert.equal(cross('sneak', 1.2, a).rapid, 0);
    assert.ok(cross('run', 4.8, a).rapid >= 1, `跑步角度 ${a}`);
  }
});

test('側步落地響一聲 90；薄底靴墊 −15', () => {
  const tracker = createStepTracker();
  assert.equal(tracker.update('a', 'walk'), 60);
  for (const id of ['b', 'c', 'd']) assert.equal(tracker.update(id, 'sidestep'), null);
  assert.equal(tracker.update('d', 'walk'), 90);
  tracker.setSolePads(true);
  assert.equal(tracker.update('e', 'walk', false, 1), 45);
  assert.equal(tracker.update('e', 'walk', true), 75);
});

test('鐘：100 數、60 秒一響、遮蔽 8 秒，結果與 dt 切法無關（容許一幀）', () => {
  for (const dt of [1 / 144, 1 / 60, 1 / 30, 0.05]) {
    const bell = createBell(), at = {};
    let counts = 0;
    for (let t = dt; t < 128.8; t += dt) for (const e of bell.update(dt)) { if (e.type === 'bell-count') counts++; else (at[e.type] ??= []).push(t); assert.ok(Number.isFinite(e.x + e.y + e.z)); }
    near(at['bell-ring'][0], 60, dt + 1e-6); near(at['bell-ring'][1], 120, dt + 1e-6);
    near(at['bell-mask-end'][0], 68, 2 * dt); assert.equal(counts, 214);
  }
  const bell = createBell();
  bell.ring(); assert.equal(bell.view().masked, true);
  assert.equal(bell.update(0.016)[0].type, 'bell-ring');
});

test('木片：1.1 秒的拋物線，最遠 18 m，落點那片板以響度 70 響一聲', () => {
  const ac = createAcoustics({ field }), chips = createChips({ acoustics: ac, field });
  const from = { x: -10, y: 2.6, z: -345 }, shot = chips.aim(from, 1.2, 40), path = chips.path(shot);
  near(Math.hypot(shot.to.x - from.x, shot.to.z - from.z), CHIP.range, 1e-6);
  assert.ok(Math.max(...path.map(p => p.y)) > from.y + 0.5);
  near(path.at(-1).y, shot.to.y, 1e-6);
  const wood = field.plates.find(p => p.material === 'wood' && p.state === 'nest' && Math.hypot(p.x - from.x, p.z - from.z) < 17);
  const d = Math.hypot(wood.x - from.x, wood.z - from.z), yaw = Math.atan2(-(wood.x - from.x), -(wood.z - from.z));
  chips.throwChip(from, yaw, d);
  let t = 0, chirp = null;
  while (!chirp && t < 2) { t += 1 / 60; chirp = chips.update(1 / 60)[0]; }
  near(t, CHIP.flight, 1 / 60 + 1e-6);
  assert.equal(chirp.plateId, wood.id); assert.equal(chirp.loudness, 70); assert.equal(chirp.actor, 'chip');
});
