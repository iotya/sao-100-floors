// The few things drawn over the picture: prompt, scent caption, edge notice, touch controls.
const SCENT_TIME = 5, SCENT_WAIT = 2.2;

/** Decides which scent line shows. Each area speaks once. Pure, tested in Node. */
export function createScents(zones = ['cabins', 'forest', 'lake']) {
  const seen = new Set(); let showing = null, left = 0, at = null, since = 0;
  return {
    get seen() { return [...seen]; },
    update(dt, zone, on = true) {
      if (zone !== at) { at = zone; since = 0; } else since += dt;
      if (showing && ((left -= dt) <= 0 || !on)) showing = null;
      if (!showing && on && zones.includes(zone) && !seen.has(zone) && since >= SCENT_WAIT) { showing = zone; left = SCENT_TIME; seen.add(zone); }
      return showing;
    },
  };
}

/** When the interface fades: `settled` on a seat, and no finger on the picture for a while. Pure, tested in Node. */
export function createFade(wait = 4) {
  let since = Infinity;
  return { touch() { since = 0; }, update(dt, settled) { since += dt; return settled && since >= wait; } };
}

export function createHud(root, { onAction }) {
  const $ = id => root.querySelector(`#${id}`), prompt = $('prompt'), key = $('prompt-key'), label = $('prompt-text'), scent = $('scent'), edge = $('edge'), act = $('act'), debug = $('debug'); let shown = '', edgeLeft = 0, line = null;
  act.addEventListener('click', e => { onAction(); e.preventDefault(); });
  return {
    /** text: prompt for the current target or ''. */
    prompt(text, icon = 'E') { if (text === shown) return; shown = text; key.textContent = icon; if (text) { label.textContent = text; act.textContent = text; } prompt.classList.toggle('on', Boolean(text)); act.classList.toggle('on', Boolean(text)); },
    scent(text) { if (text === line) return; line = text; if (text) scent.textContent = text; scent.classList.toggle('on', Boolean(text)); },
    edge(dt, on, text) { edgeLeft = on ? 1.6 : Math.max(0, edgeLeft - dt); if (on) edge.textContent = text; edge.classList.toggle('on', edgeLeft > 0); },
    /** Everything fades once the visitor has settled on a seat. On touch screens the faded buttons take no taps, so the first one only wakes them. */
    calm(on) { root.classList.toggle('calm', on); },
    debug(text) { debug.hidden = text === null; if (text !== null) debug.textContent = text; },
  };
}
