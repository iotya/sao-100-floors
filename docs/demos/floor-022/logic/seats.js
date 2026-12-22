// Sitting down, looking round from a seat, and standing up again at a free spot.
import { SEATS } from './floor-data.js';
import { angleDiff, bearingVec } from './coords.js';
import { RADIUS } from './movement.js';
import { HEAD, walkAt } from './walk.js';
import { clamp } from './noise.js';

export const SIT_TIME = 0.6, LOOK_YAW = 100, LOOK_PITCH = 35, CALM_AFTER = 4;
export const seatById = id => SEATS.find(s => s.id === id) ?? null;
export const seatEye = s => ({ x: s.x, y: s.y, z: s.z + s.eye });

/** A free standing place next to the seat: preferred spot first, then around it. */
export function standSpot(seat, solids, from = null) {
  const ok = (x, y) => { const w = walkAt(x, y, seat.z + 0.2); return !w.blocked && Math.abs(w.z - seat.z) < 0.5 && !solids.hits(x, y, RADIUS, w.z, w.z + HEAD) ? { x, y, z: w.z } : null; };
  if (from && Math.hypot(from.x - seat.x, from.y - seat.y) < 2.5) { const p = ok(from.x, from.y); if (p) return p; }
  for (const d of [0.75, 1.05, 1.4, 1.8]) for (const a of [180, 150, -150, 0, 30, -30, 90, -90, 120, -120, 60, -60]) {
    const [e, n] = bearingVec(seat.facing + a), p = ok(seat.x + e * d, seat.y + n * d);
    if (p) return p;
  }
  return { x: seat.x, y: seat.y, z: seat.z };
}

export function clampLook(seat, bearing, pitch) {
  return { bearing: seat.facing + clamp(angleDiff(bearing, seat.facing), -LOOK_YAW, LOOK_YAW), pitch: clamp(pitch, -LOOK_PITCH, LOOK_PITCH) };
}
