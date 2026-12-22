// 千門坂：路徑里程、高度、每一座門的位置與吊燈。純邏輯，畫面與碰撞共用。
import { THOUSAND_GATES as G, SLOPE_MOUTH } from '../config/zones.js';
import { filletLine, sampleLine, projectOnLine, pointAt } from './polyline.js';
import { hash2 } from './rng.js';

const RISER = 0.2;

export function createGatePath() {
  const pts = sampleLine(filletLine(G.line, G.filletRadius), 0.5);
  const length = pts[pts.length - 1].s;
  const sOf = (i) => projectOnLine(pts, G.line[i][0], G.line[i][1]).s;
  const gapS = projectOnLine(pts, G.gap.x, G.gap.y).s, flat = G.gap.r + 0.6;
  // 里程 → 高度的控制點：回望隙前後與兩端是平的
  const profile = [[0, 12], [1.2, 12], [sOf(1), 19], [sOf(2), 26], [gapS - flat, 34], [gapS + flat, 34], [sOf(4), 40], [length - 1, 42], [length, 42]];
  const smoothZ = (s) => {
    for (let i = 0; i < profile.length - 1; i++) {
      const [a, za] = profile[i], [b, zb] = profile[i + 1];
      if (s <= b) return za + (zb - za) * Math.max(0, Math.min(1, (s - a) / (b - a || 1)));
    }
    return profile[profile.length - 1][1];
  };
  const heightAt = (s) => 12 + Math.round((smoothZ(s) - 12) / RISER) * RISER;
  // 每一階的起訖里程，給石階網格用
  const treads = [];
  for (let s = 0, from = 0, h = heightAt(0); s <= length + 0.05; s += 0.05) {
    const k = heightAt(Math.min(s, length));
    if (Math.abs(k - h) > 1e-6 || s + 0.05 > length + 0.05) { treads.push({ s0: from, s1: Math.min(s, length), y: h }); from = s; h = k; }
  }
  const segmentS = [0, sOf(1), sOf(2), gapS, sOf(4), length];
  const gates = [];
  for (let s = 0, i = 0; s <= length - 0.4; s += G.spacing, i++) {
    const p = pointAt(pts, s);
    if (Math.abs(s - gapS) < G.gap.r + 0.5) continue;
    const seg = segmentS.findIndex((v, k) => s >= v && s < (segmentS[k + 1] ?? Infinity));
    const lamp = i > 0 && i % G.lampEvery === 0;
    gates.push({
      index: gates.length, s, x: p.x, y: heightAt(s), z: -p.y, yaw: Math.atan2(-p.tx, p.ty), segment: seg,
      first: i === 0, lamp, litByDefault: lamp && (s < G.litFirstMetres || seg === 2),
      tilt: (hash2(i, 3, 88) - 0.5) * 0.012, tone: hash2(i, 7, 88), tall: i === 0 ? SLOPE_MOUTH.firstGateLintel / (G.clearHeight + 0.55) : 1 + (hash2(i, 5, 88) - 0.5) * 0.03,
    });
  }
  const p = pts[pts.length - 1];
  // 最後一門朝東，立在通往奧舞台的平台上
  gates.push({ index: gates.length, s: length + 3, x: 41, y: 42, z: -624, yaw: -Math.PI / 2, segment: 4, first: false, last: true, lamp: false, litByDefault: false, tilt: 0, tone: 0.5, tall: 1.12, from: [p.x, p.y] });
  return {
    pts, length, gapS, gates, treads, segmentS, heightAt, smoothZ,
    project: (x, y) => projectOnLine(pts, x, y),
    at: (s) => pointAt(pts, s),
    /** 風鳴遮蔽係數：依里程分段（design-spec.yaml wind_masking.cue_attenuation）。 */
    windAt(s) {
      if (Math.abs(s - gapS) < 7) return 0.3;
      if (s < segmentS[1]) return 0.8;
      if (s < segmentS[2]) return 0.6;
      if (s < segmentS[3]) return 0.3;
      return 0.8;
    },
  };
}
