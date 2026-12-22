// ai_assisted: true · ai_role: C 包測試 · human_curator: "@iotya" · human_reviewed: false
// 同樣的聲音與站位，不論一幀多長，怪物的反應順序相同，時間差不超過 TOLERANCE。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from './creatures-support.mjs';
import { createRng } from '../logic/rng.js';

/** 一幀最長 0.05 秒：聲音晚一幀進來、狀態晚一個固定步轉換，再留一倍餘裕。 */
const TOLERANCE = 0.14;
/** 收隊回巡是看「走到了或走不動 1.2 秒」，差一步就晚一輪判斷；玩家此時已經脫身，放寬到 0.3 秒。 */
const LOOSE = { 'b → patrol': 0.3 };
const rng = createRng(4);
const CUTS = { '1/144': () => 1 / 144, '1/120': () => 1 / 120, '1/60': () => 1 / 60, '1/30': () => 1 / 30, '0.05': () => 0.05, 不規則: () => 0.004 + rng() * 0.046 };

/** script：[秒, 規格 x, 規格 y, 響度] 或 [秒, 'bell']。回傳每一次狀態變化與怪物事件的時間。 */
function run(cut, { at, end, script }) {
  const sim = createSim({ seed: 11, at }), log = [], state = {};
  sim.combat.receive = () => ({ result: 'hit', damage: 1 });
  sim.tracker.update = () => null;              // 只用劇本裡的聲音
  let next = 0;
  while (sim.t < end) {
    const dt = cut(), t = sim.t + dt;
    while (next < script.length && script[next][0] <= t + 1e-9) {
      const [, x, y, loudness] = script[next++];
      if (x === 'bell') { sim.bell.ring(); continue; }
      const plate = sim.field.nearby(x, -y, 5).filter(p => p.material === 'wood').sort((a, b) => Math.hypot(a.x - x, a.z + y) - Math.hypot(b.x - x, b.z + y))[0];
      sim.creatures.onChirp(sim.acoustics.step({ actor: 'chip', x: plate.x, z: plate.z, loudness, plate }));
    }
    for (const e of sim.frame(dt)) if (/^creature-|^rapid|^bell-(ring|mask)/.test(e.type)) log.push({ key: `${e.type} ${e.id ?? ''} ${e.moveId ?? ''}`, t: sim.t });
    const now = { b: sim.pack('pack-b').mode, owl: sim.view('owl').state, nest: sim.creatures.env.nests[8].state };
    for (const k of Object.keys(now)) if (now[k] !== state[k]) { state[k] = now[k]; log.push({ key: `${k} → ${now[k]}`, t: sim.t }); }
  }
  return log;
}
const byKey = log => { const out = {}; for (const e of log) (out[e.key] ??= []).push(e.t); return out; };

test('聽音、趕赴、搜索、引爆蟲巢、進食、連響、鴞、鐘：反應次數相同，時間差在容許內', () => {
  const script = [
    [1, 28, 366, 80], [2, 29, 368, 80], [14, 20, 352, 70],
    [32, 0, 405, 80], [32.3, 0, 407, 80], [32.6, 1, 409, 80], [32.9, 1, 411, 80],
    [46, 'bell'], [50, 28, 366, 80], [56, 28, 366, 80],
  ];
  const go = cut => byKey(run(cut, { at: [14, 262], end: 62, script })), base = go(CUTS['1/60']);
  for (const key of ['b → rush', 'b → search', 'b → feast', 'owl → stuck', 'nest → swarm', 'bell-mask-end  ']) assert.ok(base[key], `劇本沒走到 ${key}`);
  for (const [name, cut] of Object.entries(CUTS)) {
    const got = go(cut);
    assert.deepEqual(Object.keys(got).sort(), Object.keys(base).sort(), name);
    let worst = 0, n = 0;
    for (const key of Object.keys(base)) {
      assert.equal(got[key].length, base[key].length, `${name} ${key}`);
      got[key].forEach((t, i) => { const off = Math.abs(t - base[key][i]); n++; if (LOOSE[key]) assert.ok(off <= LOOSE[key], `${name} ${key} 差 ${off}`); else worst = Math.max(worst, off); });
    }
    console.log(`dt ${name}：${n} 個事件，最大時間差 ${worst.toFixed(3)} 秒`);
    assert.ok(worst <= TOLERANCE, `${name} 差 ${worst}`);
  }
});

test('交手：第一次出招的時間相同，30 秒內出招次數差不超過 1', () => {
  // 誰先上、用哪一招對幾公分的站位敏感，所以只比節奏。
  const script = [[1, 28, 366, 80], [2, 29, 368, 80]];
  const go = cut => run(cut, { at: [28, 366], end: 30, script }).filter(e => e.key.startsWith('creature-telegraph pack-b')).map(e => e.t), base = go(CUTS['1/60']);
  assert.ok(base.length >= 8);
  for (const [name, cut] of Object.entries(CUTS)) {
    const got = go(cut);
    assert.ok(Math.abs(got[0] - base[0]) <= TOLERANCE, `${name} 首次出招差 ${got[0] - base[0]}`);
    assert.ok(Math.abs(got.length - base.length) <= 1, `${name} 出招 ${got.length} 次，基準 ${base.length} 次`);
  }
});
