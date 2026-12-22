// ai_assisted: true · ai_role: 坂頂奧舞台的板面、樑、欄杆與破洞 · human_curator: "@iotya" · human_reviewed: false
// 傾斜的畫法：以西緣為軸轉，再沿板面方向拉長 1/cos。這樣板子的 x、z 與邏輯完全相同，只有高度變，洞的位置不會跟碰撞錯開。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { chamferBox, lathe, tube } from './geo-kit.js';
import { hitTest } from '../combat/hit.js';
import { BOSS } from './moves.js';
import { STAGE_POSTS } from '../config/zones.js';

const clamp = THREE.MathUtils.clamp;
const NEW = '#D9B37A', OLD = '#A9865A', FROST = '#E8EEF2', DARK = '#6b4f35';
// 各招落點變暗的程度。踏與搗會破板，最深；吼只是掀霜，最淺。
const SHADE = { open_roar: 0.16, arm_sweep: 0.22, return_palm: 0.34, stomp_break: 0.62, twin_stomp: 0.62, pillar_sweep: 0.26, pillar_slam: 0.62 };

const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const paint = (geo, color) => {
  const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
};
// 統一成非索引、只留共同屬性，才能合併。
function plain(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k);
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ay = Math.abs(n.getY(i)), ax = Math.abs(n.getX(i)), az = Math.abs(n.getZ(i));
    // 木紋沿 x 走：貼圖的 v 對應板長。
    if (ax > ay && ax > az) { uv[i * 2] = p.getZ(i); uv[i * 2 + 1] = p.getY(i); } else { uv[i * 2] = ay > az ? p.getZ(i) : p.getY(i); uv[i * 2 + 1] = p.getX(i) * 0.5; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
const merge = list => mergeGeometries(list.map(plain));

function woodTexture(make) {
  const c = make?.(256, 512), g = c?.getContext?.('2d');
  if (!g) return null;
  g.fillStyle = '#e6e0d6'; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 150; i++) {
    const x = hash(i, 1) * 256, d = 60 + hash(i, 2) * 90, b = (hash(i, 3) - 0.5) * 16;
    g.strokeStyle = `rgba(${d},${d * 0.78 | 0},${d * 0.55 | 0},${0.10 + hash(i, 4) * 0.26})`; g.lineWidth = 0.6 + hash(i, 5) * 2;
    g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + b, 170, x - b, 340, x, 512); g.stroke();
  }
  for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(70,46,28,.42)'; g.beginPath(); g.ellipse(hash(i, 7) * 256, hash(i, 8) * 512, 4, 9 + hash(i, 9) * 6, 0, 0, 7); g.fill(); }
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(244,248,252,${0.10 + hash(i, 11) * 0.22})`; g.beginPath(); g.arc(hash(i, 12) * 256, hash(i, 13) * 512, 2 + hash(i, 14) * 12, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function createArenaView(ctx, { arena, fx }) {
  const A = arena.config, N = A.n, group = new THREE.Group(), deck = new THREE.Group();
  group.name = 'inner-stage'; group.add(deck);
  // deck 的原點在西緣、板面高度；區域座標 (x − x0, y − floorY, z − z0)。
  deck.position.set(A.x0, A.floorY, A.z0);
  const map = woodTexture(ctx.makeCanvas);
  const wood = new THREE.MeshStandardMaterial({ map, roughness: 0.78, bumpMap: map, bumpScale: 0.8 });
  const woodV = new THREE.MeshStandardMaterial({ map, roughness: 0.8, vertexColors: true });
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), zero = new THREE.Matrix4().makeScale(0, 0, 0), c = new THREE.Color();
  const inst = (geo, mat, n, name, { cast = false, receive = true } = {}) => { const m = new THREE.InstancedMesh(geo, mat, n); m.name = name; m.castShadow = cast; m.receiveShadow = receive; m.frustumCulled = false; deck.add(m); return m; };
  const local = cell => [cell.x - A.x0, cell.z - A.z0];

  // ── 板：一格兩片，頂面在 y = 0 ──
  const plank = z => chamferBox(1.585, 0.18, 0.785, 0.022).translate(0, -0.09, z);
  const boards = inst(merge([plank(-0.4), plank(0.4)]), wood, N * N, 'boards');
  const base = arena.cells.map(cell => {
    const r = hash(cell.ix, cell.iz), f = 0.12 + 0.30 * hash(cell.ix * 0.37 + 5, cell.iz * 0.61);
    return new THREE.Color(OLD).lerp(new THREE.Color(NEW), 0.30 + r * 0.35).lerp(new THREE.Color(FROST), f).multiplyScalar(cell.beam ? 0.93 : 1);
  });
  const jitter = arena.cells.map(cell => (hash(cell.iz, cell.ix + 9) - 0.5) * 0.012), dark = new Float32Array(N * N), dip = new Float32Array(N * N);
  // 樑正上方的板有木栓頭：看得懂的人就知道哪裡永遠踩得住。
  const solid = arena.cells.filter(cell => cell.beam);
  const pegs = inst(plain(new THREE.CylinderGeometry(0.055, 0.06, 0.03, 7)), wood, solid.length * 2, 'pegs');
  solid.forEach((cell, i) => { const [x, z] = local(cell); for (const k of [0, 1]) { pegs.setMatrixAt(i * 2 + k, M.makeTranslation(x + (k ? 0.55 : -0.55), 0.01, z + (k ? 0.4 : -0.4))); pegs.setColorAt(i * 2 + k, c.set('#5d432c')); } });

  function placeBoard(cell) {
    const i = cell.id, [x, z] = local(cell);
    if (cell.broken) return boards.setMatrixAt(i, zero);
    q.setFromAxisAngle(Y, hash(cell.iz, cell.ix) > 0.5 ? Math.PI : 0);
    boards.setMatrixAt(i, M.compose(p.set(x, jitter[i] - dip[i], z), q, s.set(1, 1, 1)));
  }
  const tint = i => boards.setColorAt(i, c.copy(base[i]).multiplyScalar(1 - dark[i]));

  // ── 大樑（雙向）、五公尺下的橫木、外緣的封邊 ──
  const span = A.x1 - A.x0, beams = [];
  for (let i = 0; i < N; i += A.beamEvery) {
    const at = (i + 0.5) * A.cell;
    beams.push([span / 2, -0.46, at, span, 0.52, 0.36, '#7d6042'], [at, -0.78, span / 2, 0.36, 0.46, span, '#6f5439']);
    beams.push([span / 2, A.beamY - A.floorY, at, span, 0.34, 0.26, '#4e3c2b'], [at, A.beamY - A.floorY - 0.3, span / 2, 0.26, 0.34, span, '#463626']);
  }
  for (const z of [-0.06, span + 0.06]) beams.push([span / 2, -0.17, z, span + 0.4, 0.34, 0.16, '#8a6b48']);
  beams.push([span + 0.06, -0.17, span / 2, 0.16, 0.34, span + 0.4, '#8a6b48']);
  const beamMesh = inst(plain(chamferBox(1, 1, 1, 0.06)), wood, beams.length, 'beams', { cast: false });
  beams.forEach(([x, y, z, w, h, d, col], i) => { beamMesh.setMatrixAt(i, M.compose(p.set(x, y, z), q.identity(), s.set(w, h, d))); beamMesh.setColorAt(i, c.set(col)); });

  // ── 破洞邊緣的斷板 ──
  const stubGeo = plain(chamferBox(0.34, 0.15, 0.72, 0.02, v => { if (v.x > 0) v.x += 0.16 * Math.sin(v.z * 23) - 0.02; v.y -= Math.max(0, v.x) * 0.25; }));
  const maxStub = Math.floor(N * N * A.maxBroken) * 4 + 8, splinters = inst(stubGeo, wood, maxStub, 'splinters');

  // ── 欄杆 ──
  const post = merge([
    paint(new THREE.CylinderGeometry(0.10, 0.11, 1.22, 10).translate(0, 0.61, 0), OLD), paint(chamferBox(0.30, 0.10, 0.30, 0.03).translate(0, 0.05, 0), DARK),
    paint(lathe([[0.115, 1.20], [0.12, 1.26], [0.075, 1.30], [0.125, 1.40], [0.09, 1.50], [0.02, 1.60]], 10), '#5b6470')
  ]);
  const base4 = L => paint(chamferBox(L, 0.16, 0.18, 0.03).translate(0, 0.10, 0), DARK);
  const rail = merge([
    paint(new THREE.CylinderGeometry(0.075, 0.075, 3.84, 8).rotateZ(Math.PI / 2).translate(0, 1.06, 0), NEW), paint(chamferBox(3.84, 0.09, 0.12, 0.02).translate(0, 0.70, 0), OLD), base4(3.8),
    ...[-1.0, 0, 1.0].map(x => paint(chamferBox(0.11, 0.54, 0.11, 0.02).translate(x, 0.42, 0), OLD)), ...[-1.0, 0, 1.0].map(x => paint(chamferBox(0.20, 0.13, 0.14, 0.03).translate(x, 0.84, 0), DARK))
  ]);
  const snap = (len, k) => v => { if (v.x * k < 0) v.x += -k * 0.12 * Math.sin(v.y * 41 + v.z * 57); };
  const railStub = merge([base4(3.8), ...[-1, 1].flatMap(k => [
    paint(chamferBox(0.46, 0.12, 0.12, 0.02, snap(0.46, k)).rotateZ(-k * -0.10).translate(k * 1.70, 1.03, 0), NEW), paint(chamferBox(0.34, 0.09, 0.11, 0.02, snap(0.34, k)).translate(k * 1.76, 0.69, 0), OLD)
  ])]);
  const segs = arena.segments, rails = inst(rail, woodV, segs.length, 'rails', { cast: true }), stubs = inst(railStub, woodV, segs.length, 'rail-stubs');
  const spots = new Map();
  const segM = seg => {
    const x = (seg.a.x + seg.b.x) / 2 - A.x0, z = (seg.a.z + seg.b.z) / 2 - A.z0;
    return M.compose(p.set(x, 0, z), q.setFromAxisAngle(Y, seg.side === 'east' ? Math.PI / 2 : 0), s.set(1, 1, 1));
  };
  for (const seg of segs) for (const e of [seg.a, seg.b]) {
    const x = Math.min(e.x, A.x1 - A.railInset), z = clamp(e.z, A.z0 + A.railInset, A.z1 - A.railInset);
    spots.set(`${x.toFixed(2)},${z.toFixed(2)}`, [x - A.x0, z - A.z0]);
  }
  const posts = inst(post, woodV, spots.size, 'posts', { cast: true });
  [...spots.values()].forEach(([x, z], i) => { const corner = x > span - 1 && (z < 1 || z > span - 1); posts.setMatrixAt(i, M.compose(p.set(x, 0, z), q.identity(), s.setScalar(corner ? 1.35 : 1))); });

  // ── 板底立柱的上段：跟著板面傾，插在固定的下段裡（下段在 world/gates.js） ──
  const legs = inst(plain(new THREE.CylinderGeometry(0.4, 0.4, 1, 12).translate(0, -0.5, 0)), wood, STAGE_POSTS.length, 'legs');
  STAGE_POSTS.forEach((o, i) => { legs.setMatrixAt(i, M.compose(p.set(o.x - A.x0, -0.5, -o.y - A.z0), q.identity(), s.set(1, A.floorY - 0.5 - o.top + 0.8, 1))); legs.setColorAt(i, c.set('#8d6f49')); });

  // ── 兩根會被拔走的支柱：柱頭高出欄杆，從一開始就看得到 ──
  const band = (y, r = 0.345, h = 0.16) => paint(new THREE.CylinderGeometry(r, r, h, 12).translate(0, y, 0), '#4a5563');
  const pillar = merge([
    paint(lathe([[0.27, -10.5], [0.30, -4], [0.32, -0.4], [0.31, 1.9], [0.27, 2.25]], 12), OLD), band(2.1, 0.33), band(0.5), band(-2.4), band(-5.4),
    paint(new THREE.CylinderGeometry(0.225, 0.225, 0.3, 12).translate(0, 2.33, 0), '#465160')
  ]);
  const pillars = inst(pillar, woodV, 2, 'pull-pillars', { cast: true });
  const pillarX = BOSS.pull.edgeX + 2.36 - A.x0;

  // ── 開戰後垂在入口的注連繩：告訴玩家現在出不去 ──
  const z0 = A.entry.z - A.z0, rope = new THREE.Mesh(merge([
    paint(tube([[0.1, 1.9, z0 - 2.5], [0.1, 1.45, z0 - 1.2], [0.1, 1.32, z0], [0.1, 1.45, z0 + 1.2], [0.1, 1.9, z0 + 2.5]], 0.085, 22, 6), '#B8955A'),
    ...[-2.5, 2.5].map(z => paint(new THREE.CylinderGeometry(0.09, 0.10, 2.1, 8).translate(0.1, 1.05, z0 + z), DARK)),
    ...[-1.5, -0.5, 0.5, 1.5].map(z => paint(chamferBox(0.03, 0.46, 0.20, 0.01).translate(0.1, 1.12 - Math.abs(z) * -0.06, z0 + z), '#d8d2c2'))
  ]), woodV);
  rope.name = 'entry-rope'; rope.visible = false; rope.castShadow = true;
  deck.add(rope);

  let version = -1, tiltShown = null, shaded = false, rippling = false;
  const waves = [];

  function rebuild() {
    version = arena.version;
    let n = 0;
    for (const cell of arena.cells) {
      placeBoard(cell);
      if (!cell.broken) continue;
      const [x, z] = local(cell);
      for (const [dx, dz, turn] of [[-1, 0, 0], [1, 0, Math.PI], [0, -1, -Math.PI / 2], [0, 1, Math.PI / 2]]) {
        const o = arena.cells[(cell.iz + dz) * N + cell.ix + dx];
        if (!o || o.broken) continue;
        splinters.setMatrixAt(n, M.compose(p.set(x + dx * 0.72, -0.085, z + dz * 0.72), q.setFromAxisAngle(Y, turn), s.set(0.7 + hash(cell.id, turn) * 0.8, 1, 1.5)));
        splinters.setColorAt(n++, c.copy(base[o.id]).multiplyScalar(0.8));
      }
    }
    splinters.count = Math.max(1, n);
    if (!n) { splinters.setMatrixAt(0, zero); splinters.setColorAt(0, c.set(OLD)); }
    for (const seg of segs) { rails.setMatrixAt(seg.id, seg.broken ? zero : segM(seg)); stubs.setMatrixAt(seg.id, seg.broken ? segM(seg) : zero); }
    for (const m of [boards, splinters, rails, stubs]) m.instanceMatrix.needsUpdate = true;
    splinters.instanceColor.needsUpdate = true;
  }
  arena.cells.forEach((_, i) => tint(i));
  rebuild();

  return {
    group, deck,
    counts: { boards: N * N },
    // 踩下去的板：以撞擊點為心下陷再彈回，amp 公尺。
    thump(x, z, amp = 0.05, radius = 1.6) { waves.push({ x, z, amp, radius, t: 0 }); if (waves.length > 8) waves.shift(); },
    onEvent(e) {
      if (e.type === 'boss-step') { this.thump(e.x, e.z, 0.05, 1.5); return; }
      if (e.type === 'boss-strike' && !e.harmless && /stomp|slam/.test(e.moveId)) this.thump(e.x, e.z, 0.11, 5);
      if (e.type === 'board-break') for (const cell of e.cells) {
        fx.shards({ x: cell.x, y: cell.y + 0.05, z: cell.z, n: 8, up: 4.2, out: 1.6, size: 0.62, color: hash(cell.id) > 0.5 ? NEW : OLD });
        fx.puff({ x: cell.x, y: cell.y + 0.2, z: cell.z, n: 5, spread: 0.6, v: [0, 1.1, 0], jitter: 0.8, size: 0.6, life: 1.1, alpha: 0.3 });
      }
      if (e.type === 'rail-break') for (const seg of e.segments) for (const k of [0.2, 0.5, 0.8]) {
        const x = seg.a.x + (seg.b.x - seg.a.x) * k, z = seg.a.z + (seg.b.z - seg.a.z) * k, out = seg.side === 'east' ? [6, 0] : [0, seg.side === 'north' ? -6 : 6];
        fx.shards({ x, y: (arena.surfaceAt(Math.min(x, A.x1), z)?.y ?? A.floorY) + 0.8, z, n: 5, up: 3, out: 1.6, size: 0.9, color: NEW, dir: out });
      }
    },
    update(dt, state) {
      if (version !== arena.version) rebuild();
      const tilt = arena.tiltDeg() * Math.PI / 180;
      if (tilt !== tiltShown) { tiltShown = tilt; deck.rotation.z = -tilt; deck.scale.x = 1 / Math.cos(tilt); }
      rope.visible = arena.sealed();
      const gone = state?.poles || state?.sequence?.type === 'pull' && state.sequence.stage === 'pull';
      BOSS.pull.z.forEach((z, i) => pillars.setMatrixAt(i, gone ? zero : M.makeTranslation(pillarX, 0, z - A.z0)));
      pillars.instanceMatrix.needsUpdate = true;

      // 落點變暗：漸暗到出手那一刻，再放掉。
      const threats = state?.threats ?? [];
      if (threats.length || shaded) {
        shaded = false;
        for (const cell of arena.cells) {
          let want = 0;
          for (const t of threats) {
            const near = { x: cell.x, z: cell.z, radius: 0.45 };
            if (!hitTest(t.shape, t, t.yaw, near)) continue;
            // 雙踏與搗地由近往遠依序變暗，看得出方向；踏破的中心（會破的那幾格）最深。
            const far = Math.hypot(cell.x - t.x, cell.z - t.z), order = t.shape.kind === 'line' ? clamp(t.progress * 1.8 - far / t.shape.length * 0.8, 0, 1) : clamp(t.progress * 1.6, 0, 1);
            const core = t.core ? (far <= t.core + 0.35 ? 1 : 0.55) : 1;
            want = Math.max(want, (SHADE[t.moveId] ?? 0.3) * order * core);
          }
          const i = cell.id, now = dark[i] + (want - dark[i]) * Math.min(1, dt * (want > dark[i] ? 16 : 5));
          if (Math.abs(now - dark[i]) > 0.002 || want) { dark[i] = now; tint(i); shaded = true; } else if (dark[i]) { dark[i] = 0; tint(i); }
        }
        boards.instanceColor.needsUpdate = true;
      }

      if (waves.length || rippling) {
        rippling = waves.length > 0;
        for (let i = waves.length; i--;) if ((waves[i].t += dt) > 0.7) waves.splice(i, 1);
        for (const cell of arena.cells) {
          let d = 0;
          for (const w of waves) {
            const r = Math.hypot(cell.x - w.x, cell.z - w.z), age = w.t - r / 26;
            if (r < w.radius * 1.6 && age > 0) d += w.amp * Math.max(0, 1 - r / (w.radius * 1.6)) * Math.exp(-age * 8) * Math.cos(age * 26);
          }
          if (d !== dip[cell.id]) { dip[cell.id] = d; placeBoard(cell); }
        }
        boards.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() { deck.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.dispose?.(); } }); wood.dispose(); woodV.dispose(); map?.dispose(); }
  };
}
