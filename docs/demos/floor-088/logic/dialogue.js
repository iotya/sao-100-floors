// 對話：依旗標挑句子。句子本身在 ui/i18n.js，取自 floors/floor-088/npcs/*.md 的示範對白。
import { FLAGS } from './quest.js';

/** 回傳 { lines:[key], choice?:{ prompt, options:[{ id, key, hint }] } }。 */
export function scriptFor(npc, { flags, met, chips }) {
  const method = flags[FLAGS.method];
  if (npc === 'soji') {
    if (method === 'wedged') return { lines: ['soji.wedged1', 'soji.wedged2'] };
    if (method === 'sung') return { lines: ['soji.sung'], give: chips < 6 ? 'chips' : null };
    if (!met.soji) return { lines: ['soji.first1', 'soji.first2', 'soji.first3', 'soji.first4'], give: 'chips' };
    return { lines: chips < 6 ? ['soji.refill', 'soji.sharp'] : ['soji.sharp', 'soji.nest'], give: chips < 6 ? 'chips' : null };
  }
  if (npc === 'sumi') {
    if (!met.sumi) return { lines: ['sumi.first1', 'sumi.first2', 'sumi.first3', 'sumi.first4'], give: 'bell' };
    return { lines: method ? ['sumi.top', 'sumi.soji'] : ['sumi.steps', 'sumi.top'] };
  }
  if (npc === 'yura') {
    if (flags[FLAGS.defeated]) return { lines: ['yura.end'] };
    if (method) return { lines: [method === 'sung' ? 'yura.sungAgain' : 'yura.wedgedAgain', 'yura.light'] };
    if (!flags[FLAGS.survey]) return { lines: met.yura ? ['yura.needSurvey'] : ['yura.first1', 'yura.first2', 'yura.first3', 'yura.needSurvey'] };
    return {
      lines: met.yura ? ['yura.offer1', 'yura.offer2'] : ['yura.first1', 'yura.first3', 'yura.offer1', 'yura.offer2'],
      choice: { prompt: 'yura.ask', options: [{ id: 'sung', key: 'choice.sung', hint: 'choice.sungHint' }, { id: 'wedged', key: 'choice.wedged', hint: 'choice.wedgedHint' }] },
    };
  }
  throw new RangeError(`沒有這個人：${npc}`);
}
export const afterChoice = (id) => (id === 'sung' ? ['yura.sung', 'yura.light'] : ['yura.wedged', 'yura.light']);

export function createDialogue({ onGive, onChoose, onEnd }) {
  let now = null;
  const finish = () => { const d = now; now = null; if (d.give) onGive(d.npc, d.give); onEnd(d.npc); };
  return {
    get active() { return now; },
    open(npc, state) { now = { npc, i: 0, ...scriptFor(npc, state) }; return now; },
    line: () => (now && now.i < now.lines.length ? now.lines[now.i] : null),
    choosing: () => Boolean(now?.choice && now.i >= now.lines.length),
    next() {
      if (!now) return;
      if (now.i < now.lines.length) now.i++;
      if (now.i >= now.lines.length && !now.choice) finish();
    },
    choose(id) {
      if (!this.choosing() || !now.choice.options.some((o) => o.id === id)) return false;
      onChoose(id);
      now = { npc: now.npc, i: 0, lines: afterChoice(id), give: now.give };
      return true;
    },
    /** 中途離開：不算談完，東西也不給，之後可以重談。 */
    cancel() { const d = now; now = null; return d; },
    close() { if (now && !now.choice) finish(); else now = null; },
  };
}
