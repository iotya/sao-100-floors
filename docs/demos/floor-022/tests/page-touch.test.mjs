// The real main.js on a touch screen: standing up, the fading HUD, picture size, and a lost graphics context.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from './page.mjs';
import { TEXT } from '../ui/text.js';

const warn = console.warn; console.warn = () => {}; // the gate model cannot load here
const p = await openPage({ coarse: true, ratio: 3 }), { f, ids } = p, own = () => f.errors.filter(e => !e.startsWith('teleport gate model')), faded = () => ids.hud.classes.has('calm'), touch = (type = 'pointerdown') => p.win.fire(type, { pointerType: 'touch', target: ids.view });
ids.start.fire('click');

test('seated on a touch screen there is a button that stands up', () => {
  f.sit('seat_pier_end'); assert.ok(ids.act.classes.has('on')); assert.equal(ids.act.textContent, TEXT.zh['prompt.stand']); ids.act.fire('click'); f.step(0.6); assert.equal(f.state.seated, null); assert.notEqual(ids.act.textContent, TEXT.zh['prompt.stand']);
});
test('the HUD fades on the seat and any touch brings it back for a while', () => {
  f.sit('seat_pier_end'); touch(); f.step(3); assert.ok(!faded()); f.step(2.5); assert.ok(faded()); touch(); f.step(1 / 60); assert.ok(!faded()); f.step(3); touch('pointermove'); f.step(3); assert.ok(!faded(), 'looking around counts'); f.step(1.5); assert.ok(faded());
  p.win.fire('pointermove', { pointerType: 'mouse' }); f.step(1 / 60); assert.ok(faded(), 'a mouse does not'); f.stand(); assert.ok(!faded());
});
test('picture size is capped at 1.25 on a touch screen', async () => {
  assert.equal(f.state.quality, 'smooth'); assert.deepEqual(f.stats().pixels, [1280, 720]); ids['menu-button'].fire('click'); ids.menu.all.find(k => k.name === 'quality' && k.value === 'standard').fire('change');
  await p.until(() => f.state.quality === 'standard' && !ids.cover.classes.has('loading'), 'standard quality'); assert.deepEqual(f.stats().pixels, [1600, 900]); assert.ok(ids.cover.classes.has('gone')); assert.deepEqual(own(), []);
});
test('a lost graphics context is explained on screen, with a reload button', () => {
  const e = ids.view.fire('webglcontextlost'); assert.ok(e.defaultPrevented); assert.ok(ids.cover.classes.has('stopped') && !ids.cover.classes.has('gone')); assert.equal(ids.status.textContent, TEXT.zh['graphics.lost']); assert.equal(ids.reload.hidden, false); assert.equal(ids.reload.textContent, TEXT.zh.reload); assert.ok(ids.menu.hidden); assert.ok(f.errors.includes('WebGL context lost'));
  ids.reload.fire('click'); assert.equal(p.page.reloads, 1); ids['menu-button'].fire('click'); assert.ok(ids.menu.hidden, 'the menu stays shut'); console.warn = warn;
});
