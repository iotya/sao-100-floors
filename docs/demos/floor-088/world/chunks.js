// 把大網格切成一格一格，讓視錐與陰影剔除有作用；遠處的格子可以換成簡單幾何。
import * as THREE from 'three';

const cellOf = (x, z, size) => `${Math.floor(x / size)},${Math.floor(z / size)}`;

/** 去掉朝下的面：鋪在地上的東西看不到底。 */
export function dropBottom(g) {
  const n = g.attributes.normal, keep = []; for (let i = 0; i < n.count; i += 3) if (n.getY(i) > -0.3) keep.push(i, i + 1, i + 2);
  g.setIndex(keep); return g;
}

/**
 * 依位置把一個 InstancedMesh 拆成數個，加進 parent。
 * far：遠處用的幾何（局部外框要相同）；farAt：格子邊緣距玩家幾公尺以外就換。
 * 回傳 { meshes, slot(i) → { mesh, i }, update(p), setCast(b) }。
 */
export function splitInstanced(source, parent, { size = 40, far = null, farAt = 36 } = {}) {
  const cells = new Map(), m = new THREE.Matrix4(), c = new THREE.Color(), slots = new Array(source.count), e = m.elements;
  for (let i = 0; i < source.count; i++) { source.getMatrixAt(i, m); const k = cellOf(e[12], e[14], size); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); }
  const near = source.geometry, meshes = [...cells.values()].map((list, n) => {
    const mesh = new THREE.InstancedMesh(near, source.material, list.length);
    list.forEach((from, i) => { source.getMatrixAt(from, m); mesh.setMatrixAt(i, m); if (source.instanceColor) { source.getColorAt(from, c); mesh.setColorAt(i, c); } slots[from] = { mesh, i }; });
    mesh.name = `${source.name}#${n}`; mesh.castShadow = source.castShadow; mesh.receiveShadow = source.receiveShadow; mesh.computeBoundingSphere(); parent.add(mesh); return mesh;
  });
  source.dispose();
  return {
    meshes, slot: (i) => slots[i], setCast(on) { for (const k of meshes) k.castShadow = on; },
    update(p) { if (far) for (const k of meshes) { const s = k.boundingSphere, d = Math.hypot(s.center.x - p.x, s.center.z - p.z) - s.radius; k.geometry = d > farAt ? far : near; } },
  };
}

/** 把一個合併過的靜態網格依三角形中心分格；各格共用同一份頂點資料，只有索引不同。 */
export function splitMerged(source, parent, size = 40) {
  const g = source.geometry, pos = g.attributes.position, idx = g.index, n = (idx ? idx.count : pos.count) / 3, at = (i) => (idx ? idx.getX(i) : i), cells = new Map();
  for (let t = 0; t < n; t++) {
    const a = at(t * 3), b = at(t * 3 + 1), c = at(t * 3 + 2), k = cellOf((pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3, size);
    if (!cells.has(k)) cells.set(k, []); cells.get(k).push(a, b, c);
  }
  const box = new THREE.Box3(), v = new THREE.Vector3();
  source.removeFromParent();
  return [...cells.values()].map((list, i) => {
    const part = new THREE.BufferGeometry(); for (const [name, attribute] of Object.entries(g.attributes)) part.setAttribute(name, attribute);
    part.setIndex(list); box.makeEmpty(); for (const q of list) box.expandByPoint(v.fromBufferAttribute(pos, q)); part.boundingBox = box.clone(); part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(part, source.material); mesh.name = `${source.name}#${i}`; mesh.castShadow = source.castShadow; mesh.receiveShadow = source.receiveShadow; parent.add(mesh); return mesh;
  });
}
