// One frame: optional lake mirror, then the shared cinema pipeline or a plain render. Counts every pass.
import * as T from 'three';
import { createAincradCinemaPipeline } from '../../floor-001/aincrad-lighting.js';
import { LOOK } from './look.js';
import { createMirror } from './mirror.js';

/** The shared pipeline keeps its scene in 8 bits, which bands at night. Its first depth target becomes half float. */
function halfFloatRenderer(renderer) {
  return new Proxy(renderer, {
    get(target, key) {
      if (key === 'setRenderTarget') return (rt, ...a) => { if (rt?.depthTexture && !rt.userData?.f022) { rt.texture.type = T.HalfFloatType; (rt.userData ??= {}).f022 = true; } return target.setRenderTarget(rt, ...a); };
      const v = Reflect.get(target, key, target); return typeof v === 'function' ? v.bind(target) : v;
    },
    set(target, key, v) { return Reflect.set(target, key, v, target); },
  });
}

export function createFrame({ renderer, camera, world, sky, quality, hdr = LOOK.hdrTarget }) {
  renderer.info.autoReset = false;
  const pipeline = quality.pipeline ? createAincradCinemaPipeline(hdr ? halfFloatRenderer(renderer) : renderer, camera) : null, mirror = quality.mirror ? createMirror(renderer, world.scene) : null;
  // 'pipeline' | 'direct (quality)' | 'direct (no WebGL2)': readable in the review handle
  const mode = pipeline ? 'pipeline' : quality.pipeline ? 'direct (no WebGL2)' : 'direct (quality)';
  renderer.toneMapping = pipeline ? T.NoToneMapping : T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  if (mirror) { mirror.resize(camera.aspect); const u = world.lake.uniforms; u.uMirror.value = mirror.target.texture; u.uMirrorMatrix.value = mirror.matrix; u.uMirrorOn.value = 1; } else world.lake.uniforms.uMirrorOn.value = 0;
  let last = { draws: 0, triangles: 0 };
  return {
    mode, pipeline, mirror,
    setMood(period) { pipeline?.setMood(period); },
    resize() { mirror?.resize(camera.aspect); },
    render() {
      renderer.info.reset();
      if (mirror) mirror.render(camera, world.mirrorHidden(sky?.group));
      if (pipeline) pipeline.render(world.scene, camera); else { renderer.setRenderTarget(null); renderer.render(world.scene, camera); }
      last = { draws: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      return last;
    },
    get stats() { return last; },
    dispose() { pipeline?.dispose(); mirror?.dispose(); },
  };
}
