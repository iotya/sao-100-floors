// Inside the open cabin: floor, hearth, table, stools, window bench, empty shelf. Nothing that says who lives here.
import { ROOM } from '../logic/house-plan.js';
import { HOUSE } from '../logic/floor-data.js';
import { PALETTE } from '../logic/palette.js';
import { lerp } from '../logic/noise.js';
import { linear, scaleRgb } from './geo-builder.js';
import { LAYER } from './textures.js';

const P = k => linear(PALETTE[k]);

export function roomParts(b, h, r) {
  const hf = h.d / 2 - 0.14, hr = h.w / 2 - 0.14, n = 31;
  for (let k = 0; k < n; k++) { // floor boards run from the door to the back wall, in two lengths
    const u = lerp(-hr, hr, (k + 0.5) / n), cut = (k % 3 - 1) * 1.1; b.set({ layer: LAYER.plank, ao: 1 });
    for (const [a, c] of [[-hf, cut - 0.003], [cut + 0.003, hf]]) { b.color = scaleRgb(P('plankNew'), 0.5 + 0.2 * r()); b.box([(a + c) / 2, u, -0.02], [(c - a) / 2, 0, 0], [0, hr / n - 0.003, 0], [0, 0, 0.02], { off: k * 0.37, skip: 'wuUvV' }); }
  }
  b.set({ layer: LAYER.plain, color: scaleRgb(P('chink'), 0.12), ao: 0.4 }); b.face([[-hf - 0.1, -hr - 0.1, -0.043], [hf + 0.1, -hr - 0.1, -0.043], [hf + 0.1, hr + 0.1, -0.043], [-hf - 0.1, hr + 0.1, -0.043]], [[0, 0], [3, 0], [3, 3], [0, 3]], { toward: [0, 0, 1] }); // dark subfloor: no meadow between the boards
  b.set({ layer: LAYER.log, ao: 1.1 }); // tie beams
  for (const f of [-2.4, 0.1, 2.5]) { b.color = scaleRgb(P('logOld'), 1.1); b.tube([f, -hr - 0.1, HOUSE.wall + 0.02], [f, hr + 0.1, HOUSE.wall + 0.02], 0.105, 0.1, { sides: 9, rings: 2 }); }

  // hearth on the south wall: stone breast with a fire opening
  const H = ROOM.hearth, back = hr, face = H.r - H.dr / 2, w = H.df / 2, st = (c, s, k = 1) => { b.set({ layer: LAYER.stone, color: scaleRgb(P('stone'), k), ao: 1 }); b.block(c, s, { grain: 0.95 }); };
  for (const s of [-1, 1]) st([H.f + s * (w - 0.17), (face + back) / 2, 0.55], [0.34, back - face, 1.1], 0.95);
  st([H.f, (face + back) / 2, 1.34], [H.df, back - face, 0.5]); st([H.f, (face + back) / 2 + 0.12, 2.35], [H.df * 0.78, back - face - 0.24, 1.55], 0.92); st([H.f, back - 0.19, 0.6], [H.df - 0.3, 0.06, 1.2], 0.09);
  st([H.f, face - 0.24, 0.045], [H.df + 0.2, 0.62, 0.09], 0.85); st([H.f, (face + back) / 2, 0.035], [H.df - 0.5, back - face, 0.07], 0.16);
  b.set({ layer: LAYER.log, color: scaleRgb(P('logSun'), 0.85), ao: 1.1 }); b.box([H.f, face - 0.07, 1.64], [w + 0.12, 0, 0], [0, 0.13, 0], [0, 0, 0.05], { chamfer: 0.012, end: P('logEnd') });
  b.set({ layer: LAYER.bark, color: scaleRgb(P('chink'), 0.9) });
  for (const [f0, f1, rr, z] of [[-0.36, 0.34, 0.08, 0.14], [-0.3, 0.36, 0.26, 0.13], [-0.27, 0.3, 0.17, 0.26]]) b.tube([H.f + f0, face + rr + 0.18, z], [H.f + f1, face + rr + 0.14, z + 0.02], 0.062, 0.055, { sides: 7, ends: scaleRgb(P('fire'), 0.5), rings: 2 });
  for (const s of [-1, 1]) { b.set({ layer: LAYER.plain, color: P('iron') }); b.tube([H.f + s * 0.27, face + 0.08, 0.08], [H.f + s * 0.27, face + 0.46, 0.08], 0.014, 0.014, { sides: 5 }); b.tube([H.f + s * 0.27, face + 0.08, 0.07], [H.f + s * 0.27, face + 0.08, 0.32], 0.015, 0.012, { sides: 5, ends: P('iron') }); }

  const wood = (k, c = 'plankNew') => b.set({ layer: LAYER.plank, color: scaleRgb(P(c), k), ao: 1.15 });
  const t = ROOM.table; // table
  for (let k = 0; k < 5; k++) { wood(0.62 + 0.12 * r()); b.box([t.f, t.r + (k - 2) * t.dr / 5, t.dz - 0.02], [t.df / 2, 0, 0], [0, t.dr / 10 - 0.002, 0], [0, 0, 0.02], { chamfer: 0.005, off: k * 0.4 }); }
  wood(0.5); for (const a of [-1, 1]) { for (const c of [-1, 1]) b.box([t.f + a * (t.df / 2 - 0.12), t.r + c * (t.dr / 2 - 0.1), t.dz / 2 - 0.02], [0, 0, t.dz / 2 - 0.02], [0.032, 0, 0], [0, 0.032, 0]); b.box([t.f + a * (t.df / 2 - 0.12), t.r, t.dz - 0.09], [0, t.dr / 2 - 0.1, 0], [0.014, 0, 0], [0, 0, 0.045]); }
  b.box([t.f, t.r, 0.2], [t.df / 2 - 0.12, 0, 0], [0, 0.02, 0], [0, 0, 0.035]);
  for (const s of ROOM.stools) { wood(0.7); b.tube([s.f, s.r, 0.41], [s.f, s.r, 0.455], 0.17, 0.165, { sides: 14, ends: scaleRgb(P('logEnd'), 0.8) }); wood(0.5); for (let k = 0; k < 3; k++) { const a = k * 2.094 + s.f; b.tube([s.f + Math.cos(a) * 0.17, s.r + Math.sin(a) * 0.17, 0], [s.f + Math.cos(a) * 0.1, s.r + Math.sin(a) * 0.1, 0.42], 0.019, 0.022, { sides: 6 }); } }

  const n2 = ROOM.bench; // window bench with a folded blanket-grey pad
  wood(0.66); for (const q of [-0.125, 0.125]) b.box([n2.f, n2.r + q, n2.dz - 0.022], [n2.df / 2, 0, 0], [0, 0.12, 0], [0, 0, 0.022], { chamfer: 0.006, off: q });
  wood(0.5); for (const a of [-1, 1]) b.box([n2.f + a * (n2.df / 2 - 0.12), n2.r, n2.dz / 2 - 0.02], [0, 0, n2.dz / 2 - 0.02], [0, n2.dr / 2 - 0.04, 0], [0.02, 0, 0]);
  b.set({ layer: LAYER.weave, color: scaleRgb(P('cloth'), 0.95) }); b.box([n2.f - 0.1, n2.r, n2.dz + 0.025], [0.48, 0, 0], [0, 0.21, 0], [0, 0, 0.028], { chamfer: 0.022, grain: 0.8 });

  const s = ROOM.shelf; // bare shelves
  wood(0.55); for (const a of [-1, 1]) b.box([s.f, s.r + a * (s.dr / 2 - 0.02), s.dz / 2], [0, 0, s.dz / 2], [s.df / 2, 0, 0], [0, 0.018, 0]);
  for (let k = 0; k < 5; k++) { wood(0.58 + 0.1 * r()); b.box([s.f, s.r, 0.12 + k * (s.dz - 0.16) / 4], [0, s.dr / 2 - 0.03, 0], [s.df / 2 - 0.01, 0, 0], [0, 0, 0.014], { off: k * 0.31 }); }
}
