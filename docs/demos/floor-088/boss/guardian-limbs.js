// ai_assisted: true · ai_role: 雙仁王的四肢與柱棍 · human_curator: "@iotya" · human_reviewed: false
import * as THREE from 'three';
import { chamferBox, lathe, patch, shell, tube, warpGeo } from './geo-kit.js';
import { TONE as T } from './guardian-torso.js';

const SIDES = [['L', -1], ['R', 1]], D = Math.PI / 180;
const bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));

export function buildArms(kit) {
  const { add, studs, rivet } = kit;
  for (const [s, k] of SIDES) {
    const sh = `shoulder${s}`, el = `elbow${s}`, wr = `wrist${s}`, pa = `paul${s}`;
    // 肩甲：罩住木球關節的半球，兩層疊片，邊緣一圈環與鉚釘。
    const cap = shell({ r: [0.42, 0.40, 0.46], a: 180, from: 2, to: 90 }, 16, 5, { thick: 0.05 });
    add(cap, { bone: pa, color: T.steel, at: [k * 0.02, -0.02, 0], rot: [0, 0, -k * 24], frost: 0.95, wear: 0.8 });
    const rim = patch((u, v) => { const a = u * Math.PI * 2, r = 1 + 0.07 * (1 - v); return [-Math.sin(a) * 0.42 * r, -0.13 + 0.15 * v, -Math.cos(a) * 0.46 * r]; }, 16, 1, { thick: 0.04 });
    add(rim, { bone: pa, color: T.deep, at: [k * 0.02, -0.02, 0], rot: [0, 0, -k * 24], wear: 0.9 });
    studs(rim, [[0.0, 0.5, 13 / 14, 0.5, 14]], { bone: pa, at: [k * 0.02, -0.02, 0], rot: [0, 0, -k * 24] });
    add(new THREE.SphereGeometry(0.29, 12, 8), { bone: sh, mat: 'wood', color: T.wood });
    add(new THREE.CylinderGeometry(0.17, 0.15, 1.05, 9), { bone: sh, mat: 'wood', color: T.core, at: [0, -0.62, 0] });
    const biceps = shell({ r: [0.31, 0.53, 0.33], a: 96, from: -74, to: 74, power: 0.8 }, 9, 6, { thick: 0.045 });
    add(biceps, { bone: sh, color: T.steel, at: [0, -0.62, -0.03] });
    studs(biceps, [[0.05, 0.15, 0.05, 0.85, 6], [0.95, 0.15, 0.95, 0.85, 6]], { bone: sh, at: [0, -0.62, -0.03] });
    const triceps = shell({ r: [0.26, 0.46, 0.28], a0: 110, a1: 250, from: -70, to: 74, power: 0.8 }, 7, 5, { thick: 0.045 });
    add(triceps, { bone: sh, color: T.deep, at: [0, -0.60, 0.03] });
    // 臂釧：上臂中段一圈亮環。
    add(new THREE.TorusGeometry(0.325, 0.03, 5, 16), { bone: sh, mat: 'bright', color: T.bright, at: [0, -0.66, -0.01], rot: [90, 0, 0], scale: [1, 1.05, 1.3] });

    add(new THREE.SphereGeometry(0.20, 10, 7), { bone: el, mat: 'wood', color: T.pale });
    add(lathe([[0.0, 0.10], [0.10, 0.085], [0.17, 0.04], [0.20, 0.0], [0.18, -0.03]], 12), { bone: el, color: T.steel, at: [0, 0.02, 0.13], rot: [90, 0, 0], wear: 0.8 });
    // 前臂：比上臂粗，肌肉往外側鼓。
    const fore = lathe([[0.17, -1.06], [0.185, -0.96], [0.235, -0.78], [0.315, -0.52], [0.345, -0.34], [0.30, -0.18], [0.21, -0.08]], 16);
    warpGeo(fore, v => { const b = bump(v.y, -0.38, 0.24); v.x += k * 0.035 * b; v.z *= 1 - 0.08 * b; });
    add(fore, { bone: el, color: T.steel });
    for (const a of [40, 140, 230, 320]) for (let i = 0; i < 6; i++) {
      const y = -0.20 - i * 0.15, r = [0.305, 0.345, 0.325, 0.27, 0.22, 0.187][i], x = Math.cos(a * D), z = Math.sin(a * D);
      rivet(new THREE.Vector3(x * r + k * 0.035 * bump(y, -0.38, 0.24), y, z * r * (1 - 0.08 * bump(y, -0.38, 0.24))), new THREE.Vector3(x, 0, z), { bone: el, r: 0.022 });
    }
    add(new THREE.TorusGeometry(0.205, 0.05, 6, 14), { bone: el, mat: 'bright', color: T.bright, at: [0, -1.03, 0], rot: [90, 0, 0] });

    // 手：掌是倒角塊，四指兩節，拇指在外側（掌心朝 -Z）。
    add(chamferBox(0.42, 0.36, 0.19, 0.05, v => { v.x *= 1 - 0.22 * (v.y + 0.18); v.z -= 0.02 * bump(v.x, k * 0.15, 0.08); }), { bone: wr, color: T.steel, at: [0, -0.20, 0], wear: 0.7 });
    add(chamferBox(0.36, 0.20, 0.05, 0.02), { bone: wr, color: T.deep, at: [0, -0.20, 0.105] });
    for (let f = 0; f < 4; f++) {
      const x = (f - 1.5) * 0.105, len = 1 - Math.abs(f - (k > 0 ? 1.7 : 1.3)) * 0.07;
      add(chamferBox(0.093, 0.20 * len, 0.11, 0.025), { bone: `fingA${s}`, color: T.steel, at: [x, -0.09, 0], wear: 0.7 });
      add(chamferBox(0.085, 0.19 * len, 0.095, 0.025), { bone: `fingB${s}`, color: T.steel, at: [x, -0.08, 0], wear: 0.7 });
      rivet(new THREE.Vector3(x, 0.0, 0.055), new THREE.Vector3(0, 0, 1), { bone: `fingA${s}`, r: 0.026 });
    }
    add(chamferBox(0.115, 0.32, 0.12, 0.03, v => { v.x *= 1 + 0.5 * v.y; }), { bone: `thumb${s}`, color: T.steel, at: [k * 0.02, -0.13, 0], wear: 0.7 });
  }
}

export function buildLegs(kit) {
  const { add, studs, rivet } = kit;
  for (const [s, k] of SIDES) {
    const hip = `hip${s}`, knee = `knee${s}`, an = `ankle${s}`;
    add(new THREE.SphereGeometry(0.30, 10, 7), { bone: hip, mat: 'wood', color: T.wood });
    add(new THREE.CylinderGeometry(0.21, 0.18, 1.2, 9), { bone: hip, mat: 'wood', color: T.core, at: [0, -0.66, 0] });
    const quad = shell({ r: [0.38, 0.66, 0.40], a: 98, from: -72, to: 74, power: 0.75 }, 10, 7, { thick: 0.05 });
    add(quad, { bone: hip, color: T.steel, at: [0, -0.64, -0.03] });
    studs(quad, [[0.05, 0.12, 0.05, 0.88, 8], [0.95, 0.12, 0.95, 0.88, 8]], { bone: hip, at: [0, -0.64, -0.03] });
    add(shell({ r: [0.33, 0.58, 0.34], a0: 112, a1: 248, from: -72, to: 74, power: 0.8 }, 7, 5, { thick: 0.045 }), { bone: hip, color: T.deep, at: [0, -0.62, 0.03] });

    add(new THREE.SphereGeometry(0.235, 10, 7), { bone: knee, mat: 'wood', color: T.pale });
    const cap = lathe([[0.0, 0.17], [0.11, 0.15], [0.20, 0.08], [0.235, 0.0], [0.20, -0.035]], 14);
    add(cap, { bone: knee, color: T.steel, at: [0, 0.03, -0.15], rot: [-90, 0, 0], wear: 0.8 });
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; rivet(new THREE.Vector3(Math.cos(a) * 0.205, 0.03 + Math.sin(a) * 0.205, -0.215), new THREE.Vector3(Math.cos(a) * 0.6, Math.sin(a) * 0.6, -0.8), { bone: knee, r: 0.02 }); }
    // 小腿：腿肚往後鼓，前面一片帶稜的脛甲。
    const shin = lathe([[0.165, -1.20], [0.175, -1.05], [0.215, -0.85], [0.285, -0.58], [0.31, -0.38], [0.265, -0.18], [0.20, -0.08]], 14);
    warpGeo(shin, v => { const b = bump(v.y, -0.42, 0.24); if (v.z > 0) v.z *= 1 + 0.32 * b; });
    add(shin, { bone: knee, color: T.deep });
    const greave = patch((u, v) => {
      const a = (-66 + 132 * u) * D, y = -1.10 + 0.94 * v, r = 0.225 + 0.115 * bump(v, 0.70, 0.36), keel = 0.05 * bump(u, 0.5, 0.12);
      return [-Math.sin(a) * r, y, -Math.cos(a) * (r + 0.03 + keel)];
    }, 8, 6, { thick: 0.045 });
    add(greave, { bone: knee, color: T.steel, wear: 0.8 });
    studs(greave, [[0.07, 0.06, 0.07, 0.94, 7], [0.93, 0.06, 0.93, 0.94, 7]], { bone: knee });
    add(new THREE.TorusGeometry(0.20, 0.048, 6, 14), { bone: knee, mat: 'bright', color: T.bright, at: [0, -1.15, 0], rot: [90, 0, 0] });

    // 腳：前寬後窄的楔塊，五趾分開抓地。骨頭在踝，腳底在下面 0.30 m。
    const foot = chamferBox(0.46, 0.25, 0.80, 0.075, v => {
      const f = (0.40 - v.z) / 0.80;             // 0 是跟，1 是趾根
      v.x *= 0.74 + 0.36 * f;
      if (v.y > 0) v.y += (0.10 - 0.16 * f) * (v.y > 0.09 ? 1 : 0.6);
    });
    add(foot, { bone: an, color: T.steel, at: [0, -0.175, -0.10], wear: 0.7 });
    add(new THREE.SphereGeometry(0.19, 10, 6), { bone: an, color: T.deep, at: [0, -0.02, 0.02], scale: [1, 0.85, 1.1] });
    const toes = [[-0.185, 0.155, 0.27, 0.165], [-0.045, 0.105, 0.25, 0.14], [0.055, 0.10, 0.23, 0.13], [0.15, 0.092, 0.20, 0.12], [0.235, 0.085, 0.17, 0.11]];
    for (const [x, w, len, h] of toes) add(chamferBox(w, h, len, 0.03, v => { if (v.y > 0) v.y -= Math.max(0, -v.z) * 0.18; }), { bone: an, color: T.steel, at: [k * x, -0.30 + h / 2, -0.47 - len / 2 + Math.abs(x) * 0.12], wear: 0.8 });
    for (const q of [-1, 1]) for (let i = 0; i < 6; i++) { const f = i / 5; rivet(new THREE.Vector3(q * (0.172 + 0.075 * f), -0.22, 0.22 - 0.62 * f), new THREE.Vector3(q, 0.15, 0).normalize(), { bone: an, r: 0.02 }); }
  }
}

// 柱棍：從舞台邊緣拔出來的支柱。鋼管一圈圈鉚釘，還卡著三段沒剝乾淨的檜木。握點在原點，棍頭朝 -Z。
export const POLE = Object.freeze({ butt: 1.3, tip: 7.7, radius: 0.225, grip: 0.95 });
export function buildPole(kit) {
  const { add, rivet } = kit, bone = 'pole', mid = (POLE.butt - POLE.tip) / 2, full = POLE.butt + POLE.tip;
  add(new THREE.CylinderGeometry(0.2, 0.2, full, 12, 1), { bone, color: T.deep, at: [0, 0, mid], rot: [90, 0, 0], frost: 0.2 });
  for (const z of [1.18, -0.42, -2.4, -4.2, -6.0, -7.52]) {
    add(new THREE.CylinderGeometry(POLE.radius, POLE.radius, 0.22, 12, 1), { bone, color: T.steel, at: [0, 0, z], rot: [90, 0, 0], frost: 0.2 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; rivet(new THREE.Vector3(Math.cos(a) * POLE.radius, Math.sin(a) * POLE.radius, z), new THREE.Vector3(Math.cos(a), Math.sin(a), 0), { bone, r: 0.032 }); }
  }
  for (const [z, len, seed] of [[-1.55, 0.95, 1], [-3.35, 0.8, 2], [-5.1, 1.0, 3]]) {
    const bark = patch((u, v) => {
      const a = u * Math.PI * 2, jag = Math.sin(u * 37 + seed * 5) * 0.09 + Math.sin(u * 71 + seed) * 0.05, zz = len * (v - 0.5) + (v > 0.5 ? jag : -jag) * Math.abs(v - 0.5) * 2;
      return [Math.cos(a) * 0.275, Math.sin(a) * 0.275, zz];
    }, 14, 2, { thick: 0.05, inner: false });
    add(bark, { bone, mat: 'wood', color: seed % 2 ? T.wood : T.pale, at: [0, 0, z], frost: 0.4, wear: 0 });
    add(new THREE.TorusGeometry(0.29, 0.022, 4, 14), { bone, color: T.deep, at: [0, 0, z] });
  }
}
