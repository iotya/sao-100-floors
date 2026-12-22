// 門前町、寺、坂口的建物平面：位置、尺寸、朝向與碰撞體。畫面照這份資料蓋，不另外擺。
import { SLOPE, PLAZA, CLIFF_LINE } from '../config/zones.js';
import { createRng } from './rng.js';

const lerpTable = (table, y, k) => {
  if (y <= table[0][0]) return table[0][k];
  for (let i = 0; i < table.length - 1; i++) {
    const a = table[i], b = table[i + 1];
    if (y <= b[0]) return a[k] + (b[k] - a[k]) * (y - a[0]) / (b[0] - a[0]);
  }
  return table[table.length - 1][k];
};
const CENTER = SLOPE.line.map(([x, y]) => [y, x]);
const CLIFF = CLIFF_LINE.map(([x, y]) => [y, x]);
export const slopeCenterX = (y) => lerpTable(CENTER, y, 1);
export const cliffX = (y) => lerpTable(CLIFF, y, 1);

/** 石階：flights 內改成等高的階。 */
export function profileHeight(profile, flights, y) {
  for (const f of flights) if (y > f.y0 && y < f.y1) {
    const z0 = lerpTable(profile, f.y0, 1), z1 = lerpTable(profile, f.y1, 1), t = (y - f.y0) / (f.y1 - f.y0) * f.n;
    return z0 + (z1 - z0) / f.n * (z1 > z0 ? Math.ceil(t - 1e-9) : Math.floor(t + 1e-9));
  }
  return lerpTable(profile, y, 1);
}
export const slopeHeight = (y) => profileHeight(SLOPE.profile, SLOPE.flights, y);
export const slopeRamp = (y) => lerpTable(SLOPE.profile, y, 1);

export const SHOP = Object.freeze({ x0: -11, x1: -1, y0: 75.4, y1: 84.6, z: 6.6, doorY0: 78.6, doorY1: 83.6, yardY0: 75.6, yardY1: 85.4 });

/** 規格座標的建物清單：{ x, y, z, w(沿街), d, h, yaw(Three), seed } */
export function createHouses() {
  const rng = createRng(8801), houses = [];
  const add = (x, y, yaw, w, d, tag) => {
    const across = Math.abs(Math.sin(yaw)) > 0.5, half = across ? w / 2 : d / 2;
    const lo = tag === 'plaza' ? 0 : slopeRamp(y - half), hi = tag === 'plaza' ? 0 : slopeRamp(y + half);
    houses.push({ x, y, z: hi + 0.18, base: lo - 1.6, w, d, h: 6 + rng() * 1.7, yaw, tag, floors: rng() < 0.75 ? 2 : 1, tone: rng(), noren: Math.floor(rng() * 4), sign: rng() < 0.6 });
  };
  const row = (side, y0, y1, tag) => {
    let y = y0;
    while (y < y1 - 5) {
      const w = Math.min(6 + rng() * 3, y1 - y), d = 5 + rng() * 2, cy = y + w / 2;
      const slope = (slopeCenterX(cy + 1) - slopeCenterX(cy - 1)) / 2, len = Math.hypot(slope, 1);
      const nx = side / len, ny = -side * slope / len, off = 5.45 + d / 2 + rng() * 0.3;
      const x = slopeCenterX(cy) + nx * off, yy = cy + ny * off;
      // 門面朝路：正面方向 = −(nx, ny)
      add(x, yy, Math.atan2(nx, -ny), w, d, tag);
      y += w + 0.9 + rng() * 0.9;
    }
  };
  row(-1, 27, 72, 'west-low');
  row(-1, 88, 139, 'west-high');
  row(1, 76, 138, 'east');
  for (let i = 0, y = -7; i < 3; i++) { const w = 7.4 + rng() * 1.4, d = 5.5 + rng(); add(PLAZA.x0 - 0.4 - d / 2, y + w / 2, -Math.PI / 2, w, d, 'plaza'); y += w + 1; }
  for (let i = 0, x = -8.5; i < 3; i++) { const w = 6.6 + rng() * 1.2, d = 5.6 + rng(); add(x + w / 2, PLAZA.y0 - 0.5 - d / 2, 0, w, d, 'plaza'); x += w + 0.9; }
  return houses;
}
