// ai_assisted: true · ai_role: 怪物行為、程式化模型與動作 · human_curator: "@iotya" · human_reviewed: false
// 簷鴞的動作：棲著時縮成門楣的一部分，展翅無聲滑翔，伸爪俯掠，卡在板縫裡撲翅掙脫。
import { PRIMARIES, SECONDARIES, TAIL, COVERTS } from './owl-model.js';

const mix = (a, b, t) => a + (b - a) * t;
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

/** spread 展翅、up 身體直立、talons 伸爪、flap 振翅幅度、beat 振翅頻率、dive 收斂前傾。 */
const POSES = {
  perch: { spread: 0, up: 1.12, talons: 0, flap: 0, tuft: 0, wake: 0.22, lift: 0.256 },
  telegraph: { spread: 1, up: 0.15, talons: 0.1, flap: 0.12, tuft: 1 },
  swoop: { spread: 0.86, up: 0.3, talons: 1, flap: 0.05, tuft: 0.4 },
  stuck: { spread: 0.72, up: 0.62, talons: 0.8, flap: 0.75, beat: 3.2, tuft: 0.6, lift: 0.2 },
  climb: { spread: 1, up: 0.42, talons: 0, flap: 0.62, beat: 2.1, tuft: 0 },
  dead: { spread: 0.8, up: -0.1, talons: 0.3, flap: 0, tuft: 0, limp: 1, lift: 0.3 },
};
export const newOwlPose = () => ({ time: 0, beat: 0, spread: 0, up: 1.12, talons: 0, flap: 0, tuft: 0, limp: 0, wake: 0.22, lift: 0.256, headYaw: 0 });

/** v：{ state, t, spread（邏輯給的展翅量）, listen: {yaw} | null, hurt } */
export function poseOwl(s, bones, v, dt) {
  const want = { limp: 0, beat: 1.4, wake: 1, lift: 0, ...POSES[v.state] };
  if (v.state === 'telegraph' && v.t < 0.4) Object.assign(want, { spread: v.spread, up: 0.95, flap: 0 });
  if (v.state === 'climb' && v.spread < 1) want.up = 1;
  const k = ease(v.state === 'perch' ? 7 : 11, dt);
  for (const key of ['up', 'talons', 'flap', 'tuft', 'limp', 'spread', 'wake', 'lift']) s[key] += (want[key] - s[key]) * k;
  s.time += dt; s.beat += dt * want.beat;

  const wave = Math.sin(s.beat * Math.PI * 2), lag = Math.sin(s.beat * Math.PI * 2 - 0.9), jolt = v.hurt > 0 ? Math.sin(s.time * 55) * v.hurt * 0.4 : 0;
  const breathe = Math.sin(s.time * 1.6) * 0.012 * (1 - s.limp);
  bones.body.rotation.set(s.up + breathe, 0, jolt);
  bones.body.position.y = 0.3 * Math.min(1, s.up) - wave * s.flap * 0.05 + s.limp * 0.12;
  // 頭：不論身體怎麼傾，臉都朝前；聽的時候整個頭轉過去
  const gaze = v.listen ? Math.max(-2, Math.min(2, v.listen.yaw)) : v.state === 'perch' ? Math.sin(s.time * 0.23) * 0.3 : 0;
  s.headYaw += (gaze - s.headYaw) * ease(6, dt);
  bones.neck.rotation.set(-s.up * 0.45, 0, 0);
  bones.head.rotation.set(-s.up * 0.55 + s.limp * 0.5, s.headYaw, Math.sin(s.time * 0.31) * 0.08 * (1 - s.spread), 'YXZ');
  for (const [side, m] of [['L', -1], ['R', 1]]) {
    bones[`tuft${side}`].rotation.set(-0.5 + s.tuft * 0.6, 0, m * (-0.45 + s.tuft * 0.35));
    bones[`eye${side}`].scale.y = Math.max(0.12, s.wake * (1 - s.limp));      // 棲著時瞇成一條縫
    wing(s, bones, side, m, wave, lag);
    bones[`thigh${side}`].rotation.x = mix(mix(-1.2, -s.up, Math.min(1, s.up)), 0.95 - s.up * 0.8, s.talons);
    bones[`foot${side}`].rotation.x = -s.talons * 0.35;
  }
  bones.tail.rotation.x = -s.up * 0.12 + s.talons * -0.25 - lag * s.flap * 0.18;
  for (let i = 0; i < TAIL; i++) bones[`rect${i}`].rotation.y = -(i - (TAIL - 1) / 2) * mix(0.03, 0.17, s.spread);
}

/** 水平面上的角度：0 朝外、π/2 朝後。bind 時翼骨朝外（0），羽毛朝後（π/2）。 */
function wing(s, bones, side, m, wave, lag) {
  const o = s.spread, arm = mix(1.62, 0.2, o), fore = mix(-1.28, -0.3, o), hand = mix(1.52, 0.12, o);
  const turn = (bone, angle) => { bone.rotation.y = -m * angle; };
  const shoulder = bones[`wing${side}`];
  // 收翅時翼面立起來貼著體側
  shoulder.rotation.set(0, -m * arm, m * mix(-0.12, 0.12 + (wave * 0.55 + 0.35) * s.flap * 0.9 - s.limp * 0.14, o), 'ZYX');
  shoulder.rotation.z += m * mix(-1.3, 0, o);
  turn(bones[`fore${side}`], fore - arm); bones[`fore${side}`].rotation.z = m * o * (lag * s.flap * 0.4 - 0.05);
  turn(bones[`hand${side}`], hand - fore); bones[`hand${side}`].rotation.z = m * o * (lag * s.flap * 0.5 - 0.06);
  const back = Math.PI / 2;
  for (let i = 0; i < SECONDARIES; i++) { const t = i / (SECONDARIES - 1), world = mix(1.6, mix(1.62, 1.38, t), o); turn(bones[`sec${side}${i}`], world - fore - back); }
  for (const [seg, parent] of [['wing', arm], ['fore', fore], ['hand', hand]]) for (let i = 0; i < COVERTS[seg]; i++) {
    const outer = (seg === 'hand' ? 1.15 - i * 0.17 : 1.5), world = mix(1.6, outer, o);
    turn(bones[`cov${seg}${side}${i}`], world - parent - back);
  }
  for (let i = 0; i < PRIMARIES; i++) { const t = i / (PRIMARIES - 1), world = mix(1.6, mix(1.3, 0.3, t), o), b = bones[`pri${side}${i}`]; turn(b, world - hand - back); b.rotation.z = m * o * lag * s.flap * 0.18 * t; }
}
