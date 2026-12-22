// ai_assisted: true · ai_role: 六公尺力士的落腳規劃 · human_curator: "@iotya" · human_reviewed: false
// 踩下去的腳在世界座標裡不動，直到下一步抬起來。所以畫面端只要把腳擺在這裡，就不會滑步。
// 每一步 1.1 秒；轉身或趕路時步子變快，但步幅不變大。落腳避開破洞（永遠找得到樑線）。
import { wrapAngle } from '../combat/hit.js';

const STANCE = { width: 1.02, stagger: 0.34 };
const smooth = k => k * k * (3 - 2 * k);

// side：左 -1、右 +1。lead 是哪一隻腳在前。
export function homeOf(pos, yaw, side, stance) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const across = side * stance.width, ahead = side === stance.lead ? stance.stagger : -stance.stagger;
  return { x: pos.x + c * across - s * ahead, z: pos.z - s * across - c * ahead };
}

export function createGait({ pos, yaw, lead = -1, solid }) {
  const stance = { width: STANCE.width, stagger: STANCE.stagger, lead };
  const place = side => ({ side, ...homeOf(pos, yaw, side, stance), yaw, lift: 0, swing: null, held: false });
  const feet = [place(-1), place(1)];
  let rest = 0, lastSide = 1;

  function begin(foot, seconds, height) {
    foot.swing = { t: 0, T: seconds, x: foot.x, z: foot.z, yaw: foot.yaw, tx: foot.x, tz: foot.z, height };
  }

  return {
    feet, stance,
    // 站姿寬度與哪一腳在前由姿勢決定；換了之後腳會自己挪過去。
    setStance({ width = STANCE.width, stagger = STANCE.stagger, lead: l = stance.lead } = {}) {
      stance.width = width; stance.stagger = stagger; stance.lead = l;
    },
    // 踏擊：一隻腳交給招式控制，抬到大腿高度，落在指定的點。
    raise(side, target, seconds) {
      const foot = feet[side < 0 ? 0 : 1];
      begin(foot, seconds, 1.35);
      foot.swing.tx = target.x; foot.swing.tz = target.z; foot.swing.stomp = true;
      return foot;
    },
    reset(p, y) {
      for (const f of feet) Object.assign(f, homeOf(p, y, f.side, stance), { yaw: y, lift: 0, swing: null });
      rest = 0;
    },
    // vel：身體這一刻的速度（m/s）；spin：角速度。回傳這一步踩下去的腳（給板鳴用）。
    step(dt, p, y, vel, spin, frozen = false) {
      const landed = [], speed = Math.hypot(vel.x, vel.z) + Math.abs(spin) * stance.width;
      const across = Math.abs(vel.x * Math.cos(y) - vel.z * Math.sin(y));
      // 橫走時兩腳不交叉，步幅只有一半，所以步子要快一倍。
      const cadence = speed > 0.05 ? Math.max(0.3, Math.min(1.1, 2.42 / speed, 1.2 / Math.max(0.1, across))) : 0.75;
      const reach = foot => { const h = homeOf(p, y, foot.side, { width: 0.54, stagger: 0, lead: 0 }); return Math.hypot(foot.x - h.x, foot.z - h.z); };
      const swingTime = cadence * 0.8;
      rest = Math.max(0, rest - dt);
      // 落點取「踩著的那段時間的中點」身體會在的地方，所以身體前後各離腳半步。
      const goal = foot => {
        const ahead = (foot.swing ? (foot.swing.T - foot.swing.t) / (foot.swing.rate ?? 1) : swingTime) + cadence * 0.55, yy = y + spin * Math.min(ahead, 0.5);
        const h = homeOf({ x: p.x + vel.x * ahead, z: p.z + vel.z * ahead }, yy, foot.side, speed > 0.3 ? { ...stance, width: stance.width * 0.8, stagger: 0 } : stance);
        // 永遠落在另一隻腳的外側，小腿才不會互穿。
        const o = feet[foot.side < 0 ? 1 : 0], rx = Math.cos(yy) * foot.side, rz = -Math.sin(yy) * foot.side, gap = (h.x - o.x) * rx + (h.z - o.z) * rz;
        if (gap < 0.95) { h.x += rx * (0.95 - gap); h.z += rz * (0.95 - gap); }
        // 原本要踩的地方是洞，就改踩樑線；繞過去會構不著的話，往胯下收一點再找。
        const wait = foot.swing ? (foot.swing.T - foot.swing.t) / (foot.swing.rate ?? 1) : swingTime;
        const hip = homeOf({ x: p.x + vel.x * wait, z: p.z + vel.z * wait }, yy, foot.side, { width: 0.54, stagger: 0, lead: 0 });
        let best = null, far = Infinity;
        for (const k of [0, 0.3, 0.6, 0.9]) {
          const q = solid(h.x + (hip.x - h.x) * k, h.z + (hip.z - h.z) * k), d = Math.hypot(q.x - hip.x, q.z - hip.z);
          const apart = Math.hypot(q.x - o.x, q.z - o.z);
          if (d < 1.5 && apart > 0.8) return { ...q, yaw: yy };
          if (d + Math.max(0, 0.8 - apart) * 2 < far) { far = d + Math.max(0, 0.8 - apart) * 2; best = q; }
        }
        return { ...best, yaw: yy };
      };
      let busy = false;
      for (const foot of feet) {
        const s = foot.swing;
        if (!s) continue;
        busy = true;
        // 身體跑得比腳快（剛起步、急轉）時加快這一步，另一隻腳才不會被拖到構不著。
        const o = feet[foot.side < 0 ? 1 : 0];
        s.rate = s.stomp ? 1 : 1 + Math.max(0, Math.min(4, Math.max((reach(o) - 1.2) * 9, (Math.abs(wrapAngle(o.yaw - y)) - 0.5) * 5)));
        s.t += dt * s.rate;
        const k = Math.min(1, s.t / s.T);
        if (s.stomp) {
          // 抬腳佔前 60%，停在最高點，最後 0.16 秒砸下去。
          const fall = Math.max(0, (s.t - (s.T - 0.16)) / 0.16), up = smooth(Math.min(1, k / 0.6));
          foot.x = s.x + (s.tx - s.x) * (0.45 * up + 0.55 * Math.min(1, fall));
          foot.z = s.z + (s.tz - s.z) * (0.45 * up + 0.55 * Math.min(1, fall));
          foot.lift = s.height * up * (1 - Math.min(1, fall) ** 2);
        } else {
          if (k < 0.9) { const g = goal(foot); s.tx = g.x; s.tz = g.z; s.tyaw = g.yaw; }
          const e = smooth(k);
          foot.x = s.x + (s.tx - s.x) * e; foot.z = s.z + (s.tz - s.z) * e;
          foot.yaw = wrapAngle(s.yaw + wrapAngle((s.tyaw ?? s.yaw) - s.yaw) * e);
          foot.lift = s.height * Math.sin(Math.PI * k) * (1 - 0.25 * k);
          const dx = foot.x - o.x, dz = foot.z - o.z, d = Math.hypot(dx, dz);
          if (d < 0.85 && d > 1e-4) { foot.x = o.x + dx / d * 0.85; foot.z = o.z + dz / d * 0.85; }
        }
        if (k >= 1) {
          foot.lift = 0; foot.swing = null; lastSide = foot.side;
          rest = s.stomp ? 0.35 : cadence * 0.2;
          landed.push(foot);
        }
      }
      const twisted = foot => Math.abs(wrapAngle(foot.yaw - y));
      const strained = feet.some(f => reach(f) > 1.45 || twisted(f) > 0.6);
      if (busy || (!strained && (frozen || rest > 0))) return landed;
      let pick = null, worst = 0;
      for (const foot of feet) {
        const g = goal(foot), away = Math.hypot(g.x - foot.x, g.z - foot.z) + Math.abs(wrapAngle(g.yaw - foot.yaw)) * 0.6;
        const limit = speed > 0.05 ? 0.35 : 0.3;
        // 走路時左右腳輪流；同一隻腳連踩兩步只在原地修正時發生。
        const score = away + Math.max(0, reach(foot) - 1.45) * 4 + Math.max(0, twisted(foot) - 0.6) * 3 - (speed > 0.05 && foot.side === lastSide ? 1.6 : 0);
        const hole = !samePoint(solid(foot.x, foot.z), foot);
        if ((away > limit || hole) && score + (hole ? 3 : 0) > worst) { worst = score + (hole ? 3 : 0); pick = foot; }
      }
      if (pick) begin(pick, swingTime, speed > 0.05 ? 0.45 : 0.28);
      return landed;
    }
  };
}

const samePoint = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < 0.02;
