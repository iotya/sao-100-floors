// ai_assisted: true · ai_role: 命中判定的純函式 · human_curator: "@iotya" · human_reviewed: false
// 平面命中判定。座標是 Three 的 x、z；yaw = 0 面向 -Z，逆時針為正。

export const TAU = Math.PI * 2;
const RAD = Math.PI / 180;

export const forwardOf = yaw => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
export const rightOf = yaw => ({ x: Math.cos(yaw), z: -Math.sin(yaw) });
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);

export function wrapAngle(a) {
  a = (a + Math.PI) % TAU;
  return (a < 0 ? a + TAU : a) - Math.PI;
}

// 目標相對於攻擊者正面的夾角（弧度，0 為正前方，左正右負）。
export const bearing = (origin, yaw, target) =>
  wrapAngle(yawTo(target.x - origin.x, target.z - origin.z) - yaw);

export function turnToward(yaw, want, maxStep) {
  const d = wrapAngle(want - yaw);
  return wrapAngle(yaw + Math.max(-maxStep, Math.min(maxStep, d)));
}

// 形狀欄位同時接受規格 yaml 的寫法（angle_deg、radius_m…）與程式寫法。
export function normaliseShape(s) {
  return {
    kind: s.kind ?? s.type ?? s.shape,
    radius: s.radius ?? s.radius_m ?? 0,
    angle: s.angle ?? s.angleDeg ?? s.angle_deg ?? 360,
    length: s.length ?? s.length_m ?? 0,
    width: s.width ?? s.width_m ?? 0,
    safeInner: s.safeInner ?? s.safe_inner_radius_m ?? 0
  };
}

// circle：以 origin 為圓心。cone／arc：origin 前方的扇形；safeInner 以內打不到。line／box：origin 往前的長條。
export function hitTest(shape, origin, yaw, target) {
  const s = normaliseShape(shape), pad = target.radius ?? 0;
  const dx = target.x - origin.x, dz = target.z - origin.z, dist = Math.hypot(dx, dz);
  if (s.kind === 'circle') return dist <= s.radius + pad;
  if (s.kind === 'cone' || s.kind === 'arc') {
    if (dist > s.radius + pad) return false;
    if (s.safeInner && dist < s.safeInner) return false;
    if (dist <= pad) return true;
    const half = s.angle * RAD / 2;
    return Math.abs(bearing(origin, yaw, target)) <= half + Math.asin(Math.min(1, pad / dist));
  }
  if (s.kind === 'line' || s.kind === 'box') {
    const f = forwardOf(yaw), along = dx * f.x + dz * f.z, side = Math.abs(dx * f.z - dz * f.x);
    return along >= -pad && along <= s.length + pad && side <= s.width / 2 + pad;
  }
  throw new Error(`unknown hit shape: ${s.kind}`);
}
