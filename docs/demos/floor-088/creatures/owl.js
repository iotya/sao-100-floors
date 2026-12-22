// ai_assisted: true · ai_role: 怪物行為、程式化模型與動作 · human_curator: "@iotya" · human_reviewed: false
// 簷鴞：棲 → 前搖（鬆爪、影子掃過）→ 俯掠 → 卡爪 → 回棲。只理連響。純邏輯。
import { forwardOf, yawTo } from '../combat/hit.js';
import { OWL as O } from './config.js';
import { createBody, remember, enter, dist } from './body.js';

const smooth = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

export function createOwl(env, spec) {
  const perch = { x: spec.x, y: spec.y, z: spec.z }, home = spec.yaw ?? Math.PI;   // 面向南方的板原
  const owl = createBody({ id: spec.id, kind: 'owl', ...perch, yaw: home, hp: O.hp });
  Object.assign(owl, { cool: 0, target: null, line: null, struck: false, from: { ...perch }, chainAt: -Infinity, spread: 0, wiped: 0 });
  enter(owl, 'perch');

  const boardY = (x, z) => env.field.plateAt(x, z)?.y ?? env.ground(x, z, perch.y);

  /** 通過目標的 12 m 直線，方向是牠飛來的方向；兩端縮進板原裡。 */
  function plan(target) {
    let dx = target.x - perch.x, dz = target.z - perch.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    const half = O.swoop.length / 2;
    let out = half;
    while (out > 1 && !env.field.plateAt(target.x + dx * out, target.z + dz * out)) out -= 0.5;
    const start = { x: target.x - dx * half, z: target.z - dz * half }, end = { x: target.x + dx * out, z: target.z + dz * out };
    return { start: { ...start, y: boardY(start.x, start.z) + 2.4 }, end: { ...end, y: boardY(end.x, end.z) }, yaw: yawTo(dx, dz), length: half + out };
  }

  function launch(x, z) {
    owl.target = { x, z }; owl.line = null; owl.struck = false; owl.from = { ...perch };
    enter(owl, 'telegraph');
    env.emit({ type: 'creature-alert', id: owl.id, kind: 'owl', x: owl.x, y: owl.y, z: owl.z });
    env.emit({ type: 'creature-telegraph', id: owl.id, kind: 'owl', moveId: O.swoop.id, x: owl.x, y: owl.y, z: owl.z, targetX: x, targetZ: z, seconds: O.swoop.telegraph });
  }
  const ready = () => owl.state === 'perch' && owl.cool <= 0 && !env.masked();
  const inEarshot = (x, z) => Math.hypot(x - perch.x, z - perch.z) <= O.hearing && Boolean(env.field.plateAt(x, z));

  function strike() {
    const { player } = env, f = forwardOf(owl.line.yaw), s = owl.line.start;
    const rel = { x: player.x - s.x, z: player.z - s.z }, along = rel.x * f.x + rel.z * f.z, side = Math.abs(rel.x * f.z - rel.z * f.x);
    const passed = (owl.x - s.x) * f.x + (owl.z - s.z) * f.z;
    if (owl.struck || !player.alive || along < 0 || along > owl.line.length || side > O.swoop.width / 2 + 0.2 || passed < along) return;
    owl.struck = true;
    // 牠的爪子要抓進板縫，下面是石板就會拉起來。
    owl.result = player.onWood
      ? env.strike({ damage: O.swoop.damage, knockdown: O.swoop.knockdown, fromPos: { x: owl.x, y: owl.y, z: owl.z }, sourceId: owl.id, moveId: O.swoop.id })
      : 'missed';
  }

  const states = {
    perch(dt) { Object.assign(owl, perch, { yaw: home, spread: 0 }); },
    telegraph() {
      const { telegraph, release } = O.swoop, line = plan(owl.target), t = owl.t;
      if (t < release) { owl.spread = smooth(t / release) * 0.35; return; }
      const k = smooth(Math.min(1, (t - release) / (telegraph - release)));
      owl.x = mix(perch.x, line.start.x, k); owl.z = mix(perch.z, line.start.z, k);
      owl.y = mix(perch.y, line.start.y, k) + Math.sin(k * Math.PI) * 1.4;
      owl.yaw = line.yaw; owl.spread = 1;
      if (t >= telegraph) { owl.line = line; owl.result = 'missed'; enter(owl, 'swoop'); }
    },
    swoop() {
      const k = Math.min(1, owl.t / O.swoop.seconds), { start, end } = owl.line;
      owl.x = mix(start.x, end.x, k); owl.z = mix(start.z, end.z, k);
      const floor = boardY(owl.x, owl.z);
      owl.y = Math.max(floor + 0.15, mix(start.y, end.y, k) - Math.sin(k * Math.PI) * 0.9);
      strike();
      if (k < 1) return;
      owl.y = end.y; owl.speed = 0;
      env.emit({ type: 'creature-attack', id: owl.id, kind: 'owl', moveId: O.swoop.id, x: owl.x, y: owl.y, z: owl.z, yaw: owl.yaw, result: owl.result });
      enter(owl, 'stuck');
    },
    stuck() { if (owl.t >= O.swoop.stuck) { owl.from = { x: owl.x, y: owl.y, z: owl.z }; enter(owl, 'climb'); } },
    climb() {
      const k = Math.min(1, owl.t / O.climb), s = smooth(k);
      owl.x = mix(owl.from.x, perch.x, s); owl.z = mix(owl.from.z, perch.z, s);
      owl.y = mix(owl.from.y, perch.y, 1 - (1 - k) ** 2.2) + Math.sin(k * Math.PI) * 2;
      owl.yaw = yawTo(perch.x - owl.from.x, perch.z - owl.from.z); owl.spread = k > 0.94 ? (1 - k) / 0.06 : 1;
      if (k >= 1) { owl.cool = O.cooldown; enter(owl, 'perch'); }
    },
    dead(dt) {
      owl.deadFor += dt;
      const floor = boardY(owl.x, owl.z);
      if (owl.y > floor) owl.y = Math.max(floor, owl.y - (3 + owl.deadFor * 9) * dt);
    },
  };

  return Object.assign(owl, {
    /** 連響才起飛；前搖期間只有「還連著」的板鳴會改變落點，停下來之後的單聲不算。 */
    hear(c) {
      if (c.tap || c.actor === 'weasel' || c.actor === 'owl') return;
      if (!inEarshot(c.x, c.z)) return;
      if (owl.state === 'telegraph') {
        if (env.now - owl.chainAt > O.chainGap) return;
        owl.chainAt = env.now; owl.target = { x: c.x, z: c.z };
      } else if (c.rapid && ready()) { owl.chainAt = env.now; launch(c.x, c.z); }
    },
    hearScream(x, z) { if (ready() && inEarshot(x, z)) launch(x, z); },
    /** 前搖期間，落點附近的鼬伏低噤聲。 */
    hushes: b => owl.state === 'telegraph' && dist(b, owl.target) <= O.hush,
    reachable: () => owl.state === 'stuck' || (owl.state === 'swoop' && owl.y - boardY(owl.x, owl.z) < 2),
    step(dt) {
      remember(owl); owl.t += dt; owl.cool -= dt; owl.hurt = Math.max(0, owl.hurt - dt);
      states[owl.state](dt);
      if (owl.state === 'dead' && owl.deadFor > O.respawn && dist(env.player, perch) > 60) this.reset();
    },
    reset() { Object.assign(owl, perch, { yaw: home, hp: O.hp, cool: 0, deadFor: 0, chainAt: -Infinity, target: null, spread: 0 }); enter(owl, 'perch'); remember(owl); },
  });
}
