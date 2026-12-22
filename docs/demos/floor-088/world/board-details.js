// 板的近距細節（玩家 12 m 內）：扣件、巢板的青邊、啞板楔頭、粉筆記號；以及兩處試敲的樣板。
import * as THREE from 'three';
import { Batch } from './geo.js';
import { SAMPLE_BOARDS } from '../logic/world-plan.js';
import { hash2 } from '../logic/rng.js';
import { PALETTE as P } from '../config/look.js';

const CAP = 400, MARKS = { tuned: 0, detuned_sharp: 1, detuned_flat: 2, nest: 3, frost_muffled: 4 };
function chalkAtlas(make) {
  const c = make?.(640, 128); if (!c) return null;
  const g = c.getContext('2d'); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 11; g.lineCap = 'round'; g.lineJoin = 'round';
  const at = (i, pts, close) => { g.beginPath(); pts.forEach(([x, y], k) => g[k ? 'lineTo' : 'moveTo'](i * 128 + x, y)); if (close) g.closePath(); g.stroke(); };
  at(0, [[34, 66], [56, 90], [96, 38]]); at(1, [[34, 78], [64, 34], [94, 78]]); at(1, [[40, 98], [88, 98]]); at(2, [[34, 46], [64, 92], [94, 46]]); at(2, [[40, 28], [88, 28]]);
  g.beginPath(); g.arc(3 * 128 + 64, 64, 34, 0, 7); g.stroke(); g.beginPath(); g.arc(3 * 128 + 64, 64, 7, 0, 7); g.fill(); at(4, [[32, 48], [96, 48]]); at(4, [[40, 70], [88, 70]]); at(4, [[50, 92], [78, 92]]);
  return c;
}
export function createBoardDetails(ctx, plan, mats) {
  const group = new THREE.Group(); group.name = 'board-details';
  const { field } = plan, o = new THREE.Object3D(), c = new THREE.Color(), unit = new Batch(1); unit.tint('#ffffff', 0).box(1, 1, 1, 0.12);
  const pool = new THREE.InstancedMesh(unit.geometry(), mats.rivet, CAP); pool.count = 0; pool.frustumCulled = false; pool.receiveShadow = true; pool.name = 'details:pool'; group.add(pool);
  const cv = chalkAtlas(ctx.makeCanvas), tex = cv ? new THREE.CanvasTexture(cv) : null;
  const markGeo = new THREE.PlaneGeometry(0.42, 0.42); markGeo.rotateX(-Math.PI / 2);
  const kinds = new THREE.InstancedBufferAttribute(new Float32Array(128), 1); markGeo.setAttribute('aKind', kinds);
  const chalk = new THREE.InstancedMesh(markGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uMap: { value: tex } },
    vertexShader: 'attribute float aKind; varying vec2 vUv; void main(){ vUv = vec2((uv.x + aKind) / 5., uv.y); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform sampler2D uMap; varying vec2 vUv; void main(){ float a = texture2D(uMap, vUv).a; if (a < .05) discard; gl_FragColor = vec4(vec3(.93, .95, 1.), a * .85); \n#include <colorspace_fragment>\n }' }), 128);
  chalk.count = 0; chalk.frustumCulled = false; chalk.name = 'details:chalk'; group.add(chalk);

  // 樣板：板屋門口與石階口試音架
  const bg = new Batch(2); bg.tint('#ffffff', 0).push(0, 0, 0, 0, 0, 0).box(0.8, 0.09, 1.0, 0.015).pop();
  const rackGeo = new Batch(3); rackGeo.tint('#ffffff', 0).box(1.0, 0.72, 0.09, 0.015);
  const samples = [...SAMPLE_BOARDS.shop.map(([x, y, z], i) => ({ id: `shop-${i}`, x, y, z: z + 0.745, state: SAMPLE_BOARDS.states[i], flat: true })), ...SAMPLE_BOARDS.rack.map(([x, y, z], i) => ({ id: `rack-${i}`, x, y, z: z + 1.02, state: SAMPLE_BOARDS.states[i], flat: false }))];
  const flat = new THREE.InstancedMesh(bg.geometry(), mats.instHinoki, 3), hung = new THREE.InstancedMesh(rackGeo.geometry(), mats.instHinoki, 3), fit = new THREE.InstancedMesh(pool.geometry, mats.rivet, 40);
  let f = 0;
  const knock = new Map();
  const place = () => {
    f = 0;
    samples.forEach((s, i) => {
      const m = s.flat ? flat : hung, j = i % 3, k = knock.get(s.id) ?? 0;
      o.position.set(s.x, s.z - k * 0.02, -s.y - (s.flat ? 0 : k * 0.03)); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); m.setMatrixAt(j, o.matrix);
      m.setColorAt(j, c.set(s.state === 'nest' ? '#b59c6c' : P.hinokiNew).multiplyScalar(0.95 - j * 0.05));
      // 扣件：正音在板端、偏高靠中間；巢板邊縫發青
      const inset = s.state === 'detuned_sharp' ? 0.2 : 0.4, add = (dx, dy, dz, sx, sy, sz, col) => { o.position.set(s.x + dx, s.z + dy, -s.y + dz); o.scale.set(sx, sy, sz); o.updateMatrix(); fit.setMatrixAt(f, o.matrix); fit.setColorAt(f++, c.set(col)); };
      for (const e of [-1, 1]) for (const g of [-1, 1]) s.flat ? add(g * 0.2, 0.05, e * inset, 0.1, 0.03, 0.05, P.rivet) : add(e * inset, g * 0.2, 0.05, 0.05, 0.1, 0.03, P.rivet);
      if (s.state === 'nest') for (const e of [-1, 1]) s.flat ? add(e * 0.39, 0.035, 0, 0.03, 0.05, 0.96, P.moss) : add(0, e * 0.35, 0.03, 0.96, 0.03, 0.05, P.moss);
    });
    fit.count = f; for (const m of [flat, hung, fit]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  };
  place();
  for (const [m, n] of [[flat, 'flat'], [hung, 'hung'], [fit, 'fittings']]) { m.name = `samples:${n}`; m.castShadow = m !== fit; m.receiveShadow = true; m.frustumCulled = false; group.add(m); }

  let lastKey = '', dirty = true, marks = {};
  function rebuild(px, pz, reading) {
    let n = 0;
    const put = (x, y, z, sx, sy, sz, yaw, col) => { if (n >= CAP) return; o.position.set(x, y, z); o.rotation.set(0, yaw, 0); o.scale.set(sx, sy, sz); o.updateMatrix(); pool.setMatrixAt(n, o.matrix); pool.setColorAt(n++, c.set(col)); };
    const list = field.nearby(px, pz, 12).filter((p) => p.material === 'wood').sort((a, b) => (field.isHighlight(b) || b.state === 'wedged') - (field.isHighlight(a) || a.state === 'wedged') || (a.x - px) ** 2 + (a.z - pz) ** 2 - (b.x - px) ** 2 - (b.z - pz) ** 2);
    for (const p of list) {
      const j = (k) => hash2(p.ix, p.iy, 60 + k) - 0.5, sharp = p.state === 'detuned_sharp', loose = p.state === 'detuned_flat', end = sharp ? 0.42 : 0.74, tone = sharp ? '#b9c6d4' : loose ? '#6b5a4a' : '#8f9aa8';
      if (p.state === 'nest') for (const s of [-1, 1]) { put(p.x + s * 0.43, p.y + 0.004, p.z, 0.035, 0.035, 1.7, 0, P.moss); put(p.x, p.y + 0.004, p.z + s * 0.87, 0.82, 0.035, 0.035, 0, P.moss); }
      if (p.state === 'wedged') for (const s of [-1, 1]) put(p.x + s * 0.44, p.y + 0.05, p.z + s * 0.4, 0.05, 0.13, 0.16, 0.1 * s, '#e0bd86');
      for (const s of [-1, 1]) for (const e of [-1, 1]) put(p.x + s * 0.24, p.y + 0.006, p.z + e * end, 0.09, 0.022, 0.045, loose ? (j(s + e * 2 + 3)) * 1.6 : j(1) * 0.1, tone);
      if (n > CAP - 8) break;
    }
    pool.count = n; pool.instanceMatrix.needsUpdate = true; if (pool.instanceColor) pool.instanceColor.needsUpdate = true;
    let m = 0;
    for (const [id, state] of Object.entries(marks)) { const p = plan.plateById(id); if (!p || m >= 128) continue; o.position.set(p.x, p.y + 0.012, p.z + 0.1); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); chalk.setMatrixAt(m, o.matrix); kinds.setX(m++, MARKS[state] ?? 0); }
    chalk.count = m; chalk.instanceMatrix.needsUpdate = kinds.needsUpdate = true;
    return reading;
  }
  return {
    group, samples,
    setMarks(m) { marks = m; dirty = true; },
    invalidate() { dirty = true; },
    knock(id) { knock.set(id, 1); },
    update(dt, state) {
      const { x, z } = state.player, key = `${Math.round(x / 1.5)}:${Math.round(z / 1.5)}`;
      const inField = z < -240 && z > -440; pool.visible = inField;
      if (inField && (dirty || key !== lastKey)) { rebuild(x, z, state.reading); lastKey = key; dirty = false; }
      if (knock.size) { for (const [k, v] of knock) { const q = v - dt * 5; if (q <= 0) knock.delete(k); else knock.set(k, q); } place(); }
    },
  };
}
