// 把地形、板格、門列、建物與碰撞體組成一份「世界平面」。不含 Three，Node 可直接用。
import {
  PLAZA, TEMPLE as T, FIELD_ENTRY as FE, NORTH_PLATFORM as NP, SLOPE_MOUTH as SM, THOUSAND_GATES as G, LAST_GATE, INNER_STAGE, LIFT,
  STONE_STEPS as SS, PLAYER, CLIFF_LINE,
} from '../config/zones.js';
import { FIELD } from '../config/field-spec.js';
import { createField } from './field.js';
import { createStageBoards } from './stage-boards.js';
import { createGatePath } from './gates.js';
import { createHouses, SHOP, cliffX, slopeRamp } from './town-plan.js';
import { createTerrain } from './terrain.js';
import { createCollision } from './collision.js';

/** 本堂外陣 16 根柱、山門 8 根柱、燈棚等共用的柱位（規格座標）。 */
export const HALL_POSTS = [59.6, 64.2, 68.8, 73.2].flatMap((x) => [163.6, 169, 175, 180.4].map((y) => [x, y]));
export const GATE_POSTS = [25.8, 29.2, 32.8, 36.2].flatMap((x) => [143.2, 148.8].map((y) => [x, y]));
export const BELL_POSTS = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [T.bell.x + a * 2.75, T.bell.y + b * 2.75]);
/** 三間棚：由良的主棚，加上堆貨與堆燈的兩間。 */
export const SHEDS = [
  { x: -8.4, y: 441.4, w: 5.6, d: 4.2, h: 3.1, yaw: -Math.PI / 2 },
  { x: -9.2, y: 436.4, w: 4.0, d: 3.2, h: 2.7, yaw: -Math.PI / 2 },
  { x: 9.4, y: 442.6, w: 4.4, d: 3.4, h: 2.8, yaw: Math.PI / 2 },
];
export const NPC_SPOTS = Object.freeze({
  soji: { pos: [-5.2, 80.4, 6.6], yaw: -Math.PI / 2 },
  sumi: { pos: [23.9, 182.6, 17], yaw: -2.3 },
  yura: { pos: [-7.42, 440.2, 12], yaw: -Math.PI / 2 },
});
/** 板屋門口與石階口試音架的三片樣板：正音、走音、巢。 */
export const SAMPLE_BOARDS = Object.freeze({
  shop: [[1.0, 79.2], [1.0, 81.0], [1.0, 82.8]].map(([x, y]) => [x, y, slopeRamp(y)]),
  rack: [[17.4, 254.6, 8], [18.8, 254.6, 8], [20.2, 254.6, 8]],
  states: ['tuned', 'detuned_sharp', 'nest'],
});

export function createWorldPlan({ seed = FIELD.seed } = {}) {
  let arena = null;
  const field = createField({ seed }), stageBoards = createStageBoards(), gatePath = createGatePath(), houses = createHouses();
  const terrain = createTerrain({ field, stageBoards, gatePath, getArena: () => arena });
  const col = createCollision({ groundAt: terrain.groundAt, stepUp: PLAYER.stepUp, maxDrop: PLAYER.maxDrop });
  const wall = (ax, ay, bx, by, t, y0, y1, tag) => col.addWall(ax, -ay, bx, -by, t, y0, y1, tag);
  const post = (x, y, r, y0, y1, tag) => col.addCircle(x, -y, r, y0, y1, tag);

  // 町
  for (const h of houses) col.addBox(h.x, -h.y, h.w / 2, h.d / 2, h.yaw, h.base, h.z + h.h + 3, 'house');
  const S = SHOP;
  wall(S.x0, S.y0, S.x0, S.y1, 0.3, 5, 11, 'shop'); wall(S.x0, S.y1, S.x1, S.y1, 0.3, 5, 11, 'shop'); wall(S.x0, S.y0, S.x1, S.y0, 0.3, 5, 11, 'shop');
  wall(S.x1, S.y0, S.x1, S.doorY0, 0.3, 5, 11, 'shop'); wall(S.x1, S.doorY1, S.x1, S.y1, 0.3, 5, 11, 'shop');
  col.addBox(-4.4, -80.4, 0.42, 1.5, 0, 6, 7.5, 'bench');
  for (const [x, y, z] of SAMPLE_BOARDS.shop) col.addBox(x, -y, 0.42, 0.5, 0, z - 1, z + 0.9, 'sample');
  wall(15.7, PLAZA.y0, 15.7, 22, 0.3, -2, 1.1, 'rail');
  wall(15.7, 22, cliffX(60) - 0.45, 60, 0.3, -2, 5.6, 'rail');
  for (let y = 3; y <= 58; y += 6) if (y > 22) post(cliffX(y) > 15.7 ? 15.05 : cliffX(y) - 1.1, y, 0.16, -2, 12, 'lamp');
  col.addBox(-12, 4, 2.4, 2.4, 0, -1, 4, 'stair-pavilion');
  for (const x of [-2.5, 2.5]) post(x, -0.8, 0.34, -1, 6, 'warp-post');
  post(-7.4, 9.5, 0.16, -1, 4, 'lamp');

  // 寺
  for (const [x, y] of GATE_POSTS) post(x, y, 0.36, 13, 26, 'gate-post');
  const C = T.court;
  for (const [a, b, c, d] of [[C.x0, C.y0, 25.2, C.y0], [36.8, C.y0, C.x1, C.y0], [C.x0, C.y0, C.x0, C.y1], [C.x0, C.y1, 36, C.y1], [40, C.y1, C.x1, C.y1], [C.x1, C.y0, C.x1, 163], [C.x1, 181, C.x1, C.y1]]) wall(a, b, c, d, 0.5, 13, 17, 'court-wall');
  wall(25.3, 142, 25.3, 152, 0.4, 12, 17, 'court-wall'); wall(36.7, 142, 36.7, 152, 0.4, 12, 17, 'court-wall');
  post(38, 172, 1.0, 14, 17, 'censer');
  for (const [x, y] of BELL_POSTS) post(x, y, 0.24, 16, 25, 'bell-post');
  post(T.bell.x, T.bell.y, 0.85, 18, 21.5, 'bell');
  const b = T.bell, bh = b.half - 0.15;
  wall(b.x - bh, b.y - bh, b.stairX0 - 0.1, b.y - bh, 0.2, 15.5, 17.9, 'bell-rail'); wall(b.stairX1 + 0.1, b.y - bh, b.x + bh, b.y - bh, 0.2, 15.5, 17.9, 'bell-rail');
  wall(b.x - bh, b.y - bh, b.x - bh, b.y + bh, 0.2, 15.5, 17.9, 'bell-rail'); wall(b.x + bh, b.y - bh, b.x + bh, b.y + bh, 0.2, 15.5, 17.9, 'bell-rail'); wall(b.x - bh, b.y + bh, b.x + bh, b.y + bh, 0.2, 15.5, 17.9, 'bell-rail');
  for (const [x, y] of HALL_POSTS) post(x, y, 0.34, 15, 22, 'hall-post');
  col.addBox(66, -159.4, 8, 3.4, 0, 15, 22, 'hall-room'); col.addBox(66, -184.6, 8, 3.4, 0, 15, 22, 'hall-room');
  const st = T.stage;
  wall(st.x0, st.y0 + 0.25, st.x1, st.y0 + 0.25, 0.25, 15, 16.8, 'stage-rail'); wall(st.x0, st.y1 - 0.25, st.x1, st.y1 - 0.25, 0.25, 15, 16.8, 'stage-rail');
  wall(st.x1 - 0.25, st.y0, st.x1 - 0.25, st.y1, 0.25, 15, 16.8, 'stage-rail');
  wall(st.x0, st.y0, st.x0, 163, 0.25, 15, 16.8, 'stage-rail'); wall(st.x0, 181, st.x0, st.y1, 0.25, 15, 16.8, 'stage-rail');
  post(36, 192, 0.24, 14, 19, 'north-gate'); post(40, 192, 0.24, 14, 19, 'north-gate');

  // 石階口與板原
  const P = FE.platform, F = FE.stairs;
  wall(P.x0, P.y0, P.x0, P.y1, 0.35, 5, 8.9, 'entry-rail'); wall(P.x1, P.y0, P.x1, P.y1, 0.35, 5, 8.9, 'entry-rail');
  wall(P.x0, P.y1, F.x0, P.y1, 0.35, 5, 8.9, 'entry-rail'); wall(F.x1, P.y1, P.x1, P.y1, 0.35, 5, 8.9, 'entry-rail');
  wall(F.x0, F.y0, F.x0, F.y1, 0.3, 4, 8.2, 'entry-rail'); wall(F.x1, F.y0, F.x1, F.y1, 0.3, 4, 8.2, 'entry-rail');
  wall(P.x0, P.y0, 11.6, P.y0, 0.35, 5, 8.9, 'entry-rail'); wall(16.6, P.y0, P.x1, P.y0, 0.35, 5, 8.9, 'entry-rail');
  col.addBox(18.8, -254.6, 2.2, 0.34, 0, 8, 9.3, 'rack');
  for (const [x, y] of FIELD.markers) post(x, y, 0.34, -1, 9.5, 'marker');
  // 坂口
  const R = SM.rect;
  wall(R.x0, R.y0, NP.x0, R.y0, 0.4, 11, 13.2, 'mouth-rail'); wall(NP.x1, R.y0, R.x1, R.y0, 0.4, 11, 13.2, 'mouth-rail');
  wall(R.x0, R.y0, R.x0, R.y1, 0.4, 11, 13.2, 'mouth-rail'); wall(R.x1, R.y0, R.x1, R.y1, 0.4, 11, 13.2, 'mouth-rail');
  wall(R.x0, R.y1, -2.2, R.y1, 0.4, 11, 13.2, 'mouth-rail'); wall(2.2, R.y1, R.x1, R.y1, 0.4, 11, 13.2, 'mouth-rail');
  col.addBox(-6.7, -440.2, 0.42, 1.1, 0, 12, 12.95, 'table');
  for (const s of SHEDS) {
    const co = Math.cos(s.yaw), si = Math.sin(s.yaw);
    for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const lx = a * s.w / 2 * 0.92, lz = c * s.d / 2 * 0.92;
      col.addCircle(s.x + lx * co + lz * si, -s.y - lx * si + lz * co, 0.12, 12, 12 + s.h, 'shed-post');
    }
  }
  col.addBox(8, -438, 1.9, 0.2, 0, 12, 14, 'night-rack');
  for (const n of Object.values(NPC_SPOTS)) post(n.pos[0], n.pos[1], 0.28, n.pos[2] - 0.5, n.pos[2] + 1.8, 'npc');
  const rope = wall(-1.75, 445.2, 1.75, 445.2, 0.16, 12, 13.3, 'seal-rope');

  // 千門坂
  for (const g of gatePath.gates) {
    const co = Math.cos(g.yaw), si = Math.sin(g.yaw), half = G.width / 2 + G.postRadius;
    for (const k of [-1, 1]) col.addCircle(g.x + co * half * k, g.z - si * half * k, G.postRadius + 0.05, g.y - 1, g.y + 5, 'gate');
  }
  const L = LAST_GATE.rect, IC = INNER_STAGE.column;
  wall(L.x0, L.y0, 33.9, L.y0, 0.4, 41, 43, 'mouth-rail'); wall(39.6, L.y0, L.x1, L.y0, 0.4, 41, 43, 'mouth-rail');
  wall(L.x0, L.y0, L.x0, L.y1, 0.4, 41, 43, 'mouth-rail'); wall(L.x0, L.y1, LIFT.gate[0][0], L.y1, 0.4, 41, 43, 'mouth-rail'); wall(LIFT.gate[1][0], L.y1, L.x1, L.y1, 0.4, 41, 43, 'mouth-rail');
  wall(L.x1, L.y0, L.x1, 622.1, 0.4, 41, 43, 'mouth-rail'); wall(L.x1, 625.9, L.x1, L.y1, 0.4, 41, 43, 'mouth-rail');
  // 登層鋼柱：外殼是一圈牆，東南面留門；橋板兩側有欄杆。擊破之前，平台邊的柵門與柱門都關著
  const gapA = Math.asin((LIFT.half + 0.2) / IC.r), turn = 2 * Math.PI - gapA * 2, ringAt = (i) => { const a = LIFT.yaw + gapA + turn * i / 26, r = IC.r - 0.25; return [IC.x + Math.sin(a) * r, IC.y - Math.cos(a) * r]; };
  for (let i = 0; i < 26; i++) wall(...ringAt(i), ...ringAt(i + 1), 0.5, 20, 216, 'ascent-column');
  for (const s of [-1, 1]) {
    wall(...LIFT.at(0.45, s * (LIFT.half + 0.2)), ...LIFT.at(-LIFT.depth, s * (LIFT.half + 0.2)), 0.4, 41, 47, 'lift-wall');
    wall(...LIFT.at(0.45, s * LIFT.bridge), ...LIFT.at(LIFT.lead(s * LIFT.bridge), s * LIFT.bridge), 0.12, 41, 43.1, 'bridge-rail');
  }
  wall(...LIFT.at(-LIFT.depth, -LIFT.half), ...LIFT.at(-LIFT.depth, LIFT.half), 0.3, 41, 47, 'lift-wall');
  const shut = [wall(...LIFT.gate[0], ...LIFT.gate[1], 0.24, 41, 43.4, 'column-gate'), wall(...LIFT.at(0.3, -LIFT.half), ...LIFT.at(0.3, LIFT.half), 0.3, 41, 47, 'column-door')];

  return {
    field, stageBoards, gatePath, houses, terrain, collision: col, rope, /** 擊破之後打開往柱門的柵門與門。 */ openColumn(on) { for (const c of shut) c.enabled = !on; }, cliffLine: CLIFF_LINE, steps: SS,
    groundAt: terrain.groundAt, zoneAt: terrain.zoneAt, moveCircle: col.moveCircle,
    /** 腳下的板（木板才會響）：萬板原與大舞台共用。 */
    plateAt: (x, z) => field.plateAt(x, z) ?? stageBoards.plateAt(x, z),
    plateById: (id) => (id?.startsWith('s-') ? stageBoards.byId(id) : field.byId(id)),
    setArena(a) { arena = a; },
    get arena() { return arena; },
  };
}
