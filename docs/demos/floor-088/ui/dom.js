/** 建立元素：el('div.plaque', { hidden: true }, 子節點…)。文字一律用 textContent，不拼 HTML。 */
export function el(spec, props = {}, ...children) {
  const [tag, ...cls] = spec.split('.'), n = document.createElement(tag || 'div');
  if (cls.length) n.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k in n) n[k] = v; else n.setAttribute(k, v);
  n.append(...children.filter((c) => c != null));
  return n;
}
/** 只在值改變時才寫 DOM。 */
export function text(node, value) { const s = String(value); if (node.textContent !== s) node.textContent = s; }
const NS = 'http://www.w3.org/2000/svg';
export function ring(r, width, cls) {
  const s = document.createElementNS(NS, 'svg'), len = 2 * Math.PI * r, mk = () => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', 28); c.setAttribute('cy', 28); c.setAttribute('r', r); return c; };
  s.setAttribute('viewBox', '0 0 56 56'); if (cls) s.setAttribute('class', cls);
  const a = mk(), b = mk(); b.style.strokeDasharray = len; b.style.strokeWidth = width; s.append(a, b);
  return { svg: s, back: a, set(k) { b.style.strokeDashoffset = len * (1 - Math.max(0, Math.min(1, k))); } };
}
