// 天空：共用 shared/sky 供太陽位置、日輪、日光色與環境光；本層再罩一層「星海」。
// 為什麼要補：共用天空在第 76 層以上、地平線以下畫的是雲頂，日出後也看不到星；設計要的是上下都是星。
import * as THREE from 'three';
import { LOOK, SUN_DIR } from '../config/look.js';
import { createRng } from '../logic/rng.js';
import { CEILING_Z, FLOOR_89 } from '../config/zones.js';
import { undersideCanvas } from './canvas-textures.js';

const col = (hex) => new THREE.Color(hex);
const VEIL_FRAG = /* glsl */ `
  varying vec3 vDir; uniform vec3 uZenith, uMid, uHorizon, uGlow, uAbyss, uSun; uniform float uVeil, uTime;
  float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
  void main(){
    vec3 d = normalize(vDir); float el = d.y, s = max(dot(d, uSun), 0.0);
    vec3 up = mix(uHorizon, uMid, smoothstep(0.0, 0.5, pow(max(el, 0.0), .62)));
    up = mix(up, uZenith, smoothstep(0.34, 0.95, el));
    vec3 down = mix(uHorizon * .82, uMid * .8, smoothstep(0.0, .15, -el));
    down = mix(down, uAbyss, smoothstep(.08, .62, -el));
    // 星海裡淡淡的雲氣，只在地平線以下
    vec2 q = d.xz / (abs(el) + .22) * 1.3; float neb = n2(q) * .55 + n2(q * 2.3 + 4.) * .3 + n2(q * 5.1 + 9.) * .15;
    down += vec3(.018, .032, .075) * smoothstep(.42, .85, neb) * smoothstep(.03, .3, -el);
    vec3 c = el >= 0.0 ? up : down;
    float flat_ = exp(-abs(el) * 7.0), az = pow(max(dot(normalize(vec3(d.x, 0., d.z)), normalize(vec3(uSun.x, 0., uSun.z))), 0.), 5.);
    c += uGlow * (.34 * flat_ * az + .42 * pow(s, 24.) + .5 * pow(s, 220.));
    // 日輪：亮盤 → 金色內暈 → 上面那層暖光，一路遞減，中間不留藍
    float disc = smoothstep(.99984, .99991, s);
    c = mix(c, vec3(1.0, .86, .62) * 1.25, .85 * pow(s, 900.)); c += vec3(1.0, .80, .48) * .7 * pow(s, 3600.) + vec3(1.0, .95, .84) * 9.0 * disc * step(-.004, el);
    float a = el >= 0.0 ? mix(uVeil, 1.0, smoothstep(.90, .985, s)) : 1.0;
    a = mix(a, 1.0, smoothstep(.02, -.004, el));
    c += (h2(gl_FragCoord.xy + fract(uTime) * 61.) + h2(gl_FragCoord.xy + 13.7) - 1.0) / 255.0;
    gl_FragColor = vec4(max(c, 0.0), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const FAR_VERT = 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }';
const STAR_VERT = /* glsl */ `
  attribute float aSize; attribute vec3 aTone; attribute float aPhase; uniform float uTime, uTwinkle, uScale; varying vec3 vC; varying float vA;
  void main(){ vC = aTone; vA = 1.0 - uTwinkle * (.25 + .25 * sin(uTime * (1.1 + aPhase * 2.3) + aPhase * 40.));
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; gl_PointSize = aSize * uScale; }`;
const STAR_FRAG = /* glsl */ `varying vec3 vC; varying float vA;
  void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; gl_FragColor = vec4(vC * vA * exp(-r * 2.6), 1.0);
  #include <colorspace_fragment>
  }`;

function starGeometry() {
  const rng = createRng(8806), pos = [], size = [], tone = [], phase = [], total = LOOK.starsAbove + LOOK.starsBelow;
  const tones = [col('#ffffff'), col('#cfe0ff'), col('#fff0d8'), col('#a9c4ff')];
  for (let i = 0; i < total; i++) {
    const below = i >= LOOK.starsAbove;
    // 地平線下的星在 −4 度到 −90 度之間，愈靠近腳下愈密
    const y = below ? -Math.sin((0.07 + Math.pow(rng(), 0.72) * 0.92) * Math.PI / 2) : Math.sin((0.05 + rng() * 0.95) * Math.PI / 2);
    const a = rng() * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - y * y)), sun = Math.cos(a) * r * SUN_DIR.x + y * SUN_DIR.y + Math.sin(a) * r * SUN_DIR.z;
    const mag = Math.pow(rng(), 5), k = (0.28 + mag * 1.5) * (0.35 + 0.65 * Math.min(1, Math.abs(y) * 4)) * (sun > 0.86 ? 0.15 : 1);
    pos.push(Math.cos(a) * r, y, Math.sin(a) * r); size.push(1.5 + mag * 3.4); phase.push(rng());
    const t = tones[Math.floor(rng() * 4)]; tone.push(t.r * k, t.g * k, t.b * k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('aTone', new THREE.Float32BufferAttribute(tone, 3)); g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  return g;
}

/** 第 89 層底盤：圓盤底面與邊緣 12 m 深的環形桁架。 */
function createUnderside(ctx, mats) {
  const g = new THREE.Group(), R = FLOOR_89.r, c = undersideCanvas(ctx.makeCanvas), m = new THREE.MeshBasicMaterial({ color: c ? '#c4d2ea' : '#1b2330' });
  if (c) { m.map = new THREE.CanvasTexture(c); m.map.colorSpace = THREE.SRGBColorSpace; m.map.anisotropy = ctx.anisotropy ?? 4; }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 160), m);
  disc.rotation.x = Math.PI / 2; g.add(disc);
  const band = (h, y) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(R, R, h, 220, 1, true), mats.steel2); b.position.y = y; g.add(b); };
  band(2.2, 1.1); band(1.6, -11.4);
  const n = 480, bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 1, 0.9), mats.steel2, n * 2), o = new THREE.Object3D(), len = 2 * Math.PI * R / n;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    o.position.set(Math.sin(a) * R, -5.4, Math.cos(a) * R); o.rotation.set(0, a, 0, 'YXZ'); o.scale.set(1, 11.4, 1); o.updateMatrix(); bars.setMatrixAt(i, o.matrix);
    o.rotation.set(0, a, (i % 2 ? 1 : -1) * Math.atan2(len, 11.4), 'YXZ'); o.scale.set(0.7, Math.hypot(len, 11.4), 0.7);
    o.position.set(Math.sin(a + Math.PI / n) * R, -5.4, Math.cos(a + Math.PI / n) * R); o.updateMatrix(); bars.setMatrixAt(n + i, o.matrix);
  }
  bars.frustumCulled = false; g.add(bars);
  g.position.set(FLOOR_89.x, CEILING_Z, -FLOOR_89.y);
  return g;
}

export function createSky(ctx) {
  const group = new THREE.Group(); group.name = 'sky';
  const steel2 = new THREE.MeshStandardMaterial({ color: '#4a5666', roughness: 0.6, metalness: 0.5, side: THREE.DoubleSide });
  const u = { uZenith: { value: col(LOOK.zenith) }, uMid: { value: col(LOOK.mid) }, uHorizon: { value: col(LOOK.horizon) }, uGlow: { value: col(LOOK.glow) }, uAbyss: { value: col(LOOK.abyss) },
    uSun: { value: new THREE.Vector3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z).normalize() }, uVeil: { value: 1 }, uTime: { value: 0 } };
  const veil = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), new THREE.ShaderMaterial({ vertexShader: FAR_VERT, fragmentShader: VEIL_FRAG, uniforms: u, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false }));
  veil.renderOrder = -95; veil.frustumCulled = false; veil.name = 'star-sea-veil';
  const su = { uTime: u.uTime, uTwinkle: { value: 1 }, uScale: { value: 1 } };
  const stars = new THREE.Points(starGeometry(), new THREE.ShaderMaterial({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms: su, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  stars.renderOrder = -94; stars.frustumCulled = false; stars.name = 'star-sea';
  group.add(veil, stars, createUnderside(ctx, { steel2 }));
  return {
    group, uniforms: u, starUniforms: su,
    /** 共用天空接上之後把罩色調成半透明，讓日輪與大氣透出來；沒接上時全罩。 */
    setSharedSky(on) { u.uVeil.value = on ? LOOK.skyVeil : 1; },
    setReduceFlicker(on) { su.uTwinkle.value = on ? 0 : 1; },
    update(dt, state) { u.uTime.value += state.calm ? 0 : dt; su.uScale.value = state.pixelRatio ?? 1; },
    refresh() { for (const [k, v] of [['uZenith', 'zenith'], ['uMid', 'mid'], ['uHorizon', 'horizon'], ['uGlow', 'glow'], ['uAbyss', 'abyss']]) u[k].value.set(LOOK[v]); if (u.uVeil.value < 1) u.uVeil.value = LOOK.skyVeil; },
  };
}
