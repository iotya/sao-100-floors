// 碰撞：圓柱對圓、圓對有向盒的推出與滑移，加上「腳下要有地」的檢查。座標一律 Three。
const CELL = 4;

export function createCollision({ groundAt, stepUp = 0.42, maxDrop = 0.7 } = {}) {
  const cells = new Map(), all = [];
  const key = (i, j) => i * 73856093 ^ j * 19349663;
  function insert(c, reach) {
    all.push(c);
    for (let i = Math.floor((c.x - reach) / CELL); i <= Math.floor((c.x + reach) / CELL); i++) {
      for (let j = Math.floor((c.z - reach) / CELL); j <= Math.floor((c.z + reach) / CELL); j++) {
        const k = key(i, j);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(c);
      }
    }
    return c;
  }
  const near = (x, z) => cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? [];

  /** 把圓心推出單一碰撞體；回傳 null 代表沒有重疊。 */
  function push(c, x, z, r) {
    if (c.type === 'circle') {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), min = c.r + r;
      if (d >= min) return null;
      const k = d > 1e-6 ? min / d : 0;
      return k ? { x: c.x + dx * k, z: c.z + dz * k } : { x: c.x + min, z: c.z };
    }
    const co = Math.cos(c.yaw), si = Math.sin(c.yaw), dx = x - c.x, dz = z - c.z;
    const lx = dx * co - dz * si, lz = dx * si + dz * co;             // 轉到盒子座標
    const qx = Math.max(-c.hx, Math.min(c.hx, lx)), qz = Math.max(-c.hz, Math.min(c.hz, lz));
    let ox = lx - qx, oz = lz - qz;
    const d = Math.hypot(ox, oz);
    if (d >= r) return null;
    let nx, nz;
    if (d > 1e-6) { nx = qx + ox / d * r; nz = qz + oz / d * r; }
    else if (c.hx - Math.abs(lx) < c.hz - Math.abs(lz)) { nx = (c.hx + r) * (lx < 0 ? -1 : 1); nz = lz; }
    else { nx = lx; nz = (c.hz + r) * (lz < 0 ? -1 : 1); }
    return { x: c.x + nx * co + nz * si, z: c.z - nx * si + nz * co };
  }
  const active = (c, y) => c.enabled !== false && y < c.y1 - 0.02 && y + 1.7 > c.y0;

  function resolve(x, z, y, r) {
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (const c of near(x, z)) {
        if (!active(c, y)) continue;
        const p = push(c, x, z, r - 1e-4);
        if (p) { x = p.x; z = p.z; moved = true; }
      }
      if (!moved) return { x, z, clear: true };
    }
    return { x, z, clear: false };
  }
  /** 站得住才回傳新位置，否則 null。 */
  function tryStep(from, x, z, r, limits) {
    const p = resolve(x, z, from.y, r);
    if (!p.clear) return null;
    const g = groundAt(p.x, p.z, from.y);
    if (!g || g.kind === 'none' || g.y - from.y > limits.stepUp || from.y - g.y > limits.maxDrop) return null;
    return { x: p.x, y: g.y, z: p.z };
  }

  return {
    addCircle: (x, z, r, y0 = -99, y1 = 999, tag = '') => insert({ type: 'circle', x, z, r, y0, y1, tag }, r + 1.2),
    addBox: (x, z, hx, hz, yaw = 0, y0 = -99, y1 = 999, tag = '') => insert({ type: 'box', x, z, hx, hz, yaw, y0, y1, tag }, Math.hypot(hx, hz) + 1.2),
    /** 兩點之間的薄牆。 */
    addWall(ax, az, bx, bz, thick = 0.2, y0 = -99, y1 = 999, tag = '') {
      const dx = bx - ax, dz = bz - az;
      return insert({ type: 'box', x: (ax + bx) / 2, z: (az + bz) / 2, hx: Math.hypot(dx, dz) / 2, hz: thick / 2, yaw: Math.atan2(-dz, dx), y0, y1, tag }, Math.hypot(dx, dz) / 2 + 1.5);
    },
    all,
    /** 規格 §3 的介面：pos、delta 為 {x, z}（pos 另帶 y），回傳新的 {x, y, z}。 */
    moveCircle(pos, delta, radius, opts = {}) {
      const limits = { stepUp: opts.stepUp ?? stepUp, maxDrop: opts.maxDrop ?? maxDrop };
      const dist = Math.hypot(delta.x, delta.z), n = Math.max(1, Math.ceil(dist / Math.min(0.2, radius * 0.6)));
      const dx = delta.x / n, dz = delta.z / n;
      let p = { x: pos.x, y: pos.y ?? groundAt(pos.x, pos.z, 0).y, z: pos.z };
      for (let i = 0; i < n; i++) {
        const q = tryStep(p, p.x + dx, p.z + dz, radius, limits)
          ?? (Math.abs(dx) > Math.abs(dz)
            ? tryStep(p, p.x + dx, p.z, radius, limits) ?? tryStep(p, p.x, p.z + dz, radius, limits)
            : tryStep(p, p.x, p.z + dz, radius, limits) ?? tryStep(p, p.x + dx, p.z, radius, limits));
        if (!q) break;
        p = q;
      }
      return p;
    },
    /** 這個位置有沒有被實體佔住（鏡頭與存檔點測試用）。 */
    overlaps(x, y, z, r = 0.05) { return near(x, z).filter((c) => c.enabled !== false && y > c.y0 && y < c.y1 && push(c, x, z, r)); },
  };
}
