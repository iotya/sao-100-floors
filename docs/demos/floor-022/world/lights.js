// Window light, hearth fire and the ground glow. Lamps burn only behind glass: no street lights.
import * as T from 'three';
import { HOUSES, OPEN_HOUSE } from '../logic/layout.js';
import { openingsOf, wallFrame, windowThrow, ROOM } from '../logic/house-plan.js';
import { walkAt } from '../logic/walk.js';
import { PALETTE } from '../logic/palette.js';
import { noise1 } from '../logic/noise.js';
import { LOOK } from './look.js';
import { glowSlot } from './houses.js';
import { GLOW_SLOTS } from './materials.js';
import { LAMPS } from './water.js';

/** Glow of one house (0..1) for the period weights. */
export const windowLevel = (h, w) => h.lit.reduce((s, p) => s + w[p] * (p === 'dusk' ? 0.72 : 1), 0);
export const LIT = HOUSES.filter(h => h.lit.length);
const out = (h, o, d, z) => { const w = wallFrame(h, o.wall), [x, y] = h.at(w.f + w.uf * o.u + w.nf * d, w.r + w.ur * o.u + w.nr * d); return { x, y, z: h.floorZ + z }; };
const main = h => openingsOf(h).find(o => o.type === 'window' && o.wall === 'front');

function patches() { // soft window-shaped light on the ground, following it
  const pos = [], uv = [], slot = [], idx = [];
  for (const h of LIT) for (const o of openingsOf(h)) {
    if (o.type !== 'window') continue; const w = wallFrame(h, o.wall), N = 7, { near, far, half: halfAt } = windowThrow(o), base = pos.length / 3;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const t = j / N, d = near + (far - near) * t, half = halfAt(t), u = o.u + (i / N * 2 - 1) * half, [x, y] = h.at(w.f + w.uf * u + w.nf * d, w.r + w.ur * u + w.nr * d), z = walkAt(x, y).z + 0.035;
      pos.push(x, z, -y); uv.push(i / N * 2 - 1, t); slot.push(glowSlot(h));
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = base + j * (N + 1) + i, b = a + N + 1; if (Math.max(...[a, a + 1, b, b + 1].map(k => pos[k * 3 + 1])) - Math.min(...[a, a + 1, b, b + 1].map(k => pos[k * 3 + 1])) > 0.45) continue; idx.push(a, a + 1, b + 1, a, b + 1, b); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('slot', new T.Float32BufferAttribute(slot, 1)); g.setIndex(idx); g.computeBoundingSphere(); g.name = 'window-patches';
  return g;
}

function flameMesh() {
  const h = OPEN_HOUSE; if (!h) return null; const H = ROOM.hearth, f = H.f, r = H.r - H.dr / 2 + 0.3, [x, y] = h.at(f, r), pos = [], uv = [], idx = [];
  for (const [a, w, z] of [[0, 0.32, 0], [0.75, 0.24, 0.02], [-0.75, 0.24, 0.02]]) { const b = pos.length / 3; for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const ff = Math.cos(a) * s * w, rr = Math.sin(a) * s * w * 0.5; const [px, py] = [h.fx * ff + h.rx * rr, h.fy * ff + h.ry * rr]; pos.push(px, 0.16 + z + t * 0.62, -py); uv.push(s * 0.5 + 0.5, t); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.name = 'flame'; g.computeBoundingSphere();
  const m = new T.ShaderMaterial({
    name: 'f022-flame', transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uTime: { value: 0 }, uPower: { value: LOOK.fire.flame }, uTint: { value: new T.Color(PALETTE.fire) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`uniform float uTime, uPower; uniform vec3 uTint; varying vec2 vUv;
      float h(vec2 c){ return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.), f.x), f.y); }
      void main(){ float x = (vUv.x - 0.5) * 2.0, y = vUv.y, w = n(vec2(vUv.x * 3.0, y * 2.2 - uTime * 1.7)) * 0.65 + n(vec2(vUv.x * 7.0 + 4.0, y * 4.5 - uTime * 2.9)) * 0.35;
        float body = smoothstep(0.0, 0.42, (1.0 - y) * 1.05 - abs(x + (w - 0.5) * 0.5 * y) * (0.75 + 0.9 * y) - 0.12 + (w - 0.5) * 0.55) * smoothstep(0.0, 0.07, y);
        vec3 c = mix(uTint * vec3(1.0, 0.5, 0.22), vec3(1.0, 0.82, 0.5), body * (1.0 - y)); gl_FragColor = vec4(c * uPower * body, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(g, m); mesh.name = 'flame'; mesh.position.set(x, h.floorZ, -y); mesh.renderOrder = 4; mesh.userData.light = [x, y, h.floorZ + 0.62, h.at(f, H.r - H.dr / 2 - 0.25)];
  return mesh;
}

export function createLights(mats) {
  const group = new T.Group(); group.name = 'village-light';
  const patch = new T.Mesh(patches(), new T.ShaderMaterial({
    name: 'f022-window-patch', transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -0.25, polygonOffsetUnits: -1,
    uniforms: { uGlow: mats.shared.uGlow, uTint: { value: new T.Color(PALETTE.window) }, uPower: { value: LOOK.window.patch } },
    vertexShader: `attribute float slot; uniform float uGlow[${GLOW_SLOTS}]; varying vec2 vUv; varying float vOn; void main(){ vUv = uv; vOn = uGlow[int(slot + 0.5)]; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uTint; uniform float uPower; varying vec2 vUv; varying float vOn;
      void main(){ float x = abs(vUv.x), y = clamp(vUv.y, 0.0, 1.0), soft = mix(0.12, 0.6, y), pane = (1.0 - smoothstep(0.66 - soft * 0.5, 0.72 + soft * 0.5, x)); float cross = 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.05 + y * 0.2, x)) * (1.0 - y);
        float a = pane * cross * smoothstep(0.0, 0.14, y) * pow(1.0 - y, 1.25); gl_FragColor = vec4(uTint * (0.45 + 0.55 * uTint) * a * vOn * uPower, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  patch.name = 'window-patches'; patch.renderOrder = 1; group.add(patch);
  const flame = flameMesh(), fire = new T.PointLight(new T.Color(PALETTE.firelight), LOOK.fire.light, 7.5, 1.5); fire.name = 'fire';
  if (flame) { const [x, y] = flame.userData.light[3]; fire.position.set(x, OPEN_HOUSE.floorZ + 0.7, -y); group.add(flame); } else fire.intensity = 0;
  group.add(fire);
  // five window lights; their number never changes, so no shader is rebuilt
  const chosen = ['c01', 'c03', 'c06', 'c09', 'c08'].map(id => HOUSES.find(h => h.id === id)), points = chosen.map(h => { const p = out(h, main(h), 1.1, 1.25), l = new T.PointLight(new T.Color(PALETTE.window), 0, 15, 1.6); l.position.set(p.x, p.z, -p.y); l.userData.house = h; l.name = `window-${h.id}`; group.add(l); return l; });
  // reflections on the lake: one lamp per lit house, at the window that faces the water most
  const lamps = LIT.slice(0, LAMPS).map(h => { let best = null, k = -9; for (const o of openingsOf(h)) { if (o.type !== 'window') continue; const w = wallFrame(h, o.wall), nx = h.fx * w.nf + h.rx * w.nr, ny = h.fy * w.nf + h.ry * w.nr, s = nx * 0.42 + ny * 0.9; if (s > k) { k = s; best = o; } } return { h, ...out(h, best, 0.1, best.sill + best.h / 2) }; });
  return {
    group, points, fire, flame, lamps, patch,
    update(t, weights, lake, limit = 5) {
      const glow = mats.shared.uGlow.value; glow.fill(0);
      for (const h of LIT) { const live = 0.96 + 0.05 * (noise1(t * 0.7 + h.x, 8) - 0.5); glow[glowSlot(h)] = Math.min(1, windowLevel(h, weights)) * live; }
      points.forEach((l, i) => { l.intensity = i < limit ? glow[glowSlot(l.userData.house)] * LOOK.window.point : 0; });
      lamps.forEach((p, i) => lake.uniforms.uLamp.value[i].set(p.x, p.z, -p.y, glow[glowSlot(p.h)]));
      if (flame) { // gentle, irregular, within 8 percent
        const f = 1 + 0.16 * (noise1(t * 2.1, 4) * 0.6 + noise1(t * 5.3, 6) * 0.4 - 0.5); fire.intensity = LOOK.fire.light * f; flame.material.uniforms.uTime.value = t;
      }
    },
  };
}
