// What the feet stand on: terrain plus timber decks, porches and the open cabin's floor. Pure functions.
import { DECKS, PORCHES, PATHS, OPEN_HOUSE } from './layout.js';
import { FLAGS, PLACES, HOUSE } from './floor-data.js';
import { terrainAt, streamAt, shoreDistance } from './terrain.js';
import { polyDist, polyLength, inRect } from './geom2d.js';
import { clamp, lerp } from './noise.js';

export const STEP_UP = 0.46, DROP_MAX = 0.62, WADE_MAX = 0.5, HEAD = 1.75;

/** Ground kinds: friction from environment.yaml tactile_surfaces; dirt and floor are proposals. */
export const SURFACES = {
  boardwalk: { friction: 0.70, runScale: 1, name: 'surface.boardwalk' },
  needles: { friction: 0.60, runScale: 0.92, name: 'surface.needles' },
  shallows: { friction: 0.45, runScale: 1, name: 'surface.shallows' },
  dirt: { friction: 0.70, runScale: 1, name: 'surface.dirt', proposed: true },
  floor: { friction: 0.70, runScale: 1, name: 'surface.floor' },
};

const floorRect = OPEN_HOUSE ? { ...OPEN_HOUSE.rect, hu: OPEN_HOUSE.d / 2 - 0.02, hv: OPEN_HOUSE.w / 2 - 0.02 } : null;
export const PLATFORMS = [
  ...DECKS.map(d => ({ ...d, surface: 'boardwalk' })),
  ...PORCHES.flatMap(p => [{ ...p.floor, id: p.id, surface: 'boardwalk' }, { ...p.steps, id: `${p.id}:steps`, surface: 'boardwalk' }]),
  ...(OPEN_HOUSE && FLAGS.c05Enterable ? [{ kind: 'rect', ...floorRect, id: 'c05:floor', z: OPEN_HOUSE.floorZ, surface: 'floor' }] : []),
].map(p => { // bounding boxes keep the lookup cheap
  const pts = p.kind === 'strip' ? p.pts : [[p.x, p.y]], g = p.kind === 'strip' ? p.half + 0.1 : Math.hypot(p.hu, p.hv) + 0.1;
  return { ...p, len: p.kind === 'strip' ? polyLength(p.pts) : 0, box: [Math.min(...pts.map(q => q[0])) - g, Math.min(...pts.map(q => q[1])) - g, Math.max(...pts.map(q => q[0])) + g, Math.max(...pts.map(q => q[1])) + g] };
});

/** Top height of a platform under (x, y), or null. */
export function platformZ(p, x, y) {
  const b = p.box;
  if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) return null;
  if (p.kind === 'rect') return inRect(x, y, p) ? p.z : null;
  const r = polyDist(x, y, p.pts);
  if (r.d > p.half) return null;
  return p.ramp ? lerp(p.z, p.z1, clamp(r.s / p.len, 0, 1)) : p.z;
}

/**
 * Highest standing surface reachable from feet height `fromZ` (omit it for the topmost one).
 * Returns { z, surface, id, blocked }: blocked when a deck is overhead too low to walk under.
 */
export function walkAt(x, y, fromZ = Infinity) {
  let z = terrainAt(x, y), surface = null, id = 'terrain', blocked = false;
  for (const p of PLATFORMS) {
    const top = platformZ(p, x, y);
    if (top === null) continue;
    if (top <= fromZ + STEP_UP) { if (top >= z - 0.05) { z = Math.max(z, top); surface = p.surface; id = p.id; } }
    else if (top - 0.3 < Math.max(z, Math.min(fromZ, top)) + HEAD) blocked = true;
  }
  return { z, surface: surface ?? groundKind(x, y, z), id, blocked };
}

/** Ground kind of bare terrain. */
export function groundKind(x, y, z = terrainAt(x, y)) {
  if (z < -0.02) return 'shallows';
  const st = streamAt(x, y);
  if (st && z < st.level) return 'shallows';
  const p = PLACES.plaza;
  if (Math.hypot(x - p.x, y - p.y) < p.diameter / 2) return 'dirt';
  for (const path of PATHS) {
    if (path.kind === 'trail') continue;
    if (polyDist(x, y, path.pts).d < path.half) return path.kind === 'pebble' ? 'shallows' : 'dirt';
  }
  return shoreDistance(x, y) < 2 ? 'shallows' : 'needles';
}

/** Depth of water over the feet: lake or stream. */
export function waterDepth(x, y, z) {
  if (z < 0) return -z;
  const st = streamAt(x, y);
  return st ? Math.max(0, st.level - z) : 0;
}

/** Three.js world wrapper: ground height at (X, Z) when coming from height fromY. */
export const groundAt = (X, Z, fromY) => walkAt(X, -Z, fromY).z;
export { HOUSE };
