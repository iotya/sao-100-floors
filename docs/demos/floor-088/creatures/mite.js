// ai_assisted: true · ai_role: 怪物行為、程式化模型與動作 · human_curator: "@iotya" · human_reviewed: false
// 板隙蟲：潛伏 → 竄出（6 秒，每秒 3 聲）→ 咬踝 → 潛行 → 回巢。不離開木板。純邏輯。
import { LOUDNESS } from '../acoustics/rules.js';
import { hitTest, turnToward, yawTo } from '../combat/hit.js';
import { MITE } from './config.js';
import { createBody, remember, enter, dist, approach } from './body.js';

const PLATE_X = 0.9, PLATE_Z = 1.8;
const OUT = new Set(['swarm', 'telegraph', 'lurk']);
/** 會驚動蟲巢的腳步：有重量的踩踏與落下的東西。鼬是來吃牠們的，不算。 */
const DISTURB = new Set(['player', 'chip', 'hammer', 'owl']);

export function createNest(env, spec) {
  const rng = env.fork();
  const plate = env.field.plateAt(spec.x, spec.z);
  const nest = { id: spec.id, x: plate.x, y: plate.y, z: plate.z, plate, state: 'hidden', t: 0, quiet: 0, beat: 0, cool: 0, center: { x: plate.x, z: plate.z }, mites: [] };
  const wood = (x, z) => env.field.plateAt(x, z)?.material === 'wood';
  const set = state => { nest.state = state; nest.t = 0; for (const m of nest.mites) if (m.state !== 'dead') enter(m, state); };

  function populate() {
    nest.mites = Array.from({ length: spec.mites }, (_, i) => {
      const m = createBody({ id: `${spec.id}-${i + 1}`, kind: 'mite', x: plate.x, y: plate.y, z: plate.z, yaw: rng() * 6.283, hp: MITE.hp });
      m.goal = { x: plate.x, z: plate.z };
      return m;
    });
    nest.center = { x: plate.x, z: plate.z };
    set('hidden');
  }

  function scurry(m, dt) {
    m.wait = (m.wait ?? 0) - dt;
    if (dist(m, m.goal) < 0.12 || m.wait <= 0) {
      const a = rng() * Math.PI * 2, r = nest.state === 'telegraph' ? 0.35 : nest.state === 'lurk' ? 0.9 : 0.35 + rng() * 1.35;
      m.goal = { x: nest.center.x + Math.cos(a) * r, z: nest.center.z + Math.sin(a) * r };
      m.wait = 0.25 + rng() * 0.5;
    }
    const pace = nest.state === 'lurk' ? 0.25 : nest.state === 'telegraph' ? 1.6 : MITE.speed;
    m.yaw = turnToward(m.yaw, yawTo(m.goal.x - m.x, m.goal.z - m.z), 14 * dt);
    m.speed = approach(m.speed, dist(m, m.goal) > 0.1 ? pace : 0, 20 * dt);
    const x = m.x - Math.sin(m.yaw) * m.speed * dt, z = m.z - Math.cos(m.yaw) * m.speed * dt;
    if (wood(x, z) && Math.hypot(x - nest.x, z - nest.z) < MITE.range + 1) { m.x = x; m.z = z; } else m.wait = 0;
    m.y = env.field.plateAt(m.x, m.z).y;
  }

  function follow(dt) {
    const { player } = env;
    if (!player.onWood || !player.alive || Math.hypot(player.x - nest.x, player.z - nest.z) > MITE.range + 1.2) return Infinity;
    const d = dist(player, nest.center);
    if (d > 0.1) {
      const step = Math.min(d, MITE.chase * dt), x = nest.center.x + (player.x - nest.center.x) / d * step, z = nest.center.z + (player.z - nest.center.z) / d * step;
      if (wood(x, z) && Math.hypot(x - nest.x, z - nest.z) <= MITE.range) nest.center = { x, z };
    }
    return d;
  }

  function bite() {
    const { bite: move } = MITE, { player } = env, at = { x: nest.center.x, y: nest.y, z: nest.center.z };
    let result = 'missed';
    if (player.alive && player.onWood && hitTest(move.shape, at, 0, { ...player, radius: 0 })) {
      result = env.strike({ damage: move.damage, slow: move.slow, fromPos: at, sourceId: nest.id, moveId: move.id });
    }
    env.emit({ type: 'creature-attack', id: nest.id, kind: 'mite', moveId: move.id, ...at, yaw: 0, result });
    nest.cool = move.cooldown;
    set('swarm');
    nest.t = nest.swarmed;
  }

  populate();
  return Object.assign(nest, {
    out: () => OUT.has(nest.state),
    hear(c) {
      if (nest.state === 'empty' || c.tap || !DISTURB.has(c.actor)) return;
      const near = Math.max(Math.abs(c.x - nest.x) / PLATE_X, Math.abs(c.z - nest.z) / PLATE_Z);
      const on = c.plateId === plate.id;
      if (nest.state === 'hidden') {
        if (!on && !(near <= 1.5 && c.loudness >= MITE.triggerLoudness)) return;
        set('stir');
        env.emit({ type: 'creature-alert', id: nest.id, kind: 'mite', x: nest.x, y: nest.y, z: nest.z });
      } else if (near <= 3) {
        nest.quiet = 0;
        if (nest.state === 'lurk' && (on || c.loudness >= MITE.triggerLoudness)) set('swarm');
      }
    },
    /** 鼬吃掉整巢。 */
    eaten() { for (const m of nest.mites) if (m.state !== 'dead') { m.hp = 0; enter(m, 'dead'); } set('empty'); },
    step(dt) {
      nest.t += dt; nest.quiet += dt; nest.cool -= dt;
      for (const m of nest.mites) { remember(m); m.t += dt; m.hurt = Math.max(0, m.hurt - dt); if (m.state === 'dead') m.deadFor += dt; }
      if (nest.state === 'empty') {
        if (nest.t >= MITE.respawn && dist(env.player, nest) > 30) populate();
        return;
      }
      if (nest.mites.every(m => m.state === 'dead')) return set('empty');
      if (nest.state === 'stir') { if (nest.t >= MITE.reaction) { nest.quiet = 0; nest.beat = 0; nest.cool = 0; set('swarm'); } return; }
      if (!nest.out()) return;
      const alive = nest.mites.filter(m => m.state !== 'dead'), d = nest.state === 'telegraph' ? 0 : follow(dt);
      for (const m of alive) scurry(m, dt);
      if (nest.state === 'swarm') {
        nest.swarmed = nest.t;
        nest.beat += dt * MITE.chirpsPerSecond;
        if (nest.beat >= 1) {
          nest.beat -= 1;
          const m = alive[Math.floor(rng() * alive.length)];
          env.chirp({ actor: 'mite', actorId: m.id, x: m.x, z: m.z, loudness: LOUDNESS.mite });
        }
        if (nest.t >= MITE.swarm) set('lurk');
      } else if (nest.state === 'telegraph') {
        if (nest.t >= MITE.bite.telegraph) bite();
        return;
      } else if (nest.quiet >= MITE.quiet) {
        // 走回巢板才鑽下去
        nest.center = { x: nest.x, z: nest.z };
        if (alive.every(m => dist(m, nest) < 1.3)) { for (const m of alive) { m.x = nest.x; m.z = nest.z; m.y = nest.y; } nest.center = { x: nest.x, z: nest.z }; set('hidden'); }
        return;
      }
      if (d < 0.7 && nest.cool <= 0 && nest.state !== 'hidden') {
        if (nest.state === 'lurk') nest.swarmed = MITE.swarm;
        set('telegraph');
        env.emit({ type: 'creature-telegraph', id: nest.id, kind: 'mite', moveId: MITE.bite.id, x: nest.center.x, y: nest.y, z: nest.center.z, seconds: MITE.bite.telegraph });
      }
    },
    reset: populate,
  });
}
