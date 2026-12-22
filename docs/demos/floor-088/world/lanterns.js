// 全線燈籠：一組 InstancedMesh（紙身、黑蓋、光暈），點亮與熄滅只改實例色。
import * as THREE from 'three';
import { Batch } from './geo.js';
import { glowCanvas, paperCanvas } from './canvas-textures.js';
import { PALETTE as P } from '../config/look.js';

const SWAY = /* glsl */ `
  float ph = instanceMatrix[3].x * .7 + instanceMatrix[3].z * .37;
  float an = sin(uTime * 1.25 + ph) * .045 + sin(uTime * 2.1 + ph * 2.3) * .02;
  transformed.x += -transformed.y * an; transformed.z += -transformed.y * an * .6;`;

export function createLanterns(ctx, mats) {
  const list = [], uTime = { value: 0 };
  let body, caps, halo, group = new THREE.Group();
  group.name = 'lanterns';
  const lit = new THREE.Color(P.lantern).multiplyScalar(1.25), dark = new THREE.Color('#5c5346').multiplyScalar(0.5), c = new THREE.Color();
  const sway = (m) => { m.onBeforeCompile = (s) => { s.uniforms.uTime = uTime; s.vertexShader = `uniform float uTime;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWAY}`); }; m.customProgramCacheKey = () => 'f088-lantern'; return m; };

  return {
    list, group,
    /** (x, y, z) 是吊點（規格座標）；燈身在下方約 0.5 m。 */
    add(x, y, z, { on = true, scale = 1, tag = '' } = {}) { list.push({ x, y, z, on, scale, tag, base: on }); return list.length - 1; },
    build() {
      const n = list.length, b = new Batch(2);
      b.push(0, -0.46, 0).loft(Array.from({ length: 10 }, (_, i) => { const a = (i / 9 - 0.5) * 2.36, r = 0.012 + 0.215 * Math.cos(a) ** 0.62; return { y: 0.27 * Math.sin(a) / Math.sin(1.18), rx: r, rz: r }; }), 22, false, false).pop();
      const k = new Batch(3); k.tint('#ffffff', 0);
      k.push(0, -0.17, 0).cyl(0.09, 0.135, 0.07, 16).pop().push(0, -0.75, 0).cyl(0.135, 0.09, 0.07, 16).pop().push(0, -0.07, 0).cyl(0.012, 0.012, 0.15, 5).pop();
      k.push(0, -0.86, 0).cyl(0.012, 0.03, 0.16, 6).pop();
      const pc = paperCanvas(ctx.makeCanvas), map = pc ? new THREE.CanvasTexture(pc) : null;
      if (map) { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(1, 1.6); map.colorSpace = THREE.SRGBColorSpace; }
      body = new THREE.InstancedMesh(b.geometry(), sway(new THREE.MeshBasicMaterial({ map })), n);
      caps = new THREE.InstancedMesh(k.geometry(), sway(new THREE.MeshStandardMaterial({ color: P.lacquer, roughness: 0.6 })), n);
      const gc = glowCanvas(ctx.makeCanvas), quad = new THREE.PlaneGeometry(1, 1);
      halo = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({
        uniforms: { uMap: { value: gc ? new THREE.CanvasTexture(gc) : null }, uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 vUv; varying vec3 vC; void main(){ vUv = uv; vC = instanceColor; vec4 c = modelViewMatrix * instanceMatrix * vec4(0.,-.46,0.,1.); float s = length(instanceMatrix[1].xyz); c.xy += position.xy * 2.3 * s; c.z += .25; gl_Position = projectionMatrix * c; }',
        fragmentShader: 'uniform sampler2D uMap; varying vec2 vUv; varying vec3 vC; void main(){ float a = texture2D(uMap, vUv).a; gl_FragColor = vec4(vC * a * .34, 1.); \n#include <colorspace_fragment>\n }',
      }), n);
      const o = new THREE.Object3D();
      list.forEach((l, i) => { o.position.set(l.x, l.z, -l.y); o.rotation.y = i * 1.7; o.scale.setScalar(l.scale); o.updateMatrix(); for (const m of [body, caps, halo]) m.setMatrixAt(i, o.matrix); });
      for (const m of [body, caps, halo]) { m.frustumCulled = false; group.add(m); }
      body.name = 'lantern:paper'; caps.name = 'lantern:caps'; halo.name = 'lantern:halo'; halo.renderOrder = 6;
      list.forEach((l, i) => this.set(i, l.on));
      return this;
    },
    set(i, on) {
      list[i].on = on;
      body.setColorAt(i, on ? lit : dark); halo.setColorAt(i, on ? c.set(P.lantern) : c.setScalar(0));
      body.instanceColor.needsUpdate = true; halo.instanceColor.needsUpdate = true;
    },
    setTag(tag, on) { list.forEach((l, i) => { if (l.tag === tag) this.set(i, on); }); },
    update(dt, state) { if (!state.calm) uTime.value += dt; },
  };
}
