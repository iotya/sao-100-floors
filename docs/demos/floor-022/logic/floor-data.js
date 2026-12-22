// Floor 22 block data. Every coordinate is copied from floors/floor-022/map.yaml (demo_v0_1 and lake.outline);
// tests/floor-data.test.mjs compares the two. All values are proposals awaiting the floor keeper.
// Local coordinates (metres): see coords.js.

/** Single switches for the proposals the floor keeper may turn off. */
export const FLAGS = {
  hasStream: true,        // owner question 7: the stream; off = the log bridge becomes flat path
  c05Enterable: true,     // owner question 8: the cabin you can enter
  proposedSounds: true,   // owner question 10: stream, fire and packed-dirt footsteps (menu default)
};

export const BLOCK = { half: 130 };
export const WATER_Z = 0;

// lake.outline.control_points, floor coordinates, clockwise from the south-west cove
export const LAKE_OUTLINE = [
  [-900, -420], [-952, -318], [-1080, -120], [-1150, 250], [-950, 700], [-520, 1020], [-330, 1180], [-180, 1420], [40, 1180],
  [500, 1080], [980, 880], [1350, 450], [1300, -50], [1000, -420], [500, -640], [0, -660], [-480, -580], [-748, -474],
];
// Proposal. slab, truss, bay: enlarged from 25, 12 and 48 m after the first browser review, so the steelwork reads from the pier.
export const UPPER_RIM = { centerFloor: [0, 0], radius: 3900, z: 395, slab: 72, truss: 56, bay: 110, rail: 10, rib: 16, chord: 11, brace: 9 };

export const SHORELINE = [[-74, 130], [-62, 92], [-46, 58], [-22, 28], [14, 10], [56, -2], [96, -14], [130, -26]];

export const SPAWN = { x: -86, y: -36, z: 4.0, bearing: 47, pitch: -3 };

export const PLACES = {
  plaza: { x: -86, y: -36, z: 4.0, diameter: 24 },
  villageLane: { pts: [[-76, -30], [-30, 14]], width: 3.5 },
  deck: { x: -20, y: 24, z: 1.0, size: [14, 8], longAxisBearing: 122 },
  mainPier: { pts: [[-14, 30], [13, 66]], z: 1.0, width: 2.4, end: [6, 6] },
  sidePier: { pts: [[-60, 81], [-46, 86]], z: 0.8, width: 1.6 },
  westShorePath: { pts: [[-38, 30], [-58, 58], [-70, 88], [-78, 114]], width: 1.6 },
  boardwalk: { pts: [[-12, 21], [16, 16], [56, 5], [94, -6], [122, -17]], z: 0.9, width: 2.2 },
  landing: { x: 108, y: -12 },
  stream: { pts: [[66, -130], [74, -104], [88, -80], [98, -54], [102, -32], [100, -15]], width: [1.6, 2.4], bed: 0.9 },
  forestTrail: {
    pts: [[110, -22], [116, -44], [112, -68], [98, -84], [84, -87], [72, -90], [42, -102], [6, -110], [-32, -104], [-62, -88], [-84, -66], [-88, -50]],
    z: [0.4, 1.5, 3.9, 5.5, 6.0, 6.4, 7.9, 10.2, 12.1, 9.1, 6.6, 5.1], width: 1.2,
  },
  logBridge: { x: 84, y: -87, z: 6.3, length: 7, width: 1.2 },
  clearing: { x: -32, y: -104, z: 12.1, radius: 9 },
};

// plan: a = 6x8, b = 7x9, c = 7x10 with a lean-to. chimney: side wall it stands on (l, r) or back (b).
// extra: what leans on or hangs from this house. windows are lit at night (9 of 12) and dusk (5).
export const CABINS = [
  { id: 'c01', x: -74, y: -9, z: 2.8, door: 136, plan: 'b', chimney: 'l', smoke: ['dawn', 'dusk', 'night'], lit: ['dusk', 'night'], extra: 'woodpile' },
  { id: 'c02', x: -55, y: -29, z: 2.6, door: 316, plan: 'a', chimney: 'r', smoke: [], lit: [], extra: 'lumber' },
  { id: 'c03', x: -57, y: 6, z: 1.8, door: 136, plan: 'a', chimney: 'l', smoke: ['dawn', 'day', 'dusk', 'night'], lit: ['dusk', 'night'], extra: 'net' },
  { id: 'c04', x: -39, y: -13, z: 1.9, door: 316, plan: 'b', chimney: 'r', smoke: ['dawn', 'dusk'], lit: ['night'], extra: 'barrel' },
  { id: 'c05_open', x: -46, y: 26, z: 1.2, door: 100, plan: 'a', chimney: 'r', smoke: ['dawn', 'dusk', 'night'], lit: ['dusk', 'night'], extra: 'creel', enterable: true },
  { id: 'c06', x: 4, y: -8, z: 1.2, door: 10, plan: 'a', chimney: 'l', smoke: ['dawn', 'dusk', 'night'], lit: ['dusk', 'night'], extra: 'net' },
  { id: 'c07', x: 22, y: -20, z: 1.4, door: 10, plan: 'c', chimney: 'l', smoke: ['day'], lit: ['night'], extra: 'woodpile' },
  { id: 'c08', x: 64, y: -24, z: 1.2, door: 15, plan: 'a', chimney: 'r', smoke: [], lit: ['night'], extra: 'barrel' },
  { id: 'c09', x: -14, y: -36, z: 2.3, door: 330, plan: 'c', chimney: 'r', smoke: ['dawn', 'dusk', 'night'], lit: ['dusk', 'night'], extra: 'woodpile' },
  { id: 'c10', x: -30, y: -58, z: 5.1, door: 340, plan: 'b', chimney: 'l', smoke: ['dawn', 'day', 'dusk'], lit: ['night'], extra: 'lumber' },
  { id: 'c11', x: -104, y: -12, z: 4.5, door: 110, plan: 'b', chimney: 'l', smoke: [], lit: [], extra: 'creel' },
  { id: 'c12', x: -108, y: -62, z: 7.1, door: 60, plan: 'c', chimney: 'r', smoke: [], lit: [], extra: 'woodpile' },
];
export const PLANS = { a: { w: 6, d: 8, pitch: 40 }, b: { w: 7, d: 9, pitch: 38 }, c: { w: 7, d: 10, pitch: 38, annex: 2.4 } };
export const HOUSE = {
  wall: 2.6, log: 0.28, foundation: 0.5, eave: 0.7, porch: 1.5, corner: 0.3,
  door: { w: 0.95, h: 2.0 }, window: { w: 0.9, h: 1.0, sill: 0.85 }, chimney: { size: 0.9, above: 0.8 },
};
// @bruceko's registry hut: exterior only. The board over the door shows a burnt-in open ledger and no words;
// the wording waits for the keeper and @bruceko (question 9).
export const REGISTRY_HUT = { position: { x: 38, y: -8, z: 0.9 }, size: [4.5, 5.5], door: 0, signText: '' };

// Seats. eye = seated eye height above z.
export const SEATS = [
  { id: 'seat_pier_end', x: 13, y: 66, z: 1.0, facing: 50, eye: 1.05 },
  { id: 'seat_boardwalk_edge', x: 56, y: 5, z: 0.9, facing: 20, eye: 0.8 },
  { id: 'seat_clearing_log', x: -32, y: -104, z: 12.1, facing: 15, eye: 1.05 },
  { id: 'seat_cabin_window', x: -43, y: 28, z: 1.7, facing: 56, eye: 1.05, cabin: 'c05_open' },
];
export const TELEPORT_GATE = { sourceHeight: 14, height: 9 }; // owner question 5
export const TREE_COUNT = 550;

/** Direction of the labyrinth tower from the block (sound only; its height has no spec). */
export const LABYRINTH_BEARING = 56;
