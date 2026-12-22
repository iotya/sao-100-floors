// Keyboard, mouse, touch. Produces { forward, strafe, run } and look deltas; ignores keys while typing.
const MOVE = { KeyW: [1, 0], KeyS: [-1, 0], KeyD: [0, 1], KeyA: [0, -1] };
const TURN = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const NOT_TEXT = /^(radio|checkbox|range|button|submit|reset|color|file|image)$/; // inputs that take no letters
/** True while keys are letters for a text field. */
export const typing = el => Boolean(el && (el.isContentEditable || /^(TEXTAREA|SELECT)$/.test(el.tagName) || (el.tagName === 'INPUT' && !NOT_TEXT.test(el.type))));
const STICK = 52; // px from the centre to full speed

/**
 * canvas: the picture. stick, knob: touch stick elements. on: { action, menu, period(n), lock(error) }.
 * enabled(): false while a panel is open.
 */
export function createInput({ canvas, stick, knob, enabled, sensitivity, on }) {
  const keys = new Set(), out = { forward: 0, strafe: 0, run: false }, look = { yaw: 0, pitch: 0 }, off = [];
  let drag = null, touch = null, held = null;
  const listen = (target, type, fn, opt) => { target.addEventListener(type, fn, opt); off.push(() => target.removeEventListener(type, fn, opt)); };
  const clear = () => { keys.clear(); drag = touch = null; look.yaw = look.pitch = 0; knob.style.transform = ''; };
  const turn = (dx, dy, k) => { look.yaw += dx * k * sensitivity(); look.pitch -= dy * k * sensitivity(); };

  listen(window, 'keydown', e => {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || (typing(e.target) && e.code !== 'Escape')) return; // Escape always reaches the menu
    if ((e.code === 'Escape' || e.code === 'KeyM') && !e.repeat) { if (on.menu(e.code)) e.preventDefault(); return; }
    if (!enabled()) return;
    if (MOVE[e.code] || TURN[e.code] || e.code.startsWith('Shift')) { keys.add(e.code); if (TURN[e.code]) e.preventDefault(); return; }
    if (e.repeat || e.target?.closest?.('button')) return;
    if (e.code === 'KeyE' || e.code === 'KeyF') { on.action(); e.preventDefault(); } else if (/^Digit[1-4]$/.test(e.code)) on.period(+e.code[5]);
  });
  listen(window, 'keyup', e => keys.delete(e.code));
  listen(window, 'blur', clear);
  listen(document, 'visibilitychange', () => { if (document.hidden) clear(); });

  listen(canvas, 'pointerdown', e => {
    if (!enabled() || (e.pointerType === 'mouse' && e.button !== 0) || drag) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, touch: e.pointerType !== 'mouse' }; canvas.setPointerCapture?.(e.pointerId); canvas.focus({ preventScroll: true });
  });
  listen(canvas, 'pointermove', e => {
    if (document.pointerLockElement === canvas) { if (enabled()) turn(e.movementX, e.movementY, 0.11); return; }
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.far += Math.abs(dx) + Math.abs(dy);
    if (enabled()) turn(dx, dy, drag.touch ? 0.24 : 0.18);
  });
  const end = e => {
    if (!drag || drag.id !== e.pointerId) return;
    const click = drag.far < 5 && !drag.touch && e.type === 'pointerup'; drag = null;
    // a plain click hands the mouse to the camera; browsers may refuse, dragging still works
    if (click && enabled() && canvas.requestPointerLock && document.pointerLockElement !== canvas) Promise.resolve(canvas.requestPointerLock()).catch(err => on.lock(err));
  };
  listen(canvas, 'pointerup', end); listen(canvas, 'pointercancel', end);

  const place = e => {
    const r = stick.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), l = Math.hypot(dx, dy) || 1, k = Math.min(1, l / STICK);
    touch.x = dx / l * k; touch.y = -dy / l * k; touch.run = l > STICK * 1.25; knob.style.transform = `translate(${touch.x * STICK}px, ${-touch.y * STICK}px)`;
  };
  listen(stick, 'pointerdown', e => { if (!enabled() || touch) return; touch = { id: e.pointerId, x: 0, y: 0, run: false }; stick.setPointerCapture?.(e.pointerId); place(e); e.preventDefault(); });
  listen(stick, 'pointermove', e => { if (touch?.id === e.pointerId) place(e); });
  const drop = e => { if (touch?.id === e.pointerId) { touch = null; knob.style.transform = ''; } };
  listen(stick, 'pointerup', drop); listen(stick, 'pointercancel', drop);

  return {
    clear,
    /** Fixed input for the review handle; null gives control back. */
    hold(v) { held = v ? { forward: +v.forward || 0, strafe: +v.strafe || 0, run: Boolean(v.run) } : null; },
    read() {
      if (held) return held;
      out.forward = out.strafe = 0; for (const k of keys) { const m = MOVE[k]; if (m) { out.forward += m[0]; out.strafe += m[1]; } }
      out.run = keys.has('ShiftLeft') || keys.has('ShiftRight');
      if (touch) { out.forward += touch.y; out.strafe += touch.x; out.run ||= touch.run; }
      return out;
    },
    /** Look change since the last call, degrees. */
    takeLook(dt) {
      for (const k of keys) { const t = TURN[k]; if (t) { look.yaw += t[0] * 80 * dt; look.pitch += t[1] * 45 * dt; } }
      const v = { yaw: look.yaw, pitch: look.pitch }; look.yaw = look.pitch = 0; return v;
    },
    dispose() { off.forEach(f => f()); },
  };
}
