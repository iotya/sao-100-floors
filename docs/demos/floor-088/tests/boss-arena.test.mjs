// ai_assisted: true · ai_role: 奧舞台場地邏輯的測試 · human_curator: "@iotya" · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA, createArena } from '../boss/arena.js';
import { connected, seeded } from '../boss/testkit/sim.mjs';

test('40×40 公尺、25×25 格；邊界外沒有地', () => {
  const a = createArena();
  assert.equal(a.cells.length, 625);
  assert.equal(a.surfaceAt(64, -624).y, 42); assert.equal(a.surfaceAt(43.9, -624), null); assert.ok(a.surfaceAt(84, -604));
});

test('任意破板順序：不超過 35%、樑線不破、場地保持連通', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const a = createArena(), rng = seeded(seed), at = () => ({ x: 44 + rng() * 40, z: -644 + rng() * 40 });
    for (let i = 0; i < 260; i++) {
      if (rng() < 0.7) { const p = at(); a.breakCircle(p.x, p.z, 1.5); } else a.breakLine(at(), at(), 2.4);
      if (i % 20 === 0) assert.ok(connected(a), `種子 ${seed} 第 ${i} 次破板後斷開`);
    }
    assert.ok(connected(a)); assert.ok(a.brokenFraction() <= ARENA.maxBroken + 1e-9);
    assert.ok(a.brokenCells().every(c => !c.beam));
    for (const l of ARENA.ladders) assert.ok(!a.cellAt(l.x, l.z).broken);
  }
});

test('最壞情況：把所有踏得破的格子依序全踏一遍', () => {
  for (const flip of [1, -1]) {
    const a = createArena(), list = a.cells.filter(c => !c.beam).sort((p, q) => flip * (p.id - q.id));
    for (const c of list) a.breakCircle(c.x, c.z, 0.1);
    assert.ok(a.brokenFraction() <= 0.35); assert.ok(a.brokenFraction() > 0.3); assert.ok(connected(a));
  }
});

test('從任何地方找得到兩公尺內的落腳處', () => {
  const a = createArena(), rng = seeded(9);
  for (let i = 0; i < 600; i++) a.breakCircle(44 + rng() * 40, -644 + rng() * 40, 1.5);
  for (let i = 0; i < 2000; i++) {
    const x = 45 + rng() * 38, z = -643 + rng() * 38, p = a.nearestSolid(x, z);
    assert.ok(!a.surfaceAt(p.x, p.z).broken); assert.ok(Math.hypot(p.x - x, p.z - z) <= 2);
  }
});

test('擊退：下坡 ×1.6、上坡 ×0.6，欄杆擋人，斷欄才會翻出去', () => {
  const a = createArena(), go = (x, dx, dist) => a.slide({ x, y: 42, z: -624 }, { x: dx, z: 0, dist });
  assert.ok(Math.abs(go(54, 1, 10).travelled - 10) < 0.06);
  a.setTilt(8);
  assert.ok(Math.abs(go(54, 1, 10).travelled - 16) < 0.06); assert.ok(Math.abs(go(74, -1, 10).travelled - 6) < 0.06);
  assert.equal(go(80, 1, 10).fell, null);
  const cut = a.breakRailing({ x: 80, z: -624, yaw: -Math.PI / 2, angle: 200, radius: 11, safeInner: 2.5 });
  assert.ok(cut.length > 0); assert.equal(go(80, 1, 10).fell, 'rim');
  assert.ok(a.clampMove({ x: 83, z: -624 }, { x: 86, z: -624 }).x < 84, '走路跨不過地覆');
});

test('傾斜 8 度：高度沿 +x 下降，x、z 不變；進場口可封', () => {
  const a = createArena(); a.setTilt(8);
  assert.ok(Math.abs(a.surfaceAt(84, -624).y - (42 - 40 * Math.tan(8 * Math.PI / 180))) < 1e-9); assert.equal(a.surfaceAt(44, -610).y, 42);
  assert.ok(a.clampMove({ x: 45, z: -624 }, { x: 43, z: -624 }).x < 44);
  a.setSealed(true); assert.ok(a.clampMove({ x: 45, z: -624 }, { x: 43, z: -624 }).x > 44);
});
