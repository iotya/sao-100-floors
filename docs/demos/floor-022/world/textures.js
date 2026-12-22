// Procedural textures as plain arrays: no image files, identical in the browser and in Node.
// RGB is a multiplier (128 = 1.0), alpha is height (detail array) or coverage (foliage atlas).
import * as T from 'three';
import { clamp, fbm2, lerp, noise2, rng, smoothstep } from '../logic/noise.js';

export const LAYER = Object.freeze({ log: 0, plank: 1, shake: 2, stone: 3, endGrain: 4, bark: 5, plain: 6, needles: 7, dirt: 8, grass: 9, pebbles: 10, weave: 11 });
const N = 256, LAYERS = 12;

function paint(data, layer, fn) {
  const o = layer * N * N * 4;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = fn(x / N, y / N, x, y), i = o + (y * N + x) * 4; // v = [r, g, b, height] with 1 = neutral
    data[i] = clamp(v[0] * 128, 0, 255); data[i + 1] = clamp(v[1] * 128, 0, 255); data[i + 2] = clamp(v[2] * 128, 0, 255); data[i + 3] = clamp(v[3] * 255, 0, 255);
  }
}
/** Tiling cell noise: distance to the nearest and second nearest point, and the cell's hash. */
function cells(n, seed, squash = 1) {
  const r = rng(seed), pts = Array.from({ length: n * n }, (_, i) => [(i % n + 0.15 + 0.7 * r()) / n, (Math.floor(i / n) + 0.15 + 0.7 * r()) / n, r()]);
  return (u, v) => {
    const cx = Math.floor(u * n), cy = Math.floor(v * n); let a = 9, b = 9, h = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const gx = cx + i, gy = cy + j, p = pts[((gy % n + n) % n) * n + (gx % n + n) % n];
      const dx = p[0] + Math.floor(gx / n) - u, dy = (p[1] + Math.floor(gy / n) - v) * squash, d = Math.hypot(dx, dy) * n;
      if (d < a) { b = a; a = d; h = p[2]; } else if (d < b) b = d;
    }
    return [a, b, h];
  };
}
const hash = (i, j, s) => { const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
/** Value noise on a px x py lattice that repeats after one lattice width in each direction. */
function wrapNoise(x, y, px, py, s) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), m = (v, n) => ((v % n) + n) % n, h = (p, q) => hash(m(i + p, px), m(j + q, py), s);
  return lerp(lerp(h(0, 0), h(1, 0), a), lerp(h(0, 1), h(1, 1), a), b);
}
/**
 * Conifer bark, tiling: long ridges along the trunk that wander and join, deep furrows between them, and flaky
 * scales breaking each ridge across. a = around the trunk, l = along it (0..1). depth: 1 old bark, 0 smooth.
 */
export function barkAt(a, l, ridges, scales, seed, depth = 1) {
  const wander = 0.85 * (wrapNoise(a * 4, l * 3, 4, 3, seed) - 0.5) + 0.55 * (wrapNoise(a * ridges, l * 11, ridges, 11, seed + 1) - 0.5), x = a * ridges + wander, i = Math.floor(x), fx = x - i, id = ((i % ridges) + ridges) % ridges;
  const width = 0.1 + 0.16 * wrapNoise(a * ridges, l * 7, ridges, 7, seed + 2), side = Math.min(fx, 1 - fx);
  let furrow = 1 - smoothstep(width * 0.25, width + 0.1, side);
  const x2 = x + 0.5 + 0.7 * (wrapNoise(a * 5, l * 5, 5, 5, seed + 3) - 0.5), f2 = x2 - Math.floor(x2), splits = smoothstep(0.5, 0.7, wrapNoise(a * ridges, l * 4, ridges, 4, seed + 4)); // some ridges split for a while
  furrow = Math.max(furrow, (1 - smoothstep(0.02, 0.17, Math.min(f2, 1 - f2))) * splits * 0.85);
  const y = l * scales + hash(id, 3, seed) * scales + 0.35 * fx + 0.8 * (wrapNoise(l * scales, id, scales, ridges, seed + 5) - 0.5) + 0.25 * (wrapNoise(a * ridges * 4, l * scales * 2, ridges * 4, scales * 2, seed + 9) - 0.5), j = Math.floor(y), fy = y - j, plate = hash(id, ((j % scales) + scales) % scales, seed + 6);
  const crack = Math.max(1 - smoothstep(0.015, 0.09, fy), 0.35 * smoothstep(0.93, 1, fy)) * (0.6 + 0.4 * hash(id, ((j % scales) + scales) % scales, seed + 10)), fibre = 0.6 * wrapNoise(a * ridges * 5, l * 14, ridges * 5, 14, seed + 7) + 0.4 * wrapNoise(a * ridges * 9, l * 34, ridges * 9, 34, seed + 8);
  const cut = Math.max(furrow, crack) * depth, k = lerp((0.8 + 0.3 * plate) * (0.7 + 0.5 * fibre) * (0.84 + 0.3 * fy), 0.3, cut), grey = 0.05 * (plate - 0.4) * (1 - cut);
  return [k * (1.05 - grey), k, k * (0.93 + grey * 1.6), clamp((1 - cut) * (0.4 + 0.2 * plate + 0.2 * fibre + 0.2 * fy), 0, 1)];
}
/** Draw many short strokes (needles, blades) into a layer, wrapping at the edges. */
function strokes(data, layer, count, seed, len, width, colour) {
  const r = rng(seed), o = layer * N * N * 4;
  for (let n = 0; n < count; n++) {
    const x = r() * N, y = r() * N, a = r() * Math.PI, l = len * (0.6 + 0.8 * r()), dx = Math.cos(a), dy = Math.sin(a), bend = (r() - 0.5) * 0.06, c = colour(r), h = 90 + 150 * (n / count);
    for (let t = -l / 2; t < l / 2; t += 0.6) for (let w = 0; w < width; w++) {
      const px = Math.floor(x + dx * t - dy * (w + bend * t * t)) & (N - 1), py = Math.floor(y + dy * t + dx * (w + bend * t * t)) & (N - 1), i = o + (py * N + px) * 4;
      for (let k = 0; k < 3; k++) data[i + k] = clamp(c[k] * 128, 0, 255);
      data[i + 3] = h;
    }
  }
}

export function detailData() {
  const D = new Uint8Array(N * N * LAYERS * 4);
  const tint = (v, w, h) => [v * (1 + w), v, v * (1 - w), h];
  const lr = rng(88), checks = Array.from({ length: 16 }, () => ({ v: lr(), u: lr(), l: 0.1 + 0.3 * lr(), w: 0.0035 + 0.006 * lr(), k: lr() * 6 }));
  paint(D, LAYER.log, (u, v) => { // grain along u, axe facets, drying checks that follow the grain
    const g = fbm2(u * 6, v * 48, 3, 1), f = noise2(u * 5, v * 7, 4); let crack = 0;
    for (const c of checks) { const du = Math.abs(((u - c.u + 1.5) % 1) - 0.5) / c.l; if (du >= 1) continue; const dv = Math.abs(((v - c.v - 0.006 * Math.sin(u * 19 + c.k) + 1.5) % 1) - 0.5); crack = Math.max(crack, smoothstep(c.w * (1 - du * du), 0, dv)); }
    const k = (0.78 + 0.34 * g + 0.14 * f) * (1 - 0.5 * crack);
    return tint(k, 0.03 * (g - 0.5), 0.5 + 0.35 * (g - 0.5) - 0.45 * crack);
  });
  paint(D, LAYER.plank, (u, v) => {
    const g = fbm2(u * 4, v * 40, 4, 21), knot = Math.hypot((u - 0.3) * 3.2, v - 0.55), k2 = Math.hypot((u - 0.78) * 3.2, v - 0.25), ring = 0.5 + 0.5 * Math.sin((g * 7 + v * 26) * 2.2);
    const kn = smoothstep(0.075, 0.03, knot) + smoothstep(0.06, 0.02, k2), c = (0.8 + 0.3 * g + 0.1 * ring) * (1 - 0.42 * Math.min(kn, 1));
    return tint(c, 0.02, 0.45 + 0.35 * g - 0.25 * smoothstep(0.62, 0.8, g));
  });
  paint(D, LAYER.shake, (u, v) => { // split wood, grain along v
    const g = fbm2(u * 44, v * 3, 3, 31), slab = noise2(u * 9, 0.5, 33), gap = Math.abs(((u * 9) % 1) - 0.5) > 0.465 ? 0.42 : 1;
    return tint((0.68 + 0.36 * g + 0.26 * slab) * gap * (0.84 + 0.22 * v), 0.015, gap < 1 ? 0.05 : 0.4 + 0.4 * g);
  });
  const st = cells(5, 5, 1.35);
  paint(D, LAYER.stone, (u, v) => { // field stones bedded in mortar
    const [a, b, h] = st(u, v), edge = smoothstep(0.05, 0.2, b - a), n = fbm2(u * 16, v * 16, 3, 51, 16), dome = clamp(1 - a * 0.9, 0, 1);
    const k = lerp(0.62, (0.72 + 0.5 * h) * (0.82 + 0.36 * n), edge);
    return [k * (1 + 0.07 * (h - 0.5)), k, k * (1 - 0.1 * (h - 0.4)), edge * (0.45 + 0.4 * dome) + 0.1 * n];
  });
  paint(D, LAYER.endGrain, (u, v) => {
    const x = u - 0.5, y = v - 0.5, r = Math.hypot(x, y), a = Math.atan2(y, x), w = r + 0.012 * Math.sin(a * 3 + 1) + 0.01 * noise2(u * 8, v * 8, 61), ring = 0.5 + 0.5 * Math.sin(w * 150);
    const check = smoothstep(0.02, 0.0, Math.abs(Math.sin(a * 2.5 + 0.6)) * r) * smoothstep(0.06, 0.2, r), k = (0.78 + 0.28 * ring) * (1 - 0.5 * check) * (r > 0.45 ? 0.62 : 1);
    return tint(k, 0.03, 0.6 - 0.4 * check - 0.1 * ring);
  });
  paint(D, LAYER.bark, (u, v) => barkAt(v, u, 10, 9, 71)); // grain along u, like every timber layer
  paint(D, LAYER.plain, (u, v) => { const n = fbm2(u * 8, v * 8, 4, 81, 8); return tint(0.86 + 0.28 * n, 0, 0.4 + 0.3 * n); });
  // ground
  paint(D, LAYER.needles, (u, v) => { const n = fbm2(u * 8, v * 8, 4, 91, 8); return tint(0.5 + 0.42 * n, 0.02, 0.15 + 0.2 * n); });
  strokes(D, LAYER.needles, 5200, 92, 13, 1, r => { const k = 0.7 + 0.75 * r(), w = r(); return w < 0.72 ? [k * 1.05, k * 0.97, k * 0.84] : w < 0.9 ? [k * 0.78, k * 0.74, k * 0.68] : [k * 0.82, k * 1.0, k * 0.6]; });
  const grit = cells(26, 9);
  paint(D, LAYER.dirt, (u, v) => {
    const n = fbm2(u * 7, v * 7, 5, 101, 7), [a, , h] = grit(u, v), p = h > 0.62 ? smoothstep(0.42, 0.2, a) : 0;
    const k = 0.76 + 0.44 * n; return [lerp(k * 1.02, 0.8 + h * 0.5, p * 0.7), lerp(k, 0.8 + h * 0.46, p * 0.7), lerp(k * 0.97, 0.78 + h * 0.42, p * 0.7), 0.35 + 0.3 * n + 0.35 * p];
  });
  paint(D, LAYER.grass, (u, v) => { const n = fbm2(u * 9, v * 9, 4, 111, 9); return [0.62 + 0.4 * n, 0.66 + 0.4 * n, 0.52 + 0.3 * n, 0.2 * n]; });
  strokes(D, LAYER.grass, 5600, 112, 11, 1, r => { const k = 0.65 + 0.85 * r(), w = r(); return w < 0.75 ? [k * 0.92, k * 1.05, k * 0.66] : [k * 1.25, k * 1.08, k * 0.72]; });
  const pb = cells(11, 11), pb2 = cells(21, 12);
  paint(D, LAYER.pebbles, (u, v) => {
    const [a, b, h] = pb(u, v), [a2, b2, h2] = pb2(u, v), big = smoothstep(0.06, 0.24, b - a) * (h > 0.3 ? 1 : 0), small = smoothstep(0.05, 0.3, b2 - a2), n = noise2(u * 40, v * 40, 13, 40);
    const s = (0.66 + 0.4 * h2) * lerp(0.5, 1, small), g = (0.72 + 0.62 * h) * (1.06 - 0.3 * a), k = lerp(s, g, big) * (0.93 + 0.14 * n), warm = 0.05 + 0.08 * ((big ? h * 7 % 1 : h2) - 0.5);
    return [k * (1 + warm), k, k * (1 - warm), lerp(0.3 * small * (1 - a2 * 0.5), 0.45 + 0.5 * (1 - a), big)];
  });
  paint(D, LAYER.weave, (u, v) => { const a = Math.sin(u * Math.PI * 32), b = Math.sin(v * Math.PI * 32), k = 0.72 + 0.3 * (Math.sign(a * b) > 0 ? Math.abs(a) : Math.abs(b)); return tint(k, 0.03, k - 0.4); });
  return D;
}

export function createDetailTexture(anisotropy = 4) {
  const t = new T.DataArrayTexture(detailData(), N, N, LAYERS);
  t.format = T.RGBAFormat; t.type = T.UnsignedByteType; t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = anisotropy;
  t.colorSpace = T.NoColorSpace; t.name = 'f022-detail'; t.needsUpdate = true;
  return t;
}

// ── foliage atlas: 512 x 512 ─────────────────────────────
// uv boxes [u0, v0, u1, v1]. spruce = a whole tree seen from the side, for distant cards.
export const ATLAS = Object.freeze({ bough: [0, 0, 0.5, 0.5], grass: [0.5, 0, 0.75, 0.5], fern: [0.75, 0.25, 1, 0.5], net: [0.75, 0, 1, 0.25], bark: [0, 0.5, 0.5, 1], spruce: [0.5, 0.5, 0.75, 1] });
const AW = 512, AH = 512;

export function foliageData() {
  const A = new Float32Array(AW * AH * 4), r = rng(4242); // rgb multiplier, coverage
  const line = (x0, y0, x1, y1, w0, w1, c, clip) => {
    const l = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(l * 2);
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = lerp(x0, x1, t), y = lerp(y0, y1, t), w = lerp(w0, w1, t), R = Math.ceil(w + 1);
      for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) {
        const px = Math.round(x) + k, py = Math.round(y) + j; if (px < clip[0] || px >= clip[2] || py < clip[1] || py >= clip[3]) continue;
        const d = Math.hypot(px - x, py - y), a = clamp(w + 0.5 - d, 0, 1); if (a <= 0) continue;
        const q = (py * AW + px) * 4; if (a >= A[q + 3] * 0.6) { A[q] = c[0]; A[q + 1] = c[1]; A[q + 2] = c[2]; } A[q + 3] = Math.max(A[q + 3], a);
      }
    }
  };
  // bough: the stem runs up from the bottom middle; side twigs carry flat rows of needles
  const B = [2, 2, 254, 254], cx = 128;
  const twig = (x0, y0, x1, y1, depth) => {
    const l = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / l, dy = (y1 - y0) / l;
    line(x0, y0, x1, y1, 1.1, 0.5, [0.95, 0.8, 0.62], B);
    for (let s = 2; s < l; s += 2.1) {
      const t = s / l, x = x0 + dx * s, y = y0 + dy * s, nl = (6.5 + 5.5 * r()) * (1 - 0.45 * t), k = lerp(0.72, 1.32, t) * (0.82 + 0.36 * r()), tip = smoothstep(0.55, 1, t) * depth;
      for (const side of [-1, 1]) {
        const a = 0.72 + 0.3 * r(), nx = dx * Math.cos(a) - dy * Math.sin(a) * side, ny = dy * Math.cos(a) + dx * Math.sin(a) * side;
        line(x, y, x + nx * nl, y + ny * nl, 0.85, 0.5, [k * (1 + 0.3 * tip), k * (1 + 0.14 * tip), k * (1 - 0.06 * tip)], B);
      }
    }
  };
  for (let i = 0; i < 15; i++) for (const side of [-1, 1]) {
    const t = i / 15, y = 8 + t * 214, reach = 112 * Math.pow(1 - t, 0.72) * (0.8 + 0.3 * r()) + 10, a = 0.95 - 0.3 * t + 0.18 * (r() - 0.5);
    twig(cx, y, cx + side * Math.sin(a) * reach, y + Math.cos(a) * reach, 1);
  }
  twig(cx, 4, cx, 250, 1);
  // grass: a fan of blades
  const G = [258, 2, 382, 254];
  for (let i = 0; i < 30; i++) {
    const x = 320 + (r() - 0.5) * 60, lean = (r() - 0.5) * 78 + (x - 320) * 0.5, h = 110 + r() * 132, k = 0.75 + 0.55 * r(), c = r() < 0.7 ? [k * 0.95, k * 1.04, k * 0.8] : [k * 1.28, k * 1.12, k * 0.84];
    let px = x, py = 3; for (let s = 1; s <= 8; s++) { const t = s / 8, nx = x + lean * t * t, ny = 3 + h * t * (1 - 0.12 * t); line(px, py, nx, ny, lerp(2.2, 0.6, t - 1 / 8), lerp(2.2, 0.45, t), c.map(v => v * lerp(0.62, 1.15, t)), G); px = nx; py = ny; }
  }
  // fern frond, base at the bottom
  const F = [386, 130, 510, 254];
  for (let i = 0; i < 17; i++) for (const side of [-1, 1]) {
    const t = i / 17, y = 134 + t * 112, l = 56 * Math.sin(Math.PI * (0.27 + 0.66 * t)), k = 0.8 + 0.4 * t + 0.15 * r();
    line(448, y, 448 + side * l, y + l * 0.34, 2.5, 0.5, [k, k * 1.03, k * 0.86], F);
  }
  line(448, 131, 448, 250, 1.3, 0.5, [0.85, 0.8, 0.5], F);
  // fishing net: square mesh hung on the diagonal, sagging a little
  const M = [385, 1, 511, 127];
  for (let i = -8; i < 17; i++) { line(384 + i * 16, 0, 384 + i * 16 + 128, 128, 0.62, 0.62, [1, 1, 1], M); line(384 + i * 16, 128, 384 + i * 16 + 128, 0, 0.62, 0.62, [1, 1, 1], M); }
  // bark, one turn of the trunk wide; v = 0 is the foot (deep, coarse), v = 1 further up (shallow, finer, paler)
  for (let y = 256; y < 512; y++) for (let x = 0; x < 256; x++) {
    const u = x / 256, v = (y - 256) / 256, c = barkAt(u, v, 16, 13, 72, 1 - 0.5 * smoothstep(0.1, 0.9, v)), pale = 1 + 0.14 * v, q = (y * AW + x) * 4;
    A[q] = c[0] * pale; A[q + 1] = c[1] * pale; A[q + 2] = c[2] * pale; A[q + 3] = 1;
  }
  // a whole spruce
  const S = [258, 258, 382, 510];
  line(320, 258, 320, 500, 2.6, 0.6, [0.62, 0.5, 0.42], S);
  for (let i = 0; i < 34; i++) for (const side of [-1, 1]) {
    const t = i / 34, y = 304 + t * 198, l = (56 * Math.pow(1 - t, 0.82) + 3) * (0.72 + 0.42 * r()), k = lerp(0.62, 1.12, t) * (0.8 + 0.4 * r()), drop = l * (0.36 - 0.22 * t);
    let px = 320, py = y; for (let n = 1; n <= 6; n++) { const u = n / 6, nx = 320 + side * l * u, ny = y - drop * u * u + (r() - 0.5) * 2; line(px, py, nx, ny, lerp(4.4, 2.0, u) * (1 - 0.5 * t), lerp(4.0, 1.0, u) * (1 - 0.5 * t), [k * (0.72 + 0.42 * u), k * (0.74 + 0.4 * u), k * (0.76 + 0.28 * u)], S); px = nx; py = ny; }
  }
  return A;
}

/** Mip chain that keeps the coverage of each region, so trees do not thin out with distance. */
export function foliageMips(cut = 0.42) {
  const base = foliageData(), regions = Object.values(ATLAS), mips = [];
  let w = AW, h = AH, cur = base;
  const inR = (r, u, v) => u >= r[0] && u < r[2] && v >= r[1] && v < r[3];
  const covers = regions.map(r => { let c = 0, n = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inR(r, x / w, y / h)) { n++; if (base[(y * w + x) * 4 + 3] > cut) c++; } return c / n; });
  const mean = regions.map(r => { const m = [0, 0, 0]; let s = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inR(r, x / w, y / h)) { const q = (y * w + x) * 4, a = base[q + 3]; for (let k = 0; k < 3; k++) m[k] += base[q + k] * a; s += a; } return m.map(v => v / Math.max(s, 1)); });
  while (true) {
    const out = new Uint8Array(w * h * 4), gain = regions.map((r, i) => { // raise alpha until coverage matches the full-size image
      const a = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inR(r, x / w, y / h)) a.push(cur[(y * w + x) * 4 + 3]);
      if (!a.length || !mips.length || covers[i] > 0.98) return 1; // solid regions stay solid
      a.sort((p, q) => q - p); const t = a[Math.min(a.length - 1, Math.floor(covers[i] * a.length))]; return t > 0.01 ? Math.min(3, cut / t) : 1;
    });
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const q = (y * w + x) * 4, i = regions.findIndex(r => inR(r, (x + 0.5) / w, (y + 0.5) / h)), a = cur[q + 3], m = mean[Math.max(i, 0)];
      for (let k = 0; k < 3; k++) out[q + k] = clamp((a > 0.02 ? cur[q + k] : m[k]) * 128, 0, 255);
      out[q + 3] = clamp(a * (gain[Math.max(i, 0)] ?? 1) * 255, 0, 255);
    }
    mips.push({ data: out, width: w, height: h });
    if (w === 1 && h === 1) break;
    const nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1), next = new Float32Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      let a = 0, c = [0, 0, 0], n = 0;
      for (let j = 0; j < (h > 1 ? 2 : 1); j++) for (let i = 0; i < (w > 1 ? 2 : 1); i++) { const q = ((y * (h > 1 ? 2 : 1) + j) * w + x * (w > 1 ? 2 : 1) + i) * 4, al = cur[q + 3]; a += al; n++; for (let k = 0; k < 3; k++) c[k] += cur[q + k] * al; }
      const q = (y * nw + x) * 4; for (let k = 0; k < 3; k++) next[q + k] = a > 0 ? c[k] / a : 0; next[q + 3] = a / n;
    }
    cur = next; w = nw; h = nh;
  }
  return mips;
}

export function createFoliageTexture(anisotropy = 4) {
  const mips = foliageMips(), t = new T.DataTexture(mips[0].data, AW, AH, T.RGBAFormat, T.UnsignedByteType);
  t.mipmaps = mips; t.generateMipmaps = false; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = anisotropy;
  t.colorSpace = T.NoColorSpace; t.name = 'f022-foliage'; t.needsUpdate = true;
  return t;
}
