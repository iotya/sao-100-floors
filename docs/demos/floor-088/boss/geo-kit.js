// ai_assisted: true · ai_role: 合併幾何的小工具（曲面片、倒角塊、鉚釘） · human_curator: "@iotya" · human_reviewed: false
// 每個部件剛性綁在一根骨頭上，全部併進少數幾個材質桶，一尊力士只要三次繪製。
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// 參數曲面片：fn(u, v) → [x, y, z]，u、v 在 0–1。thick 往法線反方向長出厚度與邊緣，邊緣另外標記，好讓它亮一點。
export function patch(fn, nu, nv, { thick = 0, inner = false, flip = false } = {}) {
  const P = [], N = [], U = [], I = [], edge = [], grid = [];
  const at = (u, v) => V(...fn(u, v));
  const normal = (u, v) => {
    const e = 1e-3, u0 = Math.max(0, u - e), u1 = Math.min(1, u + e), v0 = Math.max(0, v - e), v1 = Math.min(1, v + e);
    const n = at(u1, v).sub(at(u0, v)).cross(at(u, v1).sub(at(u, v0)));
    if (n.lengthSq() < 1e-16) n.copy(at(u, v)); // 收成一點的地方退回徑向
    return n.normalize().multiplyScalar(flip ? -1 : 1);
  };
  const push = (p, n, u, v, e) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); U.push(u, v); edge.push(e); return P.length / 3 - 1; };
  const tri = (a, b, c) => (flip ? I.push(a, c, b) : I.push(a, b, c));
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, p = at(u, v), n = normal(u, v);
    grid.push({ p, n, u, v });
    push(p, n, u, v, 0);
  }
  const g = (i, j) => j * (nu + 1) + i;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { tri(g(i, j), g(i + 1, j), g(i + 1, j + 1)); tri(g(i, j), g(i + 1, j + 1), g(i, j + 1)); }
  if (thick) {
    const back = q => q.p.clone().addScaledVector(q.n, -thick);
    if (inner) {
      const base = P.length / 3;
      for (const q of grid) push(back(q), q.n.clone().negate(), q.u, q.v, 0);
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { tri(base + g(i, j), base + g(i + 1, j + 1), base + g(i + 1, j)); tri(base + g(i, j), base + g(i, j + 1), base + g(i + 1, j + 1)); }
    }
    const loop = [];
    for (let i = 0; i < nu; i++) loop.push(g(i, 0));
    for (let j = 0; j < nv; j++) loop.push(g(nu, j));
    for (let i = nu; i > 0; i--) loop.push(g(i, nv));
    for (let j = nv; j > 0; j--) loop.push(g(0, j));
    loop.forEach((a, k) => {
      const b = loop[(k + 1) % loop.length], qa = grid[a], qb = grid[b];
      const n = qb.p.clone().sub(qa.p).cross(qa.n).normalize();
      if (!(n.lengthSq() > 0.5)) return;
      if (flip) n.negate();
      const i0 = push(qa.p, n, 0, 0, 1), i1 = push(qb.p, n, 1, 0, 1), i2 = push(back(qb), n, 1, 0.1, 1), i3 = push(back(qa), n, 0, 0.1, 1);
      // 依外側方向決定正反面，不依賴 flip 的推導。
      const face = V(P[i1 * 3] - P[i0 * 3], P[i1 * 3 + 1] - P[i0 * 3 + 1], P[i1 * 3 + 2] - P[i0 * 3 + 2]).cross(back(qa).sub(qa.p));
      if (face.dot(n) > 0) I.push(i0, i1, i2, i0, i2, i3); else I.push(i0, i2, i1, i0, i3, i2);
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  geo.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1));
  geo.setIndex(I);
  geo.userData.surface = (u, v) => ({ p: at(u, v), n: normal(u, v) });
  return geo;
}

// 倒角方塊：六個面、十二條稜、八個角，共 44 個三角形。
export function chamferBox(w, h, d, c = Math.min(w, h, d) * 0.18, warp = null) {
  const P = [], N = [], E = [];
  const H = [w / 2, h / 2, d / 2];
  const corner = (sx, sy, sz, axis) => {
    const s = [sx, sy, sz];
    return V(...s.map((q, i) => q * (H[i] - (i === axis ? 0 : c))));
  };
  const quad = (a, b, cc, dd, n, e) => {
    const f = b.clone().sub(a).cross(cc.clone().sub(a)), list = f.dot(n) >= 0 ? [a, b, cc, a, cc, dd] : [a, cc, b, a, dd, cc];
    for (const p of list) { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); E.push(e); }
  };
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const o = [(ax + 1) % 3, (ax + 2) % 3], mk = (p, q) => { const v = [0, 0, 0]; v[ax] = s; v[o[0]] = p; v[o[1]] = q; return corner(...v, ax); };
    const n = [0, 0, 0]; n[ax] = s;
    quad(mk(-1, -1), mk(1, -1), mk(1, 1), mk(-1, 1), V(...n), 0);
  }
  for (let ax = 0; ax < 3; ax++) { // 平行 ax 的四條稜
    const [p, q] = [(ax + 1) % 3, (ax + 2) % 3];
    for (const sp of [-1, 1]) for (const sq of [-1, 1]) {
      const mk = (sa, on) => { const v = [0, 0, 0]; v[ax] = sa; v[p] = sp; v[q] = sq; return corner(...v, on); };
      const n = [0, 0, 0]; n[p] = sp; n[q] = sq;
      quad(mk(-1, p), mk(1, p), mk(1, q), mk(-1, q), V(...n).normalize(), 1);
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    const n = V(x, y, z).normalize(), a = corner(x, y, z, 0), b = corner(x, y, z, 1), e = corner(x, y, z, 2);
    const list = b.clone().sub(a).cross(e.clone().sub(a)).dot(n) >= 0 ? [a, b, e] : [a, e, b];
    for (const p of list) { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); E.push(1); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('edge', new THREE.Float32BufferAttribute(E, 1));
  if (warp) warpGeo(geo, warp);
  return geo;
}

// 逐點變形後重算法線（非索引幾何保持硬邊，索引幾何保持平滑）。
export function warpGeo(geo, fn) {
  const p = geo.attributes.position, v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  return geo;
}

// 輪廓一律由下往上餵給 LatheGeometry，面才會朝外。
export const lathe = (profile, segments = 14) => new THREE.LatheGeometry((profile[0][1] > profile.at(-1)[1] ? [...profile].reverse() : profile).map(([r, y]) => new THREE.Vector2(r, y)), segments);
export const tube = (points, radius, steps, sides = 6, closed = false) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => V(...p)), closed), steps, radius, sides, closed);

// 橢球面的一片：以 -Z 為正面中心，yaw 範圍 ±a 度，高低角 from–to 度。
export function shell({ r: [rx, ry, rz], a = 90, a0 = -a, a1 = a, from = -80, to = 80, power = 1 }, nu, nv, opts = {}) {
  const D = Math.PI / 180;
  return patch((u, v) => {
    const y = (a0 + (a1 - a0) * u) * D, e = (from + (to - from) * v) * D, c = Math.cos(e) ** power;
    return [-Math.sin(y) * c * rx, Math.sin(e) * ry, -Math.cos(y) * c * rz];
  }, nu, nv, { thick: 0.045, ...opts });
}

export function createKit(boneIndex, restOf) {
  const buckets = {};
  const m = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = V(0, 0, 0), n = V(0, 0, 0), c = new THREE.Color(), edgeC = new THREE.Color();
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  let rivets = 0;

  function matrix({ at = [0, 0, 0], rot = [0, 0, 0], scale = 1 }) {
    const s = Array.isArray(scale) ? scale : [scale, scale, scale], D = Math.PI / 180;
    return new THREE.Matrix4().compose(V(...at), q.setFromEuler(e.set(rot[0] * D, rot[1] * D, rot[2] * D)).clone(), V(...s));
  }

  // bone：綁在哪根骨頭，幾何寫在該骨頭的靜止座標裡。frost：朝上的面結多少霜。edge：邊緣要亮多少。
  function add(geo, { bone, mat = 'steel', color, frost = 0.55, wear = 0.45, uv = 1, dark = 0, ...t }) {
    const b = buckets[mat] ??= { position: [], normal: [], uv: [], color: [], frost: [], skin: [], index: [] };
    const base = b.position.length / 3, rest = restOf(bone), k = boneIndex(bone);
    m.copy(matrix(t)); nm.getNormalMatrix(m);
    const mirrored = m.determinant() < 0, pos = geo.attributes.position, nor = geo.attributes.normal, edge = geo.attributes.edge;
    c.set(color); edgeC.copy(c).lerp(new THREE.Color('#9AA7B5'), wear);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      b.position.push(v.x + rest.x, v.y + rest.y, v.z + rest.z);
      b.normal.push(n.x, n.y, n.z);
      // 貼圖座標用部件自己的方位投影，1 單位 1 公尺，紋理大小在每個部件上一致。
      const ax = Math.abs(n.x), az = Math.abs(n.z), ay = Math.abs(n.y);
      if (ay > ax && ay > az) b.uv.push(v.x * uv, v.z * uv); else if (ax > az) b.uv.push(v.z * uv, v.y * uv); else b.uv.push(v.x * uv, v.y * uv);
      const cc = edge?.getX(i) ? edgeC : c, shade = 1 - dark;
      b.color.push(cc.r * shade, cc.g * shade, cc.b * shade);
      b.frost.push(Math.max(0, n.y) ** 1.5 * frost);
      b.skin.push(k);
    }
    const idx = geo.index, count = idx ? idx.count : pos.count;
    for (let i = 0; i < count; i += 3) {
      const [i0, i1, i2] = idx ? [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] : [i, i + 1, i + 2];
      if (mirrored) b.index.push(base + i0, base + i2, base + i1); else b.index.push(base + i0, base + i1, base + i2);
    }
    return geo;
  }

  const dome = (() => {
    const P = [0, 1, 0], N = [0, 1, 0], I = [];
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); P.push(x, 0, z); N.push(x * 0.85, 0.5, z * 0.85); I.push(0, 1 + (i + 1) % 6, 1 + i); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
    return g;
  })();

  // 一顆鉚釘：p、n 在骨頭的局部座標。
  function rivet(p, dir, { bone, r = 0.026, color = '#7F8B99', mat = 'steel' }) {
    rivets++;
    q.setFromUnitVectors(V(0, 1, 0), dir);
    e.setFromQuaternion(q);
    const D = 180 / Math.PI;
    add(dome, { bone, mat, color, frost: 0.25, at: [p.x, p.y, p.z], rot: [e.x * D, e.y * D, e.z * D], scale: [r, r * 0.6, r] });
  }

  // 沿曲面片的邊緣排鉚釘。geo 必須是 patch 做的；rows 是 [u0, v0, u1, v1, 顆數]。t 是同一片用的擺放參數。
  function studs(geo, rows, { bone, r, color, ...t }) {
    const M = matrix(t), NM = new THREE.Matrix3().getNormalMatrix(M);
    for (const [u0, v0, u1, v1, count] of rows) for (let i = 0; i < count; i++) {
      const k = count === 1 ? 0.5 : i / (count - 1), s = geo.userData.surface(u0 + (u1 - u0) * k, v0 + (v1 - v0) * k);
      rivet(s.p.applyMatrix4(M), s.n.applyMatrix3(NM).normalize(), { bone, r, color });
    }
  }

  function build(order) {
    const geo = new THREE.BufferGeometry(), all = { position: [], normal: [], uv: [], color: [], frost: [], skin: [] }, index = [];
    order.forEach((name, slot) => {
      const b = buckets[name];
      if (!b) throw new Error(`empty bucket ${name}`);
      const base = all.position.length / 3;
      geo.addGroup(index.length, b.index.length, slot);
      for (const key of Object.keys(all)) for (const x of b[key]) all[key].push(x);
      for (const i of b.index) index.push(base + i);
    });
    const count = all.skin.length, si = new Uint16Array(count * 4), sw = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) { si[i * 4] = all.skin[i]; sw[i * 4] = 1; }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(all.position, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(all.normal, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(all.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(all.color, 3));
    geo.setAttribute('frost', new THREE.Float32BufferAttribute(all.frost, 1));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    geo.setIndex(index);
    geo.userData = { rivets, triangles: index.length / 3 };
    return geo;
  }

  return { add, rivet, studs, build, matrix };
}
