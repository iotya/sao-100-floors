// Log houses, one merged mesh each. House frame: f = out of the door, r = right, z = above the floor.
import * as T from 'three';
import { ALL_HOUSES } from '../logic/layout.js';
import { HOUSE } from '../logic/floor-data.js';
import { WALLS, canEnter, openingsOf, wallFrame } from '../logic/house-plan.js';
import { terrainAt } from '../logic/terrain.js';
import { PALETTE } from '../logic/palette.js';
import { rng, lerp, smoothstep, noise2, clamp } from '../logic/noise.js';
import { GeoBuilder, linear, mixRgb, scaleRgb } from './geo-builder.js';
import { LAYER } from './textures.js';
import { LOOK } from './look.js';
import { houseExtras } from './house-extras.js';
import { roomParts } from './room.js';

const P = k => linear(PALETTE[k]), LOG = HOUSE.log, STEP = 0.252;
export const glowSlot = h => ALL_HOUSES.indexOf(h) + 1;

function houseFrame(b, h) {
  b.frame(p => { const [x, y] = h.at(p[0], p[1]); return [x, y, h.floorZ + p[2]]; });
}
export const roofRise = h => Math.tan(h.pitch * Math.PI / 180) * h.w / 2;

/** Sheltered light: under the eaves, close to the ground, and inside the open cabin. */
function shelter(h, open) {
  return (p, n) => {
    const [f, r] = h.to(p[0], p[1]), z = p[2] - h.floorZ, inF = Math.abs(f) < h.d / 2 - 0.13, inR = Math.abs(r) < h.w / 2 - 0.13;
    const roof = HOUSE.wall + roofRise(h) * (1 - Math.abs(r) / (h.w / 2)) + 0.02;
    if (inF && inR && z > -0.03 && z < roof) return open ? LOOK.indoorAo : 0.25;
    if (z > roof - 0.05) return n[2] > 0.1 ? 1 : 0.5;
    const eave = 1 - 0.4 * smoothstep(1.4, 2.7, z), foot = lerp(0.62, 1, smoothstep(-0.5, 0.35, z)), porch = f > h.d / 2 && f < h.d / 2 + h.porch && h.porch ? 0.72 : 1;
    return eave * foot * porch;
  };
}

/** Horizontal logs with corner notches, cut around the openings. */
function logWall(b, h, wall, opens, r) {
  const w = wallFrame(h, wall), odd = wall === 'left' || wall === 'right', n = Math.round(HOUSE.wall / STEP) + (odd ? 0 : 1), list = opens.filter(o => o.wall === wall);
  // sun side pale, shade side and foot dark
  const north = (h.fy * w.nf + h.ry * w.nr), sunny = clamp(0.55 - north * 0.5, 0, 1);
  for (let i = 0; i < n; i++) {
    const z = LOG / 2 - 0.02 + (odd ? STEP / 2 : 0) + i * STEP; if (z > HOUSE.wall + 0.1) break;
    const over = w.half + HOUSE.corner * (0.8 + 0.35 * r()), rad = LOG / 2 * (0.95 + 0.1 * r()), off = r() * 7, old = clamp(0.25 + 0.55 * smoothstep(0.9, 0.0, z) + 0.35 * (1 - sunny) + 0.3 * (r() - 0.5), 0, 1);
    b.set({ layer: LAYER.log, color: scaleRgb(mixRgb(P('logSun'), P('logOld'), old), 0.88 + 0.26 * r()), ao: 1 });
    const cuts = list.filter(o => z > o.sill - 0.05 && z < o.sill + o.h + 0.05).sort((a, c) => a.u - c.u); let at = -over;
    const seg = (u0, u1) => { if (u1 - u0 > 0.06) b.tube([w.f + w.uf * u0, w.r + w.ur * u0, z], [w.f + w.uf * u1, w.r + w.ur * u1, z], rad, rad * (0.94 + 0.1 * r()), { sides: 8, ends: scaleRgb(P('logEnd'), 0.62 + 0.4 * r()), off, wobble: 0.025 }); };
    for (const o of cuts) { seg(at, o.u - o.w / 2 - 0.03); at = o.u + o.w / 2 + 0.03; }
    seg(at, over);
  }
  // dark chinking between the logs: a thin core wall with the same openings
  b.set({ layer: LAYER.plain, color: P('chink'), ao: 0.8 });
  const core = (u0, u1, z0, z1) => { if (u1 - u0 > 0.02 && z1 - z0 > 0.02) b.box([w.f + w.uf * (u0 + u1) / 2, w.r + w.ur * (u0 + u1) / 2, (z0 + z1) / 2], [w.uf * (u1 - u0) / 2, w.ur * (u1 - u0) / 2, 0], [w.nf * 0.05, w.nr * 0.05, 0], [0, 0, (z1 - z0) / 2], { skip: 'uUwW' }); };
  let at = -w.half; for (const o of [...list].sort((a, c) => a.u - c.u)) { core(at, o.u - o.w / 2, 0, HOUSE.wall); if (o.sill) core(o.u - o.w / 2, o.u + o.w / 2, 0, o.sill); core(o.u - o.w / 2, o.u + o.w / 2, o.sill + o.h, HOUSE.wall); at = o.u + o.w / 2; }
  core(at, w.half, 0, HOUSE.wall);
}

function gable(b, h, side, r) {
  const rise = roofRise(h), f = side * (h.d / 2 - LOG / 2), n = Math.ceil(rise / STEP), attic = side > 0 && !h.registry;
  for (let i = 0; i < n; i++) {
    const z = HOUSE.wall + LOG / 2 + 0.0 + i * STEP, half = h.w / 2 * (1 - (z - HOUSE.wall - 0.05) / rise) - 0.02; if (half < 0.16) break;
    b.set({ layer: LAYER.log, color: scaleRgb(mixRgb(P('logSun'), P('logOld'), 0.2 + 0.5 * r()), 0.85 + 0.25 * r()), ao: 1 });
    const cut = attic && z > HOUSE.wall + 0.5 && z < HOUSE.wall + 1.24;
    for (const [u0, u1] of cut ? [[-half, -0.33], [0.33, half]] : [[-half, half]]) if (u1 - u0 > 0.1) b.tube([f, u0, z], [f, u1, z], LOG / 2 * 0.98, LOG / 2, { sides: 7, ends: P('logEnd'), off: r() * 6 });
  }
  b.set({ layer: LAYER.plain, color: P('chink'), ao: 0.7 });
  for (const s of [-1, 1]) b.face([[f, -h.w / 2 + 0.05, HOUSE.wall], [f, h.w / 2 - 0.05, HOUSE.wall], [f, 0, HOUSE.wall + rise - 0.04]], [[0, 0], [2, 0], [1, 1]], { toward: [s, 0, 0] });
  if (attic) windowSet(b, h, { wall: 'front', u: 0, w: 0.6, h: 0.68, sill: HOUSE.wall + 0.52, small: true }, r);
}

/** Frame, glazing bars, glass and board shutters. */
function windowSet(b, h, o, r) {
  const w = wallFrame(h, o.wall), at = (u, z, out) => [w.f + w.uf * u + w.nf * out, w.r + w.ur * u + w.nr * out, z], U = [w.uf, w.ur, 0], N = [w.nf, w.nr, 0];
  const bar = (u, z, lu, lz, out, depth) => { const long = lu > lz; b.box(at(u, z, out), long ? [U[0] * lu / 2, U[1] * lu / 2, 0] : [0, 0, lz / 2], long ? [0, 0, lz / 2] : [U[0] * lu / 2, U[1] * lu / 2, 0], [N[0] * depth / 2, N[1] * depth / 2, 0], { grain: 1, off: u + z }); };
  const zc = o.sill + o.h / 2, t = 0.075;
  b.set({ layer: LAYER.plank, color: scaleRgb(P('trim'), 0.95 + 0.2 * r()), ao: 0.95 });
  for (const s of [-1, 1]) { bar(o.u + s * (o.w / 2 + t / 2 - 0.02), zc, t, o.h + 2 * t, 0.0, 0.36); bar(o.u, zc + s * (o.h / 2 + t / 2 - 0.02), o.w + 2 * t + (s < 0 ? 0.12 : 0), t, s < 0 ? 0.04 : 0, s < 0 ? 0.44 : 0.36); }
  const n = o.casements ?? 1, cw = o.w / n;
  b.color = scaleRgb(P('trim'), 1.25);
  for (let k = 0; k < n; k++) { // cross-shaped glazing bars in every casement
    const c = o.u - o.w / 2 + cw * (k + 0.5); bar(c, zc, 0.032, o.h, 0, 0.045); bar(c, zc + 0.04, cw, 0.03, 0, 0.045);
    for (const s of [-1, 1]) { bar(c + s * (cw / 2 - 0.022), zc, 0.044, o.h, 0, 0.055); bar(c, zc + s * (o.h / 2 - 0.022), cw, 0.044, 0, 0.055); }
  }
  if (!o.clear) { b.set({ layer: LAYER.plain, color: P('glass'), glow: glowSlot(h), ao: 1 }); b.face([at(o.u - o.w / 2, o.sill, 0), at(o.u + o.w / 2, o.sill, 0), at(o.u + o.w / 2, o.sill + o.h, 0), at(o.u - o.w / 2, o.sill + o.h, 0)], [[0, 0], [1, 0], [1, 1], [0, 1]], { toward: N }); b.glow = 0; }
  if (o.small) return;
  const paint = mixRgb(P('shutter'), P('plank'), 0.25 + 0.5 * r()), closed = !h.enterable && r() < 0.1;
  for (const s of [-1, 1]) {
    const sw = o.w / 2, c = o.u + s * (closed ? sw / 2 : o.w / 2 + sw / 2 + 0.05), out = 0.19, tilt = closed ? 0 : 0.05 + 0.09 * r();
    b.set({ layer: LAYER.plank, color: scaleRgb(paint, 0.85 + 0.25 * r()), ao: 0.95 });
    for (let k = 0; k < 3; k++) { const u = c + (k - 1) * sw / 3, d = out + Math.abs(u - o.u - s * o.w / 2) * tilt; b.box(at(u, zc, d), [0, 0, o.h / 2 + 0.02], [U[0] * (sw / 6 - 0.004), U[1] * (sw / 6 - 0.004), 0], [N[0] * 0.014, N[1] * 0.014, 0], { off: k * 0.3 }); }
    b.color = scaleRgb(paint, 0.7); for (const q of [-0.3, 0.3]) { const d = out + 0.022 + sw * 0.5 * tilt; b.box(at(c, zc + q * o.h, d), [U[0] * sw * 0.47, U[1] * sw * 0.47, 0], [0, 0, 0.035], [N[0] * 0.012, N[1] * 0.012, 0]); }
  }
}

/** Board door around its hinge side. origin: hinge; used in place for shut doors and as a moving mesh for c05. */
export function doorBoards(b, w, hgt, r) {
  const c = P('doorWood');
  for (let k = 0; k < 5; k++) { b.set({ layer: LAYER.plank, color: scaleRgb(c, 0.85 + 0.35 * r()) }); b.box([0, (k + 0.5) * w / 5, hgt / 2], [0, 0, hgt / 2 - 0.01], [0, w / 10 - 0.003, 0], [0.024, 0, 0], { off: k * 0.37 }); }
  b.color = scaleRgb(c, 0.72); for (const s of [-1, 1]) { for (const z of [0.3, hgt - 0.32]) b.box([s * 0.036, w / 2, z], [0, w / 2 - 0.04, 0], [0, 0, 0.06], [0.013, 0, 0]); }
  b.box([-0.036, w / 2, hgt / 2], [0, w * 0.36, hgt * 0.32], [0, 0.03, -0.022], [0.012, 0, 0]);
  b.set({ layer: LAYER.plain, color: P('iron') }); for (const z of [0.3, hgt - 0.32]) b.box([0.052, w * 0.27, z], [0, w * 0.27, 0], [0, 0, 0.02], [0.004, 0, 0]);
  for (const s of [-1, 1]) { b.tube([s * 0.03, w - 0.09, 1.02], [s * 0.085, w - 0.09, 1.02], 0.012, 0.012, { sides: 6 }); b.tube([s * 0.085, w - 0.09, 0.95], [s * 0.085, w - 0.09, 1.09], 0.013, 0.013, { sides: 6, ends: P('iron') }); }
}

function doorSet(b, h, o, r) {
  const w = wallFrame(h, 'front'), f = w.f;
  b.set({ layer: LAYER.plank, color: P('trim'), ao: 0.95 });
  for (const s of [-1, 1]) b.block([f, o.u + s * (o.w / 2 + 0.035), o.h / 2 + 0.02], [0.37, 0.1, o.h + 0.06], {});
  b.box([f, o.u, o.h + 0.06], [0, o.w / 2 + 0.16, 0], [0.19, 0, 0], [0, 0, 0.07]); b.block([f, o.u, 0.012], [0.4, o.w, 0.04]);
  if (!canEnter(h)) { const base = b.map; b.frame(p => base([f + p[0], o.u - o.w / 2 + p[1], p[2] + 0.03])); doorBoards(b, o.w, o.h - 0.03, r); b.frame(base); }
}

function stoneBase(b, h) {
  b.set({ layer: LAYER.stone, color: P('stone'), ao: 1 });
  const g = 0.09, D = h.d / 2 + g, W = h.w / 2 + g, low = -h.foundation - 0.9;
  for (const [c, u, n] of [[[D, 0], [0, W], [1, 0]], [[-D, 0], [0, W], [-1, 0]], [[0, W], [D, 0], [0, 1]], [[0, -W], [D, 0], [0, -1]]]) {
    const L = Math.hypot(...u), off = c[0] * 0.31 + c[1] * 0.17, q = (s, z, k) => [c[0] + u[0] * s - n[0] * k, c[1] + u[1] * s - n[1] * k, z], e = 0.42;
    b.face([q(-1, low, 0), q(1, low, 0), q(1, -0.05, 0), q(-1, -0.05, 0)], [[off - L * e, low * e], [off + L * e, low * e], [off + L * e, -0.05 * e], [off - L * e, -0.05 * e]], { toward: [...n, 0] });
    b.face([q(-1, -0.05, 0), q(1, -0.05, 0), q(1, 0.0, 0.12), q(-1, 0.0, 0.12)], [[off - L * e, 0], [off + L * e, 0], [off + L * e, 0.08], [off - L * e, 0.08]], { toward: [n[0], n[1], 1] });
  }
}

/** Courses of split shakes with ragged butts, rafter tails, barge boards, ridge and moss on the north slope. */
function roof(b, h, r, { w = h.w, front = h.d / 2 + (h.porch ? h.porch + 0.4 : 0.55), back = -h.d / 2 - 0.55 } = {}) {
  const a = h.pitch * Math.PI / 180, run = w / 2 + HOUSE.eave * Math.cos(a), len = run / Math.cos(a), rise = roofRise(h), ridge = HOUSE.wall + rise + 0.2, rows = Math.ceil(len / 0.3), row = len / rows, base = P('shake'), moss = P('roofMoss');
  const open = canEnter(h);
  for (const s of [-1, 1]) {
    const n = [0, s * Math.sin(a), Math.cos(a)], at = (f, d, lift = 0) => [f, s * d * Math.cos(a) + n[1] * lift, ridge - d * Math.sin(a) + n[2] * lift], northness = h.ry * s;
    for (let k = 0; k < rows; k++) {
      const segs = Math.round((front - back) / 0.62), top = Math.max(0, k * row - 0.06), rowTone = 0.9 + 0.2 * r();
      for (let i = 0; i < segs; i++) {
        const f0 = lerp(back, front, i / segs), f1 = lerp(back, front, (i + 1) / segs), butt = (k + 1) * row + (r() - 0.35) * 0.05, th = 0.034 + 0.018 * r(), u0 = f0 * 0.62 + k * 0.37, u1 = f1 * 0.62 + k * 0.37;
        const green = clamp((northness * 0.75 + 0.12) * smoothstep(0.38, 0.72, noise2(f0 * 0.9 + 9, k * 0.5 + h.x, 77)) + (northness > 0.2 ? 0.1 : 0), 0, 0.85), c = scaleRgb(mixRgb(base, moss, green), rowTone * (0.82 + 0.36 * r()));
        b.set({ layer: LAYER.shake, color: c, ao: 1 });
        b.face([at(f0, top, 0.012), at(f1, top, 0.012), at(f1, butt, th), at(f0, butt, th)], [[u0, 0.9], [u1, 0.9], [u1, 0.05], [u0, 0.05]], { toward: n });
        b.color = scaleRgb(c, 0.5); b.face([at(f0, butt, th), at(f1, butt, th), at(f1, butt - 0.01, -0.012), at(f0, butt - 0.01, -0.012)], [[u0, 0.05], [u1, 0.05], [u1, 0], [u0, 0]], { toward: [0, s * Math.cos(a), -Math.sin(a)] });
      }
    }
    // sheathing seen from below, then rafters
    b.set({ layer: LAYER.plank, color: scaleRgb(P('plank'), open ? 0.8 : 0.6), ao: open ? 1 : 0.55 });
    const m = open ? 4 : 1; for (let k = 0; k < m; k++) { const d0 = len * k / m, d1 = len * (k + 1) / m; b.face([at(back, d0, -0.03), at(front, d0, -0.03), at(front, d1, -0.03), at(back, d1, -0.03)], [[back * 0.5, d0 * 0.5], [front * 0.5, d0 * 0.5], [front * 0.5, d1 * 0.5], [back * 0.5, d1 * 0.5]], { toward: [0, -n[1], -n[2]] }); }
    b.set({ layer: LAYER.log, ao: 0.8 });
    for (let f = back + 0.12; f <= front; f += 0.86) { b.color = scaleRgb(P('logOld'), 0.8 + 0.4 * r()); const inner = open || f > h.d / 2 ? 0.05 : len - HOUSE.eave - 0.5, p0 = at(f, inner, -0.09), p1 = at(f, len - 0.07, -0.09); b.tube(p0, p1, 0.055, 0.052, { sides: 6, ends: P('logEnd'), off: f }); }
    b.set({ layer: LAYER.plank, color: scaleRgb(P('trim'), 0.9), ao: 0.95 });
    for (const f of [front - 0.02, back + 0.02]) { const p0 = at(f, 0.0, -0.05), p1 = at(f, len + 0.02, -0.05), c = [0, 1, 2].map(i => (p0[i] + p1[i]) / 2); b.box(c, [0, (p1[1] - p0[1]) / 2, (p1[2] - p0[2]) / 2], [0, n[1] * 0.1, n[2] * 0.1], [0.022, 0, 0]); }
  }
  b.set({ layer: LAYER.log, color: scaleRgb(P('logOld'), 1.05), ao: 1 }); // ridge poles over the joint
  b.tube([back - 0.06, 0, ridge + 0.055], [front + 0.06, 0, ridge + 0.05], 0.085, 0.08, { sides: 8, ends: P('logEnd'), rings: 3 });
  return ridge;
}

function chimney(b, h, ridge) {
  const s = h.chimney === 'l' ? -1 : 1, r0 = s * (h.w / 2 + 0.34), z1 = ridge + HOUSE.chimney.above, half = HOUSE.chimney.size / 2;
  b.set({ layer: LAYER.stone, color: P('stone'), ao: 1 });
  const prism = (z0, z, a0, b0, a1, b1, c0, c1) => { // tapered block: half sizes along f and r
    const q = (z2, a, c, cr) => [[a, cr - c, z2], [a, cr + c, z2], [-a, cr + c, z2], [-a, cr - c, z2]], L = q(z0, a0, b0, c0), H = q(z, a1, b1, c1), e = 0.55;
    for (let k = 0; k < 4; k++) { const j = (k + 1) % 4, l = Math.hypot(L[j][0] - L[k][0], L[j][1] - L[k][1]) * e, off = k * 0.27; b.face([L[k], L[j], H[j], H[k]], [[off, z0 * e], [off + l, z0 * e], [off + l, z * e], [off, z * e]], { from: [0, (c0 + c1) / 2, (z0 + z) / 2] }); }
  };
  prism(-1.3, 1.75, 0.74, 0.5, 0.72, 0.48, r0, r0); prism(1.75, 2.35, 0.72, 0.48, half, half * 0.95, r0, r0); prism(2.35, z1, half, half * 0.95, half * 0.94, half * 0.9, r0, r0);
  b.color = scaleRgb(P('stone'), 0.86); b.block([0, r0, z1 + 0.05], [1.02, 0.98, 0.11], { grain: 0.8 });
  b.set({ color: scaleRgb(P('chink'), 0.5), layer: LAYER.plain, ao: 0.5 }); b.face([[-0.24, r0 - 0.24, z1 + 0.112], [0.24, r0 - 0.24, z1 + 0.112], [0.24, r0 + 0.24, z1 + 0.112], [-0.24, r0 + 0.24, z1 + 0.112]], [[0, 0], [1, 0], [1, 1], [0, 1]], { toward: [0, 0, 1] });
  b.set({ layer: LAYER.stone, color: P('stone') }); for (const k of [-1, 1]) { b.block([k * 0.33, r0, z1 + 0.18], [0.16, 0.8, 0.16], { grain: 1.3 }); b.block([0, r0 + k * 0.31, z1 + 0.18], [0.52, 0.16, 0.16], { grain: 1.3 }); }
  return { f: 0, r: r0, z: z1 + 0.35 };
}
/** Chimney mouth in local coordinates, for the smoke. */
export function chimneyTop(h) {
  const s = h.chimney === 'l' ? -1 : 1, [x, y] = h.at(0, s * (h.w / 2 + 0.34));
  return { x, y, z: h.floorZ + HOUSE.wall + roofRise(h) + 0.2 + HOUSE.chimney.above + 0.35 };
}

function porch(b, h, r) {
  const f0 = h.d / 2, f1 = f0 + h.porch, half = h.w / 2 - 0.35, n = Math.round(2 * half / 0.17);
  for (let k = 0; k < n; k++) { b.set({ layer: LAYER.plank, color: scaleRgb(P('plank'), 0.82 + 0.34 * r()), ao: 0.9 }); b.box([(f0 + f1) / 2 + 0.03, lerp(-half, half, (k + 0.5) / n), -0.024], [h.porch / 2 + 0.03 + 0.02 * r(), 0, 0], [0, half / n - 0.004, 0], [0, 0, 0.024], { chamfer: 0.005, off: k * 0.41 }); }
  b.set({ layer: LAYER.log, color: scaleRgb(P('logOld'), 0.95), ao: 0.7 }); for (const s of [-1, 0, 1]) b.tube([f0, s * (half - 0.1), -0.16], [f1 + 0.05, s * (half - 0.1), -0.16], 0.1, 0.1, { sides: 7, ends: P('logEnd') });
  const post = h.w / 2 - 0.45, top = HOUSE.wall + 0.02; b.ao = 0.95;
  for (const s of [-1, 1]) {
    b.set({ layer: LAYER.stone, color: P('stone') }); b.block([f1 - 0.18, s * post, -0.62], [0.42, 0.42, 0.95], { grain: 1.1 });
    b.set({ layer: LAYER.log, color: scaleRgb(P('logSun'), 0.9 + 0.2 * r()) }); b.tube([f1 - 0.18, s * post, -0.16], [f1 - 0.18, s * post, top], 0.105, 0.092, { sides: 10, rings: 3, wobble: 0.03 });
    for (const k of [-1, 1]) if (k !== s) b.tube([f1 - 0.18, s * post, top - 0.62], [f1 - 0.18, s * post + k * 0.55, top - 0.02], 0.05, 0.05, { sides: 6 });
    b.tube([f0 - 0.1, s * post, top + 0.09], [f1 + 0.2, s * post, top + 0.09], 0.1, 0.095, { sides: 8, ends: P('logEnd') });
  }
  b.color = scaleRgb(P('logSun'), 0.95); b.tube([f1 - 0.18, -h.w / 2 - 0.25, top + 0.1], [f1 - 0.18, h.w / 2 + 0.25, top + 0.1], 0.115, 0.11, { sides: 9, ends: P('logEnd'), rings: 2 });
  for (const s of [-1, 1]) b.tube([f1 - 0.18, 0, top + 0.2], [f1 - 0.18, 0, top + roofRise(h) + 0.02], 0.07, 0.065, { sides: 7 });
  // three steps to the real ground in front
  const [gx, gy] = h.at(f1 + 1.0, 0), drop = clamp(h.floorZ - terrainAt(gx, gy), 0.3, 0.75);
  for (let k = 0; k < 3; k++) { const z = -drop * (k + 0.55) / 3, f = f1 + 0.17 + k * 0.3; b.set({ layer: LAYER.plank, color: scaleRgb(P('plank'), 0.85 + 0.25 * r()), ao: 0.95 }); for (const q of [-0.075, 0.075]) b.box([f + q, 0, z - 0.024], [0, 0.8, 0], [0.071, 0, 0], [0, 0, 0.024], { chamfer: 0.006, off: k + q }); }
  b.set({ color: scaleRgb(P('logOld'), 0.9), layer: LAYER.log }); for (const s of [-1, 1]) b.box([f1 + 0.44, s * 0.66, -drop * 0.55 - 0.1], [0.5, 0, -drop * 0.5], [0, 0.035, 0], [0.05, 0, 0.09]);
}

function leanTo(b, h, r) { // open-sided store on the side away from the chimney
  const s = h.chimney === 'l' ? 1 : -1, r0 = s * h.w / 2, r1 = s * (h.w / 2 + h.annex), f0 = -h.d / 2 + 0.2, f1 = f0 + 4.8, hi = 2.35, lo = 1.75;
  b.set({ layer: LAYER.plank, ao: 0.85 });
  const wallBoards = (p, q, n) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.round(L / 0.2); for (let k = 0; k < m; k++) { const t = (k + 0.5) / m, f = lerp(p[0], q[0], t), rr = lerp(p[1], q[1], t), topZ = lerp(hi, lo, Math.abs(rr - r0) / h.annex) - 0.05; b.color = scaleRgb(P('plank'), 0.7 + 0.4 * r()); b.box([f, rr, (topZ - 0.62) / 2], [0, 0, (topZ + 0.62) / 2], [(q[0] - p[0]) / m / 2 * 0.97, (q[1] - p[1]) / m / 2 * 0.97, 0], [n[0] * 0.016, n[1] * 0.016, 0], { off: k * 0.23 }); } };
  wallBoards([f0, r0], [f0, r1], [-1, 0]); wallBoards([f0, r1], [f0 + 2.6, r1], [0, s]);
  b.set({ layer: LAYER.log, ao: 0.95, color: P('logOld') }); for (const f of [f0 + 2.7, f1]) b.tube([f, r1 - s * 0.06, -0.8], [f, r1 - s * 0.06, lo], 0.075, 0.07, { sides: 8 });
  b.tube([f0 - 0.2, r1 - s * 0.06, lo + 0.03], [f1 + 0.2, r1 - s * 0.06, lo + 0.03], 0.07, 0.07, { sides: 7, ends: P('logEnd') });
  const rows = 9, over = r1 + s * 0.35, n = [0, s * (hi - lo) / h.annex, 1];
  for (let k = 0; k < rows; k++) for (let i = 0; i < 9; i++) {
    const t0 = k / rows - 0.02, t1 = (k + 1) / rows + 0.02 * r(), g0 = lerp(f0 - 0.3, f1 + 0.3, i / 9), g1 = lerp(f0 - 0.3, f1 + 0.3, (i + 1) / 9), z = t => lerp(hi, lo - 0.1, t) + 0.12, q = (g, t, l) => [g, lerp(r0, over, t), z(t) + l];
    b.set({ layer: LAYER.shake, color: scaleRgb(mixRgb(P('shake'), P('roofMoss'), 0.35 * r() * r()), 0.85 + 0.35 * r()), ao: 1 });
    b.face([q(g0, t0, 0), q(g1, t0, 0), q(g1, t1, 0.035), q(g0, t1, 0.035)], [[g0 * 0.6, 0.9], [g1 * 0.6, 0.9], [g1 * 0.6, 0], [g0 * 0.6, 0]], { toward: n });
    b.color = scaleRgb(b.color, 0.5); b.face([q(g0, t1, 0.035), q(g1, t1, 0.035), q(g1, t1, -0.01), q(g0, t1, -0.01)], [[g0, 0.05], [g1, 0.05], [g1, 0], [g0, 0]], { toward: [0, s, -0.3] });
  }
  b.set({ layer: LAYER.plank, color: scaleRgb(P('plank'), 0.6), ao: 0.5 }); b.face([[f0 - 0.3, r0, hi + 0.09], [f1 + 0.3, r0, hi + 0.09], [f1 + 0.3, over, lo - 0.02], [f0 - 0.3, over, lo - 0.02]], [[0, 0], [3, 0], [3, 1], [0, 1]], { toward: [0, 0, -1] });
}

/** Build one house. Returns { mesh, door } where door is a hinged group for the open cabin. */
export function buildHouse(h, mats) {
  const r = rng(Math.round(h.x * 131 + h.y * 977) + 40000), b = new GeoBuilder(), opens = openingsOf(h), open = canEnter(h);
  houseFrame(b, h); b.aoAt = shelter(h, open);
  stoneBase(b, h);
  for (const w of WALLS) logWall(b, h, w, opens, r);
  gable(b, h, 1, r); gable(b, h, -1, r);
  const ridge = roof(b, h, r);
  for (const o of opens) if (o.type === 'window') windowSet(b, h, open ? { ...o, clear: true } : o, r); else doorSet(b, h, o, r);
  if (h.porch) porch(b, h, r);
  if (h.annex) leanTo(b, h, r);
  if (h.chimney) chimney(b, h, ridge);
  houseExtras(b, h, r, opens);
  if (open) roomParts(b, h, r);
  const mesh = new T.Mesh(b.build(`house-${h.id}`), mats.structure);
  mesh.name = `house-${h.id}`; mesh.castShadow = open; mesh.receiveShadow = true; // the rest cast through world/shadow-proxy.js
  let door = null;
  if (open) {
    const o = opens.find(q => q.type === 'door'), d = new GeoBuilder().set({ ao: 0.8 }), hinge = h.at(h.d / 2 - LOG / 2, o.u - o.w / 2);
    doorBoards(d, o.w - 0.01, o.h - 0.03, r);
    const m = new T.Mesh(d.build('door'), mats.structure); m.castShadow = m.receiveShadow = true;
    door = new T.Group(); door.name = 'door'; door.add(m); door.position.set(hinge[0], h.floorZ + 0.03, -hinge[1]);
    door.userData.base = Math.atan2(h.fy, h.fx); door.rotation.y = door.userData.base; // geometry x = f, y = r turned into the house frame
  }
  return { mesh, door, triangles: b.triangles };
}

export function createHouses(mats) {
  const group = new T.Group(), out = { group, meshes: [], door: null, triangles: 0 }; group.name = 'houses';
  for (const h of ALL_HOUSES) { const r = buildHouse(h, mats); group.add(r.mesh); out.meshes.push(r.mesh); out.triangles += r.triangles; if (r.door) { group.add(r.door); out.door = r.door; } }
  return out;
}
