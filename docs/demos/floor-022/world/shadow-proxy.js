// Plain volumes that cast the shadows of the detailed log walls and boards. Not visible: they write no colour or depth.
import * as T from 'three';
import { ALL_HOUSES, DECKS } from '../logic/layout.js';
import { HOUSE } from '../logic/floor-data.js';
import { canEnter } from '../logic/house-plan.js';
import { polyAt, polyLength } from '../logic/geom2d.js';
import { GeoBuilder } from './geo-builder.js';
import { roofRise } from './houses.js';

export function createShadowProxy() {
  const b = new GeoBuilder();
  for (const h of ALL_HOUSES) {
    if (canEnter(h)) continue; // the open cabin casts with its real windows
    const base = p => { const [x, y] = h.at(p[0], p[1]); return [x, y, h.floorZ + p[2]]; }, rise = roofRise(h), a = h.pitch * Math.PI / 180, W = h.w / 2, D = h.d / 2, eave = HOUSE.eave * Math.cos(a), drop = HOUSE.eave * Math.sin(a), f0 = -D - 0.55, f1 = D + (h.porch ? h.porch + 0.4 : 0.55), top = HOUSE.wall + rise + 0.24;
    b.frame(base); b.block([0, 0, (HOUSE.wall - h.foundation - 0.4) / 2], [h.d + 0.02, h.w + 0.02, HOUSE.wall + h.foundation + 0.4], { skip: 'W' });
    for (const s of [-1, 1]) for (const lift of [0, -0.1]) b.face([[f0, 0, top + lift], [f1, 0, top + lift], [f1, s * (W + eave), HOUSE.wall + 0.2 - drop + lift], [f0, s * (W + eave), HOUSE.wall + 0.2 - drop + lift]], [[0, 0], [1, 0], [1, 1], [0, 1]], { toward: [0, s * 0.5 * (lift ? -1 : 1), lift ? -1 : 1] });
    for (const f of [-D + 0.1, D - 0.1]) for (const s of [-1, 1]) b.face([[f, -W, HOUSE.wall], [f, W, HOUSE.wall], [f, 0, HOUSE.wall + rise]], [[0, 0], [1, 0], [0.5, 1]], { toward: [s, 0, 0] });
    if (h.porch) { b.block([D + h.porch / 2, 0, -0.1], [h.porch, h.w - 0.7, 0.16], {}); for (const s of [-1, 1]) b.tube([D + h.porch - 0.18, s * (W - 0.45), -0.6], [D + h.porch - 0.18, s * (W - 0.45), HOUSE.wall + 0.1], 0.1, 0.1, { sides: 6 }); }
    const hot = h.chimney === 'l' ? -1 : 1; if (h.chimney) { b.block([0, hot * (W + 0.34), 0.4], [1.46, 0.98, 3.3], {}); b.block([0, hot * (W + 0.34), (top + 3) / 2], [0.9, 0.86, top + HOUSE.chimney.above - 1.2], {}); }
    if (h.annex) { const r = -hot; b.block([-D + 1.5, r * (W + h.annex / 2), 0.7], [2.6, h.annex, 2.6], {}); b.face([[-D - 0.1, r * W, 2.45], [-D + 5.3, r * W, 2.45], [-D + 5.3, r * (W + h.annex + 0.3), 1.8], [-D - 0.1, r * (W + h.annex + 0.3), 1.8]], [[0, 0], [1, 0], [1, 1], [0, 1]], { toward: [0, 0, 1] }); }
  }
  b.frame(null);
  for (const d of DECKS) {
    if (d.id === 'logBridge') continue; const slab = (c, u, v, z) => b.box([...c, z - 0.03], [...u, 0], [...v, 0], [0, 0, 0.022]);
    if (d.kind === 'rect') { slab([d.x, d.y], [d.ux * d.hu, d.uy * d.hu], [-d.uy * d.hv, d.ux * d.hv], d.z); continue; }
    const L = polyLength(d.pts), n = Math.ceil(L / 2); for (let i = 0; i < n; i++) { const p = polyAt(d.pts, L * i / n), q = polyAt(d.pts, L * (i + 1) / n), l = Math.hypot(q.x - p.x, q.y - p.y) || 1, u = [(q.x - p.x) / 2, (q.y - p.y) / 2]; slab([(p.x + q.x) / 2, (p.y + q.y) / 2], u, [-u[1] / l * 2 * d.half, u[0] / l * 2 * d.half], d.ramp ? d.z + (d.z1 - d.z) * (i + 0.5) / n : d.z); }
  }
  const g = b.build('shadow-proxy'), m = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), mesh = new T.Mesh(g, m); g.deleteAttribute('aux'); g.deleteAttribute('color'); g.deleteAttribute('uv');
  m.name = 'f022-shadow-proxy'; m.shadowSide = T.DoubleSide; mesh.castShadow = true; mesh.name = 'shadow-proxy';
  return mesh;
}
