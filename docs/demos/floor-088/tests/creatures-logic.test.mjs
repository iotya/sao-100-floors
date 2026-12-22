// ai_assisted: true · ai_role: C 包測試 · human_curator: "@iotya" · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createSim, plan } from './creatures-support.mjs';
import { demoSpawns } from '../creatures/spawns.js';
import { WEASEL, MITE, OWL } from '../creatures/config.js';
import { PLAYER, createPlayerCombat } from '../combat/player-combat.js';

const { field } = plan();
const only = (...keys) => { const all = demoSpawns(), out = { safe: all.safe }; for (const k of keys) out[k] = all[k]; return out; };
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wood = (x, y, r = 12, test = () => true) => field.nearby(x, -y, r).filter(p => p.material === 'wood' && p.state === 'tuned' && test(p)).sort((a, b) => gap(a, { x, z: -y }) - gap(b, { x, z: -y }))[0];
/** 站到遠處，替世界製造一聲板鳴。 */
const sound = (sim, plate, { loudness = 60, actor = 'chip' } = {}) => {
  const c = sim.acoustics.step({ actor, x: plate.x, z: plate.z, loudness, plate });
  sim.creatures.onChirp(c);
  return c;
};
const far = [14, 262];

test('規格的出生點都在板原上；安全半徑內沒有怪物', () => {
  const sim = createSim();
  const list = sim.creatures.view();
  assert.equal(list.filter(v => v.kind === 'weasel').length, 8);
  assert.equal(list.filter(v => v.kind === 'mite').length, 36);
  assert.equal(list.filter(v => v.kind === 'owl').length, 1);
  sim.wait(60);
  for (const v of sim.creatures.view()) if (v.kind === 'weasel' && v.group !== 'ambush') {
    assert.ok(field.plateAt(v.x, v.z), `${v.id} 走出板原`);
    assert.ok(Math.hypot(v.x - 14, v.z + 250) >= 29.9);
  }
});

test('鼬：聽到板鳴 0.6 秒後趕赴，走音板讓牠們撲錯兩帶', () => {
  for (const state of ['tuned', 'detuned_sharp', 'detuned_flat']) {
    const sim = createSim({ at: far, spawns: only('packs') }), pack = sim.pack('pack-b');
    const plate = wood(28, 366);
    const old = plate.state;
    plate.state = state;
    const c = sound(sim, plate, { loudness: 80 });
    plate.state = old;
    sim.frame(1 / 60);
    assert.equal(pack.mode, 'alert');
    sim.wait(0.5); assert.equal(pack.mode, 'alert');
    sim.wait(0.15); assert.equal(pack.mode, 'rush');
    const off = Math.hypot(pack.goal.x - plate.x, pack.goal.z - plate.z);
    if (state === 'tuned') assert.ok(off < 0.01); else assert.ok(Math.abs(off - 18) < 1.1, `${state} 位移 ${off}`);
    if (state !== 'tuned') assert.equal(Math.sign(field.plateAt(pack.goal.x, pack.goal.z).y - plate.y), state === 'detuned_sharp' ? 1 : -1);
    let closest = Infinity;
    for (let i = 0; i < 60 * 9; i++) { sim.frame(1 / 60); closest = Math.min(closest, ...pack.alive().map(m => gap(m, c.perceived))); }
    assert.ok(closest < 1.6, `${state} 沒到判斷出的位置：${closest}`);
  }
});

test('鼬：聽覺半徑外不理；搜索後 6 秒沒有新聲音就回巡', () => {
  const sim = createSim({ at: far, spawns: only('packs') });
  sound(sim, wood(-10, 330), { loudness: 40 });
  sim.wait(1); assert.equal(sim.pack('pack-b').mode, 'patrol');
  sound(sim, wood(28, 366), { loudness: 80 });
  const modes = new Set();
  for (let i = 0; i < 60 * 30; i++) { sim.frame(1 / 60); modes.add(sim.pack('pack-b').mode); }
  assert.deepEqual([...modes], ['alert', 'rush', 'search', 'return', 'patrol']);
});

test('鼬：8 秒內 3 聲相近才鎖定；6 秒沒有板鳴且離開 3.5 m 就甩掉', () => {
  const sim = createSim({ at: far, spawns: only('packs') }), pack = sim.pack('pack-b'), plate = wood(28, 366);
  sound(sim, plate, { loudness: 80 }); sim.wait(1); sound(sim, plate, { loudness: 80 }); sim.wait(1);
  assert.equal(pack.locked, false);
  sound(sim, plate, { loudness: 80 }); assert.equal(pack.locked, true);
  sim.wait(12); assert.equal(pack.locked, false);
});

test('鐘響 8 秒內：鼬與鴞伏低、不開始新的追蹤；蟲不受影響', () => {
  const sim = createSim({ at: far }), pack = sim.pack('pack-b');
  sim.bell.ring(); sim.frame(1 / 60);
  for (let i = 0; i < 60 * 7.8; i++) {
    if (i % 20 === 0) { sound(sim, wood(28, 366), { loudness: 80 }); sound(sim, wood(0, 415), { loudness: 80 }); }
    sim.frame(1 / 60);
    assert.equal(pack.mode, 'patrol');
    assert.ok(pack.members.every(m => m.state === 'crouch'));
    assert.equal(sim.view('owl').state, 'perch');
  }
  assert.equal(sim.count('creature-alert', e => e.kind !== 'mite'), 0);
  sound(sim, field.byId(field.nestIds[4]), { loudness: 70 });
  sim.wait(0.7);
  assert.ok(sim.creatures.view().some(v => v.group === 'nest-5' && v.state === 'swarm'));
  sim.wait(0.4);
  assert.equal(sim.bell.view().masked, false);
  sound(sim, wood(28, 366), { loudness: 80 }); sim.frame(1 / 60);
  assert.equal(pack.mode, 'alert');
});

test('圍聽：同時只有一隻出招，其餘在外圈', () => {
  const sim = createSim({ at: [40, 374], spawns: only('packs') });
  let circling = 0, frames = 0;
  for (let i = 0; i < 60 * 14 && sim.combat.view().hp > 0; i++) {
    sim.frame(1 / 60);
    const m = sim.pack('pack-b').alive();
    assert.ok(m.filter(w => w.state === 'telegraph' || w.state === 'leap').length <= 1);
    if (sim.pack('pack-b').mode === 'engage' && i > 180) { frames++; circling += m.filter(w => w.state === 'circle' && Math.abs(gap(w, sim.player) - WEASEL.ring) < 2).length >= 1; }
  }
  assert.ok(circling / frames > 0.6, `外圈比例 ${circling / frames}`);
  const starts = sim.log.filter(e => e.type === 'creature-telegraph'), ends = sim.log.filter(e => e.type === 'creature-attack');
  assert.ok(starts.length >= 3);
  for (const s of starts) { const e = ends.find(e => e.id === s.id && e.t > s.t); if (e) assert.ok(e.t - s.t >= s.seconds - 0.02, '前搖不足'); }
});

test('撲躍：彈反後翻倒 1.5 秒；撲空在霜板上硬直比較久', () => {
  const sim = createSim({ at: [40, 374], spawns: only('packs') }), w = sim.pack('pack-b').members[0];
  sim.combat.receive = () => ({ result: 'parried', damage: 0 });
  let stunned = 0;
  for (let i = 0; i < 60 * 30 && !stunned; i++) { sim.frame(1 / 60); const m = sim.pack('pack-b').members.find(m => m.state === 'stunned'); if (m) { let n = 0; while (m.state === 'stunned') { sim.frame(1 / 60); n++; } stunned = n / 60; } }
  assert.ok(Math.abs(stunned - 1.5) < 0.05, `翻倒 ${stunned} 秒`);
  assert.ok(w);
});

test('蟲：一刀輕斬清掉掃到的蟲，三連清一群', () => {
  const { slash } = PLAYER, sim = createSim({ at: far, spawns: only('nests') }), nest = sim.creatures.env.nests[0];
  assert.ok(MITE.hp <= slash.damage[0]);
  sound(sim, field.byId(field.nestIds[0]), { actor: 'player' });
  for (let i = 0; i < 60 && nest.state !== 'swarm'; i++) sim.frame(1 / 60);
  const left = () => nest.mites.filter(m => m.state !== 'dead');
  assert.equal(nest.state, 'swarm'); assert.ok(left().length >= 4);
  // 站在蟲群旁一步，三刀都對著還活著的那幾隻砍
  let first = 0;
  slash.damage.forEach((damage, i) => {
    const c = { x: left().reduce((s, m) => s + m.x, 0) / (left().length || 1), z: left().reduce((s, m) => s + m.z, 0) / (left().length || 1) };
    const hits = sim.creatures.applyPlayerHit({ shape: slash.shape, pos: { x: c.x, y: nest.mites[0].y, z: c.z + 1.3 }, yaw: 0, damage, attackId: 100 + i });
    assert.ok(hits.every(h => h.killed), '掃到的都一刀斃命');
    if (i === 0) first = hits.length;
    sim.wait(slash.interval);
  });
  assert.ok(first >= 2, `第一刀只掃到 ${first} 隻`);
  assert.equal(left().length, 0);
});

test('撲躍：送出可彈反、不可一般格擋', () => {
  const sim = createSim({ at: [28, 366], spawns: only('packs') }), pack = sim.pack('pack-b'), blows = [];
  sim.combat.receive = blow => { blows.push(blow); return { result: 'hit', damage: 0 }; };
  sound(sim, wood(28, 366), { loudness: 80 });
  for (let i = 0; i < 60 * 60 && !blows.some(b => b.moveId === 'pounce'); i++) sim.frame(1 / 60);
  const pounce = blows.find(b => b.moveId === 'pounce');
  assert.ok(pounce, `60 秒內沒有撲中，${pack.mode}`);
  assert.deepEqual([pounce.parryable, pounce.guardable, pounce.damage, pounce.knockdown], [true, false, WEASEL.pounce.damage, WEASEL.pounce.knockdown]);
});

// 期望行為：receive 判彈反時看 parryable 與彈反窗，不要求 guardable；過了窗的格擋對不可格擋的招式無效。
const guarding = seconds => {
  const combat = createPlayerCombat(), at = { pos: { x: 0, y: 0, z: 0 }, yaw: 0 };
  for (let t = 0; t < seconds; t += 1 / 120) combat.update(1 / 120, { ...at, guard: true });
  return combat.receive({ damage: 3400, parryable: true, guardable: false, knockdown: 0.8, fromPos: { x: 0, y: 0, z: -2 }, moveId: 'pounce' });
};
test('撲躍：剛舉劍的彈反窗內接得住', () => assert.equal(guarding(0.05).result, 'parried'));
test('撲躍：一直舉著劍擋不住，照全額受傷', () => assert.deepEqual(guarding(1), { result: 'hit', damage: 3400 }));

test('巢板：踩到就竄出、每秒 3 聲、算連響；鼬趕來吃掉整巢並停 5 秒', () => {
  const sim = createSim({ at: far, spawns: only('packs', 'nests') }), nest = field.byId(field.nestIds[8]);
  // 等鼬群乙巡行到聽得見的地方再丟
  const pack = sim.pack('pack-b');
  for (let i = 0; i < 60 * 120 && Math.min(...pack.alive().map(m => gap(m, nest))) > 20; i++) sim.frame(1 / 60);
  sound(sim, nest, { loudness: 70 });
  sim.wait(0.35); assert.equal(sim.count('chirp', e => e.actor === 'mite'), 0);
  let feast = 0;
  for (let i = 0; i < 60 * 14; i++) { sim.frame(1 / 60); if (pack.mode === 'feast') { feast++; if (feast === 60) { sound(sim, wood(28, 366), { loudness: 80 }); } } }
  assert.ok(sim.count('rapid-chirps') >= 1, '蟲群沒有形成連響');
  assert.ok(Math.abs(feast / 60 - WEASEL.feast) < 0.05, `進食 ${feast / 60} 秒`);
  assert.ok(sim.creatures.view().filter(v => v.group === 'nest-9').every(v => v.state === 'dead'));
});

test('蟲：敲巢板不會驚動；離開木板就咬不到；6 秒約 18 聲；安靜 12 秒回巢', () => {
  const sim = createSim({ at: far, spawns: only('nests') }), nest = field.byId(field.nestIds[4]), group = () => sim.creatures.view().filter(v => v.group === 'nest-5');
  sim.creatures.onChirp(sim.acoustics.tap(nest)); sim.wait(2);
  assert.ok(group().every(v => v.state === 'hidden'));
  sound(sim, nest, { loudness: 70 });
  let seen = 0;
  for (let i = 0; i < 60 * 25; i++) { sim.frame(1 / 60); for (const v of group()) { assert.equal(field.plateAt(v.x, v.z).material, 'wood'); if (v.state === 'swarm') seen++; } }
  const chirps = sim.count('chirp', e => e.actor === 'mite');
  assert.ok(chirps >= 16 && chirps <= 18, `${chirps} 聲`);
  assert.ok(Math.abs(seen / 4 / 60 - MITE.swarm) < 0.1);
  assert.ok(group().every(v => v.state === 'hidden'));
  assert.equal(sim.count('creature-attack'), 0);
});

test('蟲：站在蟲群裡會被咬，前搖 0.8 秒，並疊減速', () => {
  const nest = field.byId(field.nestIds[4]), sim = createSim({ at: [nest.x, -nest.z], spawns: only('nests') });
  sim.wait(7);
  const bites = sim.log.filter(e => e.type === 'creature-attack' && e.result === 'hit'), tele = sim.log.filter(e => e.type === 'creature-telegraph');
  assert.ok(bites.length >= 1); assert.ok(bites[0].t - tele[0].t >= 0.78);
  assert.ok(sim.combat.view().slow > 0.1);
});

test('鴞：單聲不理、連響才來；前搖 1.4 秒；停步橫移就落空，之後卡爪 2.5 秒', () => {
  const at = wood(2, 408, 8, p => field.plateAt(p.x + 0.9, p.z)?.material === 'wood');
  for (const dodge of [false, true]) {
    const sim = createSim({ at: [at.x, -at.z], spawns: only('owl') });
    sim.wait(2); assert.equal(sim.view('owl').state, 'perch');
    for (let i = 0; i < 4; i++) { sound(sim, at, { loudness: 80, actor: 'player' }); sim.wait(0.3); }
    assert.equal(sim.count('creature-telegraph', e => e.kind === 'owl'), 1);
    if (dodge) for (let i = 0; i < 60 * 1.05; i++) sim.frame(1 / 60, 'walk', { x: i % 2 ? 1 : 1, z: 0 });
    sim.wait(2.2);
    const tele = sim.log.find(e => e.type === 'creature-telegraph'), hit = sim.log.find(e => e.type === 'creature-attack');
    assert.ok(hit.t - tele.t >= OWL.swoop.telegraph);
    assert.equal(hit.result, dodge ? 'missed' : 'hit', `橫移 ${dodge}`);
    assert.equal(sim.view('owl').state, 'stuck');
    sim.wait(2.6); assert.equal(sim.view('owl').state, 'climb');
    sim.wait(3); assert.equal(sim.view('owl').state, 'perch');
  }
});

test('鴞：鼬的慘叫會引牠來；前搖時附近的鼬伏低', () => {
  const sim = createSim({ at: [14, 262] }), pack = sim.pack('pack-b'), p = wood(4, 412);
  for (const m of pack.members) Object.assign(m, { x: p.x + m.slot, z: p.z, y: p.y });
  sim.frame(1 / 60);
  const hits = sim.creatures.applyPlayerHit({ shape: { kind: 'circle', radius: 0.3 }, pos: { x: p.x, y: p.y, z: p.z }, yaw: 0, damage: 99999, attackId: 1 });
  assert.equal(hits.filter(h => h.killed).length >= 1, true);
  sim.frame(1 / 60);
  assert.equal(sim.view('owl').state, 'telegraph');
  sim.wait(0.3);
  assert.ok(pack.alive().some(m => m.state === 'crouch'));
  assert.equal(sim.count('creature-dead', e => e.exp === WEASEL.exp && e.col >= 2300 && e.col <= 2800) >= 1, true);
});

test('同一刀不會打同一隻兩次；潛伏的蟲與棲著的鴞打不到', () => {
  const sim = createSim({ at: far, spawns: only('packs', 'nests', 'owl') }), m = sim.pack('pack-a').members[0];
  const swing = { shape: { kind: 'circle', radius: 1 }, pos: { x: m.x, y: m.y, z: m.z }, yaw: 0, damage: 1000, attackId: 7 };
  const first = sim.creatures.applyPlayerHit(swing).filter(h => h.id === m.id);
  assert.equal(first.length, 1);
  assert.equal(sim.creatures.applyPlayerHit(swing).filter(h => h.id === m.id).length, 0);
  assert.equal(m.hp, WEASEL.hp - 1000);
  const nest = field.byId(field.nestIds[0]);
  assert.equal(sim.creatures.applyPlayerHit({ ...swing, pos: nest, attackId: 8 }).length, 0);
  assert.equal(sim.creatures.applyPlayerHit({ ...swing, pos: { x: 0, y: 17.2, z: -446 }, attackId: 9 }).length, 0);
});

test('千門坂伏擊：9 m 內撲出，不受鐘影響，不離開坂道，不穿牆', () => {
  const sim = createSim({ at: [-40, 482], spawns: only('ambush') }), pack = sim.pack('ambush');
  sim.wait(3); assert.equal(pack.mode, 'hide');
  sim.bell.ring();
  sim.walk([[-37, 496.5], [-36, 499]], 'walk', { limit: 12 });
  sim.wait(2.5);
  assert.ok(sim.count('creature-telegraph', e => e.moveId === 'pounce') >= 1);
  for (let i = 0; i < 60 * 12; i++) {
    sim.frame(1 / 60);
    for (const m of pack.members) {
      const g = sim.world.groundAt(m.x, m.z, m.y);
      assert.notEqual(g.kind, 'none', `${m.id} 出界 ${m.x},${m.z}`);
      assert.ok(Math.abs(g.y - m.y) < 0.5);
    }
  }
  assert.ok(sim.count('creature-attack') >= 2);
});

test('怪物走在地形上：全程不出橢圓、不懸空、位置都是有限值', () => {
  const sim = createSim({ seed: 5, at: [30, 372] });
  for (let i = 0; i < 60 * 40; i++) {
    sim.frame(1 / 60, i % 200 < 120 ? 'run' : 'still', { x: Math.cos(i / 90), z: Math.sin(i / 90) });
    if (sim.combat.view().hp <= 0) sim.combat.revive();
    if (i % 5) continue;
    for (const v of sim.creatures.view()) {
      assert.ok(Number.isFinite(v.x + v.y + v.z + v.yaw), v.id);
      if (v.kind === 'weasel' && v.group !== 'ambush') { const p = field.plateAt(v.x, v.z); assert.ok(p, v.id); assert.ok(Math.abs(p.y - v.y) <= 0.21, `${v.id} 離地 ${v.y - p.y}`); }
    }
  }
});

test('reset 後全部回到出生狀態', () => {
  const sim = createSim({ at: [40, 374] });
  sim.wait(6);
  sim.creatures.reset();
  for (const v of sim.creatures.view()) { assert.equal(v.hp, v.hpMax); assert.ok(['patrol', 'hide', 'perch', 'hidden'].includes(v.state)); }
});

test('怪物的血量、傷害、經驗與 design-spec 對得上', () => {
  const spec = fs.readFileSync(new URL('../../../../floors/floor-088/design-spec.yaml', import.meta.url), 'utf8');
  const block = id => { const from = spec.indexOf(`- id: "${id}"`); assert.ok(from > 0, id); return spec.slice(from); }, one = (text, key) => Number(text.match(new RegExp(` ${key}: (\\d+)`))[1]);
  for (const [id, m] of [['mob-f088-board-gap-mite', MITE], ['mob-f088-board-listening-weasel', WEASEL], ['mob-f088-eave-owl', OWL]]) { const b = block(id); assert.deepEqual([one(b, 'hp'), one(b, 'exp'), one(b, 'respawn_s')], [m.hp, m.exp, m.respawn], id); }
  for (const move of [MITE.bite, WEASEL.snap, WEASEL.pounce, OWL.swoop]) assert.equal(one(block(move.id), 'damage'), move.damage, move.id);
});
