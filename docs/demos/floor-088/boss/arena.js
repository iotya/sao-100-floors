// ai_assisted: true · ai_role: 坂頂奧舞台的場地純邏輯 · human_curator: "@iotya" · human_reviewed: false
// 40×40 m、25×25 格的板面：樑線、破洞、欄杆、傾斜、被擊退的滑行。座標是 Three 的 x、y、z。
// 傾斜時 x、z 不變，只有高度沿 +x 下降；畫面端用同一條公式擺板子，所以洞在哪裡、腳就踩在哪裡。
import { hitTest } from '../combat/hit.js';

const RAD = Math.PI / 180;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const ARENA = Object.freeze({
  x0: 44, x1: 84, z0: -644, z1: -604, floorY: 42, beamY: 37,
  cell: 1.6, n: 25, beamEvery: 3, maxBroken: 0.35,
  railInset: 0.25, segment: 4, railHeight: 1.1,
  tiltDeg: 8, downhill: 1.6, uphill: 0.6,
  center: Object.freeze({ x: 64, z: -624 }),
  entry: Object.freeze({ x: 44, z: -624, halfWidth: 2.4 }),
  ladders: Object.freeze([Object.freeze({ x: 48, z: -608 }), Object.freeze({ x: 48, z: -640 })])
});

export function createArena() {
  const A = ARENA, N = A.n;
  const cellOf = (x, z) => {
    const ix = Math.floor((x - A.x0) / A.cell), iz = Math.floor((z - A.z0) / A.cell);
    // 剛好踩在外緣那一條線上算最後一格。
    if (x < A.x0 || x > A.x1 || z < A.z0 || z > A.z1) return null;
    return cells[Math.min(N - 1, iz) * N + Math.min(N - 1, ix)];
  };
  const cells = Array.from({ length: N * N }, (_, id) => {
    const ix = id % N, iz = (id - ix) / N;
    return {
      id, ix, iz, x: A.x0 + (ix + 0.5) * A.cell, z: A.z0 + (iz + 0.5) * A.cell,
      // 樑是雙向的格子樑，樑正上方那一列與那一行都踏不破；只有單向的樑擋不住「一整條被踏空、場地切成兩半」。
      beam: ix % A.beamEvery === 0 || iz % A.beamEvery === 0, broken: false
    };
  });
  // 檢修梯的出口釘死，爬上來的人才有地方站。
  for (const l of A.ladders) cellOf(l.x, l.z).beam = true;
  const maxBroken = Math.floor(N * N * A.maxBroken);

  const segments = [];
  for (const side of ['north', 'east', 'south']) {
    for (let i = 0; i < (A.x1 - A.x0) / A.segment; i++) {
      const s = i * A.segment, e = s + A.segment;
      const north = side === 'north', z = north ? A.z0 + A.railInset : A.z1 - A.railInset, x = A.x1 - A.railInset;
      segments.push(side === 'east'
        ? { id: segments.length, side, a: { x, z: A.z0 + s }, b: { x, z: A.z0 + e }, broken: false }
        : { id: segments.length, side, a: { x: A.x0 + s, z }, b: { x: A.x0 + e, z }, broken: false });
    }
  }

  let broken = 0, tilt = 0, sealed = false, version = 0;
  const yAt = x => A.floorY - (x - A.x0) * Math.tan(tilt * RAD);
  const segmentAt = (side, along) =>
    segments.find(s => s.side === side && along >= (side === 'east' ? s.a.z : s.a.x) - 1e-6 && along <= (side === 'east' ? s.b.z : s.b.x) + 1e-6);

  function breakCells(list) {
    const out = [];
    for (const c of list) {
      if (broken >= maxBroken) break;
      if (c.beam || c.broken) continue;
      c.broken = true; broken++;
      out.push(c);
    }
    if (out.length) version++;
    return out;
  }
  const nearestFirst = distance => cells
    .map(c => ({ c, d: distance(c) })).filter(e => e.d.hit).sort((p, q) => p.d.at - q.d.at || p.c.id - q.c.id).map(e => e.c);

  const api = {
    config: A, cells, segments,
    get version() { return version; },
    cellAt: cellOf,
    surfaceAt(x, z) {
      const cell = cellOf(x, z);
      return cell ? { y: yAt(x), kind: 'wood', broken: cell.broken, cell } : null;
    },

    // 以格心判定：格心在半徑再放寬 0.35 m 之內就破，讓直徑 3 m 的踏破對得上 1.6 m 的格子。
    breakCircle: (x, z, r) => breakCells(nearestFirst(c => {
      const at = Math.hypot(c.x - x, c.z - z);
      return { hit: at <= r + 0.35, at };
    })),
    breakLine(a, b, width) {
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1e-6;
      return breakCells(nearestFirst(c => {
        const at = ((c.x - a.x) * dx + (c.z - a.z) * dz) / len;
        const side = Math.abs((c.x - a.x) * dz - (c.z - a.z) * dx) / len;
        return { hit: at >= 0 && at <= len && side <= width / 2 + 0.2, at };
      }));
    },

    // arc：{ x, z, yaw, angle, radius, safeInner }。掃過的欄杆整段斷掉，回傳這次新斷的段。
    breakRailing(arc) {
      const hit = segments.filter(s => !s.broken && [0.1, 0.3, 0.5, 0.7, 0.9].some(k => hitTest(
        { kind: 'arc', angle: arc.angle, radius: arc.radius, safeInner: arc.safeInner }, arc, arc.yaw,
        { x: s.a.x + (s.b.x - s.a.x) * k, z: s.a.z + (s.b.z - s.a.z) * k, radius: 0 })));
      for (const s of hit) s.broken = true;
      if (hit.length) version++;
      return hit;
    },

    setTilt(deg) { tilt = deg; },
    tiltDeg: () => tilt,
    setSealed(on) { sealed = Boolean(on); },
    sealed: () => sealed,

    // 被擊退：沿 knock 方向滑，每 0.05 m 查一次腳下與欄杆。傾斜時往下坡滑得更遠、往上坡更短。
    slide(pos, knock) {
      const len = Math.hypot(knock.x, knock.z);
      if (!len || !knock.dist) return { pos: { ...pos }, fell: null };
      const ux = knock.x / len, uz = knock.z / len, k = tilt / A.tiltDeg;
      const mult = 1 + k * (ux > 0 ? ux * (A.downhill - 1) : -ux * (A.uphill - 1));
      const total = knock.dist * mult, edge = A.railInset + 0.35;
      let x = pos.x, z = pos.z, left = total;
      while (left > 0) {
        const s = Math.min(0.05, left); left -= s;
        let nx = x + ux * s, nz = z + uz * s;
        if (nx < A.x0 + 0.35) nx = A.x0 + 0.35;              // 西側接岩峰，擋得住人
        for (const [out, side, along] of [[nz < A.z0 + edge, 'north', nx], [nz > A.z1 - edge, 'south', nx], [nx > A.x1 - edge, 'east', nz]]) {
          if (!out) continue;
          const seg = segmentAt(side, along);
          if (seg?.broken) {
            const p = { x: nx + ux * 0.8, z: nz + uz * 0.8 };
            return { pos: { ...p, y: yAt(nx) }, fell: 'rim', segment: seg.id, travelled: total - left };
          }
          if (side === 'east') nx = A.x1 - edge; else nz = side === 'north' ? A.z0 + edge : A.z1 - edge;
        }
        x = nx; z = nz;
        if (cellOf(x, z)?.broken) return { pos: { x, y: yAt(x), z }, fell: 'hole', travelled: total - left };
      }
      return { pos: { x, y: yAt(x), z }, fell: null, travelled: total };
    },

    // 走路的邊界：欄杆擋人；欄杆斷了還留著地覆（底下那根橫木），走路跨不過去，只有被擊退才會翻出去。
    clampMove(from, to, radius = 0.35) {
      let { x, z } = to;
      const inside = from.x >= A.x0 - 1e-6;
      if (inside && x < A.x0 + radius && (sealed || Math.abs(z - A.entry.z) > A.entry.halfWidth - radius)) x = A.x0 + radius;
      if (x > A.x0 || inside) {
        const e = A.railInset + radius;
        if (x > A.x0 - 0.5) z = clamp(z, A.z0 + e, A.z1 - e);
        x = Math.min(x, A.x1 - e);
      }
      return { ...to, x, z };
    },

    // 離 (x, z) 最近、還沒破的落腳處；inset 是離格邊至少多遠。
    nearestSolid(x, z, inset = 0.3) {
      x = clamp(x, A.x0 + 0.5, A.x1 - 0.7); z = clamp(z, A.z0 + 0.7, A.z1 - 0.7);
      const home = cellOf(x, z);
      if (!home.broken) return { x, z };
      let best = null, bestD = Infinity;
      for (let iz = Math.max(0, home.iz - 2); iz <= Math.min(N - 1, home.iz + 2); iz++) {
        for (let ix = Math.max(0, home.ix - 2); ix <= Math.min(N - 1, home.ix + 2); ix++) {
          const c = cells[iz * N + ix];
          if (c.broken) continue;
          const half = A.cell / 2 - inset, px = clamp(x, c.x - half, c.x + half), pz = clamp(z, c.z - half, c.z + half);
          const d = Math.hypot(px - x, pz - z);
          if (d < bestD) { bestD = d; best = { x: px, z: pz }; }
        }
      }
      return best;
    },

    railingGaps: () => segments.filter(s => s.broken).map(s => ({ id: s.id, side: s.side, a: { ...s.a }, b: { ...s.b } })),
    brokenCells: () => cells.filter(c => c.broken),
    brokenFraction: () => broken / cells.length,
    ladderFor(x, z) {
      const l = A.ladders.reduce((p, q) => (Math.hypot(p.x - x, p.z - z) <= Math.hypot(q.x - x, q.z - z) ? p : q));
      return { x: l.x, y: yAt(l.x), z: l.z };
    },
    reset(keepDamage = false) {
      if (!keepDamage) {
        for (const c of cells) c.broken = false;
        for (const s of segments) s.broken = false;
        broken = 0; tilt = 0;
      }
      version++;
    }
  };
  return api;
}
