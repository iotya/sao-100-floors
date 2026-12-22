// 大舞台的板：44×36 m，49×20 片，全部正音。用與萬板原同一種 plate 物件，id 前綴 s-。
import { TEMPLE } from '../config/zones.js';
import { bandOf } from '../config/field-spec.js';
import { hash2 } from './rng.js';

export function createStageBoards() {
  const S = TEMPLE.stage, nx = 49, ny = 20, cw = (S.x1 - S.x0) / nx, cd = (S.y1 - S.y0) / ny, plates = [];
  for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
    plates.push({
      id: `s-${ix}-${iy}`, ix, iy, x: S.x0 + (ix + 0.5) * cw, y: S.z, z: -(S.y0 + (iy + 0.5) * cd),
      material: 'wood', state: 'tuned', band: bandOf(S.z), cents: Math.round((hash2(ix, iy, 311) * 2 - 1) * 30), lip: 0,
    });
  }
  return {
    plates, cell: { x: cw, y: cd },
    plateAt(x, z) {
      const ix = Math.floor((x - S.x0) / cw), iy = Math.floor((-z - S.y0) / cd);
      return ix >= 0 && ix < nx && iy >= 0 && iy < ny ? plates[iy * nx + ix] : null;
    },
    byId: (id) => plates.find((p) => p.id === id) ?? null,
  };
}
