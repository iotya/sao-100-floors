// ai_assisted: true · ai_role: 無畫面的整場模擬與策略腳本，只給測試與調數值用 · human_curator: "@iotya" · human_reviewed: false
// 這裡扮演 A 包主迴圈的角色：移動玩家、套用擊退、掉洞後 8 秒爬回來、死亡後回到階段開頭。
import { ARENA, createArena } from '../arena.js';
import { createTwinGuardians } from '../twin-guardians.js';
import { PLAYER, createPlayerCombat } from '../../combat/player-combat.js';
import { bearing, forwardOf, hitTest, turnToward, yawTo } from '../../combat/hit.js';
import { BOSS, MOVES } from '../moves.js';

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RUN = 4.8, DT = 1 / 60, RAD = Math.PI / 180;
const len = (x, z) => Math.hypot(x, z);

export function createSim({ seed = 1, policy, onEvent, onTick, retryAfter = 3 }) {
  const arena = createArena({ rng: seeded(seed) }), twins = createTwinGuardians({ arena, rng: seeded(seed + 1) }), combat = createPlayerCombat({});
  const me = { x: 46, y: 42, z: -624, yaw: -Math.PI / 2 };
  const stats = { seconds: 0, deaths: 0, falls: 0, taken: 0, dealt: 0, weak: 0, blocked: 0, potions: 0, results: {}, deathsBy: {}, phaseAt: { 1: 0 }, strikes: {} };
  const memory = [];
  let slide = null, climb = null, dead = 0;

  function handle(e) {
    onEvent?.(e, api);
    if (e.type === 'player-hitbox') {
      for (const h of twins.applyPlayerHit(e)) { stats.dealt += h.damage; if (h.weak) stats.weak += h.damage; if (h.blocked) stats.blocked++; }
    } else if (e.type === 'player-moved') slide = { from: e.from, to: { x: e.x, z: e.z }, t: 0, T: e.seconds };
    else if (e.type === 'player-fell') { stats.falls++; if (e.how === 'hole') climb = { left: e.returnIn, to: e.returnTo }; }
    else if (e.type === 'player-dead') { stats.deaths++; stats.deathsBy[e.moveId] = (stats.deathsBy[e.moveId] ?? 0) + 1; dead = retryAfter; }
    else if (e.type === 'player-hurt') { stats.taken += e.damage; const k = `${e.moveId}:${e.result}`; stats.results[k] = (stats.results[k] ?? 0) + 1; }
    else if (e.type === 'player-potion') stats.potions++;
    else if (e.type === 'boss-phase' && !e.reset) stats.phaseAt[e.n] = stats.seconds;
    else if (e.type === 'boss-strike') stats.strikes[e.moveId] = (stats.strikes[e.moveId] ?? 0) + 1;
  }

  const api = {
    arena, twins, combat, me, stats, memory,
    tick() {
      stats.seconds += DT;
      const v = combat.view(), alive = v.state !== 'dead';
      let input = {};
      memory.push(twins.view());
      if (memory.length > 40) memory.shift();
      if (dead > 0 && (dead -= DT) <= 0) {
        combat.revive({}); twins.resetToPhase(twins.view().phase);
        Object.assign(me, { x: 46, z: -624 }); slide = climb = null; memory.length = 0; memory.push(twins.view());
      } else if (climb) {
        if ((climb.left -= DT) <= 0) { Object.assign(me, climb.to); climb = null; combat.revive({}); }
      } else if (slide) {
        slide.t += DT;
        const k = Math.min(1, slide.t / slide.T), e = 1 - (1 - k) ** 2;
        me.x = slide.from.x + (slide.to.x - slide.from.x) * e; me.z = slide.from.z + (slide.to.z - slide.from.z) * e;
        if (k >= 1) slide = null;
        input = policy.sliding?.(api) ?? {};
      } else if (alive) {
        input = policy.act(api) ?? {};
        if (input.yaw !== undefined) me.yaw = turnToward(me.yaw, input.yaw, 540 * RAD * DT);
        let vx = (input.moveX ?? 0) * RUN * v.moveScale, vz = (input.moveZ ?? 0) * RUN * v.moveScale;
        if (v.dash) { vx = v.dash.vx; vz = v.dash.vz; }
        const to = { x: me.x + vx * DT, z: me.z + vz * DT };
        for (const b of twins.bodies()) {
          const dx = to.x - b.x, dz = to.z - b.z, d = len(dx, dz), min = b.radius + 0.35;
          if (d < min && d > 1e-6) { to.x = b.x + dx / d * min; to.z = b.z + dz / d * min; }
        }
        const p = arena.clampMove(me, to);
        me.x = p.x; me.z = p.z;
      }
      me.y = arena.surfaceAt(me.x, me.z)?.y ?? 42;
      for (const e of combat.update(DT, { ...input, yaw: me.yaw, pos: { x: me.x, y: me.y, z: me.z } })) handle(e);
      for (const e of twins.update(DT, { player: { ...me, alive: combat.view().state !== 'dead' && !climb }, combat })) handle(e);
      onTick?.(api);
    },
    run(maxSeconds) {
      twins.start();
      while (stats.seconds < maxSeconds && !twins.view().defeated) api.tick();
      return { ...stats, won: twins.view().defeated, broken: arena.brokenFraction(), gaps: arena.railingGaps().length };
    }
  };
  return api;
}

// 格子上的最短路：避開破洞，傳回下一步的方向。
function pathDir(arena, me, to) {
  const start = arena.cellAt(me.x, me.z), goal = arena.cellAt(to.x, to.z) ?? start;
  const straight = () => { const d = len(to.x - me.x, to.z - me.z) || 1; return { x: (to.x - me.x) / d, z: (to.z - me.z) / d }; };
  const clear = () => { for (let k = 0.1; k <= 1; k += 0.1) if (arena.cellAt(me.x + (to.x - me.x) * k, me.z + (to.z - me.z) * k)?.broken) return false; return true; };
  if (!start || start === goal || clear()) return straight();
  const prev = new Map([[start.id, null]]), queue = [start];
  let best = start, bestD = Infinity;
  while (queue.length) {
    const c = queue.shift(), d = len(c.x - to.x, c.z - to.z);
    if (d < bestD) { bestD = d; best = c; }
    if (c === goal) break;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = arena.cellAt(c.x + dx * 1.6, c.z + dz * 1.6);
      if (n && !n.broken && !prev.has(n.id)) { prev.set(n.id, c); queue.push(n); }
    }
  }
  let c = best;
  while (prev.get(c.id) && prev.get(c.id) !== start) c = prev.get(c.id);
  if (c === start) return straight();
  const off = len(start.x - me.x, start.z - me.z), aim = off > 0.75 && len(c.x - me.x, c.z - me.z) > 1.7 ? start : c;
  const d = len(aim.x - me.x, aim.z - me.z) || 1;
  return { x: (aim.x - me.x) / d, z: (aim.z - me.z) / d };
}

const threatHits = (t, p, pad = 0.6) => hitTest(t.shape, t, t.yaw, { x: p.x, z: p.z, radius: pad });

// 看著腳下走：前面 0.7 m 是洞就偏開；側步會落在洞裡就不側步。
function watchStep(arena, me, input) {
  if (!input.moveX && !input.moveZ) return input;
  const n = len(input.moveX, input.moveZ), a0 = Math.atan2(input.moveZ, input.moveX);
  const bad = (a, far) => { for (let r = 0.2; r <= far; r += 0.25) if (arena.cellAt(me.x + Math.cos(a) * r, me.z + Math.sin(a) * r)?.broken) return true; return false; };
  if (input.sidestep && bad(a0, 3.7)) input.sidestep = false;
  if (!bad(a0, 0.7)) return input;
  for (const d of [30, -30, 60, -60, 90, -90, 125, -125, 180]) {
    const a = a0 + d * RAD;
    if (!bad(a, 0.7)) { input.moveX = Math.cos(a) * n; input.moveZ = Math.sin(a) * n; return input; }
  }
  input.moveX = input.moveZ = 0;
  return input;
}

// 照規則打：看下顎分開閉、輪流打兩尊、繞背打架勢、前搖先閃再打。
// reaction：慢幾個 1/60 秒才看到畫面；parry：選擇彈反的機率；greed：沒有空檔時還去砍的機率（每 1.5 秒擲一次）；
// confirm：看到空檔之後猶豫幾秒才上（交位剛結束時加倍再加 1 秒，因為要重新認下顎）。
export function rulesPolicy({ seed = 7, reaction = 18, parry = 0.35, greed = 0, confirm = 0.45 } = {}) {
  const rng = seeded(seed);
  let plan = null, side = 1, bait = 0, mood = 0, bold = false, sure = 0, lastTarget = null;

  const decide = ({ arena, combat, me, memory }) => {
      const v = memory[Math.max(0, memory.length - 1 - reaction)], live = memory.at(-1), c = combat.view(), input = { yaw: me.yaw };
      if ((mood -= DT) <= 0) { mood = 1.5; bold = rng() < greed; }
      const go = (to, scale = 1) => { const d = pathDir(arena, me, to); input.moveX = d.x * scale; input.moveZ = d.z * scale; };
      const danger = v.threats.find(t => threatHits(t, me)), of = id => live.guardians.find(g => g.id === id);

      if (danger) {
        const g = v.guardians.find(q => q.id === danger.id), M = MOVES[danger.moveId], key = `${g.id}:${danger.moveId}:${Math.round(v.time - g.moveT)}`;
        if (plan?.key !== key) plan = { key, parry: rng() < parry, left: rng() < 0.5 };
        const eta = M.telegraph - g.moveT - reaction * DT;                // 估計離出手還有幾秒
        const away = { x: me.x - danger.x, z: me.z - danger.z }, d = len(away.x, away.z) || 1, f = forwardOf(danger.yaw);
        const face = yawTo(danger.x - me.x, danger.z - me.z);
        // 要擋之前先看背後：會被推進洞裡或缺口，就先橫移到背後是實板的地方。
        const behind = () => M.knock && arena.slide(me, { x: away.x, z: away.z, dist: M.knock * PLAYER.guard.knockMult + 0.6 }).fell;
        const shift = () => { const s = plan.left ? 1 : -1; go({ x: me.x - away.z / d * s * 2, z: me.z + away.x / d * s * 2 }); };
        if (danger.moveId === 'stomp_break') {
          let best = null, bestS = -Infinity;
          for (let i = 0; i < 16; i++) {
            const a = i / 16 * Math.PI * 2, p = arena.clampMove(me, { x: me.x + Math.cos(a) * 3, z: me.z + Math.sin(a) * 3 });
            const s = len(p.x - danger.x, p.z - danger.z) - (arena.cellAt(p.x, p.z)?.broken ? 5 : 0);
            if (s > bestS) { bestS = s; best = p; }
          }
          go(best);
          if (eta < 0.3 && c.sidestepCooldown <= 0) input.sidestep = true;
          return input;
        }
        if (danger.moveId === 'twin_stomp' || danger.moveId === 'pillar_slam') {
          const s = Math.sign(away.x * -f.z + away.z * f.x) || 1;
          let p = { x: me.x - f.z * s * 3, z: me.z + f.x * s * 3 };
          const q = arena.clampMove(me, p);
          if (len(q.x - me.x, q.z - me.z) < 1.5) p = { x: me.x + f.z * s * 4.5, z: me.z - f.x * s * 4.5 };
          go(p);
          if (eta < 0.35 && c.sidestepCooldown <= 0) input.sidestep = true;
          return input;
        }
        if (danger.moveId === 'open_roar') {
          const b = bearing(danger, danger.yaw, me), out = (60 * RAD - Math.abs(b)) * d;
          if (out / RUN < eta) {
            const a = danger.yaw + Math.sign(b || 1) * 75 * RAD, w = forwardOf(a);
            go({ x: danger.x + w.x * Math.max(2.2, d * 0.9), z: danger.z + w.z * Math.max(2.2, d * 0.9) });
          } else if (eta > 0.15 && behind()) { input.yaw = face; shift(); }
          else { input.guard = eta < 0.5; input.yaw = face; if (!input.guard) go({ x: danger.x + f.x * 4, z: danger.z + f.z * 4 }); }
          return input;
        }
        if (danger.moveId === 'return_palm') {
          input.yaw = face;
          const strikeIn = eta;
          if (strikeIn < 0.12 && c.sidestepCooldown <= 0) { const s = plan.left ? 1 : -1; input.sidestep = true; input.moveX = -f.z * s; input.moveZ = f.x * s; }
          else if (c.sidestepCooldown > 0) input.guard = true;
          else { const s = plan.left ? 1 : -1; go({ x: me.x - f.z * s * 2, z: me.z + f.x * s * 2 }, 0.8); }
          return input;
        }
        // 橫臂掃與柱棍橫掃：看手臂掃到自己的時間，彈反手就晚一點按，否則早早舉著。
        const half = M.shape.angle / 2, k = (Math.max(-half, Math.min(half, bearing(danger, danger.yaw, me) / RAD)) + half) / M.shape.angle, hitIn = eta + k * M.active;
        input.yaw = face;
        if (hitIn > 0.15 && behind()) { shift(); return input; }
        input.guard = plan.parry && M.parryable ? hitIn < 0.13 : hitIn < 0.6;
        if (!input.guard && d > 2.4) go({ x: danger.x, z: danger.z }, 0.6);
        return input;
      }
      plan = null;

      if (c.hp < c.hpMax * 0.22 && c.crystal) input.crystal = true;
      else if (c.hp < c.hpMax * 0.55 && c.potions && !c.healing) input.potion = true;

      // 挑目標：鎖住的不打；落後的那尊優先；眼前有弱點就先打弱點。
      const seen = v.guardians, score = g => {
        if (g.locked && v.phase < 3) return -100;
        const left = (g.bars - 1) * BOSS.hpPerBar + g.hpInBar, mate = seen.find(q => q !== g), theirs = (mate.bars - 1) * BOSS.hpPerBar + mate.hpInBar;
        const near = len(g.pos.x - me.x, g.pos.z - me.z);
        return (left - theirs) / BOSS.hpPerBar * 9 - near * 0.5 + (g.vulnerable && near < 9 ? 12 : 0) + (g.move === 'pillar_slam' && g.stage === 'recover' ? 14 : 0);
      };
      const target = score(seen[0]) >= score(seen[1]) ? seen[0] : seen[1], g = of(target.id), near = len(g.pos.x - me.x, g.pos.z - me.z);
      const b = bearing(g.pos, g.yaw, me) / RAD, guarding = target.move === 'closed_guard' || (target.pose === 'closed' && near < 5.5);
      input.yaw = yawTo(g.pos.x - me.x, g.pos.z - me.z);
      const exhausted = v.sequence?.type === 'pull' && g.locked;
      if (exhausted || v.sequence?.type === 'exchange' && v.sequence.stage === 'spin') { const w = near < 6 ? -1 : 0; if (w) go({ x: me.x * 2 - g.pos.x, z: me.z * 2 - g.pos.z }); return input; }
      if (guarding && Math.abs(b) < 82) {
        // 繞背：沿著圓周走，不從正面穿過去。
        if (Math.abs(b) > 5) side = Math.sign(b);
        const a = g.yaw + (b + side * 40) * RAD, w = forwardOf(a), r = Math.max(2.4, Math.min(near, 3));
        go({ x: g.pos.x + w.x * r, z: g.pos.z + w.z * r });
        // 繞不過去就輕點一下，把返掌引出來。
        bait += DT;
        if (bait > 2.5 && target.move === 'closed_guard' && target.stage === 'hold' && near < 3.4) { input.attack = true; bait = 0; }
        return input;
      }
      bait = 0;
      // 空檔：收招、弱點、架勢的側背（走到這裡代表已經繞過去了）。沒有空檔就停在五公尺外等，偶爾貪刀。
      const gap = target.stage === 'recover' || target.move === 'closed_guard';
      if (!gap || lastTarget !== target.id) sure = 0;
      lastTarget = target.id;
      sure += DT;
      const fresh = v.phase === 2 && v.nextExchange > BOSS.exchange.every - 9;
      const opening = gap && sure >= (fresh ? confirm * 2 + 1 : confirm);
      if (!opening && !bold) {
        if (near > 5.6) go(g.pos);
        else if (near < 4.2) go({ x: me.x * 2 - g.pos.x, z: me.z * 2 - g.pos.z });
        return input;
      }
      if (near > 2.9) go(g.pos);
      if (near < 3.5 && c.state !== 'guard') {
        if (c.skillCooldown <= 0 && opening) input.skill = true; else input.attack = true;
      }
      return input;
  };
  return { act: api => watchStep(api.arena, api.me, decide(api)) };
}

// 站著亂砍：走到最近的一尊面前就一直砍，不看招、不閃、不擋、不喝藥。
export const mashPolicy = () => ({
  act({ me, twins, arena }) {
    const g = twins.view().guardians.filter(q => !q.locked).concat(twins.view().guardians).reduce((p, q) => (len(p.pos.x - me.x, p.pos.z - me.z) <= len(q.pos.x - me.x, q.pos.z - me.z) ? p : q));
    const near = len(g.pos.x - me.x, g.pos.z - me.z), input = { yaw: yawTo(g.pos.x - me.x, g.pos.z - me.z), attack: true, skill: true };
    if (near > 3) { const d = pathDir(arena, me, g.pos); input.moveX = d.x; input.moveZ = d.z; }
    return input;
  }
});

// 從任一塊沒破的板子出發，四方向走得到所有沒破的板子。
export function connected(arena) {
  const solid = arena.cells.filter(c => !c.broken), seen = new Set([solid[0].id]), queue = [solid[0]];
  while (queue.length) {
    const c = queue.pop();
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ix = c.ix + dx, iz = c.iz + dz;
      if (ix < 0 || iz < 0 || ix >= ARENA.n || iz >= ARENA.n) continue;
      const n = arena.cells[iz * ARENA.n + ix];
      if (!n.broken && !seen.has(n.id)) { seen.add(n.id); queue.push(n); }
    }
  }
  return seen.size === solid.length;
}
