// Lets Node resolve the page's import map ("three", "three/addons/") without installing anything.
import fs from 'node:fs';
import { register } from 'node:module';

export const DEMO = new URL('../', import.meta.url), ROOT = new URL('../../../../', import.meta.url);
const hook = `
const map = ${JSON.stringify({ three: new URL('../floor-041/three.module.min.js', DEMO).href, addons: new URL('../floor-010/vendor/', DEMO).href, docs: new URL('docs/', ROOT).href })};
export function resolve(s, c, next) {
  if (s === 'three') return { url: map.three, format: 'module', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: map.addons + s.slice(13), format: 'module', shortCircuit: true };
  return next(s, c);
}
export const load = (url, c, next) => next(url, url.startsWith(map.docs) && url.endsWith('.js') ? { ...c, format: 'module' } : c);`;
register(`data:text/javascript,${encodeURIComponent(hook)}`);
export const read = path => fs.readFileSync(new URL(path, DEMO), 'utf8').replace(/\r/g, '');
export const readRoot = path => fs.readFileSync(new URL(path, ROOT), 'utf8').replace(/\r/g, '');
export function files(dir = DEMO, out = []) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const u = new URL(e.name + (e.isDirectory() ? '/' : ''), dir); if (e.isDirectory()) files(u, out); else out.push(u); } return out; }
