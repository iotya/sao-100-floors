// ai_assisted: true · ai_role: 板音規則、鐘與木片的純邏輯 · human_curator: "@iotya" · human_reviewed: false
// 擲木片：固定飛行 1.1 秒的拋物線，落在哪片板，那片板就響一聲。純邏輯。
import { LOUDNESS } from './rules.js';

export const CHIP = Object.freeze({ range: 18, minRange: 2, flight: 1.1, gravity: 9.8 });

export function createChips({ acoustics, field, groundAt = null }) {
  const flying = [];
  let serial = 0;
  const heightAt = (x, z, fromY) => field.plateAt(x, z)?.y ?? groundAt?.(x, z, fromY)?.y ?? 0;

  /** 從 from 朝 yaw 擲 distance 公尺；回傳落點與初速，畫面可用它畫瞄準線。 */
  function aim(from, yaw, distance = CHIP.range) {
    const d = Math.max(CHIP.minRange, Math.min(CHIP.range, distance));
    const x = from.x - Math.sin(yaw) * d, z = from.z - Math.cos(yaw) * d, y = heightAt(x, z, from.y);
    const T = CHIP.flight;
    return {
      from: { ...from }, to: { x, y, z },
      v: { x: (x - from.x) / T, y: (y - from.y) / T + CHIP.gravity * T / 2, z: (z - from.z) / T },
    };
  }
  const pointAt = (shot, t) => ({
    x: shot.from.x + shot.v.x * t,
    y: shot.from.y + shot.v.y * t - CHIP.gravity * t * t / 2,
    z: shot.from.z + shot.v.z * t,
  });

  return {
    aim,
    path: (shot, n = 16) => Array.from({ length: n + 1 }, (_, i) => pointAt(shot, CHIP.flight * i / n)),
    throwChip(from, yaw, distance) {
      const shot = aim(from, yaw, distance);
      flying.push({ id: `chip-${++serial}`, shot, t: 0 });
      return shot.to;
    },
    /** 落在木板回傳 chirp；落在石板或板原外回傳 chip-land（只有音效，怪物不理）。 */
    update(dt) {
      const events = [];
      for (let i = flying.length - 1; i >= 0; i--) {
        const c = flying[i];
        c.t += dt;
        if (c.t < CHIP.flight - 1e-6) continue;
        flying.splice(i, 1);
        const { x, y, z } = c.shot.to, plate = field.plateAt(x, z);
        const chirp = plate && acoustics.step({ actor: 'chip', actorId: c.id, x, z, loudness: LOUDNESS.chip, plate });
        events.push(chirp || { type: 'chip-land', x, y, z });
      }
      return events;
    },
    view: () => flying.map(c => ({ id: c.id, t: c.t / CHIP.flight, ...pointAt(c.shot, c.t) })),
  };
}
