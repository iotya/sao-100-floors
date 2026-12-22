// 程式貼圖。make(w, h) 由瀏覽器端提供；Node 測試沒有 canvas，一律回傳 null 走純色。
import { createRng } from '../logic/rng.js';

const open = (make, w, h) => { const c = make?.(w, h); return c ? { c, g: c.getContext('2d') } : null; };
const gray = (v) => { const k = Math.round(Math.max(0, Math.min(1, v)) * 255); return `rgb(${k},${k},${k})`; };

/** 一片板：三道縱向板條、木紋、兩端的扣件痕。灰階，顏色由實例色乘上去。 */
export function boardCanvas(make) {
  const o = open(make, 256, 512); if (!o) return null;
  const { c, g } = o, rng = createRng(77);
  g.fillStyle = gray(0.9); g.fillRect(0, 0, 256, 512);
  for (let b = 0; b < 3; b++) { g.fillStyle = gray(0.84 + rng() * 0.12); g.fillRect(b * 85.4, 0, 84, 512); }
  for (let i = 0; i < 260; i++) {
    const x = rng() * 256, a = 0.05 + rng() * 0.14, w = 0.6 + rng() * 1.8, bend = (rng() - 0.5) * 14;
    g.strokeStyle = `rgba(60,38,20,${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, -4);
    g.bezierCurveTo(x + bend, 170, x - bend, 340, x + bend * 0.4, 516); g.stroke();
  }
  for (let i = 0; i < 5; i++) {   // 節
    const x = 20 + rng() * 216, y = 60 + rng() * 390;
    for (let r = 9; r > 1; r -= 1.6) { g.strokeStyle = `rgba(58,34,16,${0.12 + (9 - r) * 0.03})`; g.beginPath(); g.ellipse(x, y, r * 0.6, r * 1.6, 0, 0, 7); g.stroke(); }
  }
  g.fillStyle = 'rgba(20,14,10,.75)'; g.fillRect(84, 0, 2.4, 512); g.fillRect(170, 0, 2.4, 512);
  for (const y of [15, 497]) for (const x of [30, 56, 115, 142, 200, 227]) { g.fillStyle = 'rgba(30,24,20,.62)'; g.beginPath(); g.ellipse(x, y, 2.6, 2.2, 0, 0, 7); g.fill(); }
  const e = g.createLinearGradient(0, 0, 0, 512); e.addColorStop(0, 'rgba(15,10,8,.6)'); e.addColorStop(0.03, 'rgba(15,10,8,0)'); e.addColorStop(0.97, 'rgba(15,10,8,0)'); e.addColorStop(1, 'rgba(15,10,8,.6)');
  g.fillStyle = e; g.fillRect(0, 0, 256, 512);
  g.strokeStyle = 'rgba(14,10,8,.7)'; g.lineWidth = 4; g.strokeRect(0, 0, 256, 512);
  return c;
}
/** 0.9×0.6 m 的錯縫石板，一張 3.6×3.6 m。 */
export function pavingCanvas(make) {
  const o = open(make, 1024, 1024); if (!o) return null;
  const { c, g } = o, rng = createRng(41), W = 256, H = 1024 / 6;
  g.fillStyle = gray(0.2); g.fillRect(0, 0, 1024, 1024);
  for (let r = 0; r < 6; r++) for (let k = -1; k < 5; k++) {
    const seedK = ((k + 4) % 4) + r * 9, tone = 0.74 + (Math.sin(seedK * 12.9898) * 43758.5453 % 1) * 0.12;
    const x = k * W + (r % 2) * W / 2, y = r * H, j = 5;
    g.fillStyle = gray(tone); g.beginPath(); g.roundRect(x + j, y + j, W - j * 2, H - j * 2, 9); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 14, y + j + 3); g.lineTo(x + W - 14, y + j + 3); g.stroke();
  }
  for (let i = 0; i < 5200; i++) { g.fillStyle = `rgba(${rng() < 0.5 ? '20,24,30' : '235,240,248'},${rng() * 0.1})`; const s = 1 + rng() * 5; g.fillRect(rng() * 1024, rng() * 1024, s, s * 0.7); }
  return c;
}
export function paperCanvas(make) {
  const o = open(make, 128, 128); if (!o) return null;
  const { c, g } = o;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
  for (let y = 6; y < 128; y += 12) { g.fillStyle = 'rgba(110,60,20,.32)'; g.fillRect(0, y, 128, 1.6); }
  return c;
}
export function ropeCanvas(make) {
  const o = open(make, 64, 64); if (!o) return null;
  const { c, g } = o;
  g.fillStyle = gray(0.92); g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(50,34,16,.6)'; g.lineWidth = 5;
  for (let k = -64; k < 128; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 64, 64); g.stroke(); }
  return c;
}
/** 2×2 m 的鋼板：板縫與兩排鉚釘。 */
export function steelCanvas(make) {
  const o = open(make, 256, 256); if (!o) return null;
  const { c, g } = o, rng = createRng(12);
  g.fillStyle = gray(0.86); g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${rng() < 0.6 ? '18,22,30' : '230,238,246'},${rng() * 0.09})`; g.fillRect(rng() * 256, rng() * 256, 2 + rng() * 22, 1 + rng() * 2); }
  g.fillStyle = 'rgba(8,10,14,.8)'; g.fillRect(0, 0, 256, 3); g.fillRect(0, 0, 3, 256);
  for (let k = 16; k < 256; k += 32) for (const [x, y] of [[k, 14], [14, k], [k, 242], [242, k]]) {
    g.fillStyle = 'rgba(10,12,16,.55)'; g.beginPath(); g.arc(x + 1, y + 1.5, 5.4, 0, 7); g.fill();
    g.fillStyle = gray(1); g.beginPath(); g.arc(x, y, 4.2, 0, 7); g.fill();
  }
  return c;
}
/** 第 89 層底盤底面：放射大樑、環樑與鉚釘格點。貼在整個圓盤上。 */
export function undersideCanvas(make) {
  const o = open(make, 2048, 2048); if (!o) return null;
  const { c, g } = o, C = 1024;
  g.fillStyle = '#141a24'; g.fillRect(0, 0, 2048, 2048);
  g.save(); g.translate(C, C);
  for (let ring = 60; ring < 1024; ring += 46) { g.strokeStyle = ring % 138 === 60 ? '#3a4658' : '#232c3a'; g.lineWidth = ring % 138 === 60 ? 9 : 3.2; g.beginPath(); g.arc(0, 0, ring, 0, 7); g.stroke(); }
  for (let i = 0; i < 144; i++) {
    g.save(); g.rotate(i / 144 * Math.PI * 2);
    const main = i % 6 === 0; g.fillStyle = main ? '#445266' : '#28323f'; g.fillRect(main ? 40 : 300, main ? -5 : -1.6, 1000, main ? 10 : 3.2);
    if (main) { g.fillStyle = '#0a0d13'; g.fillRect(40, 5, 1000, 3); }
    g.fillStyle = '#6d7b8d'; for (let r = 90; r < 1020; r += 23) g.fillRect(r, -1.3, 2.6, 2.6);
    g.restore();
  }
  g.restore();
  return c;
}
/** 暖簾、木牌、帳本等的字。原創圖樣，只寫本層地名或職務。 */
export function signCanvas(make, text, { w = 256, h = 256, bg = '#26374f', fg = '#f1ead9', size = 120, vertical = false } = {}) {
  const o = open(make, w, h); if (!o) return null;
  const { c, g } = o;
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `600 ${size}px "Noto Serif TC","Songti TC","PMingLiU",serif`;
  if (vertical) [...text].forEach((ch, i, a) => g.fillText(ch, w / 2, h * (i + 0.5) / a.length)); else g.fillText(text, w / 2, h / 2 + 4);
  return c;
}
/** 圓形柔光，光暈與粒子共用。 */
export function glowCanvas(make) {
  const o = open(make, 128, 128); if (!o) return null;
  const { c, g } = o, r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.42)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return c;
}
/** 霜檜的一枝：主梗、側枝與鱗葉，底是透明的。上方是枝梢。 */
export function branchCanvas(make) {
  const o = open(make, 256, 512); if (!o) return null;
  const { c, g } = o, rng = createRng(909), greens = ['#4b7354', '#5b8661', '#3a5f48', '#739a70', '#446a4e'];
  g.clearRect(0, 0, 256, 512); g.lineCap = 'round';
  const spray = (x, y, a, len, w) => {   // 一根側枝：兩側短葉由長到短
    for (let t = 0; t < 1; t += 7 / len) {
      const px = x + Math.sin(a) * len * t, py = y - Math.cos(a) * len * t, k = (1 - t * 0.72) * w;
      for (const s of [-1, 1]) { const b = a + s * (0.62 + rng() * 0.35), l = k * (0.8 + rng() * 0.5); g.strokeStyle = greens[Math.floor(rng() * 5)]; g.lineWidth = 3.4 + rng() * 2.6; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.sin(b) * l, py - Math.cos(b) * l); g.stroke(); }
    }
  };
  for (let i = 0; i < 17; i++) { const y = 500 - i * 27, half = 116 * Math.sin(Math.min(1, 0.32 + i / 17 * 0.95) * Math.PI * 0.94) + 12; for (const s of [-1, 1]) spray(128, y - (s > 0 ? 11 : 0), s * (1.02 - i * 0.02 + (rng() - 0.5) * 0.2), half * (0.86 + rng() * 0.2), 19); }
  spray(128, 70, 0, 62, 17);
  g.strokeStyle = '#4a3627'; g.lineWidth = 5; g.beginPath(); g.moveTo(128, 512); g.lineTo(128, 60); g.stroke();
  return c;
}
