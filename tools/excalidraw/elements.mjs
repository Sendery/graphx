/* Elementos de Excalidraw con identificadores estables: los mismos datos dan siempre el mismo JSON. */
import { hex, over } from './css.mjs';
import { primBox } from './convert.mjs';
import { FONT, baseline, textWidth } from './text.mjs';

const r2 = v => Math.round(v * 100) / 100;
export const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return (h >>> 1) || 1; };

export function element(type, id, box, style = {}, extra = {}) {
  return {
    id, type, x: r2(box.x), y: r2(box.y), width: r2(box.w), height: r2(box.h), angle: 0,
    strokeColor: style.stroke || 'transparent', backgroundColor: style.fill || 'transparent', fillStyle: 'solid', strokeWidth: style.sw || 1, strokeStyle: style.dash || 'solid', roughness: 0, opacity: style.opacity ?? 100,
    groupIds: [...(style.groups || [])], frameId: null, roundness: null, seed: hash(id), version: 1, versionNonce: hash(id + '#'), isDeleted: false, boundElements: [], updated: 1, link: null, locked: false, ...extra
  };
}
/* nombre de cada parte según la clase con la que la pinta GraphX: va en su identificador */
const ROLE = { card: 'base', t: 'titulo', st: 'subtitulo', accent: 'barra', 'glyph-bg': 'icono-fondo', 'glyph-ic': 'icono', stack: 'pila', gbox: 'marco', gt: 'titulo', gst: 'subtitulo', shl: 'linea', shhead: 'cabecera', tht: 'titulo' };
export function roleOf(p) { const c = p.cls.map(x => x.replace(/^gx-/, '')).find(x => x && !/^(has-|d-|k-|l-|t-|v-|lit|on)/.test(x)); return ROLE[c] || (p.kind === 'text' ? 'texto' : c && !/^\d/.test(c) ? c : 'trazo').replace(/[^\w-]/g, ''); }

export function textElement(id, { lines, x, base, size, mono, color, anchor = 'left', gap, opacity = 100, groups = [], angle = 0 }) {
  const lh = lines.length > 1 && gap ? r2(gap / size) : 1.25, w = Math.max(...lines.map(l => textWidth(l, size, { mono }))), h = lines.length * size * lh, y = base - baseline(size, lh, mono), text = lines.join('\n');
  return element('text', id, { x: anchor === 'center' ? x - w / 2 : anchor === 'right' ? x - w : x, y, w, h }, { stroke: color, opacity, groups }, { angle, text, originalText: text, fontSize: size, fontFamily: mono ? FONT.mono.id : FONT.sans.id, textAlign: anchor, verticalAlign: 'top', containerId: null, autoResize: true, lineHeight: lh });
}
/* mete un texto centrado en su recipiente: al editarlo o estirar la pieza, sigue centrado y se reparte en líneas */
export function bindText(text, box) {
  text.containerId = box.id; text.textAlign = 'center'; text.verticalAlign = 'middle'; text.originalText = text.text.replace(/\n/g, ' ');
  text.x = r2(box.x + box.width / 2 - text.width / 2); text.y = r2(box.y + box.height / 2 - text.height / 2);
  box.boundElements.push({ type: 'text', id: text.id });
}
const TYPES = new Set(['rectangle', 'ellipse', 'diamond']), ROOM = { rectangle: 1, ellipse: Math.SQRT1_2, diamond: .5 };

/* trazos de una pieza → elementos agrupados. Devuelve también `anchor`: el elemento al que se enganchan las flechas.
   `base(p)` dice cuál es el contorno; si no es una forma nativa, se añade una zona invisible del mismo tamaño. */
export function assemble(prims, { id, piece, bg = [255, 255, 255, 1], base = p => p.cls.includes('gx-card') && !p.cls.includes('gx-stk'), hull, bind = true, group = true, anchorKind = 'rectangle' }) {
  const count = new Map(), els = [], outer = group ? [id] : [];
  const name = role => { const n = (count.get(role) || 0) + 1; count.set(role, n); return `${id}.${role}${n > 1 ? n : ''}`; };
  const bi = prims.findIndex(p => p.kind !== 'text' && base(p)), bp = prims[bi];
  let anchor = null;
  const box0 = hull || (bp && primBox(bp));
  if (box0 && (!bp || !TYPES.has(bp.kind))) anchor = element(anchorKind, name('ancla'), box0, { groups: outer });
  /* la zona va detrás del contorno y delante del texto: Excalidraw pinta el texto vinculado justo después de su recipiente */
  const t0 = prims.findIndex(p => p.kind === 'text'), hold = !anchor ? -1 : Math.max(bi, t0 < 0 ? prims.length - 1 : t0 - 1);
  if (anchor && hold < 0) els.push(anchor);
  const nests = new Map();
  prims.forEach(p => { if (p.group) nests.set(p.group, (nests.get(p.group) || 0) + 1); });
  prims.forEach((p, i) => { draw(p, i); if (anchor && i === hold) els.push(anchor); });
  function draw(p, i) {
    /* Nunito no tiene el rombo de estado crítico y el de reserva sale diminuto: se dibuja */
    if (p.kind === 'text' && p.lines.join('') === '◆') { const w = p.size * .86, x = p.anchor === 'right' ? p.x - w : p.anchor === 'center' ? p.x - w / 2 : p.x; p = { kind: 'diamond', x, y: p.base - p.size * .36 - w / 2, w, h: w, fill: p.color, stroke: null, sw: 1, dash: 'solid', opacity: p.opacity, cls: ['gx-senal'], group: p.group }; }
    const groups = p.group && nests.get(p.group) > 1 && nests.get(p.group) < prims.length ? [`${id}/${p.group}`, ...outer] : outer, eid = name(roleOf(p));
    if (p.kind === 'text') {
      const e = textElement(eid, { ...p, color: hex(over(p.color, bg)), opacity: Math.round(p.opacity * 100), groups });
      if (bind && p.anchor === 'center' && !p.angle) {
        /* el último recipiente que lo contiene, con el que comparte centro y donde cabe con el margen de Excalidraw: si no cupiera,
           al editar o estirar crecería el recipiente. Una elipse y un rombo dejan menos sitio dentro */
        const cy = e.y + e.height / 2, host = [...els].reverse().find(q => TYPES.has(q.type) && !q.boundElements.length && Math.abs(q.x + q.width / 2 - p.x) < 1.6 && Math.abs(q.y + q.height / 2 - cy) < 3 && q.width * ROOM[q.type] >= e.width + 10 && q.height * ROOM[q.type] >= e.height + 10);
        if (host) bindText(e, host);
      }
      els.push(e); return;
    }
    let fill = p.fill, op = p.opacity;
    if (fill && fill[3] < .995) { if (p.stroke) fill = over(fill, bg); else { op *= fill[3]; fill = [...fill.slice(0, 3), 1]; } }
    let stroke = p.stroke; if (stroke && stroke[3] < .995) { if (fill) stroke = over(stroke, bg); else { op *= stroke[3]; stroke = [...stroke.slice(0, 3), 1]; } }
    /* Excalidraw engancha una flecha al recipiente más pequeño que tenga cerca: la barra y el fondo del icono van como línea
       cerrada, que no admite flechas, para que se enganche a la tarjeta */
    if (p.kind === 'rectangle' && i !== bi && p.w < 64 && /\.(barra|icono-fondo)\d*$/.test(eid)) p = { ...p, kind: 'line', closed: true, pts: corners(p) };
    const style = { fill: fill ? hex(fill) : null, stroke: stroke ? hex(stroke) : null, sw: stroke ? Math.max(.5, p.sw) : 1, dash: p.dash, opacity: Math.max(1, Math.round(op * 100)), groups }, e = shape(eid, p, style);
    els.push(e); if (i === bi && !anchor) anchor = e;
  }
  if (anchor) anchor.customData = { graphx: piece };
  return { els, anchor };
}
/* un rectángulo redondeado, por puntos */
function corners({ x, y, w, h, r = 0 }) {
  const q = Math.min(r, w / 2, h / 2), k = q > 3 ? [0, 30, 60, 90] : q > .5 ? [0, 90] : [0], at = [[x + w - q, y + q, -90], [x + w - q, y + h - q, 0], [x + q, y + h - q, 90], [x + q, y + q, 180]];
  const pts = at.flatMap(([cx, cy, a]) => k.map(d => { const t = (a + d) * Math.PI / 180; return q > .5 ? [cx + q * Math.cos(t), cy + q * Math.sin(t)] : [cx, cy]; })); return [...pts, pts[0]];
}
export function shape(id, p, style) {
  if (p.kind === 'line') return lineElement(id, p.pts, style, p.closed);
  return element(p.kind, id, p, style, { roundness: p.kind === 'rectangle' && p.r > .5 ? { type: 3, value: r2(p.r) } : null });
}
export function lineElement(id, pts, style, closed) {
  const [ox, oy] = pts[0], xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), rel = pts.map(p => [r2(p[0] - ox), r2(p[1] - oy)]); if (closed) rel[rel.length - 1] = [0, 0];
  return element('line', id, { x: ox, y: oy, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }, style, { points: rel, lastCommittedPoint: null, startBinding: null, endBinding: null, startArrowhead: null, endArrowhead: null });
}

/* ---------- flechas ---------- */
/* puntas de GraphX → las de Excalidraw. `null` en la segunda posición: no hay equivalente exacto (README) */
export const HEADS = {
  none: [null, true], arrow: ['triangle', true], open: ['arrow', true], triangle: ['triangle_outline', true], diamond: ['diamond', true], odiamond: ['diamond_outline', true], circle: ['circle_outline', true],
  one: ['crowfoot_one', true], 'one-many': ['crowfoot_one_or_many', true], many: ['crowfoot_many', true],
  'zero-one': ['crowfoot_one', false], 'zero-many': ['crowfoot_many', false], cross: ['bar', false], lollipop: ['circle_outline', false], socket: ['bar', false], contain: ['circle_outline', false], square: ['diamond', false], 'half-top': ['triangle', false], 'half-bottom': ['triangle', false]
};
const side = (el, p) => [r2((p[0] - el.x) / el.width * 1e4) / 1e4, r2((p[1] - el.y) / el.height * 1e4) / 1e4];
/* `pts` en coordenadas de la escena. Los trazos en ángulo recto salen como flechas acodadas: Excalidraw las vuelve a trazar
   al mover una pieza. `label.at` es donde GraphX pone la etiqueta: se añaden puntos en línea para que caiga ahí. */
export function arrow(id, pts, { from, to, startHead = null, endHead = 'triangle', stroke = '#656d76', sw = 1, dash, opacity, groups = [], label, piece, elbow = true } = {}) {
  pts = pts.map(p => [r2(p[0]), r2(p[1])]);
  const ortho = elbow && pts.every((p, i) => !i || Math.abs(p[0] - pts[i - 1][0]) < .5 || Math.abs(p[1] - pts[i - 1][1]) < .5);
  if (ortho) pts = room(square(pts), startHead, endHead);
  if (label && label.at && ortho) pts = through(pts, label.at);
  const [ox, oy] = pts[0], xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const e = element('arrow', id, { x: ox, y: oy, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }, { stroke, sw, dash, opacity, groups }, {
    points: pts.map(p => [r2(p[0] - ox), r2(p[1] - oy)]), lastCommittedPoint: null, startBinding: null, endBinding: null, startArrowhead: startHead, endArrowhead: endHead, elbowed: ortho,
    ...(ortho ? { fixedSegments: null, startIsSpecial: null, endIsSpecial: null } : { roundness: pts.length > 2 ? { type: 2 } : null })
  });
  if (piece) e.customData = { graphx: piece };
  const bind = (el, p) => { if (!el) return null; if (!el.boundElements.some(b => b.id === id)) el.boundElements.push({ type: 'arrow', id }); return { elementId: el.id, focus: 0, gap: 1, ...(ortho ? { fixedPoint: side(el, p) } : { focus: focusOf(el, p, p === pts[0] ? pts[1] : pts[pts.length - 2]) }) }; };
  e.startBinding = bind(from, pts[0]); e.endBinding = bind(to, pts[pts.length - 1]);
  const out = [e];
  if (label) {
    const t = textElement(id + '.etiqueta', { lines: label.lines, x: 0, base: 0, size: label.size || 11, color: label.color || '#59636e', anchor: 'center', gap: label.lines.length > 1 ? (label.gap || 13) : 0, groups });
    const [mx, my] = middle(pts); t.x = r2(mx - t.width / 2); t.y = r2(my - t.height / 2); t.containerId = id; t.verticalAlign = 'middle'; t.originalText = t.text.replace(/\n/g, ' ');
    e.boundElements.push({ type: 'text', id: t.id }); out.push(t);
  }
  return out;
}
/* endereza lo que el redondeo haya torcido: una flecha acodada solo admite tramos exactos */
function square(pts) {
  const q = pts.map(p => [...p]);
  for (let i = 1; i < q.length; i++) { const dx = Math.abs(q[i][0] - q[i - 1][0]), dy = Math.abs(q[i][1] - q[i - 1][1]); if (dx < dy) q[i][0] = q[i - 1][0]; else q[i][1] = q[i - 1][1]; }
  return q.filter((p, i) => !i || p[0] !== q[i - 1][0] || p[1] !== q[i - 1][1]);
}
/* Excalidraw encoge la punta si su último tramo es corto. Se le hace sitio corriendo el tramo de al lado, sin llegar a comerse el otro extremo */
const NEED = { diamond: 36, diamond_outline: 36, crowfoot_one: 24, crowfoot_many: 24, crowfoot_one_or_many: 24, arrow: 28, triangle: 24, triangle_outline: 26, circle_outline: 22 };
function room(pts, startHead, endHead) {
  const need = h => NEED[h] || 0, one = (q, mine, other) => {
    const n = q.length; if (n < 4 || !mine) return q; const [a, b, c, d] = q.slice(-4), ax = Math.abs(d[0] - c[0]) > Math.abs(d[1] - c[1]) ? 0 : 1, last = d[ax] - c[ax], prev = b[ax] - a[ax], L = Math.abs(last), K = Math.abs(prev);
    if (L >= mine || Math.sign(last) !== Math.sign(prev)) return q; const keep = n === 4 && other ? K * other / (mine + other) : 6, by = Math.min(mine - L, K - keep); if (by <= 0) return q;
    const move = r2(-Math.sign(last) * by); return q.map((p, i) => (i === n - 3 || i === n - 2 ? (ax ? [p[0], r2(p[1] + move)] : [r2(p[0] + move), p[1]]) : p));
  };
  const q = one(pts, need(endHead), need(startHead)); return one([...q].reverse(), need(startHead), need(endHead)).reverse();
}
export function middle(pts) { const n = pts.length; return n % 2 ? pts[n >> 1] : [(pts[n / 2 - 1][0] + pts[n / 2][0]) / 2, (pts[n / 2 - 1][1] + pts[n / 2][1]) / 2]; }
/* Excalidraw centra la etiqueta en el punto del medio: se busca el sitio del trazo más cercano a donde la puso GraphX y se reparten puntos a los dos lados */
function through(pts, [lx, ly]) {
  let best = null;
  for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], cl = (v, p, q) => Math.max(Math.min(p, q), Math.min(Math.max(p, q), v)), p = [cl(lx, a[0], b[0]), cl(ly, a[1], b[1])], d = Math.hypot(p[0] - lx, p[1] - ly); if (!best || d < best.d - .01) best = { d, p: p.map(r2), i }; }
  const { p, i } = best, before = pts.slice(0, i), after = pts.slice(i);
  const same = (a, b) => Math.abs(a[0] - b[0]) < 1 && Math.abs(a[1] - b[1]) < 1; if (same(p, before[before.length - 1]) || same(p, after[0])) return pts;
  /* `list` va del punto central hacia fuera; se parte su tramo más largo hasta igualar */
  const grow = (list, n) => { list = [p, ...list]; while (list.length - 1 < n) { let k = 1, L = -1; for (let j = 1; j < list.length; j++) { const l = Math.hypot(list[j][0] - list[j - 1][0], list[j][1] - list[j - 1][1]); if (l * (j === list.length - 1 ? .5 : 1) > L) { L = l * (j === list.length - 1 ? .5 : 1); k = j; } } list.splice(k, 0, [r2((list[k][0] + list[k - 1][0]) / 2), r2((list[k][1] + list[k - 1][1]) / 2)]); } return list.slice(1); };
  const n = Math.max(before.length, after.length);
  return [...grow([...before].reverse(), n).reverse(), p, ...grow(after, n)];
}
/* `focus` de las flechas rectas y curvas, con la misma cuenta que Excalidraw (determineFocusDistance): dónde corta la recta que
   entra en la pieza a sus diagonales, o a sus ejes si es un rombo. Si no coincide, la flecha se tuerce al mover la pieza. */
function focusOf(el, b, a) {
  const { x, y, width: w, height: h } = el, cx = x + w / 2, cy = y + h / 2, dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (!L) return 0;
  const sign = -Math.sign(dx * (b[1] - cy) - dy * (b[0] - cx)), far = Math.max(w, h) * 2, end = [b[0] + dx / L * far, b[1] + dy / L * far], rhomb = el.type === 'diamond';
  const axes = rhomb ? [[[cx, y - h], [cx, y + h * 2], h / 2], [[x - w, cy], [x + w * 2, cy], w / 2]] : [[[x - w, y - h], [x + w * 2, y + h * 2]], [[x + w * 2, y - h], [x - w, y + h * 2]]], half = Math.hypot(w, h) / 2;
  const hits = axes.map(([p, q, l]) => { const c = cross(b, end, p, q); return c && { c, l: l || half }; }).filter(Boolean).sort((g, k) => Math.hypot(g.c[0] - b[0], g.c[1] - b[1]) - Math.hypot(k.c[0] - b[0], k.c[1] - b[1]));
  const f = hits.map(({ c, l }) => sign * Math.hypot(c[0] - cx, c[1] - cy) / l).sort((g, k) => Math.abs(g) - Math.abs(k))[0] || 0;
  return Math.round(f * 1e6) / 1e6 || 0;
}
/* cruce de dos segmentos */
function cross(a, b, c, d) {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], k = rx * sy - ry * sx; if (Math.abs(k) < 1e-9) return null;
  const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / k, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / k; return t < 0 || t > 1 || u < 0 || u > 1 ? null : [a[0] + rx * t, a[1] + ry * t];
}
