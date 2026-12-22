// Collects merged geometry for the structure material. Input in local coordinates (or a frame such as a house's
// (f, r, z)); output in Three.js space. aux = (texture layer, baked ambient occlusion, glow slot).
import * as T from 'three';
import { LAYER } from './textures.js';

const cache = new Map();
export function linear(hex) {
  if (!cache.has(hex)) { const c = new T.Color(hex); cache.set(hex, [c.r, c.g, c.b]); }
  return cache.get(hex);
}
export const mixRgb = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const scaleRgb = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

export class GeoBuilder {
  constructor() {
    this.p = []; this.n = []; this.uv = []; this.c = []; this.a = []; this.i = [];
    this.map = p => p;            // frame -> local coordinates
    this.color = [1, 1, 1]; this.layer = LAYER.plain; this.ao = 1; this.glow = 0;
    this.aoAt = null;             // optional (local point, normal) -> 0..1
  }
  set(o) { Object.assign(this, o); return this; }
  frame(fn) { this.map = fn ?? (p => p); return this; }
  get count() { return this.p.length / 3; }
  get triangles() { return this.i.length / 3; }

  vert(local, normal, uv, color = this.color) {
    this.p.push(local[0], local[2], -local[1]); this.n.push(normal[0], normal[2], -normal[1]); this.uv.push(uv[0], uv[1]);
    this.c.push(color[0], color[1], color[2]);
    this.a.push(this.layer, this.aoAt ? this.aoAt(local, normal) * this.ao : this.ao, this.glow);
    return this.count - 1;
  }
  /** Flat polygon (3 or 4 points, frame coordinates) facing away from `from`, or along `toward`. */
  face(pts, uvs, { from, toward, colors } = {}) {
    let P = pts.map(this.map), n = norm(cross(sub(P[1], P[0]), sub(P[2], P[0]))), order = pts.map((_, i) => i);
    const o = from ? this.map(from) : null, dir = toward ? sub(this.map(add(pts[0], toward)), P[0]) : o ? sub(P[0], o) : n;
    if (dot(n, dir) < 0) { n = n.map(v => -v); order = order.reverse(); }
    const base = order.map(k => this.vert(P[k], n, uvs[k], colors ? colors[k] : this.color));
    this.i.push(base[0], base[1], base[2]); if (base.length === 4) this.i.push(base[0], base[2], base[3]);
  }
  /**
   * Box from centre c with half axes u, v, w (vectors in frame space). Grain (uv x) runs along u.
   * chamfer: metres cut from the edges of the +w (upper) face. skip: string of faces to leave out: u U v V w W (capital = positive side).
   */
  box(c, u, v, w, { grain = 1, chamfer = 0, skip = '', off = 0, end = null } = {}) {
    const lu = Math.hypot(...u), lv = Math.hypot(...v), lw = Math.hypot(...w), at = (a, b, d) => add(add(add(c, u, a), v, b), w, d);
    const F = (key, q, ku, kv, su, sv) => { if (skip.includes(key)) return; this.face(q, q.map((_, i) => [off + [-1, 1, 1, -1][i] * ku * grain * su, off * 0.7 + [-1, -1, 1, 1][i] * kv * grain * sv]), { from: c }); };
    const s = 0.5, k = chamfer ? 1 - 2 * 0 : 1, cu = 1 - chamfer / lu, cv = 1 - chamfer / lv, ch = 1 - chamfer / lw, top = chamfer ? ch : 1;
    if (chamfer) {
      F('W', [at(-cu, -cv, 1), at(cu, -cv, 1), at(cu, cv, 1), at(-cu, cv, 1)], lu, lv, s, s);
      F('W', [at(-cu, cv, 1), at(cu, cv, 1), at(1, 1, ch), at(-1, 1, ch)], lu, chamfer, s, s);
      F('W', [at(-cu, -cv, 1), at(cu, -cv, 1), at(1, -1, ch), at(-1, -1, ch)], lu, chamfer, s, s);
      F('W', [at(cu, -cv, 1), at(cu, cv, 1), at(1, 1, ch), at(1, -1, ch)], lv, chamfer, s, s);
      F('W', [at(-cu, -cv, 1), at(-cu, cv, 1), at(-1, 1, ch), at(-1, -1, ch)], lv, chamfer, s, s);
    } else F('W', [at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1)], lu, lv, s, s);
    F('w', [at(-1, -1, -1), at(1, -1, -1), at(1, 1, -1), at(-1, 1, -1)], lu, lv, s, s);
    F('V', [at(-1, 1, -1), at(1, 1, -1), at(1, 1, top), at(-1, 1, top)], lu, lw, s, s);
    F('v', [at(-1, -1, -1), at(1, -1, -1), at(1, -1, top), at(-1, -1, top)], lu, lw, s, s);
    const layer = this.layer, color = this.color; if (end) { this.layer = LAYER.endGrain; this.color = end; }
    F('U', [at(1, -1, -1), at(1, 1, -1), at(1, 1, top), at(1, -1, top)], end ? 0.5 / grain : lv, end ? 0.5 * lw / lv / grain : lw, s, s);
    F('u', [at(-1, -1, -1), at(-1, 1, -1), at(-1, 1, top), at(-1, -1, top)], end ? 0.5 / grain : lv, end ? 0.5 * lw / lv / grain : lw, s, s);
    this.layer = layer; this.color = color; void k;
  }
  /** Axis-aligned box in frame space: centre and full sizes. */
  block(c, size, o) { this.box(c, [size[0] / 2, 0, 0], [0, size[1] / 2, 0], [0, 0, size[2] / 2], o); }

  /** Round timber or post from a to b. ends: colour of the cut faces, or null for open ends. */
  tube(a, b, ra, rb = ra, { sides = 8, ends = null, grain = 0.5, off = 0, wobble = 0, colors = null, rings = 1, bend = [0, 0, 0], front = false } = {}) {
    const ax = norm(sub(b, a)), l = Math.hypot(...sub(b, a)), t0 = Math.abs(ax[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], e1 = norm(cross(ax, t0)), e2 = cross(ax, e1), rows = [];
    // one turn covers a whole number of texture repeats so there is no seam
    const turns = Math.max(1, Math.round(2 * Math.PI * ra * grain * 2));
    for (let k = 0; k <= rings; k++) {
      const t = k / rings, r = ra + (rb - ra) * t, q = 4 * t * (1 - t), o = add(add(a, ax, l * t), bend, q), row = [];
      for (let s = 0; s <= sides; s++) {
        const g = s / sides * Math.PI * 2, d = add(e1.map(v => v * Math.cos(g)), e2, Math.sin(g)), rr = r * (1 + wobble * Math.sin(g * 3 + off * 9 + k * 1.7)), p = this.map(add(o, d, rr)), p2 = this.map(add(o, d, rr + 1));
        row.push(this.vert(p, norm(sub(p2, p)), [off + l * t * grain, s / sides * turns], colors ? colors(t, d) : this.color));
      }
      rows.push(row);
    }
    const c0 = this.map(add(a, ax, l / 2));
    for (let k = 0; k < rings; k++) for (let s = 0; s < sides; s++) {
      const [p, q, r, u] = [rows[k][s], rows[k][s + 1], rows[k + 1][s + 1], rows[k + 1][s]];
      this.quadIndex(p, q, r, u);
    }
    if (ends) {
      const layer = this.layer, color = this.color; this.layer = LAYER.endGrain; this.color = ends;
      for (const [o, r, dir] of front ? [[b, rb, 1]] : [[a, ra, -1], [b, rb, 1]]) {
        const p0 = this.map(o), n = norm(sub(this.map(add(o, ax, dir)), p0)), mid = this.vert(p0, n, [0.5, 0.5]), rim = [];
        for (let s = 0; s <= sides; s++) { const g = s / sides * Math.PI * 2, d = add(e1.map(v => v * Math.cos(g)), e2, Math.sin(g)); rim.push(this.vert(this.map(add(o, d, r)), n, [0.5 + 0.47 * Math.cos(g), 0.5 + 0.47 * Math.sin(g)])); }
        for (let s = 0; s < sides; s++) this.triIndex(mid, rim[s], rim[s + 1]);
      }
      this.layer = layer; this.color = color;
    }
    void c0;
  }
  /** Index helpers that wind each triangle to agree with its vertex normals. */
  triIndex(a, b, c) {
    const P = k => [this.p[k * 3], this.p[k * 3 + 1], this.p[k * 3 + 2]], n = cross(sub(P(b), P(a)), sub(P(c), P(a)));
    if (n[0] * this.n[a * 3] + n[1] * this.n[a * 3 + 1] + n[2] * this.n[a * 3 + 2] + n[0] * this.n[b * 3] + n[1] * this.n[b * 3 + 1] + n[2] * this.n[b * 3 + 2] < 0) this.i.push(a, c, b); else this.i.push(a, b, c);
  }
  quadIndex(a, b, c, d) { this.triIndex(a, b, c); this.triIndex(a, c, d); }

  build(name = 'structure') {
    const g = new T.BufferGeometry(), f = (a, n) => new T.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('aux', f(this.a, 3));
    g.setIndex(this.count > 65535 ? new T.BufferAttribute(new Uint32Array(this.i), 1) : new T.BufferAttribute(new Uint16Array(this.i), 1));
    g.name = name; g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
