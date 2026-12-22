// 配色與光（設計書 §2 色票）。lead 可在瀏覽器用 __f088.look 直接試值。
export const PALETTE = Object.freeze({
  vermilion: '#C8371F', vermilionShade: '#7A1F14', lacquer: '#1A1614',
  hinokiNew: '#D9B37A', hinokiOld: '#A9865A', frost: '#E8EEF2',
  stoneLight: '#C5CBD3', stone: '#8E9299', stoneDark: '#5E636B',
  steel: '#3A4350', rivet: '#7F8B99', steelBright: '#C7D1DB',
  townWood: '#3B2A1E', plaster: '#E6DDCB', tile: '#2B3038',
  lantern: '#FFC98A', rope: '#B8955A', moss: '#7FA08A', rock: '#2A2E36', bronze: '#4A5A52',
});
export const LOOK = {
  sunColor: '#FFE3BF', sunIntensity: 3.0, sunBlend: 0.75,       // sunBlend：共用天空的日光色混入設計色的比例
  hemiSky: '#2A3F78', hemiGround: '#1A1612', hemiIntensity: 2.2,
  envIntensity: 0.42,
  fog: '#0D1836', fogDensity: 0.0016,
  zenith: '#060A1C', mid: '#10204A', horizon: '#8FA8CF', glow: '#FFD9A6', abyss: '#04070F',
  skyVeil: 0.86,                                                 // 本層罩色蓋住共用天空的比例（地平線以上）
  starsAbove: 2500, starsBelow: 4200,
  shadowSize: 2048, shadowSpan: 120,
};
// 太陽方位 105 度、仰角 10 度的塔鐘時刻：2024-10-09 06:55 JST，由 sky-core.js 的 sunState 反查（誤差 0.1 度內）。
export const SUN_MS = 1728424500000;
export const SUN_DIR = Object.freeze({ x: 0.951, y: 0.174, z: 0.255 });
export const QUALITY = Object.freeze({
  smooth: { label: '流暢', pixelRatio: 1.0, shadow: 1024, post: false, sky: 'low', pointLights: 2, grain: 0.5, detail: 0.5 },
  standard: { label: '標準', pixelRatio: 1.35, shadow: 2048, post: true, sky: 'medium', pointLights: 4, grain: 1, detail: 1 },
  fine: { label: '精細', pixelRatio: 1.55, shadow: 2048, post: true, sky: 'high', pointLights: 4, grain: 1.5, detail: 1 },
});
