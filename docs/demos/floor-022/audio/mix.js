// How loud everything is, as plain numbers: no WebAudio here, so the rules can be tested in Node.
import { OPEN_HOUSE } from '../logic/layout.js';
import { FLAGS, LABYRINTH_BEARING } from '../logic/floor-data.js';
import { ROOM } from '../logic/house-plan.js';
import { STREAM_LINE, shoreDistance } from '../logic/terrain.js';
import { polyAt, polyDist } from '../logic/geom2d.js';
import { angleDiff, bearingOf } from '../logic/coords.js';
import { gustAt } from '../logic/wind.js';
import { clamp, smoothstep } from '../logic/noise.js';

/** The carpenters work west of the plaza, outside v0.1: heard, never seen. */
export const CARPENTRY = { x: -150, y: -52 };
const hearth = OPEN_HOUSE ? OPEN_HOUSE.at(ROOM.hearth.f, ROOM.hearth.r - 0.4) : null;
const closestOnStream = (x, y) => { const r = polyDist(x, y, STREAM_LINE), p = polyAt(STREAM_LINE, r.s); return { d: r.d, x: p.x, y: p.y }; };

/** Stereo position -1..1 of something at (tx, ty) for a listener looking along `bearing`. */
export const panOf = (l, tx, ty) => { const d = Math.hypot(tx - l.x, ty - l.y); return d < 0.5 ? 0 : Math.sin(angleDiff(bearingOf(tx - l.x, ty - l.y), l.bearing) * Math.PI / 180) * 0.75 * clamp(d / 4, 0, 1); };

/**
 * listener: { x, y, bearing }, zone, t (wind clock), weights: period weights, door 0..1, proposed: the proposedSounds switch.
 * Levels are 0..1 before the ambience volume.
 */
export function levelsAt({ x, y, bearing, zone, t, weights, door = 0, proposed = true }) {
  const l = { x, y, bearing }, shore = shoreDistance(x, y), gust = gustAt(t), inside = zone === 'indoor';
  // open water carries badly: gone about 40 m from the edge (environment.yaml:71)
  const lake = Math.pow(1 - clamp(shore / 40, 0, 1), 1.7) * (0.75 + 0.35 * gust);
  const woods = zone === 'forest' ? 1 : zone === 'cabins' ? 0.62 : inside ? 0.5 : 0.36;
  const s = closestOnStream(x, y), stream = proposed && FLAGS.hasStream ? Math.pow(1 - clamp(s.d / 34, 0, 1), 2.2) : 0;
  let fire = 0, firePan = 0; if (proposed && hearth) { const d = Math.hypot(hearth[0] - x, hearth[1] - y); fire = inside ? Math.pow(1 - clamp(d / 9, 0, 0.8), 1.2) : 0.35 * door * Math.pow(1 - clamp(d / 12, 0, 1), 1.6); firePan = panOf(l, hearth[0], hearth[1]); }
  const work = Math.hypot(CARPENTRY.x - x, CARPENTRY.y - y);
  return {
    gust, inside,
    lake, lakeTone: 520 + 500 * gust,
    wind: woods * (0.22 + 0.78 * gust), windTone: 1500 + 2300 * gust,
    stream, streamPan: panOf(l, s.x, s.y),
    fire, firePan,
    birds: 1 * weights.dawn + 0.45 * weights.day + 0.35 * weights.dusk, // none at night
    work: weights.day * clamp(26 / (26 + work), 0, 1) * smoothstep(330, 60, work) * 1.6, workPan: panOf(l, CARPENTRY.x, CARPENTRY.y),
    tower: Math.sin(angleDiff(LABYRINTH_BEARING, bearing) * Math.PI / 180) * 0.7, // pan only: the tower is kilometres away
    // three kinds of space: open lake, woods, timber room
    outdoorCut: inside ? 900 + 1500 * door : zone === 'forest' ? 6000 : 18000,
    woodRoom: inside ? 1 : 0, woodsRoom: zone === 'forest' ? 1 : zone === 'cabins' ? 0.35 : 0.05,
    musicCut: inside ? 2000 : 18000,
  };
}
