// 三名 NPC：程序化人形，依人物檔各做體型、衣著、姿勢與手上的工具。頭會轉向玩家。
// 局部座標：腳底中心為原點，面向 +Z；放進世界時再轉 180 度（本層 yaw 0 面向 −Z）。
import * as THREE from 'three';
import { Batch } from './geo.js';
import { NPC_SPOTS } from '../logic/world-plan.js';
import { wrapAngle } from '../logic/coords.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const DOWN = V(0, -1, 0);

/** 有褶的布：rings 由下往上，fold 是褶深（公尺），n 是褶數。 */
function drape(b, rings, { seg = 32, n = 9, arc = null } = {}) {
  const pos = [], idx = [], full = !arc, cols = full ? seg : seg + 1;
  for (const r of rings) for (let i = 0; i < cols; i++) {
    const a = full ? i / seg * Math.PI * 2 : arc[0] + (arc[1] - arc[0]) * i / seg, f = 1 + (r.fold ?? 0) * Math.cos(a * n + (r.phase ?? 0));
    pos.push((r.x ?? 0) + Math.sin(a) * r.rx * f, r.y, (r.z ?? 0) + Math.cos(a) * r.rz * f);
  }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * cols + i, c = j * cols + (i + 1) % cols, d = a + cols, e = c + cols;
    idx.push(a, c, e, a, e, d);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  b.add(g); return b;
}

/** 手：掌、拇指與指頭（各兩節）。side 1 為左手。fingers 可少於四根。 */
export function hand(b, skin, side, { curl = 0.6, fingers = 4 } = {}) {
  b.tint(skin, 0.02).push(0, -0.045, 0).loft([{ y: -0.045, rx: 0.036, rz: 0.015, pow: 3 }, { y: -0.01, rx: 0.04, rz: 0.018, pow: 3 }, { y: 0.03, rx: 0.031, rz: 0.018 }, { y: 0.05, rx: 0.025, rz: 0.02 }], 10).pop();
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.019 * -side, L = [0.062, 0.07, 0.066, 0.052][i], cut = i >= fingers;
    const p0 = V(x, -0.088, 0), k = cut ? 0.25 : 1, p1 = V(x, -0.088 - L * 0.5 * k * Math.cos(curl), L * 0.5 * k * Math.sin(curl)), p2 = V(x, p1.y - L * 0.5 * Math.cos(curl * 2.1), p1.z + L * 0.5 * Math.sin(curl * 2.1));
    b.tube(cut ? [p0, p1] : [p0, p1, p2], (t) => 0.0092 - t * 0.002, 6);
    b.push(cut ? p1.x : p2.x, cut ? p1.y : p2.y, cut ? p1.z : p2.z).box(0.015, 0.012, 0.014, 0.005).pop();
  }
  b.tube([V(side * 0.03, -0.03, 0.004), V(side * 0.05, -0.062, 0.018), V(side * 0.044, -0.09, 0.034)], (t) => 0.0115 - t * 0.003, 6);
}

function headGeometry(o) {
  const b = new Batch(o.seed);
  // 頭部原點在頸根，往上約 0.32 m
  b.tint(o.skin, 0.01).loft([{ y: -0.03, rx: 0.052, rz: 0.055 }, { y: 0.06, rx: 0.05, rz: 0.055, z: 0.004 }], 14, false, false);
  b.loft([
    { y: 0.052, rx: 0.02, rz: 0.03, z: 0.05 }, { y: 0.06, rx: 0.043 * o.jaw, rz: 0.056, z: 0.03 }, { y: 0.085, rx: 0.058 * o.jaw, rz: 0.078, z: 0.018 }, { y: 0.12, rx: 0.067 * o.jaw, rz: 0.09, z: 0.01 },
    { y: 0.16, rx: 0.073, rz: 0.094, z: 0.006 }, { y: 0.2, rx: 0.075, rz: 0.095, z: 0.002 }, { y: 0.24, rx: 0.072, rz: 0.091 }, { y: 0.275, rx: 0.056, rz: 0.072 }, { y: 0.295, rx: 0.028, rz: 0.038 },
  ], 20);
  // 鼻、眉骨、顴、嘴、耳
  b.push(0, 0.152, 0.098).loft([{ y: -0.022, rx: 0.015, rz: 0.012 }, { y: -0.012, rx: 0.016, rz: 0.019 }, { y: 0.012, rx: 0.009, rz: 0.012 }, { y: 0.036, rx: 0.007, rz: 0.004 }], 8).pop();
  for (const s of [-1, 1]) {
    b.tint(o.skin, 0.01).push(s * 0.076, 0.155, -0.004, s * 0.3).loft([{ y: -0.028, rx: 0.005, rz: 0.01 }, { y: 0, rx: 0.009, rz: 0.017 }, { y: 0.026, rx: 0.008, rz: 0.017 }, { y: 0.034, rx: 0.003, rz: 0.008 }], 8).pop();
    b.tint('#e9e4da', 0).push(s * 0.03, 0.178, 0.084, s * 0.2).loft([{ y: -0.007, rx: 0.008, rz: 0.005 }, { y: 0, rx: 0.0145, rz: 0.0095 }, { y: 0.0065, rx: 0.009, rz: 0.005 }], 10).pop();
    b.tint(o.iris, 0).push(s * 0.03, 0.178, 0.0905, s * 0.12).loft([{ y: -0.006, rx: 0.003, rz: 0.003 }, { y: 0, rx: 0.0066, rz: 0.0046 }, { y: 0.006, rx: 0.003, rz: 0.003 }], 8).pop();
    b.tint(o.skin, 0).push(s * 0.03, 0.1865, 0.0865, s * 0.2).box(0.031, 0.006, 0.016, 0.002).pop();
    b.tint(o.brow, 0).push(s * 0.031, 0.2, 0.0905, s * 0.24, 0, s * o.browTilt).box(0.036, o.browThick, 0.01, 0.002).pop();
  }
  b.tint(o.lip, 0).push(0, 0.108, 0.0955).box(0.036, 0.0052, 0.008, 0.002).pop().push(0, 0.1015, 0.0945).box(0.028, 0.006, 0.009, 0.0025).pop();
  o.hair(b);
  return b.geometry();
}

/** 髮絲：從 a 到 b 的扁管一束一束排開。 */
function strands(b, color, list, r = 0.011) { for (const pts of list) b.tint(color, 0.12).tube(pts.map((p) => V(...p)), (t) => r * (1 - t * 0.55), 5); }
const cap = (b, color, y0, k = 1.07) => b.tint(color, 0.03).loft([{ y: y0, rx: 0.076 * k, rz: 0.088 * k, z: -0.014 }, { y: 0.21, rx: 0.077 * k, rz: 0.092 * k, z: -0.01 }, { y: 0.25, rx: 0.073 * k, rz: 0.09 * k, z: -0.004 }, { y: 0.286, rx: 0.055 * k, rz: 0.072 * k }, { y: 0.31, rx: 0.024 * k, rz: 0.034 * k }], 20, true, false);

const SPECS = {
  soji: {
    scale: 0.93, wide: 1.2, lean: 0.24, shoulderDrop: -0.035, seed: 21, reach: 1,
    head: {
      seed: 1, skin: '#b98a68', jaw: 1.12, iris: '#2a211b', brow: '#8d8a84', browThick: 0.011, browTilt: -0.12, lip: '#8f5f4c',
      hair(b) {
        cap(b, '#8e8b86', 0.15); // 花白短髮
        b.tint('#c9c4b4', 0.02).loft([{ y: 0.212, rx: 0.084, rz: 0.101, z: -0.004 }, { y: 0.236, rx: 0.083, rz: 0.1, z: -0.004 }, { y: 0.25, rx: 0.079, rz: 0.096, z: -0.003 }], 20, false, false);   // 纏頭布
        b.push(0.02, 0.232, -0.108, 0, 0.3).box(0.05, 0.03, 0.025, 0.01).pop(); b.tube([V(0.02, 0.23, -0.11), V(0.05, 0.19, -0.125), V(0.055, 0.14, -0.12)], 0.009, 5);
        for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.2; b.tint('#a5a29b', 0.1).tube([V(Math.sin(a) * 0.058, 0.082, 0.02 + Math.cos(a) * 0.072), V(Math.sin(a) * 0.05, 0.045, 0.024 + Math.cos(a) * 0.07)], (t) => 0.012 - t * 0.008, 5); }   // 短鬚
        b.tint('#c9a56a', 0).tube([V(0.082, 0.17, 0.05), V(0.086, 0.178, -0.09)], 0.004, 5);   // 耳後的竹籤
      },
    },
    body(b) {
      const cloth = '#3c4a58', dark = '#2b333d', apron = '#6b563d';
      for (const s of [-1, 1]) {
        drape(b.tint(dark, 0.04), [{ y: 0.1, rx: 0.056, rz: 0.062, x: s * 0.13, z: 0.01 }, { y: 0.3, rx: 0.066, rz: 0.074, x: s * 0.13, z: 0.012, fold: 0.03 }, { y: 0.5, rx: 0.076, rz: 0.084, x: s * 0.125, z: 0.03, fold: 0.04 }, { y: 0.74, rx: 0.098, rz: 0.104, x: s * 0.105, z: 0.012, fold: 0.03 }, { y: 0.95, rx: 0.12, rz: 0.12, x: s * 0.07, z: -0.01 }], { seg: 16, n: 5 });
        for (let k = 0; k < 5; k++) b.tint('#8b7c62', 0.05).push(s * 0.13, 0.14 + k * 0.05, 0.01).loft([{ y: -0.022, rx: 0.062, rz: 0.068 }, { y: 0.022, rx: 0.064, rz: 0.07 }], 12, false, false).pop();   // 綁腿
        foot(b, s * 0.135, '#4a3a2a');
      }
      drape(b.tint(cloth, 0.03), [{ y: 0.76, rx: 0.2, rz: 0.165, fold: 0.05 }, { y: 0.9, rx: 0.19, rz: 0.158, fold: 0.03 }, { y: 1.0, rx: 0.182, rz: 0.15 }, { y: 1.14, rx: 0.2, rz: 0.152 }, { y: 1.28, rx: 0.215, rz: 0.148 }, { y: 1.38, rx: 0.19, rz: 0.12 }, { y: 1.44, rx: 0.1, rz: 0.085 }, { y: 1.47, rx: 0.06, rz: 0.06 }], { seg: 28, n: 8 });
      collar(b, '#d8d2c2', 0.15);
      drape(b.tint(apron, 0.03), [{ y: 0.42, rx: 0.225, rz: 0.205, fold: 0.03 }, { y: 0.7, rx: 0.212, rz: 0.19, fold: 0.025 }, { y: 0.98, rx: 0.194, rz: 0.166 }, { y: 1.2, rx: 0.13, rz: 0.166 }], { seg: 14, n: 6, arc: [-1.15, 1.15] });
      b.tint('#4d3d2b', 0).loft([{ y: 0.97, rx: 0.196, rz: 0.166 }, { y: 1.01, rx: 0.197, rz: 0.166 }], 20, false, false);
      b.tint('#5d4a34', 0).push(0.06, 0.8, 0.19, 0.3).box(0.15, 0.12, 0.02, 0.01).pop();   // 口袋與裡頭的調音鍵、木片
      b.tint('#5b6470', 0).push(0.04, 0.9, 0.2, 0.3).box(0.014, 0.13, 0.014, 0.003).pop().push(0.04, 0.965, 0.2, 0.3).box(0.08, 0.015, 0.015, 0.004).pop();
      for (let k = 0; k < 3; k++) b.tint('#d9b37a', 0.1).push(0.09 + k * 0.02, 0.885, 0.187 - k * 0.006, 0.3, 0, k * 0.12 - 0.1).box(0.03, 0.09, 0.006, 0.001).pop();
    },
    sleeve: '#3c4a58', cuff: 0.066, skin: '#b98a68', leftFingers: 2,
  },
  sumi: {
    scale: 1.03, wide: 0.94, lean: 0.02, shoulderDrop: 0, seed: 22, reach: 1.1, tilt: -0.16,
    head: {
      seed: 2, skin: '#d9b08f', jaw: 0.9, iris: '#33261c', brow: '#2a211d', browThick: 0.007, browTilt: 0.06, lip: '#a8665a',
      hair(b) {
        cap(b, '#241d1b', 0.165);
        const bangs = []; for (let i = 0; i < 9; i++) { const x = (i - 4) * 0.0165; bangs.push([[x * 0.6, 0.29, 0.05], [x * 1.05, 0.255, 0.096], [x * 1.2 + 0.004, 0.213 + Math.abs(i - 4) * -0.004, 0.103 - Math.abs(i - 4) * 0.004]]); }
        for (const s of [-1, 1]) for (let k = 0; k < 3; k++) bangs.push([[s * 0.062, 0.26, 0.05 - k * 0.018], [s * 0.084, 0.2, 0.056 - k * 0.02], [s * 0.08, 0.1 - k * 0.012, 0.05 - k * 0.018]]);
        const tail = []; for (let i = 0; i < 11; i++) { const a = i * 0.571, r = 0.014 + (i % 3) * 0.006; tail.push([[Math.sin(a) * r, 0.235 + Math.cos(a) * r, -0.105], [Math.sin(a) * r * 1.5, 0.15, -0.15 + Math.cos(a) * r], [Math.sin(a) * r * 1.8, -0.04, -0.142 + Math.cos(a) * r], [Math.sin(a) * r, -0.22 - (i % 4) * 0.025, -0.12]]); }
        strands(b, '#2a2220', bangs, 0.0105); strands(b, '#2a2220', tail, 0.014);
        for (let k = 0; k < 4; k++) b.tint('#b8955a', 0.06).push(0, 0.222 - k * 0.013, -0.112 - k * 0.006, 0, 0.5).loft([{ y: -0.006, rx: 0.028, rz: 0.028 }, { y: 0.006, rx: 0.028, rz: 0.028 }], 10, false, false).pop();   // 舊吊繩綁髮
        b.tube([V(0.02, 0.2, -0.13), V(0.05, 0.13, -0.15), V(0.046, 0.04, -0.15)], 0.006, 5);
      },
    },
    body(b) {
      const hakama = '#2d3f5c', robe = '#e4dfd2', vest = '#59687f';
      drape(b.tint(hakama, 0.02), [{ y: 0.1, rx: 0.235, rz: 0.185, fold: 0.07 }, { y: 0.35, rx: 0.215, rz: 0.168, fold: 0.06 }, { y: 0.65, rx: 0.186, rz: 0.146, fold: 0.045 }, { y: 0.9, rx: 0.154, rz: 0.122, fold: 0.025 }, { y: 1.03, rx: 0.132, rz: 0.106 }], { seg: 56, n: 14 });
      for (const s of [-1, 1]) foot(b, s * 0.095, '#d9d3c4');
      drape(b.tint(robe, 0.02), [{ y: 0.98, rx: 0.13, rz: 0.102 }, { y: 1.12, rx: 0.142, rz: 0.108 }, { y: 1.26, rx: 0.165, rz: 0.112 }, { y: 1.37, rx: 0.162, rz: 0.1 }, { y: 1.43, rx: 0.09, rz: 0.075 }, { y: 1.475, rx: 0.053, rz: 0.056 }], { seg: 28 });
      collar(b, '#b9423a', 0.108);
      for (const s of [-1, 1]) drape(b.tint(vest, 0.02), [{ y: 0.7, rx: 0.2, rz: 0.17, fold: 0.04 }, { y: 0.95, rx: 0.17, rz: 0.14, fold: 0.03 }, { y: 1.15, rx: 0.16, rz: 0.125 }, { y: 1.33, rx: 0.186, rz: 0.12 }, { y: 1.42, rx: 0.12, rz: 0.09 }], { seg: 14, n: 7, arc: s > 0 ? [0.55, 3.1] : [-3.18, -0.55] });
      b.tint('#22304a', 0).loft([{ y: 0.985, rx: 0.138, rz: 0.112 }, { y: 1.05, rx: 0.139, rz: 0.113 }], 24, false, false);
      b.push(0, 1.015, 0.118).box(0.07, 0.045, 0.02, 0.01).pop(); for (const s of [-1, 1]) b.tube([V(s * 0.015, 1.0, 0.125), V(s * 0.03, 0.86, 0.15), V(s * 0.035, 0.74, 0.165)], 0.011, 5);
    },
    sleeve: '#e4dfd2', cuff: 0.092, skin: '#d9b08f', leftFingers: 4,
  },
  yura: {
    scale: 1.0, wide: 0.92, lean: 0.12, shoulderDrop: 0, seed: 23, reach: 1,
    head: {
      seed: 3, skin: '#cfa27e', jaw: 0.95, iris: '#3b2c1c', brow: '#4a3324', browThick: 0.008, browTilt: -0.05, lip: '#996052',
      hair(b) {
        cap(b, '#4a3324', 0.16);
        const list = []; for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26), x = Math.sin(a) * r * 0.07, z = Math.cos(a) * r * 0.085, k = 1.32; list.push([[x * 0.8, 0.3 - r * r * 0.05, z * 0.8], [x * 1.15, 0.318 - r * r * 0.06, z * 1.12], [x * k + 0.012, 0.285 - r * r * 0.1, z * k + 0.01]]); }
        for (let i = 0; i < 6; i++) list.push([[(i - 2.5) * 0.02, 0.285, 0.066], [(i - 2.2) * 0.022, 0.25, 0.103], [(i - 1.7) * 0.022, 0.214, 0.1]]);
        strands(b, '#54392a', list, 0.0125);
      },
    },
    body(b) {
      const coat = '#5a3d2c', trousers = '#2f2c2b', scarf = '#a5452c';
      for (const s of [-1, 1]) {
        drape(b.tint(trousers, 0.04), [{ y: 0.12, rx: 0.052, rz: 0.058, x: s * 0.1 }, { y: 0.48, rx: 0.062, rz: 0.068, x: s * 0.098, z: 0.012, fold: 0.03 }, { y: 0.75, rx: 0.08, rz: 0.086, x: s * 0.085, fold: 0.03 }, { y: 0.96, rx: 0.095, rz: 0.1, x: s * 0.055 }], { seg: 14, n: 4 });
        b.tint('#3b2a1f', 0.03).push(s * 0.1, 0, 0).loft([{ y: 0.04, rx: 0.056, rz: 0.062 }, { y: 0.24, rx: 0.062, rz: 0.066 }, { y: 0.34, rx: 0.072, rz: 0.076 }, { y: 0.36, rx: 0.068, rz: 0.072 }], 14, false, false).pop(); foot(b, s * 0.105, '#3b2a1f');
      }
      drape(b.tint(coat, 0.02), [{ y: 0.58, rx: 0.2, rz: 0.17, fold: 0.05 }, { y: 0.8, rx: 0.176, rz: 0.146, fold: 0.035 }, { y: 1.0, rx: 0.145, rz: 0.115 }, { y: 1.15, rx: 0.158, rz: 0.116 }, { y: 1.3, rx: 0.178, rz: 0.118 }, { y: 1.385, rx: 0.165, rz: 0.1 }, { y: 1.44, rx: 0.08, rz: 0.075 }], { seg: 30, n: 7 });
      b.tint('#33241b', 0).loft([{ y: 0.98, rx: 0.15, rz: 0.12 }, { y: 1.025, rx: 0.151, rz: 0.121 }], 22, false, false); b.tint('#b98d4c', 0).push(0.02, 1.0, 0.123).box(0.045, 0.045, 0.012, 0.005).pop();
      for (let k = 0; k < 4; k++) b.tint('#b98d4c', 0).push(0.045, 1.08 + k * 0.075, 0.121).cyl(0.009, 0.009, 0.01, 8).pop();
      b.tint(scarf, 0.04); for (let k = 0; k < 3; k++) b.tint(scarf, 0.05).push(0, 1.435 + k * 0.022, 0.004, 0.4 * k, 0.12 * (k - 1)).loft([{ y: -0.018, rx: 0.084 - k * 0.005, rz: 0.088 - k * 0.005 }, { y: 0, rx: 0.096 - k * 0.006, rz: 0.1 - k * 0.006 }, { y: 0.018, rx: 0.084 - k * 0.006, rz: 0.088 - k * 0.006 }], 16, false, false).pop();
      b.push(-0.07, 1.3, 0.118, 0, 0.06, 0.1).box(0.075, 0.25, 0.018, 0.007).pop();
      // 左腰帳本（麻繩穿線）、右腰短劍
      b.tint('#d9cba8', 0).push(0.175, 0.9, 0.05, 1.3, 0, 0.08).box(0.15, 0.2, 0.034, 0.004).pop(); b.tint('#6b3b2a', 0).push(0.194, 0.9, 0.055, 1.3, 0, 0.08).box(0.156, 0.206, 0.006, 0.002).pop();
      b.tint('#b8955a', 0).tube([V(0.17, 1.0, 0.03), V(0.2, 0.96, 0.02), V(0.2, 0.84, 0.0)], 0.005, 5);
      b.tint('#2a2420', 0).push(-0.185, 0.84, -0.03, 0, 0.35, -0.1).box(0.026, 0.42, 0.045, 0.01).pop(); b.tint('#8f9aa8', 0).push(-0.17, 1.05, 0.045, 0, 0.35, -0.1).box(0.034, 0.018, 0.09, 0.005).pop(); b.tint('#54443a', 0.03).push(-0.166, 1.12, 0.07, 0, 0.35, -0.1).cyl(0.014, 0.015, 0.13, 8).pop();
    },
    sleeve: '#5a3d2c', cuff: 0.054, skin: '#cfa27e', leftFingers: 4,
  },
};
function foot(b, x, color) {
  b.tint(color, 0.04).push(x, 0.05, 0.05, Math.sign(x) * 0.16).loft([{ y: -0.05, rx: 0.046, rz: 0.125, pow: 2.6 }, { y: -0.03, rx: 0.05, rz: 0.13, pow: 2.6 }, { y: 0.012, rx: 0.045, rz: 0.1, z: -0.018 }, { y: 0.06, rx: 0.044, rz: 0.055, z: -0.05 }], 14).pop();
  b.tint('#6e5a3c', 0.05).push(x, 0.007, 0.05, Math.sign(x) * 0.16).box(0.105, 0.014, 0.275, 0.006).pop();
}
function collar(b, color, z) {
  for (const s of [1, -1]) b.tint(color, 0).tube([V(-s * 0.05, 1.475, -0.02), V(-s * 0.062, 1.44, z * 0.5), V(-s * 0.034, 1.33, z * 1.04), V(s > 0 ? 0.03 : 0.012, s > 0 ? 1.13 : 1.24, z * 1.06)], 0.013, 5);
}

const UP_LEN = 0.275, LOW_LEN = 0.25;
function armParts(o, side) {
  const u = new Batch(o.seed + 5), f = new Batch(o.seed + 6), w = o.cuff;
  u.tint(o.sleeve, 0.02).loft([{ y: -UP_LEN - 0.02, rx: 0.05 + w * 0.12, rz: 0.054 + w * 0.12 }, { y: -0.15, rx: 0.056, rz: 0.06 }, { y: -0.03, rx: 0.066, rz: 0.07 }, { y: 0.035, rx: 0.05, rz: 0.055 }, { y: 0.055, rx: 0.02, rz: 0.024 }], 14);
  f.tint(o.sleeve, 0.02).loft([{ y: -LOW_LEN * 0.62, rx: w, rz: w * 1.16, z: -w * 0.3 }, { y: -LOW_LEN * 0.3, rx: 0.045 + w * 0.3, rz: 0.05 + w * 0.36, z: -w * 0.12 }, { y: 0.02, rx: 0.051 + w * 0.1, rz: 0.055 + w * 0.1 }, { y: 0.04, rx: 0.03, rz: 0.03 }], 14, true, false);
  f.tint(o.skin, 0.02).loft([{ y: -LOW_LEN, rx: 0.026, rz: 0.021 }, { y: -LOW_LEN * 0.55, rx: 0.035, rz: 0.033 }, { y: -0.04, rx: 0.038, rz: 0.038 }], 10);
  f.push(0, -LOW_LEN + 0.004, 0); hand(f, o.skin, side, { curl: 0.75, fingers: side > 0 ? o.leftFingers : 4 }); f.pop();
  return [u.geometry(), f.geometry()];
}

function person(key, mats) {
  const o = SPECS[key], root = new THREE.Group(), body = new THREE.Group(), torso = new THREE.Group(), mesh = (g, n) => { const m = new THREE.Mesh(g, mats.cloth); m.castShadow = m.receiveShadow = true; m.name = `npc:${key}:${n}`; return m; };
  const b = new Batch(o.seed); o.body(b);
  const bodyMesh = mesh(b.geometry(), 'body'); bodyMesh.scale.set(o.wide, 1, o.wide);
  const head = new THREE.Group(); head.add(mesh(headGeometry(o.head), 'head')); head.position.set(0, 1.45, 0.005);
  torso.add(bodyMesh, head);
  const arms = [1, -1].map((side) => {
    const [ug, fg] = armParts(o, side), up = mesh(ug, 'arm'), low = mesh(fg, 'forearm'), s = V(side * 0.185 * o.wide, 1.375 + (side < 0 ? o.shoulderDrop : 0), 0), L1 = UP_LEN * o.reach, L2 = (LOW_LEN + 0.07) * o.reach;
    up.scale.y = low.scale.y = o.reach; up.position.copy(s); torso.add(up, low);
    const d = V(0, 0, 0), e = V(0, 0, 0), pole = V(side * 0.6, -1, -0.45), q = V(0, 0, 0);
    /** 兩節反解：手掌到 target（torso 座標）。 */
    const reach = (t) => {
      d.copy(t).sub(s); const len = Math.min(d.length(), L1 + L2 - 0.005); d.normalize();
      const a = (L1 * L1 - L2 * L2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
      q.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); e.copy(s).addScaledVector(d, a).addScaledVector(q, h);
      up.quaternion.setFromUnitVectors(DOWN, q.copy(e).sub(s).normalize());
      low.position.copy(e); low.quaternion.setFromUnitVectors(DOWN, q.copy(s).addScaledVector(d, len).sub(e).normalize());
    };
    return { side, up, low, reach };
  });
  body.add(torso); root.add(body); root.scale.setScalar(o.scale); root.name = `npc:${key}`;
  return { key, o, root, body, torso, head, arms, look: { yaw: 0, pitch: 0 }, t: o.seed };
}

/** 手上的工具：刨子、筆。掛在 torso 座標，跟著手走。 */
function props(mats) {
  const plane = new Batch(31); plane.tint('#a5744a', 0.02).box(0.075, 0.05, 0.27, 0.01).tint('#c7d1db', 0).push(0, 0.035, -0.02, 0, -0.75).box(0.05, 0.1, 0.006, 0.001).pop();
  const brush = new Batch(32); brush.tint('#b8955a', 0).push(0, 0.05, 0).cyl(0.005, 0.005, 0.17, 7).pop().tint('#17130f', 0).push(0, -0.045, 0).cyl(0.006, 0.001, 0.03, 7).pop();
  const m = (b, n) => { const x = new THREE.Mesh(b.geometry(), mats.cloth); x.castShadow = true; x.name = n; return x; };
  return { plane: m(plane, 'npc:plane'), brush: m(brush, 'npc:brush') };
}

export function createNpcs(ctx, plan, mats) {
  const group = new THREE.Group(); group.name = 'npcs';
  const people = Object.entries(NPC_SPOTS).map(([key, spot]) => {
    const p = person(key, mats), [x, y, z] = spot.pos;
    p.x = x; p.y = z; p.z = -y; p.yaw = spot.yaw; p.root.position.set(p.x, p.y, p.z); p.root.rotation.y = spot.yaw + Math.PI; group.add(p.root);
    return p;
  });
  const by = Object.fromEntries(people.map((p) => [p.key, p])), tools = props(mats), a = V(0, 0, 0), c = V(0, 0, 0);
  by.soji.torso.add(tools.plane); by.yura.torso.add(tools.brush);
  let talking = null, pull = 0;

  const pose = {
    soji(p, t) {   // 刨板：推出去、拖回來；談話時停手
      p.work = (p.work ?? 1) + ((talking === 'soji' ? 0 : 1) - (p.work ?? 1)) * 0.08;
      const k = (Math.sin(t * 1.9) * 0.5 + 0.5) * p.work + 0.35 * (1 - p.work), zz = 0.3 + k * 0.26;
      p.torso.rotation.x = p.o.lean + k * 0.1; p.torso.position.z = -0.1;
      const hy = 0.98 - (zz - 0.3) * 0.02;
      p.arms[0].reach(a.set(0.05, hy, zz + 0.07)); p.arms[1].reach(c.set(-0.05, hy + 0.015, zz - 0.06));
      tools.plane.position.set(0, hy - 0.05, zz); tools.plane.rotation.x = -p.torso.rotation.x;
    },
    sumi(p, t) {   // 右手搭著撞木繩，左手扳指數數；鐘前兩數往後拉
      p.torso.rotation.x = p.o.lean - pull * 0.12; p.torso.rotation.y = -0.1 + pull * 0.2;
      p.arms[1].reach(a.set(-0.24 - pull * 0.05, 1.32 - pull * 0.12, 0.26 - pull * 0.2));
      p.arms[0].reach(c.set(0.17, 1.12 + Math.max(0, Math.sin(t * Math.PI * 2)) * 0.03 + pull * 0.1, 0.27));
    },
    yura(p, t) {   // 左手按帳本，右手寫字；偶爾停筆
      const w = Math.max(0, Math.sin(t * 0.35)) > 0.25 && talking !== 'yura' ? 1 : 0; p.w = (p.w ?? 0) + (w - (p.w ?? 0)) * 0.06;
      p.torso.rotation.x = p.o.lean + 0.12 * p.w;
      p.arms[0].reach(a.set(0.16, 1.0, 0.36));
      p.arms[1].reach(c.set(-0.12 + Math.sin(t * 5.2) * 0.022 * p.w, 1.03 + 0.16 * (1 - p.w) + Math.abs(Math.sin(t * 7)) * 0.012 * p.w, 0.38 - 0.05 * (1 - p.w)));
      tools.brush.position.copy(c).add(a.set(0.02, -0.02, 0.05)); tools.brush.rotation.set(0.35, 0, 0.12);
    },
  };
  return {
    group, people, by,
    setTalking(id) { talking = id; },
    setPull(k) { pull = k; },
    update(dt, state) {
      for (const p of people) {
        const dx = state.player.x - p.x, dz = state.player.z - p.z, d = Math.hypot(dx, dz);
        p.root.visible = d < 70; if (!p.root.visible) continue;
        p.t += dt; pose[p.key](p, p.t);
        const breath = Math.sin(p.t * 1.5) * 0.5; p.torso.position.y = breath * 0.004; p.torso.rotation.z = Math.sin(p.t * 0.6) * 0.008;
        // 頭：6 m 內轉向玩家，超出頸部可轉的範圍就只轉到底
        const near = d < 6.5 || talking === p.key, want = near ? wrapAngle(Math.atan2(-dx, -dz) - p.yaw) : 0, ok = Math.abs(want) < 1.9;
        const yaw = near && ok ? Math.max(-1.15, Math.min(1.15, want)) : 0, pitch = near && ok ? Math.max(-0.4, Math.min(0.5, Math.atan2(p.y + 1.55 * p.o.scale - (state.player.y + 1.55), Math.max(0.6, d)))) : p.key === 'sumi' ? 0 : 0.3, k = 1 - Math.exp(-dt * 4.5);
        p.look.yaw += (yaw - p.look.yaw) * k; p.look.pitch += (pitch - p.look.pitch) * k;
        p.head.rotation.set(p.look.pitch - p.torso.rotation.x * 0.85, p.look.yaw - p.torso.rotation.y, p.o.tilt ?? 0, 'YXZ');
      }
    },
  };
}
