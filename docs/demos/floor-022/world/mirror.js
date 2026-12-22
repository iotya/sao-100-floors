// Planar mirror for the fine quality step: a small picture of the shore, trees, houses and pier seen from below the lake.
// The sky stays with the cube map, so the mirror holds only solid things with alpha.
import * as T from 'three';
import { LOOK } from './look.js';

export function createMirror(renderer, scene) {
  const M = LOOK.mirror, target = new T.WebGLRenderTarget(M.size, 360, { type: T.HalfFloatType }), cam = new T.PerspectiveCamera(), matrix = new T.Matrix4(), plane = new T.Plane(), clip = new T.Vector4(), q = new T.Vector4(), clear = new T.Color();
  const bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), look = new T.Vector3(), up = new T.Vector3(); let frame = 0;
  target.texture.name = 'lake-mirror';
  return {
    target, matrix,
    resize(aspect) { const w = aspect >= 1 ? M.size : Math.round(M.size * aspect), h = aspect >= 1 ? Math.round(M.size / aspect) : M.size; target.setSize(w, h); },
    /** hidden: objects left out of the reflection. Runs on every second call. */
    render(camera, hidden) {
      if (frame++ % M.every) return false;
      cam.projectionMatrix.copy(camera.projectionMatrix); camera.updateMatrixWorld();
      cam.position.setFromMatrixPosition(camera.matrixWorld); cam.position.y *= -1;
      camera.getWorldDirection(look); look.y *= -1; up.set(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(new T.Quaternion())); up.y *= -1; up.negate();
      cam.up.copy(up); look.add(cam.position); cam.lookAt(look); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      matrix.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      plane.setFromNormalAndCoplanarPoint(new T.Vector3(0, 1, 0), new T.Vector3(0, 0.01, 0)).applyMatrix4(cam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const p = cam.projectionMatrix; q.x = (Math.sign(clip.x) + p.elements[8]) / p.elements[0]; q.y = (Math.sign(clip.y) + p.elements[9]) / p.elements[5]; q.z = -1; q.w = (1 + p.elements[10]) / p.elements[14]; clip.multiplyScalar(2 / clip.dot(q));
      p.elements[2] = clip.x; p.elements[6] = clip.y; p.elements[10] = clip.z + 1; p.elements[14] = clip.w; cam.projectionMatrixInverse.copy(p).invert();
      const seen = hidden.map(o => o.visible), rt = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, bg = scene.background, alpha = renderer.getClearAlpha(); renderer.getClearColor(clear);
      for (const o of hidden) o.visible = false; renderer.shadowMap.autoUpdate = false; scene.background = null;
      renderer.setRenderTarget(target); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
      renderer.setRenderTarget(rt); renderer.setClearColor(clear, alpha); renderer.shadowMap.autoUpdate = auto; scene.background = bg; hidden.forEach((o, i) => { o.visible = seen[i]; });
      return true;
    },
    dispose() { target.dispose(); },
  };
}
