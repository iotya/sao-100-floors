// ai_assisted: true · ai_role: 怪物行為、程式化模型與動作 · human_curator: "@iotya" · human_reviewed: false
// 聽板鼬的外形：1.4 m 長、貼地、耳殼大得不成比例。骨架與外皮；動作在 weasel-pose.js。
import * as THREE from 'three';
import { buildSkin, createMerger, createRig, createSkinned, toGeometry, linear, blend } from './skin.js';

/** 模型座標：面向 −Z，腳底 y = 0。 */
export const RIG = {
  root: [null, 0, 0, 0],
  hips: ['root', 0, 0.3, 0.27], spineA: ['hips', 0, 0.325, 0.1], spineB: ['spineA', 0, 0.325, -0.09], chest: ['spineB', 0, 0.305, -0.26],
  neck: ['chest', 0, 0.33, -0.385], head: ['neck', 0, 0.39, -0.505], jaw: ['head', 0, 0.368, -0.53],
  earL: ['head', -0.045, 0.432, -0.49], earR: ['head', 0.045, 0.432, -0.49],
  tailA: ['hips', 0, 0.3, 0.37], tailB: ['tailA', 0, 0.27, 0.5], tailC: ['tailB', 0, 0.235, 0.63], tailD: ['tailC', 0, 0.21, 0.76],
  armL: ['chest', -0.078, 0.265, -0.27], elbowL: ['armL', -0.095, 0.155, -0.205], wristL: ['elbowL', -0.09, 0.052, -0.275],
  armR: ['chest', 0.078, 0.265, -0.27], elbowR: ['armR', 0.095, 0.155, -0.205], wristR: ['elbowR', 0.09, 0.052, -0.275],
  legL: ['hips', -0.078, 0.275, 0.25], kneeL: ['legL', -0.105, 0.16, 0.175], ankleL: ['kneeL', -0.095, 0.066, 0.3],
  legR: ['hips', 0.078, 0.275, 0.25], kneeR: ['legR', 0.105, 0.16, 0.175], ankleR: ['kneeR', 0.095, 0.066, 0.3],
};
const rig = createRig(RIG), { indexOf: B, at } = rig;

const FUR = { back: linear('#5d4a3a'), flank: linear('#8a725a'), belly: linear('#ddd0b8'), frost: linear('#e8eef2'), dark: linear('#2a2019'), ear: linear('#b98374'), claw: linear('#2b2622'), eye: linear('#4d5257'), nose: linear('#1a1413') };
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };

function parts() {
  const seg = (bone, a, b, ra, rb, k, squash) => ({ bone: B[bone], a: Array.isArray(a) ? a : at(a), b: Array.isArray(b) ? b : at(b), ra, rb, k, squash });
  const list = [
    seg('hips', [0, 0.285, 0.35], [0, 0.3, 0.24], 0.08, 0.1, 0.05, 0.9),
    seg('spineA', 'hips', 'spineA', 0.098, 0.086, 0.05, 0.92),
    seg('spineB', 'spineA', 'spineB', 0.086, 0.096, 0.05, 0.92),
    seg('chest', 'spineB', [0, 0.292, -0.29], 0.098, 0.1, 0.05, 0.9),
    seg('neck', [0, 0.305, -0.31], 'neck', 0.085, 0.07, 0.06, 0.95),
    seg('neck', 'neck', [0, 0.38, -0.47], 0.07, 0.06, 0.05),
    seg('head', [0, 0.392, -0.49], [0, 0.388, -0.55], 0.064, 0.056, 0.04, 1.05),
    seg('head', [0, 0.385, -0.56], [0, 0.366, -0.655], 0.043, 0.024, 0.045),
    seg('jaw', [0, 0.362, -0.54], [0, 0.35, -0.63], 0.03, 0.016, 0.02),
    seg('tailA', [0, 0.292, 0.35], 'tailB', 0.05, 0.046, 0.05),
    seg('tailB', 'tailB', 'tailC', 0.046, 0.049, 0.05),
    seg('tailC', 'tailC', 'tailD', 0.049, 0.046, 0.05),
    seg('tailD', 'tailD', [0, 0.195, 0.88], 0.046, 0.016, 0.05),
  ];
  for (const s of ['L', 'R']) {
    const k = s === 'L' ? -1 : 1;
    list.push(
      seg(`arm${s}`, [k * 0.068, 0.285, -0.27], `elbow${s}`, 0.062, 0.034, 0.05, 0.85),
      seg(`elbow${s}`, `elbow${s}`, `wrist${s}`, 0.032, 0.021, 0.018),
      seg(`wrist${s}`, `wrist${s}`, [k * 0.092, 0.022, -0.325], 0.024, 0.023, 0.018, 1.25),
      seg(`leg${s}`, [k * 0.066, 0.28, 0.25], `knee${s}`, 0.078, 0.046, 0.055, 0.8),
      seg(`knee${s}`, `knee${s}`, `ankle${s}`, 0.042, 0.022, 0.02),
      seg(`ankle${s}`, `ankle${s}`, [k * 0.098, 0.022, 0.215], 0.023, 0.024, 0.018, 1.25),
    );
  }
  return list;
}

/** 背深、腹淺，脊線與尾上結霜，眼周、四肢末端與尾尖深色。毛流用沿身體拉長的雜訊。 */
function paint(x, y, z, nx, ny) {
  const streak = hash(Math.round(x * 140), Math.round(y * 110), Math.round(z * 20)) - 0.5;
  const head = z < -0.42, mid = 0.27 + (head ? 0.09 : z > 0.4 ? -0.03 : 0);
  let c = blend(FUR.belly, FUR.flank, (y - mid + 0.05) * 16 + ny * 0.5 + 0.5);
  c = blend(c, FUR.back, (y - mid) * 12 + ny * 0.5 - 0.1);
  if (!head && Math.abs(x) > 0.045 && y < 0.25 && z < 0.36) c = blend(c, FUR.back, (Math.abs(x) - 0.045) * 26);
  if (y < 0.12 && !head) c = blend(c, FUR.dark, (0.12 - y) * 16);
  if (z > 0.66) c = blend(c, FUR.dark, (z - 0.66) * 9);
  if (head) {
    c = blend(c, FUR.dark, 1.5 - Math.hypot(Math.abs(x) - 0.05, y - 0.402, (z + 0.572) * 0.7) * 34);   // 眼罩
    if (z < -0.6) c = blend(c, FUR.dark, ny * 1.2 + 0.1);
  }
  if (ny > 0.5 && Math.abs(x) < 0.085 && y > 0.2 && !head) c = blend(c, FUR.frost, Math.min(0.2, (ny - 0.5) * 0.4 + streak * 0.1));
  return c.map(v => Math.max(0, v * (1 + streak * 0.22)));
}

function earShell(m, s) {
  const k = s === 'L' ? -1 : 1, base = at(`ear${s}`), bone = B[`ear${s}`];
  // 從耳根往外上方長的一片杯狀殼，開口朝前（−Z）。
  const shape = depth => (u, t) => {
    const v = 1 - (1 - t) ** 1.7;                              // 靠近耳尖的列密一點，尖端才圓
    const a = (u - 0.5) * 2, w = 0.088 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, v - 0.42) / 0.58, 2.4))) * Math.min(1, 0.45 + v * 1.5), h = v * 0.19;
    const cup = (1 - a * a) * 0.052 * Math.sin(Math.min(1, v * 0.85 + 0.18) * Math.PI) + depth;
    return [base[0] + k * h * 0.55 + a * w * 0.92, base[1] - 0.012 + h * 0.9 - Math.abs(a) * 0.012, base[2] + cup - v * 0.02];
  };
  const rim = (u, v) => Math.max(Math.abs(u - 0.5) * 2, v);
  m.sheet({ nu: 8, nv: 7, bone, point: shape(0.006), flip: false, paint: (u, v) => blend(FUR.back, FUR.frost, (rim(u, v) - 0.75) * 1.6) });
  m.sheet({ nu: 8, nv: 7, bone, point: shape(0), flip: true, paint: (u, v) => blend(blend(FUR.ear, FUR.dark, (0.35 - v) * 1.6), FUR.belly, (rim(u, v) - 0.8) * 3) });
}

let shared = null;
export function weaselGeometry() {
  if (shared) return shared;
  const m = createMerger().add(buildSkin({ parts: parts(), cell: [0.0225, 0.0225, 0.0275], paint, falloff: 0.02 }));
  for (const s of ['L', 'R']) {
    const k = s === 'L' ? -1 : 1;
    earShell(m, s);
    m.bead({ at: [k * 0.05, 0.402, -0.572], r: [0.0115, 0.0125, 0.0135], bone: B.head, color: FUR.eye });
    for (let i = -1; i <= 1; i++) {
      m.claw({ a: [k * 0.092 + i * 0.015, 0.02, -0.338], b: [k * 0.092 + i * 0.019, 0.004, -0.378], r: 0.006, bone: B[`wrist${s}`], color: FUR.claw });
      m.claw({ a: [k * 0.098 + i * 0.015, 0.02, 0.205], b: [k * 0.098 + i * 0.018, 0.004, 0.17], r: 0.005, bone: B[`ankle${s}`], color: FUR.claw });
    }
    for (let i = 0; i < 3; i++) m.claw({ a: [k * 0.02, 0.362 + i * 0.005, -0.635], b: [k * (0.095 + i * 0.012), 0.348 + i * 0.022, -0.61 + i * 0.012], r: 0.0011, bend: [0, 0.01, 0], sides: 3, rings: 2, bone: B.head, color: FUR.flank });
  }
  m.bead({ at: [0, 0.37, -0.679], r: [0.012, 0.009, 0.008], bone: B.head, color: FUR.nose });
  return (shared = toGeometry(m.data));
}

export function createWeaselModel(material) {
  return createSkinned(rig, weaselGeometry(), material, 1.3);
}
export const weaselMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
