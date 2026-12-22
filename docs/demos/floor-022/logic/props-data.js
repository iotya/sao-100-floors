// Placed objects that both the scene and the colliders need. Local coordinates; axis = long side direction.
import { bearingVec } from './coords.js';
import { PLACES } from './floor-data.js';
import { rng } from './noise.js';

const C = PLACES.clearing, ax = b => bearingVec(b);
const at = (cx, cy, bearing, d) => { const [e, n] = bearingVec(bearing); return [cx + e * d, cy + n * d]; };

/** Benches and logs to sit on. */
export const BENCHES = [
  { id: 'pierBench', kind: 'bench', x: 13 - 0.12, y: 66 - 0.1, z: 1.0, axis: ax(140), hu: 0.8, hv: 0.2, h: 0.44 },
  { id: 'clearingLog', kind: 'sitLog', x: C.x - 0.05, y: C.y - 0.2, axis: ax(105), hu: 1.9, hv: 0.24, h: 0.46 },
];

/** Stumps left by felling: 8 around the clearing, fewer in front so the view stays open. */
export const STUMPS = (() => {
  const r = rng(2207), out = [];
  for (const [b, d] of [[30, 6.5], [352, 7.6], [62, 5.2], [100, 7.5], [150, 5.5], [205, 6.8], [236, 7.9], [318, 5.6]]) {
    const [x, y] = at(C.x, C.y, b, d);
    out.push({ id: 'stump', kind: 'stump', x, y, r: 0.26 + r() * 0.14, h: 0.32 + r() * 0.22 });
  }
  return out;
})();

export const LOG_PILES = [
  { id: 'pile', kind: 'pile', x: at(C.x, C.y, 262, 8.4)[0], y: at(C.x, C.y, 262, 8.4)[1], axis: ax(20), hu: 2.6, hv: 0.95, h: 1.1, rows: 4 },
  { id: 'pile', kind: 'pile', x: at(C.x, C.y, 70, 8.6)[0], y: at(C.x, C.y, 70, 8.6)[1], axis: ax(130), hu: 2.4, hv: 0.75, h: 0.85, rows: 3 },
];

/** Things that close the block off: piled logs and a handcart west of the plaza, a fallen trunk on the shore path. */
export const BARRIERS = [
  { id: 'roadPile', kind: 'pile', x: -118.2, y: -44.6, axis: ax(-12), hu: 2.5, hv: 1.0, h: 1.15, rows: 4 },
  { id: 'cart', kind: 'cart', x: -116.6, y: -39.4, axis: ax(40), hu: 1.25, hv: 0.62, h: 1.0 },
  { id: 'fallen', kind: 'fallen', x: -78.6, y: 118.5, axis: ax(78), hu: 5.2, hv: 0.32, h: 0.7 },
];

export const SHORE_ITEMS = [
  { id: 'netRack', kind: 'netRack', x: -63.5, y: 74.5, axis: ax(152), hu: 2.1, hv: 0.35, h: 1.7 },
  { id: 'chopBlock', kind: 'chopBlock', x: 36.2, y: -13.4, r: 0.3, h: 0.5 },
];

export const BOATS = [
  { id: 'boat1', x: -53.6, y: 85.8, bearing: 66, phase: 0.4 },
  { id: 'boat2', x: -48.8, y: 82.4, bearing: 78, phase: 2.1 },
];

/** Teleport gate, 7.4 m behind the spawn point and facing it. r: radius of its stepped base after scaling to 9 m. */
export const GATE = { id: 'gate', kind: 'gate', x: at(PLACES.plaza.x, PLACES.plaza.y, 227, 7.4)[0], y: at(PLACES.plaza.x, PLACES.plaza.y, 227, 7.4)[1], facing: 47, r: 4.6, h: 9 };

/** Everything above with a collider. */
export const FURNITURE = [...BENCHES, ...STUMPS, ...LOG_PILES, ...BARRIERS, ...SHORE_ITEMS, GATE];
