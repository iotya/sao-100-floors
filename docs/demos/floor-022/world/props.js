// Felled logs, stumps, the handcart, the fallen trunk, net racks, boats and the lettered sign.
import * as T from 'three';
import { BENCHES, STUMPS, LOG_PILES, BARRIERS, SHORE_ITEMS, BOATS } from '../logic/props-data.js';
import { HOUSES } from '../logic/layout.js';
import { openingsOf } from '../logic/house-plan.js';
import { terrainAt } from '../logic/terrain.js';
import { bearingVec } from '../logic/coords.js';
import { PALETTE } from '../logic/palette.js';
import { rng, lerp } from '../logic/noise.js';
import { GeoBuilder, linear, mixRgb, scaleRgb } from './geo-builder.js';
import { ATLAS, LAYER } from './textures.js';
import { disc } from './house-extras.js';
import { gateSign } from './decks.js';

const P = k => linear(PALETTE[k]);
/** Frame: u along the item's axis, v across, z above the ground at its centre. */
const local = (b, o, z) => { const [ux, uy] = o.axis ?? [1, 0]; return b.frame(p => [o.x + ux * p[0] - uy * p[1], o.y + uy * p[0] + ux * p[1], z + p[2]]); };

function pile(b, o, r) {
  const rad = 0.17, gap = rad * 2.02; local(b, o, terrainAt(o.x, o.y));
  const base = Math.floor(o.hv * 2 / gap);
  for (let k = 0; k < o.rows; k++) for (let i = 0; i < base - k; i++) {
    const v = (i - (base - k - 1) / 2) * gap + (r() - 0.5) * 0.03, z = rad * 0.9 + k * gap * 0.866, R = rad * (0.86 + 0.24 * r()), l = o.hu * (0.93 + 0.12 * r()), s = (r() - 0.5) * 0.2;
    b.set({ layer: LAYER.bark, color: scaleRgb(P('trunk'), 1.1 + 0.5 * r()), ao: lerp(0.65, 1, k / o.rows) }); b.tube([s - l, v, z], [s + l, v + (r() - 0.5) * 0.05, z], R, R * 0.9, { sides: 9, rings: 2, wobble: 0.05, off: r() * 5, ends: scaleRgb(P('logEnd'), 0.7 + 0.4 * r()) });
  }
  b.set({ layer: LAYER.bark, color: scaleRgb(P('trunk'), 1.2) }); for (const s of [-1, 1]) for (const e of [-1, 1]) b.tube([s * o.hu * 0.66, e * (o.hv + 0.05), -0.3], [s * o.hu * 0.66, e * (o.hv + 0.09), 0.75], 0.05, 0.042, { sides: 6, ends: P('logEnd') });
}
function stump(b, o, r) {
  const z = terrainAt(o.x, o.y), sides = 11, rows = []; b.frame(p => [o.x + p[0], o.y + p[1], z + p[2]]); b.set({ layer: LAYER.bark, color: scaleRgb(P('trunk'), 1.35), ao: 0.95 });
  const ph = r() * 6; for (const [h, k] of [[-0.12, 1.75], [0.08, 1.32], [0.2, 1.06], [o.h, 1]]) { const row = []; for (let s = 0; s <= sides; s++) { const a = s / sides * 6.2832, lobe = 1 + (k - 1) * 0.55 * Math.sin(a * 4 + ph), q = o.r * k * lobe; row.push(b.vert([o.x + Math.cos(a) * q, o.y + Math.sin(a) * q, z + h], [Math.cos(a), Math.sin(a), k > 1.1 ? 0.5 : 0], [h * 1.2 + ph, s / sides * 2])); } rows.push(row); }
  for (let k = 0; k < 3; k++) for (let s = 0; s < sides; s++) b.quadIndex(rows[k][s], rows[k][s + 1], rows[k + 1][s + 1], rows[k + 1][s]);
  b.set({ layer: LAYER.endGrain, color: scaleRgb(P('logEnd'), 0.62 + 0.25 * r()) }); disc(b, [0, 0, o.h], o.r * 0.99, sides);
}
function sitLog(b, o) {
  local(b, o, terrainAt(o.x, o.y)); b.set({ layer: LAYER.bark, color: scaleRgb(P('trunk'), 1.45), ao: 0.95 });
  b.tube([-o.hu - 0.1, 0.02, 0.22], [o.hu + 0.1, -0.03, 0.2], 0.26, 0.22, { sides: 14, rings: 6, wobble: 0.035, bend: [0, 0.05, 0.0], ends: scaleRgb(P('logEnd'), 0.8) });
  b.set({ layer: LAYER.plank, color: scaleRgb(P('logSun'), 0.95) }); b.box([0, -0.0, 0.445], [0.75, 0, 0], [0, 0.13, 0], [0, 0, 0.012], { chamfer: 0.01 }); // worn flat
  b.set({ layer: LAYER.bark, color: scaleRgb(P('trunk'), 1.3) }); b.tube([-1.2, 0.1, 0.3], [-1.38, 0.32, 0.62], 0.05, 0.03, { sides: 6, ends: P('logEnd') }); b.tube([1.3, -0.1, 0.25], [1.42, -0.42, 0.38], 0.045, 0.03, { sides: 6, ends: P('logEnd') });
}
function chopBlock(b, o, r) {
  stump(b, o, r); b.frame(p => [o.x + p[0], o.y + p[1], terrainAt(o.x, o.y) + p[2]]); b.set({ ao: 0.95 });
  for (let k = 0; k < 9; k++) { const a = r() * 6.28, d = 0.45 + 0.6 * r(), t = r() * 3.14, x = Math.cos(a) * d, y = Math.sin(a) * d; b.set({ layer: LAYER.plank, color: scaleRgb(P('logEnd'), 0.7 + 0.35 * r()) }); b.box([x, y, 0.05], [Math.cos(t) * 0.17, Math.sin(t) * 0.17, 0], [-Math.sin(t) * 0.055, Math.cos(t) * 0.055, 0.01], [0, 0, 0.045], { end: P('logEnd') }); }
  b.set({ layer: LAYER.plank, color: P('plankNew') }); b.tube([-0.05, 0, o.h - 0.01], [-0.42, 0.1, o.h + 0.5], 0.016, 0.019, { sides: 7, ends: P('logEnd') }); // axe left in the block
  b.set({ layer: LAYER.plain, color: scaleRgb(P('iron'), 1.4) }); b.box([-0.05, 0.0, o.h + 0.03], [0.075, -0.02, 0.05], [0.004, 0.014, 0], [-0.03, 0, 0.045]);
}
function cart(b, o, r) {
  local(b, o, terrainAt(o.x, o.y)); const c = k => scaleRgb(P('plank'), k);
  for (const y of [-0.42, 0.42]) { b.set({ layer: LAYER.log, color: scaleRgb(P('logOld'), 1.1), ao: 0.95 }); b.tube([-1.0, y, 0.5], [2.0, y * 0.72, 0.22], 0.036, 0.03, { sides: 7, ends: P('logEnd') }); }
  for (let k = 0; k < 6; k++) { b.set({ layer: LAYER.plank, color: c(0.8 + 0.35 * r()) }); b.box([0, -0.42 + (k + 0.5) * 0.14, 0.52], [0.95, 0, -0.09], [0, 0.066, 0], [0, 0, 0.014], { off: k * 0.3 }); }
  for (const y of [-0.46, 0.46]) for (let k = 0; k < 2; k++) { b.color = c(0.85 + 0.25 * r()); b.box([0, y, 0.63 + k * 0.16], [0.95, 0, -0.09], [0, 0.014, 0], [0, 0, 0.07], { off: k }); }
  b.color = c(0.9); b.box([-0.95, 0, 0.78], [0, 0.46, 0], [0.014, 0, 0], [0, 0, 0.16]);
  for (const y of [-0.58, 0.58]) { // spoked wheels
    const C = [-0.1, y, 0.4], R = 0.4, n = 16, q = (a, rr, d = 0) => [C[0] + Math.cos(a) * rr, C[1] + d, C[2] + Math.sin(a) * rr];
    for (let k = 0; k < n; k++) { const a = k / n * 6.2832, e = (k + 1) / n * 6.2832, m = (a + e) / 2; b.set({ layer: LAYER.plank, color: c(0.75) }); b.box(q(m, R - 0.035), [-Math.sin(m) * R * 0.2, 0, Math.cos(m) * R * 0.2], [0, 0.03, 0], [Math.cos(m) * 0.035, 0, Math.sin(m) * 0.035]); b.set({ layer: LAYER.plain, color: P('iron') }); b.box(q(m, R + 0.004), [-Math.sin(m) * R * 0.2, 0, Math.cos(m) * R * 0.2], [0, 0.026, 0], [Math.cos(m) * 0.006, 0, Math.sin(m) * 0.006]); }
    b.set({ layer: LAYER.plank, color: c(0.85) }); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832; b.tube(q(a, 0.05), q(a, R - 0.05), 0.018, 0.015, { sides: 5 }); } b.tube(q(0, 0, -0.07), q(0, 0, 0.07), 0.065, 0.06, { sides: 9, ends: P('logEnd') });
  }
  b.set({ layer: LAYER.log, color: P('logOld') }); b.tube([-0.1, -0.6, 0.4], [-0.1, 0.6, 0.4], 0.03, 0.03, { sides: 6 });
  b.set({ layer: LAYER.weave, color: scaleRgb(P('rope'), 0.85) }); for (const [x, y, s] of [[-0.5, -0.14, 0.24], [-0.1, 0.16, 0.22], [0.3, -0.1, 0.2]]) { b.tube([x, y, 0.53], [x + 0.03, y, 0.7], s * 0.95, s, { sides: 10, wobble: 0.05 }); b.tube([x + 0.03, y, 0.7], [x + 0.06, y, 0.9], s, s * 0.3, { sides: 10, wobble: 0.08 }); b.tube([x + 0.06, y, 0.9], [x + 0.08, y, 1.0], s * 0.3, s * 0.42, { sides: 8, wobble: 0.12 }); }
}
function fallen(b, o, r) { // wind-thrown spruce with its root plate
  local(b, o, terrainAt(o.x, o.y)); b.set({ layer: LAYER.bark, color: scaleRgb(P('trunk'), 1.4), ao: 0.95 }); b.tube([-o.hu, 0, 0.5], [o.hu + 1.5, 0.3, 0.32], 0.34, 0.16, { sides: 11, rings: 7, wobble: 0.04 });
  for (let k = 0; k < 15; k++) { const t = 0.15 + 0.8 * r(), x = lerp(-o.hu, o.hu + 1.5, t), a = r() * 3.4 - 0.1, l = 0.35 + 0.9 * r(); b.color = scaleRgb(P('deadwood'), 0.8 + 0.4 * r()); b.tube([x, 0.3 * t, 0.45], [x + 0.3 * l, 0.3 * t + Math.cos(a) * l, 0.45 + Math.sin(a) * l], 0.03, 0.008, { sides: 5, rings: 2, bend: [0.06, 0, 0.05] }); }
  b.set({ layer: LAYER.dirt, color: scaleRgb(P('dirtDark'), 0.9) }); b.tube([-o.hu - 0.2, 0, 0.5], [-o.hu + 0.12, 0, 0.5], 1.05, 0.5, { sides: 12, wobble: 0.16, ends: P('dirtDark') });
  b.set({ layer: LAYER.bark, color: scaleRgb(P('trunk'), 1.2) }); for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283 + r() * 0.3, l = 1.0 + 0.7 * r(); b.tube([-o.hu, 0, 0.5], [-o.hu - 0.25 - 0.3 * r(), Math.cos(a) * l, 0.5 + Math.sin(a) * l], 0.07, 0.012, { sides: 5, rings: 2, bend: [0.12, 0, 0] }); }
}
function netRack(b, o) {
  local(b, o, terrainAt(o.x, o.y)); b.set({ layer: LAYER.log, color: scaleRgb(P('logOld'), 1.15), ao: 1 });
  for (const s of [-1, 1]) { b.tube([s * o.hu, -0.4, -0.3], [s * o.hu, 0.03, 1.78], 0.045, 0.036, { sides: 7, ends: P('logEnd') }); b.tube([s * o.hu, 0.4, -0.3], [s * o.hu, -0.03, 1.8], 0.045, 0.036, { sides: 7, ends: P('logEnd') }); }
  b.tube([-o.hu - 0.25, 0, 1.68], [o.hu + 0.25, 0, 1.7], 0.04, 0.035, { sides: 7, ends: P('logEnd') });
}
function mooring(b) { // two posts and lines on the small pier are part of the boat meshes; here only the bollards
  for (const o of BOATS) { void o; }
  b.frame(null);
}

export function boatGeometry(r = rng(5)) {
  const b = new GeoBuilder(), L = 2.05, N = 12, K = 5, sec = t => { const w = 0.62 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t < 0 ? t * 0.86 : t), 2.4)), 0.62) + 0.015, keel = 0.02 + 0.3 * Math.pow(Math.abs(t), 3.2), top = 0.42 + 0.2 * t * t; return { w, keel, top }; };
  const pt = (t, k, s, inn = 0) => { const q = sec(t), u = k / K, a = u * 1.35; return [t * L, s * Math.max(0, q.w * Math.sin(a) / Math.sin(1.35) - inn), lerp(q.keel, q.top, (1 - Math.cos(a)) / (1 - Math.cos(1.35))) + inn * 0.8]; };
  for (const s of [-1, 1]) for (let k = 0; k < K; k++) for (let i = 0; i < N; i++) { // clinker strakes, each lapping the one below
    const t0 = -1 + 2 * i / N, t1 = -1 + 2 * (i + 1) / N, lap = 0.018, q = (t, kk, o) => { const p = pt(t, kk, s); return [p[0], p[1] + s * o, p[2]]; }, tone = scaleRgb(mixRgb(P('plank'), P('woodWet'), k < 2 ? 0.6 : 0.15), 0.85 + 0.14 * ((k * 7 + 3) % 3));
    b.set({ layer: LAYER.plank, color: tone, ao: 1 }); b.face([q(t0, k, lap), q(t1, k, lap), q(t1, k + 1, 0), q(t0, k + 1, 0)], [[t0, k * 0.3], [t1, k * 0.3], [t1, k * 0.3 + 0.18], [t0, k * 0.3 + 0.18]], { toward: [0, s, -0.35] });
    b.set({ color: scaleRgb(tone, 0.9), ao: 0.7 }); const j = (t, kk) => pt(t, kk, s, 0.022); b.face([j(t0, k), j(t1, k), j(t1, k + 1), j(t0, k + 1)], [[t0, k * 0.3], [t1, k * 0.3], [t1, k * 0.3 + 0.18], [t0, k * 0.3 + 0.18]], { toward: [0, -s, 0.5] });
  }
  b.ao = 1; for (const s of [-1, 1]) for (let i = 0; i < N; i++) { b.set({ layer: LAYER.plank, color: scaleRgb(P('trim'), 1.1) }); const p = pt(-1 + 2 * i / N, K, s), q = pt(-1 + 2 * (i + 1) / N, K, s); b.tube([p[0], p[1], p[2] + 0.01], [q[0], q[1], q[2] + 0.01], 0.026, 0.026, { sides: 6 }); }
  b.set({ layer: LAYER.log, color: P('trim') }); b.tube([L * 1.0, 0, 0.3], [L * 1.03, 0, 0.72], 0.035, 0.03, { sides: 6, ends: P('logEnd') }); b.tube([-L * 0.99, 0, 0.28], [-L * 1.01, 0, 0.66], 0.035, 0.03, { sides: 6, ends: P('logEnd') });
  for (const x of [-1.0, 0.05, 1.05]) { b.set({ layer: LAYER.plank, color: scaleRgb(P('plank'), 0.95 + 0.2 * r()) }); b.block([x, 0, 0.35], [0.24, 2 * sec(x / L).w - 0.05, 0.03], { chamfer: 0.006 }); }
  b.set({ layer: LAYER.plank, color: scaleRgb(P('plank'), 0.7), ao: 0.6 }); for (const y of [-0.2, 0, 0.2]) b.block([0, y, 0.12], [2.7, 0.17, 0.02], {});
  b.set({ ao: 1, color: scaleRgb(P('plankNew'), 0.9) }); for (const s of [-1, 1]) { b.tube([-1.25, s * 0.2, 0.41], [1.2, s * 0.27, 0.43], 0.02, 0.022, { sides: 6, ends: P('logEnd') }); b.box([-1.5, s * 0.19, 0.41], [0.28, 0, 0], [0, 0.065, 0], [0, 0, 0.01]); }
  b.set({ layer: LAYER.weave, color: P('rope') }); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283, c = (i + 1) / 14 * 6.283; for (const [R, z] of [[0.13, 0.15], [0.11, 0.18]]) b.tube([1.45 + Math.cos(a) * R, Math.sin(a) * R, z + 0.05], [1.45 + Math.cos(c) * R, Math.sin(c) * R, z + 0.05], 0.014, 0.014, { sides: 4, grain: 3 }); }
  return b.build('boat');
}

/** A hanging net: width w along x, drop d, pinned along the top with sag. */
function netGeometry(w, d) {
  const g = new T.BufferGeometry(), p = [], uv = [], n = [], ix = [], A = ATLAS.net, NX = Math.max(2, Math.round(w / 0.7)), NY = 3;
  for (let i = 0; i < NX; i++) { const b = p.length / 3; for (let y = 0; y <= NY; y++) for (let x = 0; x <= 2; x++) { const t = (i + x / 2) / NX, v = y / NY, sag = Math.sin(t * Math.PI * 3) ** 2 * 0.1, fold = Math.sin(t * 17) * 0.05 * (0.4 + v); p.push((t - 0.5) * w * (1 - 0.06 * v), -v * d * (0.88 + 0.12 * Math.sin(t * 9)) - sag * (1 - v), fold); n.push(fold * 3, 0.2, 1); uv.push(lerp(A[0], A[2], 0.03 + 0.94 * x / 2), lerp(A[1], A[3], 0.03 + 0.94 * v)); } for (let y = 0; y < NY; y++) for (let x = 0; x < 2; x++) { const q = b + y * 3 + x; ix.push(q, q + 1, q + 4, q, q + 4, q + 3); } }
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeBoundingSphere(); g.name = 'net';
  return g;
}
/** Where nets hang: { x, y, z (top), bearing the sheet faces, w, d }. */
export function netSpots() {
  const rack = SHORE_ITEMS.find(s => s.kind === 'netRack'), out = [{ x: rack.x, y: rack.y, z: terrainAt(rack.x, rack.y) + 1.68, ux: rack.axis[0], uy: rack.axis[1], w: rack.hu * 1.9, d: 1.15 }];
  for (const h of HOUSES.filter(q => q.extra === 'net')) { // under the porch beam, on the side away from the door
    const door = openingsOf(h).find(o => o.type === 'door'), s = door.u > 0 ? -1 : 1, [x, y] = h.at(h.d / 2 + h.porch - 0.18, s * (h.w / 4 + 0.35)); out.push({ x, y, z: h.floorZ + 2.55, ux: h.rx, uy: h.ry, w: h.w / 2 - 1.1, d: 1.3 });
  }
  return out;
}

/** Lettered board. Needs a canvas; without one (tests) the plain board is still there. */
function signTexture(text, sub) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 512; c.height = 160; const x = c.getContext('2d');
  x.clearRect(0, 0, 512, 160); x.fillStyle = 'rgba(38,28,20,0.92)'; x.textBaseline = 'middle'; x.textAlign = 'center'; x.font = '600 74px "Noto Serif TC","Songti TC","PMingLiU",serif'; x.fillText(text, 236, 66); x.font = '500 30px Georgia,serif'; x.fillText(sub, 236, 124);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function createProps(mats) {
  const group = new T.Group(), b = new GeoBuilder(), r = rng(1234), make = { pile, stump, sitLog, cart, fallen, netRack, chopBlock }; group.name = 'props';
  for (const o of [...BENCHES, ...STUMPS, ...LOG_PILES, ...BARRIERS, ...SHORE_ITEMS]) if (make[o.kind]) make[o.kind](b, o, r);
  mooring(b);
  const s = gateSign(), v = s.along, f = s.face; b.frame(null); b.set({ layer: LAYER.plank, color: scaleRgb(P('plankNew'), 0.85), ao: 1 }); // finger board pointing on along the boardwalk
  b.box([s.x + f[0] * 0.07, s.y + f[1] * 0.07, s.z], [v[0] * -0.46, v[1] * -0.46, 0], [0, 0, 0.15], [f[0] * 0.016, f[1] * 0.016, 0], { chamfer: 0.006 });
  const mesh = new T.Mesh(b.build('props'), mats.structure); mesh.name = 'props'; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  const letters = signTexture('森林之家 K4  →', 'Forest House K4');
  if (letters) { const m = new T.Mesh(new T.PlaneGeometry(0.88, 0.275), new T.MeshStandardMaterial({ map: letters, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 })); m.name = 'sign-letters'; m.position.set(s.x + f[0] * 0.09, s.z, -(s.y + f[1] * 0.09)); m.rotation.y = Math.atan2(f[0], -f[1]); group.add(m); }
  const boatGeo = boatGeometry(), boats = BOATS.map(o => { const m = new T.Mesh(boatGeo, mats.structure), g = new T.Group(); m.castShadow = m.receiveShadow = true; m.name = o.id; g.add(m); g.position.set(o.x, -0.12, -o.y); g.rotation.order = 'YXZ'; g.userData = { ...o, yaw: Math.PI / 2 - o.bearing * Math.PI / 180 }; g.rotation.y = g.userData.yaw; group.add(g); return g; });
  const nets = netSpots().map((q, i) => { const m = new T.Mesh(netGeometry(q.w, q.d), mats.net); m.position.set(q.x, q.z, -q.y); m.rotation.order = 'YXZ'; m.rotation.y = Math.atan2(q.uy, q.ux); m.name = `net${i}`; group.add(m); return m; });
  void bearingVec;
  return {
    group, mesh, boats, nets,
    update(t, gust, calm = 1) {
      for (const g of boats) { const o = g.userData, a = calm * (0.45 + 0.55 * gust); g.position.y = -0.12 + 0.03 * Math.sin(t * 0.9 + o.phase) * (0.5 + 0.5 * gust); g.rotation.set(0.018 * a * Math.sin(t * 0.7 + o.phase), o.yaw + 0.07 * a * Math.sin(t * 0.21 + o.phase), 0.03 * a * Math.sin(t * 1.1 + o.phase * 2), 'YXZ'); }
      nets.forEach((m, i) => { m.rotation.x = calm * ((0.03 + 0.12 * gust) * Math.sin(t * 1.3 + i * 2) + 0.09 * gust); });
    },
  };
}
