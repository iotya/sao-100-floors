// 標題、對話、選單、結算、黑幕、缺件通知。
import { el, text } from './dom.js';
import { LANGS } from './i18n.js';

const $ = (id) => document.getElementById(id);
export function createPanels({ i18n, save, on }) {
  const t = i18n.t, title = $('title'), dialogue = $('dialogue'), menu = $('menu'), result = $('result'), fade = $('fade'), missing = $('missing'), lost = $('lost');
  const loadText = title.querySelector('.load span'), loadBar = title.querySelector('.load i'); let sure = false, missed = [];
  const button = (label, fn, cls = '') => el(`button.btn${cls}`, { type: 'button', onclick: fn }, label);
  function drawTitle(ready) {
    document.documentElement.lang = i18n.lang === 'en' ? 'en' : 'zh-Hant';
    text(title.querySelector('.floor'), t('title.floor')); const h = title.querySelector('h1'); text(h, t('title.name')); h.className = i18n.lang === 'en' ? 'en' : '';
    text(title.querySelector('.lead'), t('title.lead')); text(title.querySelector('.keys'), t('title.keys'));
    const acts = !ready ? [] : save.resumable ? [button(t('title.continue'), () => on.start(false), '.red'), button(t('title.restart'), () => on.start(true), '.flat')] : [button(t('title.start'), () => on.start(false), '.red')];
    title.querySelector('.actions').replaceChildren(...acts, button(i18n.lang === 'en' ? '中文' : 'English', () => on.setting('lang', i18n.lang === 'en' ? 'zh' : 'en'), '.flat'));
    if (ready) { text(loadText, t('title.sound')); loadBar.style.display = 'none'; acts[0].focus({ preventScroll: true }); }
  }
  const range = (key) => el('label', {}, t(`menu.${key}`), el('input', { type: 'range', min: key === 'sensitivity' ? 0.3 : 0, max: key === 'sensitivity' ? 2.5 : 1, step: 0.05, value: save.data.settings[key], oninput: (e) => on.setting(key, Number(e.target.value)) }));
  const check = (key) => el('label', {}, t(`menu.${key}`), el('input', { type: 'checkbox', checked: save.data.settings[key], onchange: (e) => on.setting(key, e.target.checked) }));
  const select = (key, options) => { const s = el('select', { onchange: (e) => on.setting(key, e.target.value) }, ...options.map(([v, label]) => el('option', { value: v }, label))); s.value = save.data.settings[key]; return el('label', {}, t(key === 'lang' ? 'menu.lang' : 'menu.quality'), s); };
  function drawMenu() {
    const restart = button(t(sure ? 'menu.restartSure' : 'menu.restart'), () => { if (sure) on.restart(); else { sure = true; drawMenu(); } }, '.flat');
    menu.replaceChildren(el('div.sheet.plaque', {}, el('h2', {}, t('menu.title')), el('div.rows', {}, button(t('menu.resume'), on.resume, '.red'), button(t('menu.respawn'), on.respawn), restart),
      select('quality', ['smooth', 'standard', 'fine'].map((q) => [q, t(`menu.${q}`)])), el('p.note', {}, t('menu.reload')), select('lang', LANGS.map((l) => [l, l === 'en' ? 'English' : '繁體中文'])),
      ...['master', 'effects', 'ambience', 'music', 'sensitivity'].map(range), ...['muted', 'invertY', 'reduceFlicker', 'reduceMotion', 'ripples', 'subtitles'].map(check)));
  }
  return {
    drawTitle,
    progress(k, label) { loadBar.style.transform = `scaleX(${k})`; text(loadText, label ?? t('title.loading')); },
    fail(message) { text(loadText, message); },
    hideTitle() { title.classList.add('gone'); setTimeout(() => { title.hidden = true; }, 800); },
    /** d 是 logic/dialogue.js 的狀態。 */
    dialogue(d) {
      const now = d.active; dialogue.hidden = !now; if (!now) return;
      const choosing = d.choosing(), line = choosing ? t(now.choice.prompt) : t(d.line());
      dialogue.replaceChildren(el('h2', {}, t(`name.${now.npc}`)), el('p', {}, line), choosing
        ? el('div.choices', {}, ...now.choice.options.map((o) => el('button.plaque', { type: 'button', onclick: () => on.choose(o.id) }, t(o.key), el('small', {}, t(o.hint)))))
        : el('button.next', { type: 'button', onclick: on.next }, `${t('talk.next')} ▸`));
      dialogue.querySelector('button').focus({ preventScroll: true });
    },
    menu(open) { sure = false; menu.hidden = !open; if (open) { drawMenu(); menu.querySelector('button').focus({ preventScroll: true }); } },
    redraw(ready) { drawTitle(ready); if (!menu.hidden) drawMenu(); this.missing(missed); },
    result(stats, method) {
      const mm = `${Math.floor(stats.time / 60)}:${String(Math.floor(stats.time % 60)).padStart(2, '0')}`, row = (k, v) => [el('dt', {}, t(`result.${k}`)), el('dd', {}, String(v))];
      result.replaceChildren(el('div.sheet.plaque', {}, el('h2', {}, t('result.title')), el('blockquote', {}, t('result.line')), el('dl', {}, ...row('time', mm), ...row('steps', stats.steps), ...row('heard', stats.heard), ...row('bells', stats.bells), ...row('broken', stats.broken), ...row('deaths', stats.deaths), ...row('choice', t(`result.${method ?? 'none'}`))),
        el('div.rows', {}, button(t('result.stay'), on.closeResult, '.red'), button(t('title.restart'), on.restart, '.flat'))));
      result.hidden = false; result.querySelector('button').focus({ preventScroll: true });
    },
    /** 繪圖資源被收走：說明原因，只留「重新載入」。note 是進度有沒有存下來的文字鍵。 */
    lost(note) { menu.hidden = result.hidden = dialogue.hidden = true; lost.replaceChildren(el('div.sheet.plaque', {}, el('h2', {}, t('lost.title')), el('p', {}, t('lost.body')), note ? el('p', {}, t(note)) : '', el('div.rows', {}, button(t('lost.reload'), on.reload, '.red')))); lost.hidden = false; lost.querySelector('button').focus({ preventScroll: true }); },
    hideResult() { result.hidden = true; },
    fade(key, sub) { fade.style.opacity = key ? 1 : 0; if (key) { text(fade.querySelector('p'), t(key)); text(fade.querySelector('small'), sub ? t(sub) : ''); } },
    missing(list) { missed = list; missing.hidden = !list.length; missing.replaceChildren(el('b', {}, t('missing.title')), ...list.map((k) => el('div', {}, t(`missing.${k}`)))); },
  };
}
