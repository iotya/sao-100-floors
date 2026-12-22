// ai_assisted: true · ai_role: 合成音配方與播放 · human_curator: "@iotya" · human_reviewed: false
// 事件 → 要播哪些聲音。純函式：回傳 cue 陣列，由 index.js 播放、由測試檢查有沒有漏。
//
// cue = { layers, pos, bus, priority, gain, delay, ref, rolloff, duck }
//   bus      cue（會被千門坂的風鳴遮蔽）｜boss（不遮蔽）｜self（玩家自己，不定位）
//   priority 同時發聲滿額時，低的先讓位；鋼扣最高
//   ref、rolloff 給 PannerNode；duck 是配樂要壓低幾秒
import * as R from './recipes.js';

/** 刻意不發聲的事件，與理由。 */
export const SILENT = Object.freeze({
  'player-hitbox': '揮劍聲由 player-swing／player-skill 負責，命中聲由 creature-hurt 負責',
  'bell-mask-end': '鐘的餘韻散掉就是訊號',
  'wind-lull': '風鳴底噪依 windMask 退下去就是訊號',
  'player-moved': '只搬動位置',
});
/** 窄頻的雜訊過濾後很小聲；預告是玩法資訊，在這裡拉到聽得清楚（以離線算出的響度調整）。 */
const LIFT = {
  mite: { alert: 2.5, telegraph: 6, attack: 5, hurt: 4, dead: 3 },
  weasel: { alert: 2, ankle_snap: 2, pounce: 2, snap: 4, hurt: 1.4, land: 1, dead: 1.3 },
  owl: { alert: 1, telegraph: 5, attack: 1, hurt: 1, dead: 1 },
  boss: { open_roar: 1.5, arm_sweep: 5, closed_guard: 1.4, return_palm: 1.8 },
};
const BIG = { ref: 9, rolloff: 0.6 };
const db = v => 10 ** (v / 20);
/** 響度 60（步行）為 0 dB，每差 10 為 3 dB。 */
const loud = loudness => db((loudness - 60) * 0.3);
const WHO = { player: 0.68, chip: 0.68, hammer: 0.75, mite: 0.45, weasel: 0.8, owl: 0.7 };

export function createCueMap({ rng }) {
  const at = e => (e.x == null ? null : { x: e.x, y: e.y ?? 0, z: e.z });
  const cue = (layers, e, extra = {}) => ({ layers, pos: at(e), bus: 'cue', priority: 2, gain: 1, delay: 0, ref: 4, rolloff: 0.9, duck: 0, ...extra });
  const self = (layers, extra = {}) => cue(layers, {}, { bus: 'self', priority: 4, ...extra });
  const boss = (layers, e, extra = {}) => cue(layers, e, { bus: 'boss', priority: 4, ...BIG, ...extra });
  let under = null;                       // 玩家腳下那片板：離開時要再響一聲
  /** 奧舞台的板沒有音高資料，用位置決定一個固定的音，同一片永遠同音。 */
  const stageHz = e => 660 + 40 * (Math.abs(Math.round(e.x / 2) * 7 + Math.round(e.z / 2) * 13) % 9);

  const lift = () => {
    if (!under) return [];
    const u = under;
    under = null;
    return [cue(R.release({ hz: u.hz, state: u.state, rng }), u, { gain: u.gain, delay: 0.09, priority: 1 })];
  };
  const TELEGRAPH = {
    open_roar: e => boss(R.roarInhale({ seconds: e.seconds ?? 1.5 }), e, { priority: 6, gain: LIFT.boss.open_roar, duck: (e.seconds ?? 1.5) + 0.9 }),
    stomp_break: e => boss(R.boss.stomp({ hz: stageHz(e), rng }), target(e), { priority: 6, duck: 1.2 }),
    twin_stomp: e => boss(R.boss.twin_stomp({ hz: stageHz(e), rng }), target(e), { priority: 6, duck: 1.5 }),
    pillar_sweep: e => boss(R.boss.pillar_sweep({ seconds: e.seconds, hz: stageHz(e), rng }), e, { priority: 6, duck: 1.2 }),
  };
  /** 踏破的聲音在落點，不在雙仁王身上。 */
  const target = e => (e.tx == null ? e : { x: e.tx, y: e.y, z: e.tz });
  const STRIKE = {
    open_roar: e => boss(R.roar(), e, { priority: 5, gain: 0.8 }), arm_sweep: e => boss(R.boss.sweepHit(), e, { gain: 2 }), pillar_sweep: e => boss(R.boss.sweepHit(), e, { gain: 2.6 }),
    return_palm: e => boss(R.boss.palmHit({ rng }), e), stomp_break: e => boss(R.boss.stompHit({ rng }), e), twin_stomp: e => boss(R.boss.stompHit({ rng }), e), pillar_slam: e => boss(R.boss.poleHit({ rng }), e, { priority: 5, gain: 0.85 }),
  };
  const steps = { stone: R.stoneStep, rock: R.stoneStep, wedged: R.dullStep, wood: R.dullStep, steel: R.steelStep };

  const MAP = {
    chirp(e) {
      const gain = (WHO[e.actor] ?? 0.8) * (e.tap ? 0.5 : loud(e.loudness)), mine = e.actor === 'player' && !e.tap;
      const out = [...(mine ? lift() : []), cue(R.chirp({ hz: e.hz, state: e.state, body: e.tap ? 0.9 : e.actor === 'mite' ? 0 : Math.min(1, e.loudness / 80), rng }), e, { gain, priority: mine ? 3 : 2 })];
      if (mine) under = { hz: e.hz, state: e.state, gain, x: e.x, y: e.y, z: e.z };
      else if (e.actor === 'weasel') out.push(cue(R.release({ hz: e.hz, state: e.state, rng }), e, { gain, delay: 0.13, priority: 0 }));
      return out;
    },
    footstep: e => [...lift(), cue((steps[e.ground] ?? R.stoneStep)({ rng }), e, { gain: e.mode === 'run' ? 0.8 : e.mode === 'sneak' ? 0.25 : 0.5, priority: 1 })],
    'chip-land': e => [cue(R.chipLand({ rng }), e)],
    'rapid-chirps': e => [cue(R.rapid({ rng }), e, { priority: 3 })],
    'bell-count': (e, s) => (e.total - e.count === 1 && s.zone === 'temple' ? [cue(R.bellRope({ rng }), e, { ref: 12, gain: 4 })] : []),
    'bell-ring': (e, s) => (s.zone === 'gates' ? [] : [cue(R.bell(), e, { bus: 'boss', priority: 5, ref: 90, rolloff: 0.55, gain: 0.8 })]),

    'creature-alert': e => [cue(R[e.kind].alert({ rng }), e, { priority: 3, gain: LIFT[e.kind].alert, ...(e.kind === 'owl' ? { ref: 16, rolloff: 0.6 } : {}) })],
    'creature-telegraph'(e) {
      const p = { seconds: e.seconds, rng };
      if (e.kind === 'owl') return [cue(R.owl.telegraph(p), e, { priority: 5, gain: LIFT.owl.telegraph, ref: 16, rolloff: 0.6 })];
      return [e.kind === 'mite' ? cue(R.mite.telegraph(p), e, { priority: 5, gain: LIFT.mite.telegraph }) : cue(R.weasel[e.moveId](p), e, { priority: 5, gain: LIFT.weasel[e.moveId] })];
    },
    'creature-attack'(e) {
      const name = e.kind !== 'weasel' ? 'attack' : e.moveId === 'pounce' ? 'land' : 'snap';
      return [cue(R[e.kind][name]({ rng }), e, { priority: 3, gain: LIFT[e.kind][name] })];
    },
    'creature-hurt': e => [cue(R[e.kind].hurt({ rng }), e, { priority: 3, gain: LIFT[e.kind].hurt })],
    'creature-dead': e => [cue(R[e.kind].dead({ rng }), e, { priority: 4, gain: LIFT[e.kind].dead, ...(e.kind === 'mite' ? {} : { ref: 8 }) })],

    'player-swing': e => [self(R.player.swing({ n: e.n, rng }), { gain: 1.8, priority: 2 })],
    'player-skill': () => [self(R.player.skill({ rng }), { gain: 1.4 })],
    'player-hurt': e => (e.result === 'guarded' ? [] : [self(R.player.hurt({ rng }), { priority: 5 })]),     // 格擋由 player-guard 發聲
    'player-parry': () => [self(R.player.parry(), { priority: 6 })],
    'player-guard': () => [self(R.player.guard({ rng }), { priority: 5 })],
    'player-sidestep': () => [self(R.player.sidestep({ rng }), { priority: 2, gain: 1.6 })],
    'player-evade': () => [self(R.player.evade())],
    'player-potion': () => [self(R.player.potion({ rng }))],
    'player-crystal': () => [self(R.player.crystal())],
    'player-fell': () => { under = null; return [self(R.player.fell({ rng }), { priority: 6 })]; },
    'player-dead': () => { under = null; return [self(R.player.dead(), { priority: 6 })]; },

    'boss-start': e => [boss(R.boss.start({ rng }), e)],
    'boss-telegraph': e => [TELEGRAPH[e.moveId]?.(e) ?? boss(R.boss[e.moveId]({ seconds: e.seconds, rng }), e, { priority: 5, gain: LIFT.boss[e.moveId] ?? 1 })],
    'boss-strike': e => (STRIKE[e.moveId] ? [STRIKE[e.moveId](e)] : []),
    'boss-step': e => [boss(R.boss.step({ hz: stageHz(e), rng }), e, { priority: 2, gain: 0.7 })],
    'boss-role': e => [boss(e.role === 'closed' ? R.latchLock() : R.latchOpen(), e, { priority: 9, gain: e.role === 'closed' ? 1 : 1.5, ref: 14, rolloff: 0.4, duck: 0.8 })],
    'boss-exchange': e => (e.stage === 'gather' ? [] : [boss(e.begin || e.stage === 'begin' ? R.boss.veil({ rng }) : R.boss.settle({ rng }), e, { gain: e.end || e.stage === 'end' ? 0.7 : 1.6, priority: 3 })]),
    'boss-lock': e => [boss(R.boss.lock(), e, { priority: 6 })],
    'boss-enrage': e => (e.on ? [boss(R.boss.enrage({ rng }), e)] : []),
    'boss-phase': e => [boss(R.boss.phase(), e, { gain: 0.8 })],
    'boss-pull': e => [boss(R.boss.pull({ rng }), e)],
    'boss-tilt': e => (e.seconds === 0 || e.deg === 0 ? [] : [boss(R.boss.tilt({ seconds: e.seconds ?? 4, rng }), e, { priority: 5 })]),
    'boss-rest': e => [boss(R.boss.rest({ rng }), e)],
    'boss-defeated': e => [boss(R.boss.defeated({ rng }), e, { priority: 7 })],
    'board-break': e => [boss(R.wood.break({ cells: e.cells?.length ?? e.cells, rng }), e, { priority: 5 })],
    'rail-break': e => [boss(R.wood.rail({ rng }), e, { priority: 5 })],
  };
  return {
    types: Object.keys(MAP),
    /** 沒聽過的事件回傳 null，讓呼叫端記下來；刻意安靜的與介面事件回傳空陣列。 */
    cuesFor(event, state = {}) {
      if (MAP[event.type]) return MAP[event.type](event, state);
      return event.type in SILENT || event.type.startsWith('ui-') ? [] : null;
    },
  };
}
