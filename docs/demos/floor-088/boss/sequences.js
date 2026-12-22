// ai_assisted: true · ai_role: 雙仁王的演出段落（入場、交位、拔柱、擊破） · human_curator: "@iotya" · human_reviewed: false
// 這些段落期間兩尊不出招，由這裡直接控制位置與朝向；落腳仍由 gait 決定，所以轉身也不滑步。
import { forwardOf, turnToward, wrapAngle, yawTo } from '../combat/hit.js';
import { STEP } from '../combat/player-combat.js';
import { BOSS } from './moves.js';

const RAD = Math.PI / 180;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = k => k * k * (3 - 2 * k);
const ease = (t, from, to) => smooth(clamp((t - from) / (to - from), 0, 1));

export function createSequences({ S, guardians, arena, rng, emit, walk, idle, token, knock, player, now }) {
  const [A, B] = guardians;

  // 走到定點再轉到指定朝向；走遠路時面向前進方向，最後兩公尺才轉過去。回傳到位了沒有。
  function goTo(g, spot, yaw) {
    const dx = spot.x - g.pos.x, dz = spot.z - g.pos.z, d = Math.hypot(dx, dz), rate = BOSS.turnRate * 1.8 * RAD * STEP;
    if (d > 0.06) walk(g, { x: dx / d, z: dz / d }, Math.min(BOSS.hurrySpeed, d * 4 + 0.15));
    g.yaw = turnToward(g.yaw, d > 2.2 ? yawTo(dx, dz) : yaw, rate);
    return d < 0.12 && Math.abs(wrapAngle(yaw - g.yaw)) < 0.05;
  }

  function resume(delay) {
    S.seq = null;
    token.owner = null; token.freeAt = now() + delay;
    for (const g of guardians) {
      idle(g);
      g.lastStrike = now() - BOSS.interval[S.phase] + delay + (rng() < 0.5 ? 0 : 0.4);
      g.stanceReady = now() + delay;
      g.kneel = false;
    }
  }

  const run = {
    intro(q) {
      const open = A;
      if (q.stage === 'turn' && q.t >= BOSS.intro.turn - 1e-9) {
        q.stage = 'inhale';
        Object.assign(open, { act: 'show', move: 'open_roar', stage: 'telegraph', t: 0, moveT: 0 });
        emit('boss-telegraph', open, { id: open.id, moveId: 'open_roar', seconds: 1.5, harmless: true });
      } else if (q.stage === 'inhale' && open.t >= 1.5 - 1e-9) {
        q.stage = 'roar'; open.stage = 'active'; open.t = 0;
        emit('boss-strike', open, { id: open.id, moveId: 'open_roar', yaw: open.yaw, harmless: true });
        const p = player(), e = arena.config.entry, dx = e.x + 1 - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
        if (p.alive && d > 0.8) knock({ x: dx, z: dz }, Math.min(BOSS.intro.push, d), 'intro');
      } else if (q.stage === 'roar' && open.t >= 0.9 - 1e-9) { q.stage = 'settle'; open.stage = 'recover'; open.t = 0; }
      else if (q.stage === 'settle' && open.t >= 1.2 - 1e-9) { resume(1.5); emit('boss-phase', arena.config.center, { n: 1 }); return; }
      if (open.move) { open.t += STEP; open.moveT += STEP; }
      for (const g of guardians) if (q.stage !== 'turn') g.yaw = turnToward(g.yaw, yawTo(player().x - g.pos.x, player().z - g.pos.z), 25 * RAD * STEP);
    },

    exchange(q) {
      const X = BOSS.exchange;
      if (q.stage === 'gather') {
        const there = guardians.map((g, i) => {
          const s = i ? -1 : 1;
          return goTo(g, { x: q.x + q.ux * s * X.backGap, z: q.z + q.uz * s * X.backGap }, yawTo(q.ux * s, q.uz * s));
        });
        if (!there[0] || !there[1]) return;
        Object.assign(q, { stage: 'spin', t: 0 });
        S.exchangeAt = now();
        emit('boss-exchange', q, { stage: 'begin', begin: true, half: q.half });
        return;
      }
      const angle = ease(q.t, ...X.spin) * Math.PI * (q.half ? 1 : 2) * q.dir, apart = Math.max(0, q.t - X.apart);
      const out = X.backGap + Math.min(2.4, apart * BOSS.walkSpeed);
      q.veil = q.t >= X.veil[0] && q.t <= X.veil[1];
      guardians.forEach((g, i) => {
        // 以相抵處為軸：位置與朝向一起轉，背始終貼著背。
        const base = Math.atan2(q.uz, q.ux) + (i ? Math.PI : 0) + angle;
        const next = { x: q.x + Math.cos(base) * out, z: q.z + Math.sin(base) * out };
        g.vel.x = (next.x - g.pos.x) / STEP; g.vel.z = (next.z - g.pos.z) / STEP;
        g.moving = true;
        g.pos.x = next.x; g.pos.z = next.z;
        g.yaw = yawTo(Math.cos(base), Math.sin(base));
      });
      X.clasps.forEach((at, i) => {
        if (q.clasped > i || q.t < at - 1e-9) return;
        q.clasped = i + 1;
        const wasOpen = q.open, g = (i === 0) === q.closeFirst ? guardians[wasOpen] : guardians[1 - wasOpen];
        g.role = g.index === wasOpen ? 'closed' : 'open';
        emit('boss-role', g, { id: g.id, role: g.role });
      });
      if (q.t >= X.duration - 1e-9) { emit('boss-exchange', q, { stage: 'end', end: true, half: q.half }); for (const g of guardians) g.vel.x = g.vel.z = 0; resume(1.2); }
    },

    pull(q) {
      const P = BOSS.pull;
      if (q.stage === 'approach') {
        const there = guardians.map((g, i) => goTo(g, { x: P.edgeX, z: P.z[q.swap ? 1 - i : i] }, -Math.PI / 2));
        if (there[0] && there[1]) { Object.assign(q, { stage: 'pull', t: 0 }); for (const g of guardians) { g.kneel = true; g.gait.setStance({ width: 0.8, stagger: 0.72, lead: -1 }); } emit('boss-pull', arena.config.center, { seconds: P.duration }); }
        return;
      }
      if (!q.tilting && q.t >= P.tiltAt - 1e-9) { q.tilting = true; S.poles = true; emit('boss-tilt', arena.config.center, { deg: arena.config.tiltDeg, seconds: P.tiltOver }); }
      arena.setTilt(arena.config.tiltDeg * ease(q.t, P.tiltAt, P.tiltAt + P.tiltOver));
      if (q.t >= 4.4 && guardians[0].kneel) for (const g of guardians) { g.kneel = false; g.gait.setStance(); }
      if (q.t >= P.duration - 1e-9) resume(0.8);
    },

    defeat(q) {
      guardians.forEach((g, i) => {
        if (!g.kneel) { g.kneel = true; g.gait.setStance({ width: 0.8, stagger: 0.72, lead: -1 }); }
        if (q.t >= 1.2 + i * 0.5 && !(q.clasped > i)) { q.clasped = i + 1; g.role = 'closed'; emit('boss-role', g, { id: g.id, role: 'closed', final: true }); }
      });
      if (q.t >= 3 && !q.rest) { q.rest = true; arena.setSealed(false); emit('boss-rest', arena.config.center); }
    }
  };

  return {
    tick() { S.seq.t += STEP; run[S.seq.type](S.seq); },
    intro() { S.seq = { type: 'intro', stage: 'turn', t: 0 }; emit('boss-start', arena.config.center); },
    // half：true 半圈、false 一圈、未指定則各半。開閉必定對調。
    exchange({ first = false, half } = {}) {
      const C = arena.config, keep = 6.5;
      let x = first ? C.center.x : (A.pos.x + B.pos.x) / 2, z = first ? C.center.z : (A.pos.z + B.pos.z) / 2;
      x = clamp(x, C.x0 + keep, C.x1 - keep); z = clamp(z, C.z0 + keep, C.z1 - keep);
      const dx = A.pos.x - B.pos.x, dz = A.pos.z - B.pos.z, d = Math.hypot(dx, dz) || 1;
      S.seq = {
        type: 'exchange', stage: 'gather', t: 0, x, z, ux: dx / d, uz: dz / d,
        half: half ?? rng() < 0.5, dir: rng() < 0.5 ? 1 : -1, closeFirst: rng() < 0.5, open: A.role === 'open' ? 0 : 1, clasped: 0, veil: false
      };
      emit('boss-exchange', S.seq, { stage: 'gather' });
    },
    pull() {
      const P = BOSS.pull, d = (g, z) => Math.hypot(P.edgeX - g.pos.x, z - g.pos.z);
      const swap = d(A, P.z[1]) + d(B, P.z[0]) < d(A, P.z[0]) + d(B, P.z[1]);
      for (const g of guardians) if (g.role === 'open') { g.role = 'closed'; emit('boss-role', g, { id: g.id, role: 'closed' }); }
      S.seq = { type: 'pull', stage: 'approach', t: 0, swap };
    },
    forward: forwardOf
  };
}
