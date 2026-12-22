// 第一人稱鏡頭：眼高、上下階平滑、走路起伏、輕步壓低、死亡倒下、頓幀與震動。
import { PLAYER } from '../config/zones.js';

export function createCameraRig(camera) {
  let y = null, bob = 0, amount = 0, crouch = 0, fall = 0, roll = 0;
  camera.rotation.order = 'YXZ';
  return {
    snap() { y = null; },
    /** shake：combat/feel-bridge 的 camera 偏移；calm 為真時不加起伏與震動。 */
    update(dt, p, { sneak = false, dead = false, calm = false, shake = null } = {}) {
      if (y == null || Math.abs(p.y - y) > 1.2) y = p.y; else y += (p.y - y) * (1 - Math.exp(-dt * 13));
      const sp = p.speed ?? 0;
      amount += ((calm || sp < 0.2 ? 0 : Math.min(1, sp / 4)) - amount) * (1 - Math.exp(-dt * 8)); bob += dt * (3.6 + sp * 1.55);
      crouch += ((sneak ? 0.17 : 0) - crouch) * (1 - Math.exp(-dt * 9)); fall += ((dead ? 1 : 0) - fall) * (1 - Math.exp(-dt * 3.2)); roll = fall * 0.7;
      const f = calm ? null : shake, bx = Math.cos(bob) * 0.022 * amount, by = Math.abs(Math.sin(bob)) * 0.042 * amount;
      camera.position.set(p.x + Math.cos(p.yaw) * (bx + (f?.x ?? 0)), y + PLAYER.eye - crouch + by - fall * 1.15 + (f?.y ?? 0), p.z - Math.sin(p.yaw) * (bx + (f?.x ?? 0)));
      camera.rotation.set(p.pitch + (f?.pitch ?? 0), p.yaw + (f?.yaw ?? 0), (f?.roll ?? 0) + roll);
      camera.updateMatrixWorld();
    },
  };
}
