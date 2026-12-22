// ai_assisted: true · ai_role: 怪物行為、程式化模型與動作 · human_curator: "@iotya" · human_reviewed: false
// 規格裡的出生點轉成邏輯層要的格式（Three 座標）。createCreatures 沒收到 spawns 時用這份。
import { FIELD } from '../config/field-spec.js';
import { THOUSAND_GATES } from '../config/zones.js';
import { toThree } from '../logic/coords.js';

const flat = ([x, y]) => { const p = toThree(x, y); return { x: p.x, z: p.z }; };

export function demoSpawns() {
  const [px, py, pz] = FIELD.owl.perch, { ambush, line, width } = THOUSAND_GATES;
  const seg = line.findIndex((p, i) => i > 0 && p[1] >= ambush.y), a = flat(line[seg - 1]), b = flat(line[seg]);
  const len = Math.hypot(b.x - a.x, b.z - a.z), along = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
  // 規格的伏擊點偏離中線約 1 m；投影到中線上，兩隻才會各躲在一側的柱間。
  const at = flat([ambush.x, ambush.y]), s = (at.x - a.x) * along.x + (at.z - a.z) * along.z;
  return {
    packs: FIELD.packs.map(p => ({ id: p.id, size: p.size, ...flat(p.route[0]), route: p.route.map(flat), roam: p.roam, dwell: p.dwell })),
    owl: { id: 'owl', ...toThree(px, py, pz) },
    nests: FIELD.nests.map((n, i) => ({ id: `nest-${i + 1}`, ...flat(n), mites: FIELD.mitesPerNest })),
    ambush: { id: 'ambush', size: ambush.weasels, x: a.x + along.x * s, z: a.z + along.z * s, trigger: ambush.trigger, along, hide: width / 2 + 0.35 },
    safe: { ...flat(FIELD.chain.line[0]), z: -250, radius: FIELD.safeRadius },
  };
}
