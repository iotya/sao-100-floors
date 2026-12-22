// 第一人稱的手、衣袖、劍、鞘與手上的小東西。原創造型：窄身直劍、木楔形的鐔、縛帶手甲。
// 握持座標：原點在柄心，+Y 是劍尖，−Z 是刃口朝向，+X 是手掌那一側（右手）。左手用鏡像。
import * as THREE from 'three';
import { Batch } from '../world/geo.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
/** 手腕關節在握持座標裡的位置：前臂從這裡接出去。 */
export const WRIST = Object.freeze([0.031, -0.012, 0.098]);
export const FOREARM = 0.4;
const SKIN = '#cf9d7c', SKIN_DARK = '#a8745a', NAIL = '#e3bda4', TEKKO = '#5d6f88', TEKKO_DARK = '#33425a', SLEEVE = '#48607f', SLEEVE_DARK = '#1f2d42', TRIM = '#cfc4a6', LEATHER = '#6a4a34';
const col = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t)));

/** 任意曲面：f(u, v) 給點，tint(u, v) 給顏色；法線由鄰點求得，所以布與皮膚是連續的。 */
function sheet(b, nu, nv, f, tint, flip = false) {
  const P = [], N = [], C = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(f(i / nu, j / nv)); C.push(tint(i / nu, j / nv)); }
  const at = (i, j) => j * (nu + 1) + i;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const l = P[at(i > 0 ? i - 1 : nu - 1, j)], r = P[at(i < nu ? i + 1 : 1, j)], d = P[at(i, Math.max(0, j - 1))], u = P[at(i, Math.min(nv, j + 1))];
    const n = V().crossVectors(V().subVectors(r, l), V().subVectors(u, d)); N.push(n.lengthSq() > 1e-14 ? n.normalize().multiplyScalar(flip ? -1 : 1) : V(0, 1, 0));
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    for (const k of flip ? [q[0], q[2], q[1], q[0], q[3], q[2]] : [q[0], q[1], q[2], q[0], q[2], q[3]]) b.vert(P[k], N[k], P[k].x * 4, P[k].y * 4, C[k]);
  }
}
/** 沿曲線的圓管，兩端收圓；r(t) 半徑，tint(t) 顏色。手指與拇指。 */
function limb(b, points, r, tint, seg = 10, steps = 16) {
  const curve = new THREE.CatmullRomCurve3(points), frames = [];
  for (let i = 0; i <= steps; i++) {
    // 端點多取幾圈，末端才圓
    const k = i / steps, t = k < 0.12 ? k * 0.35 : k > 0.82 ? 1 - (1 - k) * 0.62 : 0.042 + (k - 0.12) * (0.8884 - 0.042) / 0.7, d = curve.getTangent(t).normalize(), s = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), a = V().crossVectors(s, d).normalize();
    frames.push({ p: curve.getPoint(t), a, b: V().crossVectors(d, a), t });
  }
  const len = curve.getLength();
  sheet(b, seg, steps, (u, v) => { const f = frames[Math.round(v * steps)], q = u * TAU, R = r(f.t), tail = (1 - f.t) * len, cap = tail < R ? Math.sqrt(Math.max(0, 1 - (1 - tail / R) ** 2)) : 1; return f.p.clone().addScaledVector(f.a, Math.cos(q) * R * cap).addScaledVector(f.b, Math.sin(q) * R * cap); }, (u, v) => tint(frames[Math.round(v * steps)].t));
}

/** 握住柄的手。手指由掌側繞過前方，指尖回扣；拇指壓在食指上。 */
export function fistGeometry(mirror = false) {
  const b = new Batch(61); b.tint('#ffffff', 0);
  // 掌：手甲布蓋住手背，靠柄的一側是皮膚
  const palm = [[0.105, 0.0245, 0.0275, 0.031, -0.012], [0.085, 0.0235, 0.0295, 0.031, -0.01], [0.062, 0.0215, 0.0365, 0.031, -0.004], [0.036, 0.019, 0.0415, 0.032, 0.001], [0.012, 0.0165, 0.0425, 0.0335, 0.002], [-0.006, 0.013, 0.0405, 0.0325, 0.002], [-0.016, 0.004, 0.034, 0.03, 0.002]];
  const ring = (v) => { const k = v * (palm.length - 1), i = Math.min(palm.length - 2, Math.floor(k)), t = k - i; return palm[i].map((x, n) => x + (palm[i + 1][n] - x) * t); };
  sheet(b, 20, 18, (u, v) => { const [z, rx, ry, cx, cy] = ring(v), a = u * TAU, s = Math.sin(a), c = Math.cos(a), knuckle = v > 0.6 ? 1 + 0.045 * Math.cos((s * ry) / 0.0205 * TAU * 0.5) * Math.max(0, c) : 1; return V(cx + Math.sign(c) * Math.abs(c) ** 0.8 * rx * knuckle, cy + Math.sign(s) * Math.abs(s) ** 0.85 * ry, z); },
    (u, v) => { const out = Math.cos(u * TAU); return v < 0.24 ? col(TEKKO_DARK, TEKKO, 0.5) : out > -0.25 && v < 0.86 ? col(TEKKO_DARK, TEKKO, 0.45 + out * 0.5 + 0.12 * Math.sin(v * 40)) : col(SKIN_DARK, SKIN, 0.92); }, true);
  // 四指
  [[0.0315, 1], [0.0105, 1.04], [-0.0105, 1], [-0.0305, 0.86]].forEach(([y, k], i) => {
    const r = 0.0101 * (k * 0.5 + 0.5), R = 0.0148 + r * 0.98, tip = [0.12, 0, 0.1, 0.35][i];
    const p = [V(0.0335, y * 1.02, 0.004), V(0.031, y, -0.0135), V(R * 0.62, y - 0.001, -R * 0.98), V(-R * 0.18, y - 0.002, -R * 1.06), V(-R * 0.83, y - 0.003, -R * 0.66), V(-R * 1.04, y - 0.004, -R * 0.02), V(-R * 0.84, y - 0.004, R * (0.52 - tip * 0.4))];
    const crease = (t) => Math.max(Math.exp(-(((t - 0.36) / 0.03) ** 2)), Math.exp(-(((t - 0.7) / 0.03) ** 2)));
    limb(b, p, (t) => r * (1.08 - 0.16 * t + 0.07 * Math.exp(-(((t - 0.33) / 0.09) ** 2)) + 0.05 * Math.exp(-(((t - 0.67) / 0.08) ** 2))), (t) => col(SKIN, SKIN_DARK, crease(t) * 0.7 + (t < 0.1 ? 0.5 : 0)));
    b.tint(NAIL, 0).push(-R * 0.93 - r * 0.82, y - 0.004, R * 0.2, 0, 0, 0).box(0.0022, r * 1.15, 0.0105, 0.001).pop(); b.tint('#ffffff', 0);
  });
  // 拇指與虎口
  limb(b, [V(0.026, 0.02, 0.072), V(0.018, 0.036, 0.048), V(0.002, 0.046, 0.029), V(-0.016, 0.0475, 0.013), V(-0.0265, 0.044, -0.004), V(-0.029, 0.04, -0.015)], (t) => 0.0158 - 0.0055 * Math.min(1, t * 1.5) + 0.0012 * Math.exp(-(((t - 0.62) / 0.1) ** 2)), (t) => (t < 0.3 ? col(TEKKO_DARK, TEKKO, 0.6) : col(SKIN, SKIN_DARK, Math.exp(-(((t - 0.64) / 0.035) ** 2)) * 0.7)), 12, 18);
  b.tint(NAIL, 0).push(-0.0345, 0.0465, -0.006, 0.15, 0, 0.5).box(0.0024, 0.0115, 0.0135, 0.001).pop();
  // 手甲的收邊繩
  b.tint(TRIM, 0); limb(b, Array.from({ length: 13 }, (_, i) => { const a = i / 12 * TAU; return V(0.031 + Math.cos(a) * 0.0245, -0.0105 + Math.sin(a) * 0.0305, 0.083); }), () => 0.0024, () => new THREE.Color(TRIM), 6, 24);
  return finish(b, mirror);
}
function finish(b, mirror) {
  const g = b.geometry(); if (!mirror) return g;
  const flip = (a, n) => { for (let i = 0; i < a.count; i += 3) for (let k = 0; k < n; k++) { const t = a.array[(i + 1) * n + k]; a.array[(i + 1) * n + k] = a.array[(i + 2) * n + k]; a.array[(i + 2) * n + k] = t; } };
  for (const k of ['position', 'normal']) for (let i = 0; i < g.attributes[k].count; i++) g.attributes[k].array[i * 3] *= -1;
  flip(g.attributes.position, 3); flip(g.attributes.normal, 3); flip(g.attributes.uv, 2); flip(g.attributes.color, 3); g.computeBoundingSphere(); return g;
}

/** 前臂：手腕在原點，沿 +Y 往手肘。縛帶手甲收在腕上，外面是有皺褶的窄袖。 */
export function forearmGeometry(mirror = false) {
  const b = new Batch(63); b.tint('#ffffff', 0);
  // 腕：不論手腕怎麼彎都蓋得住接縫
  sheet(b, 14, 8, (u, v) => { const a = u * TAU, q = (v - 0.5) * Math.PI; return V(Math.cos(a) * Math.cos(q) * 0.0245, Math.sin(q) * 0.025, Math.sin(a) * Math.cos(q) * 0.0268); }, () => col(TEKKO_DARK, TEKKO, 0.4), true);
  sheet(b, 18, 10, (u, v) => { const a = u * TAU, y = 0.002 + v * 0.07, r = 0.0258 + v * 0.0095 + 0.0011 * Math.sin(v * 38); return V(Math.cos(a) * r * 1.04, y, Math.sin(a) * r); }, (u, v) => col(TEKKO_DARK, TEKKO, 0.62 + 0.3 * Math.sin(v * 38)), true);
  for (const y of [0.016, 0.036]) limb(b, Array.from({ length: 13 }, (_, i) => { const a = i / 12 * TAU, r = 0.0272 + y * 0.13; return V(Math.cos(a) * r * 1.04, y + 0.004 * Math.sin(a * 2), Math.sin(a) * r); }), () => 0.0026, () => new THREE.Color(TRIM), 6, 24);
  // 袖：皺褶沿手臂斜繞，靠近袖口最密；谷處壓暗
  const fold = (a, y) => { const k = Math.exp(-((y - 0.056) / 0.13)), s = Math.sin(y * 118 + 1.7 * Math.sin(a + 0.6) + 0.8 * Math.sin(2 * a - y * 14)), w = Math.sin(y * 47 - 1.3 * a + 1.1 * Math.sin(3 * a)); const e = Math.min(1, (y - 0.05) / 0.03), c = 2 * Math.abs(Math.sin(y * 74 + 1.5 * Math.sin(a - 0.4) + 0.9 * a * (a < Math.PI ? 1 : 0) - 0.9 * (a >= Math.PI ? TAU - a : 0) + 0.7 * Math.sin(y * 31))) ** 0.7 - 1; return { h: (s * (0.0016 + 0.003 * k) + c * (0.0036 + 0.0026 * k) + w * 0.0034 * (0.5 + 0.5 * Math.sin(a - 0.8))) * e, s, w, c }; };
  const sleeve = (u, v, inner = 0) => { const a = u * TAU, y = 0.05 + v * (FOREARM - 0.05), r = 0.0435 + 0.024 * v + 0.006 * Math.sin(Math.min(1, v * 4) * Math.PI), f = fold(a, y), sag = Math.max(0, -Math.sin(a)) * 0.008 * (1 - v); return V(Math.cos(a) * (r + f.h - inner), y + 0.003 * Math.sin(a * 3), Math.sin(a) * (r + f.h - inner) - sag); };
  sheet(b, 32, 84, (u, v) => sleeve(u, v), (u, v) => { const f = fold(u * TAU, 0.05 + v * (FOREARM - 0.05)); return col(SLEEVE_DARK, SLEEVE, 0.52 + f.s * 0.1 + f.w * 0.12 + f.c * 0.46); }, true);
  for (const [y, w] of [[0.051, 0.0042], [0.062, 0.0016]]) limb(b, Array.from({ length: 25 }, (_, i) => { const p = sleeve(i / 24, (y - 0.05) / (FOREARM - 0.05)); return p; }), () => w, () => new THREE.Color(TRIM), 7, 36);
  sheet(b, 32, 10, (u, v) => sleeve(u, v * 10 / 84, 0.0028), () => new THREE.Color(SLEEVE_DARK));
  return finish(b, mirror);
}

/** 柄、鐔與柄頭；手握在原點。 */
function hilt(b) {
  b.tint('#5a6675', 0).push(0, 0.063, 0).box(0.03, 0.012, 0.128, 0.004).pop();
  for (const s of [-1, 1]) b.push(0, 0.0735, s * 0.057, 0, -s * 0.42, 0).box(0.024, 0.032, 0.02, 0.005).pop();
  b.tint('#a98a52', 0).push(0, 0.0535, 0).cyl(0.0172, 0.0172, 0.008, 16).pop().push(0, 0.0725, 0).box(0.017, 0.01, 0.046, 0.003).pop();
  b.tint('#2b2220', 0).push(0, -0.043, 0).cyl(0.0146, 0.0136, 0.186, 14).pop();
  for (let i = 0; i < 15; i++) b.tint(i % 2 ? '#7d6542' : '#94794f', 0.06).push(0, -0.128 + i * 0.0121, 0, i * 0.7, 0.3 * (i % 2 ? 1 : -1)).cyl(0.0157, 0.0157, 0.0052, 14).pop();
  b.tint('#7f8b99', 0).push(0, -0.141, 0).cyl(0.0165, 0.0205, 0.014, 14).pop().push(0, -0.156, 0).cyl(0.0205, 0.0125, 0.018, 14).pop(); b.tint('#a98a52', 0).push(0, -0.1475, 0).cyl(0.0212, 0.0212, 0.003, 14).pop();
}
export function hiltGeometry() { const b = new Batch(52); hilt(b); return b.geometry(); }
/** 刃：扁六角截面，中央有樋（淺槽），沿 +Y，刃口在 ±Z。 */
export function bladeGeometry() {
  const b = new Batch(51), L = 0.86, base = 0.07, tip = V(0, L + 0.09, 0.004), row = (y, k) => [[0, 0.0225], [0.0036, 0.0125], [0.0021, 0.0045], [0.0021, -0.0045], [0.0036, -0.0125], [0, -0.0225], [-0.0036, -0.0125], [-0.0021, -0.0045], [-0.0021, 0.0045], [-0.0036, 0.0125]].map(([x, z]) => V(x * k, y, z * k));
  const a = row(base, 1), m = row(L * 0.72, 0.88), c = row(L, 0.78);
  for (let i = 0; i < 10; i++) { const j = (i + 1) % 10, edge = i === 0 || i === 4 || i === 5 || i === 9; b.tint(edge ? '#eef4fa' : i === 2 || i === 7 ? '#8a97a8' : '#b9c5d2', 0); b.poly([a[i], a[j], m[j], m[i]]).poly([m[i], m[j], c[j], c[i]]).poly([c[i], c[j], tip]); }
  return b.geometry();
}
/** 鞘：手握在靠鯉口處，+Y 是鐺（鞘尾）。sheathed 時鯉口露出劍柄。 */
export function scabbardGeometry(sheathed) {
  const b = new Batch(54);
  b.tint('#39241f', 0).loft([{ y: -0.055, rx: 0.0125, rz: 0.0285 }, { y: 0.1, rx: 0.0125, rz: 0.0285 }, { y: 0.8, rx: 0.0105, rz: 0.0235 }], 18);
  b.tint('#8c99a8', 0).loft([{ y: -0.066, rx: 0.0145, rz: 0.0305 }, { y: -0.036, rx: 0.0145, rz: 0.0305 }], 18).loft([{ y: 0.745, rx: 0.0125, rz: 0.0255 }, { y: 0.81, rx: 0.0122, rz: 0.0245 }, { y: 0.84, rx: 0.0085, rz: 0.017 }, { y: 0.852, rx: 0.003, rz: 0.006 }], 18);
  for (let i = 0; i < 4; i++) b.tint(TRIM, 0.05).push(0, 0.062 + i * 0.0085, 0).loft([{ y: -0.004, rx: 0.0155, rz: 0.0315 }, { y: 0.004, rx: 0.0155, rz: 0.0315 }], 16).pop();
  if (sheathed) { b.push(0, -0.132, 0, 0, Math.PI, 0); hilt(b); b.pop(); }
  return b.geometry();
}
/** 左手拿的小東西：木片、藥瓶、結晶。都沿 +Y 露在拳上。 */
export function propGeometry(kind) {
  const b = new Batch(55);
  if (kind === 'chip') { b.tint('#d9b37a', 0).push(0, 0.056, 0).box(0.012, 0.13, 0.04, 0.003).pop(); b.tint('#8a6a42', 0).push(-0.0064, 0.088, 0).box(0.0014, 0.03, 0.004, 0.0004).pop(); } else if (kind === 'bottle') {
    b.tint('#7fa38c', 0).loft([{ y: -0.05, rx: 0.017, rz: 0.017 }, { y: -0.042, rx: 0.0205, rz: 0.0205 }, { y: 0.05, rx: 0.0205, rz: 0.0205 }, { y: 0.074, rx: 0.011, rz: 0.011 }, { y: 0.1, rx: 0.0095, rz: 0.0095 }], 16);
    b.tint('#e9ddc0', 0).push(0, 0.012, 0).cyl(0.0212, 0.0212, 0.05, 16, false).pop(); b.tint('#6b4a30', 0).push(0, 0.107, 0).cyl(0.0092, 0.0085, 0.018, 12).pop();
  } else { b.tint('#a9c6da', 0); const r = [V(0.02, 0.05, 0), V(0, 0.05, -0.02), V(-0.02, 0.05, 0), V(0, 0.05, 0.02)]; for (let i = 0; i < 4; i++) { b.tint(i % 2 ? '#8fb2cc' : '#c3dbea', 0).poly([r[i], r[(i + 1) % 4], V(0, 0.105, 0)]).poly([r[(i + 1) % 4], r[i], V(0, -0.02, 0)]); } b.tint(LEATHER, 0).push(0, 0.03, 0).cyl(0.018, 0.015, 0.014, 10).pop(); }
  return b.geometry();
}
