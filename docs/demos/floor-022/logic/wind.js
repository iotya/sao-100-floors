// One gust for everything: trees, smoke, water, boats, nets and the wind sound all read this value.
import { noise1, clamp } from './noise.js';
import { bearingVec } from './coords.js';

export const WIND_MIN = 1.5, WIND_MAX = 4.2;   // environment.yaml climate.wind.speed_m_s_range
export const WIND_FROM = 247.5;                // W-SW
export const WIND_TO = (WIND_FROM + 180) % 360;
export const WIND_DIR = bearingVec(WIND_TO);   // [east, north]

/** Wind speed in m/s at t seconds. Swells rise and fall over roughly 18 to 40 s. */
export function windAt(t) {
  const slow = noise1(t / 14, 3), mid = noise1(t / 6.1, 9), quick = noise1(t / 1.9, 21);
  const v = clamp(slow * 1.25 - 0.16 + (mid - 0.5) * 0.32 + (quick - 0.5) * 0.1, 0, 1);
  return WIND_MIN + (WIND_MAX - WIND_MIN) * v * v * (3 - 2 * v);
}
/** The same gust as 0..1. */
export const gustAt = t => (windAt(t) - WIND_MIN) / (WIND_MAX - WIND_MIN);
