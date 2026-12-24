/* La cascada mínima para saber de qué color pinta GraphX cada elemento. jsdom no resuelve var() ni color-mix(),
   así que se leen las reglas de las hojas de la página y se resuelven aquí. */
const INHERIT = new Set(['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-opacity', 'stroke-linecap', 'font-size', 'font-weight', 'font-family', 'font-style', 'text-anchor', 'text-transform', 'visibility', 'color']);
const ATTRS = [...INHERIT, 'opacity', 'display', 'stop-color', 'stop-opacity'];
const INITIAL = { fill: '#000', stroke: 'none', 'stroke-width': '1', 'font-size': '14px', 'font-weight': '400', 'font-family': 'system-ui', 'text-anchor': 'start', color: '#000', opacity: '1' };
const NAMED = { transparent: '#0000', none: null, white: '#fff', black: '#000', red: '#f00', gray: '#808080', grey: '#808080', currentcolor: null };

function specificity(sel) {
  let a = 0, b = 0, c = 0;
  sel = sel.replace(/:where\([^()]*\)/g, '').replace(/:(is|not|has)\(/g, ' ');
  sel = sel.replace(/#[\w-]+/g, () => { a++; return ' '; }).replace(/\[[^\]]*\]|\.[\w-]+|(?<!:):[\w-]+(\([^()]*\))?/g, () => { b++; return ' '; });
  sel.replace(/::?[\w-]+|[a-z][\w-]*/gi, () => { c++; return ' '; });
  return a * 1e4 + b * 100 + c;
}
/* parte por comas o puntos y coma que no estén entre paréntesis */
export function split(text, sep) {
  const out = []; let depth = 0, cur = '', q = '';
  for (const ch of text) {
    if (q) { if (ch === q) q = ''; } else if (ch === '"' || ch === "'") q = ch; else if (ch === '(') depth++; else if (ch === ')') depth--;
    if (!q && !depth && ch === sep) { out.push(cur); cur = ''; } else cur += ch;
  }
  return out.concat(cur).map(s => s.trim()).filter(Boolean);
}
function rulesOf(css) {
  const out = []; css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i); if (open < 0) break;
    const sel = css.slice(i, open).trim();
    let d = 1, j = open + 1; while (j < css.length && d) { if (css[j] === '{') d++; else if (css[j] === '}') d--; j++; }
    /* con menos movimiento, GraphX deja quietas sus animaciones: es el estado que se puede dibujar */
    if (/^@media.*prefers-reduced-motion/.test(sel)) out.push(...rulesOf(css.slice(open + 1, j - 1)));
    else if (!sel.startsWith('@')) out.push([sel, css.slice(open + 1, j - 1)]);
    i = j;
  }
  return out;
}
const decls = body => split(body, ';').map(d => { const k = d.indexOf(':'); return [d.slice(0, k).trim(), d.slice(k + 1).trim()]; }).filter(d => d[0]);
/* `font: 600 11px/1.2 familia` → sus tres propiedades */
function expand([k, v]) {
  if (k !== 'font' || v === 'inherit') return [[k, v]];
  const m = /^(?:(italic|normal)\s+)?(?:(\d{3}|bold|normal)\s+)?([^\s/]+|var\([^)]*\))(?:\/\S+)?\s+(.+)$/.exec(v.replace(/!important/, '').trim());
  return m ? [['font-weight', m[2] || '400'], ['font-size', m[3]], ['font-family', m[4]]] : [];
}

export function cascade(document) {
  const byClass = new Map(), rest = []; let order = 0;
  for (const st of document.querySelectorAll('style')) for (const [sels, body] of rulesOf(st.textContent)) {
    const ds = decls(body).flatMap(expand).filter(([k]) => k.startsWith('--') || ATTRS.includes(k));
    if (!ds.length) continue;
    for (const sel of split(sels, ',')) {
      if (/::|:(hover|active|focus|focus-visible)\b/.test(sel)) continue;
      const rule = { sel, ds, spec: specificity(sel), order: order++ };
      const last = /\.([\w-]+)[^\s>+~]*$/.exec(sel.replace(/:(is|not|has|where)\([^()]*(\([^()]*\)[^()]*)*\)/g, ''));
      if (last) { if (!byClass.has(last[1])) byClass.set(last[1], []); byClass.get(last[1]).push(rule); } else rest.push(rule);
    }
  }
  const memo = new Map();
  function own(el) {
    if (memo.has(el)) return memo.get(el);
    const cand = [...rest]; for (const c of el.classList || []) cand.push(...(byClass.get(c) || []));
    const hits = cand.filter(r => { try { return el.matches(r.sel); } catch { return false; } }).sort((a, b) => a.spec - b.spec || a.order - b.order);
    const out = new Map(), strong = new Map();
    for (const k of ATTRS) if (el.hasAttribute(k)) out.set(k, el.getAttribute(k));
    for (const r of hits) for (const [k, v] of r.ds) (/!important/.test(v) ? strong : out).set(k, v.replace(/\s*!important/, ''));
    for (const [k, v] of decls(el.getAttribute('style') || '').flatMap(expand)) out.set(k, v.replace(/\s*!important/, ''));
    strong.forEach((v, k) => out.set(k, v));
    memo.set(el, out); return out;
  }
  function variable(el, name) {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const v = own(e).get(name); if (v != null) return subst(v, e); }
    return null;
  }
  function subst(v, el) {
    for (let guard = 0; guard < 40; guard++) {
      const i = v.lastIndexOf('var('); if (i < 0) return v;
      let d = 0, j = i + 3; do { if (v[j] === '(') d++; else if (v[j] === ')') d--; j++; } while (d && j < v.length);
      const [name, ...fb] = split(v.slice(i + 4, j - 1), ','), got = variable(el, name);
      v = v.slice(0, i) + (got ?? fb.join(',')) + v.slice(j);
    }
    return v;
  }
  function get(el, prop) {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const v = own(e).get(prop);
      if (v != null && v !== 'inherit') return subst(v, e);
      if (!INHERIT.has(prop) && v !== 'inherit') break;
    }
    return INITIAL[prop] ?? null;
  }
  const num = (el, prop, other = NaN) => number(get(el, prop) ?? other);
  return { get, num, variable: (el, n) => variable(el, n), color: (el, prop) => { let v = get(el, prop); if (/^currentcolor$/i.test(v || '')) v = get(el, 'color'); return parseColor(v, x => (/^currentcolor$/i.test(x) ? get(el, 'color') : x)); } };
}

/* un número CSS; calc(), min() y max() solo aparecen aquí con números y píxeles */
export function number(v) {
  const t = String(v).trim(); if (!/^(calc|min|max)\(/.test(t)) return parseFloat(t);
  const e = t.replace(/px\b/g, '').replace(/\bcalc\(/g, '(').replace(/\b(min|max)\(/g, 'Math.$1(');
  return /^(?:[\d.\s+*/(),-]|Math\.(?:min|max))+$/.test(e) ? Function('return ' + e)() : NaN;
}

/* ---------- color ---------- */
const lin = c => (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4), gam = c => (c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055);
function toLab([r, g, b, a]) {
  [r, g, b] = [r, g, b].map(v => lin(v / 255));
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s, a];
}
function fromLab([L, A, B, a]) {
  const l = (L + .3963377774 * A + .2158037573 * B) ** 3, m = (L - .1055613458 * A - .0638541728 * B) ** 3, s = (L - .0894841775 * A - 1.291485548 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(v => Math.max(0, Math.min(255, gam(Math.max(0, v)) * 255))).concat(a);
}
/* color CSS → [r, g, b, a], o null si no pinta */
export function parseColor(v, cur) {
  if (v == null) return null;
  v = String(v).trim(); if (cur) v = cur(v) || '';
  const low = v.toLowerCase();
  if (low in NAMED) v = NAMED[low]; if (!v) return null;
  let m = /^#([0-9a-f]{3,8})$/i.exec(v);
  if (m) { let h = m[1]; if (h.length < 5) h = [...h].map(x => x + x).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).concat(h.length > 6 ? parseInt(h.slice(6), 16) / 255 : 1); }
  m = /^rgba?\((.+)\)$/i.exec(v);
  if (m) { const p = m[1].split(/[\s,/]+/).filter(Boolean).map((x, i) => (x.endsWith('%') ? parseFloat(x) * (i < 3 ? 2.55 : .01) : +x)); return [p[0], p[1], p[2], p[3] ?? 1]; }
  m = /^hsla?\((.+)\)$/i.exec(v);
  if (m) { const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat), s = p[1] / 100, l = p[2] / 100, f = n => { const k = (n + p[0] / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return [f(0), f(8), f(4), p[3] ?? 1]; }
  m = /^color-mix\((.+)\)$/i.exec(v);
  if (m) {
    const [space, A, B] = split(m[1], ','), one = x => { const q = /^(.*?)\s+([\d.]+)%$/.exec(x) || /^([\d.]+)%\s+(.*)$/.exec(x); return !q ? [x, null] : isNaN(q[1]) ? [q[1], +q[2]] : [q[2], +q[1]]; };
    const [ca, pa] = one(A), [cb, pb] = one(B), t = (pa ?? (pb != null ? 100 - pb : 50)) / 100, a = parseColor(ca, cur) || [0, 0, 0, 0], b = parseColor(cb, cur) || [0, 0, 0, 0];
    const al = a[3] * t + b[3] * (1 - t); if (!al) return null;
    const lab = /oklab|oklch/.test(space), x = lab ? toLab(a) : a, y = lab ? toLab(b) : b, r = [0, 1, 2].map(i => (x[i] * a[3] * t + y[i] * b[3] * (1 - t)) / al);
    return lab ? fromLab([...r, al]) : [...r, al];
  }
  return null;
}
const h2 = v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
export const hex = c => (c ? '#' + h2(c[0]) + h2(c[1]) + h2(c[2]) : 'transparent');
/* un color con transparencia, ya fundido con su fondo: Excalidraw solo edita la opacidad del elemento entero */
export const over = (c, bg) => (!c || c[3] >= .995 ? c : [0, 1, 2].map(i => c[i] * c[3] + bg[i] * (1 - c[3])).concat(1));
