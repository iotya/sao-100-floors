// ai_assisted: true · ai_role: 怪物行為、程式化模型與動作 · human_curator: "@iotya" · human_reviewed: false
// 聽板鼬的動作：步態隨速度從碎步變成弓背彈跑，四肢用兩節 IK 踩地，兩片耳殼各自轉向聲源。
import { RIG } from './weasel-model.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (lo, hi, v) => { const t = clamp((v - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t); };
const phi = (y, z) => Math.atan2(z, y);          // 矢狀面上的方向角；繞 +X 轉 θ 會讓它增加 θ
const wrap = a => a - TAU * Math.round(a / TAU);

/** 每個狀態的姿勢目標。數值都是 0–1 的程度或弧度。 */
export const POSES = {
  patrol: {}, return: {}, rush: { low: 0.15 }, circle: { low: 0.35, flat: 0.25 }, close: { low: 0.45, flat: 0.45 },
  alert: { rear: 1 }, search: { low: 0.3, sniff: 1 }, feast: { low: 0.6, sniff: 1.5, chew: 1 },
  crouch: { low: 1, flat: 0.7, tuck: 1 }, hide: { low: 0.9, flat: 0.15 }, emerge: { low: 0.7, flat: 0.5 },
  ankle_snap: { low: 0.55, flat: 1, jaw: 0.4, coil: 0.35 }, pounce: { low: 0.7, flat: 0.55, coil: 1, tail: 1 },
  leap: { stretch: 1, flat: 0.8, jaw: 0.8, tail: 1 }, recover: { low: 0.5, flat: 0.3 }, stunned: { roll: 1, jaw: 0.3 }, dead: { roll: 1, limp: 1 },
};
const KEYS = ['low', 'flat', 'rear', 'sniff', 'chew', 'tuck', 'jaw', 'coil', 'stretch', 'roll', 'limp', 'tail'];

export const newPoseState = seed => ({ seed, phase: seed, time: seed * 7, earL: 0, earR: 0, earLP: 0, earRP: 0, headYaw: 0, bend: 0, ...Object.fromEntries(KEYS.map(k => [k, 0])) });

const LEGS = [
  { name: 'armL', upper: 'armL', lower: 'elbowL', foot: 'wristL', toe: 0.06, side: -1, front: true, walk: 0, bound: 0 },
  { name: 'armR', upper: 'armR', lower: 'elbowR', foot: 'wristR', toe: 0.06, side: 1, front: true, walk: 0.5, bound: 0.09 },
  { name: 'legL', upper: 'legL', lower: 'kneeL', foot: 'ankleL', toe: 0.07, side: -1, front: false, walk: 0.55, bound: 0.47 },
  { name: 'legR', upper: 'legR', lower: 'kneeR', foot: 'ankleR', toe: 0.07, side: 1, front: false, walk: 0.05, bound: 0.54 },
].map(l => {
  const a = RIG[l.upper].slice(1), b = RIG[l.lower].slice(1), c = RIG[l.foot].slice(1);
  return { ...l, home: c[2], drop: c[1], l1: Math.hypot(b[1] - a[1], b[2] - a[2]), l2: Math.hypot(c[1] - b[1], c[2] - b[2]), r1: phi(b[1] - a[1], b[2] - a[2]), r2: phi(c[1] - b[1], c[2] - b[2]), bendDir: Math.sign(wrap(phi(c[1] - b[1], c[2] - b[2]) - phi(b[1] - a[1], b[2] - a[2]))) };
});
const CHAIN = ['hips', 'spineA', 'spineB', 'chest'];

/**
 * 推進並套用姿勢。
 * s：newPoseState 的狀態；bones：骨架；v：{ state, move, speed, turn, listen: {yaw, pitch} | null, hurt, t }，角度相對於身體正面。
 */
export function poseWeasel(s, bones, v, dt) {
  const key = v.state === 'telegraph' || v.state === 'attack' ? v.move : v.state, want = POSES[key] ?? POSES.patrol;
  const ease = 1 - Math.exp(-dt * (key === 'leap' ? 26 : v.state === 'dead' ? 6 : 10));
  // 站定時偶爾立起來聽
  const idle = v.speed < 0.15 && key === 'patrol' ? smooth(0.1, 0.5, Math.sin(s.time * 0.55 + s.seed * 5)) * 0.85 : 0;
  for (const k of KEYS) s[k] += ((want[k] ?? 0) + (k === 'rear' ? idle : 0) - s[k]) * ease;
  s.time += dt;
  const live = 1 - s.limp, run = smooth(2.6, 4.8, v.speed), move = smooth(0.05, 0.6, v.speed) * live * (1 - s.roll) * (1 - s.stretch);

  // ── 步態 ──
  const stance = mix(0.6, 0.34, run), reach = mix(0.26, 0.42, run) * smooth(0, 1.6, v.speed + 0.35), hz = v.speed * stance / Math.max(0.12, reach);
  s.phase = (s.phase + hz * dt) % 1;
  const beat = Math.sin((s.phase + 0.02) * TAU), gather = run * move * beat;    // +1 四腳收攏、背弓起；−1 伸展

  // ── 脊椎：平常就有一道弧，彈跑時大幅弓起又拉平 ──
  const arch = 0.1 + gather * 0.36 + s.coil * 0.3 + s.low * 0.05 - s.stretch * 0.2 - s.rear * 0.08;
  const breathe = Math.sin(s.time * (3.2 + run * 6)) * 0.006 * live, shake = v.hurt > 0 ? Math.sin(s.time * 60) * v.hurt * 0.5 : 0;
  const drop = 0.055 + s.low * 0.105 + s.roll * 0.12 - s.stretch * 0.05 - Math.abs(gather) * 0.012 + (move * (1 - run) * Math.sin(s.phase * TAU * 2) * 0.008);
  const hips = bones.hips, rest = hips.userData.rest;
  hips.position.set(shake * 0.02, rest.y - drop + breathe + (run * move * Math.max(0, -beat) * 0.05), rest.z + s.coil * 0.04);
  const pitch = { hips: arch * 0.9 + s.rear * 0.95 + s.coil * 0.1 - s.tuck * 0.04, spineA: -arch * 0.75 + s.rear * 0.18, spineB: -arch * 0.85 - s.rear * 0.05, chest: -arch * 0.45 - s.rear * 0.12 - s.coil * 0.16 };
  s.bend += (clamp(v.turn * 0.16, -0.5, 0.5) - s.bend) * (1 - Math.exp(-dt * 8));
  const sway = move * (1 - run) * Math.sin(s.phase * TAU) * 0.07;
  for (const b of CHAIN) bones[b].rotation.set(pitch[b], b === 'hips' ? sway : s.bend * 0.45 - sway * 0.6, 0);
  hips.rotation.z = s.roll * (1.45 + Math.sin(s.time * 14) * 0.1 * (1 - s.limp)) + shake;

  // ── 頭頸：抵消身體的俯仰，讓臉保持水平；聽的時候轉過去 ──
  const trunk = CHAIN.reduce((sum, b) => sum + pitch[b], 0), listen = v.listen ?? null;
  const gaze = listen ? clamp(listen.yaw * 0.6, -0.9, 0.9) : Math.sin(s.time * 0.7 + s.seed) * 0.35 * (1 - run);
  s.headYaw += (gaze * (1 - s.roll) - s.headYaw) * (1 - Math.exp(-dt * 9));
  const down = s.sniff * (0.5 + Math.sin(s.time * 9) * 0.05) + s.low * 0.12;
  bones.neck.rotation.set(-trunk * 0.55 - down * 0.7 + s.flat * 0.1, s.headYaw * 0.5, 0);
  bones.head.rotation.set(-trunk * 0.45 + down * 0.35 + s.chew * Math.sin(s.time * 17) * 0.08, s.headYaw * 0.55, Math.sin(s.time * 0.9) * 0.06 * live);
  bones.jaw.rotation.x = -(s.jaw * 0.55 + s.chew * (0.2 + Math.sin(s.time * 17) * 0.18));

  // ── 耳朵：兩片各自找聲源。先到的那片快、另一片慢半拍；沒聲音時各轉各的 ──
  for (const [side, k, lag] of [['L', -1, 15], ['R', 1, 9]]) {
    const local = listen ? wrap(listen.yaw - s.headYaw) : Math.sin(s.time * (side === 'L' ? 1.3 : 1.7) + s.seed * (side === 'L' ? 3 : 9)) * 0.9;
    // 各自能轉的範圍偏向自己那一側
    const target = clamp(local, side === 'L' ? -0.25 : -1.9, side === 'L' ? 1.9 : 0.25) * (1 - s.flat);
    s[`ear${side}`] += (target - s[`ear${side}`]) * (1 - Math.exp(-dt * lag));
    const ear = bones[`ear${side}`], twitch = Math.max(0, Math.sin(s.time * 2.3 + s.seed * (k + 3)) - 0.97) * 6;
    ear.rotation.set(s.flat * 1.3 + s.limp * 0.5 - (listen ? 0.12 : 0), s[`ear${side}`], k * (s.flat * 0.25 - twitch * 0.3), 'YXZ');
  }

  // ── 尾巴：彈跑時當配重，撲躍前甩平 ──
  const wag = Math.sin(s.time * 2.1 + s.seed) * 0.16 * live + s.bend * -0.7;
  ['tailA', 'tailB', 'tailC', 'tailD'].forEach((b, i) => {
    const wave = Math.sin(s.phase * TAU - i * 0.7) * run * move * 0.2 - run * move * 0.03;
    bones[b].rotation.set(i === 0 ? -pitch.hips - 0.06 - s.tail * 0.2 - s.low * 0.13 + s.rear * 0.16 + wave : wave - s.tail * 0.06 - s.rear * 0.1, wag * (0.5 + i * 0.35), 0);
  });

  // ── 四肢 ──
  for (const leg of LEGS) solveLeg(s, bones, leg, pitch, { move, run, stance, reach, live });
}

/** 髖或肩在模型座標矢狀面的位置與朝向（忽略左右彎曲，誤差在一公分內）。 */
function socket(bones, pitch, leg) {
  let y = bones.hips.position.y, z = bones.hips.position.z, a = 0;
  const path = leg.front ? ['hips', 'spineA', 'spineB', 'chest', leg.upper] : ['hips', leg.upper];
  for (let i = 0; i < path.length; i++) {
    if (i > 0) { const p = bones[path[i]].userData.rest, c = Math.cos(a), n = Math.sin(a); y += p.y * c - p.z * n; z += p.y * n + p.z * c; }
    a += pitch[path[i]] ?? 0;
  }
  return { y, z, a };
}

function solveLeg(s, bones, leg, pitch, { move, run, stance, reach }) {
  const hip = socket(bones, pitch, leg), p = (s.phase + mix(leg.walk, leg.bound, run)) % 1;
  // 腳的目標：支撐期貼地往後，擺動期抬起往前。前方是 −Z。
  let z, y = leg.drop, lift = 0;
  if (p < stance) z = -reach / 2 + reach * p / stance;
  else { const q = (p - stance) / (1 - stance); z = reach / 2 - reach * (q * q * (3 - 2 * q)); lift = Math.sin(q * Math.PI); }
  const base = leg.front ? leg.home : leg.home - run * 0.03;
  z = base + z * move + (leg.front ? -s.coil * 0.05 : s.coil * 0.02 - s.low * 0.02);
  y += lift * mix(0.055, 0.1, run) * move;
  // 立起時前腳離地收在胸前；躍起時前後伸直；翻倒時蜷起
  const air = leg.front ? Math.max(s.rear, 0) : 0, hang = { y: hip.y - 0.13, z: hip.z - 0.085 + leg.side * 0.012 };
  y = mix(y, hang.y, air); z = mix(z, hang.z, air);
  y = mix(y, hip.y - 0.07, s.stretch); z = mix(z, hip.z + (leg.front ? -0.21 : 0.23), s.stretch);
  y = mix(y, hip.y - 0.12 - Math.sin(s.time * 15 + leg.home * 20) * 0.03 * (1 - s.limp), s.roll); z = mix(z, hip.z + (leg.front ? -0.1 : 0.05), s.roll);

  const dy = y - hip.y, dz = z - hip.z, d = clamp(Math.hypot(dy, dz), Math.abs(leg.l1 - leg.l2) + 0.01, leg.l1 + leg.l2 - 0.002), dir = phi(dy, dz);
  const inner = Math.acos(clamp((leg.l1 ** 2 + d * d - leg.l2 ** 2) / (2 * leg.l1 * d), -1, 1));
  const knee = Math.acos(clamp((leg.l1 ** 2 + leg.l2 ** 2 - d * d) / (2 * leg.l1 * leg.l2), -1, 1));
  const a1 = dir - leg.bendDir * inner, a2 = a1 + leg.bendDir * (Math.PI - knee);
  const w1 = wrap(a1 - leg.r1), w2 = wrap(a2 - leg.r2), folded = Math.max(air, s.stretch * 0.6, s.roll * 0.5);
  bones[leg.upper].rotation.x = w1 - hip.a;
  bones[leg.lower].rotation.x = w2 - w1;
  bones[leg.foot].rotation.x = mix(-w2, 0, folded) - lift * move * (leg.front ? 0.7 : 0.9);
}
