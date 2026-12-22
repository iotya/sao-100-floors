// Node 測試用的模組解析：把 'three' 與 'three/addons/' 導到倉庫內的檔案，與 index.html 的 import map 相同。
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const THREE_FILE = pathToFileURL(path.resolve(here, '../../floor-041/three.module.min.js')).href;
const ADDONS = pathToFileURL(path.resolve(here, '../../floor-010/vendor') + path.sep).href;

export async function resolve(specifier, context, next) {
  if (specifier === 'three') return { url: THREE_FILE, format: 'module', shortCircuit: true };
  if (specifier.startsWith('three/addons/')) return { url: new URL(specifier.slice('three/addons/'.length), ADDONS).href, format: 'module', shortCircuit: true };
  return next(specifier, context);
}
// 倉庫沒有根層 package.json，.js 一律當 ES module 讀。
export async function load(url, context, next) {
  if (url.startsWith('file:') && url.endsWith('.js')) return next(url, { ...context, format: 'module' });
  return next(url, context);
}
