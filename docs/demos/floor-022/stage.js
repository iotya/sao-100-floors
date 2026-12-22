// Everything that depends on the picture quality: world, sky and the final frame. Rebuilt when the quality changes.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { AincradSky } from '../../shared/sky/sky-render.js';
import { createWorld } from './world/world.js';
import { createFrame } from './world/frame.js';
import { createChecks, hookHaze, hookSkyCube } from './world/hooks.js';
import { LOOK } from './world/look.js';
import { QUALITY } from './logic/quality.js';
import { msAt, periodWeights } from './logic/periods.js';

const ENV_STEP = 0.25; // seconds between refreshes of the reflected sky while the light is changing

export function createStage({ renderer, camera, preset, name, hdr, still, report }) {
  const quality = QUALITY[name], world = createWorld({ quality, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
  const sky = new AincradSky({ renderer, scene: world.scene, camera, preset, quality: quality.sky, reduceFlicker: still });
  const haze = hookHaze(sky.uniforms, LOOK.gap.cloud), cube = hookSkyCube(sky, world.scene); world.setSky(sky, cube.cube);
  function warmGap(hour) { const w = periodWeights(hour), G = LOOK.gap.tint, k = i => w.dawn * G.dawn[i] + w.day * G.day[i] + w.dusk * G.dusk[i] + w.night * G.night[i]; haze.tint.set(k(0), k(1), k(2)); }
  const frame = createFrame({ renderer, camera, world, sky, quality, hdr }); let mood = '', envLeft = 0, gone = false;
  const checks = createChecks({
    haze: { check: haze.check, lost: 'the tint and cloud of the open sky strip have no effect; the shared sky writes uFogReal or uLayerTau another way now' },
    skyCube: { check: cube.check, lost: 'the lake has no sky to reflect; the shared sky keeps its cube somewhere else now (was sky.envCube)' },
    ...(frame.half ? { halfFloat: { check: frame.half.check, lost: 'the scene picture is still 8 bits, night will show bands; the shared pipeline makes its targets another way now' } } : {}),
  }, report);
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  world.gate.load(loader).catch(e => { if (!gone) report('teleport gate model (the plain arch stays)', e); });
  return {
    name, quality, world, sky, frame,
    /** Whether the hooks into shared modules took effect: { haze, skyCube, halfFloat }, each true, false or null (not known yet). */
    hooks: checks.results,
    /** Doors and period belong to the caller. player: { x, y, z }. */
    update(dt, t, { hour, period, moving, player }) {
      if (mood !== period) frame.setMood(mood = period);
      haze.apply(); warmGap(hour); sky.update(msAt(hour), dt);
      if (moving) { if ((envLeft -= dt) <= 0) { envLeft = ENV_STEP; sky.refreshLighting({ environment: true }); } } else if (envLeft) { envLeft = 0; sky.refreshLighting({ environment: true }); }
      return world.update(dt, t, { camera, player, hour });
    },
    setStill(v, reduced) { sky.setReduceFlicker(v); world.setCalm(reduced ? 0.5 : 1); },
    render() { const s = frame.render(); checks.run(); return s; },
    dispose() { gone = true; frame.dispose(); sky.dispose(); world.dispose(); },
  };
}
export const createCamera = () => { const c = new T.PerspectiveCamera(LOOK.fov, 16 / 9, LOOK.near, LOOK.far); c.rotation.order = 'YXZ'; return c; };
