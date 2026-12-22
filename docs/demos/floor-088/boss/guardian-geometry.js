// ai_assisted: true · ai_role: 組合一尊力士的幾何與材質 · human_curator: "@iotya" · human_reviewed: false
import * as THREE from 'three';
import { createKit } from './geo-kit.js';
import { boneIndex, restOf } from './guardian-skeleton.js';
import { buildHead, buildRibbon, buildTorso, buildWaist } from './guardian-torso.js';
import { buildArms, buildLegs, buildPole } from './guardian-limbs.js';

export const BUCKETS = Object.freeze(['steel', 'bright', 'wood']);

// 兩尊共用同一份幾何，差別只在姿勢與下顎。
export function buildGuardianGeometry() {
  const kit = createKit(boneIndex, restOf);
  for (const part of [buildHead, buildTorso, buildWaist, buildRibbon, buildArms, buildLegs, buildPole]) part(kit);
  const geo = kit.build(BUCKETS);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), 13);
  geo.boundingBox = new THREE.Box3(new THREE.Vector3(-11, -2, -11), new THREE.Vector3(11, 14, 11));
  return geo;
}

function noise(seed) { let a = seed; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; }

// 鋼：鎚打的凹痕與垂流的鏽水；木：順著長度走的木紋。都是灰階，乘在頂點色上。
function paint(make, kind) {
  const c = make?.(256, 256), g = c?.getContext?.('2d');
  if (!g) return null;
  const r = noise(kind === 'wood' ? 77 : 31);
  g.fillStyle = kind === 'wood' ? '#d9d4cc' : '#cfd2d6'; g.fillRect(0, 0, 256, 256);
  if (kind === 'wood') {
    for (let i = 0; i < 90; i++) {
      const x = r() * 256, w = 0.6 + r() * 2.2, d = 70 + r() * 90;
      g.strokeStyle = `rgba(${d},${d * 0.8},${d * 0.6},${0.12 + r() * 0.3})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, 0);
      g.bezierCurveTo(x + (r() - 0.5) * 14, 85, x + (r() - 0.5) * 14, 170, x, 256); g.stroke();
    }
  } else {
    for (let i = 0; i < 420; i++) {
      const x = r() * 256, y = r() * 256, s = 3 + r() * 11, l = r() > 0.5;
      const q = g.createRadialGradient(x, y, 0, x, y, s), t = l ? '255,255,255' : '40,46,56';
      q.addColorStop(0, `rgba(${t},${0.10 + r() * 0.12})`); q.addColorStop(1, `rgba(${t},0)`);
      g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2);
    }
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(96,62,40,${0.05 + r() * 0.12})`; g.fillRect(r() * 256, r() * 200, 1 + r() * 3, 20 + r() * 90); }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// 霜是一個可以震落的量：狂暴時 uFrost 降到 0，整尊的白一次不見。
export function guardianMaterials(ctx = {}, shared) {
  const maps = shared ?? { steel: paint(ctx.makeCanvas, 'steel'), wood: paint(ctx.makeCanvas, 'wood') };
  const uFrost = { value: 1 }, uFill = { value: 0.5 };
  const make = (name, params) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...params });
    m.name = `guardian-${name}`;
    m.onBeforeCompile = s => {
      s.uniforms.uFrost = uFrost; s.uniforms.uFill = uFill;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float frost;\nvarying float vFrost;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFrost = frost;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFrost;\nuniform float uFrost, uFill;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  float frostK = clamp(vFrost * uFrost, 0.0, 1.0);\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.85, 0.88), frostK * 0.8);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.9, frostK);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor *= 1.0 - frostK * 0.85;')
        // 逆光時的補光：天光由上、極弱的正面反光撐出胸腹甲與下顎的形，邊緣光勾鉚釘與輪廓；不影響投影
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  vec3 f88v = normalize(vViewPosition), f88up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float f88form = 0.22 + 0.5 * max(dot(normal, normalize(f88up * 0.8 + f88v)), 0.0) + 0.28 * (0.5 + 0.5 * dot(normal, f88up));
  totalEmissiveRadiance += (diffuseColor.rgb * 0.85 + 0.035) * vec3(0.40, 0.52, 0.78) * f88form * uFill;
  totalEmissiveRadiance += vec3(0.30, 0.38, 0.52) * pow(1.0 - clamp(dot(normal, f88v), 0.0, 1.0), 3.5) * 0.34 * uFill;`);
    };
    m.customProgramCacheKey = () => 'f088-guardian-frost';
    return m;
  };
  const list = [
    make('steel', { metalness: 0.62, roughness: 0.52, map: maps.steel, bumpMap: maps.steel, bumpScale: 0.6 }),
    make('bright', { metalness: 0.92, roughness: 0.24 }),
    make('wood', { metalness: 0, roughness: 0.82, map: maps.wood })
  ];
  return { list, maps, uFrost };
}
