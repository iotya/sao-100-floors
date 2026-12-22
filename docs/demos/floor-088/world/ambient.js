// 會動的小東西：香煙、霜的閃點、簷口霜屑、門坂的風絲。全部一個 Points 或 InstancedMesh。
import * as THREE from 'three';
import { TEMPLE as T } from '../config/zones.js';
import { createRng } from '../logic/rng.js';
import { glowCanvas } from './canvas-textures.js';

export function createAmbient(ctx, plan) {
  const group = new THREE.Group(); group.name = 'ambient';
  const rng = createRng(8850), uTime = { value: 0 }, uCenter = { value: new THREE.Vector3() }, k = ctx.quality?.grain ?? 1;
  const gc = glowCanvas(ctx.makeCanvas), map = { value: gc ? new THREE.CanvasTexture(gc) : null };

  // 霜的閃點：玩家周圍 24 m 的方框內循環，貼著各自取樣的地面高度
  const n = Math.round(900 * k), pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = rng() * 48; pos[i * 3 + 1] = rng(); pos[i * 3 + 2] = rng() * 48; seed[i] = rng(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const frost = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime, uCenter, uMap: map },
    vertexShader: `attribute float aSeed; uniform float uTime; uniform vec3 uCenter; varying float vA;
      void main(){ vec3 p = position; p.x = mod(p.x - uCenter.x + uTime * (.25 + aSeed * .5), 48.) - 24. + uCenter.x; p.z = mod(p.z - uCenter.z + uTime * .18, 48.) - 24. + uCenter.z;
        p.y = uCenter.y - .4 + mod(position.y * 7. - uTime * (.12 + aSeed * .16), 7.);
        vec4 m = modelViewMatrix * vec4(p, 1.); vA = pow(max(sin(uTime * (1.5 + aSeed * 3.) + aSeed * 90.), 0.), 10.) * smoothstep(24., 8., -m.z) * smoothstep(.4, 1.6, -m.z);
        gl_Position = projectionMatrix * m; gl_PointSize = min(9., (24. + aSeed * 26.) / -m.z); }`,
    fragmentShader: 'uniform sampler2D uMap; varying float vA; void main(){ gl_FragColor = vec4(vec3(.85, .93, 1.) * texture2D(uMap, gl_PointCoord).a * vA, 1.); \n#include <colorspace_fragment>\n }' }));
  frost.frustumCulled = false; frost.name = 'ambient:frost'; group.add(frost);

  // 香煙：香爐上方一束往坡下飄的煙
  const sm = 46, sp = new Float32Array(sm * 3), ss = new Float32Array(sm);
  for (let i = 0; i < sm; i++) ss[i] = i / sm;
  const sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sgeo.setAttribute('aSeed', new THREE.BufferAttribute(ss, 1));
  const smoke = new THREE.Points(sgeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime, uMap: map },
    vertexShader: `attribute float aSeed; uniform float uTime; varying float vA;
      void main(){ float t = fract(aSeed + uTime * .075); vec3 p = vec3(sin(t * 9. + aSeed * 40.) * .22 * t * 2. - t * t * 1.8, t * 5.2, cos(t * 7. + aSeed * 30.) * .2 * t * 2. + t * t * 1.4);
        vec4 m = modelViewMatrix * vec4(p, 1.); vA = smoothstep(0., .1, t) * (1. - t) * .2; gl_Position = projectionMatrix * m; gl_PointSize = (120. + t * 620.) / -m.z; }`,
    fragmentShader: 'uniform sampler2D uMap; varying float vA; void main(){ gl_FragColor = vec4(vec3(.62, .68, .78), texture2D(uMap, gl_PointCoord).a * vA); \n#include <colorspace_fragment>\n }' }));
  smoke.position.set(38, T.court.z + 1.25, -172); smoke.frustumCulled = false; smoke.name = 'ambient:smoke'; group.add(smoke);

  // 風絲：迎風段橫掠門縫的細長四邊形
  const windy = plan.gatePath.gates.filter((g0) => plan.gatePath.windAt(g0.s) > 0.6 && !g0.last), wn = Math.round(130 * k);
  const wind = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime, uGust: { value: 1 } },
    vertexShader: `uniform float uTime; varying vec2 vUv; varying float vA; void main(){ vUv = uv; float ph = fract(instanceMatrix[3].x * .37 + instanceMatrix[3].z * .71), t = fract(uTime * (.5 + ph * .5) + ph);
      vec4 p = instanceMatrix * vec4(position, 1.); p.xyz += normalize(instanceMatrix[0].xyz) * (t - .5) * 9.; p.y += sin(t * 6. + ph * 20.) * .12; vec4 m = modelViewMatrix * p; vA = sin(t * 3.14159) * smoothstep(2.5, 9., -m.z); gl_Position = projectionMatrix * m; }`,
    fragmentShader: 'uniform float uGust; varying vec2 vUv; varying float vA; void main(){ float e = pow(sin(vUv.x * 3.14159), 2.) * (1. - abs(vUv.y * 2. - 1.)); gl_FragColor = vec4(vec3(.62, .74, .95) * e * vA * .22 * uGust, 1.); \n#include <colorspace_fragment>\n }' }), wn);
  const o = new THREE.Object3D();
  for (let i = 0; i < wn; i++) { const q = windy[Math.floor(rng() * windy.length)]; o.position.set(q.x, q.y + 0.4 + rng() * 2.8, q.z); o.rotation.set((rng() - 0.5) * 0.3, q.yaw + (rng() - 0.5) * 0.25, 0); o.scale.set(1.4 + rng() * 2.4, 0.018 + rng() * 0.02, 1); o.updateMatrix(); wind.setMatrixAt(i, o.matrix); }
  wind.frustumCulled = false; wind.name = 'ambient:wind'; wind.renderOrder = 5; group.add(wind);

  return {
    group,
    setLull(on) { wind.material.uniforms.uGust.value = on ? 0.12 : 1; },
    update(dt, state) {
      if (!state.calm) uTime.value += dt;
      uCenter.value.set(state.player.x, state.player.y, state.player.z);
      const y = -state.player.z; wind.visible = y > 430; smoke.visible = y > 60 && y < 260;
    },
  };
}
