/* Un diagrama montado por el motor → elementos de Excalidraw. Cada nodo, marco, arista o mensaje sale como una pieza con su
   nombre en `customData.graphx`, que es el de la biblioteca. */
import { cascade, hex, over, parseColor } from './css.mjs';
import { convert, dashOf, primBox, parsePath } from './convert.mjs';
import { assemble, arrow, element, lineElement, HEADS } from './elements.mjs';

const slug = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '');
export const shapePiece = n => (n.shape ? (n._panel ? 'panel/' : 'forma/') + n.shape : 'tarjeta/' + (n.kind || 'other'));

export function sceneOf(mounted, GraphX, { prefix = 'x', edgeName } = {}) {
  /* con un pack de la casa, un tipo suyo tiene su propia pieza; el de software usa las de siempre */
  const pk = typeof mounted.spec.pack === 'string' && mounted.spec.pack !== 'software' ? GraphX.packs.resolve(mounted.spec.pack) : null;
  const inPack = (defs, k, mid) => (pk && Object.prototype.hasOwnProperty.call(pk[defs], k) ? `pack/${pk.name}-${mid}${k}` : null);
  const { host, inst } = mounted, css = cascade(host.ownerDocument), S = inst.state, M = inst.model.byId || inst.model.M || new Map(inst.model.nodes.map(n => [n.id, n]));
  const canvas = css.color(host, '--gx-canvas') || parseColor(css.variable(host, '--gx-canvas')) || [255, 255, 255, 1];
  const panels = new Set(GraphX.panels.names), world = host.querySelector('.gx-world'), els = [], anchors = new Map(), out = { css, canvas, bg: hex(canvas), els, anchors, pieces: new Map(), edges: new Map() };
  const add = (id, piece, r) => { els.push(...r.els); if (r.anchor) anchors.set(id, r.anchor); out.pieces.set(id, { piece, els: r.els, anchor: r.anchor }); };
  /* franjas de carril */
  for (const g of world.querySelectorAll('.gx-bands > .gx-band')) {
    const id = g.getAttribute('data-id'); add('band:' + id, 'marco/carril', assemble(convert(g, css, { self: true }), { id: `${prefix}.carril-${slug(id)}`, piece: 'marco/carril', bg: canvas, base: p => p.cls.includes('gx-bandbg'), bind: false }));
  }
  for (const g of world.querySelectorAll('.gx-groups > .gx-group')) {
    const id = g.getAttribute('data-id'), fr = /\bfr-(\w+)/.exec(g.getAttribute('class')), lane = M.get(id) && M.get(id).isLane, piece = 'marco/' + (fr ? fr[1] : lane ? 'grupo-carril' : 'grupo');
    add(id, piece, assemble(convert(g, css, { self: true }), { id: `${prefix}.grupo-${slug(id)}`, piece, bg: canvas, base: p => p.cls.includes('gx-gbox'), bind: false }));
  }
  const deco = world.querySelector('.gx-deco'); if (deco && deco.children.length) els.push(...assemble(convert(deco, css, { self: true }), { id: `${prefix}.fondo`, bg: canvas, base: () => false, bind: false }).els);
  /* las piezas se convierten antes que las aristas (hacen falta para vincularlas) y se añaden después: van por encima */
  const nodes = [];
  for (const g of world.querySelectorAll('.gx-nodes > .gx-node')) {
    const id = g.getAttribute('data-id'), n = M.get(id), piece = n.shape ? (panels.has(n.shape) ? 'panel/' : 'forma/') + n.shape : inPack('nodeKinds', n.kind, '') || 'tarjeta/' + (n.kind || 'other');
    const prims = convert(g, css, { self: true }), r = assemble(prims, { id: `${prefix}.${slug(id)}`, piece, bg: canvas, anchorKind: ANCHOR[n.shape] || 'rectangle' });
    if (!r.anchor && r.els.length) { const b = rectOf(S, id) || hullOf(prims); const a = element('rectangle', `${prefix}.${slug(id)}.ancla`, b, { groups: [`${prefix}.${slug(id)}`] }); a.customData = { graphx: piece }; r.els.unshift(a); r.anchor = a; }
    nodes.push([id, piece, r]); if (r.anchor) anchors.set(id, r.anchor);
  }
  for (const g of world.querySelectorAll('.gx-edges > .gx-edge')) {
    const v = g._v, line = g._line, lab = host.querySelector(`.gx-elabels .gx-elabel[data-id="${CSS_ESC(g.getAttribute('data-id'))}"]`); if (!v || !line) continue;
    const pts = /[CQ]/.test(g._d) && !(g._pts && g._pts.length > 1) ? curvePoints(g._d, css.num(line, 'stroke-width') > 14 ? 14 : 4) : g._pts && g._pts.length > 1 ? g._pts.map(p => [p.x, p.y]) : curvePoints(g._d); if (!pts || pts.length < 2) continue;
    const list = edge(g, line, v, pts, lab); els.push(...list); out.edges.set(v.list[0].id, list);
  }
  nodes.forEach(([id, piece, r]) => add(id, piece, r));
  return out;

  function edge(g, line, v, pts, lab) {
    const id = edgeName ? `${prefix}.${edgeName(v.list[0])}` : `${prefix}.${slug(v.from)}--${slug(v.to)}${/~(.+)$/.test(v.id) ? '-' + slug(/~(.+)$/.exec(v.id)[1]) : ''}`, st = strokeOf(css, line, canvas);
    const mk = k => { const m = /-(?:m-([a-z-]+?)|mk)-(?:added|modified|removed|unchanged|lit|c\w*|u\d+)\)?/.exec(line.getAttribute(k) || ''); return line.getAttribute(k) ? HEADS[(m && m[1]) || 'arrow'][0] : null; };
    let label = null;
    if (lab) { const t = convert(lab, css, { self: true }).filter(p => p.kind === 'text'), r = primBox(convert(lab, css, { self: true })[0]); if (t.length) label = { lines: t.flatMap(x => x.lines), size: t[0].size, color: hex(over(t[0].color, canvas)), at: [r.x + r.w / 2, r.y + r.h / 2] }; }
    const kind = (v.list && v.list[0] && v.list[0].rel ? 'relacion/' + v.list[0].rel : inPack('edgeKinds', v.kind, 'conexion-') || 'conexion/' + (v.kind || 'call'));
    /* una cinta de Sankey es un trazo tan ancho que Excalidraw le redondearía los extremos: sale como área */
    if (st.sw > 14) { const h = st.sw / 2, up = pts.map(([x, y]) => [x, y - h]), down = pts.map(([x, y]) => [x, y + h]).reverse(), l = lineElement(uniq(id), [...up, ...down, up[0]], { fill: st.stroke, opacity: st.opacity }, true); l.customData = { graphx: 'conexion/caudal' }; return [l]; }
    const eid = uniq(id), ends = { from: anchors.get(v.from), to: anchors.get(v.to) }, res = [], crit = g.querySelector(':scope > .gx-critl'), done = g.querySelector(':scope > .gx-epr.done'), part = g.querySelector(':scope > .gx-epr:not(.done)');
    /* el camino crítico va debajo, como otra flecha vinculada: así acompaña a la conexión */
    if (crit) { const c = strokeOf(css, crit, canvas); res.push(...arrow(eid + '.critica', pts, { ...ends, startHead: null, endHead: null, ...c, piece: 'conexion/critica' })); }
    /* el avance, igual de tenue: el porcentaje ya lo dice la pastilla y la etiqueta tiene que leerse encima */
    if (part) { const c = strokeOf(css, part, canvas), n = parseFloat(part.style.strokeDasharray); if (n > 0) res.push(lineElement(eid + '.avance', cut(pts, n), { stroke: c.stroke, sw: 7, opacity: 40, groups: [eid + '.marcas'] })); }
    if (done) Object.assign(st, { stroke: strokeOf(css, done, canvas).stroke, sw: 3 });
    res.push(...arrow(eid, pts, { ...ends, startHead: mk('marker-start'), endHead: mk('marker-end'), ...st, label, piece: kind }));
    /* cardinalidades, signo, retraso y señales: sueltas, junto a su trazo */
    const extra = [...g.children].filter(c => /gx-(eend|epol|edelay|sg|sig-p)/.test(c.getAttribute('class') || '')).flatMap(c => convert(c, css, { self: true }));
    if (extra.length) res.push(...assemble(extra, { id: eid + '.marcas', bg: canvas, base: () => false, bind: false, group: extra.length > 1 || res[0].id === eid + '.avance' || !!(res[1] && res[1].id === eid + '.avance') }).els);
    return res;
  }
  function uniq(id) { let k = id, n = 2; while (els.some(e => e.id === k)) k = `${id}-${n++}`; return k; }
}
export function strokeOf(css, line, canvas) {
  const raw = css.get(line, 'stroke'), u = /url\(["']?#([^)"']+)/.exec(raw || ''); let c = css.color(line, 'stroke');
  if (u) { const st = [...line.ownerDocument.getElementById(u[1]).querySelectorAll('stop')].map(s => css.color(s, 'stop-color')); c = st[0]; }
  let o = 1; for (let e = line; e && e.nodeType === 1 && !/gx-world/.test(e.getAttribute('class') || ''); e = e.parentElement) o *= css.num(e, 'opacity', 1);
    return { stroke: hex(over(c || [101, 109, 118, 1], canvas)), sw: Math.max(1, Math.round(css.num(line, 'stroke-width') * 100) / 100), dash: dashOf(css.get(line, 'stroke-dasharray')), opacity: Math.round(o * 100) };
}
const ANCHOR = { circle: 'ellipse', dcircle: 'ellipse', start: 'ellipse', end: 'ellipse', junction: 'ellipse', commit: 'ellipse', 'commit-merge': 'ellipse', 'commit-highlight': 'ellipse', 'commit-reverse': 'ellipse', usecase: 'ellipse', history: 'ellipse', 'history-deep': 'ellipse', 'flow-final': 'ellipse', decision: 'diamond', choice: 'diamond' };
const CSS_ESC = s => String(s).replace(/["\\]/g, '\\$&');
const rectOf = (S, id) => { const r = S.rects && S.rects.get && S.rects.get(id); return r ? { x: r.x, y: r.y, w: r.w, h: r.h } : null; };
export const hullOf = prims => { const b = prims.map(primBox), x = Math.min(...b.map(q => q.x)), y = Math.min(...b.map(q => q.y)); return { x, y, w: Math.max(...b.map(q => q.x + q.w)) - x, h: Math.max(...b.map(q => q.y + q.h)) - y }; };
/* el principio de un trazo, hasta `len` */
function cut(pts, len) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l >= len) { out.push([a[0] + (b[0] - a[0]) * len / l, a[1] + (b[1] - a[1]) * len / l]); break; } out.push(b); len -= l; }
  return out;
}
/* una curva, con los puntos justos para que Excalidraw la trace igual y se pueda mover a mano */
function curvePoints(d, steps = 4) {
  const sub = parsePath(d)[0]; if (!sub) return null; const out = [sub.from];
  for (const s of sub.segs) {
    if (s.t !== 'C') { out.push(s.p); continue; }
    const n = sub.segs.length > 1 ? 2 : steps; for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; out.push([0, 1].map(j => u ** 3 * s.p0[j] + 3 * u * u * t * s.a[j] + 3 * u * t * t * s.b[j] + t ** 3 * s.p[j])); }
  }
  return out;
}

/* ---------- secuencia ---------- */
/* La línea de vida lleva una zona invisible a la que enganchar mensajes nuevos. Los que ya hay tienen cada uno su punto, porque
   contra un recipiente tan alto y estrecho Excalidraw no mantiene la altura. Zona y puntos van en el grupo del participante */
export function sequenceOf(mounted, { prefix = 'x' } = {}) {
  const { host, inst } = mounted, css = cascade(host.ownerDocument), S = inst.state, canvas = css.color(host, '--gx-canvas') || parseColor(css.variable(host, '--gx-canvas')) || [255, 255, 255, 1];
  const world = host.querySelector('.gx-seq .gx-world'), els = [], anchors = new Map(), nest = new Map(), q = sel => [...world.querySelectorAll(sel)], ids = new Set(), parts = [];
  const uniq = id => { let k = id, n = 2; while (ids.has(k)) k = `${id}-${n++}`; ids.add(k); return k; };
  const put = (list, id, piece, opt = {}) => { const r = assemble(list, { id: uniq(`${prefix}.${id}`), piece, bg: canvas, bind: false, base: () => false, ...opt }); els.push(...r.els); parts.push({ piece, els: r.els }); return r; };
  const from = g => convert(g, css, { self: true }), tagged = (g, id, piece, cls, opt) => { const prims = from(g); if (prims.length) put(prims, id, piece, { base: p => p.cls.includes(cls), ...opt }); };
  q('.gx-seq-box').forEach((g, i) => { const prims = from(g); put(prims, 'caja-' + (i + 1), 'secuencia/caja', { base: p => p === prims[0] }); });
  q('.gx-seq-ph').forEach((g, i) => tagged(g, 'fase-' + (i + 1), 'secuencia/fase', 'gx-seq-phase'));
  const tabs = q('.gx-seq-frt'); let t = 0;
  q('.gx-seq-fr').forEach((g, i) => { const block = /\bb-(\w+)/.exec(g.getAttribute('class'))[1], prims = from(g); if (block !== 'rect') prims.push(...from(tabs[t++])); put(prims, `marco-${block}-${i + 1}`, 'secuencia/marco-' + block, { base: p => p.cls.includes('gx-seq-frame') || p.cls.includes('gx-seq-rect') }); });
  /* línea de vida + cabecera: un solo grupo; se mueven juntas */
  const heads = q('.gx-seq-p'), lines = q('.gx-seq-life > path:not(.gx-seq-x)'), ends = q('.gx-seq-life > .gx-seq-x') , later = [];
  heads.forEach(g => {
    const id = g.getAttribute('data-id'), x = S.seq.X.get(id), line = lines.find(l => Math.abs(parsePath(l.getAttribute('d'))[0].from[0] - x) < .6), seg = parsePath(line.getAttribute('d'))[0], y0 = seg.from[1], y1 = seg.segs[0].p[1], gid = uniq(`${prefix}.${slug(id)}`);
    const life = assemble(from(line).concat(ends.filter(e => Math.abs(parsePath(e.getAttribute('d'))[0].from[0] + 11 - x) < .6).flatMap(from)), { id: gid + '.vida', bg: canvas, base: () => false, bind: false, group: false }).els;
    const zone = element('rectangle', gid + '.zona', { x: x - 7, y: y0, w: 14, h: y1 - y0 }), bars = q(`.gx-seq-act[data-id="${CSS_ESC(id)}"]`).flatMap(from), act = assemble(bars, { id: gid + '.activa', bg: canvas, base: () => false, bind: false, group: false }).els;
    zone.customData = { graphx: 'secuencia/linea' }; [...life, zone, ...act].forEach(e => { e.groupIds = [gid]; });
    els.push(...life, zone, ...act); anchors.set(id, zone); later.push([g, gid, id, [...life, zone, ...act]]);
  });
  later.forEach(([g, gid, id, line]) => { const sh = /\bsh-([\w-]+)/.exec(g.getAttribute('class')); const r = assemble(from(g), { id: gid, piece: sh ? 'secuencia/participante-forma' : 'secuencia/participante', bg: canvas, anchorKind: ANCHOR[sh && sh[1]] || 'rectangle' }); els.push(...r.els); if (r.anchor) nest.set(id, r.anchor); parts.push({ piece: sh ? 'secuencia/participante-forma' : 'secuencia/participante', id, els: [...line, ...r.els] }); });
  q('.gx-seq-note-b').forEach((g, i) => tagged(g, 'nota-' + (i + 1), 'secuencia/nota', 'gx-seq-notebox'));
  q('.gx-seq-msg').forEach((g, i) => {
    const m = g._m, gid = uniq(`${prefix}.mensaje-${i + 1}`), st = strokeOf(css, g._line, canvas), self = m.kind === 'self' || m.from === m.to, sub = parsePath(g._line.getAttribute('d'))[0], raw = [sub.from, ...sub.segs.map(s => s.p)];
    const A = m.from == null ? null : anchors.get(m.from), B = m.to == null ? null : anchors.get(m.to), pts = raw.map(p => [...p]);
    const edge = (el, right) => (right ? el.x + el.width : el.x);
    /* la flecha acaba en el borde de la zona, no a unos píxeles de la línea */
    if (A) pts[0][0] = edge(A, self || raw[raw.length - 1][0] > raw[0][0]); const last = pts[pts.length - 1];
    if (B && (self || Math.abs(last[0] - (B.x + 7)) < 14)) last[0] = edge(B, self || last[0] > raw[0][0] === false);
    const mk = k => { const v = g._line.getAttribute(k); if (!v) return null; const h = /-m-([a-z-]+?)-(?:added|modified|removed|unchanged|lit|c\w*|u\d+)\)?/.exec(v); return HEADS[(h && h[1]) || 'arrow'][0]; };
    const piece = 'secuencia/mensaje-' + (m.from == null ? 'encontrado' : m.to == null ? 'perdido' : self ? 'self' : m.kind || 'call');
    /* rectas, no acodadas: una acodada rodearía la línea de vida entera al mover a un participante */
    const target = B && !self && Math.abs(last[0] - (B.x + 7)) > 20 && nest.get(m.to) ? nest.get(m.to) : B;
    const point = (el, p, end) => {
      if (!el || self) return null; if (el.type !== 'rectangle' || el.width !== 14) return el;
      const q = element('rectangle', `${gid}.${end}`, { x: el.x, y: p[1] - 5, w: 14, h: 10 }, { groups: el.groupIds }); q.customData = { graphx: 'secuencia/linea' }; els.splice(els.indexOf(el) + 1, 0, q); return q;
    };
    /* uno a sí mismo no se engancha (Excalidraw aplastaría el lazo): va en el grupo de su participante y se mueve con él */
    const groups = self && A ? [gid, A.groupIds[0]] : [gid];
    const flecha = arrow(gid + '.flecha', pts, { from: point(A, pts[0], 'sale'), to: point(target, last, 'llega'), startHead: mk('marker-start'), endHead: mk('marker-end'), ...st, groups, piece, elbow: self }); els.push(...flecha);
    const rest = [...g.children].filter(c => c !== g._line).flatMap(from); const r = assemble(rest, { id: gid, bg: canvas, base: () => false }); if (self && A) r.els.forEach(e => { e.groupIds.push(A.groupIds[0]); }); els.push(...r.els); parts.push({ piece, els: [...flecha, ...r.els] });
  });
  return { css, canvas, bg: hex(canvas), els, anchors, parts };
}
