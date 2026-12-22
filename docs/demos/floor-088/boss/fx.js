// ai_assisted: true · ai_role: 奧舞台的霜屑、木屑與吼的氣浪 · human_curator: "@iotya" · human_reviewed: false
// 三次繪製：霜霧點、碎木、氣浪。全部是固定大小的池，用完最舊的先回收，不在戰鬥中配置新物件。
import * as THREE from 'three';
import { chamferBox } from './geo-kit.js';

const PUFFS = 720, SHARDS = 360;

export function createFx({ quality = 'standard', rng = () => 0.5, floorAt }) {
  const group = new THREE.Group(), scale = quality === 'low' ? 0.45 : quality === 'high' ? 1.2 : 1;
  group.name = 'boss-fx';

  // ── 霜霧：柔邊圓點，大小與透明度逐點不同 ──
  const pos = new Float32Array(PUFFS * 3), dataA = new Float32Array(PUFFS * 2), puffs = Array.from({ length: PUFFS }, () => ({ life: 0 }));
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  pg.setAttribute('puff', new THREE.BufferAttribute(dataA, 2).setUsage(THREE.DynamicDrawUsage));
  pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(64, 42, -624), 60);
  const puffMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uColor: { value: new THREE.Color('#e3ebf2') }, uScale: { value: 620 } }]),
    vertexShader: `
      attribute vec2 puff; varying float vAlpha; uniform float uScale;
      #include <fog_pars_vertex>
      void main() {
        vAlpha = puff.y;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = puff.x * uScale / max(0.3, -mvPosition.z);
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 uColor; varying float vAlpha;
      #include <fog_pars_fragment>
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = vAlpha * smoothstep(1.0, 0.15, d);
        if (a < 0.004) discard;
        gl_FragColor = vec4(uColor, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    fog: true
  });
  const points = new THREE.Points(pg, puffMat);
  points.renderOrder = 5;
  let nextPuff = 0;

  // ── 碎木 ──
  const shardGeo = chamferBox(1, 1, 1, 0.1, v => { v.y *= 1 - 0.35 * Math.abs(v.x + 0.1); v.x += v.z * 0.35 * (v.x > 0 ? 1 : -0.6); });
  const shardMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 });
  const shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, SHARDS);
  shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); shardMesh.frustumCulled = false; shardMesh.castShadow = quality === 'high';
  const shards = Array.from({ length: SHARDS }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), axis: new THREE.Vector3(1, 0, 0), spin: 0, s: new THREE.Vector3() }));
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), m = new THREE.Matrix4(), dq = new THREE.Quaternion(), sv = new THREE.Vector3(), tint = new THREE.Color();
  for (let i = 0; i < SHARDS; i++) { shardMesh.setMatrixAt(i, zero); shardMesh.setColorAt(i, tint.set('#A9865A')); }
  let nextShard = 0;

  // ── 吼的氣浪：一道貼著板面往前擴的弧，120 度，走完 22 m ──
  const arc = [], arcI = [], ARC = 40, RINGS = 3;
  for (let j = 0; j <= RINGS; j++) for (let i = 0; i <= ARC; i++) {
    const a = (i / ARC - 0.5) * Math.PI * 2 / 3, r = 1 - 0.10 * (RINGS - j) / RINGS, y = Math.sin(j / RINGS * Math.PI) * 0.045;
    arc.push(-Math.sin(a) * r, y, -Math.cos(a) * r);
  }
  for (let j = 0; j < RINGS; j++) for (let i = 0; i < ARC; i++) { const k = j * (ARC + 1) + i; arcI.push(k, k + 1, k + ARC + 2, k, k + ARC + 2, k + ARC + 1); }
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(arc, 3)); wg.setIndex(arcI);
  const wave = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: '#dfe8f0', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  wave.visible = false; wave.renderOrder = 4; wave.frustumCulled = false;
  let waveT = -1;
  group.add(points, shardMesh, wave);

  const api = {
    group,
    // 一團霜：n 顆，從 (x, y, z) 附近 spread 範圍出發；v 是共同速度，jitter 是各自的散亂。
    puff({ x, y, z, n = 8, spread = 0.2, v = [0, 0.3, 0], jitter = 0.4, size = 0.35, life = 0.9, alpha = 0.4, grow = 1.6, drag = 1.8, sink = 0 }) {
      const count = Math.max(1, Math.round(n * scale));
      for (let i = 0; i < count; i++) {
        const p = puffs[nextPuff], k = nextPuff * 3;
        nextPuff = (nextPuff + 1) % PUFFS;
        pos[k] = x + (rng() - 0.5) * 2 * spread; pos[k + 1] = y + (rng() - 0.5) * spread; pos[k + 2] = z + (rng() - 0.5) * 2 * spread;
        p.vx = v[0] + (rng() - 0.5) * 2 * jitter; p.vy = v[1] + (rng() - 0.3) * jitter; p.vz = v[2] + (rng() - 0.5) * 2 * jitter;
        p.max = p.life = life * (0.6 + rng() * 0.7); p.size = size * (0.6 + rng() * 0.8); p.alpha = alpha * (0.6 + rng() * 0.6); p.grow = grow; p.drag = drag; p.sink = sink;
      }
    },
    // 木片：從 (x, y, z) 噴出 n 塊；up 是往上的初速，down 為真則直接往下掉（破洞）。
    shards({ x, y, z, n = 8, spread = 0.7, up = 3.5, out = 2, size = 0.5, color = '#A9865A', dir = [0, 0] }) {
      const count = Math.max(2, Math.round(n * scale));
      for (let i = 0; i < count; i++) {
        const s = shards[nextShard], a = rng() * Math.PI * 2, r = rng();
        shardMesh.setColorAt(nextShard, tint.set(color).multiplyScalar(0.7 + rng() * 0.5));
        nextShard = (nextShard + 1) % SHARDS;
        s.p.set(x + Math.cos(a) * r * spread, y, z + Math.sin(a) * r * spread);
        s.v.set(Math.cos(a) * out * (0.4 + rng()) + dir[0], up * (rng() * 1.1 - 0.15), Math.sin(a) * out * (0.4 + rng()) + dir[1]);
        s.axis.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(); s.spin = 4 + rng() * 9; s.q.setFromAxisAngle(s.axis, rng() * 6);
        s.s.set(size * (0.5 + rng()), size * (0.12 + rng() * 0.14), size * (0.2 + rng() * 0.25)); s.life = 2.2 + rng() * 1.4; s.rest = false;
      }
      shardMesh.instanceColor.needsUpdate = true;
    },
    roar({ x, y, z, yaw, tilt = 0 }) {
      waveT = 0; wave.visible = true; wave.position.set(x, y + 0.12, z); wave.rotation.set(0, yaw, -tilt, 'ZYX');
      for (let i = 0; i < 46; i++) {
        const a = yaw + (rng() - 0.5) * 2, r = 1.5 + rng() * 15, dx = -Math.sin(a), dz = -Math.cos(a), px = x + dx * r, pz = z + dz * r, s = 9 - r * 0.35;
        api.puff({ x: px, y: (floorAt(px, pz) ?? y) + 0.15, z: pz, n: 3, spread: 0.6, v: [dx * s, 0.9 + rng(), dz * s], jitter: 0.8, size: 0.75, life: 1.1, alpha: 0.3, grow: 2 });
      }
    },
    update(dt, camera) {
      if (camera?.isPerspectiveCamera) puffMat.uniforms.uScale.value = 380 / Math.tan(camera.fov * Math.PI / 360);
      for (let i = 0; i < PUFFS; i++) {
        const p = puffs[i];
        if (p.life <= 0) { dataA[i * 2] = dataA[i * 2 + 1] = 0; continue; }
        p.life -= dt;
        const k = Math.max(0, p.life / p.max), d = Math.exp(-p.drag * dt), j = i * 3;
        p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.sink * dt;
        pos[j] += p.vx * dt; pos[j + 1] += p.vy * dt; pos[j + 2] += p.vz * dt;
        dataA[i * 2] = p.size * (1 + (1 - k) * p.grow); dataA[i * 2 + 1] = p.alpha * Math.min(1, k * 1.6) * Math.min(1, (1 - k) * 8 + 0.2);
      }
      pg.attributes.position.needsUpdate = true; pg.attributes.puff.needsUpdate = true;
      let moved = false;
      for (let i = 0; i < SHARDS; i++) {
        const s = shards[i];
        if (s.life <= 0) continue;
        moved = true;
        s.life -= dt;
        if (s.life <= 0) { shardMesh.setMatrixAt(i, zero); continue; }
        if (!s.rest) {
          s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt);
          const f = floorAt(s.p.x, s.p.z);
          if (f !== null && s.p.y < f + 0.04 && s.p.y > f - 0.5 && s.v.y < 0) {
            s.p.y = f + 0.04; s.v.y *= -0.28; s.v.x *= 0.55; s.v.z *= 0.55; s.spin *= 0.4;
            if (Math.abs(s.v.y) < 0.5) s.rest = true;
          }
          s.q.premultiply(dq.setFromAxisAngle(s.axis, s.spin * dt));
        }
        shardMesh.setMatrixAt(i, m.compose(s.p, s.q, sv.copy(s.s).multiplyScalar(Math.min(1, s.life * 2))));
      }
      if (moved) shardMesh.instanceMatrix.needsUpdate = true;
      if (waveT >= 0) {
        waveT += dt;
        const k = waveT / 0.75;
        if (k >= 1) { waveT = -1; wave.visible = false; } else { wave.scale.setScalar(2 + 20 * (1 - (1 - k) ** 1.8)); wave.scale.y = 14; wave.material.opacity = 0.26 * (1 - k) ** 1.4; }
      }
    },
    dispose() { pg.dispose(); puffMat.dispose(); shardGeo.dispose(); shardMat.dispose(); shardMesh.dispose(); wg.dispose(); wave.material.dispose(); }
  };
  return api;
}
