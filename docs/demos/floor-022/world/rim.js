// Edge of the floor above: slab, truss, ribs, bracing and railing, seen 2.5 to 5 km away. A bay is about 28 pixels wide
// there, so the steelwork is a mip-mapped picture with alpha on a plain band: thin geometry would break up into dots.
import * as T from 'three';
import { UPPER_RIM } from '../logic/floor-data.js';
import { floorToLocal } from '../logic/coords.js';
import { PALETTE } from '../logic/palette.js';
import { clamp, lerp, rng } from '../logic/noise.js';
import { LOOK } from './look.js';
import { patch } from './materials.js';
import { linear, mixRgb, scaleRgb } from './geo-builder.js';

const W = 512, H = 256;
/** Two bays side by side, v = 0 at the lower chord. RGB multiplies the steel colour (128 = 1), alpha is what is solid. */
export function rimPixels() {
  const { slab, truss, bay, rail, rib, chord, brace } = UPPER_RIM, D = new Uint8Array(W * H * 4), tall = truss + slab + rail, mx = 2 * bay / W, my = tall / H, soft = (mx + my) / 2;
  const cover = (d, half) => clamp((half - d) / soft + 0.5, 0, 1); // share of a pixel covered by a bar whose axis is d metres away
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x + 0.5) * mx, z = (y + 0.5) * my, b = Math.floor(u / bay), f = u - b * bay, toRib = Math.min(f, bay - f), o = (y * W + x) * 4; let k = 1, a;
    const post = cover(toRib, rib / 2);
    if (z < truss) { // open steel: chord, ribs, one brace per bay leaning the other way in the next
      const run = b % 2 ? f / bay : 1 - f / bay, slope = truss / bay, line = Math.abs(z - run * truss) / Math.hypot(1, slope), low = cover(Math.abs(z - chord / 2), chord / 2), diag = cover(line, brace / 2), plate = cover(Math.hypot(toRib, z - (((b % 2 ? f : bay - f) < bay / 2) ? 0 : truss)), rib * 1.15); // gusset at each joint
      a = Math.max(low, post, diag, plate); k = low > 0.5 ? 0.92 : post > 0.5 ? 0.66 : 0.8;
    } else if (z < truss + slab) { // plated face with an edge beam below and above, ribs carried up as buttresses
      const h = z - truss, seam = Math.abs(((u / bay * 4) % 1) - 0.5) > 0.47 ? 0.86 : 1; a = 1;
      k = h < 8 ? 1.22 : h > slab - 6 ? 1.3 : lerp(0.82, 1.0, h / slab) * seam; k *= lerp(1, 0.62, post) * (h > 8 && h < 11 ? 0.6 : 1);
    } else { // railing: posts, a top bar and a middle bar
      const h = z - truss - slab, p = Math.abs(((u / bay * 6) % 1) - 0.5) * bay / 6; a = Math.max(cover(p, 1.1), cover(Math.abs(h - rail + 1.6), 1.1), cover(Math.abs(h - rail / 2), 0.7)); k = 1.0;
    }
    const v = clamp(k * 128, 0, 255); D[o] = v; D[o + 1] = v; D[o + 2] = v; D[o + 3] = Math.round(a * 255);
  }
  return D;
}
export function rimGeometry() {
  const { radius: R, z, slab, truss, bay, rail } = UPPER_RIM, c = floorToLocal(...UPPER_RIM.centerFloor), n = Math.round(Math.PI * R / bay) * 2, r = rng(1022);
  const pos = [], nor = [], col = [], uv = [], idx = [], steel = linear(PALETTE.steel), rust = linear(PALETTE.rust), lo = z - truss, top = z + slab + rail;
  for (let i = 0; i < n; i++) {
    const worn = r() < 0.2 ? 0.3 + 0.4 * r() : 0.05, k = scaleRgb(mixRgb(steel, rust, worn), 0.88 + 0.24 * r()), at = pos.length / 3;
    for (const [e, h] of [[0, lo], [1, lo], [1, top], [0, top]]) { const a = (i + e) / n * 2 * Math.PI, s = Math.sin(a), q = Math.cos(a); pos.push(c.x + s * R, h, -(c.y + q * R)); nor.push(-s * 0.94, -0.34, q * 0.94); col.push(...k); uv.push((i % 2 + e) / 2, h === lo ? 0 : 1); }
    idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  const g = new T.BufferGeometry(), f = (v, k) => new T.Float32BufferAttribute(v, k);
  g.setAttribute('position', f(pos, 3)); g.setAttribute('normal', f(nor, 3)); g.setAttribute('color', f(col, 3)); g.setAttribute('uv', f(uv, 2)); g.setIndex(idx); g.computeBoundingSphere(); g.name = 'rim';
  return g;
}
export function createRim(anisotropy = 4) {
  const map = new T.DataTexture(rimPixels(), W, H, T.RGBAFormat, T.UnsignedByteType); map.wrapS = T.RepeatWrapping; map.generateMipmaps = true; map.minFilter = T.LinearMipmapLinearFilter; map.magFilter = T.LinearFilter; map.anisotropy = anisotropy; map.colorSpace = T.NoColorSpace; map.name = 'f022-rim'; map.needsUpdate = true;
  const m = new T.MeshLambertMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, dithering: true }); m.name = 'f022-rim';
  m.onBeforeCompile = s => { s.fragmentShader = patch(s.fragmentShader, [
    ['#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= 2.0;'],
    ['#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'], // the band is lit the same from either side
    ['#include <fog_fragment>', `float haze = (1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth)) * ${LOOK.rim.haze.toFixed(2)}; gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, haze);`]]); }; // stands above most of the lake haze
  const mesh = new T.Mesh(rimGeometry(), m); mesh.name = 'upper-floor-rim'; mesh.frustumCulled = false; mesh.renderOrder = -50; // after the sky and its stars, before water and smoke
  return mesh;
}
