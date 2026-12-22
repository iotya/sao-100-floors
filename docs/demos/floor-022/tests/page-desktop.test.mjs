// The real main.js with keyboard and mouse: menu keys, held keys, sound, and a quality change that fails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from './page.mjs';
import { TEXT } from '../ui/text.js';

const warn = console.warn; console.warn = () => {}; // the gate model cannot load here, and one failure below is on purpose
const p = await openPage({ ratio: 3 }), { f, ids } = p, own = () => f.errors.filter(e => !e.startsWith('teleport gate model'));
const input = (type, name) => ids.menu.all.find(k => k.tagName === 'INPUT' && k.type === type && (!name || k.name === name)), open = () => !ids.menu.hidden;
const walked = seconds => { const a = f.state; f.step(seconds); const b = f.state; return Math.hypot(b.x - a.x, b.y - a.y); };
ids.start.fire('click');

test('the page starts, draws, and its hooks into shared modules work', async () => {
  await p.until(() => { f.step(0.2); return f.state.hooks.skyCube !== null; }, 'sky cube'); assert.deepEqual(f.state.hooks, { haze: true, skyCube: true, halfFloat: true }); assert.deepEqual(own(), []); assert.equal(f.state.started, true); assert.deepEqual(f.stats().pixels, [1984, 1116]);
});
test('Escape and M close the menu whatever control was used last', () => {
  for (const code of ['Escape', 'KeyM']) for (const type of ['radio', 'range', 'checkbox']) { p.key('KeyM'); assert.ok(open(), 'M opens'); const el = input(type); el.focus(); p.key(code, el); assert.ok(!open(), `${code} after a ${type}`); }
  p.key('KeyM'); const text = { tagName: 'INPUT', type: 'text' }; p.key('KeyM', text); assert.ok(open(), 'M is a letter in a text field'); p.key('Escape', text); assert.ok(!open());
});
test('nothing walks or acts while the menu is open', () => {
  p.key('Digit2'); f.step(3); f.teleport(-86, 36, 47); p.key('KeyM'); p.key('KeyW'); assert.equal(walked(0.5), 0, 'W under the menu'); p.up('KeyW');
  f.hold({ forward: 1 }); assert.equal(walked(0.5), 0, 'held input under the menu'); f.hold(null); p.key('Digit4'); f.step(3); assert.equal(f.state.timeMode, 'day', 'number keys under the menu');
  p.key('KeyM'); f.sit('seat_pier_end'); p.key('KeyM'); p.key('KeyE'); f.step(1); assert.equal(f.state.seated, 'seat_pier_end', 'E under the menu'); p.key('KeyM'); p.key('KeyE'); f.step(1); assert.equal(f.state.seated, null); f.teleport(-86, 36, 47); p.key('KeyW'); assert.ok(walked(1) > 1, 'walks again'); p.up('KeyW'); f.step(0.5);
});
test('losing the window or the tab lets go of the keys', () => {
  for (const lose of [() => p.win.fire('blur'), () => { p.doc.hidden = true; p.doc.fire('visibilitychange'); p.doc.hidden = false; p.doc.fire('visibilitychange'); }]) { f.teleport(-86, 36, 47); p.key('KeyW'); assert.ok(walked(0.5) > 0.4); lose(); f.step(0.7); assert.equal(walked(0.5), 0); }
});
test('mute and a hidden tab are silent', () => {
  p.win.fire('keydown', { code: 'KeyQ', target: ids.view }); const c = p.audio.made.contexts[0]; f.step(0.1); assert.equal(c.state, 'running'); assert.equal(c.master, 1);
  p.key('KeyM'); const box = ids.menu.all.filter(k => k.type === 'checkbox')[1]; box.checked = true; box.fire('change'); f.step(0.1); assert.equal(c.master, 0, 'mute'); box.checked = false; box.fire('change'); f.step(0.1); assert.equal(c.master, 1); p.key('Escape');
  p.doc.hidden = true; p.doc.fire('visibilitychange'); assert.equal(c.state, 'suspended'); f.setPaused(true); p.doc.hidden = false; p.doc.fire('visibilitychange'); assert.equal(c.state, 'suspended', 'still paused'); f.setPaused(false); assert.equal(c.state, 'running');
});
test('seated with a keyboard there is no button to stand up', () => { f.sit('seat_pier_end'); assert.ok(!ids.act.classes.has('on') && !ids.prompt.classes.has('on')); f.step(5); assert.ok(ids.hud.classes.has('calm')); f.stand(); assert.ok(!ids.hud.classes.has('calm')); });
const pick = quality => { p.key('KeyM'); ids.menu.all.find(k => k.name === 'quality' && k.value === quality).fire('change'); };
test('a hook that stops working lands in errors', async () => {
  p.fault.type = 'UNSIGNED_NORMALIZED'; pick('fine'); await p.until(() => f.state.quality === 'fine' && f.state.hooks.halfFloat !== null, 'fine quality'); p.key('Escape');
  assert.equal(f.state.hooks.halfFloat, false); assert.deepEqual(own().map(e => e.split(':')[0]), ['shared hook halfFloat']);
});
test('a quality change that fails says so, keeps the old quality and offers a reload', async () => {
  const make = document.createElement; document.createElement = t => { if (t === 'canvas') throw new Error('out of memory'); return make(t); }; // stands in for any failure while the scene is rebuilt
  pick('standard'); await p.until(() => ids.cover.classes.has('stopped'), 'message'); document.createElement = make;
  assert.equal(ids.status.textContent, TEXT.zh['quality.failed']); assert.match(ids.failure.textContent, /out of memory/); assert.equal(ids.failure.hidden, false); assert.equal(ids.reload.hidden, false); assert.equal(ids.start.hidden, true); assert.ok(!ids.cover.classes.has('gone') && !ids.cover.classes.has('loading')); assert.ok(!open()); assert.equal(document.activeElement, ids.reload);
  assert.equal(JSON.parse(p.store.get('f022.demo.prefs.v1')).quality, 'fine'); assert.ok(own().some(e => e.includes('out of memory'))); assert.equal(p.audio.made.contexts[0].state, 'suspended'); p.key('KeyM'); assert.ok(!open());
  assert.equal(p.page.reloads, 0); ids.reload.fire('click'); assert.equal(p.page.reloads, 1); console.warn = warn;
});
