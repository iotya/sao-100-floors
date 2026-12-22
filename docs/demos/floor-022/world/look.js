// Every judgement-by-eye number in one place, so a review in the browser can tune the picture without hunting.
export const LOOK = {
  fov: 62, near: 0.15, far: 7000,
  // shared post pipeline: half-float scene target (no banding at night). ?hdr=0 keeps the shared 8-bit target.
  hdrTarget: true,
  sun: { dawn: 1.25, day: 1.0, dusk: 1.2 },      // multipliers on the sky module's key light
  hemi: { dawn: 2.7, day: 1.0, dusk: 1.6, night: 9 },
  env: { dawn: 2.5, day: 0.9, dusk: 1.6, night: 7.0 },
  shadow: { bias: -0.00035, normalBias: 0.045, radius: 2.2 },
  water: {
    waveHeight: 0.04, depthFull: 3.4, foamDepth: 0.22, ripple: 0.05, alpha: [0.42, 0.98],
    calm: 0.45, gusty: 1.25,          // ripple multiplier at the lowest and highest wind
    skyMix: 0.92,                     // how much of the reflected sky replaces the body colour at grazing angles
    glitter: 1.0, domeShadow: 0.055,  // daytime brightness swing beyond 150 m (environment.yaml:35), must stay under 0.06
    treeBand: 0.55,                   // darkening under the far tree line when no mirror is drawn
    lamp: 3.2,                        // window light streaks at night
  },
  mirror: { size: 640, every: 2, strength: 0.9, distort: 0.045 },
  tree: { sway: 0.026, edgeBoost: 1.35 },
  smoke: { opacity: 0.34, warm: 1.0 },
  window: { emissive: 2.4, patch: 0.42, point: 9 },
  fire: { light: 8, flame: 2.2 },
  rim: { haze: 0.3, tone: { dawn: 0.7, day: 0.8, dusk: 0.5, night: 0.8 } }, // tone: brightness of the steel
  gap: { cloud: 0.12, tint: { dawn: [1.2, 0.98, 0.8], day: [1, 1, 1], dusk: [1.55, 0.98, 0.62], night: [1, 1, 1] } }, // optical depth of the tower's cloud layer in the open strip under the rim (shared value 30 cuts out hard shapes this low); tint: its horizon haze, warm at the ends of the day
  indoorAo: 0.3,
};
