// 規格座標 (x 東, y 北, z 上) ↔ Three 座標 (X 東, Y 上, Z = -北)。全專案只在這裡轉。
export const toThree = (x, y, z = 0) => ({ x, y: z, z: -y });
export const toSpec = (p) => ({ x: p.x, y: -p.z, z: p.y });

/** 面向 (dx, dz)（Three 水平方向）的 yaw：0 朝北 (−Z)，增加為逆時針。 */
export const headingToYaw = (dx, dz) => Math.atan2(-dx, -dz);
export const yawToForward = (yaw) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
/** 角度差收到 (−π, π]。 */
export const wrapAngle = (a) => {
  const t = Math.PI * 2;
  let r = a % t;
  if (r > Math.PI) r -= t;
  if (r <= -Math.PI) r += t;
  return r;
};
