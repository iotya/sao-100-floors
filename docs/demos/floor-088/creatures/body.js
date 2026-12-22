// ai_assisted: true · ai_role: 怪物行為、程式化模型與動作 · human_curator: "@iotya" · human_reviewed: false
// 怪物共用的移動：轉向、加減速、不走出可走範圍、腳踩在地形上。純邏輯。
import { turnToward, wrapAngle, yawTo } from '../combat/hit.js';

export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const approach = (v, want, step) => v + Math.max(-step, Math.min(step, want - v));

export function createBody({ id, kind, x, z, y = 0, yaw = 0, hp }) {
  return {
    id, kind, x, y, z, yaw, speed: 0, hp, hpMax: hp, state: 'idle', t: 0, hurt: 0, deadFor: 0, hits: [],
    px: x, py: y, pz: z, pyaw: yaw, look: null,
  };
}
/** 每個固定步開頭記下上一步的位置，畫面用它內插。 */
export const remember = b => { b.px = b.x; b.py = b.y; b.pz = b.z; b.pyaw = b.yaw; };
export const enter = (b, state) => { b.state = state; b.t = 0; };

/** 沿 dx、dz 滑動：先試整段，擋住就分軸，都不行就不動。回傳實際走了多遠。 */
export function slide(env, b, dx, dz, radius) {
  for (const [mx, mz] of [[dx, dz], [dx, 0], [0, dz]]) {
    if (!mx && !mz) continue;
    const to = env.move({ x: b.x, y: b.y, z: b.z }, { x: mx, y: 0, z: mz }, radius);
    const went = Math.hypot(to.x - b.x, to.z - b.z);
    if (went < 1e-5 || !b.allowed(to.x, to.z)) continue;
    const ground = env.ground(to.x, to.z, b.y);
    if (Math.abs(ground - b.y) > 1) continue;
    b.x = to.x; b.z = to.z; b.y = ground;
    return went;
  }
  return 0;
}

/** 朝目標走。四足動物只能往面前走，所以轉彎大時先慢下來。回傳剩餘距離。 */
export function walkTo(env, b, goal, speed, dt, { turn = 6, radius = 0.3, stop = 0.15 } = {}) {
  const d = dist(b, goal);
  if (d > stop) {
    const want = yawTo(goal.x - b.x, goal.z - b.z);
    b.yaw = turnToward(b.yaw, want, turn * dt);
    const off = Math.abs(wrapAngle(want - b.yaw)), facing = Math.max(0.15, Math.cos(Math.min(off, Math.PI / 2)));
    b.speed = approach(b.speed, Math.min(speed * facing, d / dt), 22 * dt);
  } else b.speed = approach(b.speed, 0, 30 * dt);
  if (b.speed > 0.01) {
    const went = slide(env, b, -Math.sin(b.yaw) * b.speed * dt, -Math.cos(b.yaw) * b.speed * dt, radius);
    b.speed = Math.min(b.speed, went / dt);        // 被擋住就真的慢下來，腳不會原地空跑
  }
  return d;
}
/** 煞住：順著原本的方向滑到停。 */
export function halt(env, b, dt, radius = 0.3, rate = 26) {
  b.speed = approach(b.speed, 0, rate * dt);
  if (b.speed > 0.01) slide(env, b, -Math.sin(b.yaw) * b.speed * dt, -Math.cos(b.yaw) * b.speed * dt, radius);
}
export function face(b, target, rate, dt) { b.yaw = turnToward(b.yaw, yawTo(target.x - b.x, target.z - b.z), rate * dt); }
