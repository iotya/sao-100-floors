// ai_assisted: true · ai_role: C 包測試 · human_curator: "@iotya" · human_reviewed: false
// 設計書 §4.3：三種走法照規則都走得通，一路狂奔會被圍攻。每種走法各一支策略腳本，跑完整片板原。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim, plan } from './creatures-support.mjs';
import { FIELD } from '../config/field-spec.js';

const { field } = plan(), EXIT = [0, 427], SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
// 窪心走法只踩規格原本的六座石島；石標旁加的避難石島不在這條路上
const BOWL = [[10, 270], [0, 296], [-12, 318], [-6, 356], [2, 378], [4, 412]];
const hurt = sim => sim.count('creature-attack', e => e.result === 'hit');
const report = [];
const note = (name, sim, extra = '') => report.push(`${name} ${sim.t.toFixed(0)} 秒 HP ${sim.combat.view().hp} 受擊 ${hurt(sim)} ${extra}`);
/** 往前看 n 公尺，路上有沒有木板。 */
const woodAhead = (sim, reach) => {
  const f = { x: -Math.sin(sim.player.yaw), z: -Math.cos(sim.player.yaw) };
  for (let d = 0.1; d <= reach; d += 0.2) if (field.plateAt(sim.player.x + f.x * d, sim.player.z + f.z * d)?.material === 'wood') return true;
  return false;
};

test('走法一：繞東緣石徑，木板缺口前停下來等鐘', () => {
  for (const seed of SEEDS) {
    const sim = createSim({ seed });
    const policy = s => {
      if (s.player.x < 40 && s.player.z > -300) return 'walk';       // 石階口附近沒有怪物
      const standing = field.plateAt(s.player.x, s.player.z)?.material === 'stone';
      return standing && woodAhead(s, 0.9) && s.bell.view().maskLeft < 3.2 ? 'still' : 'walk';
    };
    const ok = sim.walk([...FIELD.chain.line.slice(1), EXIT], 'walk', { policy, limit: 700 });
    note(`東緣等鐘 seed ${seed}`, sim, `等到 ${sim.count('bell-ring')} 響`);
    assert.ok(ok, `seed ${seed} 沒走到出口`);
    assert.equal(hurt(sim), 0, `seed ${seed} 受擊`);
    assert.ok(sim.t <= 360, `seed ${seed} 走了 ${sim.t.toFixed(0)} 秒`);
  }
});

test('走法二：窪心石島之間用輕步，避開巢板', () => {
  for (const seed of SEEDS) {
    const sim = createSim({ seed });
    const ok = sim.walk([...BOWL, EXIT], 'sneak');
    note(`窪心輕步 seed ${seed}`, sim);
    assert.ok(ok); assert.equal(hurt(sim), 0);
    assert.equal(sim.count('rapid-chirps', e => e.actor === 'player'), 0);
  }
});

test('走法三：木片敲響西側與東北的巢，把鼬拖去吃蟲，再直走', () => {
  let fed = 0, clean = 0;
  for (const seed of SEEDS) {
    const sim = createSim({ seed });
    const lure = (stand, nest, packId) => {
      assert.ok(sim.walk([stand], 'walk'));
      const from = { x: sim.player.x, y: sim.player.y + 1.5, z: sim.player.z }, to = field.byId(field.nestIds[nest]);
      const dx = to.x - from.x, dz = to.z - from.z, pack = sim.pack(packId);
      assert.ok(Math.hypot(dx, dz) <= 18, '巢在擲程外');
      // 等鼬群巡行到這一側再丟（最多等一分鐘）
      for (let i = 0; i < 3600 && Math.min(...pack.alive().map(m => Math.hypot(m.x - to.x, m.z - to.z))) > 18; i++) sim.frame(1 / 60);
      sim.chips.throwChip(from, Math.atan2(-dx, -dz), Math.hypot(dx, dz));
      for (let i = 0; i < 60 * 12 && pack.mode !== 'feast'; i++) sim.frame(1 / 60);
      fed += pack.mode === 'feast';
    };
    lure([-18, 339], 4, 'pack-a');
    lure([4, 352], 8, 'pack-b');
    // 牠們吃蟲的 5 秒不理別的聲音，前 4 秒用跑的；之後看牠們離多遠決定步法
    const pack = sim.pack('pack-b');
    const policy = s => (pack.mode === 'feast' && pack.t < 4 ? 'run' : Math.min(...pack.alive().map(m => Math.hypot(m.x - s.player.x, m.z - s.player.z))) < 27 ? 'sneak' : 'walk');
    const ok = sim.walk([[2, 378], [4, 412], EXIT], 'walk', { policy });
    note(`誘餌直走 seed ${seed}`, sim);
    assert.ok(ok, `seed ${seed} 沒走到出口`); clean += hurt(sim) === 0;
  }
  report.push(`誘餌直走合計：${clean}/${SEEDS.length} 次零受擊，引去吃蟲 ${fed} 次`);
  assert.ok(clean >= SEEDS.length - 2, `只有 ${clean} 次零受擊`);
  assert.ok(fed >= SEEDS.length, `只有 ${fed} 次把鼬引去吃蟲`);
});

// 主線要在三座石標各敲三片板；兩種步法走同一條路、停一樣久，差別只在腳步聲。
const SURVEY = FIELD.markers.map(([x, y]) => [x - 1.7, y]);
function survey(sim, mode, policy = null) {
  for (const stop of [...SURVEY, EXIT]) {
    if (!sim.walk([stop], mode, { policy, radius: 0.8, limit: 400 })) return false;
    if (stop !== EXIT) for (let i = 0; i < 60 * 4; i++) { sim.frame(1 / 60); policy?.(sim); }
  }
  return true;
}
// 量路四種走法靠巡行走到哪裡而定，seed 取多一點。
const WIDE = Array.from({ length: 24 }, (_, i) => i + 1), HUNDRED = Array.from({ length: 100 }, (_, i) => i + 1);
test('主線量路：輕步走完三座石標不受傷', () => {
  for (const seed of WIDE) {
    const sim = createSim({ seed });
    assert.ok(survey(sim, 'sneak')); assert.equal(hurt(sim), 0);
    note(`量路輕步 seed ${seed}`, sim);
  }
});

const packs = sim => ['pack-a', 'pack-b'].map(id => sim.pack(id));
const distTo = (sim, pack) => Math.min(...pack.alive().map(m => Math.hypot(m.x - sim.player.x, m.z - sim.player.z)));
const HUNTING = new Set(['alert', 'rush', 'search', 'engage']);
/** 每幀記下有沒有被衝過、鎖定、圍上。 */
function watch(sim) {
  const seen = { rushed: false, caught: false }, frame = sim.frame;
  sim.frame = (...args) => {
    const events = frame(...args);
    for (const p of packs(sim)) if (distTo(sim, p) < 45) { seen.rushed ||= p.mode === 'rush'; seen.caught ||= p.locked || p.mode === 'engage'; }
    return events;
  };
  return seen;
}

/**
 * 會用石板、站定、等鐘的人。wary：看到鼬在 27 m 內就先改輕步；否則要被追過一次才學會。
 * 聽到動靜 → 走到離最後一聲最遠、又不在牠們來路上的石板站定 → 牠們走遠 1 秒後再動；鐘響遮蔽時照走。
 */
function careful(sim, wary) {
  let calm = 9, learned = false, path = null;
  const { player } = sim, gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const offLine = (c, m, to) => {
    const dx = to.x - m.x, dz = to.z - m.z, t = Math.max(0, Math.min(1, ((c.x - m.x) * dx + (c.z - m.z) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(c.x - m.x - dx * t, c.z - m.z - dz * t);
  };
  const refuge = () => {
    const here = field.plateAt(player.x, player.z), last = sim.acoustics.last(12).filter(c => c.actor === 'player').at(-1);
    const hunters = packs(sim).filter(p => HUNTING.has(p.mode)).flatMap(p => p.alive());
    const starts = here?.material === 'stone' ? [here] : field.nearby(player.x, player.z, 9).filter(q => q.material === 'stone').sort((a, b) => gap(a, player) - gap(b, player));
    const from = new Map();
    let best = null, top = -Infinity;
    for (const start of starts) {
      if (from.has(start.id)) continue;
      from.set(start.id, null);
      const queue = [start], origin = here?.material === 'stone' && last ? last : start;
      for (let n = 0; queue.length && n < 90; n++) {
        const c = queue.shift();
        const score = (last ? 1.5 * Math.min(5.5, gap(c, origin)) + Math.min(6, ...hunters.map(m => offLine(c, m, last))) : 0) - gap(start, player) * 0.6;
        if (score > top) { top = score; best = c; }
        for (const [ax, az] of [[0.9, 0], [-0.9, 0], [0, 1.8], [0, -1.8]]) {
          const next = field.plateAt(c.x + ax, c.z + az);
          if (next?.material === 'stone' && !from.has(next.id)) { from.set(next.id, c); queue.push(next); }
        }
      }
    }
    const steps = [];
    for (let c = best; c; c = from.get(c.id)) steps.unshift(c);
    return steps;
  };
  const toward = (mode, p) => { const d = gap(p, player); sim.frame(1 / 60, mode, { x: (p.x - player.x) / d, z: (p.z - player.z) / d }); };
  for (const [x, y] of [...SURVEY, EXIT]) {
    const goal = { x, z: -y }, end = sim.t + 400;
    let tapped = 0;
    for (;;) {
      if (sim.combat.view().hp <= 0 || sim.t > end) return false;
      const hunted = packs(sim).some(p => HUNTING.has(p.mode) && distTo(sim, p) < 40), masked = sim.bell.view().maskLeft > (learned ? 3 : 0.3);
      if (hunted) { calm = 0; learned = true; } else if (packs(sim).every(p => distTo(sim, p) > 14)) calm += 1 / 60;
      if ((hunted || calm < 1) && !masked) {
        path ??= refuge();
        if (path[0] && gap(path[0], player) < 0.2) path.shift(); else if (path[0]) toward('walk', path[0]); else sim.frame(1 / 60);
        continue;
      }
      path = null;
      if (gap(goal, player) >= 0.8) toward(!masked && packs(sim).some(p => distTo(sim, p) < (learned ? 33 : wary ? 27 : 0)) ? 'sneak' : 'walk', goal);
      else if (x === EXIT[0] || (tapped += 1 / 60) > 4) break;
      else sim.frame(1 / 60);
    }
  }
  return true;
}

// lead 裁決（2026-12-22）採較寬鬆的甲群路線：100 個 seed 有 45% 被咬住、22% 死亡。門檻由一半改成 35%。
test('主線量路：一路普通步行、不理會動靜，三成五以上會被鼬鎖定或圍上', () => {
  let caught = 0;
  for (const seed of HUNDRED) {
    const sim = createSim({ seed }), seen = watch(sim);
    survey(sim, 'walk');
    caught += seen.caught;
    note(`量路步行 seed ${seed}`, sim, seen.caught ? '被咬住' : '沒被發現');
  }
  report.push(`量路步行合計：${caught}/${HUNDRED.length} 次被鎖定或圍上`);
  assert.ok(caught >= HUNDRED.length * 0.35, `只有 ${caught}/${HUNDRED.length}`);
});

test('主線量路：看到鼬先收步，被追就踏上石板站定、等牠們走或等鐘，脫得了身', () => {
  let alive = 0, rushed = 0;
  for (const seed of HUNDRED) {
    const sim = createSim({ seed }), seen = watch(sim), ok = careful(sim, true);
    alive += ok; rushed += seen.rushed;
    note(`量路會躲 seed ${seed}`, sim, seen.rushed ? '被衝過' : '');
  }
  report.push(`量路會躲合計：${alive}/${HUNDRED.length} 走完，其中 ${rushed} 次被衝過`);
  assert.ok(alive >= HUNDRED.length * 0.9, `只有 ${alive}/${HUNDRED.length} 走完`);
});

// 靠的是二番石標旁 (-20, 331) 那座石島；少了它，最近能站的石塊在 9.8 m 外，鼬 2.4 秒就到。
test('主線量路：被衝過一次才開始躲，也脫得了身', () => {
  let alive = 0;
  for (const seed of WIDE) alive += careful(createSim({ seed }), false);
  report.push(`量路後知後覺合計：${alive}/${WIDE.length} 走完`);
  assert.ok(alive >= WIDE.length * 0.9, `只有 ${alive}/${WIDE.length} 走完`);
});

test('反例：同一條量路一路狂奔，多數會死，或剩不到三成血', () => {
  let ruined = 0, dead = 0, owl = 0;
  for (const seed of WIDE) {
    const sim = createSim({ seed });
    survey(sim, 'run');
    const { hp, hpMax } = sim.combat.view();
    note(`狂奔 seed ${seed}`, sim, `剩 ${(hp / hpMax * 100).toFixed(0)}%`);
    ruined += hp < hpMax * 0.3; dead += hp <= 0;
    owl += sim.count('creature-attack', e => e.kind === 'owl' && e.result === 'hit') > 0;
    assert.ok(hurt(sim) > 0, `seed ${seed} 沒受擊`);
  }
  report.push(`狂奔合計：${dead}/${WIDE.length} 死亡，${ruined}/${WIDE.length} 剩不到三成；${owl} 次被鴞撲中`);
  assert.ok(ruined > WIDE.length / 2, `只有 ${ruined}/${WIDE.length}`);
  assert.ok(owl >= WIDE.length / 2);
});

test.after(() => console.log(report.join('\n')));
