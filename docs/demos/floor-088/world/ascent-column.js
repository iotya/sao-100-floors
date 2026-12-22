// 登層鋼柱：鉚接外殼、朝東南的門、往平台的橋板，與門裡的升降梯間。擊破雙仁王之後柵門與門滑開。
import * as THREE from 'three';
import { Batch } from './geo.js';
import { CEILING_Z, INNER_STAGE, LIFT } from '../config/zones.js';
import { PALETTE as P } from '../config/look.js';

const TAU = Math.PI * 2, OPEN_TOP = 46.6, FLOOR = LIFT.z, V = (x, y, z) => new THREE.Vector3(x, y, z);

/** 外殼：門的高度那一段留缺口，其餘整圈。 */
function shell(kit) {
  const C = INNER_STAGE.column, r = C.r - 0.25, gap = Math.asin((LIFT.half + 0.25) / r), steel = kit.on('steel');
  const ring = (y0, y1, cap, arc = TAU, start = 0) => steel.tint(P.steel, 0).push(C.x, (y0 + y1) / 2, -C.y).cyl(r, r, y1 - y0, 40, cap, 1, null, arc, start).pop();
  ring(24, FLOOR - 0.1, true); ring(FLOOR - 0.1, OPEN_TOP, false, TAU - gap * 2, LIFT.yaw + gap); ring(OPEN_TOP, CEILING_Z, true);
  for (let y = 40; y < CEILING_Z; y += 7) kit.post('steel', '#465162', C.r + 0.05, 0.7, C.x, y, -C.y, { seg: 40, jitter: 0.05 });
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * TAU, off = Math.abs(Math.atan2(Math.sin(a - LIFT.yaw), Math.cos(a - LIFT.yaw)));
    for (const [y0, y1] of off < 0.2 ? [[26, 40.7], [47, CEILING_Z]] : [[26, CEILING_Z]]) kit.piece('steel', '#465162', 0.55, y1 - y0, 0.4, C.x + Math.sin(a) * C.r, (y0 + y1) / 2, -C.y + Math.cos(a) * C.r, { yaw: a, bevel: 0.05 });
  }
}

/** 門框與升降梯間。局部座標：x 橫向、y 自地板往上、z 往外。 */
function car(kit) {
  const h = LIFT.half, H = LIFT.height, D = LIFT.depth, mid = -(D + 0.4) / 2, len = D - 0.4, wall = '#7d8894', seam = '#4a5563';
  for (const s of [-1, 1]) {
    kit.piece('steel', '#2c343f', 0.42, 4.7, 0.95, s * (h + 0.21), 2.25, 0, { bevel: 0.05 });
    kit.piece('bright', P.steelBright, 0.06, 4.1, 0.98, s * (h + 0.03), 2.1, 0, { bevel: 0.015 });
    // 側牆：三片鋼板，接縫壓條與踢腳
    for (let i = 0; i < 3; i++) { const z = -0.45 - (i + 0.5) * len / 3; kit.piece('steel', wall, 0.08, H, len / 3 - 0.03, s * (h + 0.04), H / 2, z, { bevel: 0.012 }); kit.piece('bright', P.steelBright, 0.025, H, 0.05, s * (h - 0.005), H / 2, -0.45 - i * len / 3, { bevel: 0.006 }); }
    kit.piece('steel', seam, 0.05, 0.24, len, s * (h - 0.02), 0.13, mid, { bevel: 0.012 });
    for (let i = 0; i < 6; i++) for (const y of [0.5, 1.6, 2.7, 3.8]) kit.piece('bright', P.steelBright, 0.018, 0.036, 0.036, s * (h - 0.006), y, -0.6 - i * (len - 0.3) / 5, { bevel: 0 });
  }
  kit.piece('steel', '#2c343f', h * 2 + 0.9, 0.62, 0.95, 0, 4.5, 0, { bevel: 0.05 });
  kit.piece('steel', '#2c343f', 5.7, 0.2, 0.2, 0, 4.42, 0.62, { bevel: 0.03 }); kit.piece('steel', seam, 5.7, 0.05, 0.16, 0, 0.0, 0.62, { bevel: 0.01 });   // 滑軌與下導軌
  kit.piece('bright', P.steelBright, h * 2, 0.05, 0.9, 0, -0.012, 0, { bevel: 0.012 });
  // 後牆：四片板，中間一塊銅牌
  for (let i = 0; i < 4; i++) { const w = h * 2 / 4; kit.piece('steel', wall, w - 0.02, H, 0.08, -h + (i + 0.5) * w, H / 2, -D + 0.05, { bevel: 0.012 }); }
  kit.piece('steel', '#2c343f', h * 2 + 0.3, H + 0.2, 0.1, 0, H / 2, -D - 0.05, { bevel: 0.01 });   // 背板：接縫後面不透光
  for (const s of [-1, 1]) kit.piece('steel', '#2c343f', 0.1, H + 0.2, D - 0.3, s * (h + 0.14), H / 2, -(D + 0.3) / 2, { bevel: 0.01 });
  kit.piece('steel', seam, h * 2, 0.24, 0.05, 0, 0.13, -D + 0.11, { bevel: 0.012 });
  kit.piece('bronze', '#a98348', 0.62, 0.3, 0.03, 0, 2.05, -D + 0.11, { bevel: 0.012 });
  for (let i = 0; i < 3; i++) kit.piece('bronze', '#5b4527', 0.42 - i * 0.09, 0.022, 0.012, 0, 2.12 - i * 0.07, -D + 0.128, { bevel: 0 });
  // 三面扶手
  const y = 0.98, x = h - 0.1, z0 = -0.7, z1 = -D + 0.2; kit.on('bright').tint(P.steelBright, 0).tube([V(-x, y, z0), V(-x, y, z1 + 0.12), V(-x + 0.12, y, z1), V(x - 0.12, y, z1), V(x, y, z1 + 0.12), V(x, y, z0)], 0.024, 10);
  for (const s of [-1, 1]) for (const z of [-0.8, -1.8, -2.8]) kit.piece('bright', P.steelBright, 0.1, 0.03, 0.03, s * (h - 0.05), y - 0.02, z, { bevel: 0.006 });
  for (const s of [-0.6, 0.6]) kit.piece('bright', P.steelBright, 0.03, 0.03, 0.12, s, y - 0.02, z1 - 0.05, { bevel: 0.006 });
  // 地板：檜木板條，四邊鋼框
  for (let i = 0; i < 9; i++) { const w = (h * 2 - 0.16) / 9; kit.piece('hinoki', i % 2 ? P.hinokiOld : '#a98a60', w - 0.012, 0.06, len - 0.1, -h + 0.08 + (i + 0.5) * w, -0.022, mid, { bevel: 0.006 }); }
  kit.piece('steel', seam, h * 2 + 0.2, 0.1, len + 0.3, 0, -0.09, mid, { bevel: 0.01 });
  // 天花板：鋼板、兩條燈
  kit.piece('steel', '#626d7a', h * 2 + 0.2, 0.1, len + 0.2, 0, H + 0.05, mid, { bevel: 0.01 });
  for (const s of [-1, 1]) { kit.piece('flame', '#ffffff', 0.09, 0.035, len - 0.6, s * (h - 0.24), H - 0.03, mid, { bevel: 0.01 }); kit.piece('steel', seam, 0.17, 0.05, len - 0.5, s * (h - 0.24), H - 0.005, mid, { bevel: 0.01 }); }
  // 右手邊的操縱箱：銅面、拉桿
  kit.piece('steel', seam, 0.12, 0.62, 0.36, h - 0.07, 1.42, -0.95, { bevel: 0.02 }); kit.piece('bronze', '#a98348', 0.02, 0.5, 0.26, h - 0.14, 1.42, -0.95, { bevel: 0.008 });
  kit.piece('bright', P.steelBright, 0.17, 0.03, 0.03, h - 0.22, 1.46, -0.95, { roll: -0.5, bevel: 0.008 }); kit.piece('steel', P.vermilion, 0.07, 0.07, 0.07, h - 0.3, 1.51, -0.95, { bevel: 0.025 });
}

/** 橋板：板條橫鋪，靠平台那幾片切到平台邊為止；底下兩根鋼樑，兩側木欄杆。 */
function bridge(kit) {
  const B = LIFT.bridge, near = LIFT.lead(-B), far = LIFT.lead(B);
  for (let u = 0.52, i = 0; u < far; u += 0.3, i++) {
    const v0 = Math.max(-B - 0.12, -B + (u + 0.14 - near) / (far - near) * B * 2), v1 = B + 0.12; if (v1 - v0 < 0.12) continue;
    kit.piece('hinoki', i % 3 ? P.hinokiOld : '#8d6f49', v1 - v0, 0.09, 0.285, (v0 + v1) / 2, -0.04, u, { bevel: 0.012 });
  }
  for (const s of [-1, 1]) {
    const end = LIFT.lead(s * B), n = Math.round((end - 0.75) / 1.2);
    kit.piece('steel', P.steel, 0.2, 0.34, end - 0.1, s * (B - 0.15), -0.27, (end + 0.3) / 2, { bevel: 0.03 });
    for (let i = 0; i <= n; i++) { const u = 0.75 + (end - 0.9) * i / n; kit.piece('hinoki', '#8d6f49', 0.13, 1.12, 0.13, s * (B + 0.06), 0.52, u, { bevel: 0.02 }); kit.piece('bronze', '#8a6d3c', 0.15, 0.07, 0.15, s * (B + 0.06), 1.1, u, { bevel: 0.02 }); }
    for (const [y, t] of [[0.94, 0.1], [0.5, 0.07]]) kit.piece('hinoki', P.hinokiOld, t, t, end - 0.7, s * (B + 0.06), y, (end + 0.6) / 2, { bevel: 0.015 });
  }
}

/** 滑門的一扇：直板、三道橫樑、斜撐與鉚釘。中心在門扇中央。 */
function leafGeometry() {
  const b = new Batch(61), w = LIFT.half + 0.04, h = 4.3, put = (color, x, y, z, sx, sy, sz, roll = 0, bevel = 0.015) => b.tint(color, 0.05).push(x, y, z, 0, 0, roll).box(sx, sy, sz, bevel).pop();
  put('#5a6675', 0, 0, 0, w, h, 0.07);
  for (const y of [-h / 2 + 0.14, 0, h / 2 - 0.14]) put('#3d4754', 0, y, 0.05, w, 0.2, 0.05);
  for (const s of [-1, 1]) { put('#3d4754', s * (w / 2 - 0.07), 0, 0.05, 0.13, h, 0.05); const L = Math.hypot(w, h / 2) - 0.35; put('#4a5563', 0, s * h / 4, 0.04, 0.11, L, 0.04, s * Math.atan2(w, h / 2)); }
  for (const y of [-h / 2 + 0.14, 0, h / 2 - 0.14]) for (let i = 0; i < 6; i++) put('#8a97a6', -w / 2 + 0.1 + i * (w - 0.2) / 5, y, 0.083, 0.045, 0.045, 0.02, 0, 0);
  return b.geometry();
}
/** 平台邊的柵門：從鉸鏈往 +x 長出去的一扇。 */
function wicketGeometry(w) {
  const b = new Batch(62), put = (x, y, sx, sy, sz, roll = 0) => b.tint('#8d6f49', 0.09).push(x, y, 0, 0, 0, roll).box(sx, sy, sz, 0.014).pop();
  for (const y of [0.3, 1.12]) put(w / 2, y, w, 0.11, 0.07);
  for (let i = 0, n = 6; i < n; i++) put(0.07 + i * (w - 0.14) / (n - 1), 0.74, 0.085, 1.26, 0.05);
  put(w / 2, 0.71, Math.hypot(w, 0.82) - 0.1, 0.075, 0.045, Math.atan2(0.82, w)); return b.geometry();
}

export function buildColumn(kit, mats, group, lanterns) {
  shell(kit); kit.frame(LIFT.origin[0], FLOOR, -LIFT.origin[1], LIFT.yaw); car(kit); bridge(kit); kit.end();
  const [hx, hy] = LIFT.at(-1.75), span = LIFT.gate[1][0] - LIFT.gate[0][0]; lanterns.add(hx, hy, FLOOR + LIFT.height - 0.02, { on: false, scale: 0.85, tag: 'lift' });
  for (const [x, y] of LIFT.gate) kit.piece('hinoki', '#7a5f3f', 0.2, 1.62, 0.2, x, FLOOR + 0.8, -y, { bevel: 0.03 });
  const leaves = new THREE.InstancedMesh(leafGeometry(), mats.steel, 2), wickets = new THREE.InstancedMesh(wicketGeometry(span / 2 - 0.1), mats.hinoki, 2);
  leaves.name = 'gates:column-door'; wickets.name = 'gates:column-gate'; for (const m of [leaves, wickets]) { m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(LIFT.origin[0] + 1.4, FLOOR + 2, -LIFT.origin[1] + 1.8), 5.5); group.add(m); }   // 門貼著柱面、柵門很矮，不投影子
  const base = new THREE.Matrix4().makeRotationY(LIFT.yaw).setPosition(LIFT.origin[0], FLOOR, -LIFT.origin[1]), o = new THREE.Object3D(), along = Math.PI / 2 + LIFT.yaw;   // along：橋的方向（由平台往柱門）在水平面上的角度
  let want = null, k = 0;
  function pose() {
    const e = k * k * (3 - 2 * k), x = (LIFT.half + 0.02) / 2 + e * (LIFT.half + 0.12), swing = Math.min(1, e * 1.4);
    [-1, 1].forEach((s, i) => { o.position.set(s * x, 2.17, 0.6); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix(); leaves.setMatrixAt(i, o.matrix.premultiply(base)); });
    LIFT.gate.forEach(([gx, gy], i) => { const from = i ? Math.PI : 0, to = along + (i ? 0.09 : -0.09); o.position.set(gx + (i ? -0.1 : 0.1), FLOOR, -gy); o.rotation.set(0, from + (to - from) * swing, 0); o.scale.set(1, 1, 1); o.updateMatrix(); wickets.setMatrixAt(i, o.matrix); });
    leaves.instanceMatrix.needsUpdate = wickets.instanceMatrix.needsUpdate = true;
  }
  pose();
  return {
    leaves, wickets, get openness() { return k; },
    /** 第一次呼叫（讀檔）直接到位，之後才用動畫。 */
    open(on) { if (want === null) k = on ? 1 : 0; if (want !== on) lanterns.setTag('lift', on); want = on; pose(); },
    update(dt) { const to = want ? 1 : 0; if (k === to) return; k += Math.sign(to - k) * Math.min(Math.abs(to - k), dt / 2.2); pose(); },
  };
}
