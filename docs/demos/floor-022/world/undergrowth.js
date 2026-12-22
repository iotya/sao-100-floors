// Grass, ferns, reeds, cones, sticks and boulders, drawn only near the player.
import * as T from 'three';
import { buildUndergrowth, buildRocks } from '../logic/forest.js';
import { terrainAt, terrainNormal, shoreDistance } from '../logic/terrain.js';
import { PALETTE } from '../logic/palette.js';
import { lerp, rng } from '../logic/noise.js';
import { ATLAS, LAYER } from './textures.js';
import { GeoBuilder, linear, mixRgb, scaleRgb } from './geo-builder.js';
import { CardBuilder } from './trees.js';
import { InstanceField } from './instance-field.js';

const inset = (b, u, v) => [lerp(b[0], b[2], 0.02 + 0.96 * u), lerp(b[1], b[3], 0.02 + 0.96 * v)];

function tuft(root, tip, { h = 0.42, w = 0.34, cards = 3, lean = 0.16 } = {}) {
  const b = new CardBuilder();
  for (let k = 0; k < cards; k++) {
    const a = k / cards * Math.PI + 0.3, dx = Math.cos(a), dz = Math.sin(a), ox = -dz * lean * (k % 2 ? 1 : -1), oz = dx * lean * (k % 2 ? 1 : -1);
    b.grid([0, 0.5, 1].map(v => [-1, 1].map(s => b.v([dx * s * w + ox * v * v, h * v - 0.02, dz * s * w + oz * v * v], [ox * 1.2, 1, oz * 1.2], inset(ATLAS.grass, (s + 1) / 2, v), mixRgb(root, tip, v), lerp(0.42, 1, v)))));
  }
  return b.build('tuft');
}
function fern() {
  const b = new CardBuilder(), root = linear(PALETTE.needleMid), tip = linear(PALETTE.fern), n = 6;
  for (let k = 0; k < n; k++) {
    const a = k / n * 6.283 + (k % 2) * 0.25, out = [Math.cos(a), Math.sin(a)], side = [-out[1], out[0]], len = 0.55 + 0.12 * (k % 3), w = 0.15;
    b.grid([0, 0.45, 1].map(u => [-1, 1].map(s => { const y = 0.02 + len * (0.95 * u - 0.72 * u * u); return b.v([out[0] * len * u + side[0] * s * w, y, out[1] * len * u + side[1] * s * w], [out[0] * 0.4, 1, out[1] * 0.4], inset(ATLAS.fern, (s + 1) / 2, u), mixRgb(root, tip, u), lerp(0.4, 1, u)); })));
  }
  return b.build('fern');
}
function cone() { const b = new GeoBuilder().set({ layer: LAYER.bark, color: scaleRgb(linear(PALETTE.logOld), 1.5), ao: 0.85 }); b.tube([-0.05, 0, 0.022], [0, 0, 0.026], 0.012, 0.026, { sides: 6, grain: 4 }); b.tube([0, 0, 0.026], [0.06, 0, 0.022], 0.026, 0.006, { sides: 6, grain: 4 }); return b.build('cone'); }
function stick() { const b = new GeoBuilder().set({ layer: LAYER.bark, color: linear(PALETTE.deadwood), ao: 0.85 }); b.tube([-0.36, 0, 0.012], [0.05, 0.03, 0.022], 0.007, 0.011, { sides: 4 }); b.tube([0.05, 0.03, 0.022], [0.42, 0.0, 0.012], 0.011, 0.005, { sides: 4 }); b.tube([0.05, 0.03, 0.022], [0.2, 0.17, 0.03], 0.006, 0.003, { sides: 3 }); return b.build('stick'); }
export function rockGeometry(seed) {
  const g = new T.IcosahedronGeometry(1, 2), r = rng(seed), p = g.attributes.position, planes = Array.from({ length: 9 }, () => { const u = r() * 2 - 1, a = r() * 6.283, k = Math.sqrt(1 - u * u); return [Math.cos(a) * k, u, Math.sin(a) * k, 0.62 + 0.26 * r()]; });
  for (let i = 0; i < p.count; i++) { let k = 1; const v = [p.getX(i), p.getY(i), p.getZ(i)]; for (const q of planes) { const d = v[0] * q[0] + v[1] * q[1] + v[2] * q[2]; if (d > q[3]) k = Math.min(k, q[3] / d + (1 - q[3] / d) * 0.12); } p.setXYZ(i, v[0] * k, v[1] * k, v[2] * k); }
  g.computeVertexNormals();
  // welded normals for a worn look, half way to the facets
  const n = g.attributes.normal, uv = new Float32Array(p.count * 2), col = new Float32Array(p.count * 3), aux = new Float32Array(p.count * 3), stone = linear(PALETTE.pebble);
  for (let i = 0; i < p.count; i++) { const l = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)); n.setXYZ(i, n.getX(i) * 0.4 + p.getX(i) / l * 0.6, n.getY(i) * 0.4 + p.getY(i) / l * 0.6, n.getZ(i) * 0.4 + p.getZ(i) / l * 0.6);
    uv[i * 2] = p.getX(i) * 0.35 + p.getY(i) * 0.2; uv[i * 2 + 1] = p.getZ(i) * 0.35 - p.getY(i) * 0.2; const k = 0.72 + 0.2 * p.getY(i); col.set([stone[0] * k, stone[1] * k, stone[2] * k], i * 3); aux.set([LAYER.plain, lerp(0.5, 1, p.getY(i) * 0.5 + 0.5), 0], i * 3); }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('aux', new T.BufferAttribute(aux, 3)); g.name = 'rock';
  return g;
}

const up = new T.Vector3(0, 1, 0);
function matrixOn(x, y, z, yaw, s, tilt = 1) { // stands on the slope
  const n = terrainNormal(x, y, 0.3), q = new T.Quaternion().setFromUnitVectors(up, new T.Vector3(n[0] * tilt, n[2], -n[1] * tilt).normalize()).multiply(new T.Quaternion().setFromAxisAngle(up, yaw));
  return new T.Matrix4().compose(new T.Vector3(x, z, -y), q, Array.isArray(s) ? new T.Vector3(...s) : new T.Vector3(s, s, s)).toArray();
}

/** Reeds at the quiet corners of the shore: the end of the west path and beside the brook mouth. */
export function reedSpots() {
  const r = rng(660), out = [];
  for (const [cx, cy, rad, want] of [[-76, 122, 9, 90], [-69, 106, 4, 22], [112, -19.5, 4, 26], [80, -8, 5, 18], [28, 7, 3.5, 12]]) for (let n = 0, k = 0; n < 900 && k < want; n++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * rad, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, s = shoreDistance(x, y); if (s > 0.9 || s < -5) continue;
    k++; out.push({ x, y, z: terrainAt(x, y), s: 0.85 + 0.5 * r(), yaw: r() * 6.283 });
  }
  return out;
}

export function createUndergrowth(mats, quality) {
  const group = new T.Group(); group.name = 'undergrowth'; const all = buildUndergrowth(), rocks = buildRocks(), grass = linear(PALETTE.grass), dry = linear(PALETTE.grassDry);
  const item = (g, h) => ({ m: matrixOn(g.x, g.y, g.z, g.yaw, g.s), x: g.x, y: g.z, z: -g.y, r: h }), of = k => all.filter(g => g.kind === k), G = of('grass');
  const fields = [
    new InstanceField(G.filter((_, i) => i % 3).map(g => item(g, 0.8)), [{ geometry: tuft(scaleRgb(grass, 0.8), scaleRgb(mixRgb(grass, dry, 0.35), 1.25)), material: mats.low, far: quality.grass }], 'grass'),
    new InstanceField(G.filter((_, i) => i % 3 === 0).map(g => item(g, 0.8)), [{ geometry: tuft(scaleRgb(mixRgb(grass, dry, 0.5), 0.8), scaleRgb(dry, 1.2), { h: 0.5, w: 0.3 }), material: mats.low, far: quality.grass }], 'grass-dry'),
    new InstanceField(of('fern').map(g => item(g, 1)), [{ geometry: fern(), material: mats.low, far: quality.grass * 1.1 }], 'fern'),
    new InstanceField(reedSpots().map(g => item(g, 2)), [{ geometry: tuft(scaleRgb(mixRgb(grass, dry, 0.4), 0.7), scaleRgb(dry, 1.1), { h: 1.75, w: 0.4, cards: 3, lean: 0.22 }), material: mats.low, far: 140 }], 'reeds'),
    new InstanceField(of('cone').map(g => item(g, 0.2)), [{ geometry: cone(), material: mats.structure, far: quality.grass * 0.5 }], 'cones'),
    new InstanceField(of('stick').map(g => item(g, 0.5)), [{ geometry: stick(), material: mats.structure, far: quality.grass * 0.8 }], 'sticks'),
    ...[0, 1].map(k => new InstanceField(rocks.filter((_, i) => i % 2 === k).map(q => ({ m: matrixOn(q.x, q.y, q.z, q.yaw, q.s, 0.5), x: q.x, y: q.z, z: -q.y, r: 0.6 })), [{ geometry: rockGeometry(31 + k), material: mats.structure, far: 75, castShadow: true }], `rocks${k}`)),
  ];
  for (const f of fields) group.add(...f.meshes);
  return { group, fields, update(view) { for (const f of fields) f.update(view); } };
}
