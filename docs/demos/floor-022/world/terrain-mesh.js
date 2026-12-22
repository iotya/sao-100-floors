// Ground: an adaptive grid (4 m far, 2 m on land, 1 m at the shore, 0.5 m at the stream) without cracks,
// plus the wide surroundings of the lake. All heights come from terrainAt().
import * as T from 'three';
import { terrainAt, shoreDistance, streamAt, builtDistance } from '../logic/terrain.js';
import { PATHS, ALL_HOUSES } from '../logic/layout.js';
import { PLACES } from '../logic/floor-data.js';
import { polyDist, rectDist } from '../logic/geom2d.js';
import { LAKE } from '../logic/lake.js';
import { clamp, fbm2, lerp, smoothstep } from '../logic/noise.js';
import { PALETTE } from '../logic/palette.js';
import { patch } from './materials.js';
import { LAYER } from './textures.js';

const HALF = 180, CELL = 4, SPLAT_HALF = 150, SPLAT_N = 400;

function levelOf(x, y) {
  const s = streamAt(x, y, 5.5); if (s) return 8;
  if (Math.abs(x) > 134 || Math.abs(y) > 134) return 1;
  const d = shoreDistance(x, y);
  if (d < -26) return 1;
  if (d > -7 && d < 8.5) return 4;
  if (Math.hypot(x - PLACES.plaza.x, y - PLACES.plaza.y) < 17) return 4;
  return 2;
}

/** Returns { positions, index } in local coordinates; exported for the tests. */
export function gridGround() {
  const n = HALF * 2 / CELL, level = new Uint8Array(n * n), pos = [], idx = [], seen = new Map(), S = CELL / 8;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) level[j * n + i] = levelOf(-HALF + (i + 0.5) * CELL, -HALF + (j + 0.5) * CELL);
  const vert = (gx, gy) => { // in eighths of a cell
    const k = gy * (n * 8 + 1) + gx; let v = seen.get(k);
    if (v === undefined) { const x = -HALF + gx * S, y = -HALF + gy * S; v = pos.length / 3; pos.push(x, y, terrainAt(x, y)); seen.set(k, v); }
    return v;
  };
  const at = (i, j) => (i < 0 || j < 0 || i >= n || j >= n ? 0 : level[j * n + i]);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const L = at(i, j), step = 8 / L, near = [at(i, j - 1), at(i + 1, j), at(i, j + 1), at(i - 1, j)];
    for (let b = 0; b < L; b++) for (let a = 0; a < L; a++) {
      const x0 = i * 8 + a * step, y0 = j * 8 + b * step, x1 = x0 + step, y1 = y0 + step, rim = [];
      const edge = (on, m, ax, ay, bx, by) => { rim.push(vert(ax, ay)); if (on && m > L) for (let t = 1; t < m / L; t++) rim.push(vert(ax + (bx - ax) * t * L / m, ay + (by - ay) * t * L / m)); };
      edge(b === 0, near[0], x0, y0, x1, y0); edge(a === L - 1, near[1], x1, y0, x1, y1); edge(b === L - 1, near[2], x1, y1, x0, y1); edge(a === 0, near[3], x0, y1, x0, y0);
      if (rim.length === 4) { // split along the flatter diagonal
        const z = k => pos[rim[k] * 3 + 2];
        if (Math.abs(z(0) - z(2)) < Math.abs(z(1) - z(3))) idx.push(rim[0], rim[1], rim[2], rim[0], rim[2], rim[3]); else idx.push(rim[0], rim[1], rim[3], rim[1], rim[2], rim[3]);
      } else { const c = vert((x0 + x1) / 2, (y0 + y1) / 2); for (let k = 0; k < rim.length; k++) idx.push(c, rim[k], rim[(k + 1) % rim.length]); }
    }
  }
  return { positions: pos, index: idx };
}

/** Land round the lake: rows offset outward from the shore polygon. The block's own area is dropped below the grid. */
function surroundings() {
  const offs = [-30, -6, 6, 22, 60, 130, 260, 460, 760, 1150], n = LAKE.length, pos = [], idx = [];
  const normals = LAKE.map((p, i) => { const a = LAKE[(i - 2 + n) % n], b = LAKE[(i + 2) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  for (let i = 0; i <= n; i++) for (const o of offs) {
    const p = LAKE[i % n], m = normals[i % n], x = p[0] + m[0] * o, y = p[1] + m[1] * o;
    // offset rows can fold back over a concave shore; the real height decides, so nothing pops out of the lake
    let z = o < 0 ? Math.min(-0.4, terrainAt(x, y)) : terrainAt(x, y);
    const inside = Math.max(Math.abs(x), Math.abs(y));
    if (inside < HALF + 40) z -= 7 * (1 - smoothstep(HALF - 6, HALF + 40, inside));
    pos.push(x, y, z);
  }
  const w = offs.length;
  for (let i = 0; i < n; i++) for (let k = 0; k < w - 1; k++) { const a = i * w + k, b = a + w; idx.push(a, a + 1, b + 1, a, b + 1, b); }
  return { positions: pos, index: idx };
}

function toGeometry({ positions, index }, name) {
  const g = new T.BufferGeometry(), n = positions.length / 3, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { p[i * 3] = positions[i * 3]; p[i * 3 + 1] = positions[i * 3 + 2]; p[i * 3 + 2] = -positions[i * 3 + 1]; }
  const ix = n > 65535 ? new Uint32Array(index) : new Uint16Array(index);
  for (let i = 0; i < ix.length; i += 3) { // make every triangle face up
    const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
    if ((p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]) < 0) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
  }
  g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setIndex(new T.BufferAttribute(ix, 1));
  g.computeVertexNormals(); g.computeBoundingSphere(); g.name = name;
  return g;
}

/** Ground cover weights: R packed earth, G grass, B pebbles, A light reaching the ground (contact shade). */
export function splatData(trees) {
  const N = SPLAT_N, D = new Uint8Array(N * N * 4), shade = new Float32Array(N * N).fill(1), px = 2 * SPLAT_HALF / N;
  const soft = (x, y, r, k) => {
    const i0 = Math.max(0, Math.floor((x - r + SPLAT_HALF) / px)), i1 = Math.min(N - 1, Math.ceil((x + r + SPLAT_HALF) / px)), j0 = Math.max(0, Math.floor((y - r + SPLAT_HALF) / px)), j1 = Math.min(N - 1, Math.ceil((y + r + SPLAT_HALF) / px));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(-SPLAT_HALF + (i + 0.5) * px - x, -SPLAT_HALF + (j + 0.5) * px - y) / r; if (d < 1) shade[j * N + i] *= 1 - k * (1 - d) * (1 - d); }
  };
  for (const t of trees) { if (t.young) soft(t.x, t.y, 1.6, 0.35); else { soft(t.x, t.y, 5.2, 0.24); soft(t.x, t.y, 1.3, 0.5); } }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -SPLAT_HALF + (i + 0.5) * px, y = -SPLAT_HALF + (j + 0.5) * px, q = (j * N + i) * 4, d = shoreDistance(x, y);
    let dirt = 0, grass = 0, pebble = 0, light = shade[j * N + i];
    if (d < -14) { D[q + 2] = 200; D[q + 3] = 255; continue; }
    const built = builtDistance(x, y), wob = fbm2(x / 3.1, y / 3.1, 2, 5) - 0.5;
    if (built < 6) {
      dirt = 1 - smoothstep(-0.6, 1.0, Math.hypot(x - PLACES.plaza.x, y - PLACES.plaza.y) - PLACES.plaza.diameter / 2 + wob * 1.6);
      const gutter = Math.exp(-(((Math.hypot(x - PLACES.plaza.x, y - PLACES.plaza.y) - 11.6) / 0.55) ** 2)); pebble = Math.max(pebble, gutter * 0.95); dirt *= 1 - gutter;
      for (const p of PATHS) {
        const g = polyDist(x, y, p.pts).d - p.half + wob * 0.9; if (g > 1.6) continue;
        if (p.kind === 'pebble') pebble = Math.max(pebble, 0.95 * (1 - smoothstep(-0.3, 0.9, g)));
        else if (p.kind === 'trail') dirt = Math.max(dirt, 0.5 * (1 - smoothstep(-0.5, 0.55, g)));
        else dirt = Math.max(dirt, (p.kind === 'track' ? 0.72 : 1) * (1 - smoothstep(-0.5, 0.7, g)));
      }
      for (const h of ALL_HOUSES) { // worn ground at the door, damp shade along the walls
        if (Math.abs(x - h.x) > 13 || Math.abs(y - h.y) > 13) continue;
        const r = rectDist(x, y, h.rect), [f, s] = h.to(x, y);
        light *= 1 - 0.5 * (1 - smoothstep(0, 1.5, r));
        if (f > h.d / 2) dirt = Math.max(dirt, 0.85 * (1 - smoothstep(0.8, 3.0, Math.hypot((f - h.d / 2 - 2.4) * 0.8, s) + wob)));
      }
    }
    const houses = Math.min(...ALL_HOUSES.map(h => Math.hypot(x - h.x, y - h.y)));
    const meadow = (1 - smoothstep(15, 30, houses)) * smoothstep(0.34, 0.6, fbm2(x / 7, y / 7, 3, 9) + 0.1), verge = (1 - smoothstep(0.3, 3.2, built)) * lerp(0.7, 0.16, smoothstep(14, 26, houses)), bank = (1 - smoothstep(5, 13, d)) * smoothstep(1.4, 4, d) * 0.85;
    const cx = Math.hypot(x - PLACES.clearing.x, y - PLACES.clearing.y), glade = (1 - smoothstep(8, 13, cx)) * 0.55 * smoothstep(0.4, 0.62, fbm2(x / 4, y / 4, 2, 19));
    grass = clamp(Math.max(meadow, verge, bank, glade, 0.35 * smoothstep(0.62, 0.75, fbm2(x / 11, y / 11, 3, 29))), 0, 1);
    pebble = Math.max(pebble, 1 - smoothstep(1.1, 3.4, d + wob * 2.4));
    const s = streamAt(x, y, 5); if (s) { if (s.d < s.half + 0.35) dirt = Math.max(dirt, 1 - smoothstep(s.half - 0.1, s.half + 0.35, s.d)); pebble = Math.max(pebble, 1 - smoothstep(s.half + 0.1, s.half + 1.0, s.d + wob)); grass = Math.max(grass, 0.8 * (1 - smoothstep(s.half + 0.8, s.half + 3.4, s.d))); }
    D[q] = dirt * 255; D[q + 1] = grass * 255; D[q + 2] = pebble * 255; D[q + 3] = clamp(light, 0.15, 1) * 255;
  }
  return { data: D, size: N };
}

export function createTerrain(mats, trees) {
  const splat = splatData(trees), tex = new T.DataTexture(splat.data, splat.size, splat.size, T.RGBAFormat, T.UnsignedByteType);
  tex.minFilter = tex.magFilter = T.LinearFilter; tex.colorSpace = T.NoColorSpace; tex.needsUpdate = true; tex.name = 'f022-splat';
  const m = new T.MeshStandardMaterial({ roughness: 0.95, metalness: 0, dithering: true }), col = k => ({ value: new T.Color(PALETTE[k]) });
  m.name = 'f022-ground';
  const uniforms = {
    uDetail: mats.shared.uDetail, uSplat: { value: tex }, uCaustic: { value: 0 }, uWindTime: mats.shared.uWindTime,
    cLitter: col('litter'), cDirt: col('dirt'), cDirtDark: col('dirtDark'), cGrass: col('grass'), cGrassDry: col('grassDry'), cPebble: col('pebble'), cBed: col('lakeBed'), cMoss: col('moss'), cFar: col('needleDeep'),
  };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = patch(s.vertexShader, [['#include <common>', '#include <common>\nvarying vec3 vGround;'], ['#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xyz;']]);
    s.fragmentShader = patch(s.fragmentShader, [
      ['#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uDetail; uniform sampler2D uSplat; uniform float uCaustic, uWindTime;
        uniform vec3 cLitter, cDirt, cDirtDark, cGrass, cGrassDry, cPebble, cBed, cMoss, cFar; varying vec3 vGround;
        float gHeight = 0.0, gLight = 1.0, gWet = 0.0;`],
      ['#include <normal_pars_fragment>', `#include <normal_pars_fragment>
        vec3 bumpNormal(vec3 n, float h, float fade) {
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, n), r2 = cross(n, px); float det = dot(px, r1);
          return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) * fade);
        }`],
      ['#include <color_fragment>', `#include <color_fragment>
        vec2 q = vGround.xz; float dist = length(vViewPosition), edge = max(abs(q.x), abs(q.y));
        vec4 sp = texture2D(uSplat, vec2(q.x, -q.y) / ${(SPLAT_HALF * 2).toFixed(1)} + 0.5);
        sp = mix(sp, vec4(0.0, 0.3, step(q.y * 0.0 + vGround.y, 0.4), 0.8), smoothstep(${(SPLAT_HALF - 14).toFixed(1)}, ${(SPLAT_HALF - 2).toFixed(1)}, edge));
        vec4 broad = texture(uDetail, vec3(q * 0.021, ${LAYER.plain}.0)), mid = texture(uDetail, vec3(q * 0.13 + 0.37, ${LAYER.plain}.0));
        vec4 tN = texture(uDetail, vec3(q * 0.62, ${LAYER.needles}.0)), tD = texture(uDetail, vec3(q * 0.42, ${LAYER.dirt}.0)), tG = texture(uDetail, vec3(q * 0.55, ${LAYER.grass}.0)), tP = texture(uDetail, vec3(q * 0.93, ${LAYER.pebbles}.0)), tQ = texture(uDetail, vec3(q.yx * 0.37 + 0.21, ${LAYER.pebbles}.0));
        tP = mix(tP, tQ, smoothstep(0.62, 0.8, broad.a + mid.a * 0.3)); tP.rgb = mix(vec3(dot(tP.rgb, vec3(0.333))), tP.rgb, 1.6) * vec3(1.03, 1.0, 0.94);
        float n = (mid.a - 0.55) * 1.4;
        // height-aware blend: tall stones and blades win at the border, so no edge is a line
        float wD = smoothstep(0.32, 0.72, sp.r + n * 0.5 + (tD.a - 0.5) * 0.3), wG = smoothstep(0.3, 0.75, sp.g + n * 0.6 + (tG.a - 0.35) * 0.5), wP = smoothstep(0.36, 0.7, sp.b + n * 0.35 + (tP.a - 0.45) * 0.55);
        vec3 needles = mix(cLitter, cMoss, smoothstep(0.52, 0.72, broad.a + mid.a * 0.25) * 0.4) * tN.rgb * 2.0;
        vec3 grass = mix(cGrass, cGrassDry, clamp(broad.r * 2.2 - 0.75 + n * 0.5, 0.0, 1.0)) * tG.rgb * 2.0;
        vec3 dirt = mix(cDirt, cDirtDark, clamp(0.5 + n * 1.2 - sp.r * 0.35, 0.0, 1.0)) * tD.rgb * 2.0 * (0.74 + 0.6 * texture(uDetail, vec3(q.yx * 0.057 + 0.6, ${LAYER.plain}.0)).a);
        dirt = mix(dirt, needles * vec3(0.95, 1.0, 0.92), smoothstep(0.62, 0.95, broad.a * 0.6 + tN.a * 0.35 + (1.0 - mid.a) * 0.5) * 0.7); // blown needles gather in drifts
        float under = smoothstep(0.06, -0.5, vGround.y);
        vec3 stones = mix(cPebble, cBed, smoothstep(-0.5, -3.2, vGround.y)) * tP.rgb * 2.0;
        vec3 g = mix(needles, grass, wG); gHeight = mix(tN.a * 0.022, tG.a * 0.03, wG);
        g = mix(g, dirt, wD * (1.0 - under)); gHeight = mix(gHeight, tD.a * 0.012, wD);
        g = mix(g, stones, max(wP, under)); gHeight = mix(gHeight, tP.a * 0.022, max(wP, under));
        g *= 0.86 + 0.28 * broad.r * 2.0 * 0.5;
        vec4 crowns = texture(uDetail, vec3(q * 0.0052, ${LAYER.pebbles}.0)); g = mix(g, cFar * (0.35 + 0.9 * crowns.r * crowns.a), smoothstep(170.0, 420.0, edge) * step(0.6, vGround.y)); // far hills read as forest
        gWet = max(max(under, smoothstep(0.45, 0.85, sp.r * sp.b)), smoothstep(0.24, 0.05, vGround.y) * wP); g *= mix(1.0, 0.42, gWet);
        gLight = mix(sp.a, 1.0, under);
        diffuseColor.rgb = g;`],
      ['#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.95, 0.5, gWet);'],
      ['#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = bumpNormal(normal, gHeight, 1.0 - smoothstep(9.0, 34.0, dist));'],
      ['#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= gLight; reflectedLight.indirectSpecular *= gLight * 0.6; reflectedLight.directDiffuse *= mix(1.0, gLight, 0.25);
        { float sunk = smoothstep(0.0, -0.06, vGround.y); reflectedLight.directSpecular *= 1.0 - sunk; reflectedLight.indirectSpecular *= 1.0 - sunk; } // the glint belongs to the surface, not the bed
        if (uCaustic > 0.001 && vGround.y < 0.0 && vGround.y > -2.6) { // light net on the shallow bed
          vec2 c = q * 0.32; float a = texture(uDetail, vec3(c + uWindTime * vec2(0.021, 0.013), ${LAYER.plain}.0)).a, b = texture(uDetail, vec3(c * 1.31 - uWindTime * vec2(0.017, 0.022), ${LAYER.plain}.0)).a;
          reflectedLight.directDiffuse *= 1.0 + uCaustic * 2.2 * pow(max(1.0 - abs(a - b) * 9.0, 0.0), 3.0) * smoothstep(0.0, -0.25, vGround.y) * smoothstep(-2.6, -1.2, vGround.y);
        }`],
    ]);
  };
  const group = new T.Group(); group.name = 'terrain';
  const near = new T.Mesh(toGeometry(gridGround(), 'ground'), m), far = new T.Mesh(toGeometry(surroundings(), 'surroundings'), m);
  near.receiveShadow = true; near.name = 'ground'; far.name = 'surroundings';
  group.add(near, far);
  return { group, near, far, material: m, uniforms, splat: tex };
}
