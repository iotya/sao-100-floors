// What leans on, stands by or hangs from each house: firewood, barrels, creels, nets, timber, the registry hut's ledger board (a picture, no words).
import { PALETTE } from '../logic/palette.js';
import { HOUSE } from '../logic/floor-data.js';
import { lerp } from '../logic/noise.js';
import { linear, scaleRgb } from './geo-builder.js';
import { LAYER } from './textures.js';

const P = k => linear(PALETTE[k]);

/** Split firewood stacked against a wall. origin = lower corner, along u (frame vector), depth along n. */
export function stackWood(b, r, o, u, n, len, high) {
  const step = 0.125; b.ao = 0.9;
  for (let j = 0; j * step * 0.9 < high; j++) for (let i = 0; i * step < len; i++) {
    if (j * step * 0.9 > high * (0.82 + 0.18 * Math.sin(i * 0.7)) || r() < 0.03) continue;
    const a = i * step + (j % 2) * step / 2, z = 0.06 + j * step * 0.9, d = 0.34 + 0.06 * r(), p = [o[0] + u[0] * a, o[1] + u[1] * a, o[2] + z], out = (r() - 0.5) * 0.05;
    b.set({ layer: LAYER.bark, color: scaleRgb(P('trunk'), 0.95 + 0.6 * r()) });
    b.tube([p[0] + n[0] * (0.03 + out), p[1] + n[1] * (0.03 + out), p[2]], [p[0] + n[0] * (0.03 + out + d), p[1] + n[1] * (0.03 + out + d), p[2]], 0.052 + 0.014 * r(), 0.058, { sides: 5, front: true, ends: scaleRgb(P('logEnd'), 0.7 + 0.45 * r()), off: r() });
  }
}

export function barrel(b, p, rad = 0.29, h = 0.78) {
  const [f, r, z] = p, hoop = [0.12, 0.34, 0.66, 0.88];
  b.set({ layer: LAYER.plank, color: scaleRgb(P('logSun'), 0.8), ao: 0.95 }); const N = 5; let prev = null;
  for (let k = 0; k <= N; k++) { const t = k / N, q = [f, r, z + h * t], R = rad * (0.86 + 0.14 * Math.sin(Math.PI * t)); if (prev) b.tube(prev.q, q, prev.R, R, { sides: 12, grain: 0.9 }); prev = { q, R }; }
  b.set({ layer: LAYER.plain, color: P('iron') }); for (const t of hoop) { const R = rad * (0.86 + 0.14 * Math.sin(Math.PI * t)) + 0.006; b.tube([f, r, z + h * t - 0.018], [f, r, z + h * t + 0.018], R, R, { sides: 12 }); }
  b.set({ layer: LAYER.plain, color: scaleRgb(P('waterDeep'), 0.55), ao: 0.8 }); disc(b, [f, r, z + h * 0.93], rad * 0.84, 12);
}
export function disc(b, c, R, n) { for (let k = 0; k < n; k++) { const a = k / n * 6.2832, d = (k + 1) / n * 6.2832; b.face([c, [c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R, c[2]], [c[0] + Math.cos(d) * R, c[1] + Math.sin(d) * R, c[2]]], [[0.5, 0.5], [0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)], [0.5 + 0.5 * Math.cos(d), 0.5 + 0.5 * Math.sin(d)]], { toward: [0, 0, 1] }); } }

function creel(b, p) { // woven fish basket
  b.set({ layer: LAYER.weave, color: scaleRgb(P('rope'), 0.95), ao: 0.95 }); const [f, r, z] = p;
  b.tube([f, r, z], [f, r, z + 0.24], 0.17, 0.215, { sides: 11, grain: 1.4 }); b.tube([f, r, z + 0.24], [f, r, z + 0.38], 0.215, 0.13, { sides: 11, grain: 1.4 }); b.tube([f, r, z + 0.38], [f, r, z + 0.44], 0.13, 0.15, { sides: 11, grain: 1.4 });
  b.color = scaleRgb(P('chink'), 0.6); disc(b, [f, r, z + 0.4], 0.125, 11);
}

/** An open ledger with entry lines, 1.15 x 0.56 m, centred on (r, z) and facing out of the front wall at f. */
function registrySign(b, f, r, z) {
  b.set({ layer: LAYER.plank, color: scaleRgb(P('plankNew'), 1.25), ao: 1 }); b.box([f, r, z], [0, 0.575, 0], [0, 0, 0.28], [0.022, 0, 0], { chamfer: 0.01 });
  const bar = (r0, z0, r1, z1, w = 0.016) => { const dr = (r1 - r0) / 2, dz = (z1 - z0) / 2, l = Math.hypot(dr, dz); b.box([f + 0.024, r + (r0 + r1) / 2, z + (z0 + z1) / 2], [0, dr, dz], [0, -dz / l * w, dr / l * w], [0.006, 0, 0], { skip: 'w' }); };
  b.set({ layer: LAYER.plain, color: scaleRgb(P('logOld'), 0.16) });
  bar(0, -0.19, 0, 0.13, 0.014);
  for (const s of [-1, 1]) {
    bar(0, 0.13, s * 0.36, 0.19); bar(0, -0.19, s * 0.36, -0.13); bar(s * 0.36, -0.14, s * 0.36, 0.2); // page
    for (let k = 0; k < 4; k++) { const y = 0.075 - k * 0.062; bar(s * 0.055, y, s * (k === 3 && s > 0 ? 0.17 : 0.3), y + (k === 3 && s > 0 ? 0.018 : 0.04), 0.009); } // entries, the last one half written
  }
  b.set({ layer: LAYER.plain, color: P('iron') }); for (const s of [-1, 1]) b.tube([f - 0.05, r + s * 0.5, z], [f + 0.034, r + s * 0.5, z], 0.018, 0.018, { sides: 6, ends: P('iron') });
}
export function houseExtras(b, h, r, opens) {
  const cool = h.chimney === 'l' ? 1 : -1, wallR = cool * (h.w / 2 + 0.05), ground = -h.foundation + 0.02, front = h.d / 2;
  const door = opens.find(o => o.type === 'door'), beside = door.u > 0 ? door.u - 0.95 : door.u + 0.95;
  if (h.registry) { // board over the door with a ledger burnt into it: a registry, in a picture. Wording is left to the keeper (signText)
    registrySign(b, front + 0.07, door.u, HOUSE.wall + 0.36);
    stackWood(b, r, [-front - 0.1, -1.9, ground], [0, 1, 0], [-1, 0, 0], 2.7, 1.15);
    b.set({ layer: LAYER.plank, color: scaleRgb(P('plank'), 0.9) }); b.block([front + 0.36, -0.35, -0.12], [0.55, 1.5, 0.06], { chamfer: 0.01 });
    return;
  }
  if (h.extra === 'woodpile') {
    const f0 = h.annex ? -front + 0.6 : -front + 1.0; stackWood(b, r, [f0, wallR + (h.annex ? cool * 0.1 : 0), ground], [1, 0, 0], [0, cool, 0], h.annex ? 3.6 : 2.6, h.annex ? 1.5 : 1.1);
    barrel(b, [front + 0.42, beside > 0 ? h.w / 2 - 0.85 : -h.w / 2 + 0.85, 0], 0.24, 0.6);
  } else if (h.extra === 'barrel') {
    barrel(b, [front + 0.45, -Math.sign(door.u || 1) * -1 * (h.w / 2 - 0.9), 0]); barrel(b, [-front + 1.2, wallR + cool * 0.38, ground], 0.31, 0.84); creel(b, [front + 0.5, beside, 0]);
  } else if (h.extra === 'creel') {
    creel(b, [front + 0.4, h.enterable ? -2.2 : beside, 0]); creel(b, [front + 0.52, h.enterable ? -1.75 : beside + 0.45, 0]); stackWood(b, r, [-front + 1.2, h.enterable ? -h.w / 2 - 0.05 : wallR, ground], [1, 0, 0], [0, h.enterable ? -1 : cool, 0], 1.5, 0.8);
  } else if (h.extra === 'lumber') {
    for (let k = 0; k < 7; k++) { const u = -1.2 + k * 0.24, lean = 0.55 + 0.1 * r(), hgt = 2.1 + 0.5 * r(); b.set({ layer: LAYER.plank, color: scaleRgb(k % 3 ? P('plankNew') : P('plank'), 0.75 + 0.35 * r()), ao: 0.95 }); b.box([u, wallR + cool * (lean / 2 + 0.12), ground + hgt / 2 - 0.03], [0.02 * (r() - 0.5), -cool * lean / 2, hgt / 2], [0.09, 0, 0], [0, 0.016, 0.004], { off: k * 0.3 }); }
    b.set({ layer: LAYER.bark, color: scaleRgb(P('trunk'), 1.3) }); for (let k = 0; k < 3; k++) b.tube([-front + 0.3, wallR + cool * (0.55 + k * 0.27 - (k > 1 ? 0.4 : 0)), ground + (k > 1 ? 0.36 : 0.12)], [-front + 3.4, wallR + cool * (0.57 + k * 0.27 - (k > 1 ? 0.4 : 0)), ground + (k > 1 ? 0.36 : 0.12)], 0.13, 0.115, { sides: 9, ends: P('logEnd'), rings: 2 });
  } else if (h.extra === 'net') { // floats and a coiled rope; the net itself is an animated sheet (world/details.js)
    b.set({ layer: LAYER.weave, color: P('rope') }); for (let k = 0; k < 4; k++) for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, c = (i + 1) / 12 * 6.283, R = 0.24 - k * 0.016, o = [front + 0.45, Math.sign(beside) * 0.001 + beside, 0.025 + k * 0.042]; b.tube([o[0] + Math.cos(a) * R, o[1] + Math.sin(a) * R, o[2]], [o[0] + Math.cos(c) * R, o[1] + Math.sin(c) * R, o[2]], 0.022, 0.022, { sides: 5, grain: 3 }); }
  }
  void lerp; void HOUSE;
}
