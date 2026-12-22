// ai_assisted: true · ai_role: 合成音配方與播放 · human_curator: "@iotya" · human_reviewed: false
// 選曲與奧舞台的三個階段。排程用全塔共用的 score-player.mjs，樂譜在 ../music/。
import { createScorePlayer } from '../../../shared/audio/synth/score-player.mjs';

export const SCORE_FILES = { field: '../music/field.json', 'inner-stage': '../music/inner-stage.json' };

/** 從奧舞台的總譜抽出某一階段：聲部依 phases 篩選，速度取 phaseBpm。 */
export function phaseScore(score, n) {
  return { ...score, id: `${score.id}-${n}`, bpm: score.phaseBpm[n - 1], voices: score.voices.filter(v => !v.phases || v.phases.includes(n)) };
}
export function expandScores({ field, 'inner-stage': stage }) {
  return { field, ...Object.fromEntries([1, 2, 3].map(n => [`stage-${n}`, phaseScore(stage, n)])) };
}
/** 哪裡放哪一首。原野只有鳴板窪；坂裡只有風；其餘區域留給鐘與板聲。 */
export function trackFor({ zone, bossPhase }) {
  if (bossPhase >= 1 && bossPhase <= 3) return `stage-${bossPhase}`;
  return zone === 'field' || zone === 'slope-mouth' ? 'field' : null;
}

export function createMusic(context, out, scores) {
  const player = createScorePlayer(() => context, scores, { out: () => out });
  return {
    get playing() { return player.playing; },
    update(state) {
      const want = trackFor(state);
      if (want && scores[want]) player.play(want, want === 'field' ? { fade: 5, out: 1.5, volume: 0.65 } : { fade: 1.2, out: 1.5 });
      else if (player.playing) player.stop(want ? 1 : 3);
      player.update();
    },
    stop() { player.stop(0.3); },
  };
}
