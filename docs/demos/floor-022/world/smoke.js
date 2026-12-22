// Chimney smoke: 16 soft puffs per chimney in one instanced mesh, carried by the shared gust.
import * as T from 'three';
import { HOUSES } from '../logic/layout.js';
import { WIND_DIR, windAt } from '../logic/wind.js';
import { PALETTE } from '../logic/palette.js';
import { LOOK } from './look.js';
import { chimneyTop } from './houses.js';
import { rng } from '../logic/noise.js';

export const PUFFS = 16, LIFE = 13;
export const CHIMNEYS = HOUSES.filter(h => h.smoke.length).map(h => ({ id: h.id, when: h.smoke, ...chimneyTop(h) }));

/** How strongly a chimney smokes for the given period weights (0..1). */
export const smokeLevel = (c, w) => c.when.reduce((s, p) => s + w[p], 0);

export function createSmoke() {
  const g = new T.InstancedBufferGeometry(), n = CHIMNEYS.length * PUFFS;
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage), b = new T.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(T.DynamicDrawUsage);
  g.setAttribute('puff', a); g.setAttribute('fade', b); g.instanceCount = n; g.boundingSphere = new T.Sphere(new T.Vector3(-20, 14, 15), 130);
  const uniforms = T.UniformsUtils.merge([T.UniformsLib.fog, { uTint: { value: new T.Color(PALETTE.smoke) }, uSky: { value: new T.Color() }, uSun: { value: new T.Color() }, uSunDir: { value: new T.Vector3(0, 1, 0) }, uTime: { value: 0 } }]);
  const m = new T.ShaderMaterial({
    name: 'f022-smoke', transparent: true, depthWrite: false, fog: true, uniforms,
    vertexShader: /* glsl */`
      attribute vec4 puff; attribute vec2 fade; varying vec2 vP; varying vec2 vFade; varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vP = position.xy; vFade = fade; vec4 mvPosition = viewMatrix * vec4(puff.xyz, 1.0); float a = fade.y * 6.28, c = cos(a), s = sin(a); mvPosition.xy += mat2(c, s, -s, c) * position.xy * puff.w; vW = puff.xyz; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTint, uSky, uSun, uSunDir; varying vec2 vP; varying vec2 vFade; varying vec3 vW;
      #include <fog_pars_fragment>
      float h(vec2 c){ return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.), f.x), f.y); }
      void main(){
        float d = length(vP), body = smoothstep(1.0, 0.1, d + (n(vP * 2.1 + vFade.y * 40.0) - 0.5) * 0.7 + (n(vP * 4.7 + vFade.y * 90.0) - 0.5) * 0.28);
        float a = body * vFade.x; if (a < 0.003) discard;
        float through = pow(max(dot(normalize(vW - cameraPosition), uSunDir), 0.0), 5.0), edge = smoothstep(0.15, 0.9, d);
        vec3 c = uTint * (uSky * 0.85 + uSun * (0.16 + 0.75 * through * (0.4 + 0.6 * edge)));
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new T.Mesh(g, m); mesh.name = 'smoke'; mesh.renderOrder = 5; mesh.frustumCulled = false;
  // age is a pure function of time; position integrates the wind so gusts bend the plume
  const r = rng(77), puffs = Array.from({ length: n }, (_, i) => ({ c: Math.floor(i / PUFFS), age: ((i % PUFFS) + r() * 0.7) / PUFFS * LIFE, x: 0, y: 0, z: 0, seed: r(), level: 1 }));
  const drift = (p, dt, wind) => { const k = Math.min(1, 0.25 + p.age / 4); p.x += WIND_DIR[0] * wind * 0.62 * k * dt; p.y += WIND_DIR[1] * wind * 0.62 * k * dt; p.z += (0.95 - 0.13 * wind) * (1 - 0.35 * p.age / LIFE) * dt; };
  for (const p of puffs) { const end = p.age; for (p.age = 0; p.age < end; p.age += 0.25) drift(p, 0.25, 2.6); p.age = end; }
  return {
    mesh, uniforms, puffs,
    update(dt, t, weights, calm = 1) {
      const wind = windAt(t); let alive = 0;
      puffs.forEach((p, i) => {
        const c = CHIMNEYS[p.c]; p.age += dt;
        if (p.age >= LIFE) { p.age -= LIFE; p.x = p.y = p.z = 0; p.seed = (p.seed * 7.13 + 0.37) % 1; p.level = smokeLevel(c, weights); }
        else p.level += (smokeLevel(c, weights) - p.level) * Math.min(1, dt * 0.5);
        drift(p, dt, wind);
        const q = p.age / LIFE, sway = Math.sin(t * 0.7 + p.age * 1.1 + p.c) * 0.22 * q * calm;
        a.setXYZW(i, c.x + p.x - WIND_DIR[1] * sway, c.z + p.z, -(c.y + p.y + WIND_DIR[0] * sway), 0.2 + 1.25 * Math.pow(q, 0.8));
        const f = LOOK.smoke.opacity * p.level * Math.min(1, q * 9) * Math.pow(1 - q, 1.3) * 1.6; b.setXY(i, f, p.seed); if (f > 0.004) alive++;
      });
      a.needsUpdate = b.needsUpdate = true; mesh.visible = alive > 0; uniforms.uTime.value = t;
    },
  };
}
