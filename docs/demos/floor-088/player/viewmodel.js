// 第一人稱的手與劍：把戰鬥、敲板、擲木片的狀態換成動作（表在 motions.js），前臂由手腕指向畫面外的手肘。
import * as THREE from 'three';
import { WRIST, FOREARM, bladeGeometry, fistGeometry, forearmGeometry, hiltGeometry, propGeometry, scabbardGeometry } from './hand-geometry.js';
import { LEFT, RIGHT, TRACKS, sample, trackEnd } from './motions.js';

const V = (...a) => new THREE.Vector3(...a), UP = V(0, 1, 0), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const copy = (o) => ({ p: o.p.clone(), q: o.q.clone() }), DRAW = 0.42;

/** 一隻手：握持座標的群組＋前臂。 */
function createArm(mats, side, mirror) {
  const group = new THREE.Group(), grip = new THREE.Group(), fore = new THREE.Mesh(forearmGeometry(mirror), mats.cloth), fist = new THREE.Mesh(fistGeometry(mirror), mats.skin);
  const wrist = V(WRIST[0] * (mirror ? -1 : 1), WRIST[1], WRIST[2]), elbow = V(side * 0.47, -0.5, -0.03), home = V(side * 0.225, -0.205, -0.43), w = V(), d = V(), turn = new THREE.Quaternion();
  for (const m of [fore, fist]) { m.frustumCulled = false; m.name = `view:${side > 0 ? 'right' : 'left'}-${m === fore ? 'sleeve' : 'hand'}`; }
  grip.add(fist); group.add(grip, fore);
  return {
    group, grip, now: null,
    apply(o, dx, dy, roll) {
      grip.position.set(o.p.x + dx, o.p.y + dy, o.p.z); grip.quaternion.copy(o.q); if (roll) grip.quaternion.premultiply(turn.setFromAxisAngle(V(0, 0, 1), roll));
      w.copy(wrist).applyQuaternion(grip.quaternion).add(grip.position); d.copy(elbow).addScaledVector(V().subVectors(grip.position, home), 0.42).sub(w);
      const len = d.length(); fore.position.copy(w); fore.quaternion.setFromUnitVectors(UP, d.divideScalar(len)); fore.scale.y = clamp(len / FOREARM, 0.85, 1.7);
    },
  };
}

export function createViewModel(mats) {
  const group = new THREE.Group(), R = createArm(mats, 1, false), L = createArm(mats, -1, true); group.name = 'viewmodel'; group.add(R.group, L.group);
  const add = (parent, g, m, n) => { const x = new THREE.Mesh(g, m); x.name = `view:${n}`; x.frustumCulled = false; parent.add(x); return x; };
  const sword = new THREE.Group(); add(sword, bladeGeometry(), mats.bright, 'blade'); add(sword, hiltGeometry(), mats.skin, 'hilt'); R.grip.add(sword);
  const held = { full: add(L.grip, scabbardGeometry(true), mats.skin, 'sheathed'), empty: add(L.grip, scabbardGeometry(false), mats.skin, 'scabbard') }; for (const k of ['chip', 'bottle', 'crystal']) held[k] = add(L.grip, propGeometry(k), mats.skin, k);
  const cur = { r: copy(RIGHT.low), l: copy(LEFT.hip) }, o = { r: copy(RIGHT.low), l: copy(LEFT.hip) }, base = copy(RIGHT.guard);
  const act = { r: null, l: null };   // { name, t, from }
  let drawn = 0, sway = 0, rise = 0, bob = 0, breath = 0, lastState = 'idle', lastT = 0, lastChain = 0, aimed = false, tapping = false;
  const start = (hand, name) => { act[hand] = { name, t: 0, from: copy(cur[hand]) }; };
  const ease = (hand, target, dt, rate) => { const k = 1 - Math.exp(-dt * rate); o[hand].p.copy(cur[hand].p).lerp(target.p, k); o[hand].q.copy(cur[hand].q).slerp(target.q, k); };
  const run = (hand, table, dt) => { const a = act[hand]; if (!a) return false; a.t += dt; if (a.t >= trackEnd(a.name)) { act[hand] = null; return false; } sample(a.name, table, a.t, a.from, o[hand]); return true; };

  return {
    group, tracks: TRACKS,
    /** 現在的動作與柄心、劍尖（鏡頭空間），給測試與把手讀。 */
    view: () => ({ right: act.r?.name ?? null, left: act.l?.name ?? null, drawn, hand: R.grip.position.clone(), blade: UP.clone().applyQuaternion(R.grip.quaternion), leftHand: L.grip.position.clone(), leftShown: L.group.visible, rightShown: R.group.visible, held: Object.keys(held).find((k) => held[k].visible) ?? null }),
    event(type) {
      if (type === 'player-parry') start('r', 'parry'); else if (type === 'player-guard') start('r', 'jolt'); else if (type === 'ui-throw') start('l', 'throw');
    },
    update(dt, { armed, combat, speed = 0, calm = false, dYaw = 0, pitch = 0, tap = null, throwing = false }) {
      const s = combat?.state ?? 'idle', t = combat?.stateT ?? 0, chain = combat?.chain || 1, fresh = s !== lastState || t < lastT - 1e-6 || (s === 'slash' && chain !== lastChain);
      drawn = clamp(drawn + (armed ? dt : -dt) / DRAW, 0, 1);
      if (fresh) {
        if (s === 'slash') start('r', `slash${chain}`); else if (s === 'skill') start('r', 'skill'); else if (s === 'hurt' || s === 'down') start('r', 'hurt'); else if (s === 'guard' || s === 'sidestep') act.r = null;
        if (s === 'drink' || s === 'crystal') start('l', s);
      }
      lastState = s; lastT = t; lastChain = chain;
      if (tap && !tapping) start('l', 'tap'); tapping = Boolean(tap);
      // 判定時間以戰鬥與敲板的時鐘為準，動作表跟著它走
      if (act.r && (s === 'slash' || s === 'skill') && !fresh) act.r.t = Math.max(0, t - dt); if (act.l?.name === 'tap' && tap) act.l.t = Math.max(0, tap.t - dt);

      // 右手
      const down = s === 'down' || s === 'dead', busyLeft = act.l && act.l.name !== 'throw';
      const goal = down ? RIGHT.low : drawn < 0.5 ? (armed || drawn > 0 ? RIGHT.sheathe : RIGHT.low) : s === 'guard' ? RIGHT.guard : s === 'sidestep' || busyLeft ? RIGHT.tuck : RIGHT.rest;
      if (!run('r', RIGHT, dt)) ease('r', goal, dt, s === 'guard' ? 30 : drawn < 1 ? 14 : 10);
      cur.r.p.copy(o.r.p); cur.r.q.copy(o.r.q); sword.visible = drawn >= 0.5; R.group.visible = cur.r.p.y > -0.58;

      // 左手：平時不入鏡；收劍時按著鞘；劈的時候移到柄上
      const hold = throwing && !act.l, both = act.r?.name === 'skill' && act.r.t > TRACKS.skill.both[0] && act.r.t < TRACKS.skill.both[1];
      if (hold && !aimed) act.l = null; aimed = hold;
      const grab = both ? Math.min(1, (act.r.t - TRACKS.skill.both[0]) / 0.12) : 0;
      if (!run('l', LEFT, dt)) ease('l', both ? { p: base.p.set(0, -0.098, 0.004).applyQuaternion(cur.r.q).add(cur.r.p), q: cur.r.q } : hold ? LEFT.chipHold : down ? LEFT.low : drawn < 0.98 || !armed ? LEFT.hip : LEFT.low, dt, both ? 12 + grab * grab * 600 : hold ? 14 : 8);
      cur.l.p.copy(o.l.p); cur.l.q.copy(o.l.q); L.group.visible = cur.l.p.y > -0.58;
      const name = act.l?.name, item = both || name === 'throw' ? null : hold ? 'chip' : name === 'drink' ? 'bottle' : name === 'crystal' ? (act.l.t < 0.5 ? 'crystal' : null) : drawn < 0.5 ? 'full' : 'empty';
      for (const k in held) held[k].visible = k === item;

      // 慣性、呼吸與步伐；減少動態時只留姿勢
      const k = 1 - Math.exp(-dt * 9); sway += (clamp(dYaw * 0.9, -0.05, 0.05) - sway) * k; rise += (clamp(-pitch * 0.035, -0.03, 0.03) - rise) * k; bob += dt * (3.6 + speed * 1.55); breath += dt;
      const m = calm ? 0 : Math.min(1, speed / 4) * (act.r ? 0.3 : 1), b = calm ? 0 : 1, still = b * (1 - m) * 0.0032 * Math.sin(breath * 1.5);
      R.apply(cur.r, (calm ? 0 : sway) + Math.cos(bob) * 0.011 * m, still - Math.abs(Math.sin(bob)) * 0.016 * m + rise * b, (Math.cos(bob) * 0.014 * m + Math.sin(breath * 1.5 - 0.6) * 0.006 * b) - sway * 0.8 * b);
      if (both) L.apply(cur.l, R.grip.position.x - cur.r.p.x, R.grip.position.y - cur.r.p.y, 0); else L.apply(cur.l, (calm ? 0 : sway) - Math.cos(bob) * 0.011 * m, still - Math.abs(Math.cos(bob)) * 0.014 * m + rise * b, -Math.cos(bob) * 0.012 * m);
    },
  };
}
