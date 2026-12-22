// Picture quality steps. The player picks one; dynres then trims resolution inside it.
export const QUALITY = Object.freeze({
  smooth: { sky: 'low', pixelRatio: 1, shadow: 1024, shadowHalf: 46, pipeline: false, mirror: false, treeFar: 42, treeMid: 150, outer: 0.55, grass: 26, waterPhone: true, points: 3 },
  standard: { sky: 'medium', pixelRatio: 1.55, shadow: 2048, shadowHalf: 56, pipeline: true, mirror: false, treeFar: 62, treeMid: 240, outer: 1, grass: 38, waterPhone: false, points: 5 },
  fine: { sky: 'high', pixelRatio: 1.55, shadow: 2048, shadowHalf: 60, pipeline: true, mirror: true, treeFar: 90, treeMid: 320, outer: 1, grass: 55, waterPhone: false, points: 5 },
});
const TOUCH_RATIO = 1.25; // phones and tablets: small dense screens, slower graphics
/** Pixels per CSS pixel for this step on this screen. coarse: the main pointer is a finger. */
export const pixelRatioOf = (quality, device, coarse = false) => Math.min(device || 1, quality.pixelRatio, coarse ? TOUCH_RATIO : Infinity);
export const QUALITY_ORDER = ['smooth', 'standard', 'fine'];
export const qualityOf = name => (QUALITY[name] ? name : 'standard');
