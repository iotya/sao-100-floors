// ai_assisted: true · ai_role: 怪物行為、程式化模型與動作 · human_curator: "@iotya" · human_reviewed: false
// 霜屑：受擊、落地、化霜、門楣落霜共用的一組 Points。
import * as THREE from 'three';

const MAX = 260;

export function createFrost(rng) {
  const position = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3), live = [];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', position.setUsage(THREE.DynamicDrawUsage));
  geometry.setDrawRange(0, 0);
  const material = new THREE.PointsMaterial({ color: '#dfe9f0', size: 0.05, transparent: true, opacity: 0.85, depthWrite: false });
  const points = new THREE.Points(geometry, material);
  points.name = 'creature-frost'; points.frustumCulled = false; points.visible = false;
  let owed = 0;
  const spawn = (x, y, z, vx, vy, vz, life) => { if (live.length < MAX) live.push({ x, y, z, vx, vy, vz, life, floor: y - 6 }); };
  return {
    points,
    /** 一口氣炸開 n 粒，半徑約 r 公尺。 */
    burst(x, y, z, n, r) {
      for (let i = 0; i < n; i++) {
        const a = rng() * Math.PI * 2, s = rng() * r;
        spawn(x + Math.cos(a) * s * 0.4, y + rng() * 0.12, z + Math.sin(a) * s * 0.4, Math.cos(a) * s * 1.8, 0.5 + rng() * 1.6, Math.sin(a) * s * 1.8, 0.5 + rng() * 0.6);
      }
    },
    /** 從橫木邊緣往下飄，amount 可以是小數，累積滿一粒才落。 */
    fall(x, y, z, amount, width) {
      for (owed += amount; owed >= 1; owed--) spawn(x + (rng() - 0.5) * width, y, z + (rng() - 0.5) * 0.4, (rng() - 0.5) * 0.3, -0.4 - rng(), (rng() - 0.5) * 0.3, 1.4 + rng());
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const p = live[i];
        p.life -= dt;
        if (p.life <= 0) { live[i] = live[live.length - 1]; live.pop(); continue; }
        p.vy -= 4.5 * dt;
        const drag = Math.exp(-1.6 * dt);
        p.vx *= drag; p.vz *= drag; p.vy *= drag;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      }
      live.forEach((p, i) => position.setXYZ(i, p.x, p.y, p.z));
      geometry.setDrawRange(0, live.length);
      points.visible = live.length > 0;
      position.needsUpdate = points.visible;
    },
    dispose() { geometry.dispose(); material.dispose(); },
  };
}
