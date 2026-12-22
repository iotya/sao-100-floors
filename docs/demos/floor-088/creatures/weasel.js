// ai_assisted: true · ai_role: 怪物行為、程式化模型與動作 · human_curator: "@iotya" · human_reviewed: false
// 聽板鼬群：巡行 → 警覺 → 趕赴 → 搜索；鎖定 → 圍聽 → 一次一隻進攻。純邏輯。
// 牠們只知道「聲音像在哪裡」與近距離看得到的東西，不直接讀玩家位置。
import { LOUDNESS } from '../acoustics/rules.js';
import { hitTest, yawTo, wrapAngle, forwardOf } from '../combat/hit.js';
import { WEASEL as W } from './config.js';
import { createBody, remember, enter, dist, slide, walkTo, halt, face } from './body.js';

const BUSY = new Set(['telegraph', 'leap', 'recover', 'stunned']);
const FOOT = { run: 0.34, walk: 0.62 };   // 兩次落腳的最短間隔（秒）

export function createPack(env, spec) {
  const deaf = Boolean(spec.trigger);     // 千門坂裡沒有板、也聽不到鐘
  const rng = env.fork();                 // 每群自己的亂數，別群的行動不會牽動這一群
  const pack = { id: spec.id, mode: 'patrol', t: 0, members: [], goal: null, locked: false, known: null, seenAt: -Infinity, heardAt: -Infinity, heard: [], attacker: null, turnT: 0, struckAt: -Infinity, nest: null, wiped: 0, pace: { x: 0, z: 0 } };
  const home = { x: spec.x, z: spec.z };
  const beat = { i: 0, step: 1, left: 0 };   // 巡行走到路線的第幾點、往哪個方向、還要停多久
  const post = () => spec.route?.[beat.i] ?? home;
  const alive = () => pack.members.filter(m => m.state !== 'dead');
  const setMode = mode => { pack.mode = mode; pack.t = 0; pack.attacker = null; pack.best = Infinity; pack.stall = 0; };

  function allowed(x, z) {
    if (deaf) return Math.hypot(x - home.x, z - home.z) <= W.leash;
    const s = env.spawns.safe;
    return Boolean(env.field.plateAt(x, z)) && (!s || Math.hypot(x - s.x, z - s.z) >= s.radius);
  }
  /** 目標落在進不去的地方，就停在往那裡走的最後一個可站位置。 */
  function reachable(from, to) {
    if (allowed(to.x, to.z)) return to;
    const n = 24;
    let last = { x: from.x, z: from.z };
    for (let i = 1; i <= n; i++) {
      const p = { x: from.x + (to.x - from.x) * i / n, z: from.z + (to.z - from.z) * i / n };
      if (!allowed(p.x, p.z)) break;
      last = p;
    }
    return last;
  }
  function wander() {
    for (let i = 0; i < 12; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * (spec.roam ?? spec.radius), at = post(), p = { x: at.x + Math.cos(a) * r, z: at.z + Math.sin(a) * r };
      if (allowed(p.x, p.z)) return p;
    }
    return { ...post() };
  }

  function populate() {
    if (spec.route) Object.assign(beat, { i: Math.floor(rng() * spec.route.length), step: rng() < 0.5 ? 1 : -1, left: spec.dwell[0] });
    pack.members = Array.from({ length: spec.size }, (_, i) => {
      let x, z, yaw = rng() * 6.283;
      if (deaf) {
        const side = i % 2 ? 1 : -1, along = (i - (spec.size - 1) / 2) * 1.25;
        let hide = spec.hide;
        do {
          x = home.x - spec.along.z * side * hide + spec.along.x * along; z = home.z + spec.along.x * side * hide + spec.along.z * along;
        } while (!env.standable(x, z) && (hide -= 0.2) > 0);
        yaw = yawTo(home.x - x, home.z - z);
      } else ({ x, z } = wander());
      const m = createBody({ id: `${spec.id}-${i + 1}`, kind: 'weasel', x, z, y: env.ground(x, z, spec.y ?? 1e3), yaw, hp: W.hp });
      return Object.assign(m, { slot: i, allowed, den: { x, z, yaw }, mouth: { x: home.x + (x - home.x) * 0.35, z: home.z + (z - home.z) * 0.35 }, tucked: deaf, plateId: null, foot: 0, ear: null, rest: rng() * 2, goal: null, move: null, cool: 0 });
    });
    Object.assign(pack, { locked: false, known: null, seenAt: -Infinity, heardAt: -Infinity, heard: [], nest: null, wiped: 0 });
    setMode(deaf ? 'hide' : 'patrol');
    for (const m of pack.members) enter(m, pack.mode);
  }

  // ── 聽 ──
  function hear(c) {
    if (deaf || c.actor === 'weasel' || c.actor === 'owl' || env.masked() || pack.mode === 'feast') return;
    const ears = alive().filter(m => Math.hypot(m.x - c.x, m.z - c.z) <= c.radius);
    if (!ears.length) return;
    const at = { x: c.perceived.x, z: c.perceived.z, t: env.now }, fresh = pack.mode === 'patrol' || pack.mode === 'return';
    for (const m of ears) {
      m.ear = { x: c.x, z: c.z, until: env.now + 2.5 };
      if (fresh || env.now - (m.alerted ?? -9) > 2.5) { m.alerted = env.now; env.emit({ type: 'creature-alert', id: m.id, kind: 'weasel', x: m.x, y: m.y, z: m.z }); }
    }
    pack.heardAt = env.now;
    if (c.actor === 'mite') {
      const nest = env.nests.find(n => c.actorId.startsWith(n.id + '-'));
      if (pack.nest !== nest && !(pack.mode === 'engage' && env.now - pack.seenAt < 0.5)) { pack.nest = nest; setMode('alert'); }
      return;
    }
    pack.heard = pack.heard.filter(h => env.now - h.t <= W.lock.window);
    pack.heard.push(at);
    if (!pack.locked && pack.heard.filter(h => dist(h, at) <= W.lock.radius).length >= W.lock.count) pack.locked = true;
    if (pack.nest) return;                                    // 有蟲可吃時，單聲板鳴排在後面
    if (pack.mode === 'engage') { if (env.now - pack.seenAt > 0.5) pack.known = at; return; }
    pack.goal = lead(at);
    if (pack.mode === 'search') setMode('rush');
    else if (fresh) setMode('alert');
    else { pack.best = Infinity; pack.stall = 0; }
  }

  /** 鎖定後聽得出腳步往哪裡去：連續兩聲間隔不到 1 秒，就往前估 0.6 秒的路。單聲與走走停停沒有這個線索。 */
  function lead(at) {
    const prev = pack.heard.at(-2), gap = prev ? at.t - prev.t : Infinity;
    if (!pack.locked || gap > 1 || gap < 0.05) return at;
    const k = Math.min(W.lead / gap, 3.5 / Math.max(0.1, dist(at, prev)));
    return { x: at.x + (at.x - prev.x) * k, z: at.z + (at.z - prev.z) * k, t: at.t };
  }

  function look() {
    const p = env.player;
    if (!p.alive || pack.mode === 'feast') return;
    const range = p.still && !p.onWood ? W.sightStillOnStone : W.sight;
    const seen = alive().some(m => m.state !== 'crouch' && dist(m, p) <= range && Math.abs(m.y - p.y) < 2.5);
    if (!seen) { pack.pace.x *= 0.96; pack.pace.z *= 0.96; return; }
    // 看得到的時候記住人往哪裡跑，截的是前面的路，不是追尾巴
    const span = env.now - pack.seenAt;
    if (span > 0 && span < 0.1) for (const a of ['x', 'z']) pack.pace[a] += ((p[a] - pack.known[a]) / span - pack.pace[a]) * 0.12;
    pack.known = { x: p.x, z: p.z, t: env.now }; pack.seenAt = env.now;
    if (pack.mode !== 'engage') { pack.nest = null; startEngage(); }
  }
  function startEngage(first = null) { setMode('engage'); pack.pace = { x: 0, z: 0 }; pack.turnT = 0; pack.attacker = first; }
  /** seconds 秒後人大概在哪裡。 */
  const ahead = seconds => ({ x: pack.known.x + pack.pace.x * seconds, z: pack.known.z + pack.pace.z * seconds });

  // ── 出招 ──
  function telegraph(m, move) {
    enter(m, 'telegraph'); m.move = move; pack.struckAt = env.now;
    if (move === W.pounce && !deaf) env.chirp({ actor: 'weasel', actorId: m.id, x: m.x, z: m.z, loudness: LOUDNESS.weaselWalk });
    env.emit({ type: 'creature-telegraph', id: m.id, kind: 'weasel', moveId: move.id, x: m.x, y: m.y, z: m.z, yaw: m.yaw, seconds: move.telegraph });
  }
  function land(m, result) {
    env.emit({ type: 'creature-attack', id: m.id, kind: 'weasel', moveId: m.move.id, x: m.x, y: m.y, z: m.z, yaw: m.yaw, result });
    if (result === 'parried') { enter(m, 'stunned'); m.wait = W.pounce.recovery.parried; return; }
    enter(m, 'recover');
    if (pack.attacker === m) nextAttacker(m);          // 落地就換下一隻，不等牠站穩
    if (m.move === W.snap) { m.wait = W.snap.recovery; return; }
    const frost = env.field.plateAt(m.x, m.z)?.state === 'frost_muffled', { recovery } = W.pounce;
    m.wait = result === 'hit' ? recovery.hit : frost ? recovery.frost : recovery.whiffed;
    m.slip = frost ? 5 : 2.2;
  }
  const blow = (m, move, extra = {}) => env.strike({ damage: move.damage, fromPos: { x: m.x, y: m.y, z: m.z }, sourceId: m.id, moveId: move.id, ...extra });

  function act(m, dt) {
    m.speed = Math.max(0, m.speed - 26 * dt);
    if (m.state === 'telegraph') {
      const { move } = m;
      if (pack.known && m.t < move.telegraph * 0.7) face(m, ahead(move.telegraph - m.t), 4, dt);
      if (m.t < move.telegraph) return;
      if (move === W.snap) {
        const hit = env.player.alive && hitTest(move.shape, m, m.yaw, { x: env.player.x, z: env.player.z, radius: 0.2 });
        land(m, hit ? blow(m, move, { guardable: true }) : 'missed');
      } else { enter(m, 'leap'); m.landed = false; }
    } else if (m.state === 'leap') {
      const { pounce } = W, v = pounce.length / pounce.air, before = { x: m.x, z: m.z };
      m.speed = v;
      const f = forwardOf(m.yaw);
      slide(env, m, f.x * v * dt, f.z * v * dt, W.radius);
      const swept = { kind: 'line', length: dist(before, m) + 0.35, width: pounce.width };
      if (!m.landed && env.player.alive && hitTest(swept, before, m.yaw, { x: env.player.x, z: env.player.z, radius: 0.2 })) {
        m.landed = true;
        const result = blow(m, pounce, { parryable: true, guardable: false, knockdown: pounce.knockdown });
        if (result === 'evaded' || result === 'ignored') m.result = result;
        else { m.speed = 1; return land(m, result); }
      }
      if (m.t >= pounce.air) { land(m, m.result ?? 'missed'); m.result = null; }
    } else {
      if (m.state === 'recover' && m.slip > 0.05) {
        const f = forwardOf(m.yaw);
        slide(env, m, f.x * m.slip * dt, f.z * m.slip * dt, W.radius);
        m.slip *= Math.exp(-3 * dt);
      }
      if (m.t >= m.wait) { m.slip = 0; m.move = null; m.cool = 1.2; enter(m, pack.mode); if (pack.attacker === m) nextAttacker(m); }
    }
  }

  function nextAttacker(prev) {
    const free = alive().filter(m => m !== prev && !BUSY.has(m.state) && m.cool <= 0);
    const spot = ahead(1);
    pack.attacker = free.sort((a, b) => dist(a, spot) - dist(b, spot))[0] ?? null;
    pack.turnT = 0;
    if (pack.attacker) pack.attacker.wants = rng() < 0.45 ? W.pounce : W.snap;
  }

  // ── 群體行為 ──
  const pace = (m, v) => v * (env.field.plateAt(m.x, m.z)?.material === 'stone' ? W.stoneFactor : 1);
  function spread(m, goal, r) {
    const n = pack.members.length, a = m.slot / n * Math.PI * 2 + 0.7;
    return m.slot === 0 ? goal : { x: goal.x + Math.cos(a) * r, z: goal.z + Math.sin(a) * r };
  }
  function gather(goal, speed, r, dt) {
    let near = Infinity;
    for (const m of alive()) if (!BUSY.has(m.state)) {
      if (m.state !== pack.mode) enter(m, pack.mode);
      const to = reachable(m, spread(m, goal, r));
      near = Math.min(near, walkTo(env, m, to, pace(m, speed), dt, { turn: 7, stop: 0.6 }));
    }
    if (near < pack.best - 0.3) { pack.best = near; pack.stall = 0; } else pack.stall += dt;
    return near < 1.2 || pack.stall > 1.2;
  }

  /** 從兩根柱子的縫裡鑽出來：這一小段沿縫走直線，不做碰撞。到了縫口回傳 true。 */
  function squeeze(m, dt) {
    if (m.state !== 'emerge') enter(m, 'emerge');
    const d = dist(m, m.mouth), step = Math.min(d, 3.4 * dt);
    if (d > 0.02) { m.x += (m.mouth.x - m.x) / d * step; m.z += (m.mouth.z - m.z) / d * step; m.y = env.ground(m.x, m.z, m.y); }
    m.speed = 3.4; face(m, pack.known, 9, dt);
    if (d <= 0.03 && m.t > 0.4) { m.tucked = false; return true; }
    return false;
  }

  function engage(dt) {
    const p = env.player, k = pack.known, chasing = Math.hypot(pack.pace.x, pack.pace.z) > 1.8;
    if (!p.alive) return setMode('return');
    if (env.now - Math.max(pack.seenAt, pack.heardAt) >= W.loseInterest && alive().every(m => dist(m, p) > W.sight)) { pack.locked = false; return setMode('return'); }
    pack.turnT += dt;
    const a = pack.attacker, striking = alive().some(m => m.state === 'telegraph' || m.state === 'leap');
    if (!a || a.state === 'dead' || (pack.turnT >= W.swap && !BUSY.has(a.state))) { if (!striking) nextAttacker(a); }
    for (const m of alive()) {
      if (BUSY.has(m.state)) continue;
      const d = dist(m, k), own = m === pack.attacker;
      if (m.tucked) { if (own || pack.t > 1.2) squeeze(m, dt); continue; }
      if (m.state !== (own ? 'close' : 'circle')) enter(m, own ? 'close' : 'circle');
      if (own) {
        const move = m.wants ?? W.snap, to = ahead(move.telegraph), reach = dist(m, to), off = Math.abs(wrapAngle(yawTo(to.x - m.x, to.z - m.z) - m.yaw));
        const inReach = move === W.pounce ? reach > 2.6 && reach < W.pounce.length - 0.2 : reach < 1.7;
        if (move === W.pounce && reach <= 2.6) m.wants = W.snap;
        if (chasing && move === W.snap && reach > 2.6) m.wants = W.pounce;
        // 走到了卻沒看到人：認錯，就地搜索
        if (d < 1.1 && env.now - pack.seenAt > 0.5) { pack.goal = k; return setMode('search'); }
        if (inReach && off < 0.4 && !striking && env.now - pack.struckAt >= W.swap) telegraph(m, move);
        else walkTo(env, m, reachable(m, to), pace(m, chasing || reach > 3 ? W.run : 3.6), dt, { turn: 8, stop: 0.9 });
      } else {
        // 繞圈：沿切線走，頭一直朝著聲音那邊
        const c = ahead(chasing ? 1.2 : 0), spin = m.slot % 2 ? 1 : -1, ang = Math.atan2(m.z - c.z, m.x - c.x) + spin * 0.55;
        const ring = deaf ? m.mouth : { x: c.x + Math.cos(ang) * W.ring, z: c.z + Math.sin(ang) * W.ring };
        walkTo(env, m, reachable(m, ring), pace(m, chasing || Math.abs(d - W.ring) > 2.5 ? W.run : 2.6), dt, { turn: 7, stop: 0.3 });
      }
      m.look = k;
    }
  }

  /** 這一點待夠了就整群往下一點走。 */
  function advance(dt) {
    if (!spec.route || (beat.left -= dt) > 0) return;
    const n = spec.route.length;
    beat.i = (beat.i + beat.step + n) % n;
    const to = post(), far = Math.max(...alive().map(m => dist(m, to)));
    beat.left = far / W.walk + spec.dwell[0] + rng() * (spec.dwell[1] - spec.dwell[0]);
    for (const m of alive()) { m.goal = null; m.rest = rng() * 0.8; }
  }
  function patrol(dt) {
    advance(dt);
    for (const m of alive()) {
      if (BUSY.has(m.state)) continue;
      if (m.state !== 'patrol') { enter(m, 'patrol'); m.goal = null; }
      if (!m.goal) {
        halt(env, m, dt);
        if ((m.rest -= dt) <= 0) m.goal = wander();
      } else if (walkTo(env, m, m.goal, pace(m, W.walk), dt, { turn: 3, stop: 0.5 }) < 0.6 || m.t > 16) { m.goal = null; m.rest = 1 + rng() * 2.5; m.t = 0; }
    }
  }

  const modes = {
    patrol, engage,
    alert(dt) {
      const at = pack.nest ?? pack.goal;
      for (const m of alive()) if (!BUSY.has(m.state)) { if (m.state !== 'alert') enter(m, 'alert'); halt(env, m, dt); face(m, at, 3.5, dt); m.look = at; }
      if (pack.t >= W.reaction) setMode('rush');
    },
    rush(dt) {
      if (pack.nest) {
        if (pack.nest.state === 'empty') { pack.nest = null; return setMode(pack.goal ? 'search' : 'return'); }
        if (gather(pack.nest, W.run, 1.1, dt)) { if (dist(pack.nest, alive()[0]) < 6) pack.nest.eaten(); setMode('feast'); }
      } else if (gather(pack.goal, W.run, 2.2, dt)) setMode('search');
    },
    feast(dt) {
      for (const m of alive()) if (!BUSY.has(m.state)) { if (m.state !== 'feast') enter(m, 'feast'); halt(env, m, dt); if (pack.nest) face(m, pack.nest, 5, dt); }
      if (pack.t >= W.feast) { pack.nest = null; pack.goal = null; setMode('return'); }
    },
    search(dt) {
      for (const m of alive()) if (!BUSY.has(m.state)) {
        if (m.state !== 'search') { enter(m, 'search'); m.goal = null; }
        if (!m.goal || dist(m, m.goal) < 0.5 || m.t > 1.8) { const a = rng() * 6.283, r = 0.8 + rng() * (W.searchRadius - 0.8); m.goal = reachable(m, { x: pack.goal.x + Math.cos(a) * r, z: pack.goal.z + Math.sin(a) * r }); m.t = 0; }
        walkTo(env, m, m.goal, pace(m, 1.8), dt, { turn: 5, stop: 0.4 });
      }
      if (pack.t >= W.search && env.now - pack.heardAt >= W.loseInterest) { pack.locked = false; setMode('return'); }
    },
    return(dt) {
      if (deaf) {
        let settled = true;
        for (const m of alive()) if (!BUSY.has(m.state)) {
          if (m.state !== 'return') enter(m, 'return');
          if (!m.tucked && walkTo(env, m, m.mouth, W.trot, dt, { stop: 0.2 }) > 0.4 && pack.t < 8) { settled = false; continue; }
          m.tucked = true;                                      // 沿柱縫縮回去
          const d = dist(m, m.den), step = Math.min(d, 2 * dt);
          if (d < 0.03) continue;
          settled = false; m.speed = 2; face(m, m.den, 8, dt);
          m.x += (m.den.x - m.x) / d * step; m.z += (m.den.z - m.z) / d * step; m.y = env.ground(m.x, m.z, m.y);
        }
        if (settled) setMode('hide');
      } else if (gather(post(), W.trot, 4, dt) || pack.stall > 1.2 || pack.t > 40) setMode('patrol');
    },
    hide(dt) {
      for (const m of alive()) { if (m.state !== 'hide') enter(m, 'hide'); m.speed = 0; m.yaw += wrapAngle(m.den.yaw - m.yaw) * Math.min(1, dt * 4); }
      if (env.player.alive && dist(env.player, home) <= spec.trigger && Math.abs(env.player.y - pack.members[0].y) < 5) {
        for (const m of alive()) env.emit({ type: 'creature-alert', id: m.id, kind: 'weasel', x: m.x, y: m.y, z: m.z });
        pack.known = { x: env.player.x, z: env.player.z, t: env.now }; pack.heardAt = env.now;
        setMode('emerge');
      }
    },
    emerge(dt) {
      const first = alive()[0];
      if (squeeze(first, dt)) { startEngage(first); first.wants = W.pounce; }
    },
  };

  populate();
  return Object.assign(pack, {
    hear, alive,
    /** 挨打：不管原本在做什麼，都知道人在哪裡了。 */
    provoke(from) {
      pack.known = { x: from.x, z: from.z, t: env.now }; pack.seenAt = env.now; pack.nest = null;
      if (pack.mode !== 'engage') startEngage();
    },
    step(dt) {
      pack.t += dt;
      for (const m of pack.members) { remember(m); m.t += dt; m.hurt = Math.max(0, m.hurt - dt); m.cool -= dt; m.look = null; if (m.state === 'dead') m.deadFor += dt; }
      const living = alive();
      if (!living.length) {
        pack.wiped += dt;
        if (pack.wiped >= W.respawn && dist(env.player, home) > 40) populate();
        return;
      }
      // 不伏低時才看得到東西、才會行動；已經出手的招式照常打完。
      const hushed = !deaf && env.masked();
      for (const m of living) {
        if (BUSY.has(m.state)) act(m, dt);
        else if (hushed || (!deaf && env.hush(m))) { if (m.state !== 'crouch') enter(m, 'crouch'); halt(env, m, dt); }
        else if (m.state === 'crouch') enter(m, pack.mode);
      }
      const active = living.filter(m => m.state !== 'crouch');
      if (active.length === living.length) { look(); if (alive().length) modes[pack.mode](dt); }
      for (const m of living) footstep(m, dt);
      separate(living, dt);
    },
    reset: populate,
  });

  function footstep(m, dt) {
    m.foot += dt;
    const plate = env.field.plateAt(m.x, m.z);
    if (!plate) return;
    if (m.state === 'leap') { m.plateId = null; return; }
    if (m.speed < 0.3 || plate.id === m.plateId || m.foot < (m.speed > 4 ? FOOT.run : FOOT.walk)) return;
    m.plateId = plate.id; m.foot = 0;
    env.chirp({ actor: 'weasel', actorId: m.id, x: m.x, z: m.z, loudness: m.speed > 4 ? LOUDNESS.weaselRun : LOUDNESS.weaselWalk, plate });
  }
  /** 別疊在一起。 */
  function separate(list, dt) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j], d = dist(a, b);
      if (d > 0.9 || BUSY.has(a.state) || BUSY.has(b.state) || pack.mode === 'hide' || pack.mode === 'emerge') continue;
      const nx = d > 0.01 ? (a.x - b.x) / d : 1, nz = d > 0.01 ? (a.z - b.z) / d : 0, push = (0.9 - d) * 2.5 * dt;
      slide(env, a, nx * push, nz * push, W.radius); slide(env, b, -nx * push, -nz * push, W.radius);
    }
  }
}
