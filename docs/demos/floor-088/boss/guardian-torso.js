// ai_assisted: true · ai_role: 雙仁王的頭、軀幹、腰繩、裳與風帶 · human_curator: "@iotya" · human_reviewed: false
// 每個部件都有它要說的事：眉說怒、下顎與鋼扣說開閉、喉片說要吼了、胸腔木骨說弱點、釘與楔說這是木匠做的東西。
import { chamferBox, lathe, patch, shell, tube, warpGeo } from './geo-kit.js';
import { SKIRT_COUNT, WAIST, skirtAngle } from './guardian-skeleton.js';
import * as THREE from 'three';

export const TONE = Object.freeze({
  steel: '#465160', deep: '#333C48', bright: '#C7D1DB', wood: '#A9865A', pale: '#C79D66', core: '#5b4530', rope: '#B8955A', ropeDark: '#8d6d3c', dark: '#08090c'
});
const T = TONE, SIDES = [['L', -1], ['R', 1]];
const D = Math.PI / 180, bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));

export function buildHead(kit) {
  const { add, studs, rivet } = kit, bone = 'head';
  // 顱：上半張臉到上唇為止，下面留給下顎。額頭鼓、太陽穴收、顴骨外推。
  const skull = shell({ r: [0.42, 0.40, 0.46], a: 180, from: -26, to: 90 }, 20, 11, { thick: 0 });
  warpGeo(skull, v => {
    const front = Math.max(0, -v.z / 0.46), low = Math.max(0, -v.y / 0.18);
    v.x *= 1 + 0.10 * front * bump(v.y, -0.06, 0.12) - 0.05 * bump(v.y, 0.14, 0.1);
    v.z -= 0.035 * front * bump(v.y, 0.21, 0.1) - 0.03 * low * front;
  });
  add(skull, { bone, color: T.steel, at: [0, 0.34, -0.02], frost: 0.7 });
  add(new THREE.CircleGeometry(0.40, 16), { bone, mat: 'wood', color: T.dark, at: [0, 0.175, -0.02], rot: [90, 0, 0], scale: [0.95, 1.05, 1], frost: 0 });
  add(new THREE.CylinderGeometry(0.30, 0.24, 0.34, 12, 1, true), { bone, mat: 'wood', color: T.dark, at: [0, 0.02, 0.04], frost: 0 });
  // 從額頭到後頸一道加強條，左右各一道繞耳，頭盔的接縫。
  const strap = patch((u, v) => { const a = (-42 + u * 190) * D; return [(v - 0.5) * 0.11, 0.34 + Math.cos(a) * 0.415, -0.02 - Math.sin(-a + Math.PI) * -0.475]; }, 14, 1, { thick: 0.03 });
  add(strap, { bone, color: T.deep, frost: 0.7 });
  // 錣：護後頸的一片，從左耳後繞到右耳後，下緣外翻。
  const nape = patch((u, v) => { const a = (98 + 164 * u) * D, r = 1 + 0.16 * (1 - v) ** 2; return [-Math.sin(a) * 0.41 * r, -0.10 + 0.30 * v, -0.02 - Math.cos(a) * 0.455 * r]; }, 12, 3, { thick: 0.04 });
  add(nape, { bone, color: T.deep, wear: 0.8 });
  studs(nape, [[0.05, 0.12, 0.95, 0.12, 11]], { bone, r: 0.02 });
  // 眉：眉心壓低、眉尾揚起的倒八字，往前挑出臉面，低角度的光會在眼窩投下影子。
  for (const [, k] of SIDES) {
    add(chamferBox(0.33, 0.115, 0.17, 0.03, v => { const o = (v.x * k + 0.165) / 0.33; v.y *= 1.25 - 0.5 * o; v.z += o * o * 0.13; v.y += o * o * 0.05; }), { bone, color: T.steel, at: [k * 0.165, 0.40, -0.445], rot: [8, 0, k * 27], wear: 0.7 });
    add(new THREE.SphereGeometry(0.105, 10, 6), { bone, mat: 'wood', color: T.dark, at: [k * 0.165, 0.315, -0.395], scale: [1.15, 0.75, 0.55], frost: 0 });
    add(new THREE.SphereGeometry(0.052, 9, 6), { bone, mat: 'bright', color: T.bright, at: [k * 0.158, 0.318, -0.438], frost: 0 });
    add(new THREE.SphereGeometry(0.13, 9, 6), { bone, color: T.steel, at: [k * 0.235, 0.215, -0.345], scale: [1.05, 0.62, 0.72], frost: 0.4 });
    // 下眼瞼與法令的刻痕：一道彎條，從鼻翼拉到顴骨外側。
    add(tube([[k * 0.07, 0.25, -0.49], [k * 0.15, 0.255, -0.485], [k * 0.27, 0.30, -0.43]], 0.018, 6, 4), { bone, color: T.steel, wear: 0.6 });
    add(tube([[k * 0.09, 0.225, -0.50], [k * 0.17, 0.185, -0.46], [k * 0.21, 0.13, -0.40]], 0.022, 6, 4), { bone, color: T.steel });
    // 耳：拉長的半環加長耳垂。
    add(new THREE.TorusGeometry(0.095, 0.03, 6, 10, Math.PI * 1.3), { bone, color: T.steel, at: [k * 0.44, 0.33, 0.05], rot: [0, 90, k > 0 ? -30 : -30], scale: [1, 1.5, 1.2] });
    add(new THREE.SphereGeometry(0.05, 7, 5), { bone, color: T.steel, at: [k * 0.435, 0.135, 0.03], scale: [0.7, 1.7, 0.9] });
    // 鼻翼與鼻孔縫（閉口時白霧從這裡出來）。
    add(new THREE.SphereGeometry(0.052, 7, 5), { bone, color: T.steel, at: [k * 0.062, 0.232, -0.515], scale: [1, 0.8, 0.9] });
    add(new THREE.BoxGeometry(0.03, 0.012, 0.05), { bone, mat: 'wood', color: T.dark, at: [k * 0.055, 0.196, -0.525], rot: [0, k * 18, 0], frost: 0 });
  }
  add(chamferBox(0.15, 0.20, 0.17, 0.03, v => { const u = (v.y + 0.1) / 0.2; v.x *= 1.05 - 0.5 * u; v.z = v.z * (1 - 0.45 * u) + 0.05 * u; }), { bone, color: T.steel, at: [0, 0.285, -0.50], wear: 0.6 });
  add(chamferBox(0.09, 0.07, 0.08, 0.02), { bone, color: T.steel, at: [0, 0.405, -0.485], rot: [0, 0, 45] });
  // 上唇與上排齒。
  add(tube([-60, -30, 0, 30, 60].map(a => [Math.sin(a * D) * 0.335, 0.165 - 0.012 * Math.cos(a * 3 * D), -0.02 - Math.cos(a * D) * 0.44]), 0.028, 10, 5), { bone, color: T.steel, wear: 0.7 });
  for (let i = 0; i < 8; i++) {
    const a = (i - 3.5) * 12 * D, fang = i === 1 || i === 6;
    add(chamferBox(0.066, fang ? 0.115 : 0.08, 0.04, 0.012), { bone, mat: 'bright', color: '#d9dee2', at: [Math.sin(a) * 0.325, fang ? 0.105 : 0.12, -0.02 - Math.cos(a) * 0.42], rot: [0, -a / D, 0], frost: 0 });
  }
  // 髻：根部一圈鉚釘。
  add(lathe([[0.15, -0.03], [0.145, 0.03], [0.095, 0.045], [0.085, 0.09], [0.115, 0.11]], 12), { bone, color: T.deep, at: [0, 0.70, 0.02] });
  add(new THREE.SphereGeometry(0.115, 12, 7), { bone, color: T.steel, at: [0, 0.777, 0.02], scale: [1.05, 0.82, 1.05], frost: 0.9 });
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; rivet(new THREE.Vector3(Math.cos(a) * 0.152, 0.70, 0.02 + Math.sin(a) * 0.152), new THREE.Vector3(Math.cos(a), 0.3, Math.sin(a)).normalize(), { bone, r: 0.018 }); }
  studs(strap, [[0.04, 0.5, 0.96, 0.5, 14]], { bone, r: 0.02 });
  for (const [, k] of SIDES) for (let i = 0; i < 7; i++) { const a = (62 + i * 17) * D; rivet(new THREE.Vector3(k * Math.sin(a) * 0.425, 0.42, -0.02 - Math.cos(a) * 0.455), new THREE.Vector3(k * Math.sin(a), 0.2, -Math.cos(a)).normalize(), { bone, r: 0.02 }); }

  // 喉部鋼片：七片一列，口一張開就看得到，吸氣時發抖。
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.052;
    add(chamferBox(0.03, 0.17 - Math.abs(i - 3) * 0.012, 0.012, 0.003), { bone: 'reed', mat: 'bright', color: T.bright, at: [x, 0.02, -0.10 + Math.abs(i - 3) * 0.018], rot: [-14, 0, 0], frost: 0 });
  }

  // 下顎：半圈弧板加一塊往前頂的下巴。
  const jaw = patch((u, v) => {
    const a = (-108 + 216 * u) * D, y = -0.02 - 0.27 * v, front = Math.max(0, Math.cos(a));
    const r = 1 - 0.42 * v ** 2.2, chin = 0.045 * bump(v, 0.62, 0.22) * front ** 3;
    return [Math.sin(-a) * 0.415 * r, y - 0.05 * front * v, -0.04 - Math.cos(a) * (0.45 * r + chin)];
  }, 16, 5, { thick: 0.05, inner: true });
  add(jaw, { bone: 'jaw', color: T.steel, wear: 0.7, frost: 0.3 });
  add(shell({ r: [0.24, 0.06, 0.27], a: 180, from: -90, to: 0 }, 12, 2, { thick: 0 }), { bone: 'jaw', color: T.deep, at: [0, -0.285, -0.07], rot: [-8, 0, 0], frost: 0 });
  add(new THREE.SphereGeometry(0.13, 10, 6), { bone: 'jaw', color: T.steel, at: [0, -0.235, -0.42], scale: [1.15, 0.62, 0.6], frost: 0.3 });
  add(new THREE.CircleGeometry(0.33, 14), { bone: 'jaw', mat: 'wood', color: '#1a1210', at: [0, -0.15, -0.08], rot: [-90, 0, 0], scale: [1, 1.05, 1], frost: 0 });
  for (let i = 0; i < 6; i++) { const a = (i - 2.5) * 13 * D; add(chamferBox(0.06, 0.07, 0.038, 0.012), { bone: 'jaw', mat: 'bright', color: '#d9dee2', at: [Math.sin(a) * 0.335, 0.0, -0.045 - Math.cos(a) * 0.375], rot: [0, -a / D, 0], frost: 0 }); }
  studs(jaw, [[0.04, 0.16, 0.96, 0.16, 15], [0.12, 0.86, 0.88, 0.86, 9]], { bone: 'jaw', r: 0.018 });

  // 下顎鋼扣：閉口時直立跨過嘴角，開口時往後倒平。它是唯一可靠的開閉訊號，所以做大、磨亮、不結霜。
  for (const [s, k] of SIDES) {
    const b = `clasp${s}`;
    add(chamferBox(0.055, 0.36, 0.06, 0.016), { bone: b, mat: 'bright', color: '#e4ebf1', at: [k * 0.035, -0.17, 0], frost: 0 });
    add(chamferBox(0.085, 0.06, 0.13, 0.018), { bone: b, mat: 'bright', color: '#e4ebf1', at: [k * 0.02, -0.345, -0.03], frost: 0 });
    add(new THREE.CylinderGeometry(0.06, 0.06, 0.07, 10), { bone: b, mat: 'bright', color: T.bright, at: [k * 0.02, 0, 0], rot: [0, 0, 90], frost: 0 });
  }
}

export function buildTorso(kit) {
  const { add, studs, rivet } = kit;
  // 頸：鋼領加三根 V 形木條。
  add(lathe([[0.40, -0.16], [0.35, -0.10], [0.29, 0.05], [0.275, 0.20], [0.29, 0.30]], 16), { bone: 'neck', color: T.deep });
  for (const x of [-1, 0, 1]) add(tube([[x * 0.06, -0.12, -0.40], [x * 0.13, 0.08, -0.315], [x * 0.21, 0.28, -0.24]], 0.042, 5, 6), { bone: 'neck', mat: 'wood', color: T.pale });
  for (const [, k] of SIDES) add(tube([[k * 0.28, 0.30, 0.02], [k * 0.33, 0.05, 0.0], [k * 0.44, -0.10, -0.03]], 0.055, 5, 6), { bone: 'neck', color: T.steel });

  // 胸腔：中空的暗處，外面是木肋。胸甲闔上時只從中縫看得到一線木頭。
  add(shell({ r: [0.74, 0.60, 0.44], a: 180, from: -90, to: 90, power: 0.7 }, 14, 6, { thick: 0 }), { bone: 'spine2', mat: 'wood', color: '#1d1510', at: [0, 0.36, 0.0], frost: 0 });
  for (const [s, k] of SIDES) for (let i = 0; i < 6; i++) {
    const w = 0.80 - Math.abs(i - 3) * 0.035 - (i === 0 ? 0.06 : 0), rib = patch((u, v) => {
      const a = (8 + 158 * u) * D, y = (v - 0.5) * 0.085 - 0.10 * Math.sin(u * Math.PI / 2);
      return [k * (Math.sin(a) * w - 0.06), y, -0.42 + Math.cos(a) * 0.50 + 0.0];
    }, 9, 1, { thick: 0.05, flip: k > 0 });
    add(rib, { bone: `rib${s}${i}`, mat: 'wood', color: i % 2 ? T.wood : T.pale, frost: 0.2, wear: 0.15 });
  }
  add(chamferBox(0.11, 0.86, 0.09, 0.02), { bone: 'spine2', mat: 'wood', color: T.wood, at: [0, 0.32, -0.46], frost: 0.2 });

  for (const [s, k] of SIDES) {
    // 胸甲：壓扁的胸大肌，下緣收成一道銳利的陰影線；鉸鏈在外側，吸氣時像兩扇門往外開。
    const pec = patch((u, v) => {
      // 下緣垂、往腋下收；中段鼓、近胸骨處陷下去，兩塊胸肌之間才有一道溝。
      const x = 0.035 + (0.80 + 0.13 * v) * u, cu = Math.sin(Math.PI * (0.16 + 0.74 * u)) ** 0.8, cv = Math.sin(Math.PI * (0.20 + 0.72 * v)) ** 0.75;
      const low = 0.13 * Math.sin(Math.PI * (0.15 + 0.7 * u)) * (1 - v) ** 2, y = 0.02 + 0.73 * v - low + 0.05 * u * (1 - v), z = 0.27 + 0.47 * cu * cv - 0.14 * u ** 3;
      return [k * x, y, -z];
    }, 9, 8, { thick: 0.06, flip: k > 0 });
    add(pec, { bone: `chest${s}`, color: T.steel, at: [-k * 0.95, -0.33, 0.28], wear: 0.7 });
    studs(pec, [[0.10, 0.06, 0.92, 0.06, 9], [0.04, 0.14, 0.04, 0.94, 8], [0.12, 0.95, 0.88, 0.95, 7]], { bone: `chest${s}`, at: [-k * 0.95, -0.33, 0.28] });
    // 側肋的甲片，把胸甲接到背甲。
    const side = patch((u, v) => { const a = (62 + 62 * u) * D, y = -0.06 + 0.60 * v, r = 0.72 + 0.22 * Math.sin(v * Math.PI * 0.62); return [k * Math.sin(a) * r, y, -Math.cos(a) * 0.60]; }, 5, 4, { thick: 0.045, flip: k > 0 });
    add(side, { bone: 'spine2', color: T.deep });
    studs(side, [[0.5, 0.1, 0.5, 0.9, 6]], { bone: 'spine2' });
    // 斜方肌：從頸根斜到肩頭，把頭和肩連成一座山。
    add(shell({ r: [0.62, 0.24, 0.40], a: 180, from: -20, to: 90 }, 12, 4, { thick: 0 }), { bone: 'spine2', color: T.steel, at: [k * 0.56, 0.70, 0.05], rot: [0, 0, -k * 15], frost: 0.8 });
    add(new THREE.CylinderGeometry(0.11, 0.11, 0.5, 8), { bone: 'spine2', mat: 'wood', color: T.wood, at: [k * 0.98, 0.60, 0], rot: [0, 0, 90] });
  }
  // 背甲：一整片大盾，中線起一道稜。
  const back = patch((u, v) => {
    const a = (180 + 74 - 148 * u) * D, y = 0.02 + 0.92 * v, ridge = 0.05 * bump(u, 0.5, 0.09), blade = 0.06 * (bump(u, 0.27, 0.13) + bump(u, 0.73, 0.13)) * bump(v, 0.62, 0.3);
    const r = 0.95 - 0.24 * (1 - v) ** 1.5;
    return [-Math.sin(a) * r, y, -Math.cos(a) * (0.60 * r + ridge + blade)];
  }, 14, 7, { thick: 0.05, flip: true });
  add(back, { bone: 'spine2', color: T.steel, wear: 0.7 });
  studs(back, [[0.05, 0.06, 0.95, 0.06, 13], [0.05, 0.94, 0.95, 0.94, 13], [0.04, 0.2, 0.04, 0.8, 5], [0.96, 0.2, 0.96, 0.8, 5], [0.44, 0.15, 0.44, 0.85, 7], [0.56, 0.15, 0.56, 0.85, 7]], { bone: 'spine2' });

  // 腰：木芯外包三段腹甲，段與段留縫，扭腰時會錯開。背後露出五塊背骨，各穿一根木栓。
  add(lathe([[0.60, -0.25], [0.55, 0.0], [0.52, 0.35], [0.55, 0.75], [0.58, 0.95]], 14), { bone: 'spine1', mat: 'wood', color: T.core, scale: [1, 1, 0.70], frost: 0.1 });
  for (const [bone, y0, h, w] of [['pelvis', 0.22, 0.25, 0.74], ['spine1', 0.29, 0.26, 0.70], ['spine2', -0.25, 0.25, 0.73]]) {
    const abs = patch((u, v) => {
      const a = (-104 + 208 * u) * D, f = 0.13 * (bump(u, 0.415, 0.06) + bump(u, 0.585, 0.06)) * Math.sin(Math.PI * (0.06 + 0.88 * v)) + 0.06 * (bump(u, 0.26, 0.06) + bump(u, 0.74, 0.06));
      const puff = 0.03 * Math.sin(Math.PI * v);
      return [-Math.sin(a) * (w + puff), y0 + h * v - 0.03 * Math.cos(a), -Math.cos(a) * (0.50 + puff + f)];
    }, 18, 3, { thick: 0.04 });
    add(abs, { bone, color: T.steel, wear: 0.7 });
    studs(abs, [[0.03, 0.5, 0.2, 0.5, 3], [0.8, 0.5, 0.97, 0.5, 3]], { bone, r: 0.022 });
  }
  for (let i = 0; i < 5; i++) {
    const bone = i < 1 ? 'pelvis' : i < 4 ? 'spine1' : 'spine2', y = i < 1 ? 0.30 : i < 4 ? 0.09 + i * 0.185 : -0.02;
    add(chamferBox(0.25, 0.145, 0.20, 0.03), { bone, mat: 'wood', color: i % 2 ? T.wood : T.pale, at: [0, y, 0.47], frost: 0.3 });
    add(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 7), { bone, mat: 'wood', color: T.core, at: [0, y, 0.48], rot: [0, 0, 90] });
  }
}

export function buildWaist(kit) {
  const { add, studs } = kit, bone = 'pelvis';
  add(chamferBox(1.0, 0.46, 0.66, 0.08), { bone, mat: 'wood', color: T.wood, at: [0, -0.10, 0] });
  add(chamferBox(0.50, 0.52, 0.52, 0.08), { bone, mat: 'wood', color: T.core, at: [0, -0.52, 0.02] });
  // 腰繩：兩股絞成一圈，前面打結，垂兩條繩穗。這條繩就是最後一擊的獎勵。
  for (const phase of [0, Math.PI]) {
    const pts = Array.from({ length: 54 }, (_, i) => {
      const a = i / 54 * Math.PI * 2, t = a * 9 + phase, r = 0.062;
      return [Math.sin(a) * (0.90 + Math.cos(t) * r), 0.10 + Math.sin(t) * r, -Math.cos(a) * (0.70 + Math.cos(t) * r)];
    });
    add(tube(pts, 0.072, 72, 5, true), { bone, mat: 'wood', color: phase ? T.rope : T.ropeDark, frost: 0.35 });
  }
  add(new THREE.TorusGeometry(0.13, 0.065, 6, 12), { bone, mat: 'wood', color: T.rope, at: [-0.07, 0.10, -0.80], rot: [0, 18, 35], scale: [1.1, 0.75, 1] });
  add(new THREE.TorusGeometry(0.13, 0.065, 6, 12), { bone, mat: 'wood', color: T.ropeDark, at: [0.07, 0.10, -0.81], rot: [0, -18, -35], scale: [1.1, 0.75, 1] });
  add(new THREE.SphereGeometry(0.095, 8, 6), { bone, mat: 'wood', color: T.rope, at: [0, 0.10, -0.86] });
  for (const [s, k] of SIDES) {
    add(tube([[0, 0, 0], [k * 0.05, -0.30, -0.03], [k * 0.06, -0.62, -0.02]], 0.052, 6, 6), { bone: `tassel${s}`, mat: 'wood', color: k > 0 ? T.rope : T.ropeDark });
    add(lathe([[0.02, 0.05], [0.085, 0.0], [0.075, -0.05], [0.125, -0.34], [0.03, -0.32]], 9), { bone: `tassel${s}`, mat: 'wood', color: T.rope, at: [k * 0.06, -0.66, -0.02], frost: 0.4 });
    // 髖：鋼碗護殼，外側打進一支大木楔。不用釘子的地方才用得到它。
    const cup = shell({ r: [0.40, 0.42, 0.44], a0: k > 0 ? -165 : 15, a1: k > 0 ? -15 : 165, from: -55, to: 75 }, 8, 5, { thick: 0.045 });
    add(cup, { bone, color: T.deep, at: [k * 0.56, -0.16, 0] });
    add(chamferBox(0.34, 0.20, 0.17, 0.025, v => { v.y *= 1 + v.x * k * 0.9; }), { bone, mat: 'wood', color: T.pale, at: [k * 1.0, -0.10, 0.0], rot: [0, 0, k * 6], frost: 0.6 });
  }
  // 裳：十片梯形鋼片。前後中央的兩片較長。
  for (let i = 0; i < SKIRT_COUNT; i++) {
    const a = skirtAngle(i), long = 0.98 + 0.10 * Math.abs(Math.cos(a)), yaw = -a / D;
    const plate = patch((u, v) => { const w = 0.40 + 0.20 * (1 - v), x = (0.5 - u) * w; return [x, -long * (1 - v), -0.03 - 0.10 * (1 - v) ** 1.6 + x * x * 0.55]; }, 4, 4, { thick: 0.035, inner: true });
    add(plate, { bone: `skirt${i}`, color: i % 2 ? T.steel : T.deep, rot: [0, yaw, 0], wear: 0.8, frost: 0.4 });
    studs(plate, [[0.12, 0.95, 0.88, 0.95, 3], [0.1, 0.05, 0.9, 0.05, 5]], { bone: `skirt${i}`, rot: [0, yaw, 0] });
    // 裳緣的霜：鋼片最下緣結一條白。
    add(patch((u, v) => { const x = (0.5 - u) * 0.595; return [x, -long - 0.012 + v * 0.07, -0.142 + x * x * 0.55]; }, 3, 1, {}), { bone: `skirt${i}`, color: '#c3ccd3', rot: [0, yaw, 0], frost: 1 });
  }
}

export function buildRibbon(kit) {
  const { add, studs } = kit;
  // 風帶：從左肩後方升過頭頂再落到右肩後方。寬面朝前又帶扭轉，逆光時是一圈完整的輪廓。
  const curve = new THREE.CatmullRomCurve3([[-1.06, -0.16, 0.06], [-1.16, 0.34, 0.05], [-0.98, 1.02, 0.02], [-0.50, 1.60, 0.0], [0, 1.78, -0.02], [0.50, 1.60, 0.0], [0.98, 1.02, 0.02], [1.16, 0.34, 0.05], [1.06, -0.16, 0.06]].map(p => new THREE.Vector3(...p)));
  const band = patch((u, v) => {
    const p = curve.getPoint(u), t = curve.getTangent(u), tw = Math.sin(u * Math.PI * 5) * 0.55, w = (0.15 + 0.05 * Math.sin(u * Math.PI)) * (v - 0.5) * 2;
    const nx = -t.y, ny = t.x;
    return [p.x + nx * w * Math.cos(tw), p.y + ny * w * Math.cos(tw), p.z + w * Math.sin(tw)];
  }, 34, 2, { thick: 0.035, inner: true });
  add(band, { bone: 'halo', color: T.steel, wear: 0.9, frost: 0.9 });
  studs(band, [[0.02, 0.5, 0.98, 0.5, 27]], { bone: 'halo', r: 0.022 });
  for (const [s, k] of SIDES) {
    add(chamferBox(0.09, 0.62, 0.08, 0.02), { bone: 'halo', mat: 'wood', color: T.wood, at: [k * 0.72, 0.02, -0.06], rot: [0, 0, k * -62] });
    ['A', 'B', 'C'].forEach((n, i) => {
      const w = 0.27 - i * 0.02, plate = patch((u, v) => { const q = (0.5 - u) * w * (i === 2 ? 0.45 + 0.55 * v : 1); return [q, -0.49 * (1 - v), 0.05 * Math.sin(v * Math.PI) + 0.02]; }, 2, 3, { thick: 0.03, inner: true });
      add(plate, { bone: `drop${n}${s}`, color: i % 2 ? T.deep : T.steel, wear: 0.9 });
      studs(plate, [[0.2, 0.93, 0.8, 0.93, 2], [0.2, 0.08, 0.8, 0.08, 2]], { bone: `drop${n}${s}`, r: 0.02 });
    });
  }
}
