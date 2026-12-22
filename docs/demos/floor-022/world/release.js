// Gives back what a scene holds on the graphics card. Three.js never does this by itself.
/** Every material of an object, also the ones used only for its shadow. */
const materialsOf = o => [o.material, o.customDepthMaterial, o.customDistanceMaterial].flat().filter(Boolean);
/** Textures a material holds, as properties or as uniforms. */
const texturesOf = m => [...Object.values(m), ...Object.values(m.uniforms ?? {}).map(u => u?.value)].flat().filter(v => v?.isTexture);

/**
 * Disposes geometries, materials, textures, instance buffers and light shadows under `root`, each once.
 * skip: an object whose whole branch belongs to someone else.
 */
export function release(root, skip = null) {
  const found = new Set(), visit = o => {
    if (o === skip) return;
    if (o.geometry) found.add(o.geometry); if (o.isInstancedMesh || o.isLight) found.add(o);
    for (const m of materialsOf(o)) { found.add(m); for (const t of texturesOf(m)) found.add(t); }
    o.children.forEach(visit);
  };
  visit(root); for (const x of found) { x.dispose(); if (x.isTexture) x.source.data?.close?.(); } // close(): decoded pictures of a loaded model
  return found.size;
}
