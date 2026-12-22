// 路線：每 0.25 m 一點，高差不超過 0.35 m、不撞牆；存檔點站得住；驗收鏡頭不在牆裡。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorldPlan } from '../logic/world-plan.js';
import { MAIN_ROUTE, SHOP_VISIT, BELL_VISIT, GATE_LINE, GATE_TO_STAGE, CAMERAS } from '../config/route.js';
import { CHECKPOINTS } from '../config/zones.js';

const plan = createWorldPlan(); plan.rope.enabled = false;
const flat = (line) => line.map((p) => p.slice(0, 2));
const routes = { 主線: MAIN_ROUTE, 板屋: SHOP_VISIT, 鐘樓: BELL_VISIT, 千門坂: flat(GATE_LINE), 奧舞台: GATE_TO_STAGE };

for (const [name, line] of Object.entries(routes)) test(`${name}：中心線走得過去`, () => {
  let last = null, samples = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = line[i], [bx, by] = line[i + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.25);
    for (let k = 0; k <= n; k++) {
      const x = ax + (bx - ax) * k / n, y = ay + (by - ay) * k / n, g = plan.groundAt(x, -y, last ?? 0), at = `(${x.toFixed(2)}, ${y.toFixed(2)})`; samples++;
      assert.notEqual(g.kind, 'none', `${at} 沒有地面`);
      if (last !== null) assert.ok(Math.abs(g.y - last) <= 0.35 + 1e-9, `${at} 高差 ${(g.y - last).toFixed(2)}`);
      assert.deepEqual(plan.collision.overlaps(x, g.y + 0.5, -y, 0.33).map((c) => c.tag), [], `${at} 撞到東西`);
      last = g.y;
    }
  }
  assert.ok(samples > 20);
});

test('用實際的移動碰撞從出生點走到奧舞台', () => {
  let p = { x: 0, y: 0, z: -3 };
  for (const [tx, ty] of [...MAIN_ROUTE, ...flat(GATE_LINE).slice(1), ...GATE_TO_STAGE.slice(1)]) {
    let d = Infinity;
    for (let k = 0; k < 4000; k++) { const dx = tx - p.x, dz = -ty - p.z; d = Math.hypot(dx, dz); if (d < 0.3) break; const q = plan.moveCircle(p, { x: dx / d * 0.08, z: dz / d * 0.08 }, 0.35); assert.ok(Math.hypot(q.x - p.x, q.z - p.z) > 0.001, `卡在 (${p.x.toFixed(2)}, ${(-p.z).toFixed(2)})，要去 (${tx}, ${ty})`); p = q; }
    assert.ok(d < 0.3, `走不到 (${tx}, ${ty})`);
  }
  assert.ok(p.x > 43 && Math.abs(p.y - 42) < 0.01);
});

test('五個存檔點都站得住，高度與規格相同', () => {
  assert.equal(Object.keys(CHECKPOINTS).length, 5);
  for (const [id, c] of Object.entries(CHECKPOINTS)) {
    const g = plan.groundAt(c.pos[0], -c.pos[1], c.pos[2]); assert.notEqual(g.kind, 'none', id); assert.ok(Math.abs(g.y - c.pos[2]) < 0.05, `${id} 高度 ${g.y}`);
    assert.deepEqual(plan.collision.overlaps(c.pos[0], g.y + 0.5, -c.pos[1], 0.35).map((o) => o.tag), [], id);
  }
});

test('八個驗收鏡頭都在地面以上、不在實心裡', () => {
  assert.equal(CAMERAS.length, 8);
  for (const c of CAMERAS) { const g = plan.groundAt(c.eye[0], -c.eye[1], c.eye[2]); assert.ok(c.eye[2] - g.y > 1.2, `${c.name} 離地 ${c.eye[2] - g.y}`); assert.deepEqual(plan.collision.overlaps(c.eye[0], c.eye[2], -c.eye[1], 0.12).map((o) => o.tag), [], c.name); }
});

test('坂口的繩在選擇之前擋得住', () => {
  const p = createWorldPlan(); let q = { x: 0, y: 12, z: -443 };
  for (let i = 0; i < 100; i++) q = p.moveCircle(q, { x: 0, z: -0.08 }, 0.35);
  assert.ok(-q.z < 446, `穿過繩子到 ${-q.z}`);
});
