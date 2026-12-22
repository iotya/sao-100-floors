// 飛行中的木片與擲出前的瞄準線。
import * as THREE from 'three';
const MAX = 6, N = 18;
export function createChipsView(mats) {
  const group = new THREE.Group(); group.name = 'chips';
  const chips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.018, 0.06), mats.instHinoki, MAX), o = new THREE.Object3D(), c = new THREE.Color('#e6c48c');
  for (let i = 0; i < MAX; i++) chips.setColorAt(i, c); chips.count = 0; chips.frustumCulled = false;
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 6, 4), new THREE.MeshBasicMaterial({ color: '#e8f2ff', transparent: true, opacity: 0.75, fog: false }), N), mark = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.44, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#e8f2ff', transparent: true, opacity: 0.8, depthWrite: false, fog: false }));
  dots.frustumCulled = false; dots.visible = mark.visible = false; group.add(chips, dots, mark);
  return {
    group,
    /** flying：chips.view()；path：chips.path(shot)，沒有瞄準時為 null。 */
    update(flying, path) {
      chips.count = Math.min(MAX, flying.length); flying.slice(0, MAX).forEach((f, i) => { o.position.set(f.x, f.y, f.z); o.rotation.set(f.t * 17, f.t * 9, 0); o.scale.setScalar(1); o.updateMatrix(); chips.setMatrixAt(i, o.matrix); }); chips.instanceMatrix.needsUpdate = true;
      dots.visible = mark.visible = Boolean(path); if (!path) return;
      // 離眼睛越近越小，畫面上才一樣大
      for (let i = 0; i < N; i++) { const q = path[Math.min(path.length - 1, Math.round(i / (N - 1) * (path.length - 1)))]; o.position.set(q.x, q.y, q.z); o.rotation.set(0, 0, 0); o.scale.setScalar(i ? Math.min(1.6, Math.hypot(q.x - path[0].x, q.y - path[0].y, q.z - path[0].z) * 0.14) : 0); o.updateMatrix(); dots.setMatrixAt(i, o.matrix); }
      dots.instanceMatrix.needsUpdate = true; const e = path[path.length - 1]; mark.position.set(e.x, e.y + 0.05, e.z);
    },
  };
}
