// The menu: a dialog with every preference. It writes through `change(patch)` and never touches the scene itself.
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'class') n.className = v; else if (k in n) n[k] = v; else n.setAttribute(k, v); } n.append(...kids); return n; };

/** get(): preferences. change(patch), close() from the owner. */
export function createMenu(host, { get, change, onClose }) {
  let open = false, back = null, t = k => k;
  const panel = el('div', { class: 'panel', role: 'dialog', tabIndex: -1 }); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-labelledby', 'menu-title'); host.append(panel); host.hidden = true;

  const choice = (name, title, options, value, pick) => el('fieldset', {}, el('legend', { textContent: title }), el('div', { class: 'choices' }, ...options.map(([v, text]) => {
    const input = el('input', { type: 'radio', name, value: String(v), checked: v === value }); input.addEventListener('change', () => pick(v)); return el('label', {}, input, el('span', { textContent: text }));
  })));
  const slider = (title, value, min, max, step, pick) => { const input = el('input', { type: 'range', min, max, step }); input.value = value; input.addEventListener('input', () => pick(+input.value)); return el('label', { class: 'row' }, el('span', { textContent: title }), input); };
  const toggle = (title, value, pick, note) => { const input = el('input', { type: 'checkbox', checked: value }); input.addEventListener('change', () => pick(input.checked)); const row = el('label', { class: 'row' }, el('span', { textContent: title }), input); return note ? el('div', {}, row, el('p', { class: 'note', textContent: note })) : row; };

  function draw() {
    const p = get(), focus = document.activeElement, keep = panel.contains(focus) ? [...panel.querySelectorAll('input,button')].indexOf(focus) : -1, scroll = panel.scrollTop;
    const done = el('button', { type: 'button', class: 'primary', textContent: t('menu.close') }); done.addEventListener('click', () => api.close());
    const col = (title, ...kids) => el('section', {}, el('h3', { textContent: title }), ...kids);
    panel.replaceChildren(
      el('h2', { id: 'menu-title', textContent: t('menu') }),
      el('div', { class: 'cols' },
        el('div', {},
          col(t('menu.time'), choice('time', t('menu.time'), ['dawn', 'day', 'dusk', 'night', 'real'].map(v => [v, t(`time.${v}`)]), p.timeMode, v => change({ timeMode: v })), toggle(t('menu.seatTime'), p.seatTime, v => change({ seatTime: v }))),
          col(t('menu.sound'), slider(t('menu.music'), p.music, 0, 1, 0.05, v => change({ music: v })), slider(t('menu.ambience'), p.ambience, 0, 1, 0.05, v => change({ ambience: v })), toggle(t('menu.muted'), p.muted, v => change({ muted: v })), toggle(t('menu.proposed'), p.proposedSounds, v => change({ proposedSounds: v }), t('menu.proposed.note')))),
        el('div', {},
          col(t('menu.picture'), choice('quality', t('menu.quality'), ['smooth', 'standard', 'fine'].map(v => [v, t(`quality.${v}`)]), p.quality, v => change({ quality: v })), choice('still', t('menu.still'), [['auto', t('still.auto')], [true, t('still.on')], [false, t('still.off')]], p.reduceFlicker, v => change({ reduceFlicker: v })), toggle(t('menu.scents'), p.scents, v => change({ scents: v })), slider(t('menu.sensitivity'), p.sensitivity, 0.3, 2.5, 0.1, v => change({ sensitivity: v })), choice('lang', t('menu.language'), [['zh', '繁體中文'], ['en', 'English']], p.lang, v => change({ lang: v }))),
          col(t('menu.keys'), el('ul', {}, ...['move', 'look', 'act', 'time'].map(k => el('li', { textContent: t(`keys.${k}`) })))))),
      el('div', { class: 'foot' }, done, el('p', { class: 'note', textContent: t('menu.about') })));
    panel.scrollTop = scroll; if (keep >= 0) panel.querySelectorAll('input,button')[keep]?.focus();
  }
  panel.addEventListener('keydown', e => { // keep Tab inside the dialog
    if (e.code !== 'Tab') return; const list = [...panel.querySelectorAll('input:not([type=radio]),input[type=radio]:checked,button')], first = list[0], last = list.at(-1);
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { last.focus(); e.preventDefault(); } else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
  });
  host.addEventListener('pointerdown', e => { if (e.target === host) api.close(); });
  const api = {
    get open() { return open; },
    language(fn) { t = fn; if (open) draw(); },
    refresh() { if (open) draw(); },
    show() { if (open) return; open = true; back = document.activeElement; host.hidden = false; draw(); panel.focus(); },
    close() { if (!open) return; open = false; host.hidden = true; back?.focus?.({ preventScroll: true }); onClose(); },
  };
  return api;
}
