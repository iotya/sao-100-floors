// 幾何工具：倒角方塊、圓柱、放樣、屋頂，全部寫進「批次」後合併成一個網格。
import * as THREE from 'three';
import { createRng } from '../logic/rng.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _p = V(), _n = V(), _c = new THREE.Color();

/** 同材質的靜態幾何收集器。座標先乘目前的矩陣堆疊，再一次建成 BufferGeometry。 */
export class Batch {
  constructor(seed = 1) {
    this.pos = []; this.nor = []; this.uv = []; this.col = [];
    this.stack = [new THREE.Matrix4()]; this.nm = [new THREE.Matrix3()]; this.rng = createRng(seed);
    this.color = new THREE.Color(1, 1, 1); this.off = [0, 0];
  }
  get triangles() { return this.pos.length / 9; }
  push(x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = 1, sz = 1) {
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), V(sx, sy, sz));
    return this.pushMatrix(m);
  }
  pushMatrix(m) {
    const top = this.stack[this.stack.length - 1].clone().multiply(m);
    this.stack.push(top); this.nm.push(new THREE.Matrix3().getNormalMatrix(top));
    return this;
  }
  pop() { this.stack.pop(); this.nm.pop(); return this; }
  /** 之後的面都用這個色；jitter 讓每個構件略有深淺。 */
  tint(color, jitter = 0.07) {
    this.color.set(color);
    const k = 1 + (this.rng() - 0.5) * 2 * jitter;
    this.color.multiplyScalar(k);
    this.off = [this.rng() * 7, this.rng() * 7];
    return this;
  }
  vert(p, n, u, v, c = this.color) {
    _p.copy(p).applyMatrix4(this.stack[this.stack.length - 1]); _n.copy(n).applyMatrix3(this.nm[this.nm.length - 1]).normalize();
    this.pos.push(_p.x, _p.y, _p.z); this.nor.push(_n.x, _n.y, _n.z); this.uv.push(u + this.off[0], v + this.off[1]); this.col.push(c.r, c.g, c.b);
  }
  /** 平面多邊形（凸），uv 沿 grain 軸。 */
  poly(points, grain = null, scale = 1) {
    const n = V().crossVectors(V().subVectors(points[1], points[0]), V().subVectors(points[2], points[0])).normalize();
    if (!Number.isFinite(n.x) || n.lengthSq() < 0.5) return this;
    let ax = grain ? V(...grain) : (Math.abs(n.y) > 0.7 ? V(1, 0, 0) : V(0, 1, 0).cross(n));
    ax.addScaledVector(n, -ax.dot(n));
    if (ax.lengthSq() < 1e-4) ax = Math.abs(n.x) > 0.6 ? V(0, 0, 1).addScaledVector(n, -n.z) : V(1, 0, 0).addScaledVector(n, -n.x);
    ax.normalize();
    const ay = V().crossVectors(n, ax);
    for (let i = 1; i < points.length - 1; i++) for (const p of [points[0], points[i], points[i + 1]]) this.vert(p, n, p.dot(ax) * scale, p.dot(ay) * scale);
    return this;
  }
  /** 方塊；bevel > 0 時每一條稜都倒角。中心在原點。 */
  box(w, h, d, bevel = 0.02, scale = 1) {
    const x = w / 2, y = h / 2, z = d / 2, b = Math.min(bevel, x * 0.6, y * 0.6, z * 0.6);
    const g = w >= h && w >= d ? [1, 0, 0] : h >= d ? [0, 1, 0] : [0, 0, 1];
    const faces = [
      [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
      [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
    ];
    const dim = V(x, y, z), at = (n, u, v, su, sv, inset) => V(
      n[0] * dim.x + (u[0] * su + v[0] * sv) * (dim.x - inset), n[1] * dim.y + (u[1] * su + v[1] * sv) * (dim.y - inset), n[2] * dim.z + (u[2] * su + v[2] * sv) * (dim.z - inset));
    for (const [n, u, v] of faces) this.poly([at(n, u, v, -1, -1, b), at(n, u, v, 1, -1, b), at(n, u, v, 1, 1, b), at(n, u, v, -1, 1, b)], g, scale);
    if (b <= 0) return this;
    const e = (sx, sy, sz, k) => V(sx * (x - (k === 0 ? 0 : b)), sy * (y - (k === 1 ? 0 : b)), sz * (z - (k === 2 ? 0 : b)));
    const quad = (a, bb, c, dd) => { this.poly([a, bb, c, dd], g, scale); };
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      const f = s * t > 0;
      const q1 = [e(-1, s, t, 1), e(1, s, t, 1), e(1, s, t, 2), e(-1, s, t, 2)], q2 = [e(s, -1, t, 2), e(s, 1, t, 2), e(s, 1, t, 0), e(s, -1, t, 0)], q3 = [e(s, t, -1, 0), e(s, t, 1, 0), e(s, t, 1, 1), e(s, t, -1, 1)];
      for (const q of [q1, q2, q3]) quad(...(f ? q.reverse() : q));
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const t = [e(sx, sy, sz, 0), e(sx, sy, sz, 1), e(sx, sy, sz, 2)];
      this.poly(sx * sy * sz > 0 ? t : t.reverse(), g, scale);
    }
    return this;
  }
  /** 直立（沿 y）圓台。cap：是否封兩端。 */
  cyl(rTop, rBottom, h, seg = 12, cap = true, scale = 1, turns = null, arc = Math.PI * 2, start = 0) {
    const slope = (rBottom - rTop) / h, len = turns ?? arc / 2 * (rTop + rBottom);
    for (let i = 0; i < seg; i++) {
      const a = start + i / seg * arc, b = start + (i + 1) / seg * arc;
      const na = V(Math.sin(a), slope, Math.cos(a)), nb = V(Math.sin(b), slope, Math.cos(b));
      const p = (r, t, y) => V(Math.sin(t) * r, y, Math.cos(t) * r);
      const A = p(rBottom, a, -h / 2), B = p(rBottom, b, -h / 2), C = p(rTop, b, h / 2), D = p(rTop, a, h / 2), ua = i / seg * len * scale, ub = (i + 1) / seg * len * scale;
      // 木紋沿軸向，所以 u 取高度
      this.vert(A, na, -h / 2 * scale, ua); this.vert(B, nb, -h / 2 * scale, ub); this.vert(C, nb, h / 2 * scale, ub);
      this.vert(A, na, -h / 2 * scale, ua); this.vert(C, nb, h / 2 * scale, ub); this.vert(D, na, h / 2 * scale, ua);
      if (cap) { this.poly([V(0, h / 2, 0), D, C], null, scale); this.poly([V(0, -h / 2, 0), B, A], null, scale); }
    }
    return this;
  }
  /** 放樣：rings = [{ y, rx, rz, x?, z?, pow? }]，由下往上，超橢圓截面。人形與香爐都用它。 */
  loft(rings, seg = 14, capTop = true, capBottom = true, scale = 1, arc = Math.PI * 2, start = 0) {
    const closed = arc > Math.PI * 1.99, pts = rings.map((r) => Array.from({ length: seg + 1 }, (_, i) => {
      const a = start + i / seg * arc, s = Math.sin(a), c = Math.cos(a), e = 2 / (r.pow ?? 2);
      return V((r.x ?? 0) + Math.sign(s) * Math.abs(s) ** e * r.rx, r.y, (r.z ?? 0) + Math.sign(c) * Math.abs(c) ** e * r.rz);
    }));
    const nor = pts.map((row, j) => row.map((p, i) => {
      const l = row[i > 0 ? i - 1 : closed ? seg - 1 : 0], r = row[i < seg ? i + 1 : closed ? 1 : seg], d = pts[Math.max(0, j - 1)][i], u = pts[Math.min(rings.length - 1, j + 1)][i];
      const n = V().crossVectors(V().subVectors(r, l), V().subVectors(u, d));
      return n.lengthSq() > 1e-12 ? n.normalize() : V(0, j ? 1 : -1, 0);
    }));
    const tint = this.color.clone();
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) {
      const q = [[j, i], [j, i + 1], [j + 1, i + 1], [j, i], [j + 1, i + 1], [j + 1, i]];
      for (const [a, b] of q) this.vert(pts[a][b], nor[a][b], b / seg * 2 * scale, rings[a].y * scale, rings[a].color ? _c.set(rings[a].color) : tint);
    }
    if (closed && capTop) { const j = rings.length - 1, c = V(rings[j].x ?? 0, rings[j].y, rings[j].z ?? 0); for (let i = 0; i < seg; i++) this.poly([c, pts[j][i], pts[j][i + 1]], null, scale); }
    if (closed && capBottom) { const c = V(rings[0].x ?? 0, rings[0].y, rings[0].z ?? 0); for (let i = 0; i < seg; i++) this.poly([c, pts[0][i + 1], pts[0][i]], null, scale); }
    return this;
  }
  /** 沿點列的管子，r 可為函式。繩、拉索、彎樑用。 */
  tube(points, r, seg = 6, scale = 1) {
    const rad = typeof r === 'function' ? r : () => r, rows = [];
    for (let i = 0; i < points.length; i++) {
      const t = V().subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
      const s = Math.abs(t.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), a = V().crossVectors(t, s).normalize(), b = V().crossVectors(a, t);
      rows.push(Array.from({ length: seg + 1 }, (_, k) => { const q = k / seg * Math.PI * 2, n = V().addScaledVector(a, Math.cos(q)).addScaledVector(b, Math.sin(q)); return { n, p: V().copy(points[i]).addScaledVector(n, rad(i / (points.length - 1))) }; }));
    }
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < seg; k++) {
      for (const [a, b] of [[i, k], [i + 1, k + 1], [i, k + 1], [i, k], [i + 1, k], [i + 1, k + 1]]) this.vert(rows[a][b].p, rows[a][b].n, a * 0.3 * scale, b / seg * scale);
    }
    return this;
  }
  /** 直接收下一個現成的 BufferGeometry。 */
  add(geometry) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) this.vert(V().fromBufferAttribute(p, i), V().fromBufferAttribute(n, i), u ? u.getX(i) : 0, u ? u.getY(i) : 0);
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}

/** 依材質分批：kit.on('hinoki').tint(...).box(...)；finish 後每種材質一個網格。 */
export class Kit {
  constructor(materials, seed = 1) { this.materials = materials; this.seed = seed; this.batches = new Map(); this.frames = []; }
  on(name) {
    let b = this.batches.get(name);
    if (!b) {
      if (!this.materials[name]) throw new Error(`沒有這個材質：${name}`);
      b = new Batch(this.seed + this.batches.size * 131); this.batches.set(name, b);
      for (const m of this.frames) b.pushMatrix(m);
    }
    return b;
  }
  /** 建物的局部座標；巢狀使用。 */
  frame(x, y, z, yaw = 0, pitch = 0, roll = 0) {
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), V(1, 1, 1));
    this.frames.push(m);
    for (const b of this.batches.values()) b.pushMatrix(m);
    return this;
  }
  end() { this.frames.pop(); for (const b of this.batches.values()) b.pop(); return this; }
  piece(name, color, w, h, d, x, y, z, { yaw = 0, pitch = 0, roll = 0, bevel = 0.02, jitter = 0.07, scale = 1 } = {}) {
    this.on(name).tint(color, jitter).push(x, y, z, yaw, pitch, roll).box(w, h, d, bevel, scale).pop();
    return this;
  }
  post(name, color, r, h, x, y, z, { top = r, seg = 12, jitter = 0.07, pitch = 0, roll = 0, yaw = 0, scale = 1 } = {}) {
    this.on(name).tint(color, jitter).push(x, y + h / 2, z, yaw, pitch, roll).cyl(top, r, h, seg, true, scale).pop();
    return this;
  }
  finish(group, { cast = true, receive = true, name = '' } = {}) {
    let tris = 0;
    for (const [key, b] of this.batches) {
      if (!b.pos.length) continue;
      const m = new THREE.Mesh(b.geometry(), this.materials[key]);
      m.name = `${name}:${key}`; m.castShadow = cast && !/^(paving|plaque)$/.test(key) && !this.materials[key].userData.noCast; m.receiveShadow = receive;
      group.add(m); tris += b.triangles;
    }
    this.batches.clear();
    return tris;
  }
}

/** 屋頂曲面高度：v 0 屋脊 → 1 簷口（下凹），u −1…1 兩端上翹。 */
export const roofY = (u, v, rise, eaveLift) => rise * Math.pow(1 - v, 1.55) + eaveLift * Math.pow(Math.abs(u), 3) * (0.35 + 0.65 * v);

/** 設計書 §3.1 的 makeRoof：9×5 頂點的曲面，含底面與厚度。中心在簷口高度。 */
export function makeRoof(width, depth, rise, eaveLift, thick = 0.16) {
  const nu = 8, nv = 4, b = new Batch(3), P = (i, j, dy) => {
    const u = i / nu * 2 - 1, k = j / nv * 2 - 1, v = Math.abs(k);
    return V(u * width / 2 * (1 + 0.02 * v), roofY(u, v, rise, eaveLift) + dy, k * depth / 2);
  };
  const quad = (a, c, d, e) => b.poly([a, c, d], [0, 0, 1]).poly([a, d, e], [0, 0, 1]);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    quad(P(i, j, 0), P(i, j + 1, 0), P(i + 1, j + 1, 0), P(i + 1, j, 0));
    quad(P(i, j, -thick), P(i + 1, j, -thick), P(i + 1, j + 1, -thick), P(i, j + 1, -thick));
  }
  for (let i = 0; i < nu; i++) { quad(P(i, nv, -thick), P(i + 1, nv, -thick), P(i + 1, nv, 0), P(i, nv, 0)); quad(P(i, 0, 0), P(i + 1, 0, 0), P(i + 1, 0, -thick), P(i, 0, -thick)); }
  for (let j = 0; j < nv; j++) { quad(P(0, j, -thick), P(0, j + 1, -thick), P(0, j + 1, 0), P(0, j, 0)); quad(P(nu, j, 0), P(nu, j + 1, 0), P(nu, j + 1, -thick), P(nu, j, -thick)); }
  return b.geometry();
}
