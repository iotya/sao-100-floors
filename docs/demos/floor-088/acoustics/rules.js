// ai_assisted: true · ai_role: 板音規則、鐘與木片的純邏輯 · human_curator: "@iotya" · human_reviewed: false
// 板音規則的公式與常數。數值取自 floors/floor-088/design-spec.yaml 的 board_acoustics；不碰 DOM、不碰 Three。

export const LOUDNESS = Object.freeze({
  tap: 30, sneak: 40, walk: 60, run: 80, sidestep: 90, landing: 90,
  hammer: 95, chip: 70, mite: 45, weaselWalk: 35, weaselRun: 55, stone: 10,
});
export const SOLE_PADS = -15;
export const HEARING_SCALE = 0.4;
export const BAND_COUNT = 12;
/** Demo 的音高帶在坡面上的寬度（公尺）；走音板的位移以它為單位。 */
export const BAND_WIDTH = 9;

export const PLATE_STATES = Object.freeze({
  tuned: { loudnessAdd: 0, factor: 1, shift: 0 },
  frost_muffled: { loudnessAdd: 0, factor: 0.6, shift: 0 },
  detuned_sharp: { loudnessAdd: 5, factor: 1, shift: 2 },
  detuned_flat: { loudnessAdd: 10, factor: 1, shift: -2 },
  nest: { loudnessAdd: 0, factor: 1, shift: 0 },
  wedged: { loudnessAdd: -100, factor: 0, shift: 0 },
});

/** 連響：2 秒內、8 m 內、響度 40 以上的板鳴 4 次。 */
export const RAPID = Object.freeze({ window: 2, radius: 8, count: 4, minLoudness: 40 });

const NOTES = [880, 1046.5, 1174.7, 1318.5, 1568, 1760, 2093, 2349.3, 2637, 3136, 3520, 4186];
/** 第 band 帶的頻率。走音板會落到 0–11 之外，沿同一個五聲音階往外推八度。 */
export function noteHz(band) {
  if (band >= 0 && band < NOTES.length) return NOTES[band];
  const step = ((band % 5) + 5) % 5;
  return NOTES[step] * 2 ** Math.floor(band / 5);
}

export const bandOf = topY => Math.max(0, Math.min(BAND_COUNT - 1, Math.floor(topY + 1e-6)));
export const pitchFactor = band => 0.8 + 0.06 * band;
export const stateOf = id => {
  const state = PLATE_STATES[id];
  if (!state) throw new RangeError(`unknown plate state: ${id}`);
  return state;
};

/** 一次踩踏傳得多遠（公尺）。啞板為 0。 */
export function hearingRadius(loudness, band, state = 'tuned') {
  const s = stateOf(state);
  return Math.max(0, loudness + s.loudnessAdd) * HEARING_SCALE * pitchFactor(band) * s.factor;
}
