// Every path the page asks for exists, scores and effects are valid, nothing heavy or copied is in here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEMO, ROOT, files, read } from './three-loader.mjs';
import { check, kindOf } from '../../../shared/audio/synth/synth.mjs';
import { MUSIC_IDS, SFX_IDS, stepSound } from '../audio/bank.js';
import { SURFACES } from '../logic/walk.js';

const js = files().filter(u => /\.m?js$/.test(u.pathname)), src = js.filter(u => !u.pathname.includes('/tests/')), html = read('index.html'), map = JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/s)[1]).imports;
const real = (spec, from) => { if (spec === 'three') return new URL(map.three, DEMO); if (spec.startsWith('three/addons/')) return new URL(map['three/addons/'] + spec.slice(13), DEMO); return new URL(spec, from); };

test('every import resolves to a file', () => { let n = 0; for (const u of js) for (const m of fs.readFileSync(u, 'utf8').matchAll(/^\s*(?:import|export)[^'"\n]*?from '([^']+)'|^import '([^']+)'|import\('([^']+)'\)/gm)) { const s = m[1] ?? m[2] ?? m[3]; if (s.startsWith('node:')) continue; const t = real(s, u); assert.ok(fs.existsSync(t), `${u.pathname.split('/').pop()} -> ${s}`); assert.ok(t.href.startsWith(new URL('docs/', ROOT).href)); n++; } assert.ok(n > 100, `${n} imports`); });
test('page links and asset addresses exist', () => { for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) if (!m[1].startsWith('data:')) assert.ok(fs.existsSync(new URL(m[1], DEMO)), m[1]); const gate = read('world/gate.js').match(/GATE_URL = '([^']+)'/)[1]; assert.ok(fs.existsSync(new URL(gate, DEMO)), gate); assert.ok(fs.existsSync(new URL('sky-preset.json', DEMO))); for (const id of new Set([...read('main.js').matchAll(/\$\('([\w-]+)'\)/g)].map(m => m[1]).concat([...read('ui/hud.js').matchAll(/\$\('([\w-]+)'\)/g)].map(m => m[1])))) assert.ok(html.includes(`id="${id}"`), `#${id}`); });
test('no outside addresses, no copied engine, no heavy or binary files', () => { for (const u of files()) { const s = fs.statSync(u); assert.ok(s.size < 200 * 1024, `${u.pathname} ${s.size}`); assert.ok(/\.(js|mjs|json|css|html|md)$/.test(u.pathname), u.pathname); } for (const u of [...src, new URL('index.html', DEMO), new URL('style.css', DEMO)]) assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(fs.readFileSync(u, 'utf8')), u.pathname); });
test('red lines: shared character and cabin models are not used', () => { for (const u of src) assert.ok(!/hero_|kirito-|landmark_f022_lakeside_cabin|link-start/i.test(fs.readFileSync(u, 'utf8')), u.pathname); });
test('scores and effects pass the shared check', () => {
  const list = dir => fs.readdirSync(new URL(dir, DEMO)).map(f => [f.replace('.json', ''), JSON.parse(read(dir + f))]), music = list('music/'), sfx = list('sfx/');
  assert.deepEqual(music.map(m => m[0]).sort(), [...MUSIC_IDS].sort()); assert.deepEqual(sfx.map(m => m[0]).sort(), [...SFX_IDS].sort());
  for (const [id, d] of [...music, ...sfx]) { assert.deepEqual(check(d), [], id); assert.equal(d.id, id); assert.equal(d.human_reviewed, false); assert.equal(d.ai_assisted, true); } for (const [, d] of music) assert.equal(kindOf(d), 'track');
  const M = Object.fromEntries(music); assert.deepEqual([M.town.bpm, M.town.bars, M.town.timeSignature, M.town_quiet.bars, M.field.bpm, M.field.bars, M.field_night.bars], [81, 32, [6, 8], 32, 60, 16, 8]);
  for (const s of Object.keys(SURFACES)) for (const v of [1, 2, 3]) for (const p of [true, false]) assert.ok(SFX_IDS.includes(stepSound(s, v, p)), `${s} ${v}`); assert.equal(stepSound('dirt', 1, false), 'step_needles_1');
});
test('README declares AI use and the preference key', () => { const r = read('README.md'); for (const s of ['ai_assisted: true', 'human_reviewed: false', 'human_curator: "@iotya"', 'f022.demo.prefs.v1', '未驗證']) assert.ok(r.includes(s), s); });
