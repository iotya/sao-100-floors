// Teleport gate: the shared landmark model as scenery, drawn near the player; a plain outline stands in further away.
import * as T from 'three';
import { GATE } from '../logic/props-data.js';
import { TELEPORT_GATE } from '../logic/floor-data.js';
import { terrainAt } from '../logic/terrain.js';
import { PALETTE } from '../logic/palette.js';
import { GeoBuilder, linear, scaleRgb } from './geo-builder.js';
import { LAYER } from './textures.js';
import { release } from './release.js';

export const GATE_URL = '../../shared/models/landmarks/landmark_teleport_gate_arch.glb';
const NEAR = 85;

export function createGate(mats) {
  const group = new T.Group(), b = new GeoBuilder(), z = terrainAt(GATE.x, GATE.y), a = GATE.facing * Math.PI / 180, f = [Math.sin(a), Math.cos(a)], r = [f[1], -f[0]];
  group.name = 'teleport-gate'; b.frame(p => [GATE.x + f[0] * p[0] + r[0] * p[1], GATE.y + f[1] * p[0] + r[1] * p[1], z + p[2]]);
  // the model's outline in plain stone: used until the model arrives, far away, and for the shadow
  b.set({ layer: LAYER.stone, color: linear(PALETTE.gateStone) });
  for (const [h, R] of [[0.3, 4.5], [0.6, 4.0], [0.88, 3.7]]) b.tube([0, 0, h - 0.4], [0, 0, h], R, R - 0.04, { sides: 16, ends: scaleRgb(linear(PALETTE.gateStone), 0.95), grain: 0.8 });
  const H = TELEPORT_GATE.height, R = 2.15, top = H * 0.62, N = 14; for (const k of [-1, 1]) b.block([0, k * 2.25, top / 2 + 0.3], [2.4, 2.3, top - 0.6], { chamfer: 0.06 });
  for (let i = 0; i < N; i++) { const g = (i + 0.5) / N * Math.PI, c = Math.cos(g), n = Math.sin(g), w = (R + 1.0) * Math.PI / N / 2 * 1.08; b.box([0, c * R, top - 0.1 + n * R], [0, -n * w, c * w], [1.05, 0, 0], [0, c * 1.05, n * 1.05]); }
  const plain = new T.Mesh(b.build('gate-plain'), mats.structure); plain.castShadow = plain.receiveShadow = true; plain.name = 'gate-plain'; group.add(plain);
  let model = null, gone = false;
  return {
    group,
    /** loader: a GLTFLoader with the meshopt decoder. Rejects when the model cannot be read; the stand-in then stays. */
    async load(loader) {
      const g = await loader.loadAsync(GATE_URL); if (gone) { release(g.scene); return null; } model = g.scene; const box = new T.Box3().setFromObject(model), k = TELEPORT_GATE.height / (box.max.y - box.min.y);
      model.scale.setScalar(k); model.position.set(GATE.x, z - 0.02 - box.min.y * k, -GATE.y); model.rotation.y = Math.PI - a; model.name = 'gate-model';
      model.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; o.material.envMapIntensity = 1; } }); group.add(model); return { box: [box.min.toArray(), box.max.toArray()] };
    },
    update(x, y) { if (!model) return; const near = Math.hypot(x - GATE.x, y - GATE.y) < NEAR; model.visible = near; plain.material = near ? hidden(plain) : mats.structure; },
    get loaded() { return Boolean(model); },
    /** The meshes in the scene are released with it; this covers the material that is in use only near the gate, and a model still on its way. */
    dispose() { gone = true; plain.userData.ghost?.dispose(); },
  };
  function hidden(mesh) { return mesh.userData.ghost ??= new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); } // still casts the arch's shadow
}
