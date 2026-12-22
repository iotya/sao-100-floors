// Both languages complete, scent lines quoted exactly, every key used in code exists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { read, readRoot } from './three-loader.mjs';
import { TEXT } from '../ui/text.js';

test('both languages hold the same keys, none empty', () => { assert.deepEqual(Object.keys(TEXT.en).sort(), Object.keys(TEXT.zh).sort()); for (const l of ['zh', 'en']) for (const [k, v] of Object.entries(TEXT[l])) assert.ok(v.trim(), `${l} ${k}`); });
test('scent captions are quoted word for word', () => { const lines = readRoot('floors/floor-022/environment.yaml').split('\n'); for (const [zone, n] of [['cabins', 41], ['forest', 44], ['lake', 47]]) assert.equal(lines[n - 1].trim(), `note: "${TEXT.zh[`scent.${zone}`]}"`); });
test('keys used in code exist', () => { const src = ['main.js', 'ui/menu.js', 'ui/hud.js'].map(read).join('\n'), used = [...src.matchAll(/\bt\('([\w.]+)'\)|'((?:prompt|start|menu)\.[\w.]+)'/g)].map(m => m[1] ?? m[2]); assert.ok(used.length > 20); for (const k of used) assert.ok(k in TEXT.zh, k); });
test('no interface text names people from the original work', () => { const all = JSON.stringify(TEXT) + read('index.html') + read('README.md'); for (const w of ['Kirito', 'Asuna', '桐人', '亞絲娜', '結衣', 'Nishida', '西田']) assert.ok(!all.includes(w), w); });
