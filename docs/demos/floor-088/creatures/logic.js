// ai_assisted: true · ai_role: 怪物行為、程式化模型與動作 · human_curator: "@iotya" · human_reviewed: false
// 三種怪物的總控：固定 1/60 秒推進、分派板鳴、結算玩家的攻擊。純邏輯，不碰 Three。
import { hitTest } from '../combat/hit.js';
import { createRng } from '../logic/rng.js';
import { MITE, WEASEL, OWL } from './config.js';
import { enter } from './body.js';
import { demoSpawns } from './spawns.js';
import { createNest } from './mite.js';
import { createPack } from './weasel.js';
import { createOwl } from './owl.js';

export const STEP = 1 / 60;
const DATA = { mite: MITE, weasel: WEASEL, owl: OWL };
const HURT_SECONDS = 0.3;

export function createCreatureLogic({ field, groundAt, moveCircle, acoustics, bell, rng, spawns = demoSpawns() }) {
  let acc = 0, events = [], combat = null;
  const last = { x: 0, y: 0, z: 0 };
  const env = {
    field, rng, spawns, fork: () => createRng(Math.floor(rng() * 2 ** 32)), now: 0, nests: [], packs: [], owl: null,
    player: { x: 1e6, y: 0, z: 1e6, onWood: false, still: true, alive: false },
    ground(x, z, fromY) {
      const g = groundAt?.(x, z, fromY);
      return g && g.kind !== 'none' ? g.y : field.plateAt(x, z)?.y ?? fromY;
    },
    standable: (x, z) => (groundAt ? groundAt(x, z, 0).kind !== 'none' : Boolean(field.plateAt(x, z))),
    move: (pos, delta, radius) => (moveCircle ? moveCircle(pos, delta, radius) : { x: pos.x + delta.x, y: pos.y, z: pos.z + delta.z }),
    masked: () => bell.view().masked,
    emit: e => events.push(e),
    chirp(step) {
      const c = acoustics.step(step);
      if (c) { events.push(c); dispatch(c); }
      return c;
    },
    /** 打中玩家。戰鬥模組回傳 hit／guarded／parried／evaded／ignored。 */
    strike: hit => (combat ? combat.receive({ guardable: false, parryable: false, ...hit }).result : 'hit'),
    hush: b => Boolean(env.owl?.hushes(b)),
  };
  env.nests = (spawns.nests ?? []).map(n => createNest(env, n));
  env.packs = (spawns.packs ?? []).map(p => createPack(env, p));
  if (spawns.ambush) env.packs.push(createPack(env, spawns.ambush));
  if (spawns.owl) env.owl = createOwl(env, spawns.owl);

  function dispatch(c) {
    for (const n of env.nests) n.hear(c);
    for (const p of env.packs) p.hear(c);
    env.owl?.hear(c);
  }

  function step() {
    env.now += STEP;
    for (const n of env.nests) n.step(STEP);
    env.owl?.step(STEP);
    for (const p of env.packs) p.step(STEP);
  }

  const targets = () => [
    ...env.nests.flatMap(n => (n.out() ? n.mites : [])),
    ...env.packs.flatMap(p => p.members.filter(m => m.state !== 'hide')),
    ...(env.owl?.reachable() ? [env.owl] : []),
  ].filter(b => b.state !== 'dead');

  function wound(b, damage, from) {
    const data = DATA[b.kind];
    b.hp = Math.max(0, b.hp - damage); b.hurt = HURT_SECONDS;
    const at = { id: b.id, kind: b.kind, x: b.x, y: b.y, z: b.z };
    if (b.hp > 0) events.push({ type: 'creature-hurt', ...at, damage, hp: b.hp, hpMax: b.hpMax });
    else {
      enter(b, 'dead'); b.deadFor = 0; b.speed = 0;
      const [low, high] = data.col;
      events.push({ type: 'creature-dead', ...at, damage, exp: data.exp, col: Math.round(low + env.rng() * (high - low)) });
      if (b.kind === 'weasel') env.owl?.hearScream(b.x, b.z);
    }
    if (b.kind === 'weasel') env.packs.find(p => p.members.includes(b)).provoke(from);
  }

  return {
    env,
    /**
     * player：{ x, y, z, yaw, onWood, still, alive? }。內部以固定步推進，玩家位置在兩幀之間線性內插，
     * 所以同樣的路線不論怎麼切 dt，結果只差一個固定步加一幀的取樣誤差。
     */
    update(dt, { player, combat: fight = null }) {
      combat = fight;
      const p = env.player, alive = player.alive ?? (fight ? fight.view().hp > 0 : true), jump = Math.hypot(player.x - last.x, player.z - last.z) > 3;
      const from = jump ? player : { ...last };
      acc += dt;
      const steps = Math.floor((acc + 1e-9) / STEP);
      Object.assign(p, { yaw: player.yaw, onWood: Boolean(player.onWood), still: Boolean(player.still), alive });
      for (let i = 1; i <= steps; i++) {
        const k = i / steps;
        p.x = from.x + (player.x - from.x) * k; p.y = from.y + (player.y - from.y) * k; p.z = from.z + (player.z - from.z) * k;
        acc -= STEP;
        step();
      }
      if (steps) Object.assign(last, { x: player.x, y: player.y, z: player.z });
      const out = events;
      events = [];
      return out;
    },
    /** 玩家、木片、鎚子的板鳴。怪物自己的板鳴在內部已經分派過，再送進來會被略過。 */
    onChirp(c) { if (c && c.actor !== 'mite' && c.actor !== 'weasel') dispatch(c); },
    applyPlayerHit(hitbox) {
      const hits = [], { pos } = hitbox;
      for (const b of targets()) {
        if (hitbox.attackId != null && b.hits.includes(hitbox.attackId)) continue;
        if (Math.abs(b.y - pos.y) > 2.2) continue;
        const radius = DATA[b.kind].hurtRadius ?? DATA[b.kind].radius;
        if (!hitTest(hitbox.shape, pos, hitbox.yaw, { x: b.x, z: b.z, radius })) continue;
        if (hitbox.attackId != null) { b.hits.push(hitbox.attackId); if (b.hits.length > 6) b.hits.shift(); }
        wound(b, hitbox.damage, pos);
        hits.push({ id: b.id, kind: b.kind, damage: hitbox.damage, killed: b.hp <= 0 });
      }
      return hits;
    },
    /** 兩個固定步之間的內插比例，畫面用。 */
    alpha: () => acc / STEP,
    view() {
      const one = (b, extra) => ({ id: b.id, kind: b.kind, state: b.state, x: b.x, y: b.y, z: b.z, yaw: b.yaw, speed: b.speed, hp: b.hp, hpMax: b.hpMax, ...extra });
      return [
        ...env.packs.flatMap(p => p.members.map(m => one(m, { group: p.id, mode: p.mode, locked: p.locked }))),
        ...(env.owl ? [one(env.owl, { group: 'owl' })] : []),
        ...env.nests.flatMap(n => n.mites.map(m => one(m, { group: n.id, mode: n.state }))),
      ];
    },
    reset() { for (const n of env.nests) n.reset(); for (const p of env.packs) p.reset(); env.owl?.reset(); acc = 0; events = []; },
  };
}
