// ai_assisted: true · ai_role: 玩家戰鬥純邏輯，數值取自 floors/floor-088/design-spec.yaml · human_curator: "@iotya" · human_reviewed: false
// 不碰 DOM、不讀時鐘。內部以 1/60 秒固定步推進，所以同樣的輸入不論怎麼切 dt，事件都相同。
// input.moveX／moveZ 是世界座標（Three x、z）的移動意圖；側步往這個方向，沒有輸入就往背後退。
// 側步的位移由呼叫端執行：view().dash = { vx, vz }（公尺／秒），沒有側步時為 null。
import { bearing, forwardOf } from './hit.js';

export const STEP = 1 / 60;
const RAD = Math.PI / 180;

export const PLAYER = Object.freeze({
  hpMax: 21582,
  slash: Object.freeze({
    damage: Object.freeze([1250, 1250, 1700]), interval: 0.42, hitAt: 0.17, chainGrace: 0.35,
    shape: Object.freeze({ kind: 'arc', angle: 120, radius: 2.6 })
  }),
  skill: Object.freeze({
    id: 'skill-f088-grain-triple', preMotion: 0.25, post: 0.65, cooldown: 4.0,
    hits: Object.freeze([{ at: 0.30, damage: 1500 }, { at: 0.48, damage: 1500 }, { at: 0.72, damage: 2400 }].map(Object.freeze)),
    shape: Object.freeze({ kind: 'arc', angle: 100, radius: 2.9 })
  }),
  guard: Object.freeze({ reduction: 0.70, parryWindow: 0.18, arc: 150, knockMult: 0.15, rearm: 0.35 }),
  sidestep: Object.freeze({ distance: 3.5, duration: 0.35, invulnerable: 0.20, cooldown: 0.9 }),
  potion: Object.freeze({ count: 5, healPct: 30, over: 6.0, drink: 0.6 }),
  crystal: Object.freeze({ count: 1, healPct: 100, use: 0.5 }),
  hurt: 0.35, knockdown: 1.0, wakeInvulnerable: 0.6, reviveInvulnerable: 1.5, buffer: 0.25
});

const BUTTONS = ['attack', 'skill', 'sidestep', 'potion', 'crystal'];
const SPEED = { idle: 1, slash: 0.45, skill: 0.15, guard: 0.4, sidestep: 0, drink: 0.5, crystal: 0.5, hurt: 0.3, down: 0, dead: 0 };

export function createPlayerCombat({ hpMax = PLAYER.hpMax } = {}) {
  let acc = 0, tick = 0, queue = [];
  let hp = hpMax, potions = PLAYER.potion.count, crystals = PLAYER.crystal.count;
  let state = 'idle', stateT = 0, dur = 0, chain = 0, chainLeft = 0, fired = 0, attackId = 0;
  let guardT = 0, guardOff = 1, guardWas = false, canParry = false;
  let skillCd = 0, stepCd = 0, invuln = 0, regenLeft = 0, regenRate = 0;
  let dash = null, wake = false;
  const slows = [];
  const pressed = Object.fromEntries(BUTTONS.map(b => [b, 0]));
  let input = { guard: false, moveX: 0, moveZ: 0, yaw: 0, pos: { x: 0, y: 0, z: 0 } };

  const emit = (type, extra = {}) => queue.push({ type, x: input.pos.x, y: input.pos.y, z: input.pos.z, ...extra });
  const enter = (name, seconds = Infinity) => { state = name; stateT = 0; dur = seconds; fired = 0; dash = null; };
  const take = b => { if (pressed[b] <= 0) return false; pressed[b] = 0; return true; };

  const strike = (damage, shape, extra) => emit('player-hitbox', {
    shape, pos: { ...input.pos }, yaw: input.yaw, damage, damageType: 'slash', attackId: ++attackId, ...extra
  });

  function startSlash() {
    chain = chainLeft > 0 && chain < 3 ? chain + 1 : 1;
    chainLeft = 0;
    enter('slash', PLAYER.slash.interval);
    emit('player-swing', { n: chain });
  }

  function startSidestep() {
    let { moveX: x, moveZ: z } = input;
    const len = Math.hypot(x, z);
    if (len < 0.1) { const f = forwardOf(input.yaw); x = -f.x; z = -f.z; } else { x /= len; z /= len; }
    const s = PLAYER.sidestep;
    enter('sidestep', s.duration);
    dash = { vx: x * s.distance / s.duration, vz: z * s.distance / s.duration };
    stepCd = s.cooldown;
    invuln = Math.max(invuln, s.invulnerable);
    chainLeft = 0;
    emit('player-sidestep');
  }

  // 從可取消的狀態挑下一個動作；側步優先，其次是道具、劍技、輕斬。
  function pickAction() {
    if (stepCd <= 0 && take('sidestep')) return startSidestep();
    if (crystals > 0 && hp < hpMax && take('crystal')) return enter('crystal', PLAYER.crystal.use);
    if (potions > 0 && regenLeft <= 0 && hp < hpMax && take('potion')) return enter('drink', PLAYER.potion.drink);
    if (skillCd <= 0 && take('skill')) {
      const k = PLAYER.skill;
      enter('skill', k.hits.at(-1).at + k.post);
      skillCd = k.cooldown;
      return emit('player-skill', { id: k.id });
    }
    if (take('attack')) return startSlash();
    if (input.guard) { if (state !== 'guard') enter('guard'); } else if (state === 'guard') enter('idle');
  }

  function advance() {
    const h = STEP;
    tick++;
    stateT += h;
    for (const b of BUTTONS) pressed[b] = Math.max(0, pressed[b] - h);
    skillCd = Math.max(0, skillCd - h); stepCd = Math.max(0, stepCd - h);
    invuln = Math.max(0, invuln - h); chainLeft = Math.max(0, chainLeft - h);
    for (let i = slows.length; i--;) if ((slows[i].left -= h) <= 0) slows.splice(i, 1);
    if (input.guard) {
      if (!guardWas) { canParry = guardOff >= PLAYER.guard.rearm; guardT = 0; } else guardT += h;
      guardOff = 0;
    } else guardOff += h;
    guardWas = input.guard;
    if (state === 'dead') return;
    if (regenLeft > 0) {
      hp = Math.min(hpMax, hp + regenRate * Math.min(h, regenLeft));
      regenLeft = Math.max(0, regenLeft - h);
    }

    const done = stateT >= dur - 1e-9;
    if (state === 'slash') {
      if (!fired && stateT >= PLAYER.slash.hitAt - 1e-9) {
        fired = 1;
        strike(PLAYER.slash.damage[chain - 1], PLAYER.slash.shape, { move: 'slash', n: chain, last: chain === 3 });
      }
      // 命中之後可以用側步或格擋取消，貪刀的代價才會是「慢一拍」而不是「動不了」。
      if (fired && stepCd <= 0 && take('sidestep')) startSidestep();
      else if (fired && input.guard && !done) { enter('guard'); chainLeft = PLAYER.slash.chainGrace; }
      else if (done) { chainLeft = PLAYER.slash.chainGrace; enter('idle'); pickAction(); }
    } else if (state === 'skill') {
      const hits = PLAYER.skill.hits;
      while (fired < hits.length && stateT >= hits[fired].at - 1e-9) {
        const n = ++fired;
        strike(hits[n - 1].damage, PLAYER.skill.shape, { move: 'skill', n, last: n === hits.length });
      }
      if (done) enter('idle');
    } else if (state === 'drink') {
      if (done) {
        potions--;
        regenLeft = PLAYER.potion.over; regenRate = hpMax * PLAYER.potion.healPct / 100 / PLAYER.potion.over;
        emit('player-potion', { left: potions });
        enter('idle');
      }
    } else if (state === 'crystal') {
      if (done) { crystals--; hp = hpMax; emit('player-crystal', { left: crystals }); enter('idle'); }
    } else if (state === 'sidestep' || state === 'hurt' || state === 'down') {
      if (done) { if (state === 'down') invuln = Math.max(invuln, PLAYER.wakeInvulnerable); enter('idle'); }
    } else pickAction();
  }

  return {
    update(dt, next = {}) {
      input = { ...input, ...next, guard: Boolean(next.guard), pos: next.pos ? { ...next.pos } : input.pos };
      for (const b of BUTTONS) if (next[b]) pressed[b] = PLAYER.buffer;
      acc += dt;
      while (acc >= STEP - 1e-9) { acc -= STEP; advance(); }
      const out = queue;
      queue = [];
      return out;
    },

    // unavoidable：墜落等不看無敵與格擋的傷害。slow：{ mult, seconds, maxStacks }。
    receive({ damage = 0, guardable = false, parryable = false, knockback, knockdown, slow, fromPos, sourceId, moveId, unavoidable = false }) {
      if (state === 'dead') return { result: 'ignored', damage: 0 };
      const info = { sourceId, moveId };
      if (!unavoidable && invuln > 0) { emit('player-evade', info); return { result: 'evaded', damage: 0 }; }
      let result = 'hit', amount = damage;
      // 彈反只看 parryable 與彈反窗；過了窗，只有 guardable 的招式擋得下來
      if (!unavoidable && (guardable || parryable) && state === 'guard') {
        const facing = !fromPos || Math.abs(bearing(input.pos, input.yaw, fromPos)) <= PLAYER.guard.arc * RAD / 2;
        if (facing) {
          if (parryable && canParry && guardT <= PLAYER.guard.parryWindow + 1e-9) {
            invuln = Math.max(invuln, 0.25);
            emit('player-parry', info);
            return { result: 'parried', damage: 0 };
          }
          if (guardable) { result = 'guarded'; amount = damage * (1 - PLAYER.guard.reduction); }
        }
      }
      amount = Math.round(amount);
      hp = Math.max(0, hp - amount);
      if (result === 'guarded') emit('player-guard', { ...info, damage: amount });
      emit('player-hurt', { ...info, damage: amount, result });
      if (hp <= 0) { enter('dead'); regenLeft = 0; emit('player-dead', info); return { result, damage: amount }; }
      if (result === 'hit') {
        if (slow) {
          if (slows.length >= (slow.maxStacks ?? 1)) slows.shift();
          slows.push({ mult: slow.mult, left: slow.seconds });
        }
        if (knockdown) { enter('down', typeof knockdown === 'number' ? knockdown : PLAYER.knockdown); chainLeft = 0; }
        else if (state !== 'down' && (knockback || amount >= hpMax * 0.05)) { enter('hurt', PLAYER.hurt); chainLeft = 0; }
      }
      return { result, damage: amount };
    },

    heal(n) { if (state !== 'dead') hp = Math.min(hpMax, hp + Math.max(0, n)); },

    // 死後復活會補滿藥水與結晶；從破洞爬回來只給無敵。refill 可以強制指定。
    revive({ hp: to, refill = state === 'dead' } = {}) {
      const dead = state === 'dead';
      hp = Math.min(hpMax, Math.max(1, to ?? (dead ? hpMax : hp)));
      if (refill) { potions = PLAYER.potion.count; crystals = PLAYER.crystal.count; }
      if (dead) { regenLeft = 0; skillCd = 0; }
      slows.length = 0; chain = 0; chainLeft = 0;
      for (const b of BUTTONS) pressed[b] = 0;
      enter('idle');
      invuln = PLAYER.reviveInvulnerable;
    },

    view() {
      const slow = 1 - slows.reduce((m, s) => m * s.mult, 1);
      return {
        hp, hpMax, potions, crystal: crystals, state, stateT, chain, parryReady: state === 'guard' && canParry && guardT <= PLAYER.guard.parryWindow,
        slow, moveScale: SPEED[state] * (1 - slow), dash: state === 'sidestep' ? dash : null,
        invulnerable: invuln > 0, skillCooldown: skillCd, sidestepCooldown: stepCd, healing: regenLeft > 0, tick
      };
    }
  };
}
