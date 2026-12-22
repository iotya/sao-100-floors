// 場景組裝。Node 裡沒有 renderer、canvas 也能完整建出來（材質退回純色）。
import * as THREE from 'three';
import { createMaterials } from './materials.js';
import { createLanterns } from './lanterns.js';
import { createLandView } from './land-view.js';
import { createTown } from './town.js';
import { createTemple } from './temple.js';
import { createStage } from './stage.js';
import { createPlain } from './plain.js';
import { createGates } from './gates.js';
import { createSky } from './sky.js';
import { createLights } from './lights.js';
import { createAmbient } from './ambient.js';
import { createSoundRings } from './sound-rings.js';
import { createBoardDetails } from './board-details.js';
import { createNpcs } from './npc.js';
import { LOOK, QUALITY } from '../config/look.js';

/** 哪些群組在哪些地方看得到：[y 下限, y 上限]（規格 y），範圍外整組不畫。 */
const VISIBLE = { town: [-60, 262], temple: [-60, 470], stage: [-60, 700], plain: [146, 700], gates: [150, 700] };

export function createWorld(ctx, plan) {
  const quality = ctx.quality ?? QUALITY.standard, group = new THREE.Group(), mats = createMaterials(ctx);
  ctx = { ...ctx, quality, THREE };
  group.name = 'f088-world';
  const lanterns = createLanterns(ctx, mats), landView = createLandView(ctx, plan, mats);
  const town = createTown(ctx, plan, mats, lanterns), temple = createTemple(ctx, plan, mats, lanterns), stage = createStage(ctx, plan, mats);
  const plain = createPlain(ctx, plan, mats, lanterns, landView.land), gates = createGates(ctx, plan, mats, lanterns);
  lanterns.build();
  const sky = createSky(ctx), lights = createLights(quality), npcs = createNpcs(ctx, plan, mats);
  const ambient = createAmbient(ctx, plan), rings = createSoundRings(ctx, plan), details = createBoardDetails(ctx, plan, mats);
  const parts = { land: landView, town, temple, stage, plain, gates, lanterns, sky, lights, npcs, ambient, rings, details };
  for (const p of Object.values(parts)) group.add(p.group);
  return {
    group, mats, ...parts, parts,
    fog: new THREE.FogExp2(LOOK.fog, LOOK.fogDensity),
    /** state：{ player:{x,y,z}, calm, night, pixelRatio }。 */
    update(dt, state) {
      const y = -state.player.z;
      for (const [k, [a, b]] of Object.entries(VISIBLE)) parts[k].group.visible = y >= a && y <= b;
      if (plain.group.visible) plain.update(state.player, y > 190 && y < 450);
      if (gates.group.visible) gates.update(state.player, dt, state.calm);
      stage.deck.castShadow = y < 260; stage.rivets.visible = y < 480;   // 鉚釘 14 cm，300 m 外不到一個像素
      landView.update(state.player, dt);
      lights.follow(state.player, lanterns, dt, state.night);
      for (const p of [town, temple, lanterns, sky, npcs, ambient, rings, details]) p.update(dt, state);
    },
  };
}
export function countScene(root) {
  let calls = 0, triangles = 0, shadowCalls = 0, shadowTriangles = 0;
  root.traverseVisible((m) => {
    if (!m.isMesh && !m.isPoints) return;
    const g = m.geometry, n = (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3 * (m.isInstancedMesh ? m.count : 1), k = Array.isArray(m.material) ? m.material.length : 1;
    calls += k; if (m.isMesh) triangles += n;
    if (m.isMesh && m.castShadow) { shadowCalls += k; shadowTriangles += n; }
  });
  return { calls, triangles: Math.round(triangles), shadowCalls, shadowTriangles: Math.round(shadowTriangles) };
}
