// 日光、半球光、影子跟隨與四盞點光源的調度。
import * as THREE from 'three';
import { LOOK, SUN_DIR } from '../config/look.js';

/** 影子框的邊緣漸淡：最外 14% 由有影過渡到無影，雪坡上就看不到方框的直線。改的是 three 的共用片段，只需一次。 */
export function softenShadowEdge() {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment, from = 'return mix( 1.0, shadow, shadowIntensity );';
  if (chunk.includes('f88edge')) return true;
  const at = chunk.indexOf(from, chunk.indexOf('float getShadow(')); if (at < 0) return false;
  THREE.ShaderChunk.shadowmap_pars_fragment = `${chunk.slice(0, at)}vec2 f88edge = min( shadowCoord.xy, 1.0 - shadowCoord.xy );\n\t\tshadow = mix( 1.0, shadow, smoothstep( 0.0, 0.14, min( f88edge.x, f88edge.y ) ) );\n\t\t${chunk.slice(at)}`;
  return true;
}

export function createLights(quality) {
  softenShadowEdge();
  const group = new THREE.Group(); group.name = 'lights';
  const sun = new THREE.DirectionalLight(LOOK.sunColor, LOOK.sunIntensity), hemi = new THREE.HemisphereLight(LOOK.hemiSky, LOOK.hemiGround, LOOK.hemiIntensity);
  const dir = new THREE.Vector3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z).normalize(), half = LOOK.shadowSpan / 2;
  sun.castShadow = true; sun.shadow.mapSize.set(quality.shadow, quality.shadow);
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 420 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  const points = Array.from({ length: quality.pointLights }, () => { const p = new THREE.PointLight('#ffc07a', 0, 11, 1.7); group.add(p); return p; });
  const carried = new THREE.PointLight('#ffc98a', 0, 9, 1.5);
  group.add(sun, sun.target, hemi, carried);
  const right = new THREE.Vector3(), up = new THREE.Vector3(), c = new THREE.Vector3(), design = new THREE.Color();
  let timer = 0;
  return {
    group, sun, hemi, points, carried, dir,
    /** 共用天空的太陽方向與日光色；設計色依 sunBlend 混入。 */
    fromSky(sky, scene) {
      sky.applyLighting({ sun, hemi, scene });
      dir.copy(sky.lighting.keyDir); this.restyle();
    },
    restyle() {
      sun.color.lerp(design.set(LOOK.sunColor), LOOK.sunBlend); sun.intensity = LOOK.sunIntensity;
      hemi.color.set(LOOK.hemiSky); hemi.groundColor.set(LOOK.hemiGround); hemi.intensity = LOOK.hemiIntensity;
    },
    /** 影子框跟著玩家，對齊貼圖格，走動時邊緣不閃。 */
    follow(p, lanterns, dt, night = false) {
      right.set(0, 1, 0).cross(dir).normalize(); up.copy(dir).cross(right).normalize();
      const texel = LOOK.shadowSpan / sun.shadow.mapSize.x, a = Math.round((p.x * right.x + p.y * right.y + p.z * right.z) / texel) * texel, b = Math.round((p.x * up.x + p.y * up.y + p.z * up.z) / texel) * texel, d = p.x * dir.x + p.y * dir.y + p.z * dir.z;
      c.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(dir, d);
      sun.target.position.copy(c); sun.position.copy(c).addScaledVector(dir, 220); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
      carried.position.set(p.x, p.y + 1.1, p.z); carried.intensity = night ? 7 : 0;
      if ((timer -= dt) > 0) return;
      timer = 0.25;
      const near = lanterns.list.filter((l) => l.on).map((l) => ({ l, d: (l.x - p.x) ** 2 + (l.z - p.y) ** 2 + (-l.y - p.z) ** 2 })).sort((x, y) => x.d - y.d);
      points.forEach((q, i) => { const e = near[i]; if (e && e.d < 900) { q.position.set(e.l.x, e.l.z - 0.5, -e.l.y); q.intensity = 9; } else q.intensity = 0; });
    },
  };
}
