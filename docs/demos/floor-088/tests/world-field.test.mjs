// 鳴板窪：同一個種子每次都一樣；規格指定的板與石徑全部就位；config 的數字與 YAML 原文一致。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createField, fieldHeight } from '../logic/field.js';
import { createWorldPlan } from '../logic/world-plan.js';
import { FIELD, BANDS } from '../config/field-spec.js';
import { PLAYER, CHECKPOINTS } from '../config/zones.js';

const spec = (name) => fs.readFileSync(new URL(`../../../../floors/floor-088/${name}`, import.meta.url), 'utf8');
const design = spec('design-spec.yaml'), demo = design.slice(design.indexOf('\ndemo_v0_1:')), map = spec('map.yaml'), demoMap = map.slice(map.indexOf('\ndemo_v0_1:'));
const nums = (s) => (s.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
/** 取「key: …」那一行冒號後面的數字；# 之後是註解。 */
const line = (key, text = demo) => { const m = text.match(new RegExp(`^\\s*(?:- )?${key}:(.*)$`, 'm')); assert.ok(m, `YAML 找不到 ${key}`); return m[1].replace(/#.*$/, ''); };
const block = (key, text = demo) => { const i = text.search(new RegExp(`^ *${key}:`, 'm')); assert.ok(i >= 0, key); const rows = text.slice(i).split('\n'), pad = rows[0].match(/^ */)[0].length, out = [rows[0]]; for (const r of rows.slice(1)) { if (r.trim() && r.match(/^ */)[0].length <= pad) break; out.push(r); } return out.map((r) => r.replace(/#.*$/, '')).join('\n'); };
const pairs = (list) => { const out = []; for (let i = 0; i < list.length; i += 2) out.push([list[i], list[i + 1]]); return out; };
const field = createField();

test('config 的數字與 design-spec.yaml 一致', () => {
  assert.deepEqual(nums(line('ellipse')).filter((n) => Math.abs(n) >= 1), [FIELD.ellipse.x, FIELD.ellipse.y, FIELD.ellipse.a, FIELD.ellipse.b]);
  assert.deepEqual(nums(line('bowl_center')), [FIELD.bowl.x, FIELD.bowl.y]);
  assert.deepEqual(nums(line('plate_cell_m')), [FIELD.cell.x, FIELD.cell.y]);
  assert.deepEqual(nums(line('seed')), [FIELD.seed]);
  assert.deepEqual(['east_rim_band', 'bowl_core', 'frost_band', 'elsewhere'].map((k) => nums(line(k)).at(-1)), [FIELD.stoneShare.eastRim, FIELD.stoneShare.bowlCore, FIELD.stoneShare.frostBand, FIELD.stoneShare.elsewhere]);
  assert.deepEqual(nums(line('frost_muffled_share')), [FIELD.muffledShare.frostBand, FIELD.muffledShare.elsewhere]);
  assert.deepEqual(nums(line('safe_radius_from_steps_m')), [FIELD.safeRadius]);
  assert.deepEqual(pairs(nums(line('polyline'))), FIELD.chain.line);
  assert.deepEqual(nums(line('wood_gaps')), FIELD.chain.gaps.flatMap((g) => [...g.at, g.length]));
  assert.deepEqual([...nums(line('radius_m')), ...nums(line('centers'))], [FIELD.islands.r, ...FIELD.islands.at.flat()]);
  assert.deepEqual(pairs(nums(line('survey_markers'))), FIELD.markers);
  for (const p of FIELD.packs) assert.deepEqual(nums(block('weasel_packs').match(new RegExp(`id: "${p.id}"(.*)`))[1]), [p.size, ...p.route.flat(), p.roam, ...p.dwell], p.id);
  const detuned = [...block('detuned_plates').matchAll(/pos: \[([^\]]+)\], state: "(\w+)"/g)].map((m) => [...nums(m[1]), m[2]]);
  assert.ok(detuned.length > 0); assert.deepEqual(detuned, FIELD.detuned);
  const b = design.match(/^\s*demo: \{ z_low: ([\d.]+), band_height_m: ([\d.]+)/m); assert.deepEqual([Number(b[1]), Number(b[2])], [BANDS.zLow, BANDS.height]);
});

test('玩家數值與存檔點對得上規格', () => {
  assert.deepEqual(nums(line('speed_m_s')), [PLAYER.speed.sneak, PLAYER.speed.walk, PLAYER.speed.run]);
  assert.deepEqual([nums(line('collider_radius_m'))[0], nums(line('wood_chips'))[0]], [PLAYER.radius, PLAYER.chips]);
  const list = [...block('checkpoints', demoMap).matchAll(/id: "([\w-]+)", pos: \[([^\]]+)\]/g)]; assert.equal(list.length, 5);
  for (const [, id, pos] of list) assert.deepEqual(CHECKPOINTS[id].pos, nums(pos), id);
});

test('同一個種子兩次產生的板況完全相同，換種子就不同', () => {
  const sum = (f) => f.plates.map((p) => `${p.id}${p.material}${p.state}${p.cents}${p.y}`).join('|');
  assert.equal(sum(field), sum(createField())); assert.notEqual(sum(field), sum(createField({ seed: 89 })));
  assert.ok(field.plates.length > 13000 && field.plates.length < 17000, `板數 ${field.plates.length}`);
});

test('板頂高度照規格的公式，以 0.2 m 量化', () => {
  for (const p of field.plates) { const h = fieldHeight(p.x, -p.z); assert.ok(p.y <= h + 1e-6 && h - p.y < 0.2 + 1e-6, p.id); assert.ok(Math.abs(p.y * 5 - Math.round(p.y * 5)) < 1e-6, p.id); }
});

test('強制走音板、巢板、石島與石徑全部就位', () => {
  const near = (x, y) => field.nearest(x, -y);
  for (const [x, y, state] of FIELD.detuned) { const p = near(x, y); assert.equal(p.material, 'wood', `${x},${y}`); assert.equal(p.state, state, `${x},${y}`); }
  for (const [x, y] of FIELD.nests) { const p = near(x, y); assert.equal(p.material, 'wood'); assert.equal(p.state, 'nest', `${x},${y}`); }
  const special = new Set([...FIELD.detuned, ...FIELD.nests].map(([x, y]) => near(x, y).id));
  for (const [cx, cy] of FIELD.islands.at) for (const p of field.plates) if (Math.hypot(p.x - cx, -p.z - cy) <= FIELD.islands.r && !special.has(p.id)) assert.equal(p.material, 'stone', `石島 ${cx},${cy} ${p.id}`);
  let stones = 0, gaps = 0;
  for (let i = 0; i < FIELD.chain.line.length - 1; i++) {
    const [ax, ay] = FIELD.chain.line[i], [bx, by] = FIELD.chain.line[i + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.3);
    for (let k = 0; k <= n; k++) {
      const x = ax + (bx - ax) * k / n, y = ay + (by - ay) * k / n, p = field.plateAt(x, -y); if (!p || special.has(p.id)) continue;
      const d = Math.min(...FIELD.chain.gaps.map((g) => Math.hypot(g.at[0] - x, g.at[1] - y) - g.length / 2));
      if (d > 1.4) { stones++; assert.equal(p.material, 'stone', `石徑 ${x.toFixed(1)},${y.toFixed(1)}`); } else if (d < -1.4) { gaps++; assert.equal(p.material, 'wood', `缺口 ${x.toFixed(1)},${y.toFixed(1)}`); }
    }
  }
  assert.ok(stones > 400 && gaps > 5, `石 ${stones}、缺口 ${gaps}`);
});

test('打楔：十二片都是木板，之後不再出聲；重算同一條路不會變', () => {
  const plan = createWorldPlan(), route = plan.field.wedgeRoute();
  assert.equal(route.length, FIELD.wedgeCount); assert.equal(new Set(route).size, FIELD.wedgeCount); assert.deepEqual(route, createWorldPlan().field.wedgeRoute());
  for (const id of route) assert.equal(plan.field.byId(id).material, 'wood', id);
});
