/* SVG de GraphX → trazos de Excalidraw. Cada elemento pasa a la pieza nativa que más se le parece: rectángulo, elipse, rombo o
   texto; lo demás, a líneas cerradas con relleno. Nada se incrusta como imagen. */
import { parseColor } from './css.mjs';
import { textWidth } from './text.mjs';

const r2 = v => Math.round(v * 100) / 100;
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const scaleOf = m => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));

export function transformOf(text) {
  let m = [1, 0, 0, 1, 0, 0];
  for (const [, f, args] of String(text || '').matchAll(/(\w+)\(([^)]*)\)/g)) {
    const a = args.split(/[\s,]+/).filter(Boolean).map(parseFloat);
    if (f === 'translate') m = mul(m, [1, 0, 0, 1, a[0], a[1] || 0]);
    else if (f === 'scale') m = mul(m, [a[0], 0, 0, a[1] ?? a[0], 0, 0]);
    else if (f === 'matrix') m = mul(m, a);
    else if (f === 'rotate') { const t = a[0] * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), [cx, cy] = [a[1] || 0, a[2] || 0]; m = mul(m, [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]); }
  }
  return m;
}

/* ---------- caminos ---------- */
export function parsePath(d) {
  const tok = String(d).match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) || [], subs = []; let sub = null, i = 0, c = '', x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0;
  const num = () => +tok[i++], start = () => { if (!sub) { sub = { from: [x, y], segs: [], closed: false }; subs.push(sub); } };
  /* las banderas de un arco pueden ir pegadas al número siguiente («01-8») */
  const flag = () => { const t = tok[i]; if (/^[01]./.test(t) && !/^[01]\./.test(t)) { tok[i] = t.slice(1); return +t[0]; } i++; return +t; };
  while (i < tok.length) {
    if (/[a-zA-Z]/.test(tok[i])) c = tok[i++];
    const rel = c === c.toLowerCase(), C = c.toUpperCase(), ox = rel ? x : 0, oy = rel ? y : 0, prev = sub && sub.last;
    if (C === 'Z') { if (sub) sub.closed = true; x = sx; y = sy; sub = null; continue; }
    if (C === 'M') { x = ox + num(); y = oy + num(); sx = x; sy = y; sub = { from: [x, y], segs: [], closed: false }; subs.push(sub); c = rel ? 'l' : 'L'; continue; }
    start(); const p0 = [x, y]; let s;
    if (C === 'L') { x = ox + num(); y = oy + num(); s = { t: 'L' }; }
    else if (C === 'H') { x = ox + num(); s = { t: 'L' }; }
    else if (C === 'V') { y = oy + num(); s = { t: 'L' }; }
    else if (C === 'C') { const a = [ox + num(), oy + num()], b = [ox + num(), oy + num()]; x = ox + num(); y = oy + num(); s = { t: 'C', a, b }; px = b[0]; py = b[1]; }
    else if (C === 'S') { const a = prev === 'C' ? [2 * x - px, 2 * y - py] : [x, y], b = [ox + num(), oy + num()]; x = ox + num(); y = oy + num(); s = { t: 'C', a, b }; px = b[0]; py = b[1]; }
    else if (C === 'Q') { const q = [ox + num(), oy + num()]; x = ox + num(); y = oy + num(); s = { t: 'Q', q }; px = q[0]; py = q[1]; }
    else if (C === 'T') { const q = prev === 'Q' ? [2 * x - px, 2 * y - py] : [x, y]; x = ox + num(); y = oy + num(); s = { t: 'Q', q }; px = q[0]; py = q[1]; }
    else if (C === 'A') { const rx = num(), ry = num(), phi = num(), large = flag(), sweep = flag(); x = ox + num(); y = oy + num(); s = { t: 'A', rx, ry, phi, large, sweep }; }
    else throw new Error('Comando de camino sin convertir: ' + c);
    s.p0 = p0; s.p = [x, y]; sub.last = s.t; sub.segs.push(s);
  }
  return subs.filter(s => s.segs.length);
}
function arcPoints(s, n0) {
  let { rx, ry } = s; const [x1, y1] = s.p0, [x2, y2] = s.p; if (!rx || !ry) return [s.p];
  const f = s.phi * Math.PI / 180, c = Math.cos(f), q = Math.sin(f), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, xp = c * dx + q * dy, yp = -q * dx + c * dy;
  rx = Math.abs(rx); ry = Math.abs(ry); const L = xp * xp / (rx * rx) + yp * yp / (ry * ry); if (L > 1) { rx *= Math.sqrt(L); ry *= Math.sqrt(L); }
  const k = (s.large === s.sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp) / (rx * rx * yp * yp + ry * ry * xp * xp || 1)));
  const cxp = k * rx * yp / ry, cyp = -k * ry * xp / rx, cx = c * cxp - q * cyp + (x1 + x2) / 2, cy = q * cxp + c * cyp + (y1 + y2) / 2;
  const a0 = Math.atan2((yp - cyp) / ry, (xp - cxp) / rx); let da = Math.atan2((-yp - cyp) / ry, (-xp - cxp) / rx) - a0;
  if (s.sweep && da < 0) da += 2 * Math.PI; if (!s.sweep && da > 0) da -= 2 * Math.PI;
  const n = Math.max(2, Math.ceil(Math.abs(da) / (Math.PI / 2) * n0));
  return Array.from({ length: n }, (_, i) => { const a = a0 + da * (i + 1) / n; return [cx + rx * Math.cos(a) * c - ry * Math.sin(a) * q, cy + rx * Math.cos(a) * q + ry * Math.sin(a) * c]; });
}
export function flatten(sub, m) {
  const pts = [at(m, ...sub.from)], k = scaleOf(m);
  for (const s of sub.segs) {
    const size = Math.hypot(s.p[0] - s.p0[0], s.p[1] - s.p0[1]) * k, n = Math.max(4, Math.min(16, Math.ceil(Math.sqrt(size) * 1.6)));
    if (s.t === 'L') pts.push(at(m, ...s.p));
    else if (s.t === 'A') pts.push(...arcPoints(s, Math.max(3, Math.min(10, Math.ceil(Math.sqrt(Math.max(s.rx, s.ry) * k) * 1.3)))).map(p => at(m, ...p)));
    else for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t, f = j => (s.t === 'C' ? u ** 3 * s.p0[j] + 3 * u * u * t * s.a[j] + 3 * u * t * t * s.b[j] + t ** 3 * s.p[j] : u * u * s.p0[j] + 2 * u * t * s.q[j] + t * t * s.p[j]);
      pts.push(at(m, f(0), f(1)));
    }
  }
  return pts;
}
/* Douglas-Peucker: menos puntos que mover a mano y menos peso, sin que se note */
export function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let far = 0, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) { const p = pts[i], d = L < 1e-6 ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L; if (d > far) { far = d; idx = i; } }
  return far <= tol ? [a, b] : simplify(pts.slice(0, idx + 1), tol).slice(0, -1).concat(simplify(pts.slice(idx), tol));
}
const near = (a, b, e = .06) => Math.abs(a - b) <= e;
const bbox = pts => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; };
/* un camino cerrado que en realidad es un rectángulo, una elipse o un rombo se dibuja con su pieza nativa */
function nativeShape(sub, m) {
  if (Math.abs(m[1]) > 1e-6 || Math.abs(m[2]) > 1e-6) return null;
  const seq = sub.segs.map(s => s.t).join(''), pts = [at(m, ...sub.from), ...sub.segs.map(s => at(m, ...s.p))], b = bbox(pts), back = near(pts[0][0], pts[pts.length - 1][0]) && near(pts[0][1], pts[pts.length - 1][1]);
  const arcs = sub.segs.filter(s => s.t === 'A');
  if (seq === 'AA' && back && near(arcs[0].rx, arcs[1].rx) && near(arcs[0].ry, arcs[1].ry)) {
    const [p, q] = [pts[0], pts[1]], rx = arcs[0].rx * Math.abs(m[0]), ry = arcs[0].ry * Math.abs(m[3]), cx = (p[0] + q[0]) / 2, cy = (p[1] + q[1]) / 2;
    if (near(Math.hypot(p[0] - q[0], 0), 2 * rx, .1) || near(Math.hypot(0, p[1] - q[1]), 2 * ry, .1)) return { kind: 'ellipse', x: cx - rx, y: cy - ry, w: 2 * rx, h: 2 * ry };
  }
  if (!sub.closed && !back) return null;
  if (seq === 'LALALALA' && arcs.every(a => near(a.rx, arcs[0].rx) && near(a.ry, a.rx)) && sub.segs.filter(s => s.t === 'L').every(s => near(s.p[0], s.p0[0]) || near(s.p[1], s.p0[1]))) {
    const r = arcs[0].rx * Math.abs(m[0]); if (r <= Math.min(b.w, b.h) * .32) return { kind: 'rectangle', ...b, r };
  }
  if (/^L{3,4}$/.test(seq)) {
    const q = pts.slice(0, 4); if (seq.length === 4 && !back) return null;
    if (q.every(p => (near(p[0], b.x) || near(p[0], b.x + b.w)) && (near(p[1], b.y) || near(p[1], b.y + b.h))) && new Set(q.map(p => near(p[0], b.x) + ',' + near(p[1], b.y))).size === 4 && q.every((p, i) => { const o = q[(i + 1) % q.length]; return near(p[0], o[0]) || near(p[1], o[1]); })) return { kind: 'rectangle', ...b, r: 0 };
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (q.every(p => (near(p[0], cx) && (near(p[1], b.y) || near(p[1], b.y + b.h))) || (near(p[1], cy) && (near(p[0], b.x) || near(p[0], b.x + b.w)))) && q.length === 4) return { kind: 'diamond', ...b };
  }
  return null;
}
/* camino o puntos → trazos con su geometría, sin estilo */
export function pathShapes(d, m = [1, 0, 0, 1, 0, 0], tol = .12) {
  return parsePath(d).flatMap(sub => {
    const n = nativeShape(sub, m); if (n) return [n];
    let pts = flatten(sub, m); const closed = sub.closed || (near(pts[0][0], pts[pts.length - 1][0], .02) && near(pts[0][1], pts[pts.length - 1][1], .02));
    if (closed) { if (!near(pts[0][0], pts[pts.length - 1][0], .02) || !near(pts[0][1], pts[pts.length - 1][1], .02)) pts.push(pts[0]); pts[pts.length - 1] = pts[0]; }
    if (closed && pts.length > 5) { const h = pts.length >> 1; pts = simplify(pts.slice(0, h + 1), tol).slice(0, -1).concat(simplify(pts.slice(h), tol)); } else pts = simplify(pts, tol);
    return pts.length < 2 ? [] : [{ kind: 'line', pts, closed }];
  });
}

function dashed(el, css) {
  const [a, b] = String(css.get(el, 'stroke-dasharray') || '').split(/[\s,]+/).map(parseFloat); if (!(b > 0) || (css.get(el, 'fill') || 'none') !== 'none') return null;
  const n = k => parseFloat(el.getAttribute(k)) || 0, r = n('r'), d = el.tagName.toLowerCase() === 'circle' ? `M${n('cx') + r},${n('cy')}a${r},${r} 0 1 1 ${-2 * r},0a${r},${r} 0 1 1 ${2 * r},0` : el.getAttribute('d'), subs = parsePath(d || '');
  if (subs.length !== 1) return null;
  const fine = flatten(subs[0], [4, 0, 0, 4, 0, 0]).map(p => [p[0] / 4, p[1] / 4]), len = [0]; for (let i = 1; i < fine.length; i++) len.push(len[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const L = len[len.length - 1], k = n('pathLength') ? L / n('pathLength') : 1, off = css.num(el, 'stroke-dashoffset', 0) || 0; if ((a + b) * k < L * .97) return null;
  const cut = (s, e) => { const at = l => { const i = Math.max(1, len.findIndex(v => v >= l - 1e-9)), t = (l - len[i - 1]) / (len[i] - len[i - 1] || 1); return [0, 1].map(j => fine[i - 1][j] + (fine[i][j] - fine[i - 1][j]) * t); }; return [at(s), ...fine.filter((_, i) => len[i] > s + .01 && len[i] < e - .01), at(e)]; };
  return [-1, 0, 1].map(i => [Math.max(0, (i * (a + b) - off) * k), Math.min(L, (i * (a + b) - off + a) * k)]).filter(([s, e]) => e - s > .3).map(([s, e]) => cut(s, e));
}
/* `1 0` es la forma de GraphX de volver a un trazo continuo desde CSS */
export const dashOf = (v, k = 1) => { const d = String(v || 'none').split(/[\s,]+/).map(parseFloat); return isNaN(d[0]) || d[1] === 0 ? 'solid' : d[0] * k <= 2.4 ? 'dotted' : 'dashed'; };

/* ---------- árbol ---------- */
const SKIP = '.gx-ehit,.gx-ghit,.gx-col,.gx-eflow,.gx-seq-pinbg,.gx-hit,title,defs,marker,style,clipPath,linearGradient,radialGradient,desc,metadata,filter,mask';
const NEST = /\bgx-(glyph|seal|inset|facets|ob|exp|trow|chip|pill|links?|note|heat|badge|kpi|legend)/;

export function convert(root, css, { matrix = [1, 0, 0, 1, 0, 0], self = false } = {}) {
  const out = []; let nest = 0;
  const doc = root.ownerDocument;
  const paint = (el, prop, alphaProp) => {
    const raw = css.get(el, prop), u = /^url\(["']?#([^)"']+)/.exec(raw || ''); let c;
    /* un degradado se queda en la media de sus colores: Excalidraw solo rellena con uno */
    if (u) { const g = doc.getElementById(u[1]) || root.querySelector(`[id="${u[1]}"]`), st = g ? [...g.querySelectorAll('stop')].map(s => css.color(s, 'stop-color')).filter(Boolean) : []; c = st.length ? [0, 1, 2, 3].map(i => st.reduce((a, s) => a + s[i], 0) / st.length) : parseColor(raw.replace(/^url\([^)]*\)\s*/, '')); }
    else c = css.color(el, prop);
    if (!c) return null; const a = css.num(el, alphaProp, 1); c = [c[0], c[1], c[2], c[3] * (isNaN(a) ? 1 : a)];
    return c[3] < .02 ? null : c;
  };
  function walk(el, m, opacity, group) {
    if (el.nodeType !== 1 || el.matches(SKIP)) return;
    if (css.get(el, 'display') === 'none') return;
    const o = css.num(el, 'opacity', 1); opacity *= isNaN(o) ? 1 : o; if (opacity < .03) return;
    m = mul(m, transformOf(el.getAttribute('transform')));
    const tag = el.tagName.toLowerCase();
    if (tag === 'g' || tag === 'svg' || tag === 'a') {
      const sub = NEST.test(el.getAttribute('class') || '') && !group ? ++nest : group;
      for (const c of el.children) walk(c, m, opacity, sub); return;
    }
    if (css.get(el, 'visibility') === 'hidden') return;
    const n = k => parseFloat(el.getAttribute(k)) || 0, k = scaleOf(m), cls = [...el.classList], base = { cls, el, opacity, group };
    if (tag === 'text') { textOf(el, m, base); return; }
    const fill = paint(el, 'fill', 'fill-opacity'), stroke = paint(el, 'stroke', 'stroke-opacity'), sw = css.num(el, 'stroke-width') * k;
    const style = { fill, stroke: sw ? stroke : null, sw: r2(sw), dash: dashOf(css.get(el, 'stroke-dasharray'), k) };
    if (!style.fill && !style.stroke) return;
    let shapes = [];
    /* anillos y arcos que se llenan con un guion (avance, medidores, repartos): el arco que se ve */
    const part = tag === 'circle' || tag === 'path' ? dashed(el, css) : null;
    if (part) { style.dash = 'solid'; shapes = part.map(pts => ({ kind: 'line', closed: false, pts: simplify(pts.map(p => at(m, ...p)), .15) })); }
    else if (tag === 'rect') {
      const w = n('width'), h = n('height'); if (!(w > 0 && h > 0)) return;
      const [x, y] = at(m, n('x'), n('y')), [x2, y2] = at(m, n('x') + w, n('y') + h);
      shapes = Math.abs(m[1]) > 1e-6 ? pathShapes(`M${n('x')},${n('y')}h${w}v${h}h${-w}Z`, m) : [{ kind: 'rectangle', x: Math.min(x, x2), y: Math.min(y, y2), w: Math.abs(x2 - x), h: Math.abs(y2 - y), r: (n('rx') || n('ry')) * k }];
    } else if (tag === 'circle' || tag === 'ellipse') {
      const rx = tag === 'circle' ? n('r') : n('rx'), ry = tag === 'circle' ? n('r') : n('ry'); if (!rx || !ry) return;
      const [cx, cy] = at(m, n('cx'), n('cy')); shapes = [{ kind: 'ellipse', x: cx - rx * Math.abs(m[0] || k), y: cy - ry * Math.abs(m[3] || k), w: 2 * rx * Math.abs(m[0] || k), h: 2 * ry * Math.abs(m[3] || k) }];
    } else if (tag === 'line') shapes = pathShapes(`M${n('x1')},${n('y1')}L${n('x2')},${n('y2')}`, m);
    else if (tag === 'polyline' || tag === 'polygon') shapes = pathShapes('M' + String(el.getAttribute('points')).trim().replace(/\s+/g, ' ') + (tag === 'polygon' ? 'Z' : ''), m);
    else if (tag === 'path') shapes = pathShapes(el.getAttribute('d') || '', m);
    for (const s of shapes) {
      /* una línea abierta con relleno se cierra sola en SVG; en Excalidraw hay que cerrarla */
      if (s.kind === 'line' && !s.closed && !style.fill && !style.stroke) continue;
      if (s.kind === 'line' && !s.closed && style.fill && s.pts.length > 2) { out.push({ ...base, ...style, stroke: null, kind: 'line', closed: true, pts: [...s.pts, s.pts[0]] }); if (style.stroke) out.push({ ...base, ...style, fill: null, ...s }); continue; }
      if (s.kind === 'line' && !s.closed && !style.stroke) continue;
      out.push({ ...base, ...style, ...s });
    }
  }
  function textOf(el, m, base) {
    const k = scaleOf(m), size = css.num(el, 'font-size') * k, mono = /mono|menlo|consol|courier/i.test(css.get(el, 'font-family') || ''), color = paint(el, 'fill', 'fill-opacity'); if (!color) return;
    const anchor = css.get(el, 'text-anchor') || 'start', up = css.get(el, 'text-transform') === 'uppercase', angle = Math.atan2(m[1], m[0]), weight = css.get(el, 'font-weight');
    const x0 = parseFloat(el.getAttribute('x')) || 0, y0 = (parseFloat(el.getAttribute('y')) || 0) + (parseFloat(el.getAttribute('dy')) || 0), runs = []; let x = x0, y = y0, line = null;
    const push = (t, nx, ny) => { if (!line || nx !== line.x || ny !== line.y) { line = { x: nx, y: ny, t: '' }; runs.push(line); } line.t += t; };
    if (![...el.children].some(c => c.tagName.toLowerCase() === 'tspan')) push([...el.childNodes].filter(c => c.nodeType === 3).map(c => c.data).join(''), x, y);
    else for (const c of el.childNodes) {
      if (c.nodeType === 3) { push(c.data, x, y); continue; }
      if (c.nodeType !== 1 || c.tagName.toLowerCase() !== 'tspan') continue;
      if (c.hasAttribute('x')) x = parseFloat(c.getAttribute('x')); if (c.hasAttribute('y')) y = parseFloat(c.getAttribute('y')); if (c.hasAttribute('dy')) y += parseFloat(c.getAttribute('dy'));
      push(c.textContent, x, y);
    }
    const dom = css.get(el, 'dominant-baseline') === 'central' || el.getAttribute('dominant-baseline') === 'central' ? size * .35 : 0;
    for (const r of runs) {
      let t = r.t.replace(/\s+/g, ' ').trim(); if (!t) continue; if (up) t = t.toUpperCase();
      const [px, py] = at(m, r.x, r.y); out.push({ ...base, kind: 'text', lines: [t], x: px, base: py + dom, size: r2(size), mono, weight: +weight || (weight === 'bold' ? 700 : 400), color, anchor: anchor === 'middle' ? 'center' : anchor === 'end' ? 'right' : 'left', angle: Math.abs(angle) < .01 ? 0 : angle, gap: 0 });
    }
  }
  if (self) walk(root, matrix, 1, 0); else for (const c of root.children) walk(c, matrix, 1, 0);
  return joinText(out);
}
/* líneas seguidas del mismo párrafo → un solo texto de varias líneas, que se edita entero */
function joinText(prims) {
  const out = [];
  for (const p of prims) {
    const q = out[out.length - 1];
    if (p.kind === 'text' && q && q.kind === 'text' && !p.angle && !q.angle && p.group === q.group && p.cls.join() === q.cls.join() && near(p.size, q.size) && p.mono === q.mono && p.anchor === q.anchor && near(p.x, q.x, .7) && String(p.color) === String(q.color)) {
      const gap = p.base - q.base - q.gap * (q.lines.length - 1);
      if (gap > p.size * .9 && gap < p.size * 1.65 && (!q.gap || near(gap, q.gap, .6))) { q.lines.push(p.lines[0]); q.gap = q.gap || gap; continue; }
    }
    out.push(p.kind === 'text' ? { ...p, lines: [...p.lines] } : p);
  }
  return out;
}
export const primBox = p => {
  if (p.kind === 'line') return bbox(p.pts);
  if (p.kind !== 'text') return { x: p.x, y: p.y, w: p.w, h: p.h };
  const w = Math.max(...p.lines.map(l => textWidth(l, p.size, p))), lh = p.gap || p.size * 1.25, x = p.anchor === 'center' ? p.x - w / 2 : p.anchor === 'right' ? p.x - w : p.x;
  return { x, y: p.base - p.size, w, h: lh * p.lines.length };
};
