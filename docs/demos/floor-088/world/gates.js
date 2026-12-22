// 坂口燈棚、千門坂的朱門與石階、回望隙、最後一門前的平台、登層鋼柱。
import * as THREE from 'three';
import { Batch, Kit } from './geo.js';
import { splitInstanced } from './chunks.js';
import { addRoof } from './roof.js';
import { floorRect, floorQuad, stoneRail, courtWall } from './paths.js';
import { SLOPE_MOUTH as SM, THOUSAND_GATES as G, LAST_GATE, INNER_STAGE, STAGE_POSTS, CEILING_Z } from '../config/zones.js';
import { SHEDS } from '../logic/world-plan.js';
import { SUN_DIR, PALETTE as P } from '../config/look.js';
import { createRng, hash2 } from '../logic/rng.js';
import { signCanvas } from './canvas-textures.js';

const HALF = G.width / 2 + G.postRadius;

/** 笠木：兩端微翹、略寬，上下兩色分成兩個網格。 */
function kasagi(w, h, d, lift, n = 8) {
  const b = new Batch(12), P0 = (i, y, s) => { const u = i / n * 2 - 1; return new THREE.Vector3(u * w / 2, y + lift * Math.abs(u) ** 2.6, s * d / 2 * (1 + 0.1 * Math.abs(u) ** 3)); };
  const q = (a, c, e, f) => b.poly([a, c, e, f], [1, 0, 0]);
  for (let i = 0; i < n; i++) {
    q(P0(i, h, 1), P0(i + 1, h, 1), P0(i + 1, h, -1), P0(i, h, -1)); q(P0(i, 0, -1), P0(i + 1, 0, -1), P0(i + 1, 0, 1), P0(i, 0, 1));
    q(P0(i, 0, 1), P0(i + 1, 0, 1), P0(i + 1, h, 1), P0(i, h, 1)); q(P0(i + 1, 0, -1), P0(i, 0, -1), P0(i, h, -1), P0(i + 1, h, -1));
  }
  q(P0(0, 0, -1), P0(0, 0, 1), P0(0, h, 1), P0(0, h, -1)); q(P0(n, 0, 1), P0(n, 0, -1), P0(n, h, -1), P0(n, h, 1));
  return b.geometry();
}

export function createGates(ctx, plan, mats, lanterns) {
  const group = new THREE.Group(); group.name = 'gates';
  const { gatePath: path } = plan, gates = path.gates, o = new THREE.Object3D(), c = new THREE.Color(), n = gates.length;
  const part = (geo, mat, count, name, cast = true) => { const m = new THREE.InstancedMesh(geo, mat, count); m.name = `gates:${name}`; m.castShadow = cast; m.receiveShadow = true; group.add(m); return m; };
  const geo = (fn) => { const b = new Batch(13); b.tint('#ffffff', 0); fn(b); return b.geometry(); };
  // 一座門的部件，局部原點在門中央地面、門面朝 ±Z
  const H = G.clearHeight, posts = part(geo((b) => { for (const s of [-1, 1]) b.push(s * HALF, (H + 0.5) / 2 - 0.3, 0, 0, 0, s * 0.012).cyl(G.postRadius * 0.92, G.postRadius, H + 1.1, 12, false).pop(); }), mats.gateRed, n, 'posts');
  const roots = part(geo((b) => { for (const s of [-1, 1]) { b.push(s * HALF, 0.1, 0).cyl(0.215, 0.23, 0.82, 12, true).pop(); b.push(s * HALF, 0.53, 0).cyl(0.2, 0.215, 0.05, 12, true).pop(); } }), mats.instLacquer, n, 'roots');
  const tops = part(kasagi(5.3, 0.2, 0.42, 0.2), mats.gateRed, n, 'kasagi');
  const caps = part(kasagi(5.55, 0.1, 0.56, 0.21), mats.instLacquer, n, 'caps');
  const ties = part(geo((b) => { b.box(4.5, 0.24, 0.15, 0.025); for (const s of [-1, 1]) for (const k of [-1, 1]) b.push(s * HALF + k * 0.25, 0.13, 0, 0, 0, k * 0.2).box(0.24, 0.09, 0.11, 0).pop(); b.push(0, 0.35, 0).box(0.26, 0.44, 0.13, 0.025).pop(); }), mats.gateRed, n, 'nuki');
  const red = new THREE.Color(P.vermilion), shade = new THREE.Color(P.vermilionShade), black = new THREE.Color(P.lacquer);
  const set = (m, i, x, y, z, yaw, sx = 1, sy = 1, sz = 1, roll = 0) => { o.position.set(x, y, z); o.rotation.set(0, yaw, roll, 'YXZ'); o.scale.set(sx, sy, sz); o.updateMatrix(); m.setMatrixAt(i, o.matrix); };
  const lampOf = new Map();
  gates.forEach((g, i) => {
    const big = g.first ? 1.32 : g.last ? 1.18 : 1, t = g.tall, top = (H + 0.42) * t;
    set(posts, i, g.x, g.y, g.z, g.yaw, 1, t, 1, g.tilt); set(roots, i, g.x, g.y, g.z, g.yaw, 1, 1 + (g.tone - 0.5) * 0.3, 1);
    set(tops, i, g.x, g.y + top, g.z, g.yaw, big, big, big, g.tilt); set(caps, i, g.x, g.y + top + 0.2 * big, g.z, g.yaw, big, big, big, g.tilt);
    set(ties, i, g.x, g.y + H * t * 0.955 - (g.first ? 0.35 : 0) + 0.12, g.z, g.yaw, 1, 1, 1, g.tilt);
    c.copy(red).lerp(shade, g.tone * 0.42).multiplyScalar(0.9 + g.tone * 0.2);
    for (const m of [posts, tops, ties]) m.setColorAt(i, c);
    for (const m of [roots, caps]) m.setColorAt(i, black);
    if (g.lamp) lampOf.set(g.index, lanterns.add(g.x, -g.z, g.y + H * t * 0.95 - 0.02, { on: g.litByDefault, scale: 1.1, tag: 'gate' }));
  });
  // 遠處的門：柱腳少分段、笠木少分段、貫木不倒角
  const farRoots = geo((b) => { for (const s of [-1, 1]) b.push(s * HALF, 0.12, 0).cyl(0.212, 0.23, 0.87, 7, false).pop(); }), farTies = geo((b) => { b.box(4.5, 0.24, 0.15, 0); b.push(0, 0.35, 0).box(0.26, 0.44, 0.13, 0).pop(); });
  const cells = [splitInstanced(posts, group, { size: 105 }), splitInstanced(roots, group, { size: 105, far: farRoots, farAt: 20 }), splitInstanced(ties, group, { size: 105, far: farTies, farAt: 20 }), splitInstanced(tops, group, { size: 105, far: kasagi(5.3, 0.2, 0.42, 0.2, 4), farAt: 30 }), splitInstanced(caps, group, { size: 105, far: kasagi(5.55, 0.1, 0.56, 0.21, 4), farAt: 30 })];
  for (const m of [posts, roots, tops, caps, ties]) m.removeFromParent();

  // 石階路面：一級一塊，略寬於門
  const slab = part(geo((b) => b.push(0, -0.5, 0).box(1, 1, 1, 0.03).pop()), mats.instStone, path.treads.length * 3, 'treads');
  let k = 0;
  for (const t of path.treads) for (let j = 0; j < 3; j++) {   // 長踏面拆三段，轉彎才貼得住
    const s0 = t.s0 + (t.s1 - t.s0) * j / 3, s1 = t.s0 + (t.s1 - t.s0) * (j + 1) / 3, p = path.at((s0 + s1) / 2), w = (G.width / 2 + G.shoulder) * 2;
    set(slab, k, p.x, t.y - (j ? 0.004 : 0), -p.y, Math.atan2(-p.tx, p.ty), w, 0.7, (s1 - s0) + 0.42);
    slab.setColorAt(k, c.set(hash2(k, 4, 9) < 0.4 ? P.stone : P.stoneDark).multiplyScalar(0.82 + hash2(k, 5, 9) * 0.28)); k++;
  }
  slab.computeBoundingSphere();

  const kit = new Kit(mats, 91), R = SM.rect, rng = createRng(8840);
  floorRect(kit, 'paving', P.stone, R);
  kit.piece('stone', P.stoneDark, 24.4, 2.4, 12.4, 0, R.z - 1.22, -440, { bevel: 0.06 });
  for (const [a, b] of [[[R.x0, R.y0], [R.x0, R.y1]], [[R.x1, R.y0], [R.x1, R.y1]], [[R.x0, R.y1], [-2.3, R.y1]], [[2.3, R.y1], [R.x1, R.y1]]]) courtWall(kit, a, b, { z: R.z, h: 1.25 });
  // 三間棚
  for (const [i, s] of SHEDS.entries()) {
    kit.frame(s.x, R.z, -s.y, s.yaw);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { kit.post('wood', '#5b4632', 0.09, s.h, a * s.w / 2 * 0.92, 0, b * s.d / 2 * 0.92, { seg: 8 }); kit.piece('slab', P.stone, 0.32, 0.12, 0.32, a * s.w / 2 * 0.92, 0.04, b * s.d / 2 * 0.92, { bevel: 0.03 }); }
    for (const b of [-1, 1]) kit.piece('wood', '#5b4632', s.w, 0.14, 0.12, 0, s.h - 0.08, b * s.d / 2 * 0.92, { bevel: 0.02 });
    for (const a of [-1, 1]) kit.piece('wood', '#5b4632', 0.12, 0.14, s.d, a * s.w / 2 * 0.92, s.h - 0.16, 0, { bevel: 0.02 });
    for (let r = 0; r < 8; r++) kit.piece('wood', '#6d5136', s.w * 0.92, 0.26, 0.05, 0, 0.18 + r * 0.29, s.d / 2 * 0.92, { bevel: 0.01, jitter: 0.18 });
    addRoof(kit, { width: s.w + 1.0, depth: s.d + 1.3, rise: 1.05, lift: 0.28, y: s.h + 0.1, ridge: 0.2, thick: 0.1, wood: '#5b4632' });
    if (i) for (let q = 0; q < 6; q++) kit.piece('wood', q % 2 ? '#7a5b3c' : '#6d5136', 0.62, 0.42, 0.46, -s.w * 0.3 + (q % 3) * 0.72, 0.21 + Math.floor(q / 3) * 0.43, s.d * 0.24, { yaw: (rng() - 0.5) * 0.24, bevel: 0.025 });
    kit.end();
  }
  for (const [x, y, z] of [[-6.5, 442.6, 14.6], [-6.5, 440.0, 14.6], [-7.3, 436.4, 14.2], [7.6, 442.6, 14.3]]) lanterns.add(x, y, z, { scale: 1 });
  // 帳桌：桌、攤開的帳本、燈油壺、硯
  kit.piece('wood', '#6d5136', 0.84, 0.08, 2.2, -6.7, R.z + 0.86, -440.2, { bevel: 0.02 });
  for (const a of [-1, 1]) for (const b of [-1, 1]) kit.piece('wood', '#5b4632', 0.09, 0.84, 0.09, -6.7 + a * 0.33, R.z + 0.42, -440.2 + b * 0.98, { bevel: 0.015 });
  for (const s of [-1, 1]) kit.piece('plaster', '#efe5cd', 0.34, 0.035, 0.24, -6.92, R.z + 0.925, -440.2 + s * 0.123, { roll: 0, pitch: s * 0.09, bevel: 0.006 });
  for (let r = 0; r < 7; r++) for (const s of [-1, 1]) kit.piece('wood', '#241a14', 0.2 + rng() * 0.08, 0.003, 0.009, -6.94, R.z + 0.948, -440.2 + s * (0.03 + r * 0.028), { bevel: 0 });
  kit.post('bronze', P.bronze, 0.09, 0.2, -6.6, R.z + 0.9, -439.5, { top: 0.05, seg: 12 }); kit.piece('stone', '#22252b', 0.22, 0.05, 0.14, -6.55, R.z + 0.92, -440.85, { bevel: 0.015 });
  // 夜燈架：十二個掛鉤，三盞亮著
  for (const s of [-1, 1]) kit.piece('wood', P.townWood, 0.14, 2.5, 0.14, 8 + s * 1.85, R.z + 1.2, -438, { bevel: 0.02 });
  for (const z of [1.45, 2.35]) kit.piece('wood', P.townWood, 4.1, 0.1, 0.12, 8, R.z + z, -438, { bevel: 0.02 });
  kit.piece('tile', P.tile, 4.5, 0.08, 0.7, 8, R.z + 2.55, -438, { bevel: 0.03 });
  for (let i = 0; i < 12; i++) { const x = 6.42 + (i % 6) * 0.63, z = R.z + (i < 6 ? 2.28 : 1.38); kit.piece('steel', P.rivet, 0.02, 0.1, 0.09, x, z, -438 + 0.09, { bevel: 0.005 }); if ([1, 3, 4].includes(i)) lanterns.add(x, 437.86, z - 0.02, { scale: 0.82, tag: 'night' }); }

  // 回望隙：沒有門，一圈矮石欄，朝東南開口
  const g0 = G.gap;
  for (let i = 0; i < 30; i++) { const a = i / 30 * 6.2832, b = (i + 1) / 30 * 6.2832; floorQuad(kit, 'paving', P.stone, [[g0.x, g0.y, g0.z + 0.006], [g0.x + Math.cos(a) * g0.r, g0.y + Math.sin(a) * g0.r, g0.z + 0.006], [g0.x + Math.cos(b) * g0.r, g0.y + Math.sin(b) * g0.r, g0.z + 0.006]]); kit.piece('stone', P.stoneDark, g0.r * 0.22, 1.6, 0.3, g0.x + Math.cos((a + b) / 2) * g0.r, g0.z - 0.78, -(g0.y + Math.sin((a + b) / 2) * g0.r), { yaw: (a + b) / 2 + Math.PI / 2, bevel: 0.05 }); }
  const rail = Array.from({ length: 8 }, (_, i) => { const a = -1.75 + i / 7 * 2.35; return [g0.x + Math.cos(a) * (g0.r - 0.12), g0.y + Math.sin(a) * (g0.r - 0.12), g0.z]; });
  for (let i = 0; i < 7; i++) stoneRail(kit, rail[i], rail[i + 1], { h: 0.72, every: 3 });

  // 最後一門前的平台
  const Q = LAST_GATE.rect;
  floorRect(kit, 'paving', P.stone, Q, Q.z + 0.004);
  kit.piece('stone', P.stoneDark, Q.x1 - Q.x0, 7, Q.y1 - Q.y0 + 0.2, (Q.x0 + Q.x1) / 2 - 0.1, Q.z - 3.52, -(Q.y0 + Q.y1) / 2, { bevel: 0.1 });
  for (const [a, b] of [[[Q.x0, Q.y0], [33.9, Q.y0]], [[39.6, Q.y0], [Q.x1 - 0.3, Q.y0]], [[Q.x0, Q.y0], [Q.x0, Q.y1]], [[Q.x0, Q.y1], [Q.x1 - 0.3, Q.y1]], [[Q.x1 - 0.3, Q.y0], [Q.x1 - 0.3, 622.1]], [[Q.x1 - 0.3, 625.9], [Q.x1 - 0.3, Q.y1]]]) stoneRail(kit, [...a, Q.z], [...b, Q.z], { h: 0.85, every: 2.3 });
  for (const y of [621.9, 626.1]) lanterns.add(42.6, y, 45.2, { scale: 1.35 });

  // 奧舞台板底的立柱（板面、樑、欄杆由 B 包做）
  const I = INNER_STAGE.rect;
  for (const { i, j, x, y, foot, top } of STAGE_POSTS) { kit.post('hinoki', hash2(i, j, 71) < 0.5 ? P.hinokiOld : '#8d6f49', 0.42, top - foot, x, foot, -y, { seg: 12 }); kit.post('steel', P.steel, 0.47, 0.5, x, top - 0.5, -y, { seg: 12 }); }
  for (const z of [33.6, 27, 18]) { for (let j = 0; j < 5; j++) kit.piece('hinoki', '#8d6f49', z > 30 ? 40 : 30, 0.42, 0.24, z > 30 ? 64 : 69, z, -(I.y0 + 1.2 + j * 9.4), { bevel: 0.03 }); for (let i = z > 30 ? 1 : 2; i < 5; i++) kit.piece('hinoki', '#8d6f49', 0.24, 0.42, 40, I.x0 + 1.4 + i * 9.3, z - 0.46, -624, { bevel: 0.03 }); }

  // 登層鋼柱：直徑 16 m，鉚接鋼板一圈一圈往上
  const C = INNER_STAGE.column;
  kit.post('steel', P.steel, C.r - 0.25, CEILING_Z - 24, C.x, 24, -C.y, { seg: 40, jitter: 0 });
  for (let y = 40; y < CEILING_Z; y += 7) kit.post('steel', '#465162', C.r + 0.05, 0.7, C.x, y, -C.y, { seg: 40, jitter: 0.05 });
  for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832; kit.piece('steel', '#465162', 0.55, CEILING_Z - 26, 0.4, C.x + Math.sin(a) * C.r, (CEILING_Z + 26) / 2, -C.y + Math.cos(a) * C.r, { yaw: a, bevel: 0.05 }); }
  // 柱門朝東南（面向平台），勝利後亮起
  const da = Math.atan2(38 - C.x, -(626 - C.y)), dx = C.x + Math.sin(da) * (C.r + 0.12), dz = -C.y + Math.cos(da) * (C.r + 0.12);
  kit.piece('steel', '#2c343f', 3.6, 5.2, 0.7, dx, 44.4, dz, { yaw: da, bevel: 0.1 });
  for (const s of [-1, 1]) kit.piece('bright', P.steelBright, 0.24, 4.6, 0.84, dx + Math.cos(da) * s * 1.55, 44.3, dz - Math.sin(da) * s * 1.55, { yaw: da, bevel: 0.04 });
  const triangles = kit.finish(group, { name: 'gates' });
  const door = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 4.3), new THREE.MeshBasicMaterial({ color: '#0b0f16' })); door.position.set(dx + Math.sin(da) * 0.37, 44.2, dz + Math.cos(da) * 0.37); door.rotation.y = da; door.name = 'gates:column-door'; group.add(door);

  // 封坂繩：粗麻繩與紙垂，選擇之後垂落
  const rb = new Batch(14); rb.tint(P.rope, 0).tube(Array.from({ length: 13 }, (_, i) => { const t = i / 12; return new THREE.Vector3((t - 0.5) * 3.5, 1.02 - Math.sin(t * Math.PI) * 0.17, 0); }), 0.062, 8);
  for (const x of [-1.1, -0.35, 0.4, 1.15]) for (let j = 0; j < 3; j++) rb.tint('#efe9dc', 0.02).push(x + (j % 2 ? 0.07 : 0), 0.74 - j * 0.15, 0.03, 0, 0.05).box(0.13, 0.17, 0.008, 0).pop();
  const rope = new THREE.Mesh(rb.geometry(), mats.rope); rope.position.set(0, R.z, -445.2); rope.castShadow = true; rope.name = 'gates:seal-rope'; group.add(rope);
  const c1 = signCanvas(ctx.makeCanvas, '封', { w: 128, h: 160, bg: '#d8c39a', fg: '#5a1a12', size: 100 });
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.03), new THREE.MeshStandardMaterial(c1 ? { map: Object.assign(new THREE.CanvasTexture(c1), { colorSpace: THREE.SRGBColorSpace }) } : { color: '#d8c39a' })); tag.position.set(0, 0.58, 0.06); rope.add(tag);

  const light = createLightBars(plan, group);
  return {
    group, triangles, rope, door, lampOf, light,
    update(p, dt, calm) { for (const k of cells) k.update(p); light.update(dt, calm); },
    openDoor(on) { door.material.color.set(on ? '#ffe2ae' : '#0b0f16'); },
    openRope(on) { rope.visible = !on; plan.rope.enabled = !on; },
  };
}

/** 光柵：每一道門縫一條斜光（地面＋西側門柱）。柱間有東西站著，那一條就暗掉。 */
function createLightBars(plan, group) {
  const { gatePath: path } = plan, bars = [], o = new THREE.Object3D(), c = new THREE.Color(), warm = new THREE.Color('#ffd9a0');
  const gates = path.gates.filter((g) => !g.last);
  for (let i = 0; i < gates.length - 1; i++) {
    const a = gates[i], b = gates[i + 1]; if (b.s - a.s > G.spacing * 1.5) continue;
    const p = path.at((a.s + b.s) / 2), sunSide = SUN_DIR.x * p.ty + SUN_DIR.z * p.tx;   // 太陽在路的右側為正
    bars.push({ i, s: (a.s + b.s) / 2, x: p.x, y: Math.max(a.y, b.y), z: -p.y, yaw: Math.atan2(-p.tx, p.ty), side: Math.sign(sunSide) || 1, strength: Math.min(1, Math.abs(sunSide) * 1.5), dark: false });
  }
  const uniforms = { uTime: { value: 0 }, uGust: { value: 1 } };
  const mat = (wall) => new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 vUv; varying vec3 vC; varying float vD, vS; void main(){ vUv = uv; vC = instanceColor; vS = fract(instanceMatrix[3].x * .37 + instanceMatrix[3].z * .53) * 50.; vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vD = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float uTime, uGust; varying vec2 vUv; varying vec3 vC; varying float vD, vS;
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        float e = pow(sin(clamp(vUv.x, 0., 1.) * 3.14159), ${wall ? '2.2' : '1.3'}) * ${wall ? 'smoothstep(0., .3, vUv.y) * smoothstep(1., .35, vUv.y)' : 'smoothstep(0., .12, vUv.y) * smoothstep(1., .6, vUv.y)'};
        float haze = .72 + .56 * n(vec2(vUv.x * 2.2 + vS, vUv.y * 3.4 - uTime * .12));
        ${wall ? `// 塵屑：陣風大時橫掠得快、也比較多
        vec2 g = vec2(vUv.x * 7. - uTime * (.25 + 1.6 * uGust) + vS, vUv.y * 34. + sin(uTime * .7 + vS) * .8), c = floor(g), f = fract(g) - .5; float r = h(c + vS);
        float mote = step(.93 - .07 * uGust, r) * smoothstep(.34, .0, length((f - (vec2(h(c + 3.), h(c + 7.)) - .5) * .5) * vec2(1., .9))) * (.5 + .5 * sin(uTime * 3. + r * 60.));
        haze += mote * 5.;` : ''}
        gl_FragColor = vec4(vC * e * haze * exp(-vD * .02) * smoothstep(.5, 2.2, vD), 1.);
        #include <colorspace_fragment>
      }` });
  const plane = new THREE.PlaneGeometry(1, 1); plane.rotateX(-Math.PI / 2);
  const floor = new THREE.InstancedMesh(plane, mat(false), bars.length), wall = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat(true), bars.length);
  bars.forEach((b, i) => {
    o.position.set(b.x, b.y + 0.035, b.z); o.rotation.set(0, b.yaw - b.side * (Math.PI / 2 - 0.16), 0); o.scale.set(0.62, 1, 3.7); o.updateMatrix(); floor.setMatrixAt(i, o.matrix);
    // 背光側的柱間：一片斜立的薄光
    o.position.set(b.x - Math.cos(b.yaw) * b.side * 1.86, b.y + 1.35, b.z + Math.sin(b.yaw) * b.side * 1.86); o.rotation.set(0, b.yaw + b.side * Math.PI / 2, 0); o.scale.set(0.95, 2.9, 1); o.updateMatrix(); wall.setMatrixAt(i, o.matrix);
  });
  const paint = (i) => { const b = bars[i], k = b.dark ? 0 : 0.3 + b.strength * 0.5; c.copy(warm).multiplyScalar(k); floor.setColorAt(i, c); wall.setColorAt(i, c.multiplyScalar(0.2)); floor.instanceColor.needsUpdate = true; wall.instanceColor.needsUpdate = true; };
  bars.forEach((_, i) => paint(i));
  for (const m of [floor, wall]) { m.renderOrder = 4; m.computeBoundingSphere(); group.add(m); }
  floor.name = 'gates:light-floor'; wall.name = 'gates:light-wall';
  return {
    bars, meshes: [floor, wall],
    setGust(v) { uniforms.uGust.value = v; }, update(dt, calm) { if (!calm) uniforms.uTime.value += dt; },
    /** targets：站在柱間的怪物 {x, z}。回傳目前被擋住的光條數。 */
    occlude(targets) {
      let n = 0; const hit = new Set();
      for (const t of targets) { const p = path.project(t.x, -t.z); if (p.d > 3.4 || p.d < 1.2) continue; bars.forEach((b, i) => { if (Math.abs(b.s - p.s) < G.spacing * 0.62) hit.add(i); }); }
      bars.forEach((b, i) => { const d = hit.has(i); if (d) n++; if (d !== b.dark) { b.dark = d; paint(i); } });
      return n;
    },
  };
}
