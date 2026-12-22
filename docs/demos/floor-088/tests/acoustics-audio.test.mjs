// ai_assisted: true · ai_role: C 包測試 · human_curator: "@iotya" · human_reviewed: false
// 聲音：契約 §6 的每個事件都有對應；每個配方都算得出波形、不破音；接線在最小的假 AudioContext 上走得通。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createCueMap, SILENT } from '../audio/cues.js';
import { renderOffline, peakOf, valueAt } from '../audio/offline.js';
import { lengthOf, latchLock, latchOpen, chirp } from '../audio/recipes.js';
import { createAudio, MAX_VOICES } from '../audio/index.js';
import { expandScores, trackFor } from '../audio/music.js';
import { windLevel } from '../audio/beds.js';
import { MOVES } from '../boss/moves.js';
import { createRng } from '../logic/rng.js';
import { FakeAudioContext } from './acoustics-fake-context.mjs';

const P = { x: 3, y: 12, z: -300 }, B = { ...P, id: 'a' };
const states = ['tuned', 'frost_muffled', 'detuned_sharp', 'detuned_flat', 'nest'];
const moves = [...Object.keys(MOVES), 'closed_guard'];
/** 契約 §6 的事件，每種至少一例；有分支的把分支列全。 */
const SAMPLES = [
  ...states.flatMap(state => ['player', 'mite', 'weasel', 'owl', 'chip', 'hammer'].map(actor => ({ type: 'chirp', actor, state, hz: 1318.5, loudness: 80, ...P }))),
  { type: 'chirp', actor: 'player', tap: true, state: 'tuned', hz: 4186, loudness: 30, ...P },
  ...['stone', 'wedged', 'rock', 'steel', 'wood'].map(ground => ({ type: 'footstep', ground, mode: 'run', ...P })), { type: 'chip-land', ...P }, { type: 'rapid-chirps', ...P },
  { type: 'bell-count', count: 66, total: 67, ...P }, { type: 'bell-ring', ...P }, { type: 'bell-mask-end' }, { type: 'wind-lull', on: true },
  ...['mite', 'weasel', 'owl'].flatMap(kind => ['alert', 'hurt', 'dead'].map(k => ({ type: `creature-${k}`, kind, ...B }))),
  ...[['mite', 'ankle_bite'], ['weasel', 'ankle_snap'], ['weasel', 'pounce'], ['owl', 'silent_swoop']].flatMap(([kind, moveId]) => [{ type: 'creature-telegraph', kind, moveId, seconds: 0.8, ...B }, { type: 'creature-attack', kind, moveId, result: 'hit', ...B }]),
  ...[1, 2, 3].map(n => ({ type: 'player-swing', n })), { type: 'player-skill' }, { type: 'player-hitbox' }, { type: 'player-hurt', damage: 900, result: 'hit' }, { type: 'player-hurt', damage: 90, result: 'guarded' },
  { type: 'player-parry' }, { type: 'player-guard' }, { type: 'player-sidestep' }, { type: 'player-evade' }, { type: 'player-potion' }, { type: 'player-crystal' }, { type: 'player-fell', how: 'hole' }, { type: 'player-dead' },
  { type: 'boss-start', ...P }, ...moves.map(moveId => ({ type: 'boss-telegraph', moveId, seconds: 1.2, tx: 5, tz: -610, ...B })), ...moves.map(moveId => ({ type: 'boss-strike', moveId, ...B })),
  { type: 'boss-step', ...B }, { type: 'boss-role', role: 'closed', ...B }, { type: 'boss-role', role: 'open', ...B }, { type: 'boss-exchange', begin: true, ...P }, { type: 'boss-exchange', end: true, ...P },
  { type: 'boss-lock', ...B }, { type: 'boss-enrage', on: true, ...B }, { type: 'boss-phase', n: 2, ...P }, { type: 'boss-pull', ...P }, { type: 'boss-tilt', deg: 8, seconds: 4, ...P }, { type: 'boss-rest', ...P },
  { type: 'board-break', cells: [1, 2, 3], ...P }, { type: 'rail-break', segments: [1], ...P }, { type: 'boss-defeated', ...P }, { type: 'boss-enrage', on: false, ...B },
];
const CONTRACT = 'chirp rapid-chirps bell-count bell-ring bell-mask-end wind-lull creature-alert creature-telegraph creature-attack creature-hurt creature-dead player-swing player-skill player-hitbox player-hurt player-parry player-guard player-fell player-dead boss-start boss-telegraph boss-strike boss-step boss-role boss-exchange boss-lock boss-enrage boss-phase boss-tilt board-break rail-break boss-defeated'.split(' ');
const describe = e => [e.type, e.kind, e.moveId, e.actor, e.state, e.role].filter(Boolean).join('/');

test('契約 §6 的事件全部有對應，安靜的都寫明理由', () => {
  const { types } = createCueMap({ rng: createRng(1) });
  for (const t of CONTRACT) assert.ok(types.includes(t) || SILENT[t], `${t} 沒有對應`);
  for (const t of CONTRACT) assert.ok(SAMPLES.some(e => e.type === t), `${t} 沒有測到`);
});

test('三包程式碼裡實際發出的事件，聲音層都認得', () => {
  const root = new URL('../', import.meta.url), { cuesFor, types } = createCueMap({ rng: createRng(1) }), found = new Set();
  for (const dir of ['acoustics', 'creatures', 'combat', 'boss']) for (const f of readdirSync(new URL(`${dir}/`, root)).filter(n => n.endsWith('.js'))) {
    const text = readFileSync(new URL(`${dir}/${f}`, root), 'utf8');
    for (const [, name] of text.matchAll(/(?:emit\(|\btype: )'((?:chirp|rapid|bell|creature|player|boss|board|rail|footstep|chip|wind)(?:-[a-z]+)*)'/g)) found.add(name);
  }
  assert.ok(found.size > 25, `只找到 ${found.size} 種事件，掃描方式可能失效`);
  for (const t of found) assert.ok(types.includes(t) || t in SILENT, `${t} 沒有對應`);
  assert.equal(cuesFor({ type: 'no-such-event' }), null);
  assert.deepEqual(cuesFor({ type: 'ui-open' }), []);
});

test('每個配方都算得出聲音：有限、聽得到、單獨不破音', () => {
  const rng = createRng(3), map = createCueMap({ rng });
  for (const e of SAMPLES) {
    const cues = map.cuesFor(e, { zone: 'temple' });
    const quiet = e.type in SILENT || e.result === 'guarded' || e.on === false;
    assert.equal(cues.length === 0, quiet || (e.type === 'boss-strike' && e.moveId === 'closed_guard'), describe(e));
    for (const c of cues) {
      const samples = renderOffline(c.layers, { rng }), peak = peakOf(samples) * c.gain;
      assert.ok(samples.every(Number.isFinite), `${describe(e)} 出現非數值`);
      assert.ok(peak > 0.02 && peak < 1.25, `${describe(e)} 峰值 ${peak.toFixed(3)}`);
      assert.ok(Math.abs(samples.at(-1)) < 0.01, `${describe(e)} 結尾有爆音`);
      assert.ok(lengthOf(c.layers) < 10, describe(e));
    }
  }
});

test('板鳴照設計書的形狀：上滑、板況與長度分得開', () => {
  const rng = createRng(4), of = state => chirp({ hz: 1000, state, body: 0, rng });
  const [tuned] = of('tuned'), base = tuned.f[0][1];
  assert.ok(Math.abs(valueAt(tuned.f, 0.04) / base - 1.33) < 1e-6 && Math.abs(valueAt(tuned.f, 0.12) / base - 1.2) < 1e-6);
  assert.ok(Math.abs(1200 * Math.log2(base / 1000)) <= 15);
  assert.equal(typeof of('frost_muffled')[0].f, 'number', '霜悶沒有上滑');
  assert.ok(peakOf(renderOffline(of('frost_muffled'), { rng })) < 0.65 * peakOf(renderOffline(of('tuned'), { rng })), '霜悶較小聲');
  assert.equal(of('detuned_flat')[0].d, 0.22);
  assert.equal(of('detuned_flat')[0].am.hz, 22);
  assert.ok(lengthOf(of('nest')) > 0.5);
});

test('鋼扣一長一短，優先於其他聲音，不被風鳴遮蔽', () => {
  const lock = lengthOf(latchLock()), open = lengthOf(latchOpen());
  assert.ok(lock <= 0.1, `鎖 ${lock}`); assert.ok(open > 0.38 && open > lock * 4, `開 ${open}`);
  const map = createCueMap({ rng: createRng(5) }), role = map.cuesFor({ type: 'boss-role', role: 'open', ...B })[0];
  assert.equal(role.bus, 'boss'); assert.ok(role.duck > 0);
  for (const e of SAMPLES.filter(s => s.type !== 'boss-role')) for (const c of map.cuesFor(e, { zone: 'temple' })) assert.ok(c.priority < role.priority, describe(e));
  for (const e of SAMPLES.filter(s => s.type.startsWith('creature-'))) for (const c of map.cuesFor(e)) assert.equal(c.bus, 'cue');
});

test('踏破的聲音從落點來；千門坂聽不到鐘；離板會再響一聲', () => {
  const map = createCueMap({ rng: createRng(6) });
  assert.deepEqual(map.cuesFor({ type: 'boss-telegraph', moveId: 'stomp_break', tx: 5, tz: -610, ...B })[0].pos, { x: 5, y: 12, z: -610 });
  assert.equal(map.cuesFor({ type: 'bell-ring', ...P }, { zone: 'gates' }).length, 0);
  const step = x => map.cuesFor({ type: 'chirp', actor: 'player', state: 'tuned', hz: 900, loudness: 60, x, y: 0, z: 0 });
  assert.equal(step(0).length, 1);
  const second = step(0.9);
  assert.equal(second.length, 2); assert.equal(second[0].pos.x, 0, '先前那片板的回音留在原地');
});

const loadScores = () => expandScores(Object.fromEntries([['field', 'field'], ['inner-stage', 'inner-stage']].map(([k, f]) => [k, JSON.parse(readFileSync(new URL(`../music/${f}.json`, import.meta.url)))])));
const HERE = { x: 0, y: 12, z: -300, yaw: 0.4 };

test('樂譜：旋律不進 880 Hz 以上，三個階段各有自己的速度與聲部', () => {
  const scores = loadScores();
  for (const s of Object.values(scores)) for (const v of s.voices) for (const id of v.sequence.filter(Boolean)) for (const [, midi] of s.patterns[id]) assert.ok(midi < 81, `${s.id} ${id}`);
  assert.deepEqual([1, 2, 3].map(n => scores[`stage-${n}`].bpm), [132, 138, 144]);
  const flute = n => scores[`stage-${n}`].voices.find(v => v.instrument === 'flute');
  assert.notDeepEqual(flute(1).sequence, flute(2).sequence);
  assert.equal(scores['stage-3'].voices.find(v => v.instrument === 'taiko').sequence.every(p => scores['stage-3'].patterns[p].length === 1), true);
  assert.equal(trackFor({ zone: 'gates', bossPhase: 0 }), null);
  assert.equal(trackFor({ zone: 'inner-stage', bossPhase: 2 }), 'stage-2');
});

test('假 AudioContext 上：手勢前不建立、全事件播得出來、發聲數有上限、提示音隨風鳴變小', () => {
  FakeAudioContext.made = 0;
  const errors = [], audio = createAudio({ AudioContextClass: FakeAudioContext, scores: loadScores(), onError: e => errors.push(e) });
  audio.handle(SAMPLES[0]); audio.update(0.016, { ...HERE, zone: 'field' });
  assert.equal(FakeAudioContext.made, 0);
  assert.equal(audio.unlock(), true); audio.unlock();
  assert.equal(FakeAudioContext.made, 1);
  const context = FakeAudioContext.last;
  for (const e of SAMPLES) { audio.handle(e); audio.update(0.016, { ...HERE, zone: 'inner-stage', bossPhase: 1 }); context.advance(0.016); assert.ok(audio.voices <= MAX_VOICES, `${audio.voices} 個聲音`); }
  assert.equal(audio.playing, 'stage-1');
  assert.deepEqual([...audio.unknown], []);
  audio.update(0.016, { ...HERE, zone: 'gates', windMask: 0.8 });
  const masked = context.targets.filter(v => Math.abs(v - (1 - 0.8 * 0.94)) < 1e-9);
  assert.equal(masked.length, 1, '提示音匯流排降到兩成五');
  assert.ok(windLevel('gates', 0.8) > 10 * windLevel('gates', 0.1), '風歇時風鳴退到幾乎聽不到');
  assert.equal(windLevel('slope-mouth', 0.8), 0);
  audio.setVolume('music', 0.5); audio.setMuted(true); assert.throws(() => audio.setVolume('bass', 1), RangeError);
  audio.dispose(); audio.handle(SAMPLES[0]); assert.equal(audio.unlock(), false);
  assert.deepEqual(errors, []);
});

test('滿額時鋼扣一定播得出來', () => {
  const audio = createAudio({ AudioContextClass: FakeAudioContext, scores: loadScores() });
  audio.unlock();
  for (let i = 0; i < 60; i++) audio.handle({ type: 'boss-defeated', ...P });
  assert.equal(audio.voices, MAX_VOICES);
  const before = FakeAudioContext.last.started;
  audio.handle({ type: 'creature-hurt', kind: 'mite', ...B });
  assert.equal(FakeAudioContext.last.started, before, '較不重要的聲音讓位');
  audio.handle({ type: 'boss-role', role: 'closed', ...B });
  assert.ok(FakeAudioContext.last.started > before);
});

test('沒有 Web Audio 時全部無作用', () => {
  const audio = createAudio({ AudioContextClass: undefined });
  assert.equal(audio.available, typeof globalThis.AudioContext === 'function');
  assert.equal(audio.unlock(), audio.available);
  for (const e of SAMPLES) audio.handle(e);
  audio.update(0.016, { ...HERE, zone: 'field' }); audio.setVolume('sfx', 0.4); audio.setMuted(false); audio.dispose();
});
