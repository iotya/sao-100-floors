// 全層共用材質。貼圖只引用倉庫內既有的 CC0 PBR（../floor-001/textures/pbr），取其明暗與法線，顏色由頂點色／實例色決定。
import * as THREE from 'three';
import { PALETTE } from '../config/look.js';
import { boardCanvas, branchCanvas, pavingCanvas, paperCanvas, ropeCanvas, steelCanvas } from './canvas-textures.js';

export const PBR_ROOT = '../floor-001/textures/pbr/';
// 每張 diffuse 的線性平均亮度，用來把貼圖換算成「相對明暗」
const MEAN = { castle_stone: 0.196, cobble: 0.145, dark_iron: 0.032, oak_wood: 0.050, plaster: 0.265, roof: 0.056 };

const NOISE = /* glsl */ `
float f88h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float f88n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(f88h(i), f88h(i+vec2(1,0)), f.x), mix(f88h(i+vec2(0,1)), f88h(i+vec2(1,1)), f.x), f.y); }`;

/** 朝上的面依世界法線混霜；貼圖只取亮度；rock 為岩體的層理。 */
// 岩面起伏：世界座標的三層噪聲，用螢幕微分求法線；遠處淡掉
const BUMP = /* glsl */ `
float f88h3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float f88n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(f88h3(i), f88h3(i+vec3(1,0,0)), f.x), mix(f88h3(i+vec3(0,1,0)), f88h3(i+vec3(1,1,0)), f.x), f.y), mix(mix(f88h3(i+vec3(0,0,1)), f88h3(i+vec3(1,0,1)), f.x), mix(f88h3(i+vec3(0,1,1)), f88h3(i+vec3(1,1,1)), f.x), f.y), f.z); }
vec3 f88bump(vec3 p, vec3 n, float steep){
  float a = f88n3(p * vec3(.55, .9, .55)), b = f88n3(p * vec3(1.7, 2.9, 1.7) + 7.), d = f88n3(p * vec3(5.3, 7.1, 5.3) + 3.);
  float h = mix(a * .16 + b * .035, abs(a - .5) * 1.5 + abs(b - .5) * .42 + d * .07, steep), k = 1. - smoothstep(.02, .22, length(fwidth(p)));
  vec3 sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * n - g * k * (.45 + .55 * steep) + n * 1e-7); }`;
function patch(material, { frost = 0, mean = 0, contrast = 1, rock = false }) {
  const uniforms = { uFrost: { value: frost }, uMean: { value: mean }, uContrast: { value: contrast } };
  material.userData.uniforms = uniforms;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWN; varying vec3 vWP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 fwp = vec4(transformed, 1.0); vec3 fwn = objectNormal;
        #ifdef USE_INSTANCING
          fwp = instanceMatrix * fwp; fwn = mat3(instanceMatrix) * fwn;
        #endif
        vWP = (modelMatrix * fwp).xyz; vWN = mat3(modelMatrix) * fwn;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWN; varying vec3 vWP; uniform float uFrost, uMean, uContrast; float f88frost = 0.0;${NOISE}${rock ? BUMP : ''}`)
      .replace('#include <map_fragment>', mean > 0 ? /* glsl */ `
        #ifdef USE_MAP
          float f88l = dot(texture2D(map, vMapUv).rgb, vec3(0.3333)) / uMean;
          diffuseColor.rgb *= mix(1.0, clamp(f88l, 0.12, 2.6), uContrast);
        #endif` : '#include <map_fragment>')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec3 f88wn = normalize(vWN);
        ${rock ? 'f88wn = f88bump(vWP, f88wn, smoothstep(.86, .58, f88wn.y));' : ''}
        ${rock ? `float st = f88n(vec2(vWP.y * 1.3 + f88n(vWP.xz * .16) * 5.0, 3.0)); float gr = f88n(vWP.xz * .9 + vWP.y * .7) * .6 + f88n(vWP.xz * 3.7 - vWP.y * 2.9) * .4;
        diffuseColor.rgb *= .62 + .5 * st * gr + .45 * gr;` : ''}
        float f88g = f88n(vWP.xz * 1.9) * .6 + f88n(vWP.xz * 7.3) * .4;
        f88frost = smoothstep(${rock ? '.42, .92' : '.55, .96'}, f88wn.y + (f88g - .5) * .35) * uFrost * (.55 + .9 * f88g);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.807, .855, .887), clamp(f88frost, 0.0, .92));`)
      .replace('#include <normal_fragment_maps>', rock ? '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(f88wn, 0.0)).xyz);' : '#include <normal_fragment_maps>')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .9, clamp(f88frost, 0.0, 1.0));')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - clamp(f88frost, 0.0, 1.0);');
  };
  material.customProgramCacheKey = () => `f088:${rock ? 'r' : 'n'}:${mean > 0 ? 'l' : 'c'}`;
  return material;
}

export function createMaterials(ctx = {}) {
  const maps = [], load = (name, kind, srgb) => {
    const t = ctx.loadTexture?.(`${PBR_ROOT}${name}_${kind}.webp`);
    if (!t) return null;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ctx.anisotropy ?? 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    maps.push(t); return t;
  };
  const cache = {};
  const pbr = (name) => (cache[name] ??= { map: load(name, 'diff', true), normalMap: load(name, 'nor'), roughnessMap: load(name, 'rough') });
  // canvas 貼圖：u、v 以公尺為單位，由 repeat 換算
  const canvasMap = (draw, sx, sy, srgb = true) => {
    const c = draw(ctx.makeCanvas); if (!c) return null;
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(sx, sy); t.anisotropy = ctx.anisotropy ?? 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; maps.push(t); return t;
  };
  const std = (opts, name, p) => {
    const tex = name ? pbr(name) : {}, clean = Object.fromEntries(Object.entries({ ...tex, ...opts }).filter(([, v]) => v != null));
    const scale = clean.repeat ?? 1; delete clean.repeat;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, ...clean });
    if (name) for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) { m[k] = m[k].clone(); m[k].repeat.set(scale, scale); maps.push(m[k]); }   // clone 共用影像來源
    return patch(m, { mean: name ? MEAN[name] : 0, ...p });
  };
  const paving = canvasMap(pavingCanvas, 1 / 3.6, 1 / 3.6), board = canvasMap(boardCanvas, 1, 1), steelTex = canvasMap(steelCanvas, 0.5, 0.5);
  const inst = (m) => { m.vertexColors = false; return m; };   // InstancedMesh 走 instanceColor，幾何不帶頂點色
  const mats = {
    wood: std({ roughness: 0.9, repeat: 0.42, normalScale: new THREE.Vector2(0.7, 0.7) }, 'oak_wood', { frost: 0.42, contrast: 0.8 }),
    hinoki: std({ roughness: 0.82, repeat: 0.36, normalScale: new THREE.Vector2(0.55, 0.55) }, 'oak_wood', { frost: 0.5, contrast: 0.5 }),
    lacquer: std({ roughness: 0.55, repeat: 0.5, normalScale: new THREE.Vector2(0.25, 0.25) }, 'oak_wood', { frost: 0.55, contrast: 0.32 }),
    plaster: std({ roughness: 0.95, repeat: 0.4 }, 'plaster', { frost: 0.2, contrast: 1 }),
    tile: std({ roughness: 0.6, repeat: 0.55, normalScale: new THREE.Vector2(0.9, 0.9) }, 'roof', { frost: 0.62, contrast: 0.45 }),
    stone: std({ roughness: 0.88, repeat: 0.45 }, 'castle_stone', { frost: 0.45, contrast: 0.55 }),
    slab: std({ roughness: 0.62, repeat: 0.8, normalScale: new THREE.Vector2(0.35, 0.35) }, 'plaster', { frost: 0.3, contrast: 1 }),
    paving: std({ map: paving, bumpMap: paving, bumpScale: 1.4, roughness: 0.58 }, null, { frost: 0.26 }),
    gravel: std({ roughness: 0.9, repeat: 0.55 }, 'cobble', { frost: 0.35, contrast: 0.8 }),
    steel: std({ map: steelTex, roughness: 0.48, metalness: 0.7 }, null, { frost: 0.4 }),
    bright: std({ roughness: 0.28, metalness: 0.9 }, null, { frost: 0 }),
    bronze: std({ roughness: 0.55, metalness: 0.65 }, null, { frost: 0.3 }),
    rope: std({ map: canvasMap(ropeCanvas, 3, 6), roughness: 1 }, null, { frost: 0.25 }),
    cloth: std({ roughness: 0.96, side: THREE.DoubleSide }, null, { frost: 0 }),
    skin: std({ roughness: 0.72 }, null, { frost: 0 }),
    rock: std({ roughness: 0.97 }, null, { frost: 0.75, rock: true }),
    foliage: std({ roughness: 0.95, side: THREE.DoubleSide }, null, { frost: 0.85 }),
    needle: std({ map: canvasMap(branchCanvas, 1, 1), alphaTest: 0.38, roughness: 0.95, side: THREE.DoubleSide }, null, { frost: 0.3 }),
    paper: new THREE.MeshStandardMaterial({ vertexColors: true, map: canvasMap(paperCanvas, 1, 1), emissive: PALETTE.lantern, emissiveIntensity: 0.9, emissiveMap: null, roughness: 0.9 }),
    paperWall: new THREE.MeshStandardMaterial({ vertexColors: true, emissive: PALETTE.lantern, emissiveIntensity: 0.55, roughness: 0.9 }),
    flame: new THREE.MeshBasicMaterial({ color: '#FFD9A0' }),
    // 以下給 InstancedMesh
    plateWood: inst(std({ map: board, bumpMap: board, bumpScale: 1.1, roughness: 0.78 }, null, { frost: 0.34 })),
    plateStone: inst(std({ roughness: 0.66, repeat: 0.9, normalScale: new THREE.Vector2(0.5, 0.5) }, 'plaster', { frost: 0.24, contrast: 1 })),
    gateRed: inst(std({ roughness: 0.52, repeat: 0.6, normalScale: new THREE.Vector2(0.3, 0.3) }, 'oak_wood', { frost: 0.3, contrast: 0.35 })),
    instLacquer: inst(std({ roughness: 0.55, repeat: 0.6, normalScale: new THREE.Vector2(0.25, 0.25) }, 'oak_wood', { frost: 0.6, contrast: 0.3 })),
    instWood: inst(std({ roughness: 0.9, repeat: 0.5 }, 'oak_wood', { frost: 0.4, contrast: 0.7 })),
    instHinoki: inst(std({ roughness: 0.82, repeat: 0.36, normalScale: new THREE.Vector2(0.6, 0.6) }, 'oak_wood', { frost: 0.45, contrast: 0.5 })),
    instStone: inst(std({ roughness: 0.86, repeat: 0.6 }, 'castle_stone', { frost: 0.42, contrast: 0.45 })),
    instSteel: inst(std({ map: steelTex, roughness: 0.46, metalness: 0.72 }, null, { frost: 0.25 })),
    rivet: inst(std({ roughness: 0.4, metalness: 0.75 }, null, { frost: 0.15 })),
  };
  mats.plateWood.userData.boardMap = board; mats.plateWood.vertexColors = true;   // plankGeometry 用頂點色壓暗側面
  mats.dispose = () => { for (const t of maps) t.dispose(); for (const m of Object.values(mats)) m.dispose?.(); };
  Object.defineProperty(mats, 'dispose', { enumerable: false });
  return mats;
}
