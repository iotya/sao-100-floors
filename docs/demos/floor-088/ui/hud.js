// 走路與戰鬥時的畫面：血條、目標、音階條、鐘、Boss 4｜1｜4、提示、字幕、讀板結果。
import { BELL } from '../config/field-spec.js';
import { el, ring, text } from './dom.js';
import { BANDS } from '../config/field-spec.js';
import { wrapAngle } from '../logic/coords.js';

const SUBS = { 'bell-ring': 'sub.bell', 'boss-exchange': 'sub.exchange', 'board-break': 'sub.break', 'boss-lock': 'sub.lock', 'boss-enrage': 'sub.enrage' };
const MOVES = { open_roar: 'sub.open_roar', stomp_break: 'sub.stomp', twin_stomp: 'sub.stomp', closed_guard: 'sub.closed_guard', pillar_sweep: 'sub.pillar', pillar_slam: 'sub.pillar', arm_sweep: 'sub.sweep' };
const CREATURES = { weasel: 'sub.weasel', owl: 'sub.owl', mite: 'sub.mite' };

export function createHud(root, i18n) {
  const t = i18n.t, hp = el('i'), lag = el('b'), hpText = el('span.hp'), num = () => el('b', {}, '0');
  const potion = num(), crystal = num(), chips = num(), labels = [];
  const tag = (key, node) => { const s = el('span'); labels.push([s, key, node]); return s; };
  const vitals = el('div.vitals.plaque', {}, el('div.bar', {}, lag, hp), el('div.row', {}, tag('hud.potion', potion), tag('hud.crystal', crystal), tag('hud.chip', chips), hpText));
  const stance = el('div.stance.plaque', { hidden: true }); labels.push([stance, 'touch.sneak', '']);
  const goalText = el('span'), goalSub = el('small'), goal = el('div.goal.plaque', {}, goalText, goalSub);
  const cells = Array.from({ length: BANDS.count }, () => el('i')), hi = el('span'), lo = el('span'), scale = el('div.scale', { ariaHidden: 'true' }, hi, ...[...cells].reverse(), lo);
  const bellRing = ring(25, 3.4), bellText = el('b'), bell = el('div.bell', { hidden: true }, bellRing.svg, bellText);
  const seg = () => { const i = el('i'); return { u: el('u', {}, i), i }; }, left = Array.from({ length: 4 }, seg), right = Array.from({ length: 4 }, seg), last = seg(), beam = el('div.beam');
  const sideL = el('div.side', {}, ...left.map((s) => s.u)), sideR = el('div.side', {}, ...right.map((s) => s.u)), boss = el('div.boss', { hidden: true }, sideL, el('div.mid', {}, last.u, beam), sideR);
  const heads = [0, 1].map(() => { const i = el('i'), b = el('b'); return { box: el('div.overhead', { hidden: true }, b, i), i, b }; });
  const tapRing = ring(20, 3, 'tapring'); tapRing.back.style.stroke = '#0006';
  const dot = el('div.dot'), readA = el('span'), readB = el('small'), reading = el('div.reading.plaque.off', {}, readA, readB), key = el('kbd', {}, 'E'), promptText = el('span'), prompt = el('div.prompt.plaque', { hidden: true }, key, promptText);
  const subs = el('div.subs'), toast = el('div.toast.plaque.off'), hurt = el('div.hurt');
  root.append(vitals, stance, goal, scale, bell, boss, ...heads.map((h) => h.box), dot, tapRing.svg, reading, prompt, subs, toast, hurt);

  let readT = 0, toastT = 0, hurtT = 0, order = 0, orderT = 0; const recent = [], lines = [], lastSub = new Map(); let now = 0;
  const say = (keyName, { seconds = 2.6, talk = false, gap = 2 } = {}) => {
    if (now - (lastSub.get(keyName) ?? -99) < gap) return; lastSub.set(keyName, now);
    const p = el(talk ? 'p.talk' : 'p', {}, t(keyName)); lines.push({ p, until: now + seconds }); subs.append(p); while (lines.length > 3) lines.shift().p.remove();
  };
  const pop = (s, seconds = 2.8) => { text(toast, s); toast.classList.remove('off'); toastT = seconds; };
  function relabel() { for (const [s, k, node] of labels) s.replaceChildren(t(k), node); text(hi, t('hud.high')); text(lo, t('hud.low')); }
  relabel();

  return {
    relabel, say, pop,
    /** 事件 → 字幕、讀板、音階條。mask 是風鳴遮蔽係數，被蓋掉的提示音字幕也不顯示。 */
    handle(e, { player, mask, settings, armedBoss }) {
      const heard = settings.subtitles && mask < 0.5, far = e.x === undefined ? 0 : Math.hypot(e.x - player.x, e.z - player.z);
      if (e.type === 'chirp') { const a = wrapAngle(Math.atan2(-(e.x - player.x), -(e.z - player.z)) - player.yaw), own = e.actor === 'player'; if (own || far < 60) { recent.unshift({ band: e.band, own, t: 3, side: own || far < 1.2 ? '' : Math.abs(a) < 0.4 ? '↑' : Math.abs(a) > 2.6 ? '↓' : a > 0 ? '←' : '→' }); recent.length = Math.min(3, recent.length); } if (e.actor === 'weasel' && far < 26 && heard) say('sub.weasel', { gap: 7 }); }
      else if (e.type === 'tap-result') { text(readA, t(`state.${e.state}`)); text(readB, t('state.band', { n: e.band + 1 })); reading.classList.remove('off'); readT = 2.2; }
      else if (e.type === 'player-hurt') { hurtT = e.result === 'hit' ? 0.4 : 0.12; }
      else if (!heard) return;
      else if (e.type === 'boss-enrage') { if (e.on) say('sub.enrage', { seconds: 4 }); } else if (e.type === 'boss-exchange') { if (e.stage === 'gather') say('sub.exchange', { seconds: 4 }); }
      else if (e.type in SUBS) say(SUBS[e.type], { seconds: e.type === 'boss-lock' ? 4 : 2.6 });
      else if (e.type === 'boss-role') say(e.role === 'closed' ? 'sub.closed' : 'sub.open', { gap: 0.3 });
      else if (e.type === 'boss-telegraph' && armedBoss && MOVES[e.moveId]) say(MOVES[e.moveId], { gap: 1 });
      else if (e.type === 'creature-telegraph' && far < 40) say(CREATURES[e.kind], { gap: 4 });
      else if (e.type === 'wind-lull' && e.on && player.zone === 'gates') say('sub.lull');
      else if (e.type === 'rapid-chirps' && e.actor === 'player') pop(t('toast.rapid'), 2);
    },
    update(dt, s) {
      now += dt; const c = s.combat;
      vitals.hidden = !c; if (c) { const k = c.hp / c.hpMax; hp.style.transform = lag.style.transform = `scaleX(${k})`; vitals.dataset.hp = k <= 0.2 ? 'low' : k <= 0.5 ? 'mid' : 'ok'; text(hpText, `${Math.ceil(c.hp)}／${c.hpMax}`); text(potion, c.potions); text(crystal, c.crystal); }
      text(chips, s.chips); stance.hidden = !s.sneak;
      text(goalText, t(s.bossOn ? 'obj.fight' : s.objective.key, s.objective.vars)); const m = s.marker, d = s.objective.at && !s.bossOn ? Math.hypot(s.objective.at[0] - s.player.x, -s.objective.at[1] - s.player.z) : 0;
      text(goalSub, m && s.objective.key === 'obj.survey' ? t('obj.marker', { n: '一二三'[m.i], a: Math.min(2, m.detuned), b: Math.min(1, m.nest) }) : d > 6 ? `${t(`zone.${s.player.zone ?? 'gate'}`)}　${Math.round(d)} m` : t(`zone.${s.player.zone ?? 'gate'}`));
      for (const r of recent) r.t -= dt; while (recent.length && recent[recent.length - 1].t <= 0) recent.pop();
      cells.forEach((n, i) => { const r = recent.find((q) => q.band === i), cls = r ? (r.own ? 'on' : 'on other') : ''; if (n.className !== cls) n.className = cls; const want = r?.side ?? ''; if (n.textContent !== want) n.replaceChildren(...(want ? [el('em', {}, want)] : [])); });
      scale.hidden = !['field', 'stage', 'steps', 'slope-mouth', 'inner-stage'].includes(s.player.zone);
      bell.hidden = !s.bell || !s.bellKnown || s.bossOn; if (s.bell && s.bellKnown) { bellRing.set(s.bell.masked ? s.bell.maskLeft / BELL.masking : 1 - s.bell.toNext / BELL.interval); text(bellText, s.bell.masked ? Math.ceil(s.bell.maskLeft) : s.bell.count); bell.classList.toggle('ring', s.bell.masked); bell.classList.toggle('soon', !s.bell.masked && s.bell.toNext < 6); }
      this.boss(dt, s.boss, s.project);
      tapRing.svg.style.display = s.tap ? '' : 'none'; if (s.tap) tapRing.set(s.tap.t / 0.6);
      prompt.hidden = !s.prompt; if (s.prompt) text(promptText, t(s.prompt.prompt));
      if (readT > 0 && (readT -= dt) <= 0) reading.classList.add('off'); if (toastT > 0 && (toastT -= dt) <= 0) toast.classList.add('off');
      hurtT = Math.max(0, hurtT - dt); hurt.style.opacity = Math.min(1, hurtT * 2.4) * (s.calm ? 0.4 : 1);
      while (lines.length && lines[0].until < now) lines.shift().p.remove();
    },
    /** 左四格永遠是畫面左邊那尊；每秒重排一次，免得兩尊交錯時抖動。 */
    boss(dt, b, project) {
      boss.hidden = !b || !b.started || b.defeated; for (const h of heads) h.box.hidden = true; if (boss.hidden) return;
      const at = b.guardians.map((g) => project(g.pos.x, g.pos.y + 7.1, g.pos.z)); orderT -= dt;
      if (orderT <= 0) { order = at[0].side <= at[1].side ? 0 : 1; orderT = 1; }
      const L = b.guardians[order], R = b.guardians[1 - order], bars = b.sharedMax;
      const fill = (list, g) => list.forEach((s, i) => { s.i.style.transform = `scaleX(${i < g.bars - 1 ? 1 : i === g.bars - 1 ? g.hpInBar / bars : 0})`; });
      fill(left, L); fill(right, R); last.i.style.transform = `scaleX(${b.sharedHp / b.sharedMax})`; sideL.classList.toggle('locked', L.locked && b.phase < 3); sideR.classList.toggle('locked', R.locked && b.phase < 3);
      const lean = order === 0 ? b.balance : -b.balance; boss.classList.toggle('lean', Math.abs(lean) > 0.5); boss.classList.toggle('over', Math.abs(lean) > 1); beam.style.transform = `rotate(${Math.max(-16, Math.min(16, -lean * 13))}deg)`;
      b.guardians.forEach((g, i) => { const h = heads[i], q = at[i]; h.box.hidden = !q.visible || b.phase > 2; if (h.box.hidden) return; h.box.style.left = `${q.x}px`; h.box.style.top = `${q.y}px`; h.i.style.transform = `scaleX(${Math.max(0, (g.bars - 1) * bars + g.hpInBar) / (4 * bars)})`; text(h.b, g.locked ? t('hud.locked') : ''); });
    },
  };
}
