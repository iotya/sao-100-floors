// First-person walking: acceleration by ground friction, sliding along walls and deck edges, soft map edge.
import { bearingVec } from './coords.js';
import { DROP_MAX, HEAD, STEP_UP, SURFACES, WADE_MAX, walkAt, waterDepth } from './walk.js';
import { edgeInward, edgeRoom } from './solids.js';

export const WALK = 1.6, RUN = 3.2, RADIUS = 0.28, EYE = 1.62;
const TURNS = [0, 18, -18, 36, -36, 54, -54, 72, -72, 84, -84].map(a => a * Math.PI / 180);

export function createBody({ x, y, z }) {
  return { x, y, z, vx: 0, vy: 0, surface: 'dirt', platform: 'terrain', depth: 0, atEdge: false, moved: 0, speed: 0 };
}

/** May the feet go from (b.z) to (x, y)? Returns the standing spot or null. */
export function standing(b, x, y) {
  const w = walkAt(x, y, b.z);
  if (w.blocked || w.z < -WADE_MAX || b.z - w.z > DROP_MAX || w.z - b.z > STEP_UP) return null;
  return w;
}

/** Target speed on the current ground. */
export function topSpeed(body, run) {
  const s = SURFACES[body.surface] ?? SURFACES.dirt;
  return (run ? RUN * s.runScale : WALK) * (body.depth > 0.05 ? 0.6 : 1);
}

/** input: { forward, strafe } in -1..1, run; bearing in degrees. Advances the body by dt. */
export function stepBody(b, input, bearing, dt, solids) {
  const [fx, fy] = bearingVec(bearing), [rx, ry] = bearingVec(bearing + 90);
  let wx = fx * input.forward + rx * input.strafe, wy = fy * input.forward + ry * input.strafe;
  const want = Math.min(1, Math.hypot(wx, wy)), top = topSpeed(b, input.run);
  if (want > 0) { const l = Math.hypot(wx, wy); wx = wx / l * want * top; wy = wy / l * want * top; }
  const friction = (SURFACES[b.surface] ?? SURFACES.dirt).friction;
  let accel = 14 * friction;
  if (!want && b.surface === 'shallows') accel *= 0.4; // wet stones: about 0.3 m of extra slide
  const dvx = wx - b.vx, dvy = wy - b.vy, dv = Math.hypot(dvx, dvy), k = dv > accel * dt ? accel * dt / dv : 1;
  b.vx += dvx * k; b.vy += dvy * k;

  b.atEdge = false;
  const room = edgeRoom(b.x, b.y);
  if (room < 3) { // the outward part of the motion fades out over 3 m
    const n = edgeInward(b.x, b.y), out = -(b.vx * n[0] + b.vy * n[1]);
    if (out > 0) {
      const keep = Math.max(0, room / 3), cut = out * (1 - keep);
      b.vx += n[0] * cut; b.vy += n[1] * cut;
      b.atEdge = want > 0 && room < 1.6;
    }
  }

  const x0 = b.x, y0 = b.y, len = Math.hypot(b.vx, b.vy) * dt;
  if (len > 1e-6) {
    const dx = b.vx * dt, dy = b.vy * dt;
    for (const a of TURNS) {
      const c = Math.cos(a), s = Math.sin(a), p = { x: b.x + (dx * c - dy * s) * c, y: b.y + (dx * s + dy * c) * c };
      solids.resolve(p, RADIUS, b.z, b.z + HEAD);
      const w = standing(b, p.x, p.y);
      if (!w || Math.hypot(p.x - b.x, p.y - b.y) > len + 0.12) continue;
      b.x = p.x; b.y = p.y;
      break;
    }
  }
  const w = walkAt(b.x, b.y, b.z);
  const rise = w.z - b.z;
  b.z += Math.abs(rise) < 0.004 ? rise : rise * Math.min(1, dt * (rise > 0 ? 16 : 12));
  b.surface = w.surface; b.platform = w.id; b.depth = waterDepth(b.x, b.y, w.z);
  b.moved = Math.hypot(b.x - x0, b.y - y0); b.speed = dt > 0 ? b.moved / dt : 0;
  if (dt > 0) { // walls eat the speed they block
    const mx = (b.x - x0) / dt, my = (b.y - y0) / dt;
    if (b.speed < Math.hypot(b.vx, b.vy) * 0.6) { b.vx = b.vx * 0.5 + mx * 0.5; b.vy = b.vy * 0.5 + my * 0.5; }
  }
  return b;
}

/** Put the body down at (x, y), on the topmost surface or the one nearest to z. */
export function placeBody(b, x, y, z) {
  const w = walkAt(x, y, z === undefined ? Infinity : z);
  Object.assign(b, { x, y, z: w.z, vx: 0, vy: 0, surface: w.surface, platform: w.id, depth: waterDepth(x, y, w.z), moved: 0, speed: 0, atEdge: false });
  return b;
}
