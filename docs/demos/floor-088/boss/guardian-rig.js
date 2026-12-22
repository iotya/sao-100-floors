// ai_assisted: true · ai_role: 姿勢求解：把姿勢表與腳的落點變成骨頭旋轉 · human_curator: "@iotya" · human_reviewed: false
// 手臂與腿都用兩段式反解：姿勢只說「手在哪、手肘往哪」，腳由 gait 決定，所以手握得住棍、腳踩得住板。
import * as THREE from 'three';
import { SIZE, SKIRT_COUNT, createSkeleton, skirtAngle } from './guardian-skeleton.js';
import { POLE } from './guardian-limbs.js';

const D = Math.PI / 180, clamp = THREE.MathUtils.clamp;
const X = new THREE.Vector3(1, 0, 0);
const v = () => new THREE.Vector3();

export function createRig() {
  const { bones, skeleton } = createSkeleton();
  bones.head.scale.setScalar(SIZE.headScale);              // 力士像的頭比真人大，遠看才壓得住那副肩膀
  const e = new THREE.Euler(), m = new THREE.Matrix4(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
  const a = v(), b = v(), c = v(), up = v(), fwd = v(), side = v();
  const euler = (bone, r) => bone.quaternion.setFromEuler(e.set(r[0] * D, r[1] * D, r[2] * D, 'YXZ'));

  // −Y 沿 dir，−Z 朝 front（取與 dir 垂直的分量）。
  function aim(out, dir, front) {
    up.copy(dir).normalize().negate();
    fwd.copy(front).addScaledVector(up, -front.dot(up));
    if (fwd.lengthSq() < 1e-8) fwd.set(0.3, 0.1, 1).addScaledVector(up, -(0.3 * up.x + 0.1 * up.y + up.z));
    fwd.normalize().negate();
    side.crossVectors(up, fwd);
    return out.setFromRotationMatrix(m.makeBasis(side, up, fwd));
  }

  // 兩段式反解，全部在父節點的座標裡。bendFront：彎曲時 −Z 朝末端（手肘）還是朝外（膝蓋）。
  function twoBone(upper, lower, from, target, hint, l1, l2, knee) {
    a.subVectors(target, from);
    const d = clamp(a.length(), Math.abs(l1 - l2) + 0.05, (l1 + l2) * 0.9985);
    a.normalize();
    b.copy(hint).addScaledVector(a, -hint.dot(a));
    if (b.lengthSq() < 1e-6) b.set(0, 0, 1).addScaledVector(a, -a.z);
    b.normalize();
    const cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sin = Math.sqrt(1 - cos * cos);
    c.copy(a).multiplyScalar(cos).addScaledVector(b, sin);          // 上段的方向
    aim(q0, c.clone(), knee ? b.clone() : b.clone().negate());
    upper.quaternion.copy(q0);
    const inner = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
    lower.quaternion.setFromAxisAngle(X, (knee ? -1 : 1) * (Math.PI - inner));
    return q0;
  }

  const hipL = v(), foot = { L: null, R: null }, out = { pelvisDrop: 0, reach: {} };
  const inv = new THREE.Matrix4(), tmp = v(), tmp2 = v(), rootQ = new THREE.Quaternion();

  // 腳：gait 給的世界座標 → root 座標裡的踝。長到踩不住時先抬後腳跟，再降低骨盆。
  function ankleOf(f, ground, tilt, pitch, target) {
    const slope = Math.tan(tilt), y = ground(f.x, f.z) + f.lift - (f.sink ?? 0);
    q1.setFromAxisAngle(tmp.set(0, 0, 1), -Math.atan(slope));        // 板面往 +X 下沉
    q0.setFromAxisAngle(tmp.set(0, 1, 0), f.yaw + (f.side < 0 ? 1 : -1) * 20 * D);
    target.q.copy(q1).multiply(q0);
    if (pitch) target.q.multiply(q0.setFromAxisAngle(X, -pitch));
    // 以腳尖為軸抬跟：腳尖在踝前 toe、下 ankle 的位置。
    tmp.set(0, SIZE.ankle, SIZE.toe).applyQuaternion(target.q);
    tmp2.set(0, 0, -SIZE.toe).applyQuaternion(q0.setFromAxisAngle(tmp2.set(0, 1, 0), f.yaw + (f.side < 0 ? 1 : -1) * 20 * D));
    const bx = f.x + tmp2.x, bz = f.z + tmp2.z;
    target.p.set(bx + tmp.x, y - tmp2.x * slope + tmp.y, bz + tmp.z);
    return target;
  }

  const ankles = { L: { p: v(), q: new THREE.Quaternion() }, R: { p: v(), q: new THREE.Quaternion() } };

  function legs(pose, state) {
    const root = bones.root, pelvis = bones.pelvis;
    inv.copy(root.matrixWorld).invert();
    rootQ.copy(root.quaternion).invert();
    const want = pose.pelvis, max = SIZE.thigh + SIZE.shin - 0.012;
    let y = SIZE.pelvisY + want.y;
    const pitch = { L: 0, R: 0 };
    for (const f of state.feet) {
      const s = f.side < 0 ? 'L' : 'R', t = ankles[s];
      const needs = p => {
        ankleOf(f, state.ground, state.tilt, p, t);
        tmp.copy(t.p).applyMatrix4(inv);
        hipL.set(f.side * SIZE.hip[0], SIZE.hip[1], SIZE.hip[2]).applyQuaternion(pelvis.quaternion);
        const h2 = (tmp.x - want.x - hipL.x) ** 2 + (tmp.z - want.z - hipL.z) ** 2;
        return tmp.y + Math.sqrt(Math.max(0.05, max * max - h2)) - hipL.y;   // 骨盆最高能到哪
      };
      let p = f.lift > 0.01 ? clamp(f.lift * 0.5, 0, 0.45) : 0, limit = needs(p);
      // 只有真的踩在身後的腳才抬跟；姿勢表寫的角度是站在身後半公尺以上時的值。
      const back = tmp.z - want.z, behind = back > 0.2;
      if (f.lift <= 0.01 && pose.heel?.[s]) { p = pose.heel[s] * D * clamp(back / 0.5, 0, 1); limit = needs(p); }
      while (limit < y - 0.10 && behind && p < 0.85) { p += 0.05; limit = needs(p); }
      if (f.lift > 0) limit = Math.max(limit, y - 0.25);             // 還在空中的腳不拖低整個身體
      pitch[s] = p;
      y = Math.min(y, limit);
      foot[s] = f;
    }
    out.pelvisDrop = SIZE.pelvisY + want.y - y;
    pelvis.position.set(want.x, y, want.z);
    for (const s of ['L', 'R']) {
      const f = foot[s], t = ankles[s], k = f.side;
      tmp.copy(t.p).applyMatrix4(inv).sub(pelvis.position);
      q1.copy(pelvis.quaternion).invert();
      const target = tmp.applyQuaternion(q1).clone();
      // 膝蓋朝腳尖的方向，稍微外張；跪姿時朝下。
      // 腳還沒轉過來時，膝蓋最多只能朝正前方，不往內夾，否則兩條小腿會撞在一起。
      const turned = Math.atan2(Math.sin(f.yaw - state.yaw), Math.cos(f.yaw - state.yaw));
      const yaw = -k * clamp(-k * turned + 26 * D, 8 * D, 80 * D), kn = pose.knee?.[s] ?? 0;
      const hint = new THREE.Vector3(-Math.sin(yaw), 0.15 - kn, -Math.cos(yaw)).applyQuaternion(q1);
      const from = bones[`hip${s}`].position;
      twoBone(bones[`hip${s}`], bones[`knee${s}`], from, target, hint, SIZE.thigh, SIZE.shin, true);
      const world = t.q.clone().premultiply(rootQ).premultiply(q1);  // 在骨盆座標裡
      const shin = bones[`hip${s}`].quaternion.clone().multiply(bones[`knee${s}`].quaternion);
      bones[`ankle${s}`].quaternion.copy(shin.invert().multiply(world));
    }
  }

  const palmN = v(), fingers = v();
  function arm(s, hand) {
    const k = s === 'L' ? -1 : 1, sh = bones[`shoulder${s}`], el = bones[`elbow${s}`], wr = bones[`wrist${s}`];
    twoBone(sh, el, sh.position, tmp.fromArray(hand.p), tmp2.fromArray(hand.e), SIZE.upper, SIZE.fore, false);
    q1.copy(sh.quaternion).multiply(el.quaternion);
    fingers.set(0, -1, 0).applyQuaternion(q1);
    if (hand.f) fingers.lerp(tmp.fromArray(hand.f).normalize(), hand.bend ?? 1).normalize();
    palmN.fromArray(hand.n);
    aim(q0, fingers.clone(), palmN.clone());
    // 腕關節最多彎 80 度，超過就停在那裡。
    const local = q1.clone().invert().multiply(q0);
    wr.quaternion.identity().rotateTowards(swing(local), 80 * D);
    wr.quaternion.multiply(twistOf(local));
    const g = hand.g;
    bones[`fingA${s}`].quaternion.setFromAxisAngle(X, (8 + 78 * g) * D);
    bones[`fingB${s}`].quaternion.setFromAxisAngle(X, (10 + 88 * g) * D);
    bones[`thumb${s}`].quaternion.setFromEuler(e.set((10 + 38 * g) * D, 0, k * (38 - 74 * g) * D, 'YXZ'));
    // 肩甲只跟上手臂一半的抬舉，才不會插進頭或胸。
    aim(q0, tmp.set(0, -1, 0).applyQuaternion(sh.quaternion).clone(), tmp2.set(0, 0, -1).clone());
    bones[`paul${s}`].quaternion.identity().slerp(q0, 0.45);
  }
  // 腕部旋轉拆成「扭轉（沿前臂）」與「彎折」：扭轉由前臂分擔，不受彎折上限限制。
  const twistQ = new THREE.Quaternion();
  const twistOf = q => { twistQ.set(0, q.y, 0, q.w); return twistQ.lengthSq() < 1e-8 ? twistQ.identity() : twistQ.normalize(); };
  const swing = q => q.clone().multiply(twistOf(q).clone().invert());

  const sway = { init: false, v: v(), p: v(), ax: 0, az: 0, vx: 0, vz: 0, drop: 0, dropV: 0, yaw: 0 };
  // 裳、繩穗、風帶垂片：以骨盆的加速度推一個欠阻尼的擺，比身體慢半拍。
  function dangle(dt, state) {
    const p = bones.root.position;
    if (!sway.init || dt <= 0) { sway.p.copy(p); sway.v.set(0, 0, 0); sway.init = true; if (dt <= 0) return; }
    tmp.subVectors(p, sway.p).divideScalar(dt); sway.p.copy(p);
    tmp2.subVectors(tmp, sway.v).divideScalar(Math.max(dt, 1 / 120)).clampLength(0, 12); sway.v.lerp(tmp, Math.min(1, dt * 12));
    const cy = Math.cos(state.yaw), sy = Math.sin(state.yaw), lx = tmp2.x * cy - tmp2.z * sy, lz = tmp2.x * sy + tmp2.z * cy;
    const spin = clamp((state.yaw - sway.yaw + Math.PI * 3) % (Math.PI * 2) - Math.PI, -0.2, 0.2) / dt; sway.yaw = state.yaw;
    const w = 5.2, z = 0.16, gust = state.gust ?? 0, n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
    for (let i = 0; i < n; i++) {
      sway.vx += (-w * w * sway.ax - 2 * z * w * sway.vx - lx * 1.1 + spin * 0.9 + gust * Math.sin(state.time * 3.1)) * h; sway.ax += sway.vx * h;
      sway.vz += (-w * w * sway.az - 2 * z * w * sway.vz - lz * 1.1 + gust * Math.cos(state.time * 2.3)) * h; sway.az += sway.vz * h;
    }
    sway.ax = clamp(sway.ax, -0.5, 0.5); sway.az = clamp(sway.az, -0.5, 0.5);
  }

  function cloth(state) {
    const amp = state.enraged ? 2 : 1, t = state.time;
    const thigh = {};
    for (const s of ['L', 'R']) thigh[s] = v().set(0, -1, 0).applyQuaternion(bones[`hip${s}`].quaternion);
    for (let i = 0; i < SKIRT_COUNT; i++) {
      const ang = skirtAngle(i), nx = Math.sin(ang), nz = -Math.cos(ang);
      let open = 11 * D + 1.6 * D * amp * Math.sin(t * 2.1 + i * 1.7) + amp * (sway.ax * nx + sway.az * nz) * 0.9;
      // 大腿抬起來，壓在上面的那幾片就被頂開。
      for (const [s, k] of [['L', -1], ['R', 1]]) {
        const d = thigh[s], near = clamp(0.5 + nx * k * 1.5, 0, 1), lift = Math.atan2(d.x * nx + d.z * nz, Math.max(0.05, -d.y));
        open = Math.max(open, (lift + 6 * D) * near);
      }
      open = clamp(open, 2 * D, 100 * D);
      bones[`skirt${i}`].quaternion.setFromAxisAngle(tmp.set(nz, 0, -nx), -open);
    }
    for (const [s, k] of [['L', -1], ['R', 1]]) {
      const front = Math.max(0, Math.atan2(-thigh.L.z - thigh.R.z, 2) - 0.1);
      bones[`tassel${s}`].quaternion.setFromEuler(e.set(12 * D + front * 0.8 - sway.az * 1.5 * amp, 0, k * 2 * D - sway.ax * -1.5 * amp + 0.03 * Math.sin(t * 1.9 + k)));
      ['A', 'B', 'C'].forEach((n, i) => {
        const f = 1 + i * 0.6;
        bones[`drop${n}${s}`].quaternion.setFromEuler(e.set((-sway.az * 0.55 * f + 0.035 * Math.sin(t * 1.7 - i * 0.7 + k)) * amp, 0, (sway.ax * 0.55 * f + 0.03 * Math.sin(t * 1.3 - i * 0.8 + k * 2)) * amp + (i ? 0 : k * 0.03)));
      });
    }
    bones.halo.quaternion.setFromEuler(e.set(clamp(-sway.az * 0.12, -0.08, 0.08), 0, clamp(sway.ax * 0.12, -0.08, 0.08) + 0.008 * amp * Math.sin(t * 1.1)));
  }

  const poleQ = new THREE.Quaternion();
  // state：{ x, y, z, yaw, tilt（弧度）, feet, ground(x,z), look, time, enraged, dt, trembling }
  function solve(pose, state) {
    const { root, pelvis } = bones;
    root.position.set(state.x, state.y, state.z);
    root.quaternion.setFromAxisAngle(tmp.set(0, 1, 0), state.yaw);
    root.updateMatrix(); root.matrixWorld.copy(root.matrix);
    dangle(state.dt ?? 0, state);
    euler(pelvis, pose.pelvis.r);
    legs(pose, state);
    euler(bones.spine1, pose.spine1); euler(bones.spine2, pose.spine2);
    // 看向玩家：頭佔六成、頸四成，低頭的角度跟距離有關。
    const look = (state.look ?? 0) * (pose.look ?? 1), nod = (state.nod ?? 0) * (pose.look ?? 1);
    const twist = (pose.pelvis.r[1] + pose.spine1[1] + pose.spine2[1]) * D, turn = clamp(look - twist * (pose.look ?? 1), -75 * D, 75 * D) / D;
    euler(bones.neck, [pose.neck[0] + nod * 0.4, pose.neck[1] + turn * 0.4, pose.neck[2]]);
    euler(bones.head, [pose.head[0] + nod * 0.6, pose.head[1] + turn * 0.6, pose.head[2]]);
    bones.jaw.quaternion.setFromAxisAngle(X, -pose.jaw * D);
    for (const [s, k] of [['L', -1], ['R', 1]]) {
      bones[`clasp${s}`].quaternion.setFromAxisAngle(X, -(1 - pose.clasp) * 92 * D);
      bones[`chest${s}`].quaternion.setFromAxisAngle(tmp.set(0, 1, 0), k * -pose.chest * 22 * D);
      for (let i = 0; i < 6; i++) {
        const w = clamp(pose.ribs * 6 - i, 0, 1);                    // 由下往上一對一對撐開
        bones[`rib${s}${i}`].quaternion.setFromEuler(e.set(0, -k * w * 13 * D, k * w * 9 * D));
        bones[`rib${s}${i}`].position.z = 0.42 - w * 0.10;
      }
    }
    bones.reed.position.x = pose.reed * 0.012 * Math.sin(state.time * 190);
    bones.reed.quaternion.setFromAxisAngle(X, pose.reed * 0.12 * Math.sin(state.time * 230));

    let grips = null;
    if (pose.pole) {
      const { g, az, el } = pose.pole, ce = Math.cos(el * D), dir = tmp.set(-Math.sin(az * D) * ce, Math.sin(el * D), -Math.cos(az * D) * ce).clone();
      bones.pole.position.fromArray(g);
      // −Z 沿棍身；繞自身的滾轉固定，鉚釘不會跳。
      const ref = Math.abs(el) > 60 ? c.set(-Math.sin(az * D) * -Math.sign(el), 0, -Math.cos(az * D) * -Math.sign(el)) : c.set(0, 1, 0);
      const zc = dir.clone().negate(), xc = v().crossVectors(ref, zc).normalize(), yc = v().crossVectors(zc, xc);
      bones.pole.quaternion.setFromRotationMatrix(m.makeBasis(xc, yc, zc));
      bones.pole.scale.setScalar(1);
      if (pose.hold > 0) grips = { dir, R: v().fromArray(g), L: v().fromArray(g).addScaledVector(dir, -POLE.grip) };
    } else bones.pole.scale.setScalar(0);

    let handL = pose.handL, handR = pose.handR;
    if (grips) {
      bones.root.updateMatrixWorld(true);
      inv.copy(bones.spine2.matrixWorld).invert();
      const to = p => p.applyMatrix4(root.matrixWorld).applyMatrix4(inv);
      const dirC = grips.dir.clone().transformDirection(root.matrixWorld).transformDirection(inv);
      for (const s of ['L', 'R']) {
        const base = s === 'L' ? handL : handR, p = to(grips[s]), sh = bones[`shoulder${s}`].position;
        // 掌心貼著棍，手在棍的側邊而不是在棍心裡；手指繞過棍身。
        const away = p.clone().sub(sh); away.addScaledVector(dirC, -away.dot(dirC)).normalize();
        const thumb = s === 'L' ? -1 : 1, f = v().crossVectors(dirC, away).multiplyScalar(thumb * (pose.flip ?? 1)).normalize();
        const wrist = p.clone().addScaledVector(away, -0.30).addScaledVector(f, -0.22);
        const h = { p: wrist.toArray(), e: base.e, f: f.toArray(), n: away.toArray(), g: 0.52, bend: 0.8 };
        const k = pose.hold * (s === 'L' ? pose.leftGrip ?? 1 : 1);      // 揮到底時左手會放開
        if (s === 'L') handL = blendHand(base, h, k, sh); else handR = blendHand(base, h, k, sh);
      }
    }
    arm('L', handL); arm('R', handR);
    cloth(state);
    root.updateMatrixWorld(true);
    out.grips = grips;
    return out;
  }

  return { bones, skeleton, solve, out };
}

const s1 = new THREE.Vector3(), s2 = new THREE.Vector3(), sq = new THREE.Quaternion(), sq2 = new THREE.Quaternion();
// 手的位置沿著肩膀為心的球面走，不走直線：從身後到身前會繞出去，不會穿過胸口。
export function blendHand(h1, h2, k, shoulder) {
  if (k <= 0) return h1; if (k >= 1) return h2;
  s1.fromArray(h1.p).sub(shoulder); s2.fromArray(h2.p).sub(shoulder);
  const l = s1.length() * (1 - k) + s2.length() * k;
  s1.normalize(); s2.normalize();
  sq.setFromUnitVectors(s1, s2); sq2.identity().slerp(sq, k);
  const p = s1.clone().applyQuaternion(sq2).multiplyScalar(l).add(shoulder).toArray();
  const mix = (x, y) => x.map((q, i) => q + (y[i] - q) * k);
  const f1 = h1.f ?? h2.f, f2 = h2.f ?? h1.f, w1 = h1.f ? h1.bend ?? 1 : 0, w2 = h2.f ? h2.bend ?? 1 : 0;
  return { p, e: mix(h1.e, h2.e), n: mix(h1.n, h2.n), f: f1 ? mix(f1, f2) : null, bend: w1 + (w2 - w1) * k, g: h1.g + (h2.g - h1.g) * k };
}
