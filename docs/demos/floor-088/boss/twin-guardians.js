// ai_assisted: true · ai_role: 雙仁王單人版的純邏輯 · human_curator: "@iotya" · human_reviewed: false
// 規則來源：floors/floor-088/boss.md、design-spec.yaml 的 boss_spec.solo_demo，以及 Demo 設計書 §6。
// 內部以 1/60 秒固定步推進；同樣的輸入不論 dt 怎麼切，事件序列都相同。不用 Math.random，不讀時鐘。
import { bearing, forwardOf, hitTest, turnToward, wrapAngle, yawTo } from '../combat/hit.js';
import { PLAYER, STEP } from '../combat/player-combat.js';
import { BOSS, MOVES } from './moves.js';
import { createGait } from './gait.js';
import { createSequences } from './sequences.js';

const RAD = Math.PI / 180, PLAYER_RADIUS = 0.35;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function createTwinGuardians({ arena, rng = () => 0.5 }) {
  const PHASE_HP = BOSS.hpPerBar * 2, ID = ['roarer', 'silent'];
  let now = 0, acc = 0, queue = [];
  let combat = null, player = { x: 0, y: 0, z: 0, yaw: 0, alive: false };
  let away = false, slideFall = null;
  const token = { owner: null, freeAt: 0 };

  const guardians = ID.map((id, index) => {
    const pos = { ...BOSS.start[index] }, yaw = Math.PI / 2;
    return {
      id, index, pos, yaw, vel: { x: 0, z: 0 }, spin: 0, role: index ? 'closed' : 'open', lost: 0, locked: false, enraged: false,
      act: 'idle', move: null, stage: null, t: 0, moveT: 0, lastStrike: 0, stanceReady: 0, wantPalm: false,
      struck: false, outcome: null, target: null, from: null, lunged: 0, side: 1, look: 0, steer: null, steerAt: 0, history: [],
      gait: createGait({ pos, yaw, lead: index ? 1 : -1, solid: (x, z) => arena.nearestSolid(x, z) })
    };
  });

  const S = {
    phase: 1, started: false, defeated: false, sharedHp: BOSS.hpPerBar, poles: false, seq: null,
    exchangeAt: 0, exchangeDue: false, twinAt: 0, balanceAt: 0
  };
  const other = g => guardians[1 - g.index];
  const emit = (type, at, extra = {}) => {
    const p = at.pos ?? at;
    queue.push({ type, x: p.x, y: p.y ?? arena.surfaceAt(p.x, p.z)?.y ?? arena.config.floorY, z: p.z, ...extra });
  };
  const bars = g => g.lost / BOSS.hpPerBar;
  const floorOf = () => PHASE_HP * Math.min(2, S.phase);
  const interval = g => BOSS.interval[S.phase] * (g.enraged ? BOSS.enrageInterval : 1);
  const present = () => player.alive && !away && !slideFall;

  function idle(g) { g.act = 'idle'; g.move = null; g.stage = null; g.t = g.moveT = 0; g.wantPalm = false; g.outcome = null; g.target = null; g.from = null; }

  // ── 打到玩家 ──
  function knock(dir, meters, cause) {
    const from = { x: player.x, y: player.y, z: player.z };
    const r = arena.slide(player, { ...dir, dist: meters });
    const seconds = clamp((r.travelled ?? meters) / 16, 0.15, 0.7);
    emit('player-moved', r.pos, { from, seconds, cause, fell: r.fell });
    player = { ...player, ...r.pos };
    if (r.fell) slideFall = { at: now + seconds, how: r.fell };
  }

  function fall(how) {
    slideFall = null; away = true;
    if (how === 'rim') {
      combat?.receive({ damage: Infinity, unavoidable: true, moveId: 'fall-rim' });
      return emit('player-fell', player, { how, damage: Infinity });
    }
    const damage = Math.round((combat?.view().hpMax ?? PLAYER.hpMax) * BOSS.fall.pct / 100);
    combat?.receive({ damage, unavoidable: true, moveId: 'fall-hole' });
    const out = arena.ladderFor(player.x, player.z);
    emit('player-fell', player, { how, damage, returnIn: BOSS.fall.climb, returnTo: out });
  }

  function hitPlayer(g, M) {
    if (g.struck || !present()) return;
    g.struck = true;
    const r = combat.receive({
      damage: M.damage, guardable: M.guardable, parryable: M.parryable, knockback: M.knock ? { dist: M.knock } : undefined,
      fromPos: { x: g.pos.x, z: g.pos.z }, sourceId: g.id, moveId: g.move
    });
    g.outcome = r.result;
    if (!M.knock || r.result === 'evaded' || r.result === 'ignored') return;
    const d = dist(player, g.from) || 1;
    knock({ x: (player.x - g.from.x) / d, z: (player.z - g.from.z) / d }, M.knock * (r.result === 'guarded' ? PLAYER.guard.knockMult : 1), g.move);
  }

  function crack(cells, at) { if (cells.length) emit('board-break', at, { cells: cells.map(c => ({ id: c.id, x: c.x, y: arena.surfaceAt(c.x, c.z).y, z: c.z })) }); }

  // ── 出招 ──
  // 等著交位時不再開新招；已經被引出來的返掌除外，不然架勢會永遠收不掉。
  const canStart = (due = S.exchangeDue) => token.owner === null && now >= token.freeAt - 1e-9 && !due && present();

  function startMove(g, id, extra = {}) {
    const M = MOVES[id];
    g.act = 'move'; g.move = id; g.stage = 'telegraph'; g.t = g.moveT = 0; g.struck = false; g.outcome = null; g.lunged = 0; g.wantPalm = false; g.target = null; g.from = null;
    g.history = [id, ...g.history].slice(0, 2);
    token.owner = id === 'twin_stomp' ? 'both' : g.id;
    if (id === 'stomp_break') {
      const b = clamp(bearing(g.pos, g.yaw, player), -40 * RAD, 40 * RAD), f = forwardOf(g.yaw + b);
      const reach = clamp(dist(player, g.pos), ...M.reach);
      aimFoot(g, { x: g.pos.x + f.x * reach, z: g.pos.z + f.z * reach }, b >= 0 ? -1 : 1, M);
    } else if (id === 'twin_stomp') {
      const o = other(g), d = dist(g.pos, o.pos) || 1, reach = Math.min(M.reach[0], d / 2 - 0.4);
      // 兩尊面對面，抬起同一側（畫面上靠內）的腳。
      aimFoot(g, { x: g.pos.x + (o.pos.x - g.pos.x) / d * reach, z: g.pos.z + (o.pos.z - g.pos.z) / d * reach }, g.index ? 1 : -1, M);
    }
    emit('boss-telegraph', g, { id: g.id, moveId: id, seconds: M.telegraph, tx: g.target?.x, tz: g.target?.z, ...extra });
  }

  function aimFoot(g, target, side, M) {
    g.target = { x: clamp(target.x, arena.config.x0 + 0.8, arena.config.x1 - 0.9), z: clamp(target.z, arena.config.z0 + 0.9, arena.config.z1 - 0.9) };
    g.side = side;
    g.gait.raise(side, g.target, M.telegraph);
  }

  // 判定的原點：出手那一刻站的地方。身體之後往前送，判定不跟著長。
  const anchor = g => g.from ?? { x: g.pos.x, z: g.pos.z, yaw: g.yaw };

  function strike(g, M) {
    g.lastStrike = now;
    g.from ??= { x: g.pos.x, z: g.pos.z, yaw: g.yaw };
    emit('boss-strike', g.target ?? g, { id: g.id, moveId: g.move, yaw: g.yaw });
    if (g.move === 'stomp_break') {
      if (hitTest(M.shape, g.target, 0, { ...player, radius: PLAYER_RADIUS })) hitPlayer(g, M);
      crack(arena.breakCircle(g.target.x, g.target.z, M.breakRadius), g.target);
    } else if (g.move === 'twin_stomp' && g.index === 0) {
      const a = g.from, b = other(g).from ?? other(g).pos;
      const yaw = yawTo(b.x - a.x, b.z - a.z);
      if (hitTest({ kind: 'line', length: dist(a, b), width: M.shape.width }, a, yaw, { ...player, radius: PLAYER_RADIUS })) hitPlayer(g, M);
      crack(arena.breakLine(a, b, M.shape.width), { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
    } else if (g.move === 'pillar_slam') {
      if (hitTest(M.shape, g.from, g.from.yaw, { ...player, radius: PLAYER_RADIUS })) hitPlayer(g, M);
      const f = forwardOf(g.from.yaw), at = m => ({ x: g.from.x + f.x * m, z: g.from.z + f.z * m });
      crack(arena.breakLine(at(3), at(M.shape.length), M.shape.width), at(8));
    } else if (!M.swing && g.move !== 'twin_stomp') {
      if (hitTest(M.shape, g.from, g.from.yaw, { ...player, radius: PLAYER_RADIUS })) hitPlayer(g, M);
    }
  }

  // 橫掃：手臂（或棍）從右往左經過，掃到誰的方位才判定誰，所以彈反與側步要看手臂，不是看倒數。
  function sweepTick(g, M, before, after) {
    const half = M.shape.angle / 2, a0 = -half + M.shape.angle * before, a1 = -half + M.shape.angle * after;
    const target = { ...player, radius: PLAYER_RADIUS };
    if (hitTest(M.shape, g.from, g.from.yaw, target)) {
      const b = clamp(bearing(g.from, g.from.yaw, player) / RAD, -half, half);
      if (b <= a1 + 1e-6) hitPlayer(g, M);
    }
    if (g.move !== 'pillar_sweep') return;
    const slice = { x: g.from.x, z: g.from.z, yaw: g.from.yaw + (a0 + a1) / 2 * RAD, angle: a1 - a0 + 4, radius: M.shape.radius, safeInner: M.shape.safeInner };
    const cut = arena.breakRailing(slice);
    if (cut.length) emit('rail-break', { x: (cut[0].a.x + cut[0].b.x) / 2, z: (cut[0].a.z + cut[0].b.z) / 2 }, { segments: cut.map(s => ({ id: s.id, side: s.side, a: { ...s.a }, b: { ...s.b } })) });
  }

  function lunge(g, M) {
    if (!M.lunge) return;
    const from = M.telegraph - 0.22, k = clamp((g.moveT - from) / 0.34, 0, 1), want = M.lunge * (g.target && g.move === 'stomp_break' ? clamp(dist(g.target, g.from ?? g.pos) - 1.2, 0.2, 1) : 1) * k * k * (3 - 2 * k);
    if (g.lunged >= want) return;
    const f = g.target ? forwardOf(yawTo(g.target.x - g.pos.x, g.target.z - g.pos.z)) : forwardOf(g.yaw), s = want - g.lunged;
    g.lunged = want;
    g.pos.x += f.x * s; g.pos.z += f.z * s;
  }

  function moveTick(g) {
    const M = MOVES[g.move];
    g.t += STEP; g.moveT += STEP;
    if (g.stage === 'telegraph') {
      if (g.move === 'twin_stomp') g.yaw = turnToward(g.yaw, yawTo(other(g).pos.x - g.pos.x, other(g).pos.z - g.pos.z), 95 * RAD * STEP);
      else if (g.t <= M.lock) g.yaw = turnToward(g.yaw, yawTo(player.x - g.pos.x, player.z - g.pos.z), BOSS.turnRate * RAD * STEP);
      if (g.t < M.telegraph - 1e-9) {
        if (g.t >= M.telegraph - 0.22) { g.from ??= { x: g.pos.x, z: g.pos.z, yaw: g.yaw }; lunge(g, M); }
        return;
      }
      g.stage = 'active'; g.t = 0;
      strike(g, M);
      return;
    }
    lunge(g, M);
    if (g.stage === 'active') {
      if (M.swing) sweepTick(g, M, clamp((g.t - STEP) / M.active, 0, 1), clamp(g.t / M.active, 0, 1));
      if (g.t < M.active - 1e-9) return;
      g.stage = 'recover'; g.t = 0;
      if (g.move !== 'twin_stomp' || g.index === 1) { token.owner = null; token.freeAt = now + BOSS.tokenGap[S.phase]; }
      return;
    }
    const long = g.move !== 'return_palm' || g.outcome === null || g.outcome === 'parried' || g.outcome === 'evaded';
    if (g.t < (long ? M.recover : M.recoverHit) - 1e-9) return;
    if (g.move === 'return_palm') g.stanceReady = now + BOSS.stance.cooldown;
    idle(g);
  }

  function stanceTick(g) {
    g.t += STEP; g.moveT += STEP;
    g.yaw = turnToward(g.yaw, yawTo(player.x - g.pos.x, player.z - g.pos.z), BOSS.stance.turn * RAD * STEP);
    if (g.stage === 'raise') { if (g.t >= BOSS.stance.raise - 1e-9) { g.stage = 'hold'; g.t = 0; } return; }
    if (g.wantPalm && !present()) g.wantPalm = false;
    if (g.wantPalm) { if (canStart(false)) startMove(g, 'return_palm'); return; }
    if (g.t >= BOSS.stance.hold - 1e-9) { g.stanceReady = now + BOSS.stance.cooldown; idle(g); }
  }

  // ── 站位 ──
  // 每 0.25 秒從 16 個方向裡挑一個最好的站位：保持距離、離開另一尊、不貼邊。
  function steer(g, [near, far], speed) {
    if (now >= g.steerAt) {
      g.steerAt = now + 0.25;
      const A = arena.config, o = other(g);
      const cost = (x, z) => {
        const d = Math.hypot(x - player.x, z - player.z), e = Math.min(x - A.x0, A.x1 - x, z - A.z0, A.z1 - z);
        return Math.max(0, near - d) * 1.2 + Math.max(0, d - far) + Math.max(0, 5.5 - Math.hypot(x - o.pos.x, z - o.pos.z)) * 1.5 + Math.max(0, 5 - e) * 1.4;
      };
      let best = null, bestCost = cost(g.pos.x, g.pos.z) - 0.35;
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
        const keep = g.steer ? (g.steer.x * dx + g.steer.z * dz) * 0.15 : 0, c = cost(g.pos.x + dx * 1.5, g.pos.z + dz * 1.5) - keep;
        if (c < bestCost) { bestCost = c; best = { x: dx, z: dz }; }
      }
      g.steer = best;
    }
    if (g.steer) walk(g, g.steer, speed);
  }

  function walk(g, dir, speed) {
    const A = arena.config, k = Math.min(1, 4 * STEP);
    g.vel.x += (dir.x * speed - g.vel.x) * k; g.vel.z += (dir.z * speed - g.vel.z) * k;
    g.moving = true;
    g.pos.x = clamp(g.pos.x + g.vel.x * STEP, A.x0 + 2.4, A.x1 - 1.8);
    g.pos.z = clamp(g.pos.z + g.vel.z * STEP, A.z0 + 2.4, A.z1 - 2.4);
  }

  function choose(g) {
    const d = dist(g.pos, player), b = Math.abs(bearing(g.pos, g.yaw, player)) / RAD;
    const options = [];
    if (S.phase === 3) {
      if (d < 11 && b < 60) options.push(['pillar_sweep', d < 3 ? 0.2 : 0.45]);
      if (d < 13 && b < 22) options.push(['pillar_slam', 0.55]);
    } else if (g.role === 'open') {
      if (d < 6.6 && b < 60) options.push(['arm_sweep', 0.5]);
      if (d < 20 && b < 35) options.push(['open_roar', d < 6.6 ? 0.3 : 0.9]);
      if (d < 5.2 && b < 60) options.push(['stomp_break', 0.25]);
    } else if (d < 5.2 && b < 60) options.push(['stomp_break', 1]);
    // 同一招最多連用兩次，還有別的招可選的時候才擋。
    const fresh = options.filter(([id]) => !(g.history[0] === id && g.history[1] === id));
    const list = fresh.length ? fresh : options, sum = list.reduce((s, [, w]) => s + w, 0);
    let r = rng() * sum;
    for (const [id, w] of list) if ((r -= w) <= 0) return id;
    return list.at(-1)?.[0] ?? null;
  }

  function tryTwinStomp() {
    if (S.phase !== 2 || now - S.twinAt < 14 || !canStart() || guardians.some(g => g.act !== 'idle' || now - g.lastStrike < interval(g))) return false;
    const [a, b] = guardians, d = dist(a.pos, b.pos);
    if (d < 5 || d > 18) return false;
    S.twinAt = now;
    if (rng() > 0.5) return false;
    for (const g of guardians) startMove(g, 'twin_stomp');
    return true;
  }

  function think() {
    if (!tryTwinStomp()) {
      for (const g of [...guardians].sort((p, q) => p.lastStrike - q.lastStrike || p.index - q.index)) {
        if (g.act !== 'idle') continue;
        const d = dist(g.pos, player), b = Math.abs(bearing(g.pos, g.yaw, player)) / RAD;
        if (S.phase < 3 && g.role === 'closed' && present() && !S.exchangeDue && now >= g.stanceReady && d < BOSS.keep.closed && b < 40) {
          g.act = 'stance'; g.move = 'closed_guard'; g.stage = 'raise'; g.t = g.moveT = 0;
          emit('boss-telegraph', g, { id: g.id, moveId: 'closed_guard', seconds: BOSS.stance.raise });
          continue;
        }
        if (!canStart() || other(g).wantPalm || now - g.lastStrike < interval(g) - 1e-9) continue;
        const id = choose(g);
        if (id) startMove(g, id);
      }
    }
    for (const g of guardians) {
      if (g.act === 'move') moveTick(g);
      else if (g.act === 'stance') stanceTick(g);
      else {
        g.yaw = turnToward(g.yaw, yawTo(player.x - g.pos.x, player.z - g.pos.z), BOSS.turnRate * RAD * STEP);
        steer(g, S.phase === 3 ? BOSS.keep.pole : g.role === 'open' ? BOSS.keep.open : [2.8, 4.2], BOSS.walkSpeed);
      }
    }
  }

  // ── 均衡、鎖階、轉階 ──
  function rules() {
    if (S.phase > 2) {
      for (const g of guardians) { g.locked = S.seq?.type === 'pull' && S.sharedHp <= BOSS.hpPerBar * (1 - BOSS.pull.damageCap); if (g.enraged) { g.enraged = false; emit('boss-enrage', g, { id: g.id, on: false }); } }
      if (S.sharedHp <= 0 && !S.defeated) { S.defeated = true; token.owner = null; for (const g of guardians) idle(g); S.seq = { type: 'defeat', t: 0 }; emit('boss-defeated', arena.config.center); }
      return;
    }
    const floor = floorOf(), done = guardians.map(g => g.lost >= floor);
    for (const g of guardians) {
      const lock = done[g.index];
      if (lock !== g.locked) { g.locked = lock; if (lock && !done[1 - g.index]) emit('boss-lock', g, { id: g.id }); }
      const mad = !lock && bars(other(g)) - bars(g) > BOSS.enrageOver + 1e-9;
      if (mad !== g.enraged) { g.enraged = mad; emit('boss-enrage', g, { id: g.id, on: mad }); }
    }
    if (!done[0] || !done[1]) return;
    token.owner = null; token.freeAt = now + 1;
    for (const g of guardians) idle(g);
    S.phase++;
    emit('boss-phase', arena.config.center, { n: S.phase });
    if (S.phase === 2) sequences.exchange({ first: true }); else sequences.pull();
  }

  const sequences = createSequences({ S, guardians, arena, rng, emit, walk, idle, token, knock, player: () => player, now: () => now });

  function tick() {
    now += STEP;
    if (slideFall && now >= slideFall.at) fall(slideFall.how);
    const under = arena.surfaceAt(player.x, player.z);
    if (away) { if (player.alive && under && !under.broken) away = false; } else if (S.started && player.alive && under?.broken && !slideFall) fall('hole');
    if (!S.started) { for (const g of guardians) gaitTick(g); return; }

    for (const g of guardians) { g.moving = false; g.prev = { x: g.pos.x, z: g.pos.z, yaw: g.yaw }; }
    if (!S.seq && S.phase === 2 && !S.exchangeDue && now - S.exchangeAt >= BOSS.exchange.every) S.exchangeDue = true;
    if (S.exchangeDue && !S.seq && guardians.every(g => g.act === 'idle')) { S.exchangeDue = false; sequences.exchange({}); }
    if (S.seq) sequences.tick(); else think();
    for (const g of guardians) {
      if (!g.moving) { g.vel.x *= 0.8; g.vel.z *= 0.8; }
      const b = bearing(g.pos, g.yaw, player);
      g.look += (clamp(player.alive ? b : 0, -70 * RAD, 70 * RAD) - g.look) * Math.min(1, 5 * STEP);
      gaitTick(g);
    }
    if (!S.defeated) rules();
  }

  function gaitTick(g) {
    const p = g.prev ?? { ...g.pos, yaw: g.yaw };
    const v = { x: (g.pos.x - p.x) / STEP, z: (g.pos.z - p.z) / STEP };
    // 前搖站定；最後 0.22 秒身體往前送，腳要跟著跨出去。
    const planted = g.act === 'move' && g.stage === 'telegraph' && g.t < MOVES[g.move].telegraph - 0.22;
    for (const f of g.gait.step(STEP, g.pos, g.yaw, v, g.moving || S.seq ? wrapAngle(g.yaw - p.yaw) / STEP : 0, planted)) {
      emit('boss-step', f, { id: g.id, side: f.side });
    }
  }

  // ── 對外 ──
  function reset(n) {
    token.owner = null; token.freeAt = now + 1.5;
    away = false; slideFall = null;
    Object.assign(S, { phase: n, started: true, defeated: false, sharedHp: BOSS.hpPerBar, poles: n === 3, seq: null, exchangeAt: now, exchangeDue: false, twinAt: now });
    for (const g of guardians) {
      idle(g);
      Object.assign(g, { lost: PHASE_HP * (n - 1), locked: n === 3, enraged: false, yaw: Math.PI / 2, role: n === 3 || g.index ? 'closed' : 'open', kneel: false, stanceReady: now + 1.5, lastStrike: now - BOSS.interval[n] + 2.5 + g.index * 1.5, history: [], look: 0, steer: null });
      g.pos.x = n === 2 ? arena.config.center.x : BOSS.start[g.index].x;
      g.pos.z = n === 2 ? arena.config.center.z + (g.index ? 3 : -3) : BOSS.start[g.index].z;
      g.vel.x = g.vel.z = 0;
      g.gait.setStance({ lead: g.index ? 1 : -1 });
      g.gait.reset(g.pos, g.yaw);
    }
    arena.setSealed(true);
    arena.setTilt(n === 3 ? arena.config.tiltDeg : 0);
    emit('boss-phase', arena.config.center, { n, reset: true });
    if (n === 3) emit('boss-tilt', arena.config.center, { deg: arena.config.tiltDeg, seconds: 0 });
    if (n === 2) sequences.exchange({ first: true });
  }

  const threatOf = g => {
    if (g.act !== 'move' || g.stage === 'recover') return null;
    const M = MOVES[g.move], a = anchor(g), base = { id: g.id, moveId: g.move, stage: g.stage, progress: g.stage === 'active' ? 1 : g.t / M.telegraph };
    if (g.move === 'stomp_break') return { ...base, shape: M.shape, core: M.breakRadius, x: g.target.x, z: g.target.z, yaw: 0 };
    if (g.move === 'twin_stomp') {
      if (g.index) return null;
      const o = other(g);
      return { ...base, shape: { kind: 'line', length: dist(g.pos, o.pos), width: M.shape.width }, x: g.pos.x, z: g.pos.z, yaw: yawTo(o.pos.x - g.pos.x, o.pos.z - g.pos.z) };
    }
    return { ...base, shape: M.shape, x: a.x, z: a.z, yaw: a.yaw };
  };

  return {
    start() {
      if (S.started) return;
      S.started = true;
      arena.setSealed(true);
      sequences.intro();
    },
    update(dt, input = {}) {
      if (input.combat) combat = input.combat;
      if (input.player) player = { ...player, ...input.player, alive: input.player.alive !== false };
      acc += dt;
      while (acc >= STEP - 1e-9) { acc -= STEP; tick(); }
      const out = queue;
      queue = [];
      return out;
    },
    // hitbox：player-hitbox 事件。回傳每一尊實際掉的血；blocked 是打在閉口架正面，locked 是鎖階中。
    applyPlayerHit(hitbox) {
      const hits = [];
      if (!S.started || S.defeated || S.seq?.type === 'intro') return hits;
      for (const g of guardians) {
        if (!hitTest(hitbox.shape, hitbox.pos, hitbox.yaw, { x: g.pos.x, z: g.pos.z, radius: BOSS.bodyRadius })) continue;
        const b = Math.abs(bearing(g.pos, g.yaw, hitbox.pos)) / RAD, W = BOSS.weak;
        const hit = { id: g.id, damage: 0, weak: false };
        hits.push(hit);
        if (g.act === 'stance' && g.stage === 'hold' && b <= BOSS.stance.arc / 2) { g.wantPalm = true; hit.blocked = true; continue; }
        const open = vulnerable(g);
        let mult = 1;
        if (open === 'chest' && b <= W.chestArc / 2) mult = W.chest;
        else if (open === 'back' && (g.outcome === 'parried' || b >= 180 - W.backArc / 2)) mult = W.back;
        hit.weak = mult > 1;
        if (hitbox.damageType === 'blunt') mult *= W.blunt;
        const want = Math.round(hitbox.damage * mult);
        if (S.phase === 3) {
          if (hits.some(h => h.damage > 0)) { hit.shared = true; continue; }     // 共用血條，一刀同時砍到兩尊只算一次
          const floor = S.seq?.type === 'pull' ? BOSS.hpPerBar * (1 - BOSS.pull.damageCap) : 0;
          hit.damage = Math.min(want, Math.max(0, S.sharedHp - floor));
          S.sharedHp -= hit.damage;
        } else {
          hit.damage = Math.min(want, floorOf() - g.lost);
          g.lost += hit.damage;
        }
        if (want > 0 && hit.damage === 0) { hit.locked = true; hit.weak = false; }
      }
      return hits;
    },
    view() {
      const diff = bars(guardians[1]) - bars(guardians[0]);
      return {
        phase: S.phase, started: S.started, defeated: S.defeated, player: { x: player.x, y: player.y, z: player.z }, sharedHp: S.sharedHp, sharedMax: BOSS.hpPerBar, poles: S.poles, time: now, remainder: acc,
        // balance：正值代表 0 號（左邊第一尊）血比較多，單位是條。
        balance: S.phase < 3 ? diff : 0,
        sequence: S.seq ? { ...S.seq } : null, tilt: arena.tiltDeg(), playerAway: away,
        nextExchange: S.phase === 2 && !S.seq ? Math.max(0, BOSS.exchange.every - (now - S.exchangeAt)) : null,
        threats: guardians.map(threatOf).filter(Boolean),
        guardians: guardians.map(g => {
          const left = BOSS.barsEach * BOSS.hpPerBar - g.lost, n = Math.ceil(left / BOSS.hpPerBar);
          return {
            id: g.id, pos: { x: g.pos.x, y: arena.surfaceAt(g.pos.x, g.pos.z).y, z: g.pos.z }, yaw: g.yaw, vel: { ...g.vel }, role: g.role,
            bars: n, hpInBar: left - Math.max(0, n - 1) * BOSS.hpPerBar, locked: g.locked, enraged: g.enraged,
            move: g.move, stage: g.stage, stageT: g.t, moveT: g.moveT + (g.move ? acc : 0), outcome: g.outcome, pose: poseOf(g), vulnerable: vulnerable(g),
            look: g.look, side: g.side, target: g.target, kneel: Boolean(g.kneel),
            feet: g.gait.feet.map(f => ({ side: f.side, x: f.x, z: f.z, yaw: f.yaw, lift: f.lift, swinging: Boolean(f.swing) }))
          };
        })
      };
    },
    resetToPhase: n => reset(clamp(Math.round(n), 1, 3)),
    // 玩家要被推出兩尊身體多遠：給移動碰撞用。
    bodies: () => guardians.map(g => ({ x: g.pos.x, z: g.pos.z, radius: BOSS.bodyRadius - 0.1 })),
    debug: {
      skipTo(phase) {
        if (!S.started) { S.started = true; arena.setSealed(true); }
        if (phase <= 1) return reset(1);
        if (S.phase >= phase || S.defeated) reset(phase - 1);
        S.phase = phase - 1; S.seq = null; S.exchangeDue = false;
        for (const g of guardians) g.lost = PHASE_HP * (phase - 1);
      },
      forceExchange(half) {
        if (S.phase !== 2 || !S.started) { reset(2); S.seq = null; }
        for (const g of guardians) idle(g);
        token.owner = null; S.exchangeDue = false;
        sequences.exchange({ half: Boolean(half) });
      }
    }
  };

  function vulnerable(g) {
    if (g.act !== 'move' || g.stage !== 'recover') return null;
    if (g.move === 'open_roar') return 'chest';
    if (g.move === 'return_palm' && (g.outcome === null || g.outcome === 'parried' || g.outcome === 'evaded')) return 'back';
    return null;
  }

  function poseOf(g) {
    if (S.seq && !(S.seq.type === 'intro' && g.act === 'show')) return S.seq.type === 'intro' ? g.role : S.seq.type;
    if (g.move) return g.move;
    return S.phase === 3 ? 'pole' : g.role;
  }
}
