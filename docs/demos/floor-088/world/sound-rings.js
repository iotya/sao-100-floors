// 看得見的聲音：板鳴的漣漪環，與被驚動怪物頭上的耳形記號。
import * as THREE from 'three';

const N = 24, EARS = 8;
export function createSoundRings(ctx, plan) {
  const group = new THREE.Group(); group.name = 'sound-rings';
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: 'attribute float aAge; varying vec2 vP; varying vec3 vC; varying float vAge, vR; void main(){ vP = position.xz * 2.; vC = instanceColor; vAge = aAge; vR = length(instanceMatrix[0].xyz) * .5; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; varying vec3 vC; varying float vAge, vR; void main(){ float r = length(vP); if (r > 1.) discard; float w = max(.055 / max(vR, .3), fwidth(r) * .9), q = (r - (1. - w * 2.4)) / w;
      float edge = exp(-q * q), wake = smoothstep(.55, 1., r) * (1. - smoothstep(1. - w * 3., 1., r)) * .045, fade = (1. - vAge) * (1. - vAge); gl_FragColor = vec4(vC * (edge * .8 + wake) * fade * smoothstep(1., .985, r), 1.);
      #include <colorspace_fragment>
    }` });
  // 環面要貼著起伏的板走，所以用細分過的圓盤，頂點在擴張時不動高度，只抬高 6 cm
  const disc = new THREE.PlaneGeometry(1, 1, 1, 1); disc.rotateX(-Math.PI / 2);
  const ages = new THREE.InstancedBufferAttribute(new Float32Array(N).fill(1), 1); disc.setAttribute('aAge', ages);
  const rings = new THREE.InstancedMesh(disc, mat, N), o = new THREE.Object3D(), c = new THREE.Color(), live = Array.from({ length: N }, () => null);
  rings.frustumCulled = false; rings.renderOrder = 7; rings.name = 'rings'; rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mat.depthTest = false;   // 窪地起伏會把平面環切掉，環一律畫在最上層
  for (let i = 0; i < N; i++) { o.scale.setScalar(0); o.updateMatrix(); rings.setMatrixAt(i, o.matrix); rings.setColorAt(i, c.set('#ffffff')); }
  group.add(rings);

  const ear = new THREE.Shape(); ear.moveTo(-0.1, -0.2); ear.bezierCurveTo(-0.34, -0.02, -0.3, 0.42, 0.02, 0.42); ear.bezierCurveTo(0.32, 0.42, 0.34, 0.08, 0.16, -0.04); ear.bezierCurveTo(0.08, -0.12, 0.12, -0.3, -0.02, -0.32); ear.lineTo(-0.1, -0.2);
  const hole = new THREE.Path(); hole.moveTo(-0.06, 0.02); hole.bezierCurveTo(-0.16, 0.14, -0.1, 0.3, 0.02, 0.3); hole.bezierCurveTo(0.16, 0.3, 0.18, 0.14, 0.08, 0.06); hole.lineTo(-0.06, 0.02); ear.holes.push(hole);
  const ears = new THREE.InstancedMesh(new THREE.ShapeGeometry(ear, 6), new THREE.MeshBasicMaterial({ color: '#ffc46b', transparent: true, depthTest: false, side: THREE.DoubleSide, fog: false }), EARS), earLive = Array.from({ length: EARS }, () => null);
  ears.frustumCulled = false; ears.renderOrder = 8; ears.name = 'ears'; for (let i = 0; i < EARS; i++) ears.setMatrixAt(i, o.matrix);
  group.add(ears);
  let next = 0, nextEar = 0, enabled = true;
  return {
    group,
    setEnabled(v) { enabled = v; group.visible = v; },
    /** e：chirp 事件。玩家是木色的淡金，怪物是琥珀。 */
    chirp(e) { if (!enabled || !(e.radius > 0)) return; live[next] = { x: e.x, y: e.y + 0.06, z: e.z, r: e.radius, t: 0 }; rings.setColorAt(next, c.set(e.actor === 'player' || e.actor === 'chip' || e.actor === 'hammer' ? '#e6cf9c' : '#ff9f38').multiplyScalar(e.actor === 'player' ? 0.42 : 0.5)); rings.instanceColor.needsUpdate = true; next = (next + 1) % N; },
    alert(x, y, z) { earLive[nextEar] = { x, y, z, t: 0 }; nextEar = (nextEar + 1) % EARS; },
    update(dt, state) {
      live.forEach((l, i) => { if (!l) return; l.t += dt; const k = l.t / 0.5; if (k >= 1) { live[i] = null; o.scale.setScalar(0); } else { o.position.set(l.x, l.y, l.z); o.rotation.set(0, 0, 0); o.scale.setScalar(l.r * 2 * (1 - (1 - k) ** 2)); } o.updateMatrix(); rings.setMatrixAt(i, o.matrix); ages.setX(i, Math.min(1, k)); });
      earLive.forEach((l, i) => { if (!l) return; l.t += dt; const k = l.t / 0.9; o.position.set(l.x, l.y + 0.2 * Math.min(1, k * 4), l.z); o.rotation.set(0, state.yaw ?? 0, 0); o.scale.setScalar(k >= 1 ? 0 : 0.9 * Math.min(1, k * 7) * (k > 0.8 ? (1 - k) * 5 : 1)); if (k >= 1) earLive[i] = null; o.updateMatrix(); ears.setMatrixAt(i, o.matrix); });
      rings.instanceMatrix.needsUpdate = ages.needsUpdate = ears.instanceMatrix.needsUpdate = true;
    },
  };
}
