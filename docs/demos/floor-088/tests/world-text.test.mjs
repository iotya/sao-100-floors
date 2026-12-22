// 文字、路徑與存檔：中英文齊全、用到的鍵都存在、匯入與貼圖路徑都有檔案、只用一個存檔鍵、不連外。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { table, KEYS, LANGS, createI18n } from '../ui/i18n.js';
import { createSave, freshSave, normalise, BACKUP_KEY, CHOICES } from '../logic/save.js';
import { SAVE_KEY } from '../config/zones.js';
import { QUALITY } from '../config/look.js';

const root = fileURLToPath(new URL('..', import.meta.url)), MINE = ['config', 'logic', 'world', 'player', 'ui'];
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const all = walk(root).filter((f) => f.endsWith('.js')), mine = [...MINE.flatMap((d) => walk(path.join(root, d))).filter((f) => f.endsWith('.js')), path.join(root, 'main.js')];
const read = (f) => fs.readFileSync(f, 'utf8'), rel = (f) => path.relative(root, f);

test('每一條文字中英文都有，變數一致', () => {
  const vars = (s) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join();
  for (const k of KEYS) { const [zh, en] = table[k]; assert.ok(zh?.trim(), `${k} 缺中文`); assert.ok(en?.trim(), `${k} 缺英文`); assert.equal(vars(zh), vars(en), k); assert.ok(!/[\u4e00-\u9fff]/.test(en), `${k} 英文裡有中文`); }
});
test('程式裡寫到的文字鍵都存在', () => {
  const groups = new Set(KEYS.map((k) => k.split('.')[0])), bad = []; let seen = 0;
  for (const f of mine) { if (f.endsWith('i18n.js')) continue; for (const m of read(f).matchAll(/'([a-z]+)\.([A-Za-z0-9_.-]+)'/g)) if (groups.has(m[1]) && !/\.(js|json|css)$/.test(m[0].slice(0, -1))) { seen++; if (!(`${m[1]}.${m[2]}` in table)) bad.push(`${rel(f)}: ${m[1]}.${m[2]}`); } }
  assert.deepEqual(bad, []); assert.ok(seen > 60, `只看到 ${seen} 個`);
});
test('查不到的鍵與語言會丟出錯誤，不會默默顯示空字', () => { const i = createI18n(); assert.throws(() => i.t('no.such'), RangeError); assert.throws(() => i.set('xx'), RangeError); i.set('en'); assert.match(i.t('title.start'), /[A-Za-z]/); });

test('相對匯入、樣式與貼圖路徑都有檔案', () => {
  const missing = [], html = read(path.join(root, 'index.html')); let n = 0;
  const need = (from, p) => { n++; if (!fs.existsSync(path.resolve(path.dirname(from), p.split('?')[0]))) missing.push(`${rel(from)} → ${p}`); };
  for (const f of all) { const s = read(f); for (const m of s.matchAll(/(?:from|import)\s*\(?\s*'(\.{1,2}\/[^']+)'/g)) need(f, m[1]); for (const m of s.matchAll(/new URL\('(\.{1,2}\/[^']+)', import\.meta\.url\)/g)) need(f, m[1]); }
  const loader = path.join(root, 'logic/modules.js'); for (const m of read(loader).matchAll(/'(\.\.\/[^']+\.js)'/g)) need(loader, m[1]);
  for (const m of html.matchAll(/(?:src|href)="(\.[^"]+)"/g)) need(path.join(root, 'index.html'), m[1]);
  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports; for (const v of Object.values(map)) need(path.join(root, 'index.html'), v);
  assert.deepEqual(missing, []); assert.ok(n > 80);
});
test('材質實際要求的貼圖都在倉庫裡', async () => {
  const { createMaterials } = await import('../world/materials.js'), THREE = await import('three'), urls = [];
  createMaterials({ loadTexture: (u) => { urls.push(String(u)); return new THREE.Texture(); } }); assert.ok(urls.length > 0);
  for (const u of urls) assert.ok(fs.existsSync(u.startsWith('file:') ? fileURLToPath(u) : path.resolve(root, u)), u);
});
test('不連外、不用時鐘與亂數決定規則、只用一個存檔鍵', () => {
  for (const f of mine) { const s = read(f).replace(/http:\/\/www\.w3\.org\/\S+/g, '').replace(/^\s*\/\/.*$/gm, ''); assert.ok(!/https?:\/\//.test(s), `${rel(f)} 有外部網址`); assert.ok(!/Math\.random\(/.test(s), `${rel(f)} 用了 Math.random`); if (rel(f).startsWith('logic')) assert.ok(!/Date\.now|performance\.now/.test(s), `${rel(f)} 讀了時鐘`); }
  const keys = new Set(all.flatMap((f) => [...read(f).matchAll(/'(sao100_[a-z0-9_]+)'/g)].map((m) => m[1]))); assert.deepEqual([...keys], ['sao100_f088_demo_v1']);
});

test('存檔：寫入、讀回、重新開始保留設定；壞存檔不會讓遊戲壞掉', () => {
  const box = new Map(), storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }, a = createSave(storage);
  a.data.flags.flag_f088_quiet_road_method = 'sung'; a.data.checkpoint = 'cp-steps'; a.data.settings.lang = 'en'; assert.ok(a.write()); assert.deepEqual([...box.keys()], ['sao100_f088_demo_v1']);
  const b = createSave(storage); assert.ok(b.resumable); assert.deepEqual(b.data, a.data); b.restart(); assert.deepEqual(b.data.flags, {}); assert.equal(b.data.settings.lang, 'en');
  assert.equal(b.takeNotice(), null); box.set('sao100_f088_demo_v1', '{壞掉'); const c = createSave(storage); assert.notEqual(c.status, 'ok'); assert.equal(c.data.checkpoint, 'cp-gate'); assert.equal(c.resumable, false);
  const odd = normalise({ ...freshSave(), checkpoint: 'nowhere', chips: 999, flags: { other: 1, flag_f088_x: {} }, settings: { master: 'loud' } }); assert.equal(odd.checkpoint, 'cp-gate'); assert.deepEqual(odd.flags, {}); assert.equal(odd.chips, 6); assert.equal(odd.settings.master, 0.8);
  assert.equal(c.takeNotice(), 'toast.saveBroken'); assert.equal(c.takeNotice(), null); assert.equal(box.get(BACKUP_KEY), '{壞掉'); assert.equal(box.get('sao100_f088_demo_v1'), '{壞掉', '開頁當下還沒覆寫'); c.write(); assert.equal(JSON.parse(box.get('sao100_f088_demo_v1')).version, 1); assert.equal(box.get(BACKUP_KEY), '{壞掉');
  const full = createSave({ getItem: () => null, setItem: () => { throw new Error('滿了'); } }); assert.equal(full.write(), false); assert.match(full.status, /滿了/); assert.equal(full.takeNotice(), 'toast.saveOff'); full.write(); assert.equal(full.takeNotice(), null, '寫入失敗只提示一次');
});
test('存檔：不認得的版本先備份，不同的壞檔各留一份；備份不了就不碰原檔', () => {
  const box = new Map(), storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }, later = JSON.stringify({ version: 99, flags: { a: 1 } }); box.set(SAVE_KEY, later); const a = createSave(storage); assert.match(a.status, /99/); assert.equal(a.takeNotice(), 'toast.saveBroken'); a.write(); assert.equal(box.get(BACKUP_KEY), later);
  box.set(SAVE_KEY, 'null'); createSave(storage).write(); assert.equal(box.get(BACKUP_KEY), later, '先前的備份不被蓋掉'); assert.equal(box.get(`${BACKUP_KEY}_2`), 'null'); box.set(SAVE_KEY, later); createSave(storage); assert.equal(box.size, 3, '同一份不重複備份');
  const kept = new Map([[SAVE_KEY, '{x']]), full = createSave({ getItem: (k) => kept.get(k) ?? null, setItem: () => { throw new Error('滿了'); } }); assert.equal(full.takeNotice(), 'toast.saveSealed'); assert.equal(full.write(), false); assert.deepEqual([...kept], [[SAVE_KEY, '{x']]);
  const part = createSave({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { if (k !== SAVE_KEY) throw new Error('滿了'); kept.set(k, v); } }); assert.equal(part.write(), false); assert.equal(kept.get(SAVE_KEY), '{x', '只有備份寫不進去時，也不能蓋掉原檔');
});
test('存檔：設定夾在範圍內、不認得的選項回預設、存檔點只認自己的鍵', () => {
  const n = (settings, more = {}) => normalise({ ...freshSave(), ...more, settings }), s = n({ master: 7, effects: -1, sensitivity: 99, music: 0.3, lang: 'fr', quality: 'ultra', muted: 'yes' }).settings; assert.deepEqual([s.master, s.effects, s.sensitivity, s.music, s.lang, s.quality, s.muted], [1, 0, 2.5, 0.3, 'zh', 'standard', false]); assert.equal(n({ sensitivity: 0 }).settings.sensitivity, 0.3);
  for (const key of ['toString', 'constructor', '__proto__', 3, null]) assert.equal(n({}, { checkpoint: key }).checkpoint, 'cp-gate', String(key)); assert.deepEqual(CHOICES.lang, [...LANGS]); assert.deepEqual(CHOICES.quality, Object.keys(QUALITY));
});
