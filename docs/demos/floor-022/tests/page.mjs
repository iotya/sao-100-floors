// Runs the real main.js in Node: a page, a graphics context that draws nothing, and an audio context that only keeps
// count. It covers the wiring between input, menu, HUD, sound and scene. It says nothing about how anything looks.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import './three-loader.mjs';
import { DEMO, read } from './three-loader.mjs';

export class Target {
  constructor() { this.on = {}; }
  addEventListener(type, f) { (this.on[type] ??= []).push(f); }
  removeEventListener(type, f) { this.on[type] = (this.on[type] ?? []).filter(g => g !== f); }
  fire(type, e = {}) { const ev = { type, target: this, preventDefault() { this.defaultPrevented = true; }, ...e }; for (const f of [...(this.on[type] ?? [])]) f(ev); return ev; }
}
export class El extends Target {
  constructor(tag = 'div', id = '') {
    super(); const names = this.classes = new Set(); Object.assign(this, { tagName: tag.toUpperCase(), id, kids: [], style: {}, hidden: false, textContent: '', className: '', type: '', value: '', name: '', role: '', tabIndex: 0, checked: false, min: '', max: '', step: '', scrollTop: 0 });
    this.classList = { add: (...a) => a.forEach(x => names.add(x)), remove: (...a) => a.forEach(x => names.delete(x)), contains: x => names.has(x), toggle: (x, on = !names.has(x)) => { if (on) names.add(x); else names.delete(x); return on; } };
  }
  append(...k) { this.kids.push(...k.filter(x => typeof x === 'object')); }
  replaceChildren(...k) { this.kids = []; this.append(...k); }
  setAttribute() {} closest(q) { return q === 'button' && this.tagName === 'BUTTON' ? this : null; } setPointerCapture() {}
  focus() { document.activeElement = this; }
  contains(o) { return o === this || this.kids.some(k => k.contains(o)); }
  get all() { return this.kids.flatMap(k => [k, ...k.all]); }
  querySelectorAll() { return this.all.filter(k => /INPUT|BUTTON/.test(k.tagName)); }
  querySelector(q) { return document.getElementById(q.slice(1)); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 124, height: 124 }; }
}

/** WebGL 2 in name only. `fault.type`: what a colour attachment claims to be. */
function muteGL(canvas, fault) {
  const names = {}; let n = 1000; const code = k => names[k] ??= n += 40;
  const special = {
    canvas, drawingBufferWidth: 1280, drawingBufferHeight: 720, getExtension: k => (/^(EXT_color_buffer|OES_texture_(half_)?float)/.test(k) ? {} : null), getSupportedExtensions: () => [],
    getContextAttributes: () => ({ alpha: true, antialias: true, depth: true, stencil: false }), isContextLost: () => false, getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }), getError: () => 0,
    getParameter: p => (p === code('VERSION') ? 'WebGL 2.0' : p === code('SHADING_LANGUAGE_VERSION') ? 'WebGL GLSL ES 3.00' : p === code('VIEWPORT') || p === code('SCISSOR_BOX') ? [0, 0, 1280, 720] : p === code('MAX_SAMPLES') ? 4 : p === code('MAX_TEXTURE_IMAGE_UNITS') ? 16 : 4096),
    getProgramParameter: (p, k) => (k === code('LINK_STATUS') ? true : 0), getShaderParameter: () => true, getProgramInfoLog: () => '', getShaderInfoLog: () => '', getActiveUniform: () => null, getActiveAttrib: () => null, getUniformLocation: () => null, getAttribLocation: () => -1, getUniformBlockIndex: () => 0,
    checkFramebufferStatus: () => code('FRAMEBUFFER_COMPLETE'), getFramebufferAttachmentParameter: () => code(fault.type ?? 'FLOAT'), clientWaitSync: () => code('CONDITION_SATISFIED'),
  };
  return new Proxy(special, { has: () => true, get: (t, k) => (k in t ? t[k] : typeof k !== 'string' ? undefined : /^[A-Z][A-Z0-9_]+$/.test(k) ? code(k) : (t[k] = k.startsWith('create') || k === 'fenceSync' ? () => ({}) : () => {})) });
}

/** AudioContext that remembers every gain it was asked for. */
export function audioStub() {
  const made = { contexts: [], started: 0 };
  const param = () => ({ value: 0, setValueAtTime(v) { this.value = v; }, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(v) { if (!Number.isFinite(v)) throw new TypeError('audio parameter is not finite'); this.value = v; }, cancelScheduledValues() {} });
  const PARAMS = ['gain', 'frequency', 'Q', 'pan', 'playbackRate', 'threshold', 'ratio', 'attack', 'release', 'knee', 'detune'];
  const node = kind => new Proxy({ kind, to: [], connect(o) { this.to.push(o); return o; }, disconnect() {}, start() { made.started++; }, stop() {} }, { get: (t, k) => (k in t ? t[k] : PARAMS.includes(k) ? (t[k] = param()) : undefined) });
  class Context {
    constructor() { Object.assign(this, { sampleRate: 8000, state: 'running', currentTime: 0, destination: node('out'), nodes: [] }); made.contexts.push(this); }
    resume() { this.state = 'running'; return Promise.resolve(); } suspend() { this.state = 'suspended'; return Promise.resolve(); }
    createBuffer(channels, length, sampleRate) { const d = Array.from({ length: channels }, () => new Float32Array(length)); return { length, sampleRate, getChannelData: i => d[i], copyToChannel: (s, i) => d[i].set(s) }; }
    /** The gain right before the limiter: 0 means nothing can be heard. */
    get master() { return this.nodes.find(o => o.kind === 'Gain' && o.to[0]?.kind === 'DynamicsCompressor').gain.value; }
  }
  for (const k of ['Gain', 'BiquadFilter', 'DynamicsCompressor', 'Convolver', 'StereoPanner', 'BufferSource', 'Oscillator']) Context.prototype[`create${k}`] = function () { const o = node(k); this.nodes.push(o); return o; };
  return { Context, made };
}

/** Starts main.js. coarse: a touch screen. Call once per process: main.js is a module with one page. */
export async function openPage({ coarse = false, ratio = 1, search = '?dynres=0' } = {}) {
  const ids = {}, win = new Target(), doc = new Target(), fault = {}, frames = [], audio = audioStub(), store = new Map(), page = { reloads: 0 }, known = new Set([...read('index.html').matchAll(/ id="([\w-]+)"/g)].map(m => m[1]));
  const blankCanvas = () => { const c = new El('canvas'); c.getContext = () => new Proxy({}, { get: (o, k) => o[k] ?? (() => ({ addColorStop() {} })), set: (o, k, v) => { o[k] = v; return true; } }); return c; };
  Object.assign(doc, { getElementById: id => { if (!known.has(id)) return null; return ids[id] ??= new El('div', id); }, createElement: t => (t === 'canvas' ? blankCanvas() : new El(t)), createElementNS: (ns, t) => (t === 'canvas' ? blankCanvas() : new El(t)), hidden: false, activeElement: null, documentElement: new El('html'), body: new El('body'), title: '', pointerLockElement: null, exitPointerLock() {} });
  const define = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  for (const [k, v] of Object.entries({
    document: doc, window: globalThis, self: globalThis, location: { search, href: 'http://127.0.0.1/', reload() { page.reloads++; } }, innerWidth: 1280, innerHeight: 720, devicePixelRatio: ratio, addEventListener: win.addEventListener.bind(win), removeEventListener: win.removeEventListener.bind(win),
    matchMedia: q => Object.assign(new Target(), { matches: coarse && q.includes('coarse') }), MutationObserver: class { observe() {} disconnect() {} }, localStorage: { getItem: k2 => store.get(k2) ?? null, setItem: (k2, v2) => store.set(k2, v2) }, AudioContext: audio.Context, requestAnimationFrame: f => frames.push(f), cancelAnimationFrame() {},
    fetch: async u => { const s = String(u?.url ?? u); if (!s.startsWith('file:') || !fs.existsSync(fileURLToPath(s))) return new Response(null, { status: 404 }); return new Response(fs.readFileSync(fileURLToPath(s))); }, // the gate model stays out: its pictures need a browser
  })) define(k, v);
  const view = ids.view = new El('canvas', 'view'), gl = muteGL(view, fault); Object.assign(view, { width: 1280, height: 720, getContext: () => gl });
  await import('../main.js'); for (let i = 0; i < 1200 && !globalThis.__f022; i++) await new Promise(r => setTimeout(r, 25));
  const f = globalThis.__f022; if (!f?.state.ready) throw new Error(`the page did not start: ${f?.errors.join('; ') ?? 'timeout'}`);
  return {
    f, ids, win, doc, audio, fault, page, store,
    key(code, target = view) { win.fire('keydown', { code, target }); }, up(code) { win.fire('keyup', { code }); },
    async until(ok, what) { for (let i = 0; i < 1200; i++) { if (ok()) return; await new Promise(r => setTimeout(r, 25)); } throw new Error(`timeout: ${what}`); },
    root: DEMO,
  };
}
