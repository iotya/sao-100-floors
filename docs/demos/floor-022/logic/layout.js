// Derived layout shared by terrain, collision, scene and sound: house frames, decks, paths, play boundary.
import { CABINS, PLANS, HOUSE, PLACES, REGISTRY_HUT, FLAGS } from './floor-data.js';
import { bearingVec } from './coords.js';
import { polyLength, polyAt, resample } from './geom2d.js';

/** House frame: f = out of the door, r = to the right when looking out of the door. */
function frame(id, x, y, z, door, w, d, opts) {
  const [fx, fy] = bearingVec(door), [rx, ry] = bearingVec(door + 90);
  return {
    id, x, y, z, door, w, d, fx, fy, rx, ry, ...opts,
    floorZ: z + opts.foundation,
    at: (f, r) => [x + fx * f + rx * r, y + fy * f + ry * r],
    to: (px, py) => [(px - x) * fx + (py - y) * fy, (px - x) * rx + (py - y) * ry],
    rect: { x, y, ux: fx, uy: fy, hu: d / 2, hv: w / 2 },
  };
}
export const HOUSES = CABINS.map(c => {
  const p = PLANS[c.plan];
  return frame(c.id, c.x, c.y, c.z, c.door, p.w, p.d, { ...c, pitch: p.pitch, annex: p.annex ?? 0, foundation: HOUSE.foundation, porch: HOUSE.porch, enterable: Boolean(c.enterable && FLAGS.c05Enterable) });
});
export const OPEN_HOUSE = HOUSES.find(h => h.id === 'c05_open');
const R = REGISTRY_HUT;
export const REGISTRY = frame('registry', R.position.x, R.position.y, R.position.z, R.door, R.size[0], R.size[1],
  { plan: 'r', pitch: 40, annex: 0, foundation: 0.2, porch: 0, chimney: null, smoke: [], lit: [], extra: 'chopping', registry: true, signText: R.signText });
export const ALL_HOUSES = [...HOUSES, REGISTRY];

const extend = (pts, a, b) => { // lengthen a polyline at its ends
  const p0 = polyAt(pts, 0), p1 = polyAt(pts, polyLength(pts));
  return [[p0.x - p0.tx * a, p0.y - p0.ty * a], ...pts.slice(1, -1), [p1.x + p1.tx * b, p1.y + p1.ty * b]];
};
const [dx, dy] = bearingVec(PLACES.deck.longAxisBearing);
const pierEnd = PLACES.mainPier.pts[1], pierDir = polyAt(PLACES.mainPier.pts, 1);
const trail = PLACES.forestTrail.pts, bridge = PLACES.logBridge;
const bt = Math.hypot(trail[3][0] - trail[5][0], trail[3][1] - trail[5][1]);
export const BRIDGE_DIR = [(trail[5][0] - trail[3][0]) / bt, (trail[5][1] - trail[3][1]) / bt];

// Landing: a short arm from the boardwalk toward the trail, then five steps down.
const land = [PLACES.landing.x, PLACES.landing.y], armEnd = [108.9, -17.6], stairEnd = [109.5, -20.2];

/** Walkable timber surfaces. strip: polyline with half width; rect: oriented rectangle. ramp: z runs z -> z1. */
export const DECKS = [
  { id: 'deck', kind: 'rect', x: PLACES.deck.x, y: PLACES.deck.y, ux: dx, uy: dy, hu: 7, hv: 4, z: PLACES.deck.z },
  { id: 'pier', kind: 'strip', pts: extend(PLACES.mainPier.pts, 4.7, 0), half: 1.2, z: PLACES.mainPier.z },
  { id: 'pierEnd', kind: 'rect', x: pierEnd[0], y: pierEnd[1], ux: pierDir.tx, uy: pierDir.ty, hu: 3, hv: 3, z: PLACES.mainPier.z },
  { id: 'sidePier', kind: 'strip', pts: PLACES.sidePier.pts, half: 0.8, z: PLACES.sidePier.z },
  { id: 'boardwalk', kind: 'strip', pts: extend(PLACES.boardwalk.pts, 1.6, 16), half: 1.1, z: PLACES.boardwalk.z },
  { id: 'landingArm', kind: 'strip', pts: [land, armEnd], half: 1.0, z: 0.9 },
  { id: 'landingStairs', kind: 'strip', pts: [armEnd, stairEnd], half: 0.9, z: 0.9, z1: 0.42, ramp: true, steps: 5 },
  { id: 'hutWalk', kind: 'strip', pts: [[38, 9.4], [38, REGISTRY.y + REGISTRY.d / 2 + 0.05]], half: 1.0, z: 0.9 },
  ...(FLAGS.hasStream ? [{ id: 'logBridge', kind: 'strip', half: bridge.width / 2, z: bridge.z,
    pts: [-1, 1].map(s => [bridge.x + BRIDGE_DIR[0] * s * bridge.length / 2, bridge.y + BRIDGE_DIR[1] * s * bridge.length / 2]) }] : []),
];

/** Ground paths. dirt = packed earth, pebble = shore stones, trail = trodden needles, track = faint footpath. */
export const PATHS = [
  { id: 'villageLane', kind: 'dirt', half: PLACES.villageLane.width / 2, pts: [[-86, -39], ...PLACES.villageLane.pts, [-24, 19.5]] },
  { id: 'westShorePath', kind: 'pebble', half: PLACES.westShorePath.width / 2, pts: [[-29, 21], ...PLACES.westShorePath.pts] },
  { id: 'forestTrail', kind: 'trail', half: PLACES.forestTrail.width / 2 + 0.15, pts: [stairEnd, ...trail.slice(1), [-87, -44]] },
  { id: 'trackEast', kind: 'track', half: 0.8, pts: [[-27, 11], [-14, 2], [2, 0], [20, -10], [30, -14], [46, -15], [61, -14]] },
  { id: 'trackSouth', kind: 'track', half: 0.8, pts: [[-14, 2], [-21, -20], [-27, -44], [-33, -50]] },
  { id: 'trackWest', kind: 'track', half: 0.9, pts: [[-94, -30], [-99, -16]] },
  { id: 'trackSouthWest', kind: 'track', half: 0.8, pts: [[-94, -46], [-101, -57]] },
  { id: 'laneWest', kind: 'dirt', half: 1.7, pts: [[-94, -38], [-112, -42], [-128, -44]] },
];
/** Guided walk, used by the tests: every leg of the loop in the design. */
export const ROUTES = {
  plazaToDeck: [[-86, -36], [-76, -30], [-30, 14], [-23, 21]],
  pier: [[-20, 24], [-15, 29], [11.6, 64.2]],
  boardwalk: [[-23, 21], [-15, 21.6], [-12, 21], [16, 16], [56, 5], [94, -6], [108, -11.5]],
  boardwalkToClearing: [[108, -11.5], armEnd, stairEnd, ...trail.slice(1, 8), [-28.5, -106.2]],
  clearingToPlaza: [[-28.5, -106.2], [-30.5, -102.4], [-38, -100.8], ...trail.slice(9), [-87, -44], [-86, -36]],
  westShore: [[-23, 21], [-29, 21], ...PLACES.westShorePath.pts],
  sidePier: [[-66, 78], [-61, 80.6], [-47.5, 85.4]],
};

/** Edge of v0.1. The lake side needs no edge: deep water stops the player. */
export const PLAY_AREA = [
  [-90, 119], [-58, 126], [24, 92], [121.2, 2], [121.2, -30], [127, -48], [123, -74], [106, -97], [84, -100], [50, -114], [8, -121],
  [-34, -118], [-68, -103], [-98, -84], [-119, -74], [-119, -44], [-116, 0], [-92, 14], [-78, 46], [-86, 84],
];

/** Small steps from the ground to a house floor. */
export const PORCHES = HOUSES.map(h => ({
  id: `${h.id}:porch`, house: h,
  floor: { kind: 'rect', x: h.at(h.d / 2 + h.porch / 2, 0)[0], y: h.at(h.d / 2 + h.porch / 2, 0)[1], ux: h.fx, uy: h.fy, hu: h.porch / 2 + 0.02, hv: h.w / 2 - 0.35, z: h.floorZ },
  steps: { kind: 'strip', pts: [h.at(h.d / 2 + h.porch, 0), h.at(h.d / 2 + h.porch + 0.95, 0)], half: 0.75, z: h.floorZ, z1: h.z + 0.04, ramp: true, steps: 3 },
}));

export const samplePath = (pts, step = 0.5) => resample(pts, step);
