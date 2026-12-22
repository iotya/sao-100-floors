// Instances sorted into detail levels and culled to the view each time the camera moves enough.
// Culling uses only the horizontal wedge of the view, so the water mirror sees the same set.
import * as T from 'three';

export class InstanceField {
  /** items: { m: 16 numbers, x, y, z, r }. levels: [{ geometry, material, far }] nearest first. */
  constructor(items, levels, name) {
    this.items = items; this.levels = levels;
    this.matrices = new Float32Array(items.length * 16); items.forEach((t, i) => this.matrices.set(t.m, i * 16));
    this.meshes = levels.map((l, k) => {
      const m = new T.InstancedMesh(l.geometry, l.material, Math.max(1, items.length));
      m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; m.name = `${name}-lod${k}`; m.count = 0;
      m.receiveShadow = l.receiveShadow ?? true; m.castShadow = Boolean(l.castShadow);
      return m;
    });
    this.last = null;
  }
  /** view: { x, z, fx, fz (unit heading), cos (half horizontal angle, widened) } */
  update(view, force = false) {
    const L = this.last;
    if (!force && L && Math.hypot(L.x - view.x, L.z - view.z) < 0.4 && L.fx * view.fx + L.fz * view.fz > 0.9997 && L.cos === view.cos) return;
    this.last = { ...view };
    const n = this.levels.map(() => 0), far2 = this.levels.map(l => l.far * l.far), sin = Math.sqrt(1 - view.cos * view.cos);
    for (let i = 0; i < this.items.length; i++) {
      const t = this.items[i], dx = t.x - view.x, dz = t.z - view.z, d2 = dx * dx + dz * dz;
      if (d2 > far2[far2.length - 1]) continue;
      if (view.cos > -1) { // outside the wedge by more than the object's radius
        const f = dx * view.fx + dz * view.fz, s = Math.abs(dx * view.fz - dz * view.fx);
        if (s * view.cos - f * sin > t.r) continue;
      }
      let k = 0; while (d2 > far2[k]) k++;
      const a = this.meshes[k].instanceMatrix.array, o = n[k] * 16, s = i * 16;
      for (let q = 0; q < 16; q++) a[o + q] = this.matrices[s + q];
      n[k]++;
    }
    this.meshes.forEach((m, k) => { m.count = n[k]; m.visible = n[k] > 0; m.instanceMatrix.needsUpdate = true; });
  }
}
