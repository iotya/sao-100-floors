// B 包的奧舞台沒有載入時的替代板面：平的、不會破，讓全線仍可走完。
import * as THREE from 'three';
import { Kit } from './geo.js';
import { woodRail } from './paths.js';
import { INNER_STAGE as I, STAGE_POSTS } from '../config/zones.js';
import { hash2 } from '../logic/rng.js';
import { PALETTE as P } from '../config/look.js';
import { plankGeometry } from './stage.js';

export function createFallbackDeck(mats) {
  const group = new THREE.Group(), r = I.rect, n = 25, s = 1.6, deck = new THREE.InstancedMesh(plankGeometry(s, 0.16, s), mats.plateWood, n * n), o = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < n * n; i++) { const a = i % n, b = Math.floor(i / n); o.position.set(r.x0 + (a + 0.5) * s, r.z, -(r.y0 + (b + 0.5) * s)); o.updateMatrix(); deck.setMatrixAt(i, o.matrix); deck.setColorAt(i, c.set(P.hinokiOld).multiplyScalar(0.85 + hash2(a, b, 5) * 0.3)); }
  deck.receiveShadow = true; deck.name = 'fallback:deck'; group.add(deck); group.name = 'fallback-deck';
  const kit = new Kit(mats, 97), e = 0.25;
  woodRail(kit, [r.x0 + 0.4, r.y0 + e, r.z], [r.x1 - e, r.y0 + e, r.z]); woodRail(kit, [r.x0 + 0.4, r.y1 - e, r.z], [r.x1 - e, r.y1 - e, r.z]); woodRail(kit, [r.x1 - e, r.y0 + e, r.z], [r.x1 - e, r.y1 - e, r.z]);
  for (let y = r.y0 + 2; y < r.y1; y += 4.8) kit.piece('hinoki', '#7a6244', 40, 0.5, 0.4, 64, r.z - 0.42, -y, { bevel: 0.04 });
  for (const { x, y, top } of STAGE_POSTS) kit.post('hinoki', '#8d6f49', 0.4, r.z - 0.5 - top + 0.8, x, top - 0.8, -y, { seg: 10 });
  kit.finish(group, { name: 'fallback' });
  return { group };
}

/**
 * 這個鏡頭該畫哪一種奧舞台板面：170 m 內用 Boss 的；離開 60 m 以上而且不在畫面裡，整組不畫。
 * guardians（兩尊的位置）只在還沒開戰或已經打完時給：不在畫面裡就不畫。戰鬥中背後的影子是線索，一律照畫。
 * camera 的世界矩陣要先更新。回傳 { far, boss, guardians }。
 */
export function createStageSwitch() {
  const ball = new THREE.Sphere(new THREE.Vector3(64, 45, -624), 34), body = new THREE.Sphere(new THREE.Vector3(), 7), frustum = new THREE.Frustum(), m = new THREE.Matrix4();
  return (camera, hasBoss, guardians = null) => {
    const p = camera.matrixWorld.elements, d = Math.hypot(p[12] - ball.center.x, p[14] - ball.center.z), near = hasBoss && d < 170;
    let ready = false; const seen = (s) => { if (!ready) frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse.copy(camera.matrixWorld).invert())); ready = true; return frustum.intersectsSphere(s); };
    const boss = near && (d < 60 || seen(ball));
    return { far: !near, boss, guardians: boss && (!guardians || guardians.some(({ pos }) => { body.center.set(pos.x, 45, pos.z); return seen(body); })) };
  };
}
