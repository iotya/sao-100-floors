// Plane geometry shared by terrain, layout and collision. Points are [x, y].
export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return { d: Math.hypot(px - ax - dx * t, py - ay - dy * t), t };
}

/** Distance to a polyline and arc length of the nearest point. */
export function polyDist(px, py, pts) {
  let best = Infinity, at = 0, s = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], len = Math.hypot(bx - ax, by - ay);
    const r = segDist(px, py, ax, ay, bx, by);
    if (r.d < best) { best = r.d; at = s + r.t * len; }
    s += len;
  }
  return { d: best, s: at };
}

export const polyLength = pts => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

/** Point and unit tangent at arc length s (clamped to the ends). */
export function polyAt(pts, s) {
  let left = s;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], len = Math.hypot(bx - ax, by - ay);
    if (left <= len || i === pts.length - 1) {
      const t = Math.max(0, Math.min(1, left / len));
      return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, tx: (bx - ax) / len, ty: (by - ay) / len };
    }
    left -= len;
  }
  return null;
}

/** Points along a polyline every `step` metres, ends included. */
export function resample(pts, step) {
  const n = Math.max(1, Math.round(polyLength(pts) / step)), L = polyLength(pts);
  return Array.from({ length: n + 1 }, (_, i) => { const p = polyAt(pts, L * i / n); return [p.x, p.y]; });
}

export function inPolygon(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Signed distance to a closed polygon: positive inside. */
export function polygonSigned(px, py, poly) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const d = segDist(px, py, poly[j][0], poly[j][1], poly[i][0], poly[i][1]).d;
    if (d < best) best = d;
  }
  return inPolygon(px, py, poly) ? best : -best;
}

/** Replace the corners of an open polyline by arcs of radius up to `radius`. */
export function roundCorners(pts, radius, stepDeg = 6) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i], a = pts[i - 1], b = pts[i + 1];
    const la = Math.hypot(a[0] - px, a[1] - py), lb = Math.hypot(b[0] - px, b[1] - py);
    const ax = (a[0] - px) / la, ay = (a[1] - py) / la, bx = (b[0] - px) / lb, by = (b[1] - py) / lb;
    const turn = Math.PI - Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by)));
    if (turn < 0.01) { out.push(pts[i]); continue; }
    const t = Math.min(radius * Math.tan(turn / 2), la * 0.45, lb * 0.45), n = Math.max(2, Math.ceil(turn * 180 / Math.PI / stepDeg));
    const p0 = [px + ax * t, py + ay * t], p2 = [px + bx * t, py + by * t];
    for (let k = 0; k <= n; k++) { // quadratic through the corner: tangent at both ends
      const u = k / n, v = 1 - u;
      out.push([v * v * p0[0] + 2 * u * v * px + u * u * p2[0], v * v * p0[1] + 2 * u * v * py + u * u * p2[1]]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Uniform Catmull-Rom through p1..p2. */
export function catmull(p0, p1, p2, p3, t) {
  const f = k => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
  return [f(0), f(1)];
}

/** Oriented rectangle: centre, unit axis u, half sizes along u and v (v = u turned 90 deg left). */
export function inRect(px, py, r, grow = 0) {
  const dx = px - r.x, dy = py - r.y, u = dx * r.ux + dy * r.uy, v = -dx * r.uy + dy * r.ux;
  return Math.abs(u) <= r.hu + grow && Math.abs(v) <= r.hv + grow;
}
/** Distance outside an oriented rectangle (0 inside). */
export function rectDist(px, py, r) {
  const dx = px - r.x, dy = py - r.y, u = Math.abs(dx * r.ux + dy * r.uy) - r.hu, v = Math.abs(-dx * r.uy + dy * r.ux) - r.hv;
  return Math.hypot(Math.max(u, 0), Math.max(v, 0));
}
