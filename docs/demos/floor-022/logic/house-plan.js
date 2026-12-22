// Openings and furniture of every house, shared by the mesh builder and the colliders.
// Walls: front (door side), back, left, right as seen when looking out of the door.
// u runs along the wall: r for front/back, f for left/right. sill and h are metres above the floor.
import { HOUSE, FLAGS } from './floor-data.js';

const W = HOUSE.window, D = HOUSE.door;
const win = (wall, u, o = {}) => ({ type: 'window', wall, u, w: W.w, h: W.h, sill: W.sill, ...o });
const door = (u, o = {}) => ({ type: 'door', wall: 'front', u, w: D.w, h: D.h, sill: 0, ...o });

/** Lamp light a window throws on the ground: distance out from the wall and half width, t = 0 at the wall, 1 at the far end. */
export const windowThrow = o => { const near = 0.25, far = o.wall === 'front' ? 5.4 : 4.6; return { near, far, half: t => (o.w / 2 + 0.35) * (1 + t * 1.5) }; };

export function openingsOf(h) {
  if (h.registry) return [door(-0.35), win('front', 1.25, { w: 0.7, h: 0.8, sill: 0.95 }), win('left', 0.4, { w: 0.8 })];
  if (h.id === 'c05_open') return [
    door(0), win('front', 1.85), win('front', -1.75, { w: 0.8 }),
    win('left', 2.88, { id: 'lake', w: 1.66, h: 1.16, sill: 0.7 }), win('left', -1.6),
    win('right', 2.45), win('right', -2.35), win('back', 0.9),
  ];
  const s = h.chimney === 'l' ? { hot: 'left', cool: 'right' } : { hot: 'right', cool: 'left' }, k = h.d / 2 - 1.7;
  if (h.plan === 'a') return [door(-0.7), win('front', 1.35), win(s.cool, k * 0.85), win(s.cool, -k * 0.8), win(s.hot, k), win('back', 0.8)];
  if (h.plan === 'b') return [door(0.9), win('front', -1.6), win(s.cool, k * 0.9), win(s.cool, -k * 0.5), win(s.hot, k), win(s.hot, -k), win('back', -0.9)];
  return [door(-1.1), win('front', 1.4), win(s.hot, k), win(s.hot, -k * 0.9), win(s.cool, k), win('back', 1.2)];
}

/** Wall frame: origin on the wall line at u = 0, direction along u, outward normal. In house (f, r) axes. */
export function wallFrame(h, wall) {
  const hf = h.d / 2 - HOUSE.log / 2, hr = h.w / 2 - HOUSE.log / 2;
  return {
    front: { f: hf, r: 0, uf: 0, ur: 1, nf: 1, nr: 0, half: h.w / 2 },
    back: { f: -hf, r: 0, uf: 0, ur: 1, nf: -1, nr: 0, half: h.w / 2 },
    right: { f: 0, r: hr, uf: 1, ur: 0, nf: 0, nr: 1, half: h.d / 2 },
    left: { f: 0, r: -hr, uf: 1, ur: 0, nf: 0, nr: -1, half: h.d / 2 },
  }[wall];
}
export const WALLS = ['front', 'back', 'left', 'right'];

/** Spans of a wall not covered by openings: [u0, u1, z0, z1], heights above the floor. */
export function solidSpans(h, wall, openings = openingsOf(h), top = HOUSE.wall) {
  const { half } = wallFrame(h, wall), list = openings.filter(o => o.wall === wall).sort((a, b) => a.u - b.u), out = [];
  let at = -half;
  for (const o of list) {
    out.push([at, o.u - o.w / 2, -h.foundation, top]);
    if (o.sill > 0) out.push([o.u - o.w / 2, o.u + o.w / 2, -h.foundation, o.sill]);
    out.push([o.u - o.w / 2, o.u + o.w / 2, o.sill + o.h, top]);
    at = o.u + o.w / 2;
  }
  out.push([at, half, -h.foundation, top]);
  return out;
}

/** Room of the open cabin, house (f, r) axes, sizes (df, dr, dz) and base height above the floor. */
export const ROOM = {
  hearth: { f: 0, r: 2.3, df: 1.7, dr: 0.8, dz: 2.3, z: 0 },
  table: { f: -1.35, r: -0.75, df: 1.35, dr: 0.8, dz: 0.74, z: 0 },
  stools: [{ f: -1.6, r: 0.05 }, { f: -1.05, r: -1.6 }],
  bench: { f: 2.72, r: -2.45, df: 1.7, dr: 0.5, dz: 0.45, z: 0 },
  shelf: { f: -3.5, r: -1.2, df: 0.34, dr: 1.5, dz: 1.9, z: 0 },
};
export const canEnter = h => Boolean(h.enterable && FLAGS.c05Enterable);
