// Three places that lean on the inner workings of shared modules, which may change without notice. Each hook comes
// with a check that it really took effect: true (works), false (does not) or null (cannot tell yet).
import * as T from 'three';

const CUBE_WAIT = 60000; // ms of real time for the sky's first cube; its shader compiles in the background

/**
 * Shared sky: the open strip under the upper floor's edge. The sky writes uFogReal with copy() and then draws the
 * reflection cube from it, so tinting inside copy() keeps sky and lake alike.
 */
export function hookHaze(uniforms, cloud) {
  for (const k of ['uLayerTau', 'uFogReal']) if (!uniforms?.[k]) throw new Error(`shared sky changed: uniform ${k} not found`);
  const haze = uniforms.uFogReal.value, tint = new T.Vector3(1, 1, 1), painted = new T.Vector3(); let paints = 0;
  haze.copy = v => { haze.set(v.x, v.y, v.z).multiply(tint); painted.set(haze.x, haze.y, haze.z); paints++; return haze; };
  return {
    tint,
    /** Before every sky.update(): a new preset puts the shared value back. */
    apply() { uniforms.uLayerTau.value = cloud; },
    /** After the first sky.update(), which always computes the light. */
    check() { return paints > 0 && uniforms.uFogReal.value === haze && haze.equals(painted) && uniforms.uLayerTau.value === cloud; },
  };
}

/** Shared pipeline: it keeps its scene in 8 bits, which bands at night. Its first depth target becomes half float. */
export function hookHalfFloat(renderer) {
  let scene = null, kind = null;
  const setRenderTarget = (rt, ...a) => {
    if (rt?.depthTexture && !scene) { scene = rt; rt.texture.type = T.HalfFloatType; }
    const out = renderer.setRenderTarget(rt, ...a);
    if (rt && rt === scene && kind === null) { const gl = renderer.getContext(); kind = gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE) === gl.FLOAT; } // ask the driver what it really made
    return out;
  };
  return {
    renderer: new Proxy(renderer, {
      get(target, key) { if (key === 'setRenderTarget') return setRenderTarget; const v = Reflect.get(target, key, target); return typeof v === 'function' ? v.bind(target) : v; },
      set(target, key, v) { return Reflect.set(target, key, v, target); },
    }),
    /** After the first frame. */
    check: () => kind === true,
  };
}

/** Shared sky: the lake reflects the cube the sky captures for its own light. scene.environment tells when there is one. */
export function hookSkyCube(sky, scene, now = () => performance.now()) {
  const since = now(), cube = () => (sky.envCube?.texture?.isCubeTexture ? sky.envCube.texture : null);
  return { cube, check() { if (cube()) return true; return scene.environment || now() - since > CUBE_WAIT ? false : null; } };
}

/** Runs each check until it has an answer; reports the ones that fail. list: { name: { check, lost } }. */
export function createChecks(list, report) {
  const results = Object.fromEntries(Object.keys(list).map(k => [k, null]));
  return {
    results,
    run() { for (const [k, { check, lost }] of Object.entries(list)) if (results[k] === null && (results[k] = check()) === false) report(`shared hook ${k}`, new Error(lost)); },
  };
}
