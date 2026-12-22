// The door of the one cabin you can enter: 0.8 s for 95 degrees, and it never shuts on somebody standing in it.
import { OPEN_HOUSE } from './layout.js';
import { openingsOf, wallFrame } from './house-plan.js';

export const DOOR_TIME = 0.8, DOOR_ANGLE = 95 * Math.PI / 180;
export const DOOR_SPOT = OPEN_HOUSE ? (() => { const o = openingsOf(OPEN_HOUSE).find(q => q.type === 'door'), w = wallFrame(OPEN_HOUSE, 'front'), [x, y] = OPEN_HOUSE.at(w.f, o.u); return { x, y, z: OPEN_HOUSE.floorZ }; })() : null;

/** collider: the door's box in the solids, or null when the cabin is closed for good. */
export function createDoor(collider) {
  let want = 0, at = 0;
  return {
    get open() { return want === 1; }, get amount() { return at; },
    /** Swing angle in radians, eased. */
    get angle() { const t = at * at * (3 - 2 * at); return t * DOOR_ANGLE; },
    /** Returns 'open', 'close' or null when someone stands in the way. */
    toggle(player) {
      if (!collider) return null;
      if (want && Math.hypot(player.x - DOOR_SPOT.x, player.y - DOOR_SPOT.y) < 0.75) return null;
      want = 1 - want; collider.on = want === 0; return want ? 'open' : 'close';
    },
    set(open) { if (!collider) return; want = at = open ? 1 : 0; collider.on = !open; },
    update(dt) { const d = want - at; if (d) at = Math.abs(d) <= dt / DOOR_TIME ? want : at + Math.sign(d) * dt / DOOR_TIME; return at; },
  };
}
