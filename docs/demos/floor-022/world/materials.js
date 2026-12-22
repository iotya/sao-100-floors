// Materials: three's standard material with small additions (texture array, baked occlusion, window glow, wind).
// Chunk names and variables checked against r170. patch() throws when an anchor is missing, so a three.js
// upgrade fails loudly instead of silently losing an effect.
import * as T from 'three';
import { createDetailTexture, createFoliageTexture, LAYER } from './textures.js';
import { linear } from './geo-builder.js';
import { PALETTE } from '../logic/palette.js';
import { LOOK } from './look.js';

export const GLOW_SLOTS = 16;
export function patch(source, pairs) {
  for (const [anchor, text] of pairs) {
    if (!source.includes(anchor)) throw new Error(`shader anchor not found: ${anchor}`);
    source = source.replace(anchor, () => text);
  }
  return source;
}

const BUMP = /* glsl */`
vec3 bumpNormal(vec3 n, float h, float fade) { // h in metres, screen-space gradient
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, n), r2 = cross(n, px);
  float det = dot(px, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - g * fade);
}
vec3 bumpFrom(vec3 n, vec2 dh, float fade) { // height steps to the next pixel, taken from the texture itself: no 2x2 blocks
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, n), r2 = cross(n, px); float det = dot(px, r1);
  vec3 g = sign(det) * (dh.x * r1 + dh.y * r2); float lim = abs(det) * 0.9, l = length(g); return normalize(abs(det) * n - g * fade * min(1.0, lim / max(l, 1e-12)));
}`;
export const WIND_PARS = /* glsl */`
uniform float uWindTime, uGust, uSway; uniform vec2 uWindDir;`;

export function createMaterials({ anisotropy = 4 } = {}) {
  const detail = createDetailTexture(anisotropy), foliage = createFoliageTexture(anisotropy);
  const shared = {
    uDetail: { value: detail }, uFoliage: { value: foliage }, uGlow: { value: new Float32Array(GLOW_SLOTS) }, uGlowColor: { value: new T.Color(PALETTE.window).multiplyScalar(LOOK.window.emissive) },
    uWindTime: { value: 0 }, uGust: { value: 0.3 }, uSway: { value: LOOK.tree.sway }, uWindDir: { value: new T.Vector2(0.92, -0.38) },
    uSunDir: { value: new T.Vector3(0, 1, 0) }, uSunColor: { value: new T.Color(1, 1, 1) },
  };

  // timber, stone, roofs, props
  const structure = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, dithering: true });
  structure.name = 'f022-structure';
  structure.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uDetail: shared.uDetail, uGlow: shared.uGlow, uGlowColor: shared.uGlowColor });
    s.vertexShader = patch(s.vertexShader, [
      ['#include <common>', '#include <common>\nattribute vec3 aux; varying vec3 vAux; varying vec2 vGrain; varying float vHigh;'],
      ['#include <project_vertex>', `#include <project_vertex>
        vAux = aux; vGrain = uv; vec4 hp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          hp = instanceMatrix * hp; vGrain += fract(instanceMatrix[3].xz * vec2(0.371, 0.733) + instanceMatrix[3].zx * 0.119);
        #endif
        vHigh = (modelMatrix * hp).y;`],
    ]);
    s.fragmentShader = patch(s.fragmentShader, [
      ['#include <common>', `#include <common>\nprecision highp sampler2DArray;\nuniform sampler2DArray uDetail; uniform float uGlow[${GLOW_SLOTS}]; uniform vec3 uGlowColor; varying vec3 vAux; varying vec2 vGrain; varying float vHigh;`],
      ['#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${BUMP}`],
      ['#include <color_fragment>', `#include <color_fragment>
        vec4 det = texture(uDetail, vec3(vGrain, floor(vAux.x + 0.5)));
        bool isGlass = vAux.z > 0.5;
        if (!isGlass) diffuseColor.rgb *= det.rgb * 2.0;
        float wetLine = (1.0 - smoothstep(0.05, 0.42, vHigh)) * step(-9.0, vHigh);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.43, 0.42), wetLine);`],
      ['#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = isGlass ? 0.12 : mix(clamp(roughnessFactor + (0.5 - det.a) * 0.25, 0.3, 1.0), 0.42, wetLine);'],
      ['#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (!isGlass) { float ly = floor(vAux.x + 0.5); vec2 gx = dFdx(vGrain), gy = dFdy(vGrain); normal = bumpFrom(normal, (vec2(texture(uDetail, vec3(vGrain + gx, ly)).a, texture(uDetail, vec3(vGrain + gy, ly)).a) - det.a) * 0.011, 1.0 - smoothstep(9.0, 34.0, vViewPosition.z)); }'],
      ['#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (isGlass) totalEmissiveRadiance += uGlowColor * uGlow[int(vAux.z + 0.5)] * (0.62 + 0.38 * smoothstep(0.95, 0.1, vGrain.y));'],
      ['#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vAux.y; reflectedLight.indirectSpecular *= vAux.y * vAux.y;'],
    ]);
  };

  /** Foliage: alpha-tested cards. kind: 'tree' bends like a trunk with boughs, 'low' bends from the ground. */
  const foliageMaterial = (name, kind, side = T.DoubleSide) => {
    const m = new T.MeshStandardMaterial({ map: foliage, vertexColors: true, roughness: 0.82, metalness: 0, alphaTest: 0.42, side, dithering: true });
    m.name = name; m.alphaToCoverage = true;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uWindTime: shared.uWindTime, uGust: shared.uGust, uSway: shared.uSway, uWindDir: shared.uWindDir, uSunDir: shared.uSunDir, uSunColor: shared.uSunColor });
      s.vertexShader = patch(s.vertexShader, [
        ['#include <common>', `#include <common>\n${WIND_PARS}\nattribute float shade; varying float vShade; varying vec3 vRootTint;`],
        ['#include <begin_vertex>', `#include <begin_vertex>\n${windCode(kind)}`],
      ]);
      s.fragmentShader = patch(s.fragmentShader, [
        ['#include <common>', '#include <common>\nuniform vec3 uSunDir, uSunColor; varying float vShade; varying vec3 vRootTint;'],
        ['#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= 2.0 * vRootTint;'],
        ['#include <normal_fragment_maps>', 'normal = normalize(vNormal);'], // cards keep their crown normal on both sides
        ['#include <aomap_fragment>', `#include <aomap_fragment>
          reflectedLight.indirectDiffuse *= vShade; reflectedLight.indirectSpecular *= vShade * 0.5; reflectedLight.directSpecular *= 0.4;
          // thin needles let low sun through: warm rim when looking toward the light
          float facingSun = dot(normalize(vViewPosition), normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz)), through = pow(max(-facingSun, 0.0), 6.0);
          reflectedLight.directDiffuse *= mix(0.3, 1.0, smoothstep(-0.75, 0.35, facingSun)) * mix(0.55, 1.0, vShade); // the far side of a crown is in its own shade
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunColor * through * 0.22 * vShade * vShade;`],
      ]);
    };
    return m;
  };
  const tree = foliageMaterial('f022-tree', 'tree'), low = foliageMaterial('f022-low', 'low');
  // hanging net: same atlas, no wind code (it is moved as an object)
  const net = new T.MeshStandardMaterial({ map: foliage, color: new T.Color(PALETTE.net).multiplyScalar(2), roughness: 1, alphaTest: 0.3, side: T.DoubleSide });
  net.alphaToCoverage = true; net.name = 'f022-net';

  // trees cast their shadow through an alpha-tested depth material so the forest floor is dappled
  const treeDepth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: foliage, alphaTest: 0.42, side: T.DoubleSide });
  treeDepth.name = 'f022-tree-depth';
  treeDepth.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uWindTime: shared.uWindTime, uGust: shared.uGust, uSway: shared.uSway, uWindDir: shared.uWindDir });
    s.vertexShader = patch(s.vertexShader, [
      ['#include <common>', `#include <common>\n${WIND_PARS}\nattribute float shade; varying float vShade; varying vec3 vRootTint;`],
      ['#include <begin_vertex>', `#include <begin_vertex>\n${windCode('tree')}`],
    ]);
  };
  return {
    shared, detail, foliage, structure, tree, low, net, treeDepth, linear, LAYER,
    dispose() { for (const m of [structure, tree, low, net, treeDepth, detail, foliage]) m.dispose(); },
  };
}

/** Sway from the shared gust. Phase comes from where the plant stands, so a gust crosses the wood. */
function windCode(kind) {
  const tree = kind === 'tree';
  return /* glsl */`
  vShade = shade; vRootTint = vec3(1.0);
  #ifdef USE_INSTANCING
  {
    vec3 root = instanceMatrix[3].xyz;
    float along = dot(root.xz, uWindDir), h = position.y, seed = fract(sin(dot(root.xz, vec2(12.9898, 78.233))) * 43758.5453);
    float gust = uGust * (0.75 + 0.5 * sin(uWindTime * 0.55 - along * 0.045)) + 0.12;
    vRootTint = mix(vec3(0.84, 0.9, 0.98), vec3(1.16, 1.09, 0.92), seed);
    vec2 push = uWindDir * gust;
    ${tree ? `
    float bend = h * h * uSway, slow = sin(uWindTime * (0.9 + 0.35 * seed) - along * 0.12 + seed * 6.28);
    vec2 lean = push * bend * (0.55 + 0.45 * slow);
    float r = length(position.xz), flutter = sin(uWindTime * 2.3 + position.y * 23.0 + atan(position.z, position.x + 0.0001) * 2.0 + seed * 9.0);
    transformed.y += r * (flutter * 0.10 * gust - 0.02 * gust);` : `
    float bend = h * h * 0.32, slow = sin(uWindTime * (2.1 + seed) - along * 0.6 + seed * 6.28);
    vec2 lean = push * bend * (0.6 + 0.55 * slow);`}
    // world push -> instance space (uniform scale and yaw only)
    mat3 im = mat3(instanceMatrix); float sc = max(dot(im[1], im[1]), 1e-6);
    transformed += (transpose(im) * vec3(lean.x, 0.0, lean.y)) / sc * ${tree ? 'length(im[1])' : '1.0'};
  }
  #endif`;
}
