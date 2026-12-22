// Timber over water: every board, post, beam and rail of the deck, piers and boardwalk, and the log bridge.
import * as T from 'three';
import { DECKS, BRIDGE_DIR } from '../logic/layout.js';
import { PLACES, SEATS, FLAGS } from '../logic/floor-data.js';
import { RAIL_RUNS, railPoint, EAST_GATE } from '../logic/solids.js';
import { polyAt, polyLength } from '../logic/geom2d.js';
import { terrainAt } from '../logic/terrain.js';
import { PALETTE } from '../logic/palette.js';
import { rng, lerp } from '../logic/noise.js';
import { GeoBuilder, linear, mixRgb, scaleRgb } from './geo-builder.js';
import { LAYER } from './textures.js';

export const BOARD = { width: 0.16, gap: 0.008, thick: 0.045 }, POST = { r: 0.11, every: 3, above: 0.15 };
const old = linear(PALETTE.plank), fresh = linear(PALETTE.plankNew), wet = linear(PALETTE.woodWet), end = linear(PALETTE.logEnd);

/** Every board as { x, y, z, len, dir: [ux, uy] (long side), color }. */
export function buildBoards() {
  const r = rng(331), out = [], pitch = BOARD.width + BOARD.gap;
  const put = (x, y, top, len, dir) => {
    const isNew = r() < 0.03, k = 0.8 + 0.36 * r(), c = scaleRgb(isNew ? fresh : mixRgb(old, wet, r() * r() * 0.45), k), a = (r() - 0.5) * 0.012, l = len + (r() - 0.5) * 0.09;
    out.push({ x: x + dir[0] * (r() - 0.5) * 0.03, y: y + dir[1] * (r() - 0.5) * 0.03, z: top - BOARD.thick / 2 + (r() - 0.5) * 0.007, len: l, dir: [dir[0] * Math.cos(a) - dir[1] * Math.sin(a), dir[1] * Math.cos(a) + dir[0] * Math.sin(a)], color: c });
  };
  for (const d of DECKS) {
    if (d.id === 'logBridge') continue;
    if (d.kind === 'rect') { // boards run across the short side, in two staggered lengths
      const n = Math.floor(2 * d.hu / pitch), v = [-d.uy, d.ux];
      for (let i = 0; i < n; i++) {
        const u = -d.hu + (i + 0.5) * (2 * d.hu / n), cut = (i % 2 ? 0.3 : -0.3) * d.hv, x = d.x + d.ux * u, y = d.y + d.uy * u;
        for (const [a, b] of [[-d.hv, cut - 0.004], [cut + 0.004, d.hv]]) put(x + v[0] * (a + b) / 2, y + v[1] * (a + b) / 2, d.z, b - a, v);
      }
      continue;
    }
    const L = polyLength(d.pts);
    if (d.ramp) { // steps: three boards per tread
      for (let s = 0; s < d.steps; s++) { const tread = L / d.steps, top = lerp(d.z, d.z1, (s + 0.6) / d.steps); for (let k = 0; k < 3; k++) { const p = polyAt(d.pts, s * tread + (k + 0.5) * tread / 3); put(p.x, p.y, top, d.half * 2, [-p.ty, p.tx]); } }
      continue;
    }
    for (let s = pitch / 2; s < L; s += pitch) { // boards fan gently round each bend
      const p = polyAt(d.pts, s), a = polyAt(d.pts, Math.max(0, s - 1.1)), b = polyAt(d.pts, Math.min(L, s + 1.1)), tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty);
      if (d.id === 'pier' && inside(p, 'pierEnd', -0.02)) continue;
      if ((d.id === 'pier' || d.id === 'boardwalk') && inside(p, 'deck', 0)) continue;
      if ((d.id === 'hutWalk' || d.id === 'landingArm') && nearBoardwalk(p)) continue;
      put(p.x, p.y, d.z, d.half * 2, [-ty / l, tx / l]);
    }
  }
  return out;
}
const deckById = id => DECKS.find(d => d.id === id);
function inside(p, id, grow) { const d = deckById(id), x = p.x - d.x, y = p.y - d.y; return Math.abs(x * d.ux + y * d.uy) < d.hu + grow && Math.abs(-x * d.uy + y * d.ux) < d.hv + grow; }
function nearBoardwalk(p) { const b = deckById('boardwalk'); let m = 9; for (let s = 0; s < polyLength(b.pts); s += 0.2) { const q = polyAt(b.pts, s); m = Math.min(m, Math.hypot(q.x - p.x, q.y - p.y)); } return m < b.half - 0.08; }

/** Posts in pairs every 3 m: { x, y, top, bottom }. Exported for the tests. */
export function buildPosts() {
  const out = [], put = (x, y, z) => out.push({ x, y, top: z + POST.above, bottom: terrainAt(x, y) - 0.5, deck: z });
  for (const d of DECKS) {
    if (d.id === 'logBridge' || d.ramp) continue;
    if (d.kind === 'rect') {
      const nu = Math.max(2, Math.round(2 * d.hu / POST.every)), nv = Math.max(2, Math.round(2 * d.hv / POST.every));
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const edge = i === 0 || j === 0 || i === nu || j === nv; if (!edge) continue;
        const u = -d.hu + 0.02 + (2 * d.hu - 0.04) * i / nu, v = -d.hv + 0.02 + (2 * d.hv - 0.04) * j / nv, x = d.x + d.ux * u - d.uy * v, y = d.y + d.uy * u + d.ux * v;
        if (d.id === 'pierEnd' && i === 0 && Math.abs(v) < 1.6) continue;
        if (d.id === 'deck' && j === nv && Math.abs(u - 3.4) < 1.9) continue; // the pier leaves here
        put(x, y, d.z);
      }
      continue;
    }
    const L = polyLength(d.pts), n = Math.max(1, Math.round(L / POST.every)), side = d.half + 0.02;
    for (let i = 0; i <= n; i++) {
      const p = polyAt(d.pts, Math.min(L - 0.15, 0.15 + L * i / n));
      if (d.id === 'pier' && (inside(p, 'deck', 0.4) || inside(p, 'pierEnd', 0.4))) continue;
      if (d.id === 'boardwalk' && inside(p, 'deck', 0.6)) continue;
      if ((d.id === 'hutWalk' || d.id === 'landingArm') && nearBoardwalk(p)) continue;
      for (const s of [-1, 1]) {
        const x = p.x - p.ty * s * side, y = p.y + p.tx * s * side;
        if (d.id === 'boardwalk' && s < 0 && [[38, 9], [108, -12]].some(q => Math.hypot(q[0] - x, q[1] - y) < 1.5)) continue;
        put(x, y, d.z);
      }
    }
  }
  return out;
}

function boardGeometry() { // unit length along x, chamfered top
  const b = new GeoBuilder().set({ layer: LAYER.plank, color: [1, 1, 1] });
  b.box([0, 0, 0], [0.5, 0, 0], [0, BOARD.width / 2, 0], [0, 0, BOARD.thick / 2], { grain: 1, chamfer: 0.006 });
  return b.build('board');
}
function postGeometry() { // unit height, foot at 0; the dark waterline comes from the material
  const b = new GeoBuilder().set({ layer: LAYER.log, color: [1, 1, 1] });
  b.tube([0, 0, 0], [0, 0, 1], POST.r, POST.r * 0.94, { sides: 9, rings: 2, wobble: 0.03, ends: end.map(v => v * 0.8), grain: 1.2 });
  return b.build('post');
}

function frameTimbers(b) { // stringers and cross beams under the boards
  b.set({ layer: LAYER.log, color: wet, ao: 0.6 });
  const beam = (p, q, z, w, h) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) / 2, ux = (q[0] - p[0]) / 2 / l, uy = (q[1] - p[1]) / 2 / l; b.box([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, z], [ux * l, uy * l, 0], [-uy * w / 2, ux * w / 2, 0], [0, 0, h / 2], { grain: 0.5 }); };
  for (const d of DECKS) {
    if (d.id === 'logBridge') continue;
    const under = d.z - BOARD.thick - 0.09;
    if (d.kind === 'rect') {
      const at = (u, v) => [d.x + d.ux * u - d.uy * v, d.y + d.uy * u + d.ux * v];
      for (let k = 0; k <= 4; k++) { const v = -d.hv + 0.12 + (2 * d.hv - 0.24) * k / 4; beam(at(-d.hu, v), at(d.hu, v), under, 0.12, 0.18); }
      for (let u = -d.hu + 0.1; u <= d.hu; u += 2.96) beam(at(u, -d.hv), at(u, d.hv), under - 0.17, 0.16, 0.16);
      continue;
    }
    const L = polyLength(d.pts), step = 2.0;
    for (const s of [-1, 1]) for (let a = 0; a < L; a += step) {
      const p = polyAt(d.pts, a), q = polyAt(d.pts, Math.min(L, a + step)), o = s * (d.half - 0.2), z = d.ramp ? (lerp(d.z, d.z1, a / L) + lerp(d.z, d.z1, Math.min(1, (a + step) / L))) / 2 - 0.2 : under;
      beam([p.x - p.ty * o, p.y + p.tx * o], [q.x - q.ty * o, q.y + q.tx * o], z, 0.1, 0.18);
    }
    if (!d.ramp) for (let i = 0, n = Math.max(1, Math.round(L / POST.every)); i <= n; i++) { const p = polyAt(d.pts, Math.min(L - 0.15, 0.15 + L * i / n)); beam([p.x - p.ty * (d.half + 0.12), p.y + p.tx * (d.half + 0.12)], [p.x + p.ty * (d.half + 0.12), p.y - p.tx * (d.half + 0.12)], under - 0.17, 0.14, 0.16); }
  }
}

function rails(b) {
  const r = rng(71), z = PLACES.boardwalk.z;
  for (const [s0, s1] of RAIL_RUNS) {
    const n = Math.max(1, Math.round((s1 - s0) / 2.1));
    for (let i = 0; i <= n; i++) {
      const s = lerp(s0, s1, i / n), p = railPoint(s), k = 0.8 + 0.3 * r();
      b.set({ layer: LAYER.log, color: scaleRgb(old, k), ao: 1 }); b.tube([p[0], p[1], z - 0.3], [p[0], p[1], z + 1.02 + 0.05 * r()], 0.052, 0.046, { sides: 7, ends: end, off: r() * 3 });
      if (i === n) break;
      const q = railPoint(lerp(s0, s1, (i + 1) / n));
      for (const [h, rad] of [[0.93, 0.05], [0.5, 0.036]]) { b.color = scaleRgb(old, 0.85 + 0.3 * r()); b.tube([p[0], p[1], z + h + (r() - 0.5) * 0.03], [q[0], q[1], z + h + (r() - 0.5) * 0.03], rad, rad * 0.86, { sides: 7, off: r() * 5, ends: end }); }
    }
  }
}

/** Closed log gate and a finger post where the boardwalk leaves v0.1. */
function eastGate(b) {
  const d = deckById('boardwalk'), p = polyAt(d.pts, polyLength(d.pts) - 16), u = [p.tx, p.ty], v = [-p.ty, p.tx], z = d.z, at = (a, h, f = 0) => [EAST_GATE.x + v[0] * a + u[0] * f, EAST_GATE.y + v[1] * a + u[1] * f, z + h];
  b.set({ layer: LAYER.log, color: scaleRgb(linear(PALETTE.logOld), 1.2), ao: 1 });
  for (const s of [-1, 1]) b.tube(at(s * 1.16, -0.9), at(s * 1.16, 1.55), 0.1, 0.09, { sides: 9, ends: end });
  b.color = scaleRgb(old, 1.05);
  for (const h of [0.28, 0.66, 1.06]) b.tube(at(-1.08, h), at(1.08, h + 0.02), 0.055, 0.05, { sides: 7, ends: end, off: h });
  b.tube(at(-1.02, 0.24, -0.05), at(1.02, 1.1, -0.05), 0.042, 0.04, { sides: 6, ends: end });
  b.set({ color: linear(PALETTE.rope), layer: LAYER.weave }); for (const h of [0.62, 0.7]) b.tube(at(1.16, h), at(1.0, h, -0.09), 0.02, 0.02, { sides: 5 });
  // finger post, on the lake side just before the gate
  const q = (a, h, f) => at(-1.0 + a, h, -1.15 + f);
  b.set({ layer: LAYER.log, color: scaleRgb(linear(PALETTE.logOld), 1.1) }); b.tube(q(0, -0.2, 0), q(0, 2.05, 0), 0.055, 0.05, { sides: 8, ends: end });
}
/** Where the lettered sign board hangs (the letters are a separate small texture). */
export function gateSign() {
  const d = deckById('boardwalk'), p = polyAt(d.pts, polyLength(d.pts) - 16), u = [p.tx, p.ty], v = [-p.ty, p.tx];
  return { x: EAST_GATE.x - v[0] * 1.0 - u[0] * 1.24, y: EAST_GATE.y - v[1] * 1.0 - u[1] * 1.24, z: d.z + 1.72, along: v, face: [-u[0], -u[1]] };
}

function logBridge(b) {
  const g = PLACES.logBridge, u = BRIDGE_DIR, v = [-u[1], u[0]], at = (a, s, h) => [g.x + u[0] * a + v[0] * s, g.y + u[1] * a + v[1] * s, g.z + h], r = rng(5);
  for (const s of [-0.3, 0.3]) { // two split logs, flat side up
    const R = 0.31, n = 7, rows = [];
    b.set({ layer: LAYER.log, color: scaleRgb(linear(PALETTE.logOld), 1.15), ao: 0.9 });
    for (let k = 0; k <= 8; k++) { const a = lerp(-g.length / 2 - 0.25, g.length / 2 + 0.25, k / 8), row = []; for (let j = 0; j <= n; j++) { const t = Math.PI + Math.PI * j / n, rr = R * (0.96 + 0.06 * Math.sin(k * 1.9 + j)); row.push(b.vert(at(a, s + Math.cos(t) * rr, Math.sin(t) * rr * 0.92 - 0.0), [v[0] * Math.cos(t), v[1] * Math.cos(t), Math.sin(t)], [a * 0.5, j / n * 1.0])); } rows.push(row); }
    for (let k = 0; k < 8; k++) for (let j = 0; j < n; j++) b.quadIndex(rows[k][j], rows[k][j + 1], rows[k + 1][j + 1], rows[k + 1][j]);
    b.set({ layer: LAYER.plank, color: scaleRgb(mixRgb(linear(PALETTE.plank), linear(PALETTE.plankNew), s > 0 ? 0.45 : 0.2), 0.82) });
    for (let k = 0; k < 6; k++) { const a = lerp(-g.length / 2 - 0.25, g.length / 2 + 0.25, k / 6), c = lerp(-g.length / 2 - 0.25, g.length / 2 + 0.25, (k + 1) / 6), w = R * 0.93; b.face([at(a, s - w, 0), at(c, s - w, 0), at(c, s + w, 0), at(a, s + w, 0)], [[a * 0.5, 0], [c * 0.5, 0], [c * 0.5, 0.5], [a * 0.5, 0.5]], { toward: [0, 0, 1] }); }
    b.set({ layer: LAYER.endGrain, color: end });
    for (const e of [-1, 1]) for (let j = 0; j < n; j++) { const f = t => { const q = Math.PI + Math.PI * t / n; return [at(e * (g.length / 2 + 0.25), s + Math.cos(q) * R, Math.sin(q) * R * 0.92), [0.5 + 0.46 * Math.cos(q), 0.5 + 0.46 * Math.sin(q)]]; }, [p0, t0] = f(j), [p1, t1] = f(j + 1); b.face([at(e * (g.length / 2 + 0.25), s, 0), p0, p1], [[0.5, 0.5], t0, t1], { toward: [u[0] * e, u[1] * e, 0] }); }
  }
  b.set({ layer: LAYER.bark, color: scaleRgb(linear(PALETTE.trunk), 1.25), ao: 1 }); // branch handrail
  const top = [];
  for (let k = 0; k <= 4; k++) { const a = lerp(-3.2, 3.2, k / 4), lean = (r() - 0.5) * 0.12; b.tube(at(a, 0.6, -0.25), at(a + lean, 0.66, 0.95 + 0.06 * r()), 0.036, 0.026, { sides: 6, bend: [0.02, 0.01, 0] }); top.push(at(a + lean, 0.66, 0.92)); }
  for (let k = 0; k < 4; k++) b.tube(top[k], top[k + 1], 0.034, 0.03, { sides: 6, rings: 3, bend: [0, 0, (r() - 0.6) * 0.06] });
  for (const e of [-1, 1]) for (let k = 0; k < 7; k++) { const o = (k / 6 - 0.5) * 1.7, q = 0.13 + 0.08 * r(); b.set({ layer: LAYER.stone, color: scaleRgb(linear(PALETTE.stone), 0.7 + 0.35 * r()), ao: 0.9 }); b.tube(at(e * (g.length / 2 - 0.05 + 0.25 * r()) - 0.16, o, -0.36), at(e * (g.length / 2) + 0.16, o + 0.06, -0.3), q, q * 0.75, { sides: 7, ends: linear(PALETTE.stone), wobble: 0.12, off: r() * 5, grain: 1.4 }); } // bedding stones
  for (let k = 0; k < 15; k++) { const a = lerp(-3.5, 3.5, (k + 0.5) / 15) + (r() - 0.5) * 0.2, side = k % 2 ? 0.3 : -0.3; b.set({ layer: LAYER.plank, color: scaleRgb(linear(PALETTE.plank), 0.6) }); b.box(at(a, side, 0.001), [v[0] * 0.24, v[1] * 0.24, 0], [u[0] * 0.012, u[1] * 0.012, 0], [0, 0, 0.0025]); } // adze marks for grip
}

function bench(b) {
  const s = SEATS.find(q => q.id === 'seat_pier_end'), a = s.facing * Math.PI / 180, f = [Math.sin(a), Math.cos(a)], v = [f[1], -f[0]], at = (r, d, h) => [s.x + v[0] * r + f[0] * d, s.y + v[1] * r + f[1] * d, s.z + h];
  b.set({ layer: LAYER.plank, color: scaleRgb(linear(PALETTE.plankNew), 0.82), ao: 1 });
  for (const d of [-0.2, -0.01, 0.18]) b.box(at(0, d - 0.06, 0.43), [v[0] * 0.82, v[1] * 0.82, 0], [f[0] * 0.088, f[1] * 0.088, 0], [0, 0, 0.024], { chamfer: 0.008, off: d });
  b.color = scaleRgb(old, 0.95);
  for (const r of [-0.6, 0.6]) { b.box(at(r, -0.07, 0.2), [f[0] * 0.2, f[1] * 0.2, 0], [v[0] * 0.03, v[1] * 0.03, 0], [0, 0, 0.2], { chamfer: 0.006 }); b.box(at(r, -0.07, 0.385), [f[0] * 0.25, f[1] * 0.25, 0], [v[0] * 0.045, v[1] * 0.045, 0], [0, 0, 0.022]); }
  b.box(at(0, -0.07, 0.17), [v[0] * 0.6, v[1] * 0.6, 0], [f[0] * 0.02, f[1] * 0.02, 0], [0, 0, 0.045]);
}

export function createDecks(mats) {
  const group = new T.Group(); group.name = 'decks';
  const boards = buildBoards(), posts = buildPosts(), m = new T.Matrix4(), c = new T.Color();
  const bi = new T.InstancedMesh(boardGeometry(), mats.structure, boards.length); bi.name = 'boards';
  boards.forEach((p, i) => { // columns: long side, up, across, in Three space
    const [ux, uy] = p.dir; m.set(ux * p.len, 0, uy, p.x, 0, 1, 0, p.z, -uy * p.len, 0, ux, -p.y, 0, 0, 0, 1); bi.setMatrixAt(i, m); bi.setColorAt(i, c.setRGB(...p.color));
  });
  bi.receiveShadow = true; bi.computeBoundingSphere();
  const pi = new T.InstancedMesh(postGeometry(), mats.structure, posts.length), r = rng(19); pi.name = 'posts';
  posts.forEach((p, i) => { const a = r() * 6.28, k = 0.9 + 0.2 * r(), h = p.top + (r() - 0.5) * 0.06 - p.bottom, cs = Math.cos(a) * k, sn = Math.sin(a) * k; m.set(cs, 0, sn, p.x, 0, h, 0, p.bottom, -sn, 0, cs, -p.y, 0, 0, 0, 1); pi.setMatrixAt(i, m); pi.setColorAt(i, c.setRGB(...scaleRgb(mixRgb(old, wet, 0.3 + 0.4 * r()), 0.9 + 0.3 * r()))); });
  pi.castShadow = pi.receiveShadow = true; pi.computeBoundingSphere();
  const b = new GeoBuilder(); frameTimbers(b); rails(b); eastGate(b); bench(b);
  const frame = new T.Mesh(b.build('deck-frame'), mats.structure); frame.name = 'deck-frame'; frame.castShadow = frame.receiveShadow = true;
  group.add(bi, pi, frame);
  if (FLAGS.hasStream) { const g = new GeoBuilder(); logBridge(g); const mesh = new T.Mesh(g.build('log-bridge'), mats.structure); mesh.name = 'log-bridge'; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); }
  return { group, boards: boards.length, posts: posts.length };
}
