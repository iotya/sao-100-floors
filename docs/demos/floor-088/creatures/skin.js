// ai_assisted: true · ai_role: 怪物行為、程式化模型與動作 · human_curator: "@iotya" · human_reviewed: false
// 動物的連續外皮：把沿骨架擺的圓錐膠囊平滑融合成一個隱函數曲面，取網格、法線與骨頭權重。
// 肩、臀、頸都是融在一起的一張皮，不是一顆顆球。另提供羽毛、爪子、耳殼這類薄片用的合併工具。
import * as THREE from 'three';

const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

/** part：{ bone, a, b, ra, rb, k, squash } a→b 是骨段兩端，squash 是左右方向的壓扁比例。 */
function distanceTo(p, x, y, z) {
  const s = p.squash ?? 1, cx = p.a[0];
  const px = cx + (x - cx) / s, bx = cx + (p.b[0] - cx) / s;
  const abx = bx - p.a[0], aby = p.b[1] - p.a[1], abz = p.b[2] - p.a[2], apx = px - p.a[0], apy = y - p.a[1], apz = z - p.a[2];
  const len2 = abx * abx + aby * aby + abz * abz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / len2)) : 0;
  const dx = apx - abx * t, dy = apy - aby * t, dz = apz - abz * t;
  return (Math.sqrt(dx * dx + dy * dy + dz * dz) - (p.ra + (p.rb - p.ra) * t)) * Math.min(1, s);
}
const field = parts => (x, y, z) => {
  let d = 1e3;
  for (const p of parts) d = smin(d, distanceTo(p, x, y, z), p.k ?? 0.04);
  return d;
};

/**
 * 建外皮。cell 是取樣格的大小 [x, y, z]，越小三角形越多。
 * paint(x, y, z, nx, ny, nz) 回傳 [r, g, b]（線性色）。
 */
export function buildSkin({ parts, cell, paint, falloff = 0.022 }) {
  const f = field(parts), lo = [1e3, 1e3, 1e3], hi = [-1e3, -1e3, -1e3];
  for (const p of parts) for (let i = 0; i < 3; i++) {
    lo[i] = Math.min(lo[i], p.a[i] - p.ra, p.b[i] - p.rb); hi[i] = Math.max(hi[i], p.a[i] + p.ra, p.b[i] + p.rb);
  }
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell[i]) + 4), o = [0, 1, 2].map(i => lo[i] - cell[i] * 1.5);
  const at = (i, j, k) => i + n[0] * (j + n[1] * k), values = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) values[at(i, j, k)] = f(o[0] + i * cell[0], o[1] + j * cell[1], o[2] + k * cell[2]);

  const index = new Int32Array(values.length).fill(-1), pos = [], tri = [];
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const v = corners.map(([a, b, c]) => values[at(i + a, j + b, k + c)]);
    let m = 0, x = 0, y = 0, z = 0;
    for (const [a, b] of edges) if ((v[a] < 0) !== (v[b] < 0)) {
      const t = v[a] / (v[a] - v[b]), A = corners[a], B = corners[b];
      x += A[0] + (B[0] - A[0]) * t; y += A[1] + (B[1] - A[1]) * t; z += A[2] + (B[2] - A[2]) * t; m++;
    }
    if (!m) continue;
    index[at(i, j, k)] = pos.length / 3;
    pos.push(o[0] + (i + x / m) * cell[0], o[1] + (j + y / m) * cell[1], o[2] + (k + z / m) * cell[2]);
  }
  const grad = (x, y, z) => {
    const e = 0.004, gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1;
    return [gx / l, gy / l, gz / l];
  };
  const normal = [], color = [], skinIndex = [], skinWeight = [];
  for (let v = 0; v < pos.length; v += 3) {
    let g = grad(pos[v], pos[v + 1], pos[v + 2]);
    for (let pass = 0; pass < 2; pass++) {
      const d = f(pos[v], pos[v + 1], pos[v + 2]), step = Math.max(-0.01, Math.min(0.01, d));
      for (let i = 0; i < 3; i++) pos[v + i] -= g[i] * step;
      g = grad(pos[v], pos[v + 1], pos[v + 2]);
    }
    normal.push(...g);
    color.push(...paint(pos[v], pos[v + 1], pos[v + 2], ...g));
    const bones = new Map();
    let least = Infinity;
    const ds = parts.map(p => { const d = distanceTo(p, pos[v], pos[v + 1], pos[v + 2]); least = Math.min(least, d); return d; });
    parts.forEach((p, i) => bones.set(p.bone, (bones.get(p.bone) ?? 0) + Math.exp(-(ds[i] - least) / falloff)));
    const top = [...bones].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, [, w]) => s + w, 0);
    for (let i = 0; i < 4; i++) { skinIndex.push(top[i]?.[0] ?? 0); skinWeight.push(top[i] ? top[i][1] / sum : 0); }
  }
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) tri.push(a, c, b, a, d, c); else tri.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const s = values[at(i, j, k)] < 0;
    if (s !== (values[at(i + 1, j, k)] < 0)) quad(index[at(i, j - 1, k - 1)], index[at(i, j, k - 1)], index[at(i, j, k)], index[at(i, j - 1, k)], !s);
    if (s !== (values[at(i, j + 1, k)] < 0)) quad(index[at(i - 1, j, k - 1)], index[at(i - 1, j, k)], index[at(i, j, k)], index[at(i, j, k - 1)], !s);
    if (s !== (values[at(i, j, k + 1)] < 0)) quad(index[at(i - 1, j - 1, k)], index[at(i, j - 1, k)], index[at(i, j, k)], index[at(i - 1, j, k)], !s);
  }
  return { position: pos, normal, color, skinIndex, skinWeight, index: tri };
}

/** 收集零件：外皮之外的耳殼、羽毛、爪、眼。每個零件整片跟著一根骨頭。 */
export function createMerger() {
  const out = { position: [], normal: [], color: [], skinIndex: [], skinWeight: [], index: [] };
  return {
    data: out,
    add(chunk) {
      const base = out.position.length / 3;
      for (const k of ['position', 'normal', 'color', 'skinIndex', 'skinWeight']) for (const v of chunk[k]) out[k].push(v);
      for (const i of chunk.index) out.index.push(base + i);
      return this;
    },
    /** 網格片：point(u, v) 給位置，u、v 為 0–1；法線由差分取得。 */
    sheet({ nu, nv, point, bone, paint, flip = false }) {
      const p = [], normal = [], color = [], skinIndex = [], skinWeight = [], index = [], e = 1e-3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, at = point(u, v);
        const du = [point(Math.min(1, u + e), v), point(Math.max(0, u - e), v)], dv = [point(u, Math.min(1, v + e)), point(u, Math.max(0, v - e))];
        const a = [0, 1, 2].map(k => du[0][k] - du[1][k]), b = [0, 1, 2].map(k => dv[0][k] - dv[1][k]);
        let m = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const l = Math.hypot(...m);
        m = l > 1e-12 ? m.map(c => (flip ? -c : c) / l) : [0, 1, 0];
        p.push(...at); normal.push(...m); color.push(...paint(u, v)); skinIndex.push(bone, 0, 0, 0); skinWeight.push(1, 0, 0, 0);
      }
      const w = nu + 1;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
        if (flip) index.push(a, c, b, b, c, d); else index.push(a, b, c, b, d, c);
      }
      return this.add({ position: p, normal, color, skinIndex, skinWeight, index });
    },
    /** 眼珠、鼻頭：小橢球。 */
    bead({ at, r, bone, color, nu = 6, nv = 4 }) {
      const R = Array.isArray(r) ? r : [r, r, r];
      return this.sheet({
        nu, nv, bone, paint: () => color,
        point: (u, v) => { const a = u * Math.PI * 2, b = v * Math.PI; return [at[0] + R[0] * Math.sin(b) * Math.cos(a), at[1] + R[1] * Math.cos(b), at[2] + R[2] * Math.sin(b) * Math.sin(a)]; },
      });
    },
    /** 彎鉤：從 a 往 b 收尖，中段往 bend 方向鼓。 */
    claw({ a, b, r, bend = [0, 0.012, 0], bone, color, sides = 4, rings = 2 }) {
      const dir = [0, 1, 2].map(i => b[i] - a[i]), l = Math.hypot(...dir), d = dir.map(c => c / l);
      const up = Math.abs(d[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0];
      let s = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]];
      const sl = Math.hypot(...s); s = s.map(c => c / sl);
      const t = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]];
      return this.sheet({
        nu: sides, nv: rings, bone, paint: () => color, flip: true,
        point: (u, v) => { const q = u * Math.PI * 2, w = r * (1 - v * 0.96), h = Math.sin(v * Math.PI); return [0, 1, 2].map(i => a[i] + dir[i] * v + bend[i] * h + (s[i] * Math.cos(q) + t[i] * Math.sin(q)) * w); },
      });
    },
  };
}

export function toGeometry(data) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(data.normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(data.color, 3));
  if (data.skinIndex) {
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(data.skinIndex, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(data.skinWeight, 4));
  }
  g.setIndex(data.index);
  return g;
}

/** 骨架表：name → [父骨, x, y, z]（模型座標）。回傳骨名索引與「造一副新骨架」的函式。 */
export function createRig(table) {
  const names = Object.keys(table), indexOf = Object.fromEntries(names.map((n, i) => [n, i]));
  const at = n => table[n].slice(1);
  return {
    names, indexOf, at,
    build() {
      const bones = {}, list = names.map(name => {
        const bone = new THREE.Bone(), parent = table[name][0], p = at(name), q = parent ? at(parent) : [0, 0, 0];
        bone.name = name;
        bone.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
        bone.userData.rest = bone.position.clone();
        bones[name] = bone;
        if (parent) bones[parent].add(bone);
        return bone;
      });
      return { bones, list };
    },
  };
}
export function createSkinned(rig, geometry, material, radius, center = [0, 0.3, 0]) {
  const { bones, list } = rig.build(), mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.add(list[0]);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(list));
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(...center), radius);   // 固定的包圍球，不必每幀用骨頭重算
  mesh.castShadow = true;
  return { mesh, bones };
}
/** sRGB 十六進位 → 線性 [r, g, b]。 */
export const linear = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export const blend = (a, b, t) => { const k = Math.max(0, Math.min(1, t)); return [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * k); };
