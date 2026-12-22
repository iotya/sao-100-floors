// 岩體、遠地丘陵、霜檜林與外緣鋼裙。高度都來自 logic/land.js。
import * as THREE from 'three';
import { Batch, Kit } from './geo.js';
import { splitInstanced, splitMerged } from './chunks.js';
import { createLand, farHeight, hillAt, VOID_Z } from '../logic/land.js';
import { cliffX } from '../logic/town-plan.js';
import { FLOOR_89, INNER_STAGE, THOUSAND_GATES } from '../config/zones.js';
import { PALETTE as P } from '../config/look.js';
import { createRng, fbm } from '../logic/rng.js';

function heightMesh(nx, ny, at, keep, material, tone) {
  const pos = [], col = [], idx = [], c = new THREE.Color();
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const p = at(i, j); pos.push(p.x, p.z, -p.y); tone(c, p); col.push(c.r, c.g, c.b); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1;
    if (keep(i, j)) idx.push(a, b, d, b, e, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  const m = new THREE.Mesh(g, material); m.receiveShadow = true;
  return m;
}

/**
 * 近景岩地：3 m 的底格，離走道近的切成 2×2，門坂那座岩峰切成 3×3；頂點共用，法線連續。
 * 細分出來的點沿平滑曲面走再加一點起伏；走道旁 4 m 內維持原本的平面，免得頂到路面。
 */
function nearMesh(land, at, keep, material, tone) {
  const { nx, ny, h, dist, step, x0, y0 } = land, stride = nx + 1, pos = [], col = [], idx = [], ids = new Map(), c = new THREE.Color(), clampI = (v, n) => Math.max(0, Math.min(n, v));
  const H = (i, j) => h[clampI(j, ny) * stride + clampI(i, nx)], C = THOUSAND_GATES.crag, S = INNER_STAGE.rect;
  const level = (i, j) => { if (i < 0 || j < 0 || i >= nx || j >= ny || !keep(i, j)) return 1; const x = x0 + (i + 0.5) * step, y = y0 + (j + 0.5) * step, d = dist[j * stride + i]; if (x > S.x0 - 3 && y > S.y0 - 6 && y < S.y1 + 6) return 1; return Math.hypot(x - C.x, y - C.y) < C.r * 1.1 && d < 34 ? 3 : d < 22 ? 2 : 1; };
  const cubic = (a, b, d, e, t) => b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a)));
  const smooth = (i, j, u, v) => { const r = [-1, 0, 1, 2].map((k) => cubic(H(i - 1, j + k), H(i, j + k), H(i + 1, j + k), H(i + 2, j + k), u)); return cubic(...r, v); };
  const vertex = (i, j, a, b, f) => {
    const key = (j * 6 + b * 6 / f) * (stride * 6) + i * 6 + a * 6 / f; let n = ids.get(key); if (n !== undefined) return n;
    const u = a / f, v = b / f, q = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)], w = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v], mix = (k) => q.reduce((s, p, m) => s + p[k] * w[m], 0), p = { x: mix('x'), y: mix('y'), z: mix('z') };
    if (a % f || b % f) {   // 細分點；與較粗的鄰格共邊時留在直線上，不裂縫
      const join = (a === 0 && level(i - 1, j) !== f) || (b === 0 && level(i, j - 1) !== f) || (a === f && level(i + 1, j) !== f) || (b === f && level(i, j + 1) !== f), D = [dist[j * stride + i], dist[j * stride + i + 1], dist[(j + 1) * stride + i], dist[(j + 1) * stride + i + 1]].reduce((s, d, m) => s + Math.min(40, d) * w[m], 0);
      const k = join ? 0 : Math.min(1, Math.max(0, (D - 4) / 5)), steep = Math.min(1, Math.abs(H(i + 1, j) - H(i, j)) / 6 + Math.abs(H(i, j + 1) - H(i, j)) / 6);
      p.z += k * (smooth(i, j, u, v) - p.z + (fbm(p.x / 4.2, p.y / 4.2, 19, 3) - 0.5) * (0.7 + steep * 1.8));
    }
    n = pos.length / 3; ids.set(key, n); pos.push(p.x, p.z, -p.y); tone(c, p); col.push(c.r, c.g, c.b); return n;
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!keep(i, j)) continue; const f = level(i, j);
    for (let b = 0; b < f; b++) for (let a = 0; a < f; a++) { const A = vertex(i, j, a, b, f), B = vertex(i, j, a + 1, b, f), D = vertex(i, j, a, b + 1, f), E = vertex(i, j, a + 1, b + 1, f); idx.push(A, B, D, B, E, D); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); const m = new THREE.Mesh(g, material); m.receiveShadow = true; return m;
}

/**
 * 近看的霜檜：直幹＋一輪一輪下垂的枝，每枝是一片鏤空的枝葉（沿中梗折成屋脊形、往下彎）。
 * 回傳 { wood, leaf } 兩份幾何；法線取傘形，光影才柔。
 */
export function detailedTree() {
  const wood = new Batch(5), leaf = new Batch(6), V = (x, y, z) => new THREE.Vector3(x, y, z), rng = createRng(4242), tone = new THREE.Color();
  wood.tint('#4b3526', 0).push(0, 4.1, 0).cyl(0.03, 0.25, 8.6, 9, false).pop();
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.3; wood.tint('#43301f', 0).tube([V(0, 0.75, 0), V(Math.sin(a) * 0.2, 0.32, Math.cos(a) * 0.2), V(Math.sin(a) * 0.5, -0.1, Math.cos(a) * 0.5)], (t) => 0.11 - t * 0.07, 5); }
  leaf.tint('#ffffff', 0); leaf.off = [0, 0]; const layers = 19, SEG = 3;
  for (let k = 0; k <= layers; k++) {
    const crown = k === layers, t = Math.min(1, k / (layers - 1)), y = 1.15 + t * 7.2, R = 2.0 * (1 - t) ** 0.8 + 0.3, n = Math.round(10 - t * 5);
    for (let i = 0; i < n; i++) {
      const a = (i + (k % 2) * 0.5 + rng() * 0.4) / n * Math.PI * 2, r = R * (0.8 + rng() * 0.32), dir = V(Math.sin(a), 0, Math.cos(a)), side = V(dir.z, 0, -dir.x), drop = r * (0.3 + rng() * 0.2), wide = r * 0.42 + 0.12, lit = 0.72 + rng() * 0.6, roll = (rng() - 0.5) * 0.3;
      const at = crown ? (u, s) => V(dir.x * 0.13 * u * (1 - u) * 4, 8.15 + u * 0.95, dir.z * 0.13 * u * (1 - u) * 4).addScaledVector(side, s * 0.17 * (1 - u * 0.7)) : (u, s) => V(dir.x * r * u, y + 0.34 * (1 - u) - drop * u * u - Math.abs(s) * wide * 0.34 + s * wide * roll, dir.z * r * u).addScaledVector(side, s * wide);
      const nor = (s) => dir.clone().multiplyScalar(0.75).addScaledVector(side, s * 0.45).add(V(0, 0.78, 0)).normalize();
      for (let j = 0; j < SEG; j++) for (const s of [-1, 1]) {
        const u0 = j / SEG, u1 = (j + 1) / SEG, q = [[u0, 0], [u0, s], [u1, s], [u1, 0]], order = s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
        for (const m of order) { const [u, e] = q[m], shade = lit * (0.35 + 0.65 * u) * (0.8 + 0.2 * Math.abs(e)); leaf.vert(at(u, e), nor(e), 0.5 + e * 0.48, 0.02 + u * 0.96, tone.setRGB(shade, shade, shade)); }
      }
    }
  }
  return { wood: wood.geometry(), leaf: leaf.geometry() };
}

/** 霜檜：直幹加五層往下垂的枝裙，枝裙邊緣做成鋸齒。 */
function hinokiTree(n = 9, step = 1) {
  const b = new Batch(5);
  b.tint('#4b3526').push(0, 1.6, 0).cyl(0.13, 0.24, 3.4, 6, false).pop();
  for (let k = 0; k < 6; k += step) {
    const y0 = 1.5 + k * 1.15, r = 1.75 * (1 - k / 6.6), h = 1.75 * (step > 1 ? 1.5 : 1);
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2 + k, a1 = (i + 1) / n * Math.PI * 2 + k, am = (a0 + a1) / 2, dip = 0.18 + (i * 7 % 5) * 0.06;
      const top = new THREE.Vector3(0, y0 + h, 0), L = new THREE.Vector3(Math.sin(a0) * r * 0.72, y0 + 0.25, Math.cos(a0) * r * 0.72);
      const M = new THREE.Vector3(Math.sin(am) * r, y0 - dip, Math.cos(am) * r), R = new THREE.Vector3(Math.sin(a1) * r * 0.72, y0 + 0.25, Math.cos(a1) * r * 0.72);
      b.tint(k % 2 ? '#2f4640' : '#28403a', 0.16).poly([top, L, M]).poly([top, M, R]);
    }
  }
  return b.geometry();
}

export function createLandView(ctx, plan, mats) {
  const group = new THREE.Group(); group.name = 'land';
  const land = createLand(plan.groundAt), { nx, ny, step, x0, y0, h } = land, rock = new THREE.Color(P.rock), warm = new THREE.Color('#4a4238'), pale = new THREE.Color('#6b7280');
  const near = nearMesh(land, (i, j) => {
    const edge = i > 0 && j > 0 && i < nx && j < ny, k = j * (nx + 1) + i, jx = edge ? (fbm(i * 1.7, j * 1.3, 4) - 0.5) * 1.3 : 0, jy = edge ? (fbm(i * 1.1, j * 1.9, 8) - 0.5) * 1.3 : 0;
    const safe = land.dist[k] > 5 ? 1 : 0;
    return { x: x0 + i * step + jx * safe, y: y0 + j * step + jy * safe, z: h[k] };
  }, (i, j) => Math.max(h[j * (nx + 1) + i], h[j * (nx + 1) + i + 1], h[(j + 1) * (nx + 1) + i], h[(j + 1) * (nx + 1) + i + 1]) > VOID_Z + 9, mats.rock, (c, p) => { const n = fbm(p.x / 17, p.y / 17, 31); c.copy(rock).lerp(p.y < 200 ? warm : pale, n * 0.75).multiplyScalar(1.15); });
  near.name = 'land:near'; group.add(near); splitMerged(near, group, 170);

  // 遠地：以近景方框外、第 89 層底盤投影範圍內的粗網格補滿
  const F = { x: FLOOR_89.x - 50, y: FLOOR_89.y, r: 826 }, s = 38, fx = Math.ceil(F.r * 2 / s), inBox = (x, y) => x > x0 + s && x < x0 + nx * step + s && y > y0 + s && y < y0 + ny * step - s;
  const inside = (x, y) => Math.hypot(x - F.x, y - F.y) < F.r;
  const far = heightMesh(fx, fx, (i, j) => {
    let x = F.x - F.r + i * s, y = F.y - F.r + j * s; const d = Math.hypot(x - F.x, y - F.y);
    if (d > F.r) { const k = F.r / d; x = F.x + (x - F.x) * k; y = F.y + (y - F.y) * k; }
    const box = Math.max(x0 - x, y0 - y, y - (y0 + ny * step), 0), t = Math.min(1, box / 90);
    return { x, y, z: d > F.r - s * 0.6 ? -46 : hillAt(x, y) * (1 - t) - 3 * (1 - t) + farHeight(x, y) * t };
  }, (i, j) => { const x = F.x - F.r + (i + 0.5) * s, y = F.y - F.r + (j + 0.5) * s; return inside(x, y) && !inBox(x - s / 2, y) && !inBox(x + s / 2, y); }, mats.rock, (c, p) => c.copy(rock).lerp(pale, fbm(p.x / 80, p.y / 80, 7) * 0.5));
  far.receiveShadow = false; far.name = 'land:far'; group.add(far);

  // 霜檜林：只長在離走道 7 m 以上的坡上
  const rng = createRng(8810), spots = [], c0 = THOUSAND_GATES.crag;
  for (let i = 0; i < 9000 && spots.length < (ctx.quality?.detail < 1 ? 420 : 820); i++) {
    const x = -128 + rng() * 250, y = -40 + rng() * 720;
    if (x > cliffX(y) - 2 || land.walkDistance(x, y) < 7) continue;
    if (fbm(x / 26, y / 26, 61) < 0.47 || (x > 30 && y > 190 && y < 250)) continue;
    if (Math.hypot(x - c0.x, y - c0.y) < c0.r * 0.55) continue;
    const I = INNER_STAGE.rect; if (x > I.x0 - 4 && y > I.y0 - 5 && y < I.y1 + 5) continue;   // 奧舞台底下與四周不長樹
    const z = land.at(x, y), slope = Math.max(Math.abs(land.at(x + 2, y) - z), Math.abs(land.at(x, y + 2) - z));
    if (slope > 2.6 || z < -5) continue;
    spots.push([x, y, z - 0.4, 0.75 + rng() * 0.8]);
  }
  const trees = new THREE.InstancedMesh(hinokiTree(), mats.foliage, spots.length), o = new THREE.Object3D(), tint = new THREE.Color();
  spots.forEach(([x, y, z, k], i) => {
    o.position.set(x, z, -y); o.rotation.set((rng() - 0.5) * 0.08, rng() * 6.28, (rng() - 0.5) * 0.08); o.scale.set(k, k * (1 + rng() * 0.35), k); o.updateMatrix();
    trees.setMatrixAt(i, o.matrix); trees.setColorAt(i, tint.setScalar(0.75 + rng() * 0.5));
  });
  trees.castShadow = true; trees.receiveShadow = true; trees.name = 'land:trees'; const far0 = splitInstanced(trees, group, { size: 170, far: hinokiTree(6, 2), farAt: 110 });
  // 身邊的樹換成細的那一種：最多 12 棵一組，原本那棵縮到 0
  const CAP = ctx.quality?.detail < 1 ? 5 : 12, REACH = 34, tree = detailedTree(), close = [[tree.wood, mats.foliage, 'trunk'], [tree.leaf, mats.needle, 'leaf']].map(([g, m, n]) => { const x = new THREE.InstancedMesh(g, m, CAP); x.castShadow = x.receiveShadow = true; x.name = `land:near-${n}`; x.frustumCulled = false; x.count = 0; group.add(x); return x; }), kept = spots.map((_, i) => { const s = far0.slot(i), m = new THREE.Matrix4(); s.mesh.getMatrixAt(s.i, m); return m; }), none = new THREE.Matrix4().makeScale(0, 0, 0), shown = new Set(); let wait = 0, lastX = NaN, lastZ = NaN;
  const setFar = (i, m) => { const s = far0.slot(i); s.mesh.setMatrixAt(s.i, m); s.mesh.instanceMatrix.needsUpdate = true; };
  function update(p, dt = 1) {
    if ((wait -= dt) > 0 && Math.hypot(p.x - lastX, p.z - lastZ) < 6) return; wait = 0.4; lastX = p.x; lastZ = p.z; far0.update(p);
    const pick = spots.map(([x, y], i) => ({ i, d: Math.hypot(x - p.x, -y - p.z) })).filter((e) => e.d < REACH).sort((a, b) => a.d - b.d).slice(0, CAP).map((e) => e.i), want = new Set(pick);
    if (pick.length === shown.size && pick.every((i) => shown.has(i))) return;
    for (const i of shown) if (!want.has(i)) setFar(i, kept[i]); for (const i of pick) if (!shown.has(i)) setFar(i, none);
    shown.clear(); pick.forEach((i, k) => { shown.add(i); for (const m of close) m.setMatrixAt(k, kept[i]); }); for (const m of close) { m.count = pick.length; m.instanceMatrix.needsUpdate = true; }
  }

  // 外緣鋼裙：崖線以東、z ≈ −18 的鉚接鋼板、上弦與箱形桁架，只做看得到的三段
  const kit = new Kit(mats, 71);
  for (const [a, b, w] of [[6, 66, 12], [138, 206, 20], [566, 660, 22]]) for (let y = a; y < b; y += 6) {
    const under = y > 146 && y < 196, xs = under ? 113 : cliffX(y + 3) + 1.5, wide = under ? 14 : w;
    kit.piece('steel', P.steel, wide, 0.5, 5.92, xs + wide / 2, -18, -(y + 3), { bevel: 0.04, jitter: 0.12 });
    kit.piece('steel', P.steel, 0.9, 1.1, 5.98, xs + wide - 0.4, -17.4, -(y + 3), { bevel: 0.06 });
    kit.piece('steel', P.steel, 0.55, 0.55, 5.98, xs + wide - 0.4, -23.6, -(y + 3), { bevel: 0.05 });
    const len = Math.hypot(6, 5.4);
    kit.piece('steel', P.steel, 0.34, 0.34, len, xs + wide - 0.4, -20.7, -(y + 3), { pitch: ((y / 6) % 2 ? 1 : -1) * Math.atan2(5.4, 6), bevel: 0.03 });
    kit.piece('steel', P.steel, 0.42, 5.4, 0.42, xs + wide - 0.4, -20.7, -y, { bevel: 0.03 });
    kit.piece('steel', P.steel, wide, 0.7, 0.4, xs + wide / 2, -18.6, -y, { bevel: 0.03 });
    kit.piece('steel', P.steel, Math.hypot(wide, 9), 0.45, 0.45, xs + wide / 2 - 0.4, -22.8, -y, { roll: Math.atan2(9, wide), bevel: 0.03 });
  }
  kit.finish(group, { cast: false, name: 'skirt' });
  return { group, land, trees: spots.length, voidZ: VOID_Z, update, near: close };
}
