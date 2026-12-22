// Ctrl+W 會關掉分頁，網頁擋不住，所以輕步另有切換鍵 Z；按著 Ctrl 時關頁會先詢問。
// 鍵盤、滑鼠與觸控輸入。輸出每幀一份 input；失焦、切頁、開選單時清掉持續輸入。
const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'run', ShiftRight: 'run', ControlLeft: 'sneak', ControlRight: 'sneak', KeyF: 'throwHeld' };
const PRESS = { KeyE: 'interact', KeyQ: 'tap', KeyR: 'skill', Space: 'sidestep', KeyH: 'potion', KeyC: 'crystal' };
const typing = (t) => Boolean(t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable));
export const PITCH_LIMIT = 1.45;

export function createInput({ canvas, root = document, settings, isPlaying, onMenu, onNext }) {
  const held = {}, once = {}, look = { yaw: 0, pitch: 0 }, stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
  let guard = false, sneakToggle = false, drag = null, locked = false, refused = null, touchLook = null;
  const clear = () => { for (const k of Object.keys(held)) held[k] = false; for (const k of Object.keys(once)) once[k] = false; guard = false; drag = null; touchLook = null; Object.assign(stick, { id: null, x: 0, y: 0 }); once.throwCancel = true; };
  const turn = (dx, dy, k = 0.0022) => { const s = k * settings().sensitivity; look.yaw -= dx * s; look.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, look.pitch - dy * s * (settings().invertY ? -1 : 1))); };
  const listen = (target, type, fn, opts) => target.addEventListener(type, fn, opts);

  listen(window, 'keydown', (e) => {
    if (e.isComposing) return;
    if (e.code === 'Escape') { e.preventDefault(); onMenu(); return; }   // 焦點在選單的拉條或下拉框時也要關得掉
    if (typing(e.target)) return;
    if (!isPlaying()) { if (!e.repeat && ['KeyE', 'Space', 'Enter'].includes(e.code) && onNext()) e.preventDefault(); return; }
    if (e.code === 'KeyZ') { if (!e.repeat) sneakToggle = !sneakToggle; e.preventDefault(); return; }
    if (e.code in KEYS) { held[KEYS[e.code]] = true; e.preventDefault(); }
    if (e.code in PRESS) { if (!e.repeat) once[PRESS[e.code]] = true; e.preventDefault(); }
  });
  listen(window, 'keyup', (e) => { if (e.code in KEYS) held[KEYS[e.code]] = false; });
  listen(window, 'beforeunload', (e) => { if (held.sneak && isPlaying()) e.preventDefault(); });
  listen(window, 'blur', clear);
  listen(root, 'visibilitychange', () => { if (root.hidden) clear(); });
  listen(root, 'pointerlockchange', () => {
    const was = locked; locked = root.pointerLockElement === canvas; if (locked) refused = null;
    if (was && !locked) { guard = false; if (isPlaying()) onMenu(); }
  });
  // 被拒絕只算這一次：這一下改當成攻擊，下次點畫布再試。error 事件與 promise 會各報一次，refused 用過就清掉
  const refuse = () => { const f = refused; refused = null; f?.(); };
  listen(root, 'pointerlockerror', refuse);
  listen(canvas, 'contextmenu', (e) => e.preventDefault());

  listen(canvas, 'pointerdown', (e) => {
    if (!isPlaying()) return;
    if (e.pointerType === 'touch') { canvas.setPointerCapture(e.pointerId); if (!touchLook) touchLook = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
    if (root.pointerLockElement === canvas) { if (e.button === 0) once.attack = true; if (e.button === 2) guard = true; return; }
    if (e.button === 2) { guard = true; return; }
    drag = { x: e.clientX, y: e.clientY, moved: 0, t: e.timeStamp }; canvas.setPointerCapture(e.pointerId);
  });
  listen(canvas, 'pointermove', (e) => {
    if (!isPlaying()) return;
    if (e.pointerType === 'touch') { if (touchLook?.id === e.pointerId) { turn(e.clientX - touchLook.x, e.clientY - touchLook.y, 0.0052); touchLook.x = e.clientX; touchLook.y = e.clientY; } return; }
    if (root.pointerLockElement === canvas) return turn(e.movementX, e.movementY);
    if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; turn(dx, dy, 0.0034); }
  });
  const up = (e) => {
    if (e.pointerType === 'touch') { if (touchLook?.id === e.pointerId) touchLook = null; return; }
    if (e.button === 2) guard = false;
    if (drag && e.button === 0) { if (drag.moved < 6 && e.timeStamp - drag.t < 300) lock(() => { if (isPlaying()) once.attack = true; }); drag = null; }
  };
  listen(canvas, 'pointerup', up); listen(canvas, 'pointercancel', () => { drag = null; touchLook = null; guard = false; });
  /** onRefused：瀏覽器不給鎖定時做什麼；沒鎖到仍可拖曳轉向。 */
  function lock(onRefused = null) {
    if (!canvas.requestPointerLock || matchMedia('(pointer: coarse)').matches) { onRefused?.(); return; }
    refused = onRefused; canvas.requestPointerLock()?.catch?.(refuse);
  }

  /** 觸控介面：搖桿與按鍵由 ui/touch.js 畫，事件接到這裡。 */
  const touch = {
    stick(type, e, radius) {
      if (type === 'down') Object.assign(stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
      else if (type === 'move' && stick.id === e.pointerId) { const dx = (e.clientX - stick.ox) / radius, dy = (e.clientY - stick.oy) / radius, l = Math.max(1, Math.hypot(dx, dy)); stick.x = dx / l; stick.y = -dy / l; }
      else if (type === 'up' && stick.id === e.pointerId) Object.assign(stick, { id: null, x: 0, y: 0 });
      return stick;
    },
    button(name, down) {
      if (down && name !== 'menu' && !isPlaying()) return name === 'sneak' && sneakToggle;   // 對話、選單、結算時不收戰鬥鍵；放開照收
      if (name === 'sneak') { if (down) sneakToggle = !sneakToggle; return sneakToggle; }
      if (name === 'guard') guard = down; else if (name === 'throwHeld') held.throwHeld = down; else if (name === 'menu') { if (down) onMenu(); } else if (down) once[name] = true;
      return down;
    },
  };
  return {
    look, touch, clear, lock,
    unlock() { if (root.pointerLockElement === canvas) root.exitPointerLock(); },
    setLook(yaw, pitch = 0) { look.yaw = yaw; look.pitch = pitch; },
    read() {
      const kx = (held.right ? 1 : 0) - (held.left ? 1 : 0), ky = (held.up ? 1 : 0) - (held.down ? 1 : 0), push = Math.hypot(stick.x, stick.y);
      const out = { moveX: kx || stick.x, moveY: ky || stick.y, yaw: look.yaw, pitch: look.pitch, run: Boolean(held.run) || push > 0.93, sneak: Boolean(held.sneak) || sneakToggle, guard, throwHeld: Boolean(held.throwHeld) };
      for (const k of ['attack', 'skill', 'sidestep', 'potion', 'crystal', 'tap', 'interact', 'throwCancel']) { out[k] = Boolean(once[k]); once[k] = false; }
      return out;
    },
  };
}
