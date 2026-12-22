// 觸控：左下搖桿、右下七鍵，另有輕步切換、藥水與選單。
import { el } from './dom.js';
const LAYOUT = [['attack', 22, 34, 'big'], ['skill', 108, 24], ['guard', 104, 92], ['sidestep', 38, 122], ['tap', 172, 28], ['throwHeld', 170, 94], ['interact', 102, 160], ['sneak', 176, 164, 'small'], ['potion', 26, 194]];
export function createTouch(root, input, i18n) {
  const knob = el('i'), stick = el('div.stick', { ariaHidden: 'true' }, knob), R = 50, buttons = [];
  const paint = (s) => { knob.style.transform = `translate(${s.x * R}px, ${-s.y * R}px)`; };
  stick.addEventListener('pointerdown', (e) => { stick.setPointerCapture(e.pointerId); const b = stick.getBoundingClientRect(); input.touch.stick('down', { pointerId: e.pointerId, clientX: b.x + b.width / 2, clientY: b.y + b.height / 2 }, R); paint(input.touch.stick('move', e, R)); });
  stick.addEventListener('pointermove', (e) => paint(input.touch.stick('move', e, R)));
  for (const type of ['pointerup', 'pointercancel']) stick.addEventListener(type, (e) => paint(input.touch.stick('up', e, R)));
  const make = (name, cls, style) => {
    const b = el(`button${cls ? `.${cls}` : ''}`, { type: 'button' }); Object.assign(b.style, style); buttons.push([b, name]);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.toggle('on', Boolean(input.touch.button(name, true))); });
    for (const type of ['pointerup', 'pointercancel']) b.addEventListener(type, () => { const on = input.touch.button(name, false); b.classList.toggle('on', name === 'sneak' && Boolean(on)); });
    return b;
  };
  root.append(stick, ...LAYOUT.map(([name, right, bottom, cls]) => make(name, cls, { right: `calc(${right}px + env(safe-area-inset-right))`, bottom: `calc(${bottom}px + env(safe-area-inset-bottom))` })), make('menu', 'small', { right: '18px', top: '92px' }));
  const relabel = () => { for (const [b, name] of buttons) b.textContent = i18n.t(`touch.${name}`); };
  relabel();
  return { relabel, show(on) { root.hidden = !on; } };
}
