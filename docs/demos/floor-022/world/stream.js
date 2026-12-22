// The brook: one strip along its centre line with flowing ripples and white water at the small falls.
import * as T from 'three';
import { STREAM_LENGTH, STREAM_LINE, STREAM_DROPS, streamHalfWidth, streamLevel } from '../logic/terrain.js';
import { polyAt } from '../logic/geom2d.js';
import { clamp } from '../logic/noise.js';
import { PALETTE } from '../logic/palette.js';
import { patch } from './materials.js';
import { LAYER } from './textures.js';

export function streamGeometry() {
  const pos = [], uv = [], foam = [], idx = [], cols = 6; let rows = 0;
  for (let s = 0; s <= STREAM_LENGTH; s += 0.5) {
    const p = polyAt(STREAM_LINE, s), w = streamHalfWidth(s) + 0.75, z = streamLevel(s) + 0.015;
    const drop = Math.max(0, ...STREAM_DROPS.map(d => Math.exp(-(((s - d - 0.8) / 1.5) ** 2)))), slope = clamp((streamLevel(s) - streamLevel(s + 0.5)) * 1.5, 0, 0.5);
    for (let k = 0; k <= cols; k++) { const v = -w + 2 * w * k / cols; pos.push(p.x - p.ty * v, z, -(p.y + p.tx * v)); uv.push(v, s); foam.push(clamp(drop + slope, 0, 1)); }
    if (rows) for (let k = 0; k < cols; k++) { const a = (rows - 1) * (cols + 1) + k, b = a + cols + 1; idx.push(a, a + 1, b + 1, a, b + 1, b); }
    rows++;
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('foam', new T.Float32BufferAttribute(foam, 1));
  g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere(); g.name = 'stream';
  if (g.attributes.normal.getY(0) < 0) { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g.setIndex(idx); }
  return g;
}

export function createStream(mats) {
  const m = new T.MeshStandardMaterial({ color: new T.Color(PALETTE.waterDeep).lerp(new T.Color(PALETTE.streamBed), 0.2).multiplyScalar(0.8), roughness: 0.14, metalness: 0, transparent: true, depthWrite: false });
  const uniforms = { uDetail: mats.shared.uDetail, uFlow: { value: 0 }, cFoam: { value: new T.Color(PALETTE.foam) } }; m.name = 'f022-stream';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = patch(s.vertexShader, [['#include <common>', '#include <common>\nattribute float foam; varying float vFoam; varying vec2 vRun;'], ['#include <begin_vertex>', '#include <begin_vertex>\nvFoam = foam; vRun = uv;']]);
    s.fragmentShader = patch(s.fragmentShader, [
      ['#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uDetail; uniform float uFlow; uniform vec3 cFoam; varying float vFoam; varying vec2 vRun;\nfloat rip(vec2 q){ return texture(uDetail, vec3(q * vec2(0.42, 0.16) - vec2(0.0, uFlow * 0.13), ' + LAYER.plain + '.0)).a * 0.6 + texture(uDetail, vec3(q * vec2(0.9, 0.31) + vec2(0.3, -uFlow * 0.24), ' + LAYER.plain + '.0)).a * 0.4; }'],
      ['#include <color_fragment>', `#include <color_fragment>
        float r0 = rip(vRun), white = smoothstep(0.78, 0.98, r0 * 0.8 + vFoam * 0.5) * smoothstep(0.2, 0.75, vFoam);
        diffuseColor.rgb = mix(diffuseColor.rgb, cFoam, white); diffuseColor.a = mix(0.5, 0.92, white);`],
      ['#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.12, 0.9, white);'],
      ['#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 gr = vec2(rip(vRun + vec2(0.05, 0.0)) - r0, rip(vRun + vec2(0.0, 0.05)) - r0) * 1.5 * (0.7 + vFoam);
        normal = normalize(normal + (viewMatrix * vec4(gr.x, 0.0, gr.y, 0.0)).xyz);`],
    ]);
  };
  const mesh = new T.Mesh(streamGeometry(), m); mesh.name = 'stream'; mesh.renderOrder = 2; mesh.receiveShadow = true;
  return { mesh, uniforms };
}
