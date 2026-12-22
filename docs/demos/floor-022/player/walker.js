// The visitor: walking, looking, sitting down and standing up. No DOM and no renderer, so the tests drive it too.
import { EYE, createBody, placeBody, stepBody } from '../logic/movement.js';
import { CALM_AFTER, SIT_TIME, clampLook, seatById, seatEye, standSpot } from '../logic/seats.js';
import { angleDiff } from '../logic/coords.js';
import { SPAWN } from '../logic/floor-data.js';
import { indoors } from '../logic/zones.js';
import { clamp, lerp } from '../logic/noise.js';

const STRIDE = { walk: 0.72, run: 0.95 }, RISE_TIME = 0.45, MAX_STEP = 1 / 30;
const ease = t => t * t * (3 - 2 * t);

export function createWalker(solids, { bob = true } = {}) {
  const body = createBody(SPAWN), eye = { x: SPAWN.x, y: SPAWN.y, z: SPAWN.z + EYE }, from = { x: 0, y: 0, z: 0, bearing: 0, pitch: 0 };
  let bearing = SPAWN.bearing, pitch = SPAWN.pitch, seat = null, move = 1, span = SIT_TIME, seated = 0, stride = 0, sway = 0;
  placeBody(body, SPAWN.x, SPAWN.y);
  const w = {
    body, eye, bob,
    get bearing() { return bearing; }, get pitch() { return pitch; }, get seat() { return seat; },
    /** Seconds since sitting down; the interface fades after CALM_AFTER. */
    get calm() { return seat !== null && seated > CALM_AFTER; },
    get x() { return seat ? seat.x : body.x; }, get y() { return seat ? seat.y : body.y; }, get z() { return seat ? seat.z : body.z; },
    /** Relative look input, degrees. */
    turn(db, dp) { if (move < 1 && seat) return; w.look(bearing + db, pitch + dp); },
    look(b, p) { if (seat) ({ bearing: b, pitch: p } = clampLook(seat, b, p)); bearing = (b % 360 + 360) % 360; pitch = clamp(p, -80, 80); },
    teleport(x, y, z) { seat = null; move = 1; placeBody(body, x, y, z); Object.assign(eye, { x, y, z: body.z + EYE }); stride = 0; },
    sit(id, at = null) {
      const s = seatById(id); if (!s) return false;
      Object.assign(from, eye, { bearing, pitch }); const spot = standSpot(s, solids, at ?? body); placeBody(body, spot.x, spot.y, spot.z + 0.05);
      seat = s; move = 0; span = SIT_TIME; seated = 0; return true;
    },
    stand() { if (!seat) return false; Object.assign(from, eye, { bearing, pitch }); seat = null; move = 0; span = RISE_TIME; return true; },
    /** input: { forward, strafe, run }. Returns what happened: { step: surface | null, atEdge }. */
    update(dt, input) {
      const pushing = Math.hypot(input.forward, input.strafe) > 0.2; let step = null, atEdge = false;
      if (seat && move >= 1 && pushing) w.stand();
      const turning = move < 1; if (turning) move = Math.min(1, move + dt / span);
      if (seat) {
        seated += dt; const e = seatEye(seat), k = ease(move);
        for (const a of ['x', 'y', 'z']) eye[a] = lerp(from[a], e[a], k);
        if (turning) { bearing = (from.bearing + angleDiff(seat.facing, from.bearing) * k + 360) % 360; pitch = lerp(from.pitch, 0, k); }
        return { step, atEdge };
      }
      if (move >= 1) for (let left = dt; left > 1e-9; left -= MAX_STEP) {
        stepBody(body, input, bearing, Math.min(left, MAX_STEP), solids); atEdge ||= body.atEdge; stride += body.moved;
        if (stride >= (body.speed > 2.2 ? STRIDE.run : STRIDE.walk)) { stride = 0; step = body.surface; }
      }
      if (body.speed < 0.05) stride = Math.max(stride, 0.4); // the first step comes quickly after a stop
      sway += body.speed * dt; const lift = w.bob ? Math.sin(sway / STRIDE.walk * Math.PI * 2) * 0.011 * Math.min(1, body.speed / 1.6) : 0, k = ease(move);
      eye.x = lerp(from.x, body.x, k); eye.y = lerp(from.y, body.y, k); eye.z = lerp(from.z, body.z + EYE, k) + lift;
      return { step, atEdge };
    },
    get indoor() { return indoors(w.x, w.y); },
  };
  return w;
}
