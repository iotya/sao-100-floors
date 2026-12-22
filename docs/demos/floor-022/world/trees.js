// Conifers: three grown forms and one sapling, each in two detail levels, plus side-view cards for the distance.
// Geometry is one unit tall; instances scale it to the tree's height.
import * as T from 'three';
import { ATLAS } from './textures.js';
import { linear, mixRgb } from './geo-builder.js';
import { PALETTE } from '../logic/palette.js';
import { rng, lerp, clamp, smoothstep } from '../logic/noise.js';
import { bearingVec } from '../logic/coords.js';
import { LAKE } from '../logic/lake.js';
import { terrainAt, shoreDistance } from '../logic/terrain.js';
import { InstanceField } from './instance-field.js';

const inset = (b, u, v) => [lerp(b[0], b[2], 0.012 + 0.976 * u), lerp(b[1], b[3], 0.012 + 0.976 * v)];

export class CardBuilder {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.s = []; this.i = []; }
  v(p, n, uv, c, shade) { const l = Math.hypot(...n) || 1; this.p.push(...p); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.uv.push(...uv); this.c.push(...c); this.s.push(shade); return this.p.length / 3 - 1; }
  grid(rows) { for (let r = 1; r < rows.length; r++) for (let k = 1; k < rows[r].length; k++) this.i.push(rows[r - 1][k - 1], rows[r - 1][k], rows[r][k], rows[r - 1][k - 1], rows[r][k], rows[r][k - 1]); }
  build(name) {
    const g = new T.BufferGeometry(), f = (a, k) => new T.BufferAttribute(new Float32Array(a), k);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('shade', f(this.s, 1)); g.setIndex(this.i);
    g.name = name; g.computeBoundingSphere(); return g;
  }
}

const C = { deep: linear(PALETTE.needleDeep), mid: linear(PALETTE.needleMid), tip: linear(PALETTE.needleTip), trunk: linear(PALETTE.trunk), dead: linear(PALETTE.deadwood) };
// crown: first live bough and widest radius as a share of the height; whorls and boughs per whorl; droop
const FORMS = [
  { seed: 11, base: 0.30, wide: 0.135, whorls: 15, boughs: 7, droop: 0.42, bend: 0.012 },
  { seed: 23, base: 0.36, wide: 0.115, whorls: 14, boughs: 7, droop: 0.58, bend: -0.018 },
  { seed: 37, base: 0.24, wide: 0.155, whorls: 15, boughs: 7, droop: 0.3, bend: 0.02 },
  { seed: 51, base: 0.05, wide: 0.225, whorls: 9, boughs: 6, droop: 0.22, bend: 0.0, young: true },
];

/** level 0 = near, 1 = middle distance and shadow caster. */
export function treeGeometry(form, level) {
  const F = FORMS[form], r = rng(F.seed), b = new CardBuilder(), near = level === 0, B = ATLAS.bough, K = ATLAS.bark;
  const axis = h => F.bend * Math.sin(h * 3.4); // slight natural curve
  const R0 = F.young ? 0.011 : 0.0122;
  { // trunk with a flared foot
    const sides = near ? 7 : 4, hs = near ? [0, 0.035, 0.18, 0.42, 0.7, 0.985] : [0, 0.4, 0.97], rows = [], barkV = near ? [0, 0.25, 1, 0.45, 1, 0.5] : [0.1, 1, 0.5]; // coarse bark only at the foot
    hs.forEach((h, k) => {
      const rad = R0 * (1 - h) ** 0.75 * (h === 0 ? 1.75 : h < 0.05 ? 1.18 : 1) + 0.0006, row = [], shade = lerp(0.62, 0.8, smoothstep(0, 0.2, h)) * (h > F.base ? 0.62 : 1);
      for (let s = 0; s <= sides; s++) {
        const a = s / sides * Math.PI * 2, root = h === 0 ? 1 + 0.25 * Math.sin(a * 3 + F.seed) : 1, c = mixRgb(C.trunk, C.dead, 0.25 * smoothstep(0.1, 0.5, h));
        row.push(b.v([Math.cos(a) * rad * root + axis(h), h, Math.sin(a) * rad * root], [Math.cos(a), 0.05, Math.sin(a)], inset(K, s / sides, barkV[k]), c.map(v => v * 1.9), shade));
      }
      rows.push(row);
    });
    b.grid(rows);
  }
  if (near && !F.young) for (let i = 0; i < 9; i++) { // dead snags under the crown
    const h = lerp(0.09, F.base + 0.03, r()), a = r() * 6.283, l = 0.018 + 0.045 * r(), d = [Math.cos(a), -0.25 - 0.3 * r(), Math.sin(a)], w = 0.0016, p = [axis(h) + d[0] * R0 * 0.7, h, d[2] * R0 * 0.7];
    const side = [-d[2] * w, 0, d[0] * w], uv = inset(K, 0.5, 0.5), c = C.dead, n = [d[0] * 0.4, 1, d[2] * 0.4];
    const q = [b.v([p[0] - side[0], h - w, p[2] - side[2]], n, uv, c, 0.7), b.v([p[0] + side[0], h + w, p[2] + side[2]], n, uv, c, 0.7), b.v([p[0] + d[0] * l, h + d[1] * l, p[2] + d[2] * l], n, uv, c, 0.8)]; b.i.push(...q);
  }
  // dark heart of the crown: upright side views, so the tree is never see-through
  const S = ATLAS.spruce, lowV = 0.14, crown = near ? 3 : 3;
  for (let k = 0; k < crown; k++) {
    const a = k / crown * Math.PI + F.seed, w = F.wide * (near ? 0.86 : 1.16) * (0.92 + 0.16 * r()), dx = Math.cos(a), dz = Math.sin(a), y0 = F.base - 0.03 + 0.03 * r(), rows = [];
    for (const v of [0, 0.45, 1]) { const h = lerp(y0, 1.02, v); rows.push([-1, 1].map(s => b.v([axis(h) + dx * s * w, h, dz * s * w], [dx * s * 1.6 - dz * 0.4, 0.55, dz * s * 1.6 + dx * 0.4], inset(S, (s + 1) / 2, lerp(lowV, 1, v)), mixRgb(C.deep, C.mid, near ? 0.25 + 0.55 * v : 0.45 + 0.5 * v), near ? lerp(0.5, 1, v) : lerp(0.6, 1.1, v)))); }
    b.grid(rows);
  }
  const whorls = near ? F.whorls : Math.ceil(F.whorls * 0.45), boughs = near ? F.boughs : 4;
  for (let w = 0; w < whorls; w++) {
    const t = whorls > 1 ? w / (whorls - 1) : 0, h = lerp(F.base, 0.93, Math.pow(t, 0.86)) + (r() - 0.5) * 0.02, low = 1 - smoothstep(0, 0.16, t);
    const reach = F.wide * (Math.pow(1 - t, 0.8) * (1 - 0.25 * low) + 0.1), m = Math.max(3, Math.round(boughs * (1 - 0.45 * t))), spin = r() * 6.283;
    for (let k = 0; k < m; k++) {
      if (low > 0.5 && r() < 0.3) continue; // gaps in the lowest whorl
      const a = spin + (k + (r() - 0.5) * 0.6) / m * Math.PI * 2, len = reach * (0.7 + 0.5 * r()), wide = len * (near ? 0.46 : 0.62) * (0.9 + 0.25 * r()) * (1 + 0.35 * t), out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]];
      const lift = lerp(0.1, 0.55, t), drop = F.droop * (1 - 0.35 * t) + 0.12 * r(), rowsN = near && t < 0.6 ? 3 : 2, rows = [], y0 = h + (r() - 0.5) * 0.03;
      for (let j = 0; j < rowsN; j++) {
        const u = j / (rowsN - 1), x = len * u, y = y0 + len * (lift * u - (drop + lift * 0.6) * u * u), row = [];
        for (const s of rowsN === 3 ? [-1, 0, 1] : [-1, 1]) {
          const edge = Math.abs(s), yy = y - edge * wide * 0.3 * (1 - 0.3 * u), col = mixRgb(mixRgb(C.deep, C.mid, clamp(u * 0.9 + 0.35 * t, 0, 1)), C.tip, clamp((u - 0.55) * 0.7 + (edge * 0.1) + 0.2 * t * u, 0, 0.6));
          row.push(b.v([axis(h) + out[0] * x + side[0] * s * wide, yy, out[2] * x + side[2] * s * wide], [out[0] * (0.35 + 0.5 * u) + side[0] * s * 0.3, 0.85, out[2] * (0.35 + 0.5 * u) + side[2] * s * 0.3], inset(B, 0.5 + s * 0.5, u), col, lerp(0.5, 1.1, clamp(u * 0.75 + 0.35 * t + 0.1 * edge, 0, 1)) * (0.78 + 0.22 * t)));
        }
        rows.push(row);
      }
      b.grid(rows);
    }
  }
  return b.build(`tree-${form}-${level}`);
}

/** Two crossed side views, for trees too far away to walk to. */
export function cardGeometry() {
  const b = new CardBuilder(), S = ATLAS.spruce;
  for (let k = 0; k < 2; k++) {
    const a = k * Math.PI / 2, dx = Math.cos(a) * 0.24, dz = Math.sin(a) * 0.24;
    b.grid([0, 1].map(j => [-1, 1].map(s => b.v([dx * s, j, dz * s], [dx * s * 2.2, 0.55, dz * s * 2.2], inset(S, (s + 1) / 2, j), mixRgb(C.deep, C.mid, 0.35 + 0.5 * j), lerp(0.55, 1, j)))));
  }
  return b.build('tree-card');
}

export function treeMatrix(t, out = new T.Matrix4()) {
  const [e, n] = bearingVec(t.tiltDir * 57.3), q = new T.Quaternion().setFromAxisAngle(new T.Vector3(e, 0, -n), t.tilt).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), t.yaw));
  return out.compose(new T.Vector3(t.x, t.z, -t.y), q, new T.Vector3(t.h, t.h, t.h));
}

/** Tree line on the far shores: rows behind the lake edge plus loose groups on the hills. */
export function buildFarTrees() {
  const r = rng(6022), out = [], n = LAKE.length;
  const put = (x, y, h) => { if (Math.hypot(x, y) < 425 || shoreDistance(x, y) < 3) return; out.push({ x, y, z: terrainAt(x, y) - 0.6, h, yaw: r() * 3.14, tilt: 0, tiltDir: 0 }); };
  for (let i = 0; i < n; i++) {
    const a = LAKE[i], b = LAKE[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, near = Math.hypot(a[0], a[1]) < 1100 ? 1 : 0;
    for (const [off, gap, k] of [[7, 7.5, 0.85], [24, 8.5, 1.05], [62, 12, 1.2]]) for (let s = r() * gap; s < l; s += gap * (0.55 + 0.9 * r()) * (near ? 0.85 : 1)) {
      if (r() < 0.06) { s += gap * 2.5 * r(); continue; } // breaks in the line
      const o = off + (r() - 0.3) * off * 0.8; put(a[0] + (b[0] - a[0]) * s / l + nx * o, a[1] + (b[1] - a[1]) * s / l + ny * o, k * lerp(13, 27, r() ** 1.3));
    }
  }
  for (let k = 0; k < 5200; k++) { const i = Math.floor(r() * n), a = LAKE[i], b = LAKE[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, o = 70 + 520 * r() ** 1.2; put(a[0] - (b[1] - a[1]) / l * o + (r() - 0.5) * 60, a[1] + (b[0] - a[0]) / l * o + (r() - 0.5) * 60, lerp(18, 32, r())); }
  return out;
}

export function createForest(mats, trees, outer, farTrees, quality) {
  const group = new T.Group(); group.name = 'forest';
  const fields = [], forms = [0, 1, 2, 3], tmp = new T.Matrix4(), items = forms.map(() => []);
  for (const t of trees) items[t.young ? 3 : t.form].push({ m: treeMatrix(t, tmp).toArray(), x: t.x, y: t.z + t.h * 0.5, z: -t.y, r: t.h * 0.5 });
  const casters = [];
  for (const f of forms) {
    const lod0 = treeGeometry(f, 0), lod1 = treeGeometry(f, 1);
    const field = new InstanceField(items[f], [{ geometry: lod0, material: mats.tree, far: quality.treeFar }, { geometry: lod1, material: mats.tree, far: 1e4 }], `tree${f}`);
    fields.push(field); group.add(...field.meshes);
    const c = new T.InstancedMesh(lod1, mats.tree, Math.max(1, items[f].length)); // shadow pass only
    c.customDepthMaterial = mats.treeDepth; c.castShadow = true; c.frustumCulled = false; c.name = `tree${f}-shadow`; c.userData.items = items[f]; c.userData.n = 0;
    c.onBeforeShadow = () => { c.count = c.userData.n; }; c.onBeforeRender = () => { c.count = 0; }; c.count = 0;
    casters.push(c); group.add(c);
  }
  const card = cardGeometry(), far = [...outer.slice(0, Math.round(outer.length * quality.outer)), ...farTrees];
  const cards = [], SECTORS = 10, bySector = Array.from({ length: SECTORS }, () => []); // wedges round the block, so what is behind the visitor is not drawn
  for (const t of far) bySector[Math.floor((Math.atan2(t.y, t.x) / (2 * Math.PI) + 1) * SECTORS) % SECTORS].push(t);
  for (const list of bySector) { if (!list.length) continue; const m = new T.InstancedMesh(card, mats.tree, list.length); m.name = 'tree-cards'; list.forEach((t, i) => m.setMatrixAt(i, treeMatrix(t, tmp))); m.computeBoundingSphere(); cards.push(m); }
  group.add(...cards);
  const L = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3();
  return {
    group, fields, casters, cards, farCount: far.length,
    /** Level of detail and culling for the current view. */
    update(view) { for (const f of fields) f.update(view); },
    /** Pick the trees whose shadow can fall inside the shadow box. */
    updateShadow(focus, dir, half) {
      L.copy(dir).normalize(); e1.set(0, 1, 0).cross(L); if (e1.lengthSq() < 1e-6) e1.set(1, 0, 0); e1.normalize(); e2.copy(L).cross(e1);
      for (const c of casters) {
        let n = 0; const a = c.instanceMatrix.array;
        for (const t of c.userData.items) {
          const dx = t.x - focus.x, dy = t.y - focus.y, dz = t.z - focus.z, along = dx * L.x + dy * L.y + dz * L.z;
          if (along < -half * 1.6 || along > 260) continue;
          if (Math.abs(dx * e1.x + dy * e1.y + dz * e1.z) > half + t.r * 0.6 || Math.abs(dx * e2.x + dy * e2.y + dz * e2.z) > half + t.r) continue;
          a.set(t.m, n * 16); n++;
        }
        c.userData.n = n; c.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
