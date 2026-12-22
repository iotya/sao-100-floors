// 外殼：對話自動關閉、index.html 的守門程式、鐘的節奏與規格一致、板的側面與扣件。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';
import { createWorldPlan } from '../logic/world-plan.js';
import { createSave } from '../logic/save.js';
import { createSession, TALK_RANGE } from '../logic/session.js';
import { loadModules, buildParts } from '../logic/modules.js';
import { createRng } from '../logic/rng.js';
import { plankGeometry } from '../world/stage.js';
import { softenShadowEdge } from '../world/lights.js';
import { BELL } from '../config/field-spec.js';

const mods = await loadModules([], (p) => import(new URL(p, new URL('../logic/modules.js', import.meta.url)).href));
function talking() {
  const plan = createWorldPlan(), save = createSave(null), parts = buildParts(mods, { plan, ctx: null, rng: createRng(1) }), s = createSession({ plan, save, parts }), types = [];
  const tick = (n = 1, input = {}) => { for (let i = 0; i < n; i++) for (const e of s.update(1 / 60, { yaw: s.player.yaw, pitch: 0, ...input })) types.push(e.type); };
  s.place(-3.2, -80.4, Math.PI / 2, 6.6); tick(); s.talk('soji'); tick(5); assert.ok(s.dialogue.active, '站在旁邊時對話要開著'); types.length = 0; return { s, save, parts, tick, types };
}
const closed = ({ s, types, save }) => { assert.equal(s.dialogue.active, null); assert.equal(types.filter((t) => t === 'ui-talk-close').length, 1); assert.ok(!save.data.met.soji, '中途離開不算談完'); };

test('對話：離開超過 4 公尺就關', () => { const g = talking(); assert.equal(TALK_RANGE, 4); g.s.player.x += 2; g.tick(); assert.ok(g.s.dialogue.active); g.s.player.x += 3; g.tick(); closed(g); });
test('對話：傳送、倒下、挨打、Boss 開打都會關', () => {
  for (const act of [(g) => g.s.toCheckpoint('cp-steps'), (g) => g.parts.combat.receive({ damage: 999999, unavoidable: true }), (g) => g.parts.combat.receive({ damage: 2000 }), (g) => g.s.joinBoss()]) { const g = talking(); act(g); g.tick(2); closed(g); }
});
test('對話關掉之後可以重談，東西照給', () => { const g = talking(); g.s.player.x += 6; g.tick(); g.s.player.x -= 6; g.tick(); g.s.talk('soji'); let n = 0; while (g.s.dialogue.active && n++ < 40) g.s.dialogue.next(); assert.ok(g.save.data.met.soji); assert.equal(g.save.data.chips, 6); });

test('鐘：程式、規格、實際間隔一致', () => {
  const yaml = fs.readFileSync(new URL('../../../../floors/floor-088/design-spec.yaml', import.meta.url), 'utf8'), m = yaml.match(/demo: \{ count_s: ([\d.]+), interval_s: ([\d.]+), masking_s: ([\d.]+) \}/);
  assert.deepEqual(m.slice(1).map(Number), [BELL.countSeconds, BELL.interval, BELL.masking]); assert.equal(Math.round(BELL.interval / BELL.countSeconds), 100);
  const bell = mods.acoustics.createBell({ ...BELL }); let t = 0; const rings = []; while (rings.length < 2) { t += 1 / 60; if (bell.update(1 / 60).some((e) => e.type === 'bell-ring')) rings.push(t); } assert.ok(Math.abs(rings[1] - rings[0] - 60) < 0.1);
});

test('板的側面比頂面暗、去彩，而且取不到扣件那兩段貼圖', () => {
  const g = plankGeometry(0.9, 0.34, 1.8), n = g.attributes.normal, uv = g.attributes.uv, c = g.attributes.color; let sides = 0;
  for (let i = 0; i < n.count; i++) { if (Math.abs(n.getY(i)) > 0.5) { assert.equal(c.getX(i), 1); continue; } sides++; assert.ok(c.getX(i) < 0.5 && Math.abs(c.getX(i) - c.getZ(i)) < 0.03); assert.ok(uv.getY(i) > 0.08 && uv.getY(i) < 0.92, `v = ${uv.getY(i)}`); } assert.equal(sides, 16);
});
test('陰影框的漸淡接得進 three 的片段', () => { assert.equal(softenShadowEdge(), true); assert.equal(THREE.ShaderChunk.shadowmap_pars_fragment.match(/vec2 f88edge/g).length, 1); });

/** 用假的 document 與 fetch 跑守門程式。 */
async function guard({ protocol = 'http:', kind = 'text/plain', status = 200, act }) {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'), code = html.match(/<script>([\s\S]*?)<\/script>/)[1], line = { textContent: '' }, timers = [], on = {};
  const w = { document: { querySelector: () => line }, location: { protocol }, setTimeout: (f) => timers.push(f), addEventListener: (t, f) => { on[t] = f; }, fetch: async () => ({ ok: status < 400, status, headers: { get: () => kind } }) }; w.window = w; vm.runInNewContext(code, w);
  act(w.__f088boot, { timers, on }); await new Promise((r) => { setTimeout(r, 5); }); return line.textContent;
}
test('守門程式：啟動失敗時說得出原因，正常啟動後不出聲', async () => {
  assert.match(await guard({ act: (b) => b.failed() }), /text\/plain/); assert.match(await guard({ status: 404, act: (b) => b.failed() }), /404/); assert.match(await guard({ protocol: 'file:', act: (b) => b.failed() }), /不能直接開啟檔案/);
  assert.match(await guard({ kind: 'text/javascript', act: (b, { on }) => on.error({ message: 'SyntaxError: x' }) }), /SyntaxError/); assert.match(await guard({ kind: 'text/javascript', act: (b, { timers }) => timers[0]() }), /20 秒/);
  assert.equal(await guard({ act: (b, { timers, on }) => { b.started(); timers[0](); on.error({ message: 'x' }); b.failed(); } }), '');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'); assert.match(html, /<script type="module" src="\.\/main\.js" onerror="window\.__f088boot\.failed\(\)">/); assert.match(fs.readFileSync(new URL('../main.js', import.meta.url), 'utf8'), /__f088boot\?\.started\(\)/);
});
