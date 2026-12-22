// 折線工具（規格座標 [x, y, z]）：取樣、投影、圓角。
/** 每 step 公尺一點，附上里程 s。 */
export function sampleLine(line, step = 0.5) {
  const out = [];
  let s = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(len / step));
    for (let k = i ? 1 : 0; k <= n; k++) {
      const t = k / n;
      out.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, z: a[2] + (b[2] - a[2]) * t, s: s + len * t });
    }
    s += len;
  }
  return out;
}
/** 點到取樣折線的投影：{ s, d, x, y, z, side, i }；side 右正左負。 */
export function projectOnLine(pts, x, y) {
  let best = null, bd = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2));
    const px = a.x + dx * t, py = a.y + dy * t, d = (px - x) ** 2 + (py - y) ** 2;
    if (d < bd) {
      bd = d;
      best = { i, t, x: px, y: py, s: a.s + (b.s - a.s) * t, z: a.z + (b.z - a.z) * t, side: Math.sign((x - px) * dy - (y - py) * dx) || 1, tx: dx / Math.sqrt(l2), ty: dy / Math.sqrt(l2) };
    }
  }
  best.d = Math.sqrt(bd);
  return best;
}
/** 轉角改成半徑 r 的圓弧。高度沿里程線性內插，端點不動。 */
export function filletLine(line, r, step = 0.6) {
  const out = [line[0].slice()];
  for (let i = 1; i < line.length - 1; i++) {
    const a = line[i - 1], p = line[i], b = line[i + 1];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
    const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
    const cut = Math.min(r / Math.tan(half), la * 0.45, lb * 0.45), n = Math.max(3, Math.ceil(cut * 2 / step));
    const p0 = [p[0] + ua[0] * cut, p[1] + ua[1] * cut, p[2] + (a[2] - p[2]) * cut / la];
    const p1 = [p[0] + ub[0] * cut, p[1] + ub[1] * cut, p[2] + (b[2] - p[2]) * cut / lb];
    for (let k = 0; k <= n; k++) {
      const t = k / n, u = 1 - t;   // 二次貝茲當圓角，夠平順
      out.push([0, 1, 2].map((j) => u * u * p0[j] + 2 * u * t * p[j] + t * t * p1[j]));
    }
  }
  out.push(line[line.length - 1].slice());
  return out;
}
/** 依里程取點與切線。 */
export function pointAt(pts, s) {
  let lo = 0, hi = pts.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].s <= s) lo = m; else hi = m; }
  const a = pts[lo], b = pts[hi], t = Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s || 1))), l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, tx: (b.x - a.x) / l, ty: (b.y - a.y) / l, s };
}
