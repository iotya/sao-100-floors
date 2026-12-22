// 主線旗標、目標與量路。旗標名稱與 quests/quest-f088-quiet-board-road.md 相同。
import { defineQuests, createQuestLog } from '../../../shared/quest-log/quest-log.js';
import { FIELD } from '../config/field-spec.js';
import { LIFT } from '../config/zones.js';

export const FLAGS = Object.freeze({
  firstSight: 'flag_f088_first_sight_stage', survey: 'flag_f088_board_survey_done', method: 'flag_f088_quiet_road_method',
  open: 'flag_f088_quiet_road_open', defeated: 'flag_f088_twin_guardians_defeated',
});
export const SURVEY = Object.freeze({ radius: 12, detuned: 2, nest: 1 });
const QUEST = 'quiet-board-road';
const QUESTS = defineQuests([{
  floor: 88, id: QUEST, title: '靜板路',
  steps: [
    { id: 'stage', text: '踏上大舞台', needs: [FLAGS.firstSight] }, { id: 'survey', text: '在三座石標量路', needs: [FLAGS.survey] },
    { id: 'choose', text: '在坂口決定這條路', needs: [FLAGS.method] }, { id: 'guardians', text: '擊破雙仁王', needs: [FLAGS.defeated] },
  ],
}]);

/** 敲過的記號 → 三座石標各自的進度。 */
export function surveyProgress(marks, plateById) {
  return FIELD.markers.map(([mx, my]) => {
    let detuned = 0, nest = 0;
    for (const [id, state] of Object.entries(marks)) {
      const p = plateById(id);
      if (!p || Math.hypot(p.x - mx, -p.z - my) > SURVEY.radius) continue;
      if (state === 'nest') nest++; else if (state.startsWith('detuned')) detuned++;
    }
    return { detuned: Math.min(detuned, SURVEY.detuned), nest: Math.min(nest, SURVEY.nest), done: detuned >= SURVEY.detuned && nest >= SURVEY.nest };
  });
}

export function createQuest({ save, plateById }) {
  const flags = () => save.data.flags, log = createQuestLog({ quests: QUESTS, flags: (f) => flags()[f], storage: save.questStorage, key: 'questLog' });
  let chain = log.accept(88, QUEST).then(() => sync()), atSteps = false;
  /** 旗標成立後把日誌往前推；日誌只前進不後退。 */
  async function sync() { for (let n = log.next(88, QUEST); n && n.needs.every((f) => flags()[f]); n = log.next(88, QUEST)) if (!(await log.advance(88, QUEST, n.id)).ok) break; }
  return {
    log, save,
    get: (id) => flags()[id],
    set(id, value) {
      if (flags()[id] === value) return false;
      flags()[id] = value; save.write(); chain = chain.then(sync);
      return true;
    },
    settled: () => chain,
    survey: () => surveyProgress(save.data.marks, plateById),
    reachSteps() { atSteps = true; },
    /** 目前目標：{ key, vars, at }。key 對應 ui/i18n.js。 */
    objective() {
      const f = flags(), cp = save.data.checkpoint;
      if (f[FLAGS.defeated]) return { key: 'obj.column', at: LIFT.at(0) };
      if (f[FLAGS.open]) return cp === 'cp-last-gate' ? { key: 'obj.boss', at: [64, 624] } : { key: 'obj.gates', at: [36, 548] };
      if (f[FLAGS.survey]) return { key: 'obj.yura', at: [-6, 440] };
      if (atSteps || ['cp-steps', 'cp-slope-mouth', 'cp-last-gate'].includes(cp)) {
        const s = this.survey(), i = s.findIndex((m) => !m.done);
        return { key: 'obj.survey', vars: { n: s.filter((m) => m.done).length }, at: FIELD.markers[i], survey: s };
      }
      if (f[FLAGS.firstSight]) return { key: 'obj.cross', at: [14, 250] };
      return { key: 'obj.climb', at: [76, 172] };
    },
  };
}
