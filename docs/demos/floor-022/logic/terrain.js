// Ground height, one source for the mesh, the player, props and tests. Local coordinates, z up.
import { SHORELINE, PLACES, FLAGS } from './floor-data.js';
import { shoreDistance } from './lake.js';
import { ALL_HOUSES, BRIDGE_DIR, PATHS } from './layout.js';
import { polyDist, polyAt, polyLength, rectDist } from './geom2d.js';
import { clamp, fbm2, lerp, smoothstep } from './noise.js';

export { shoreDistance, SHORELINE };

/** Large shapes: lake bed, beach, inland slope, clearing knoll, distant hills. */
function base(x, y, d) {
  if (d < 0) return Math.max(-8, 0.075 * d);
  const inland = d < 6 ? 0.8 * smoothstep(0, 6, d) : 0.8 + 0.028 * Math.min(d - 6, 420);
  const south = 0.07 * clamp(-y - 40, 0, 160), west = 0.03 * clamp(-x - 60, 0, 220);
  const knoll = 3.5 * Math.exp(-((x + 32) ** 2 + (y + 104) ** 2) / (2 * 28 * 28));
  const away = Math.hypot(x, y);
  let hills = 0;
  if (away > 170) hills = smoothstep(170, 620, away) * smoothstep(20, 380, d) * (14 + 62 * fbm2(x / 460 + 7, y / 460 - 3, 3, 5));
  return inland + (south + west + knoll) * smoothstep(0, 10, d) + hills;
}

const inBlock = (x, y) => Math.abs(x) < 150 && Math.abs(y) < 150;

const boxOf = (pts, grow) => [Math.min(...pts.map(p => p[0])) - grow, Math.min(...pts.map(p => p[1])) - grow, Math.max(...pts.map(p => p[0])) + grow, Math.max(...pts.map(p => p[1])) + grow];
const REACH = 10, PATH_BOXES = PATHS.map(p => boxOf(p.pts, REACH + p.half));
/** Metres to the nearest path edge, plaza or house wall, capped at 10 (used to calm the ground there). */
export function builtDistance(x, y) {
  let d = Math.min(REACH, Math.hypot(x - PLACES.plaza.x, y - PLACES.plaza.y) - PLACES.plaza.diameter / 2);
  if (!inBlock(x, y)) return REACH;
  for (let i = 0; i < PATHS.length; i++) {
    const b = PATH_BOXES[i];
    if (x > b[0] && x < b[2] && y > b[1] && y < b[3]) d = Math.min(d, polyDist(x, y, PATHS[i].pts).d - PATHS[i].half);
  }
  for (const h of ALL_HOUSES) if (Math.abs(x - h.x) < 17 && Math.abs(y - h.y) < 17) d = Math.min(d, rectDist(x, y, h.rect));
  return Math.max(d, 0);
}

// ── stream ───────────────────────────────────────────────
const S = PLACES.stream;
const mouth = polyAt(S.pts, polyLength(S.pts));
/** Centre line, extended past the shore so the channel opens under the boardwalk. */
export const STREAM_LINE = [...S.pts, [mouth.x + mouth.tx * 5, mouth.y + mouth.ty * 7]];
export const STREAM_LENGTH = polyLength(STREAM_LINE);
export const STREAM_DROPS = [22, 47, 71, 96]; // arc length of the small falls
const profile = (() => {
  const n = Math.ceil(STREAM_LENGTH), bank = [], water = [];
  for (let i = 0; i <= n; i++) { const p = polyAt(STREAM_LINE, i); bank.push(base(p.x, p.y, shoreDistance(p.x, p.y))); }
  for (let i = 0; i <= n; i++) { // smooth banks, then a water level that never runs uphill
    let s = 0, c = 0;
    for (let k = -4; k <= 4; k++) { const v = bank[i + k]; if (v !== undefined) { s += v; c++; } }
    let w = s / c - 0.55;
    for (const at of STREAM_DROPS) w += 0.24 * smoothstep(-9, 0, i - at) * (i < at ? 1 : 0); // ponds up behind each fall
    w = Math.max(w, 0.0);
    water.push(i ? Math.min(w, water[i - 1]) : w);
  }
  return { bank, water };
})();
const sample = (arr, s) => { const i = clamp(Math.floor(s), 0, arr.length - 2), f = clamp(s - i, 0, 1); return lerp(arr[i], arr[i + 1], f); };
export const streamHalfWidth = s => lerp(S.width[0], S.width[1], clamp(s / STREAM_LENGTH + 0.12 * Math.sin(s * 0.31), 0, 1)) / 2;
/** Water level of the stream at arc length s. */
export const streamLevel = s => sample(profile.water, s);
/** { d: distance to the centre line, s, level } or null when far away or switched off. */
export function streamAt(x, y, reach = 6) {
  if (!FLAGS.hasStream || x < 55 || x > 112 || y > -2) return null;
  const r = polyDist(x, y, STREAM_LINE);
  return r.d > reach ? null : { ...r, level: streamLevel(r.s), half: streamHalfWidth(r.s) };
}

const BRIDGE_ENDS = FLAGS.hasStream ? [-1, 1].map(s => { const b = PLACES.logBridge, l = b.length / 2 + 0.45; return [b.x + BRIDGE_DIR[0] * s * l, b.y + BRIDGE_DIR[1] * s * l, b.z]; }) : [];
/** Terrain height. */
export function terrainAt(x, y) {
  const d = shoreDistance(x, y);
  let z = base(x, y, d);
  if (!inBlock(x, y)) return z;
  const built = builtDistance(x, y);
  if (d > 0) z += (fbm2(x / 8.5, y / 8.5, 3, 11) - 0.5) * 0.5 * smoothstep(2, 9, built) * smoothstep(1, 8, d);
  for (const h of ALL_HOUSES) { // level the ground under each house
    if (Math.abs(x - h.x) > 12 || Math.abs(y - h.y) > 12) continue;
    const r = rectDist(x, y, h.rect);
    if (r < 5) z = lerp(h.z, z, smoothstep(h.registry ? 0.4 : 1.8, 5, r));
  }
  const p = PLACES.plaza, pr = Math.hypot(x - p.x, y - p.y);
  if (pr < p.diameter / 2 + 3) { // slightly crowned, with a shallow gravel gutter at the rim
    const crown = p.z + 0.02 - 0.12 * (pr / 12) ** 2 - 0.12 * Math.exp(-(((pr - 11.6) / 0.45) ** 2));
    z = lerp(crown, z, smoothstep(7.5, p.diameter / 2 + 2.5, pr));
  }
  const st = streamAt(x, y);
  if (st) {
    const bed = Math.min(sample(profile.bank, st.s) - S.bed, st.level - 0.22), k = 1 - smoothstep(st.half * 0.55, st.half + 1.7, st.d);
    z = Math.min(z, lerp(z, bed, k));
    for (const e of BRIDGE_ENDS) { const r = Math.hypot(x - e[0], y - e[1]); if (r < 2.6) z = Math.max(z, lerp(e[2] - 0.22, z, smoothstep(0.9, 2.6, r))); } // earth packed up to the log bridge
  }
  return z;
}

export function terrainNormal(x, y, e = 0.5) {
  const gx = (terrainAt(x + e, y) - terrainAt(x - e, y)) / (2 * e), gy = (terrainAt(x, y + e) - terrainAt(x, y - e)) / (2 * e), l = Math.hypot(gx, gy, 1);
  return [-gx / l, -gy / l, 1 / l];
}
