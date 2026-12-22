// ai_assisted: true · ai_role: 板音規則、鐘與木片的純邏輯 · human_curator: "@iotya" · human_reviewed: false
// 板鳴：誰踩了哪一片、多響、傳多遠、聽起來像在哪一帶；以及連響判定與腳步換板。純邏輯。
import { LOUDNESS, SOLE_PADS, BAND_WIDTH, RAPID, noteHz, hearingRadius, stateOf } from './rules.js';

const HISTORY_SECONDS = 10;
const EPS = 1e-6;
/** 鼬與鴞自己的腳步不算連響：連響描述的是「有獵物在跑」。理由見交件回報的規格修正。 */
const RAPID_ACTORS = new Set(['player', 'mite', 'chip', 'hammer']);

/** 用周圍板片的高度做最小平方平面，回傳上坡的單位向量；平地回 null。 */
export function uphillAt(field, x, z, radius = 5) {
  let xx = 0, xz = 0, zz = 0, xy = 0, zy = 0, n = 0, mean = 0;
  const near = field.nearby(x, z, radius);
  for (const p of near) mean += p.y;
  mean /= near.length || 1;
  for (const p of near) {
    const dx = p.x - x, dz = p.z - z, dy = p.y - mean;
    xx += dx * dx; xz += dx * dz; zz += dz * dz; xy += dx * dy; zy += dz * dy; n++;
  }
  const det = xx * zz - xz * xz;
  if (n < 3 || Math.abs(det) < 1e-6) return null;
  const gx = (xy * zz - zy * xz) / det, gz = (zy * xx - xy * xz) / det, len = Math.hypot(gx, gz);
  return len < 0.004 ? null : { x: gx / len, z: gz / len };
}

/** 聽的人以為聲音在哪裡：走音板沿坡位移兩帶，超出板原就停在最後一片板上。 */
export function perceivedAt(field, x, z, shift) {
  if (!shift) return { x, z };
  const up = uphillAt(field, x, z);
  if (!up) return { x, z };
  const want = shift * BAND_WIDTH, sign = Math.sign(want);
  let at = { x, z };
  for (let d = 1; d <= Math.abs(want) + EPS; d += 1) {
    const next = { x: x + up.x * d * sign, z: z + up.z * d * sign };
    if (!field.plateAt(next.x, next.z)) break;
    at = next;
  }
  return at;
}

export function createAcoustics({ field }) {
  let now = 0, wasRapid = false, rapidAt = -Infinity;
  const history = [], queue = [];

  function make({ actor, actorId, x, z, loudness, plate, tap = false }) {
    const state = stateOf(plate.state);
    const effective = Math.max(0, loudness + state.loudnessAdd);
    if (plate.material !== 'wood' || state.factor === 0 || effective <= 0) return null;
    const px = x ?? plate.x, pz = z ?? plate.z;
    const chirp = {
      type: 'chirp', actor, actorId, x: px, y: plate.y, z: pz, plateId: plate.id, band: plate.band,
      hz: noteHz(plate.band + state.shift) * 2 ** ((plate.cents ?? 0) / 1200), cents: plate.cents ?? 0,
      state: plate.state, loudness: effective, radius: hearingRadius(loudness, plate.band, plate.state),
      perceivedShift: state.shift, perceived: perceivedAt(field, px, pz, state.shift), tap, at: now,
    };
    history.push(chirp);
    chirp.rapid = !tap && checkRapid(chirp);
    return chirp;
  }

  function checkRapid(latest) {
    if (!RAPID_ACTORS.has(latest.actor) || latest.loudness < RAPID.minLoudness) return false;
    let count = 0;
    for (let i = history.length - 1; i >= 0; i--) {
      const c = history[i];
      if (now - c.at > RAPID.window + EPS) break;
      if (c.tap || !RAPID_ACTORS.has(c.actor) || c.loudness < RAPID.minLoudness) continue;
      if (Math.hypot(c.x - latest.x, c.z - latest.z) <= RAPID.radius) count++;
    }
    const rapid = count >= RAPID.count;
    // 開始連響時發一次；一直沒停的話每 2 秒再提醒一次。
    if (rapid && (!wasRapid || now - rapidAt >= RAPID.window - EPS)) {
      rapidAt = now;
      queue.push({ type: 'rapid-chirps', x: latest.x, y: latest.y, z: latest.z, actor: latest.actor, count });
    }
    wasRapid = rapid;
    return rapid;
  }

  return {
    /** 一次踩踏。石板與啞板回 null，並改發一個 `footstep` 事件給音效用（怪物聽不到）。 */
    step({ actor, actorId = actor, x, z, loudness, plate = field.plateAt(x, z) }) {
      if (!plate) return null;
      const chirp = make({ actor, actorId, x, z, loudness, plate });
      if (!chirp && actor === 'player') {
        queue.push({
          type: 'footstep', ground: plate.material === 'stone' ? 'stone' : 'wedged',
          x: x ?? plate.x, y: plate.y, z: z ?? plate.z, loudness: LOUDNESS.stone, mode: loudness >= LOUDNESS.run ? 'run' : 'walk',
        });
      }
      return chirp;
    },
    /** 敲板：聽得到音高與板況，不算踩踏，不會驚動巢板。 */
    tap(plate) {
      return make({ actor: 'player', actorId: 'player', x: plate.x, z: plate.z, loudness: LOUDNESS.tap, plate, tap: true });
    },
    update(dt) {
      now += dt;
      while (history.length && now - history[0].at > HISTORY_SECONDS) history.shift();
      if (wasRapid && now - (history.at(-1)?.at ?? -Infinity) > RAPID.window) wasRapid = false;
      return queue.splice(0);
    },
    last: n => history.slice(-n),
    get now() { return now; },
  };
}

/** 兩次落腳之間最短的秒數。走路 0.7 秒一步，所以「可以走，不能跑」在東西向的窄邊也成立。 */
export const STRIDE_SECONDS = Object.freeze({ still: 0.7, sneak: 0.7, walk: 0.7, run: 0.3 });

/**
 * 換板偵測。每幀呼叫 update(plateId, mode, landed, dt)，回傳這一腳的響度或 null。
 * mode：'still' | 'sneak' | 'walk' | 'run' | 'sidestep'；landed：側步或跌落在這一幀著地。
 * dt 省略時當作 1/60 秒。
 */
export function createStepTracker({ solePads = false } = {}) {
  let current = null, since = Infinity, airborne = false, pads = solePads;
  const loud = value => value + (pads ? SOLE_PADS : 0);
  return {
    setSolePads(on) { pads = Boolean(on); },
    reset() { current = null; since = Infinity; airborne = false; },
    update(plateId, mode = 'walk', landed = false, dt = 1 / 60) {
      since += dt;
      const down = landed || (airborne && mode !== 'sidestep');
      airborne = mode === 'sidestep' && !landed;
      if (plateId == null) { current = null; return null; }
      if (down) { current = plateId; since = 0; return loud(LOUDNESS.sidestep); }
      if (airborne || plateId === current) return null;
      if (since < (STRIDE_SECONDS[mode] ?? STRIDE_SECONDS.walk) - EPS) return null;
      current = plateId; since = 0;
      return loud(LOUDNESS[mode] ?? LOUDNESS.walk);
    },
  };
}
