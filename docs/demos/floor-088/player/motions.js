// 手的動作表。座標是鏡頭空間（x 右、y 上、−z 前）；hand 是柄心，blade 是劍尖方向，edge 是刃口朝向。
// 時間軸單位為秒，命中的那一格（hit）對齊 combat/player-combat.js 的判定時間，由測試核對。
import * as THREE from 'three';

const V = (a) => new THREE.Vector3(...a);
/** 由劍尖與刃口方向組出握持座標的姿勢。 */
export function pose(hand, blade, edge) {
  const y = V(blade).normalize(), z = V(edge).multiplyScalar(-1), x = new THREE.Vector3(); z.addScaledVector(y, -z.dot(y)).normalize(); x.crossVectors(y, z);
  return { p: V(hand), q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)) };
}

export const RIGHT = {
  rest: pose([0.205, -0.178, -0.45], [-0.24, 0.72, -0.62], [-0.1, -0.35, -1]),
  low: pose([0.34, -0.62, -0.3], [-0.5, -0.5, -0.5], [0, -1, -0.4]),
  sheathe: pose([-0.1, -0.5, -0.34], [-0.45, -0.45, 0.6], [0, -1, -0.4]),
  tuck: pose([0.3, -0.27, -0.38], [0.2, 0.75, -0.5], [0, -0.3, -1]),
  // 一段：右上到左下的袈裟
  s1a: pose([0.37, 0.03, -0.36], [0.42, 0.85, 0.2], [-0.5, 0.2, -0.85]), s1m: pose([0.17, -0.12, -0.5], [-0.12, 0.2, -1], [-0.8, -0.6, 0]), s1b: pose([-0.13, -0.215, -0.46], [-0.86, 0.02, -0.52], [-0.3, -0.75, 0.5]),
  // 二段：左到右的橫斬，手背朝上
  s2a: pose([-0.2, -0.2, -0.38], [-0.92, 0.28, -0.1], [-0.1, 0.1, -1]), s2m: pose([0.13, -0.19, -0.52], [-0.06, 0.14, -1], [1, 0.05, 0]), s2b: pose([0.38, -0.2, -0.42], [0.88, 0.14, -0.4], [0.35, 0, 0.9]),
  // 三段：正上往下劈
  s3a: pose([0.2, 0.13, -0.33], [-0.08, 0.72, 0.68], [0, 0.65, -0.75]), s3m: pose([0.15, -0.16, -0.52], [-0.08, 0.3, -1], [0, -1, -0.3]), s3b: pose([0.13, -0.26, -0.54], [-0.1, -0.06, -1], [0, -0.9, 0.42]),
  // 板目三連：低掃、逆袈裟、雙手劈
  k0: pose([0.36, -0.15, -0.4], [0.86, 0.3, 0.1], [0.1, 0.1, -1]), k1m: pose([0.17, -0.22, -0.55], [-0.1, 0.02, -1], [-1, 0, 0]), k1b: pose([-0.19, -0.2, -0.44], [-0.93, 0.06, -0.34], [-0.2, -0.1, 0.95]),
  k2m: pose([0.14, -0.21, -0.55], [-0.02, 0.3, -1], [0.75, 0.65, 0]), k2b: pose([0.38, -0.02, -0.42], [0.7, 0.65, -0.3], [0.5, 0.3, 0.8]),
  k3a: pose([0.12, 0.2, -0.32], [0, 0.62, 0.78], [0, 0.78, -0.62]), k3m: pose([0.1, -0.2, -0.56], [-0.05, 0.22, -1], [0, -1, -0.2]), k3b: pose([0.1, -0.26, -0.56], [-0.08, -0.1, -1], [0, -0.85, 0.5]),
  guard: pose([0.27, -0.215, -0.42], [-0.93, 0.36, -0.12], [0, 0.35, -1]), parry: pose([0.2, -0.11, -0.54], [-0.72, 0.66, -0.3], [-0.2, 0.3, -1]), jolt: pose([0.29, -0.27, -0.33], [-0.86, 0.46, 0.02], [0, 0.2, -1]),
  hurt: pose([0.34, -0.31, -0.33], [0.3, 0.62, -0.5], [-0.2, -0.3, -1]),
};
// 左手的 +Y 是鞘尾（或木片、瓶口）
export const LEFT = {
  low: pose([-0.36, -0.62, -0.3], [-0.2, -0.35, 0.9], [0, -1, 0]),
  hip: pose([-0.335, -0.335, -0.42], [-0.16, -0.42, 0.88], [-0.15, -0.9, -0.4]),
  lift: pose([-0.27, -0.25, -0.36], [0.2, 0.05, -1], [0, -1, 0]), strike: pose([-0.2, -0.29, -0.62], [0.16, 0.24, -1], [0, -1, -0.2]),
  chipHold: pose([-0.27, -0.17, -0.42], [0.12, 0.9, -0.2], [0.3, 0, -1]), chipBack: pose([-0.31, -0.13, -0.3], [-0.1, 0.8, 0.5], [0.3, 0.3, -1]), chipOut: pose([-0.13, -0.19, -0.62], [0.2, 0.2, -1], [0.3, -0.9, 0]),
  drinkUp: pose([-0.19, -0.15, -0.38], [0.12, 0.96, -0.1], [0.4, 0, -1]), drink: pose([-0.13, -0.13, -0.3], [0.22, 0.5, 0.84], [0.2, 0.9, -0.3]),
  crystal: pose([-0.22, -0.17, -0.42], [0.1, 0.98, -0.1], [0.4, 0, -1]), crush: pose([-0.19, -0.2, -0.46], [0.4, 0.88, -0.2], [0.4, 0, -1]),
};
const smooth = (t) => t * t * (3 - 2 * t), inn = (t) => t * t, out = (t) => 1 - (1 - t) ** 2;
/** 每格：[到達時間, 姿勢, 緩動]；第一格之前從動作開始時的姿勢接過來。 */
export const TRACKS = {
  slash1: { hits: [0.17], keys: [[0.085, 's1a', smooth], [0.17, 's1m', inn], [0.235, 's1b', out], [0.34, 's1b', null], [0.52, 'rest', smooth]] },
  slash2: { hits: [0.17], keys: [[0.08, 's2a', smooth], [0.17, 's2m', inn], [0.235, 's2b', out], [0.34, 's2b', null], [0.52, 'rest', smooth]] },
  slash3: { hits: [0.17], keys: [[0.09, 's3a', smooth], [0.17, 's3m', inn], [0.225, 's3b', out], [0.37, 's3b', null], [0.6, 'rest', smooth]] },
  skill: { hits: [0.3, 0.48, 0.72], both: [0.5, 1.04], keys: [[0.2, 'k0', smooth], [0.3, 'k1m', inn], [0.36, 'k1b', out], [0.4, 'k1b', null], [0.48, 'k2m', inn], [0.535, 'k2b', out], [0.64, 'k3a', smooth], [0.72, 'k3m', inn], [0.775, 'k3b', out], [1.0, 'k3b', null], [1.37, 'rest', smooth]] },
  parry: { hits: [0.05], keys: [[0.05, 'parry', out], [0.14, 'parry', null], [0.34, 'guard', smooth]] },
  jolt: { hits: [0.04], keys: [[0.04, 'jolt', out], [0.24, 'guard', smooth]] },
  hurt: { hits: [0.06], keys: [[0.06, 'hurt', out], [0.16, 'hurt', null], [0.36, 'rest', smooth]] },
  // 左手
  tap: { hits: [0.6], keys: [[0.3, 'lift', smooth], [0.42, 'lift', null], [0.6, 'strike', inn], [0.7, 'strike', null], [0.95, 'low', smooth]] },
  throw: { hits: [0.07], keys: [[0.07, 'chipOut', out], [0.16, 'chipOut', null], [0.4, 'low', smooth]] },
  drink: { hits: [0.34], keys: [[0.2, 'drinkUp', smooth], [0.34, 'drink', smooth], [0.52, 'drink', null], [0.72, 'low', smooth]] },
  crystal: { hits: [0.5], keys: [[0.2, 'crystal', smooth], [0.42, 'crystal', null], [0.5, 'crush', inn], [0.75, 'low', smooth]] },
};
export const trackEnd = (name) => TRACKS[name].keys.at(-1)[0];
/** 取時間 t 的姿勢寫進 o；from 是動作開始那一刻的姿勢。 */
export function sample(name, table, t, from, o) {
  let a = from, t0 = 0;
  for (const [t1, key, ease] of TRACKS[name].keys) {
    const b = table[key];
    if (t < t1) { const k = ease ? ease(Math.max(0, (t - t0) / (t1 - t0))) : 1; o.p.lerpVectors(a.p, b.p, k); o.q.slerpQuaternions(a.q, b.q, k); return o; }
    a = b; t0 = t1;
  }
  o.p.copy(a.p); o.q.copy(a.q); return o;
}
