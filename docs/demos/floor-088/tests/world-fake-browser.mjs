// 給開機測試用的假瀏覽器：只有 main.js 用到的 DOM、一個不畫圖的 WebGLRenderer。驗的是接線，不是畫面。
import fs from 'node:fs';
import { register } from 'node:module';

const SHIM = `export * from 'three-real'; import * as T from 'three-real';
const nothing = () => {};
export class WebGLRenderer { constructor({ canvas }) { Object.assign(this, { domElement: canvas, shadowMap: {}, ratio: 1, coordinateSystem: 2000, xr: { enabled: false }, capabilities: { isWebGL2: true, maxSamples: 4, getMaxAnisotropy: () => 16 }, info: { reset: nothing, render: { calls: 0, triangles: 0 }, memory: {} } }); for (const k of ['setRenderTarget', 'clear', 'setClearColor']) this[k] = nothing; }
  setPixelRatio(r) { this.ratio = r; } getPixelRatio() { return this.ratio; } setSize(w, h) { this.w = w; this.h = h; } getDrawingBufferSize(v) { return v.set(this.w, this.h); } getRenderTarget() { return null; } getClearColor(c) { return c; } getClearAlpha() { return 1; } getActiveCubeFace() { return 0; } getActiveMipmapLevel() { return 0; } compileAsync() { return Promise.resolve(); }
  render(scene) { scene.updateMatrixWorld(); globalThis.__drawn = (globalThis.__drawn ?? 0) + 1; }
  compile(scene) { const used = new Set(); scene.traverse?.((o) => { for (const m of [].concat(o.material ?? [])) used.add(m); }); return used; } }
export class PMREMGenerator { fromCubemap() { return { texture: new T.Texture(), dispose: nothing }; } fromScene() { return this.fromCubemap(); } compileCubemapShader() {} dispose() {} }
export class TextureLoader { constructor(m) { this.m = m; } load(url) { this.m.itemStart(url); setTimeout(() => this.m.itemEnd(url), 1); return new T.Texture(); } }`;
/** block：路徑含這段文字的模組一律載入失敗。 */
export function useFakeThree(block = '') {
  const hook = `const SHIM = ${JSON.stringify(`data:text/javascript,${encodeURIComponent(SHIM)}`)}, BLOCK = ${JSON.stringify(block)};
export async function resolve(s, c, next) { if (BLOCK && s.includes(BLOCK)) throw new Error('blocked ' + s); if (s === 'three-real') return next('three', c); if (s === 'three' && !c.parentURL?.startsWith('data:')) return { url: SHIM, format: 'module', shortCircuit: true }; return next(s, c); }`;
  register(`data:text/javascript,${encodeURIComponent(hook)}`, import.meta.url);
}

class Node_ extends EventTarget {
  constructor(tag) { super(); Object.assign(this, { tagName: tag.toUpperCase(), kids: [], className: '', style: {}, dataset: {}, hidden: false, type: '', value: '', min: 0, max: 0, step: 0, checked: false, ariaHidden: null, parent: null }); }
  get classList() { const all = () => this.className.split(/\s+/).filter(Boolean), put = (a) => { this.className = [...new Set(a)].join(' '); }; return { add: (...c) => put([...all(), ...c]), remove: (...c) => put(all().filter((x) => !c.includes(x))), contains: (c) => all().includes(c), toggle: (c, on = !all().includes(c)) => { put(on ? [...all(), c] : all().filter((x) => x !== c)); return on; } }; }
  get childNodes() { return this.kids; }
  append(...list) { for (const x of list) { const n = typeof x === 'object' ? x : { text: String(x) }; n.parent = this; this.kids.push(n); } }
  replaceChildren(...list) { this.kids = []; this.append(...list); } remove() { if (this.parent) this.parent.kids = this.parent.kids.filter((k) => k !== this); } setAttribute() {} focus() {} click() { this.dispatchEvent(new Event('click')); } setPointerCapture() {} getBoundingClientRect() { return { x: 0, y: 0, width: 100, height: 100 }; } requestPointerLock() { return Promise.resolve(); }
  get textContent() { return this.kids.map((k) => k.text ?? k.textContent).join(''); } set textContent(v) { this.kids = v === '' ? [] : [{ text: String(v) }]; }
  find(ok) { for (const k of this.kids) if (k instanceof Node_) { if (ok(k)) return k; const deep = k.find(ok); if (deep) return deep; } return null; }
  all(tag) { return this.kids.flatMap((k) => (k instanceof Node_ ? [...(k.tagName === tag.toUpperCase() ? [k] : []), ...k.all(tag)] : [])); }
  querySelector(q) { return q.split(' ').reduce((n, p) => n?.find((k) => (p[0] === '.' ? k.classList.contains(p.slice(1)) : k.tagName === p.toUpperCase())) ?? null, this); }
  getContext(kind) {
    if (kind === 'webgl2') return {};
    const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), own = { canvas: this, createImageData: pixels, getImageData: (x, y, w, h) => pixels(w, h), measureText: () => ({ width: 10 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), createPattern: () => ({}) };
    return new Proxy(own, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  }
}
export function installBrowser({ saved = null } = {}) {
  const ids = {}, body = new Node_('body'), add = (parent, tag, { id, cls = '' } = {}) => { const n = new Node_(tag); n.className = cls; if (id) { n.id = id; ids[id] = n; } parent.append(n); return n; };
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');   // 只取 id，確認 main.js 要的節點 index.html 都有
  for (const [, tag, id] of html.matchAll(/<(\w+) id="([\w-]+)"/g)) add(body, tag, { id }).hidden = new RegExp(`id="${id}"[^>]* hidden`).test(html);
  add(ids.fade, 'p'); add(ids.fade, 'small'); const board = add(ids.title, 'div', { cls: 'board' }); for (const [tag, cls] of [['p', 'floor'], ['h1', ''], ['p', 'lead'], ['div', 'actions'], ['p', 'load'], ['p', 'keys']]) { const n = add(board, tag, { cls }); if (cls === 'load') { add(n, 'span'); add(n, 'i'); } }
  const document = Object.assign(new EventTarget(), { body, documentElement: new Node_('html'), hidden: false, activeElement: null, pointerLockElement: null, exitPointerLock() {}, getElementById: (id) => ids[id] ?? null, createElement: (t) => new Node_(t), createElementNS: (_, t) => new Node_(t), querySelector: (q) => (q.startsWith('#title ') ? ids.title.querySelector(q.slice(7)) : null) });
  const store = new Map(saved ? [['sao100_f088_demo_v1', JSON.stringify(saved)]] : []), win = new EventTarget(), frames = []; let now = performance.now();
  Object.assign(globalThis, { document, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, location: { search: '', href: 'http://127.0.0.1/', reload() { globalThis.__reloaded = true; } }, matchMedia: () => Object.assign(new EventTarget(), { matches: false }), localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) }, addEventListener: win.addEventListener.bind(win), removeEventListener() {}, dispatchEvent: win.dispatchEvent.bind(win), requestAnimationFrame: (f) => frames.push(f), window: globalThis, self: globalThis });
  const real = globalThis.fetch; globalThis.fetch = async (u) => (String(u).startsWith('file:') ? new Response(fs.readFileSync(new URL(u))) : real === undefined ? null : Promise.reject(new Error(`測試不連外：${u}`)));
  return {
    ids, store, frames: (n, gap = 1000 / 60) => { for (let i = 0; i < n; i++) { const list = frames.splice(0); now += gap; for (const f of list) f(now); } },
    key: (code, type = 'keydown') => win.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code })),
    async ready() { for (let i = 0; i < 1200; i++) { const h = globalThis.__f088; if (h?.step && ids.title.querySelector('.actions').all('button').length > 1) return h; if (h?.errors.some((e) => e.type === 'boot')) throw new Error(h.errors.find((e) => e.type === 'boot').message); await new Promise((r) => { setTimeout(r, 25); }); } throw new Error('等不到開機完成'); },
  };
}
