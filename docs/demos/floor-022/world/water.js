// The lake: the shared water material (docs/shared/water) with this floor's reflections patched in.
// Reflected sky = the sky module's own cube map; reflected skyline = a small table of tree tops round the
// player; sun and window light = glitter on the same ripples. The optional mirror (fine quality) replaces the table.
import * as T from 'three';
import { createWaterMaterial } from '../../../shared/water/water-material.js';
import { fillDepth } from '../../../shared/water/water-core.js';
import { shoreDistance, terrainAt } from '../logic/terrain.js';
import { PALETTE } from '../logic/palette.js';
import { LOOK } from './look.js';
import { patch } from './materials.js';
import { linear } from './geo-builder.js';

export const LAMPS = 10, SKYLINE = 128;
const W = LOOK.water;

/** Tensor grid: 2 m in the block, growing outside it. Cells that lie wholly on dry block ground are left out. */
export function lakeGeometry() {
  const line = (lo, hi) => { const a = []; for (let v = -130; v <= 130; v += 2) a.push(v); let s = 4, v = 130; while (v < hi) { v += s; s *= 1.35; a.push(v); } s = 4; v = -130; while (v > lo) { v -= s; s *= 1.35; a.unshift(v); } return a; };
  const xs = line(-330, 2300), ys = line(-280, 1950), pos = [], idx = [];
  for (const y of ys) for (const x of xs) pos.push(x, 0, -y);
  const depth = fillDepth(pos, 0, (X, Z) => terrainAt(X, -Z)), w = xs.length;
  for (let i = 0; i < depth.length; i++) { const far = Math.max(Math.abs(pos[i * 3]), Math.abs(pos[i * 3 + 2])); if (far > 170) depth[i] = 8; else depth[i] = Math.max(depth[i], -1); }
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < w - 1; i++) {
    const a = j * w + i, b = a + 1, c = a + w, d = c + 1; if (Math.max(depth[a], depth[b], depth[c], depth[d]) < -0.15) continue;
    idx.push(a, b, d, a, d, c);
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('depth', new T.BufferAttribute(depth, 1));
  g.setIndex(new T.BufferAttribute(new Uint32Array(idx), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); g.name = 'lake';
  return g;
}

const HEAD = /* glsl */`
uniform vec2 uAlpha;
uniform samplerCube uSkyCube; uniform sampler2D uSkyline, uMirror; uniform mat4 uMirrorMatrix;
uniform vec2 uOrigin; uniform float uHasCube, uMirrorOn, uCalm, uDomeShade, uTreeBand, uLampPower, uSunPower, uSkyGain;
uniform vec3 uSunTint, uTreeTint; uniform vec4 uLamp[${LAMPS}]; uniform vec3 uLampTint;
// smooth value noise with analytic slope is not needed: finite differences on two moving layers
vec2 ripples(vec2 q, float t){
  float e = 0.18; vec2 a = q * 0.9 + vec2(t * 0.42, -t * 0.17), b = q * 2.3 + vec2(-t * 0.31, t * 0.52);
  float a0 = noiseW(a), b0 = noiseW(b);
  return vec2(noiseW(a + vec2(e, 0.)) - a0, noiseW(a + vec2(0., e)) - a0) / e + 0.55 * vec2(noiseW(b + vec2(e, 0.)) - b0, noiseW(b + vec2(0., e)) - b0) / e;
}
float facet(vec3 l, vec3 v, vec2 slope, float spread){ // share of ripple facets that send light l to the eye
  vec3 h = normalize(l + v); vec2 d = h.xz / max(h.y, 0.02) + slope; return exp(-dot(d, d) / (2.0 * spread * spread));
}`;

const BODY = /* glsl */`
  vec3 toEye = cameraPosition - vWorld; float away = length(toEye); vec3 v = toEye / away;
  float still = 1.0 - smoothstep(30.0, 420.0, away);                       // resolved ripples fade, their spread stays
  vec2 fine = ripples(p * 0.8, t) * (1.0 - smoothstep(12.0, 70.0, away));
  float patches = 0.55 + 0.9 * noiseW(vWorld.xz * 0.021 + vec2(t * 0.03, t * 0.012)); // cat's-paws
  float rip = uRipple * uCalm * patches;
  vec2 slope = (g * 0.42 * still + fine * 1.15) * rip;
  vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
  float dep = max(vDepth, 0.0);
  float k = smoothstep(0.0, uDepthFull, dep);
  vec3 c = mix(uShallow, uDeep, k) * uBodyLight;
  float facing = max(dot(n, v), 0.0), fr = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
  fr = min(fr, mix(0.5, 0.86, still)); // far facets tilt toward the eye and mirror less
  vec3 r = reflect(-v, n); r.y = abs(r.y) + 0.004; r = normalize(r);
  vec3 env = uHasCube > 0.5 ? textureCube(uSkyCube, normalize(vec3(r.x, max(r.y, 0.012), r.z))).rgb * uSkyGain : uSky;
  // broad, faint light and dark of the floor above on the far water, daytime only
  float dome = noiseW(vWorld.xz * vec2(0.0031, 0.0052) + 3.7) * 0.65 + noiseW(vWorld.xz * vec2(0.0083, 0.012) + 9.1) * 0.35 - 0.5;
  env *= 1.0 + uDomeShade * 2.0 * dome * smoothstep(150.0, 420.0, away);
  // skyline table: distance, height and depth of tone of what stands behind the water in this direction
  vec2 dir = normalize(r.xz); float turn = atan(dir.x, -dir.y) / 6.2831853 + 0.5; vec4 line = texture2D(uSkyline, vec2(turn, 0.5));
  float gone = max(line.x - dot(vWorld.xz - uOrigin, dir), 6.0), top = line.y / gone, up = r.y / max(length(r.xz), 1e-3);
  float jag = (noiseW(vec2(turn * 900.0, 1.0)) - 0.5) * 0.35 * top, soft = 0.012 + top * 0.16 + rip * 0.5;
  float hidden = (1.0 - smoothstep(top + jag - soft, top + jag + soft, up)) * line.z * (1.0 - uMirrorOn);
  env = mix(env, uTreeTint * (0.8 + 0.4 * line.w), hidden * uTreeBand);
  if (uMirrorOn > 0.5) { vec4 mp = uMirrorMatrix * vec4(vWorld, 1.0); float farther = smoothstep(18.0, 110.0, away); vec2 uvm = mp.xy / mp.w + slope * vec2(0.55, 1.25) * mix(0.35, 1.0, smoothstep(2.0, 30.0, away)) * mix(1.0, 0.18, farther);
    vec4 mir = vec4(0.0); float smear = 0.004 + (0.012 + rip * 0.55) * farther; // many small waves per pixel: far reflections blur upward and downward instead of curling
    for (int j = -3; j <= 3; j++) mir += texture2D(uMirror, clamp(uvm + vec2(0.0, float(j) * smear / 3.0), 0.002, 0.998)) / 7.0;
    env = mix(env, mir.rgb / max(mir.a, 0.2), mir.a * ${LOOK.mirror.strength.toFixed(2)}); }
  c = mix(c, env, fr * ${W.skyMix.toFixed(2)});
  float spread = 0.018 + rip * mix(1.05, 1.5, smoothstep(40.0, 600.0, away));
  float lane = facet(uSun, v, slope * 0.9, spread);
  float spark = mix(0.25, 1.0, smoothstep(0.42, 0.78, noiseW(vWorld.xz * 2.1 + vec2(t * 1.3, -t * 0.9)) * 0.6 + 0.4 * noiseW(vWorld.xz * 5.3 - t))) * 1.9;
  spark = mix(spark, 1.0, smoothstep(120.0, 500.0, away));
  float blockedSun = (1.0 - smoothstep(-0.02, 0.05, uSun.y / max(length(uSun.xz), 1e-3) - top * step(0.02, line.z))) * 0.9;
  c += uSunTint * uSunPower * lane * spark * (0.12 + fr) * (1.0 - hidden * 0.8) * (1.0 - blockedSun * step(0.6, dot(normalize(uSun.xz + 1e-5), dir)));
  for (int i = 0; i < ${LAMPS}; i++) { if (uLamp[i].w < 0.01) continue;
    vec3 tl = uLamp[i].xyz - vWorld; float dl = length(tl); vec3 l = tl / dl;
    float f = facet(l, v, slope * 0.8, 0.012 + rip * 0.62);
    c += uLampTint * uLamp[i].w * uLampPower * f * (0.1 + fr) * mix(0.5, 1.4, spark * 0.5) * 60.0 / (60.0 + dl); }`;

export function createLake() {
  const lin = k => [...linear(PALETTE[k])];
  const water = createWaterMaterial(T, {
    preset: null, deep: lin('waterDeep'), shallow: lin('waterShallow'), foam: lin('foam'), sky: [0.5, 0.65, 0.75],
    depthFull: W.depthFull, foamDepth: W.foamDepth, waveScale: 1.6, waveSpeed: 0.55, waveHeight: W.waveHeight, ripple: W.ripple, fresnel: 0.9, glint: 200, alpha: W.alpha,
  });
  const m = water.material, u = water.uniforms;
  const blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
  const skyline = new T.DataTexture(new Uint16Array(SKYLINE * 4), SKYLINE, 1, T.RGBAFormat, T.HalfFloatType); skyline.wrapS = T.RepeatWrapping; skyline.minFilter = skyline.magFilter = T.LinearFilter; skyline.needsUpdate = true;
  Object.assign(u, {
    uSkyCube: { value: null }, uOrigin: { value: new T.Vector2() }, uSkyline: { value: skyline }, uMirror: { value: blank }, uMirrorMatrix: { value: new T.Matrix4() }, uHasCube: { value: 0 }, uMirrorOn: { value: 0 }, uCalm: { value: 1 }, uDomeShade: { value: 0 },
    uTreeBand: { value: 0.9 }, uLampPower: { value: W.lamp }, uSunPower: { value: 0 }, uSkyGain: { value: 1 }, uSunTint: { value: new T.Color(1, 0.8, 0.6) }, uTreeTint: { value: new T.Color(0.01, 0.02, 0.018) },
    uLamp: { value: Array.from({ length: LAMPS }, () => new T.Vector4()) }, uLampTint: { value: new T.Color(PALETTE.window) }, uBodyLight: { value: new T.Color(1, 1, 1) },
  });
  const from = 'vec3 n = normalize(vec3(g.x*uRipple, 1.0, g.y*uRipple));', to = 'float scum =';
  let f = m.fragmentShader; const a = f.indexOf(from), b = f.indexOf(to);
  if (a < 0 || b < a) throw new Error('shared water shader changed: reflection anchors not found');
  f = `${f.slice(0, a)}${BODY}\n  ${f.slice(b)}`;
  m.fragmentShader = patch(f, [
    ['uniform vec2 uAlpha;', 'uniform vec3 uBodyLight;'],
    ['void main(){', `${HEAD}\nvoid main(){`],
    ['uFoam * mix(1.0, 0.25, uNight)', 'uFoam * uBodyLight * 1.6'],
    ['vec4(c, mix(uAlpha.x, uAlpha.y, k)', 'vec4(c, max(mix(uAlpha.x, uAlpha.y, k), fr)'],
    ['#include <colorspace_fragment>', '#include <colorspace_fragment>\n  gl_FragColor.rgb += (hashW(gl_FragCoord.xy) - 0.5) / 420.0;'],
  ]);
  m.vertexShader = patch(m.vertexShader, [['w.y += uWaveHeight', 'w.y += (1.0 - smoothstep(96.0, 126.0, max(abs(w.x), abs(w.z)))) * uWaveHeight']]);
  const mesh = new T.Mesh(lakeGeometry(), m); mesh.name = 'lake'; mesh.renderOrder = 1;
  return { mesh, water, uniforms: u, skyline, blank };
}

/** Fill the skyline table. Seen from the water nearest to (x, y), since that is what the ripples mirror. items: { x, y, top, w }, local. */
export function fillSkyline(lake, items, x, y) {
  const tex = lake.skyline; for (let k = 0; k < 40 && shoreDistance(x, y) > -12; k++) { x += 3; y += 6.5; } lake.uniforms.uOrigin.value.set(x, -y);
  const n = SKYLINE, best = new Float32Array(n), dist = new Float32Array(n), top = new Float32Array(n);
  for (const t of items) {
    const dx = t.x - x, dy = t.y - y, d = Math.hypot(dx, dy); if (d < 14) continue;
    const el = t.top / d, a = Math.atan2(dx, dy) / (2 * Math.PI) + 0.5, half = Math.max(t.w / d / (2 * Math.PI) * n, 0.5);
    for (let k = Math.round(a * n - 0.5 - half); k <= Math.round(a * n - 0.5 + half); k++) { const i = ((k % n) + n) % n; if (el > best[i]) { best[i] = el; dist[i] = d; top[i] = t.top; } }
  }
  for (let pass = 0; pass < n && best.includes(0); pass++) { const was = best.slice(); for (let i = 0; i < n; i++) if (!was[i]) for (const j of [(i + 1) % n, (i + n - 1) % n]) if (was[j]) { best[i] = was[j]; dist[i] = dist[j]; top[i] = top[j]; break; } } // small gaps take their neighbour
  const D = tex.image.data, h = T.DataUtils.toHalfFloat;
  for (let i = 0; i < n; i++) { D[i * 4] = h(dist[i]); D[i * 4 + 1] = h(top[i]); D[i * 4 + 2] = h(best[i] ? 1 : 0); D[i * 4 + 3] = h(Math.min(1, dist[i] / 1800)); }
  tex.needsUpdate = true;
}
