// 可互動的東西：三名 NPC、六片樣板、告示、石標、登層鋼柱的門。
import { NPC_SPOTS, SAMPLE_BOARDS } from './world-plan.js';
import { FIELD } from '../config/field-spec.js';
import { LIFT } from '../config/zones.js';

export function createPlaces({ plan, quest }) {
  const spot = (id, x, y, range, prompt, use, extra) => ({ id, x, z: -y, range, prompt, use, ...extra });
  const samples = ['shop', 'rack'].flatMap((where) => SAMPLE_BOARDS[where].map(([x, y, z], i) => ({
    id: `${where}-${i}`, x, y: z + (where === 'shop' ? 0.79 : 1.05), z: -y, material: 'wood', state: SAMPLE_BOARDS.states[i], band: 5, cents: 0, sample: true,
  })));
  let survey = quest.survey();
  const markers = FIELD.markers.map(([x, y]) => ({ x, z: -y }));
  return {
    samples,
    get survey() { return survey; },
    refreshSurvey() { survey = quest.survey(); return survey; },
    sampleNear(p) { let best = null, d = 1.7; for (const s of samples) { const q = Math.hypot(s.x - p.x, s.z - p.z); if (q < d && Math.abs(s.y - p.y) < 2) { d = q; best = s; } } return best; },
    /** 離玩家最近、還沒量完的石標（12 m 內），給 HUD 顯示進度。 */
    markerNear(p) { let best = null; markers.forEach((m, i) => { const d = Math.hypot(m.x - p.x, m.z - p.z); if (d < 18 && (!best || d < best.d)) best = { i, d, ...survey[i] }; }); return best; },
    candidates(p, { talk, tap, emit, bossDone }) {
      const list = [
        ...Object.entries(NPC_SPOTS).map(([id, s]) => spot(`npc-${id}`, s.pos[0], s.pos[1], id === 'soji' ? 3.1 : 2.6, `prompt.talk.${id}`, () => talk(id), { y: s.pos[2] })),
        ...samples.map((s) => spot(`sample-${s.id}`, s.x, -s.z, 1.7, 'prompt.sample', () => tap(s), { y: s.y - 0.8 })),
        spot('notice', 9.2, 256.2, 1.9, 'prompt.read', () => emit('ui-read', { key: 'notice.entry' }), { y: 8 }),
        ...(bossDone ? [spot('column-door', ...LIFT.at(-0.2), 1.9, 'prompt.column', () => emit('ui-finish'), { y: 42 })] : []),
      ];
      const f = { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) };
      return list.filter((c) => Math.abs(c.y - p.y) < 1.6).map((c) => {
        const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz), facing = d < 0.8 || (dx * f.x + dz * f.z) / d > 0.35;
        return { id: c.id, distance: d, range: c.range, prompt: c.prompt, available: facing, use: c.use };
      });
    },
    ground: plan.groundAt,
  };
}
