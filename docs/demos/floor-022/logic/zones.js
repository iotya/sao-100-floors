// Areas for music, reverb and the scent captions.
import { ALL_HOUSES, OPEN_HOUSE, PATHS } from './layout.js';
import { PLACES } from './floor-data.js';
import { polyDist, rectDist } from './geom2d.js';
import { shoreDistance } from './terrain.js';

export function indoors(x, y) {
  if (!OPEN_HOUSE) return false;
  const [f, r] = OPEN_HOUSE.to(x, y);
  return Math.abs(f) < OPEN_HOUSE.d / 2 - 0.1 && Math.abs(r) < OPEN_HOUSE.w / 2 - 0.1;
}
/** 'cabins' | 'lake' | 'forest' | 'indoor' */
export function zoneAt(x, y, platform = 'terrain') {
  if (indoors(x, y)) return 'indoor';
  if (/^(deck|pier|boardwalk|sidePier|landing|hutWalk)/.test(platform) && platform !== 'deck') return 'lake';
  const plaza = Math.hypot(x - PLACES.plaza.x, y - PLACES.plaza.y) < PLACES.plaza.diameter / 2 + 6;
  const lane = polyDist(x, y, PATHS[0].pts).d < 9, house = Math.min(...ALL_HOUSES.filter(h => !h.registry).map(h => rectDist(x, y, h.rect))) < 15;
  if (platform === 'deck' || plaza || lane) return 'cabins';
  if (shoreDistance(x, y) < 13) return house && shoreDistance(x, y) > 9 ? 'cabins' : 'lake';
  return house ? 'cabins' : 'forest';
}
/** Which score plays: audio spec section 8.3 of the design. */
export function trackFor(zone, period) {
  const bright = period === 'day' || period === 'dusk';
  if (zone === 'indoor') return 'town_quiet';
  if (zone === 'cabins') return bright ? 'town' : 'town_quiet';
  return bright ? 'field' : 'field_night';
}
