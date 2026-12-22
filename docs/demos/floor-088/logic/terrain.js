// 地面高度的唯一來源：groundAt(x, z, fromY)。畫面、玩家、怪物與測試都問它。
import {
  PLAZA, SLOPE, TEMPLE as T, STONE_STEPS as SS, FIELD_ENTRY as FE, NORTH_PLATFORM, SLOPE_MOUTH, THOUSAND_GATES as G,
  LAST_GATE, INNER_STAGE, LIFT, ZONES as Z,
} from '../config/zones.js';
import { cliffX, slopeCenterX, slopeHeight, profileHeight, SHOP } from './town-plan.js';
import { sampleLine, projectOnLine } from './polyline.js';

export const LIP_DEPTH = 0.32;
const inRect = (r, x, y) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
const NONE = Object.freeze({ y: -60, kind: 'none', zone: null });

export function createTerrain({ field, stageBoards, gatePath, getArena = () => null }) {
  const stepLine = sampleLine([[38, 190, 15], ...SS.line, [14, 247, 8]], 0.5);
  const at = (y, kind, zone, extra) => ({ y, kind, zone, ...extra });

  function innerStage(x, sy, fromY) {
    const s = getArena()?.surfaceAt(x, -sy, fromY);
    if (getArena()) return s ? at(s.y, 'wood', Z.innerStage, { plateId: s.cell != null ? `a-${s.cell.id ?? s.cell}` : undefined, hole: !!s.broken }) : NONE;
    return at(INNER_STAGE.rect.z, 'wood', Z.innerStage);
  }
  function temple(x, y) {
    if (inRect(T.stage, x, y)) return at(T.stage.z, 'wood', Z.stage, { plateId: stageBoards.plateAt(x, -y)?.id });
    if (inRect(T.hall, x, y)) return at(T.hall.z, 'stone', Z.temple);
    const h = T.hallSteps;
    if (x > h.x0 && x < h.x1 && y > 163 && y < 181) return at(T.court.z + Math.ceil((x - h.x0) / (h.x1 - h.x0) * h.n) * 0.2, 'stone', Z.temple);
    const b = T.bell;
    if (Math.abs(x - b.x) <= b.half && Math.abs(y - b.y) <= b.half) return at(b.z, 'stone', Z.temple);
    if (x >= b.stairX0 && x <= b.stairX1 && y > b.stairY0 && y < b.y - b.half) return at(T.court.z + Math.ceil((y - b.stairY0) / (b.y - b.half - b.stairY0) * b.stairs) * 0.2, 'stone', Z.temple);
    if (inRect(T.court, x, y)) return at(T.court.z, 'stone', Z.temple);
    return null;
  }
  function town(x, y) {
    if (inRect({ x0: PLAZA.x0 + 0.5, x1: PLAZA.x1 - 0.5, y0: PLAZA.y0 + 0.3, y1: PLAZA.y1 }, x, y)) return at(0, 'stone', Z.gate);
    if (y < PLAZA.y1 || y > 152) return null;
    if (inRect(SHOP, x, y)) return at(SHOP.z, 'wood-dead', Z.slope);
    if (x >= SHOP.x1 && x <= SHOP.x1 + 0.9 && y > SHOP.doorY0 && y < SHOP.doorY1) return at((SHOP.z + slopeHeight(y)) / 2, 'stone', Z.slope);
    const cx = slopeCenterX(y);
    if (y > 140) return Math.abs(x - 31) <= 5.6 ? at(slopeHeight(y), 'stone', y > 142 ? Z.temple : Z.slope) : null;
    const west = y > SHOP.yardY0 && y < SHOP.yardY1 ? SHOP.x1 : cx - 5.1;
    const east = y < 60 ? Math.min(15.4, cliffX(y) - 0.7) : Math.min(cx + 5.1, cliffX(y) - 0.7);
    return x >= west && x <= east ? at(slopeHeight(y), 'stone', Z.slope) : null;
  }
  function stoneSteps(x, y) {
    if (y < 192 || y > 246.4) return null;
    const L = SS.landing;
    if (Math.hypot(x - L.x, y - L.y) <= L.r) return at(L.z, 'stone', Z.steps);
    const p = projectOnLine(stepLine, x, y);
    return p.d <= SS.width / 2 ? at(profileHeight(SS.profile, SS.flights, y), 'stone', Z.steps) : null;
  }
  function plain(x, y) {
    if (inRect(FE.platform, x, y)) return at(FE.platform.z, 'stone', Z.steps);
    const s = FE.stairs;
    if (inRect(s, x, y)) return at(s.z0 - Math.floor((y - s.y0) / (s.y1 - s.y0) * s.n + 1e-9) * (s.z0 - s.z1) / s.n, 'stone', Z.field);
    if (inRect(NORTH_PLATFORM, x, y)) return at(NORTH_PLATFORM.z, 'stone', Z.field);
    const p = field.plateAt(x, -y);
    if (!p) return null;
    const edge = p.lip ? (p.lip > 0 ? (p.iy + 1) * 1.8 - y : y - p.iy * 1.8) : 9;
    return at(p.y + (edge < LIP_DEPTH ? 0.2 : 0), p.material, Z.field, { plateId: p.id });
  }
  function gateSlope(x, y) {
    if (inRect(LAST_GATE.rect, x, y)) return at(LAST_GATE.rect.z, 'stone', Z.gates);
    if (y > LAST_GATE.rect.y1 && x > 28 && x < 40) { const { u, v } = LIFT.local(x, y); if (Math.abs(v) <= LIFT.bridge + 0.1 && u > -LIFT.depth) return at(LIFT.z, 'stone', Z.gates); }   // 往柱門的橋板與升降梯間
    if (Math.hypot(x - G.gap.x, y - G.gap.y) <= G.gap.r) return at(G.gap.z, 'stone', Z.gates);
    const p = gatePath.project(x, y);
    return p.d <= G.width / 2 + G.shoulder ? at(gatePath.heightAt(p.s), 'stone', Z.gates, { s: p.s }) : null;
  }

  function groundAt(x, z, fromY = 0) {
    const y = -z;
    if (inRect(INNER_STAGE.rect, x, y)) return innerStage(x, y, fromY);
    let g = null;
    if (y < 152) g = town(x, y);
    if (!g && y >= 150 && y <= 193) g = temple(x, y);
    if (!g && y >= 190 && y < 247) g = stoneSteps(x, y);
    if (!g && y >= 245 && y <= 434) g = plain(x, y);
    if (!g && inRect(SLOPE_MOUTH.rect, x, y)) g = at(SLOPE_MOUTH.rect.z, 'stone', Z.slopeMouth);
    if (!g && y > 440) g = gateSlope(x, y);
    return g ?? NONE;
  }
  /** 區域判定給聲音、目標與可見性用；站在哪裡就回哪一區。 */
  const zoneAt = (x, z) => groundAt(x, z).zone;
  return { groundAt, zoneAt, slopeWidth: SLOPE.width, stepLine };
}
