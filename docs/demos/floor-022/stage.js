// Everything that depends on the picture quality: world, sky and the final frame. Rebuilt when the quality changes.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { AincradSky } from '../../shared/sky/sky-render.js';
import { createWorld } from './world/world.js';
import { createFrame } from './world/frame.js';
import { LOOK } from './world/look.js';
import { QUALITY } from './logic/quality.js';
import { msAt, periodWeights } from './logic/periods.js';

const ENV_STEP = 0.25; // seconds between refreshes of the reflected sky while the light is changing

export function createStage({ renderer, camera, preset, name, hdr, still, report }) {
  const quality = QUALITY[name], world = createWorld({ quality, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
  const sky = new AincradSky({ renderer, scene: world.scene, camera, preset, quality: quality.sky, reduceFlicker: still }); world.setSky(sky);
  // the open strip under the upper floor's edge; these two uniforms are not documented settings, so fail loudly
  for (const k of ['uLayerTau', 'uFogReal']) if (!sky.uniforms?.[k]) throw new Error(`shared sky changed: uniform ${k} not found`);
  const haze = sky.uniforms.uFogReal.value, tint = new T.Vector3(1, 1, 1);
  haze.copy = v => { haze.set(v.x, v.y, v.z).multiply(tint); return haze; }; // the sky writes this colour with copy(), then draws the reflection cube from it: tinting here keeps sky and lake alike
  function warmGap(hour) { const w = periodWeights(hour), G = LOOK.gap.tint, k = i => w.dawn * G.dawn[i] + w.day * G.day[i] + w.dusk * G.dusk[i] + w.night * G.night[i]; tint.set(k(0), k(1), k(2)); }
  const frame = createFrame({ renderer, camera, world, sky, quality, hdr }); let mood = '', envLeft = 0, gone = false;
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  world.gate.load(loader).catch(e => { if (!gone) report('teleport gate model (the plain arch stays)', e); });
  return {
    name, quality, world, sky, frame,
    /** Doors and period belong to the caller. player: { x, y, z }. */
    update(dt, t, { hour, period, moving, player }) {
      if (mood !== period) frame.setMood(mood = period);
      sky.uniforms.uLayerTau.value = LOOK.gap.cloud; warmGap(hour); sky.update(msAt(hour), dt);
      if (moving) { if ((envLeft -= dt) <= 0) { envLeft = ENV_STEP; sky.refreshLighting({ environment: true }); } } else if (envLeft) { envLeft = 0; sky.refreshLighting({ environment: true }); }
      return world.update(dt, t, { camera, player, hour });
    },
    setStill(v, reduced) { sky.setReduceFlicker(v); world.setCalm(reduced ? 0.5 : 1); },
    render: () => frame.render(),
    dispose() { gone = true; frame.dispose(); sky.dispose(); world.dispose(); },
  };
}
export const createCamera = () => { const c = new T.PerspectiveCamera(LOOK.fov, 16 / 9, LOOK.near, LOOK.far); c.rotation.order = 'YXZ'; return c; };
