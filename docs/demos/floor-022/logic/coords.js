// The only place where local floor-block coordinates become Three.js coordinates.
// local: x east, y north, z up, metres, origin at the block centre. Three: X = x, Y = z, Z = -y.
// Bearings are compass bearings: 0 = north, 90 = east, clockwise.
export const BLOCK_ORIGIN = Object.freeze({ x: -878, y: -448 }); // block centre in floor coordinates

const D2R = Math.PI / 180;

export const toThree = (x, y, z = 0) => ({ x, y: z, z: -y });
export const toLocal = (X, Y, Z) => ({ x: X, y: -Z, z: Y });
export const localToFloor = (x, y) => ({ x: x + BLOCK_ORIGIN.x, y: y + BLOCK_ORIGIN.y });
export const floorToLocal = (x, y) => ({ x: x - BLOCK_ORIGIN.x, y: y - BLOCK_ORIGIN.y });

/** Compass bearing (deg) -> unit vector [east, north]. */
export const bearingVec = deg => [Math.sin(deg * D2R), Math.cos(deg * D2R)];
/** [east, north] -> compass bearing in 0..360. */
export const bearingOf = (dx, dy) => (Math.atan2(dx, dy) / D2R + 360) % 360;
/** Compass bearing -> rotation about Three's +Y for an object whose front is -Z. */
export const bearingToYaw = deg => -deg * D2R;
/** Signed smallest difference a - b in degrees, -180..180. */
export const angleDiff = (a, b) => ((a - b + 540) % 360 + 360) % 360 - 180;
