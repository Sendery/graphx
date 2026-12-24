/* GraphX · layouts propios por tipo de diagrama.
 *
 * ELK coloca bien un grafo de piezas y flechas. Otros diagramas de Mermaid no son eso: un gantt es
 * una fila por tarea sobre un eje de fechas, un gitGraph un carril por rama en orden cronológico,
 * un sankey columnas con cintas proporcionales… Cada función de aquí recibe las piezas visibles y
 * devuelve dónde va cada una, por dónde van las aristas y una capa de fondo (ejes, marcas, curvas).
 * El motor la usa en vez de ELK cuando el diagrama lo pide con `layout.mode`, y todo lo demás
 * (tooltip, panel, selección, plegar y desplegar, animación) funciona igual.
 *
 *   GraphX.layouts[mode](ctx) → { rects: Map<id,{x,y,w,h}>, paths: Map<edgeId,{pts|d,label,width}>, bbox, deco }
 *   ctx: { M, roots, vis, exp, vedges, size(id), textW, spec, now, cvar(id), lang, view }
 *   view: { w, h, narrow }, el lienzo en unidades del mundo a tamaño de lectura; sin él (no se conoce el
 *   tamaño, o `layout.adapt: false`), cada modo usa sus medidas de siempre. `grow: true` en el resultado
 *   pide que en un móvil el lienzo crezca con el dibujo.
 *
 * Son funciones puras (no tocan el DOM) y `deco` es el mismo árbol SVG descriptivo que usan las
 * formas: `{ tag, attrs, children, text }`.                                                        */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GraphX = Object.assign(root.GraphX || {}, { layouts: api });
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const DAY = 864e5, HEAD = 44;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const r1 = v => Math.round(v * 10) / 10;
  const E = (tag, attrs, children, text) => ({ tag, attrs: attrs || {}, children: children || [], text: text == null ? undefined : String(text) });
  const toMs = v => {
    if (v == null) return null;
    if (typeof v === 'number') return v;
    const s = String(v), t = Date.parse(s.length === 10 ? s + 'T00:00:00Z' : s.replace(' ', 'T') + (/Z|[+-]\d\d:?\d\d$/.test(s) ? '' : 'Z'));
    return isNaN(t) ? null : t;
  };
  function helpers(ctx) {
    const { M, vis, exp } = ctx;
    const kids = id => M.get(id).children.filter(c => vis.has(c));
    const open = id => exp.has(id) && kids(id).length > 0;
    return { kids, open };
  }
  function bboxOf(rects, extra) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const r of rects.values()) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); }
    (extra || []).forEach(b => { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); });
    if (x0 === Infinity) return { x: 0, y: 0, w: 400, h: 200 };
    return { x: x0 - 24, y: y0 - 24, w: x1 - x0 + 48, h: y1 - y0 + 48 };
  }
  const midLabel = (v, a, b, textW) => {
    if (!v.label) return null;
    const w = Math.ceil(textW(v.label, 11, 500)) + 16;
    return { x: (a.x + b.x) / 2 - w / 2, y: (a.y + b.y) / 2 - 10, w, h: 20 };
  };
  const center = r => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
  const L10N = {
    es: { months: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'], today: 'hoy', more: 'más' },
    en: { months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], today: 'today', more: 'more' }
  };

  /* ---------- gantt: una fila por tarea sobre un eje de fechas común ---------- */
  function gantt(ctx) {
    const { M, roots, vis, vedges, textW, spec } = ctx, { kids, open } = helpers(ctx), L = L10N[ctx.lang] || L10N.es;
    let lo = Infinity, hi = -Infinity;
    for (const n of M.values()) if (n.span) [n.span.start, n.span.end].forEach(v => { const t = toMs(v); if (t != null) { lo = Math.min(lo, t); hi = Math.max(hi, t); } });
    if (!(lo < Infinity)) { lo = Date.UTC(2020, 0, 1); hi = lo + 30 * DAY; }
    if (hi <= lo) hi = lo + DAY;
    const V = ctx.view, days = (hi - lo) / DAY, X0 = V && V.narrow ? 14 : 24;
    /* el eje cabe en el lienzo: un gantt se lee mirando a la vez el principio y el final */
    const chartW = V ? clamp(V.w - 2 * X0 - 12, 250, Math.max(days * 60, 760)) : clamp(days * 34, 640, 1600), k = chartW / (hi - lo);
    const TOP = 46, ROW = 36, BAR = 24;
    const xOf = t => X0 + (t - lo) * k;
    const rects = new Map();
    let y = TOP + 6;
    const placeTask = id => {
      const n = M.get(id), s = n.span ? toMs(n.span.start) : null, e = n.span ? toMs(n.span.end != null ? n.span.end : n.span.start) : null;
      if (s == null) { const z = ctx.size(id); rects.set(id, { x: X0, y: y + (ROW - Math.min(z.h, BAR)) / 2, w: z.w, h: Math.min(z.h, BAR) }); }
      else if ((n.span.milestone) || e == null || e - s < 1) rects.set(id, { x: xOf(s) - 12, y: y + (ROW - 24) / 2, w: 24, h: 24 });
      else rects.set(id, { x: xOf(s), y: y + (ROW - BAR) / 2, w: Math.max((e - s) * k, 8), h: BAR });
      if (V && s != null) {
        /* la etiqueta que no cabe en su barra va a la derecha o, si se sale, a la izquierda */
        const q = rects.get(id), lw = textW(n.label, 12, 600) + 16, inside = !n.span.milestone && lw <= q.w;
        n.labelSide = !inside && q.x + q.w + lw > W && q.x - lw > 0 ? 'left' : null;
      }
      y += ROW;
    };
    /* a la derecha, sitio para las etiquetas que no caben dentro de su barra */
    const W = V ? X0 + chartW + X0 : X0 + chartW + 24 + 170;
    for (const r of roots.filter(v => vis.has(v))) {
      if (open(r)) {
        const y0 = y; y += HEAD - 4;
        kids(r).forEach(placeTask);
        y += 10;
        rects.set(r, { x: 6, y: y0, w: W - 6, h: y - y0 });
        y += 12;
      } else placeTask(r);
    }
    const bottom = y;
    /* eje: marcas de fecha, fines de semana, hoy */
    const deco = [], step = [1, 2, 7, 14, 30, 61, 91, 182, 365].find(d => d * DAY * k >= 62) || 365;
    const first = new Date(lo); first.setUTCHours(0, 0, 0, 0);
    let t = first.getTime();
    if (step === 7 || step === 14) while (new Date(t).getUTCDay() !== 1) t += DAY;
    if (spec.layout && spec.layout.weekends) {
      for (let d = first.getTime(); d < hi; d += DAY) { const dow = new Date(d).getUTCDay(); if (dow === 0 || dow === 6) deco.push(E('rect', { class: 'gx-lg-wknd', x: r1(xOf(Math.max(d, lo))), y: TOP - 8, width: r1(Math.max(0, Math.min(d + DAY, hi) - Math.max(d, lo)) * k), height: bottom - TOP + 8 })); }
    }
    /* por meses, cada marca cae el día 1 (un mes no son 30 días) */
    const nextT = t0 => { if (step < 30) return t0 + step * DAY; const d = new Date(t0), m = { 30: 1, 61: 2, 91: 3, 182: 6, 365: 12 }[step] || 1; return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m, 1); };
    if (step >= 30) { const d = new Date(lo); t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); }
    for (; t <= hi; t = nextT(t)) {
      if (t < lo) continue;
      const x = r1(xOf(t)), d = new Date(t);
      deco.push(E('path', { class: 'gx-lg-grid', d: `M${x},${TOP - 8}V${bottom}` }));
      deco.push(E('text', { class: 'gx-lg-tick', x, y: TOP - 16, 'text-anchor': 'middle' }, null, step >= 30 ? `${L.months[d.getUTCMonth()]} ${d.getUTCFullYear()}` : `${d.getUTCDate()} ${L.months[d.getUTCMonth()]}`));
    }
    deco.push(E('path', { class: 'gx-lg-axis', d: `M${X0},${TOP - 8}H${X0 + chartW}` }));
    if (ctx.now >= lo && ctx.now <= hi) {
      const x = r1(xOf(ctx.now));
      deco.push(E('path', { class: 'gx-lg-today', d: `M${x},${TOP - 10}V${bottom}` }), E('text', { class: 'gx-lg-todayt', x, y: TOP - 30, 'text-anchor': 'middle' }, null, L.today));
    }
    /* dependencias: del final de una barra al principio de la siguiente, en escuadra */
    const paths = new Map();
    for (const v of vedges) {
      const a = rects.get(v.from), b = rects.get(v.to); if (!a || !b) continue;
      if (v.list.every(e => e.emphasis === 'muted')) continue;
      const ay = a.y + a.h / 2, by = b.y + b.h / 2, ax = a.x + a.w, bx = b.x;
      /* con hueco, en escuadra; si la siguiente empieza donde acaba esta, una bajada vertical corta */
      const xd = clamp(bx + 10, a.x + 4, ax - 4);
      const pts = bx >= ax + 18 ? [{ x: ax, y: ay }, { x: ax + 9, y: ay }, { x: ax + 9, y: by }, { x: bx, y: by }]
        : b.y > a.y ? [{ x: xd, y: a.y + a.h }, { x: xd, y: b.y }] : [{ x: xd, y: a.y }, { x: xd, y: b.y + b.h }];
      paths.set(v.id, { pts, label: null });
    }
    return { rects, paths, bbox: bboxOf(rects, [{ x: V && V.narrow ? 18 : 0, y: TOP - 40, w: V && V.narrow ? W - 36 : W, h: 10 }]), deco, grow: true };
  }

  /* ---------- gitGraph: un carril por rama, los commits en orden cronológico ---------- */
  function git(ctx) {
    ctx.M.forEach(n => { if (n.labelSide === 'row') n.labelSide = null; });
    if (ctx.view && ctx.view.narrow) return gitDown(ctx);
    const { M, roots, vis, vedges } = ctx, { open } = helpers(ctx);
    const lanes = roots.filter(r => vis.has(r) && M.get(r).isLane);
    const LABEL = 150, ROW = 84;
    const rects = new Map(), laneY = new Map(lanes.map((l, i) => [l, 12 + i * ROW]));
    const commits = [...M.values()].filter(n => !n.isLane && vis.has(n.id)).sort((a, b) => a.order - b.order);
    /* una columna por commit, tan ancha como su etiqueta más larga (con un mínimo) */
    const COL = clamp(Math.max(0, ...commits.map(n => ctx.size(n.id).w)) + 18, 88, 190);
    const W = LABEL + 30 + Math.max(commits.length, 1) * COL;
    commits.forEach((n, i) => {
      const z = ctx.size(n.id), cy = (laneY.get(n.laneId) != null ? laneY.get(n.laneId) : 12) + ROW / 2 - 4, cx = LABEL + 30 + i * COL + COL / 2;
      rects.set(n.id, { x: cx - z.w / 2, y: cy - z.h / 2, w: z.w, h: z.h });
    });
    lanes.forEach(l => {
      if (open(l)) rects.set(l, { x: 6, y: laneY.get(l), w: W, h: ROW - 8 });
      else { const z = ctx.size(l); rects.set(l, { x: 6, y: laneY.get(l) + (ROW - 8 - z.h) / 2, w: z.w, h: z.h }); }
    });
    /* misma rama: recta de punto a punto; de una rama a otra (al abrirla o al fusionar), una curva */
    const paths = new Map();
    for (const v of vedges) {
      const a = rects.get(v.from), b = rects.get(v.to); if (!a || !b) continue;
      /* una rama plegada es una tarjeta al margen: su historia no se dibuja como línea */
      if (M.get(v.from).isLane || M.get(v.to).isLane) continue;
      const ca = center(a), cb = center(b);
      if (Math.abs(ca.y - cb.y) < 1) { paths.set(v.id, { pts: [ca, cb], label: null }); continue; }
      /* como Mermaid: una rama nueva baja (o sube) en vertical desde su commit padre y sigue por su
         carril; un merge o un cherry-pick sigue por su carril y llega en vertical al commit destino.
         Así cada línea solo recorre su propio carril y no pasa por encima de commits ajenos. */
      const merge = v.list.some(e => e.label === 'merge' || e.label === 'cherry-pick');
      const pts = merge ? [ca, { x: cb.x, y: ca.y }, cb] : [ca, { x: ca.x, y: cb.y }, cb];
      paths.set(v.id, { pts, label: null, radius: 18 });
    }
    return { rects, paths, bbox: bboxOf(rects), deco: [] };
  }

  /* En un móvil el historial baja: una columna por rama y los commits de arriba abajo */
  function gitDown(ctx) {
    const { M, roots, vis, vedges } = ctx, { open } = helpers(ctx);
    const lanes = roots.filter(r => vis.has(r) && M.get(r).isLane), rects = new Map(), TOP = 62, ROW = 74;
    const commits = [...M.values()].filter(n => !n.isLane && vis.has(n.id)).sort((a, b) => a.order - b.order);
    const colW = Math.max((ctx.view.w - 6) / Math.max(lanes.length, 1), 92), DOT = 24;
    const X = new Map(lanes.map((l, i) => [l, 6 + i * colW])), H = TOP + Math.max(commits.length, 1) * ROW + 14;
    /* la línea baja por la izquierda de cada carril y los textos van a su derecha, en varias líneas */
    commits.forEach((n, i) => { const cx = (X.get(n.laneId) != null ? X.get(n.laneId) : 6) + DOT; n.labelSide = 'row'; n._labelRoom = colW - 6 - DOT - 20; rects.set(n.id, { x: cx - 15, y: TOP + i * ROW + ROW / 2 - 15, w: 30, h: 30 }); });
    lanes.forEach(l => { const z = ctx.size(l); rects.set(l, open(l) ? { x: X.get(l), y: 0, w: colW - 6, h: H } : { x: X.get(l), y: 0, w: Math.min(z.w, colW - 6), h: z.h }); });
    const paths = new Map();
    for (const v of vedges) {
      const a = rects.get(v.from), b = rects.get(v.to); if (!a || !b || M.get(v.from).isLane || M.get(v.to).isLane) continue;
      const ca = center(a), cb = center(b), merge = v.list.some(e => e.label === 'merge' || e.label === 'cherry-pick');
      paths.set(v.id, { pts: Math.abs(ca.x - cb.x) < 1 ? [ca, cb] : merge ? [ca, { x: ca.x, y: cb.y }, cb] : [ca, { x: cb.x, y: ca.y }, cb], label: null, radius: 18 });
    }
    return { rects, paths, bbox: tight(rects), deco: [], grow: true };
  }
  const tight = (rects, extra) => { const b = bboxOf(rects, extra); return { x: b.x + 18, y: b.y + 18, w: b.w - 36, h: b.h - 36 }; };

  /* ---------- sankey: columnas por profundidad, barras y cintas proporcionales ---------- */
  function sankey(ctx) {
    const { M, vis, vedges } = ctx;
    const nodes = [...M.values()].filter(n => vis.has(n.id) && !(ctx.exp.has(n.id) && n.children.some(c => vis.has(c))) && !n.isLane).sort((a, b) => a.order - b.order);
    const wOf = v => v.list.reduce((s, e) => s + (typeof e.weight === 'number' ? e.weight : 1), 0);
    const ins = new Map(), outs = new Map();
    nodes.forEach(n => { ins.set(n.id, []); outs.set(n.id, []); });
    const links = vedges.filter(v => ins.has(v.to) && outs.has(v.from) && v.from !== v.to);
    links.forEach(v => { outs.get(v.from).push(v); ins.get(v.to).push(v); });
    /* columna = camino más largo desde un origen; las aristas que cierran un ciclo (retornos de un
       recorrido en profundidad) no cuentan, y las columnas que quedan vacías se compactan */
    const back = new Set(), state = new Map();
    const dfs = id => { state.set(id, 1); outs.get(id).forEach(v => { const s = state.get(v.to); if (s === 1) back.add(v.id); else if (!s) dfs(v.to); }); state.set(id, 2); };
    nodes.forEach(n => { if (!state.get(n.id)) dfs(n.id); });
    const fwd = links.filter(v => !back.has(v.id));
    const depth = new Map(nodes.map(n => [n.id, 0]));
    for (let it = 0; it < nodes.length; it++) { let ch = false; fwd.forEach(v => { if (depth.get(v.to) < depth.get(v.from) + 1) { depth.set(v.to, depth.get(v.from) + 1); ch = true; } }); if (!ch) break; }
    const used = [...new Set(depth.values())].sort((a, b) => a - b), dense = new Map(used.map((d, i) => [d, i]));
    depth.forEach((d, id) => depth.set(id, dense.get(d)));
    const ncol = used.length || 1;
    const value = id => Math.max(ins.get(id).reduce((s, v) => s + wOf(v), 0), outs.get(id).reduce((s, v) => s + wOf(v), 0), 1);
    const cols = Array.from({ length: ncol }, () => []);
    nodes.forEach(n => cols[depth.get(n.id)].push(n.id));
    const V = ctx.view, GAP = 20, W = V ? clamp(V.w - (V.narrow ? 0 : 70), 280, Math.max(720, ncol * 270)) : Math.max(720, ncol * 250), H = V ? (V.narrow ? clamp(nodes.length * 62, 340, 640) : clamp(V.h - 60, 340, 620)) : 520;
    const scale = Math.min(...cols.map(c => (H - (c.length - 1) * GAP) / (c.reduce((s, id) => s + value(id), 0) || 1)));
    const EDGE = V && V.narrow ? 12 : 40, colX = i => EDGE + (ncol > 1 ? i * (W - 2 * EDGE) / (ncol - 1) : (W - 2 * EDGE) / 2);
    const rects = new Map(), yMid = new Map();
    cols.forEach((c, i) => {
      /* orden en la columna: por la altura media de lo que le llega (menos cruces) */
      if (i > 0) c.sort((a, b) => { const m = id => { const src = ins.get(id).map(v => yMid.get(v.from)).filter(x => x != null); return src.length ? src.reduce((s, x) => s + x, 0) / src.length : 0; }; return m(a) - m(b); });
      const total = c.reduce((s, id) => s + value(id) * scale, 0) + (c.length - 1) * GAP;
      let y = 20 + (H - total) / 2;
      c.forEach(id => { const h = Math.max(value(id) * scale, 4); rects.set(id, { x: colX(i) - 8, y, w: 16, h }); yMid.set(id, y + h / 2); M.get(id).labelSide = i === ncol - 1 && ncol > 1 ? 'left' : 'right'; y += h + GAP; });
    });
    /* cintas: apiladas a lo largo de cada barra, en el orden vertical de su otro extremo */
    const paths = new Map(), offOut = new Map(), offIn = new Map();
    const byY = (a, b, key) => rects.get(a[key]).y - rects.get(b[key]).y;
    nodes.forEach(n => { outs.get(n.id).sort((a, b) => byY(a, b, 'to')); ins.get(n.id).sort((a, b) => byY(a, b, 'from')); });
    nodes.forEach(n => {
      let o = 0; outs.get(n.id).forEach(v => { offOut.set(v.id, o); o += wOf(v) * scale; });
      let q = 0; ins.get(n.id).forEach(v => { offIn.set(v.id, q); q += wOf(v) * scale; });
    });
    links.forEach(v => {
      const a = rects.get(v.from), b = rects.get(v.to), t = Math.max(wOf(v) * scale, 1.5);
      const sx = a.x + a.w, sy = a.y + offOut.get(v.id) + t / 2, tx = b.x, ty = b.y + offIn.get(v.id) + t / 2, dx = (tx - sx) / 2;
      paths.set(v.id, { d: `M${r1(sx)},${r1(sy)} C${r1(sx + dx)},${r1(sy)} ${r1(tx - dx)},${r1(ty)} ${r1(tx)},${r1(ty)}`, width: r1(t), label: null });
    });
    const labelRoom = [{ x: 0, y: 0, w: V && ncol > 1 ? W : W + 150, h: H + 40 }];
    return { rects, paths, bbox: V && V.narrow ? tight(rects, labelRoom) : bboxOf(rects, labelRoom), deco: [], grow: true };
  }

  /* ---------- treemap: teselado «squarified» por valor ---------- */
  function squarify(items, box) {
    const out = [], total = items.reduce((s, x) => s + x.v, 0) || 1, area = box.w * box.h;
    const list = items.map(x => ({ id: x.id, a: x.v / total * area })).filter(x => x.a > 0).sort((a, b) => b.a - a.a);
    let r = Object.assign({}, box);
    const worst = (row, side) => { const s = row.reduce((t, x) => t + x.a, 0), mx = Math.max(...row.map(x => x.a)), mn = Math.min(...row.map(x => x.a)); return Math.max(side * side * mx / (s * s), (s * s) / (side * side * mn)); };
    let row = [];
    const flush = () => {
      if (!row.length) return;
      const s = row.reduce((t, x) => t + x.a, 0), horiz = r.w >= r.h;
      if (horiz) { const w = s / r.h; let y = r.y; row.forEach(x => { const h = x.a / w; out.push({ id: x.id, x: r.x, y, w, h }); y += h; }); r = { x: r.x + w, y: r.y, w: r.w - w, h: r.h }; }
      else { const h = s / r.w; let x0 = r.x; row.forEach(x => { const w = x.a / h; out.push({ id: x.id, x: x0, y: r.y, w, h }); x0 += w; }); r = { x: r.x, y: r.y + h, w: r.w, h: r.h - h }; }
      row = [];
    };
    for (const it of list) {
      const side = Math.min(r.w, r.h);
      if (!row.length || worst(row.concat(it), side) <= worst(row, side)) row.push(it); else { flush(); row.push(it); }
    }
    flush();
    return out;
  }
  function treemap(ctx) {
    const { M, roots, vis } = ctx, { kids, open } = helpers(ctx);
    const val = id => { const n = M.get(id); return n.children.length ? n.children.reduce((s, c) => s + val(c), 0) : (typeof n.value === 'number' ? Math.max(n.value, 0) : 0); };
    const rects = new Map(), GAP = 4;
    const place = (id, box) => {
      rects.set(id, box);
      if (!open(id)) return;
      const inner = { x: box.x + 8, y: box.y + HEAD, w: Math.max(box.w - 16, 10), h: Math.max(box.h - HEAD - 8, 10) };
      squarify(kids(id).map(c => ({ id: c, v: val(c) || 1 })), inner).forEach(c => place(c.id, { x: c.x + GAP / 2, y: c.y + GAP / 2, w: Math.max(c.w - GAP, 8), h: Math.max(c.h - GAP, 8) }));
    };
    const top = roots.filter(r => vis.has(r)), total = top.reduce((s, r) => s + val(r), 0) || 1;
    const V = ctx.view, W = V ? V.w - 14 : 1100, H = V ? (V.narrow ? W * 1.45 : clamp(V.h - 14, 380, 900)) : clamp(Math.sqrt(total) * 18, 460, 760);
    if (top.length === 1) place(top[0], { x: 0, y: 0, w: W, h: H });
    else squarify(top.map(r => ({ id: r, v: val(r) || 1 })), { x: 0, y: 0, w: W, h: H }).forEach(c => place(c.id, { x: c.x + GAP / 2, y: c.y + GAP / 2, w: Math.max(c.w - GAP, 1), h: Math.max(c.h - GAP, 1) }));
    return { rects, paths: new Map(), bbox: V ? tight(rects) : bboxOf(rects), deco: [], grow: true };
  }

  /* ---------- timeline: periodos sobre un eje, sus eventos debajo ---------- */
  function timeline(ctx) {
    const { M, roots, vis } = ctx, { kids, open } = helpers(ctx);
    if (ctx.view && ctx.view.narrow) return timelineDown(ctx);
    const rects = new Map(), deco = [], GAP = 18, EV_GAP = 10;
    const tops = roots.filter(r => vis.has(r));
    /* una sección (`section` en Mermaid) agrupa periodos; el conversor la marca con `section: true` */
    const hasSections = tops.some(r => M.get(r).section);
    const AXIS = hasSections ? 16 + HEAD + 18 : 30, PTOP = AXIS + 22;
    let x = 10, bottom = PTOP;
    const dots = [];
    const period = id => {
      const n = M.get(id);
      if (open(id)) {
        const ev = kids(id), w = Math.max(ctx.view ? 150 : 190, ...ev.map(c => ctx.size(c).w + 28), ctx.textW(n.label, 12.5, 700) + 90);
        let y = PTOP + HEAD;
        ev.forEach(c => { const z = ctx.size(c); rects.set(c, { x: x + 14, y, w: w - 28, h: z.h }); y += z.h + EV_GAP; });
        rects.set(id, { x, y: PTOP, w, h: y - PTOP + 4 });
        bottom = Math.max(bottom, y + 4); dots.push({ x: x + w / 2, id }); x += w + GAP;
      } else { const z = ctx.size(id); rects.set(id, { x, y: PTOP, w: z.w, h: z.h }); bottom = Math.max(bottom, PTOP + z.h); dots.push({ x: x + z.w / 2, id }); x += z.w + GAP; }
    };
    tops.forEach(r => {
      if (M.get(r).section && open(r)) {
        const x0 = x; x += 12;
        kids(r).forEach(period);
        x += 12 - GAP;
        rects.set(r, { x: x0, y: 16, w: x - x0, h: 0 });
        x += GAP + 8;
      } else period(r);
    });
    for (const [id, r] of rects) if (r.h === 0) r.h = bottom - r.y + 14;
    const x1 = x - GAP;
    deco.push(E('path', { class: 'gx-lg-tl', d: `M4,${AXIS}H${x1 + 14}` }), E('path', { class: 'gx-lg-tlhead', d: `M${x1 + 8},${AXIS - 6}L${x1 + 18},${AXIS}L${x1 + 8},${AXIS + 6}` }));
    dots.forEach(d => deco.push(E('path', { class: 'gx-lg-tlstem', d: `M${r1(d.x)},${AXIS}V${PTOP}` }), E('circle', { class: 'gx-lg-tldot', cx: r1(d.x), cy: AXIS, r: 6, style: ctx.cvar(d.id) ? `fill:${ctx.cvar(d.id)}` : undefined })));
    return { rects, paths: new Map(), bbox: bboxOf(rects, [{ x: 0, y: AXIS - 10, w: x1 + 24, h: 20 }]), deco };
  }

  /* En un móvil el eje baja por la izquierda y cada periodo es una caja a su derecha */
  function timelineDown(ctx) {
    const { M, roots, vis } = ctx, { kids, open } = helpers(ctx), rects = new Map(), deco = [], dots = [], AX = 14, W = ctx.view.w - 14;
    let y = 10;
    const period = (id, x, w) => {
      dots.push({ y: y + 21, id });
      if (open(id)) { const y0 = y; y += HEAD; kids(id).forEach(c => { const z = ctx.size(c, w - 20); rects.set(c, { x: x + 10, y, w: w - 20, h: z.h }); y += z.h + 8; }); rects.set(id, { x, y: y0, w, h: y + 4 - y0 }); y += 18; }
      else { const z = ctx.size(id); rects.set(id, { x, y, w: Math.max(z.w, Math.min(w, 212)), h: z.h }); y += z.h + 14; }
    };
    roots.filter(r => vis.has(r)).forEach(r => {
      if (M.get(r).section && open(r)) { const y0 = y; y += HEAD; kids(r).forEach(k => period(k, AX + 30, W - AX - 38)); y -= 4; rects.set(r, { x: AX + 20, y: y0, w: W - AX - 20, h: y - y0 }); y += 14; }
      else period(r, AX + 20, W - AX - 20);
    });
    deco.push(E('path', { class: 'gx-lg-tl', d: `M${AX},4V${y}` }), E('path', { class: 'gx-lg-tlhead', d: `M${AX - 6},${y - 6}L${AX},${y + 4}L${AX + 6},${y - 6}` }));
    dots.forEach(d => deco.push(E('path', { class: 'gx-lg-tlstem', d: `M${AX},${r1(d.y)}H${rects.get(d.id).x}` }), E('circle', { class: 'gx-lg-tldot', cx: AX, cy: r1(d.y), r: 6, style: ctx.cvar(d.id) ? `fill:${ctx.cvar(d.id)}` : undefined })));
    return { rects, paths: new Map(), bbox: tight(rects, [{ x: 4, y: 4, w: 10, h: y }]), deco, grow: true };
  }

  /* ---------- journey: las tareas en fila y, debajo, la curva de emoción ---------- */
  function journey(ctx) {
    if (ctx.view && ctx.view.narrow) return journeyDown(ctx);
    const { M, roots, vis } = ctx, { kids, open } = helpers(ctx);
    const rects = new Map(), deco = [], GAP = 16;
    let x = 10, rowH = 0;
    const tasks = [];
    const task = (id, y) => { const z = ctx.size(id); rects.set(id, { x, y, w: z.w, h: z.h }); tasks.push(id); rowH = Math.max(rowH, z.h); x += z.w + GAP; };
    roots.filter(r => vis.has(r)).forEach(r => {
      if (open(r)) { const x0 = x; x += 12; kids(r).forEach(c => task(c, 16 + HEAD)); x += 12 - GAP; rects.set(r, { x: x0, y: 16, w: x - x0, h: 0 }); x += GAP + 6; }
      else task(r, 16 + HEAD);
    });
    const secBottom = 16 + HEAD + rowH + 14;
    for (const r of rects.values()) if (r.h === 0) r.h = secBottom - r.y;
    /* cinco niveles: arriba, muy buena; abajo, muy mala */
    const top = secBottom + 30, LV = 30, pts = [];
    for (let s = 5; s >= 1; s--) deco.push(E('path', { class: 'gx-lg-lv', d: `M4,${top + (5 - s) * LV}H${x}` }));
    tasks.filter(id => typeof M.get(id).score === 'number').forEach(id => { const n = M.get(id), r = rects.get(id), sc = clamp(Math.round(n.score), 1, 5); pts.push({ x: r.x + r.w / 2, y: top + (5 - sc) * LV, sc, id }); });
    if (pts.length > 1) {
      let d = `M${r1(pts[0].x)},${pts[0].y}`;
      for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], mx = (a.x + b.x) / 2; d += ` C${r1(mx)},${a.y} ${r1(mx)},${b.y} ${r1(b.x)},${b.y}`; }
      deco.push(E('path', { class: 'gx-lg-jcurve', d }));
    }
    pts.forEach(p => {
      deco.push(E('path', { class: 'gx-lg-jstem', d: `M${r1(p.x)},${secBottom - 14}V${p.y - 12}` }), face(ctx, p));
    });
    return { rects, paths: new Map(), bbox: bboxOf(rects, [{ x: 0, y: top - 16, w: x, h: 4 * LV + 32 }]), deco };
  }
  function face(ctx, p) {
    const col = ctx.cvar(p.id), mouth = p.sc >= 4 ? `M-5,3Q0,8 5,3` : p.sc === 3 ? 'M-5,4H5' : `M-5,6Q0,1 5,6`;
    return E('g', { class: 'gx-lg-face', transform: `translate(${r1(p.x)},${r1(p.y)})` }, [
      E('circle', { r: 12, class: 'gx-lg-facebg', style: col ? `fill:${col}` : undefined }),
      E('circle', { cx: -4, cy: -3, r: 1.6, class: 'gx-lg-eye' }), E('circle', { cx: 4, cy: -3, r: 1.6, class: 'gx-lg-eye' }), E('path', { d: mouth, class: 'gx-lg-mouth' })]);
  }
  /* En un móvil las tareas bajan y la curva de emoción va a su derecha: mal a la izquierda, bien a la derecha */
  function journeyDown(ctx) {
    const { M, roots, vis } = ctx, { kids, open } = helpers(ctx), rects = new Map(), deco = [], W = ctx.view.w - 14, LV = 21, x0 = W - 4 * LV - 16, tasks = [];
    let y = 0;
    const task = (id, x) => { const w = x0 - 26 - x, z = ctx.size(id, w); rects.set(id, { x, y, w: Math.max(w, z.w), h: z.h }); tasks.push(id); y += z.h + 12; };
    roots.filter(r => vis.has(r)).forEach(r => {
      if (open(r)) { const at = y; y += HEAD; kids(r).forEach(c => task(c, 10)); rects.set(r, { x: 0, y: at, w: x0 - 16, h: y - at }); y += 14; }
      else task(r, 0);
    });
    for (let s = 0; s < 5; s++) deco.push(E('path', { class: 'gx-lg-lv', d: `M${x0 + s * LV},0V${y - 8}` }));
    const pts = tasks.filter(id => typeof M.get(id).score === 'number').map(id => { const q = rects.get(id), sc = clamp(Math.round(M.get(id).score), 1, 5); return { x: x0 + (sc - 1) * LV, y: q.y + q.h / 2, sc, id, from: q.x + q.w }; });
    if (pts.length > 1) deco.push(E('path', { class: 'gx-lg-jcurve', d: pts.map((p, i) => { if (!i) return `M${r1(p.x)},${r1(p.y)}`; const a = pts[i - 1], my = (a.y + p.y) / 2; return `C${r1(a.x)},${r1(my)} ${r1(p.x)},${r1(my)} ${r1(p.x)},${r1(p.y)}`; }).join(' ') }));
    pts.forEach(p => deco.push(E('path', { class: 'gx-lg-jstem', d: `M${r1(p.from)},${r1(p.y)}H${r1(p.x - 12)}` }), face(ctx, p)));
    return { rects, paths: new Map(), bbox: tight(rects, [{ x: x0, y: 0, w: 4 * LV + 14, h: 10 }]), deco, grow: true };
  }

  /* ---------- rejilla de block-beta: columnas, anchos y huecos ---------- */
  function grid(ctx) {
    const { M, roots, vis, vedges, textW } = ctx, { kids, open } = helpers(ctx);
    const gap = ctx.spec.layout && ctx.spec.layout.gap;
    const rects = new Map(), GAP = Number.isFinite(gap) ? Math.min(120, Math.max(0, gap)) : 14, PAD = 14;
    const ROUND = { circle: 1, dcircle: 1, start: 1, end: 1, junction: 1, choice: 1 };
    /* tamaño de un contenedor abierto: celdas de ancho uniforme; alto, el mayor de cada fila */
    const sizeOf = id => (open(id) ? layoutBox(id).size : ctx.size(id));
    const cache = new Map(), cells = new Map();
    /* la celda de cada pieza: la que trae (`grid`) o, si no trae, la siguiente libre */
    const place0 = (items, own) => {
      const int = (v, d) => (Number.isFinite(+v) && +v >= 0 ? Math.floor(+v) : d);
      const given = items.filter(c => M.get(c).grid);
      const cols = Math.max(1, own || 0, ...given.map(c => int(M.get(c).grid.c, 0) + Math.max(1, int(M.get(c).grid.span, 1))), own ? 0 : items.length);
      let r = 0, cc = 0;
      given.forEach(c => { const g = M.get(c).grid; const cell = { r: int(g.r, 0), c: int(g.c, 0), span: Math.max(1, int(g.span, 1)) }; cells.set(c, cell); if (cell.r > r || (cell.r === r && cell.c + cell.span > cc)) { r = cell.r; cc = cell.c + cell.span; } });
      items.filter(c => !M.get(c).grid).forEach(c => { if (cc >= cols) { r++; cc = 0; } cells.set(c, { r, c: cc, span: 1 }); cc++; });
      return cols;
    };
    const cellOf = c => cells.get(c) || { r: 0, c: 0, span: 1 };
    function layoutBox(id, list) {
      if (cache.has(id)) return cache.get(id);
      let own = id != null ? M.get(id).gridCols : ctx.stacked ? 1 : (ctx.spec.layout && ctx.spec.layout.columns);
      const items = list || kids(id);
      /* apilada en un lienzo estrecho, una caja lleva las columnas que caben */
      if (ctx.stacked && ctx.view && id != null && !items.some(c => M.get(c).grid)) own = Math.min(own || items.length, Math.max(1, Math.floor((ctx.view.w - 4 * PAD) / (Math.max(60, ...items.map(c => sizeOf(c).w)) + GAP))));
      const cols = place0(items, own);
      const colW = Math.max(60, ...items.map(c => { const g = cellOf(c); return (sizeOf(c).w - (g.span - 1) * GAP) / g.span; }));
      const rowsN = Math.max(1, ...items.map(c => cellOf(c).r + 1));
      const rowH = new Array(rowsN).fill(40);
      for (const c of items) { const r = cellOf(c).r; rowH[r] = Math.max(rowH[r], sizeOf(c).h); }
      const head = id != null ? HEAD : 0;
      const size = { w: PAD * 2 + cols * colW + (cols - 1) * GAP, h: head + PAD + rowH.reduce((s, h) => s + h, 0) + (rowsN - 1) * GAP + PAD - (id != null ? 6 : 0) };
      const out = { size, items, colW, rowH, head };
      cache.set(id, out);
      return out;
    }
    function place(id, x, y, list) {
      const b = layoutBox(id, list);
      if (id != null) rects.set(id, { x, y, w: b.size.w, h: b.size.h });
      const rowY = []; let acc = y + b.head + PAD - (id != null ? 6 : 0);
      b.rowH.forEach((h, i) => { rowY[i] = acc; acc += h + GAP; });
      b.items.forEach(c => {
        const g = cellOf(c), span = g.span;
        const cx = x + PAD + g.c * (b.colW + GAP), cw = span * b.colW + (span - 1) * GAP, ch = b.rowH[g.r];
        if (open(c)) { const s = layoutBox(c).size; place(c, cx + (cw - s.w) / 2, rowY[g.r] + (ch - s.h) / 2); return; }
        const z = ctx.size(c), n = M.get(c);
        if (ROUND[n.shape]) rects.set(c, { x: cx + (cw - z.w) / 2, y: rowY[g.r] + (ch - z.h) / 2, w: z.w, h: z.h });
        else rects.set(c, { x: cx, y: rowY[g.r] + (ch - z.h) / 2, w: cw, h: z.h });
      });
    }
    place(null, 0, 0, roots.filter(r => vis.has(r)));
    /* recta de centro a centro; si atraviesa otra pieza, en L por el lado libre */
    const leaves = [...rects.entries()].filter(([id]) => !open(id));
    const inside = (id, anc) => { let p = M.get(id).parent; while (p != null) { if (p === anc) return true; p = M.get(p).parent; } return false; };
    const crosses = (p, q, skip) => leaves.some(([id, r]) => {
      if ([...skip].some(s => inside(id, s))) return false;
      if (skip.has(id)) return false;
      const x0 = r.x - 4, y0 = r.y - 4, x1 = r.x + r.w + 4, y1 = r.y + r.h + 4;
      for (let t = 0; t <= 1; t += 1 / 24) { const x = p.x + (q.x - p.x) * t, y = p.y + (q.y - p.y) * t; if (x > x0 && x < x1 && y > y0 && y < y1) return true; }
      return false;
    });
    const paths = new Map(), rails = [], bends = [];
    const bounds = bboxOf(rects);
    for (const v of vedges) {
      const a = rects.get(v.from), b = rects.get(v.to); if (!a || !b) continue;
      const pa = center(a), pb = center(b), skip = new Set([v.from, v.to]);
      // En una sola columna, los saltos largos salen por carriles laterales.
      if (ctx.stacked && pa.x === pb.x && crosses(pa, pb, skip)) {
        const top = Math.min(pa.y, pb.y), bottom = Math.max(pa.y, pb.y);
        let i = rails.findIndex(track => track.every(([t, b]) => bottom < t || top > b));
        if (i < 0) i = rails.push([]) - 1;
        rails[i].push([top, bottom]);
        const off = 12 * Math.min(5, Math.floor(i / 2));
        const x = i % 2 ? bounds.x + bounds.w + off : bounds.x - off;
        const u = { x, y: pa.y }, w = { x, y: pb.y };
        bends.push({ x, y: top, w: 0, h: bottom - top });
        paths.set(v.id, { pts: [pa, u, w, pb], label: midLabel(v, u, w, textW) });
        continue;
      }
      /* y en U por debajo (o por encima) de lo que haya entre los dos, si las anteriores chocan */
      const lo = Math.min(pa.x, pb.x) - 4, hi = Math.max(pa.x, pb.x) + 4;
      const between = leaves.filter(([, r]) => r.x < hi && r.x + r.w > lo).map(([, r]) => r);
      const yb = Math.max(a.y + a.h, b.y + b.h, ...between.map(r => r.y + r.h)) + 16, yt = Math.min(a.y, b.y, ...between.map(r => r.y)) - 16;
      const routes = [[pa, pb], [pa, { x: pb.x, y: pa.y }, pb], [pa, { x: pa.x, y: pb.y }, pb],
        [pa, { x: pa.x, y: yb }, { x: pb.x, y: yb }, pb], [pa, { x: pa.x, y: yt }, { x: pb.x, y: yt }, pb]];
      const hitsOf = rt => rt.reduce((k, p, i) => k + (i && crosses(rt[i - 1], p, skip) ? 1 : 0), 0);
      const ok = routes.find(rt => !hitsOf(rt)) || routes.slice().sort((x, y) => hitsOf(x) - hitsOf(y))[0];
      let li = 0, best = -1;
      ok.forEach((p, i) => { if (i) { const d = Math.hypot(p.x - ok[i - 1].x, p.y - ok[i - 1].y); if (d > best) { best = d; li = i; } } });
      paths.set(v.id, { pts: ok, label: midLabel(v, ok[li - 1], ok[li], textW) });
    }
    return { rects, paths, bbox: bboxOf(rects, bends), deco: [] };
  }

  /* ---------- ejes: cuando la posición significa algo (blueprint, mapa de Wardley, matriz de interesados) ---------- */
  /* `axes: { preset, x, y }`. Un eje es de bandas (`bands: [{ id, label }]`, con `lines: [{ after, label }]`
     entre ellas; `bands: "lanes"` usa los carriles del diagrama) o numérico (`range: [mín, máx]`, por
     defecto [0, 1], con `ranges: [{ from, to, label }]` rotulados y `ends: [bajo, alto]`). Cada pieza dice
     dónde cae con `at: { x, y }`: el id de una banda o un número (en un eje de carriles, su carril). Lo que
     no tiene sitio en un eje va a una banda «sin posición» al final, nunca encima de otra pieza. */
  const AXIS_PRESETS = {
    wardley: {
      x: { label: { es: 'Evolución', en: 'Evolution' }, ranges: [
        { from: 0, to: .17, label: { es: 'Génesis', en: 'Genesis' } }, { from: .17, to: .4, label: { es: 'A medida', en: 'Custom built' } },
        { from: .4, to: .7, label: { es: 'Producto', en: 'Product' } }, { from: .7, to: 1, label: { es: 'Commodity', en: 'Commodity' } }] },
      y: { label: { es: 'Visibilidad para el usuario', en: 'Visibility to the user' }, ends: [{ es: 'invisible', en: 'invisible' }, { es: 'visible', en: 'visible' }] }
    },
    blueprint: {
      y: { bands: [
        { id: 'customer', label: { es: 'Acciones del cliente', en: 'Customer actions' } }, { id: 'frontstage', label: { es: 'Lo que ve', en: 'Frontstage' } },
        { id: 'backstage', label: { es: 'Lo que no ve', en: 'Backstage' } }, { id: 'support', label: { es: 'Procesos de soporte', en: 'Support processes' } }],
        lines: [{ after: 'customer', label: { es: 'línea de interacción', en: 'line of interaction' } },
          { after: 'frontstage', label: { es: 'línea de visibilidad', en: 'line of visibility' } },
          { after: 'backstage', label: { es: 'línea de interacción interna', en: 'line of internal interaction' } }] }
    },
    stakeholders: {
      x: { label: { es: 'Interés', en: 'Interest' }, ranges: [{ from: 0, to: .5, label: { es: 'bajo', en: 'low' } }, { from: .5, to: 1, label: { es: 'alto', en: 'high' } }] },
      y: { label: { es: 'Poder', en: 'Power' }, ranges: [{ from: 0, to: .5, label: { es: 'bajo', en: 'low' } }, { from: .5, to: 1, label: { es: 'alto', en: 'high' } }] }
    }
  };
  /* el eje que resulta de juntar el preset con lo que escribe el JSON (lo escrito manda, campo a campo) */
  function resolveAxes(spec) {
    const a = spec && spec.axes;
    if (!a || typeof a !== 'object') return null;
    const pre = (a.preset && AXIS_PRESETS[a.preset]) || {};
    const one = d => {
      if (!a[d] && !pre[d]) return null;
      const v = Object.assign({}, pre[d] || {}, a[d] || {});
      if (v.bands === 'lanes') v.bands = (spec.lanes || []).map(l => ({ id: l.id, label: l.label || l.id })), v.lanes = true;
      if (!Array.isArray(v.bands)) v.range = Array.isArray(v.range) && v.range.length === 2 ? v.range : [0, 1];
      return v;
    };
    return { x: one('x'), y: one('y') };
  }
  function axes(ctx) {
    const { M, roots, vis, vedges, textW, lang } = ctx, { kids, open } = helpers(ctx);
    const AX = resolveAxes(ctx.spec) || { x: null, y: null };
    const tr = v => (v && typeof v === 'object' ? v[lang] || v.es || v.en || '' : v == null ? '' : String(v));
    const GAP = 16, PAD = 18, NOPOS = lang === 'en' ? 'not placed' : 'sin posición';
    /* lo que se coloca: lo visible más profundo (un carril o un contenedor abierto reparten a sus piezas) */
    const items = [];
    const walk = id => { if (M.get(id).isLane || open(id)) kids(id).forEach(walk); else items.push(id); };
    roots.filter(r => vis.has(r)).forEach(walk);
    if (ctx.view && ctx.view.narrow && ((AX.x && AX.x.bands) || (AX.y && AX.y.bands))) { const out = axesDown(ctx, AX, items, tr, NOPOS); if (out) return out; }
    /* dónde cae una pieza: su `at`, el de su primer descendiente que lo tenga y, en un eje de carriles, su carril */
    const atOf = (id, d) => {
      const q = [id];
      while (q.length) { const n = M.get(q.shift()); if (n.at && n.at[d] != null) return n.at[d]; q.push(...n.children); }
      return AX[d] && AX[d].lanes ? M.get(id).laneId : null;
    };
    const size = new Map(items.map(id => [id, ctx.size(id)]));
    const cw = Math.max(60, ...items.map(id => size.get(id).w)), ch = Math.max(40, ...items.map(id => size.get(id).h));
    const dim = d => {
      const ax = AX[d];
      if (!ax) return { kind: 'none', n: 1, slot: () => 0 };
      if (Array.isArray(ax.bands)) {
        const ix = new Map(ax.bands.map((b, i) => [b.id, i]));
        const lost = items.some(id => !ix.has(atOf(id, d)));
        return { kind: 'bands', ax, n: ax.bands.length + (lost ? 1 : 0), lost, slot: id => (ix.has(atOf(id, d)) ? ix.get(atOf(id, d)) : ax.bands.length) };
      }
      const [lo, hi] = ax.range;
      return { kind: 'num', ax, lo, hi, t: id => { const v = atOf(id, d); return typeof v === 'number' && isFinite(v) ? clamp((v - lo) / ((hi - lo) || 1), 0, 1) : null; } };
    };
    const X = dim('x'), Y = dim('y');
    const bandName = (D, i) => (i < D.ax.bands.length ? tr(D.ax.bands[i].label || D.ax.bands[i].id) : NOPOS);
    /* márgenes para los rótulos: las bandas de y a la izquierda, las de x arriba */
    const LEFT = Y.kind === 'bands' ? Math.max(110, ...Array.from({ length: Y.n }, (_, i) => textW(bandName(Y, i), 11, 600) + 34)) : Y.kind === 'num' ? (ctx.view && ctx.view.narrow && X.kind === 'num' ? 62 : 78) : PAD;
    const TOP = X.kind === 'bands' ? 58 : Y.kind === 'num' ? 40 : PAD + 10;
    const rects = new Map(), deco = [], unplaced = [];
    if (X.kind !== 'num' && Y.kind !== 'num') {
      /* dos ejes de bandas: una rejilla de celdas; en cada celda, las piezas en un cuadrado */
      const cells = new Map();
      items.forEach(id => { const k = X.slot(id) + ',' + Y.slot(id); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(id); });
      const cols = l => Math.ceil(Math.sqrt(l.length));
      const colW = Array.from({ length: X.n }, (_, i) => Math.max(cw + 2 * PAD, ...[...cells].filter(([k]) => +k.split(',')[0] === i).map(([, l]) => cols(l) * (cw + GAP) - GAP + 2 * PAD)));
      const rowH = Array.from({ length: Y.n }, (_, j) => Math.max(ch + 2 * PAD, ...[...cells].filter(([k]) => +k.split(',')[1] === j).map(([, l]) => Math.ceil(l.length / cols(l)) * (ch + GAP) - GAP + 2 * PAD)));
      X.at = []; colW.reduce((a, w, i) => (X.at[i] = a, a + w), LEFT); X.len = colW;
      Y.at = []; rowH.reduce((a, h, j) => (Y.at[j] = a, a + h), TOP); Y.len = rowH;
      cells.forEach((l, k) => {
        const [i, j] = k.split(',').map(Number), c = cols(l);
        l.forEach((id, t) => { const z = size.get(id); rects.set(id, { x: X.at[i] + PAD + (t % c) * (cw + GAP) + (cw - z.w) / 2, y: Y.at[j] + PAD + Math.floor(t / c) * (ch + GAP) + (ch - z.h) / 2, w: z.w, h: z.h }); });
      });
    } else if (X.kind === 'num' && Y.kind === 'num') {
      /* dos ejes numéricos: cada pieza en su punto. Las que se pisan se separan lo mínimo, por el lado
         en el que menos se solapan, para que la posición siga diciendo lo que dice. */
      const small = ctx.view && ctx.view.narrow, V = ctx.view, root = Math.sqrt(items.length);
            if (small) {
        /* En un móvil el plano ocupa el ancho y crece hacia abajo: cada pieza se queda a su altura (o la más
           próxima libre) y un punto marca su sitio exacto en horizontal */
        const x0 = LEFT, len = V.w - x0 - 10, tall = Math.max(420, items.length * (ch + 22) * 1.25), put = [];
        X.at = x0; X.len = len; Y.at = TOP; Y.len = tall;
        items.forEach(id => { const tx = X.t(id), ty = Y.t(id), z = size.get(id); if (tx == null || ty == null) unplaced.push(id); else put.push({ id, z, cx: x0 + tx * len, y: TOP + (1 - ty) * tall - z.h / 2 }); });
        put.sort((a, b) => a.y - b.y || a.cx - b.cx);
        const wideOf = p => { const x = clamp(p.cx - p.z.w / 2, x0 - 14, V.w - p.z.w); return [x, x + p.z.w]; };
        put.forEach((p, i) => { put.slice(0, i).forEach(q => { const [a0, a1] = wideOf(p), [b0, b1] = wideOf(q); if (a0 < b1 + 6 && a1 > b0 - 6) p.y = Math.max(p.y, q.y + q.z.h + 20); }); });
        put.forEach(p => {
          rects.set(p.id, { x: wideOf(p)[0], y: p.y, w: p.z.w, h: p.z.h });
          deco.push(E('circle', { class: 'gx-ax-pt', cx: r1(p.cx), cy: r1(p.y - 7), r: 3.5 }));
        });
        Y.len = Math.max(tall, ...put.map(p => p.y + p.z.h / 2 - TOP));
        let uy = TOP + Y.len + 92; unplaced.forEach(id => { const z = size.get(id); rects.set(id, { x: LEFT, y: uy, w: z.w, h: z.h }); uy += z.h + GAP; });
      } else {
      const W = V ? Math.max(V.w - LEFT - cw / 2 - 30, root * (cw + GAP) * 1.3) : Math.max(960, root * (cw + GAP) * 2.2), H = V ? Math.max(V.h - TOP - 110, root * (ch + GAP) * 1.5) : Math.max(600, root * (ch + GAP) * 2.6);
      X.at = LEFT; X.len = W; Y.at = TOP; Y.len = H;
      items.forEach(id => {
        const z = size.get(id), tx = X.t(id), ty = Y.t(id);
        if (tx == null || ty == null) { unplaced.push(id); return; }
        rects.set(id, { x: LEFT + tx * W - z.w / 2, y: TOP + (1 - ty) * H - z.h / 2, w: z.w, h: z.h });
      });
      const placed = [...rects.values()];
      for (let it = 0; it < 80; it++) {
        let moved = false;
        for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) {
          const a = placed[i], b = placed[j];
          const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + 10, oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + 10;
          if (ox <= 0 || oy <= 0) continue;
          moved = true;
          if (ox < oy) { const s = (a.x + a.w / 2 < b.x + b.w / 2 ? -1 : 1) * ox / 2; a.x += s; b.x -= s; }
          else { const s = (a.y + a.h / 2 < b.y + b.h / 2 ? -1 : 1) * oy / 2; a.y += s; b.y -= s; }
        }
        if (!moved) break;
      }
      let ux = LEFT; unplaced.forEach(id => { const z = size.get(id); rects.set(id, { x: ux, y: TOP + H + 92, w: z.w, h: z.h }); ux += z.w + GAP; });
      }
    } else {
      /* bandas en un eje y números en el otro: cada banda ordena sus piezas por el número y abre otra
         fila (o columna) solo cuando dos se pisarían */
      const A = X.kind === 'num' ? Y : X, B = A === X ? Y : X, horiz = B === X;
      const span = horiz ? Math.max(960, items.length * (cw + GAP) / 2) : Math.max(620, items.length * (ch + GAP) / 2);
      const ext = id => (horiz ? size.get(id).w : size.get(id).h), thick = horiz ? ch : cw;
      /* lo que no tiene número va en una columna (o fila) propia antes del eje, rotulada «sin posición» */
      const lostB = items.some(id => B.t(id) == null), pre = lostB ? (horiz ? cw : ch) + 56 : 0;
      const O = (horiz ? LEFT : TOP) + pre;
      const lists = Array.from({ length: A.n }, () => []);
      items.forEach(id => lists[A.slot(id)].push(id));
      A.at = []; A.len = []; let acc = horiz ? TOP : LEFT;
      lists.forEach((l, i) => {
        const rows = [];
        l.map(id => ({ id, t: B.t(id) })).sort((p, q) => (p.t == null ? -1 : p.t) - (q.t == null ? -1 : q.t)).forEach(({ id, t }) => {
          const e = ext(id), pos = t == null ? -pre : (horiz ? t : 1 - t) * span - e / 2;
          let r = rows.findIndex(end => end + GAP <= pos); if (r < 0) { rows.push(-Infinity); r = rows.length - 1; }
          rows[r] = pos + e;
          const z = size.get(id), a = acc + PAD + r * (thick + GAP);
          rects.set(id, horiz ? { x: O + pos, y: a + (ch - z.h) / 2, w: z.w, h: z.h } : { x: a + (cw - z.w) / 2, y: O + pos, w: z.w, h: z.h });
        });
        A.at[i] = acc; A.len[i] = Math.max(1, rows.length) * (thick + GAP) - GAP + 2 * PAD; acc += A.len[i];
      });
      B.at = O; B.len = span;
      if (lostB) deco.push(E('text', { class: 'gx-ax-bandt lost', ...(horiz ? { x: LEFT + cw / 2, y: TOP - 8, 'text-anchor': 'middle' } : { x: LEFT, y: TOP + 14 }) }, null, NOPOS));
    }
    /* un contenedor abierto enmarca lo suyo, por encima de las bandas */
    const frame = id => {
      const rs = kids(id).map(c => (open(c) ? frame(c) : rects.get(c))).filter(Boolean); if (!rs.length) return null;
      const b = bboxOf(new Map(rs.map((r, i) => [i, r]))), r = { x: b.x + 10, y: b.y - 8, w: b.w - 20, h: b.h - 8 };
      if (!M.get(id).isLane) rects.set(id, r);
      return r;
    };
    roots.filter(r => vis.has(r)).forEach(r => { if (M.get(r).isLane) kids(r).filter(open).forEach(frame); else if (open(r)) frame(r); });
    /* fondo: bandas alternas, líneas con nombre entre bandas, tramos rotulados y el título de cada eje */
    const all = bboxOf(rects);
    const end = D => (D.kind === 'num' ? D.at + D.len : D.kind === 'bands' ? D.at[D.n - 1] + D.len[D.n - 1] : -Infinity);
    const X1 = Math.max(all.x + all.w - 24, end(X)), Y1 = Math.max(all.y + all.h - 24, end(Y));
    const bandsDeco = (D, isX) => {
      for (let i = 0; i < D.n; i++) {
        const a = D.at[i], l = D.len[i];
        if (i % 2) deco.push(E('rect', { class: 'gx-ax-band', ...(isX ? { x: r1(a), y: TOP - 40, width: r1(l), height: r1(Y1 - TOP + 40) } : { x: 4, y: r1(a), width: r1(X1 - 4), height: r1(l) }) }));
        deco.push(E('text', { class: 'gx-ax-bandt' + (D.lost && i === D.n - 1 ? ' lost' : ''), ...(isX ? { x: r1(a + l / 2), y: TOP - 16, 'text-anchor': 'middle' } : { x: 16, y: r1(a + 22) }) }, null, bandName(D, i)));
      }
      (D.ax.lines || []).forEach(ln => {
        const i = D.ax.bands.findIndex(b => b.id === ln.after); if (i < 0 || i >= D.n - 1) return;
        const p = r1(D.at[i] + D.len[i]);
        deco.push(E('path', { class: 'gx-ax-line', d: isX ? `M${p},${TOP - 40}V${r1(Y1)}` : `M4,${p}H${r1(X1)}` }));
        /* el nombre de la línea va en el margen, donde no hay piezas que tapar */
        if (ln.label) deco.push(E('text', { class: 'gx-ax-linet', ...(isX ? { x: p + 5, y: TOP - 40 + 12 } : { x: 16, y: p - 6 }) }, null, tr(ln.label)));
      });
      if (D.ax.label) deco.push(E('text', { class: 'gx-ax-title', ...(isX ? { x: r1(D.at[0]), y: TOP - 40 } : { x: 16, y: TOP - 12 }) }, null, tr(D.ax.label)));
    };
    const numDeco = (D, isX) => {
      const at = t => (isX ? D.at + t * D.len : D.at + (1 - t) * D.len), base = isX ? Y1 + 30 : LEFT - 44;
      const t = v => (v - D.lo) / ((D.hi - D.lo) || 1);
      deco.push(E('path', { class: 'gx-ax-axis', d: isX ? `M${r1(D.at - 24)},${r1(base)}H${r1(D.at + D.len + 22)}` : `M${base},${r1(D.at + D.len + 24)}V${D.at - 22}` }));
      deco.push(E('path', { class: 'gx-ax-head', d: isX ? `M${r1(D.at + D.len + 14)},${r1(base - 5)}L${r1(D.at + D.len + 23)},${r1(base)}L${r1(D.at + D.len + 14)},${r1(base + 5)}` : `M${base - 5},${D.at - 14}L${base},${D.at - 23}L${base + 5},${D.at - 14}` }));
      /* rótulos más anchos que su tramo: en dos alturas */
      const stagger = isX && (D.ax.ranges || []).some(g => textW(tr(g.label), 11, 600) + 6 > Math.abs(at(t(g.to)) - at(t(g.from))));
      (D.ax.ranges || []).forEach((g, i) => {
        const p0 = at(t(g.from)), p1 = at(t(g.to)), m = (p0 + p1) / 2;
        if (i % 2) deco.push(E('rect', { class: 'gx-ax-band', ...(isX ? { x: r1(p0), y: TOP - 12, width: r1(p1 - p0), height: r1(base - TOP + 12) } : { x: base, y: r1(p1), width: r1(X1 - base), height: r1(p0 - p1) }) }));
        if (i) deco.push(E('path', { class: 'gx-ax-div', d: isX ? `M${r1(p0)},${TOP - 12}V${r1(base)}` : `M${base},${r1(p0)}H${r1(X1)}` }));
        deco.push(E('text', { class: 'gx-ax-range', ...(isX ? { x: r1(m), y: r1(base + 18 + (stagger && i % 2 ? 14 : 0)), 'text-anchor': 'middle' } : { x: base - 10, y: r1(m), 'text-anchor': 'middle', transform: `rotate(-90 ${base - 10} ${r1(m)})` }) }, null, tr(g.label)));
      });
      (D.ax.ends || []).forEach((e, i) => { const p = at(i); deco.push(E('text', { class: 'gx-ax-end', ...(isX ? { x: r1(p), y: r1(base + 34 + (stagger ? 12 : 0)), 'text-anchor': i ? 'end' : 'start' } : { x: base + 7, y: r1(p + (i ? 12 : -5)) }) }, null, tr(e))); });
      if (D.ax.label) deco.push(E('text', { class: 'gx-ax-title', ...(isX ? { x: r1(D.at + D.len), y: r1(base - 9), 'text-anchor': 'end' } : { x: base + 9, y: D.at - 9 }) }, null, tr(D.ax.label)));
    };
    [[X, true], [Y, false]].forEach(([D, isX]) => { if (D.kind === 'bands') bandsDeco(D, isX); else if (D.kind === 'num') numDeco(D, isX); });
    if (unplaced.length) deco.push(E('text', { class: 'gx-ax-bandt lost', x: LEFT, y: r1(Y.at + Y.len + 76) }, null, NOPOS));
    /* las aristas van de centro a centro y el motor las recorta al contorno de cada pieza */
    const paths = new Map();
    for (const v of vedges) {
      const a = rects.get(v.from), b = rects.get(v.to); if (!a || !b) continue;
      const pa = center(a), pb = center(b);
      paths.set(v.id, { pts: [pa, pb], label: midLabel(v, pa, pb, textW) });
    }
    const room = [{ x: 0, y: TOP - 48, w: X1 + 36, h: Y1 - TOP + (X.kind === 'num' || unplaced.length ? 120 : 64) }];
    const slim = ctx.view && ctx.view.narrow && X.kind === 'num' && Y.kind === 'num';
    if (slim) room[0] = { x: 0, y: TOP - 34, w: ctx.view.w, h: Y1 - TOP + 100 };
    return { rects, paths, bbox: slim ? tight(rects, room) : bboxOf(rects, room), deco, grow: slim };
  }

  /* En un móvil una matriz de bandas no cabe: se lee por etapas (las bandas de x, una debajo de otra) y
     cada pieza lleva encima el nombre de su banda de y */
  function axesDown(ctx, AX, items, tr, NOPOS) {
    const { M, textW } = ctx, banded = d => AX[d] && Array.isArray(AX[d].bands), main = banded('x') ? 'x' : 'y', sub = main === 'x' && banded('y') ? 'y' : null;
    const at = (id, d) => { const q = [id]; while (q.length) { const n = M.get(q.shift()); if (n.at && n.at[d] != null) return n.at[d]; q.push(...n.children); } return AX[d].lanes ? M.get(id).laneId : null; };
    const ix = (id, d) => { const i = AX[d].bands.findIndex(b => b.id === at(id, d)); return i < 0 ? AX[d].bands.length : i; };
    const name = (i, d) => (i < AX[d].bands.length ? tr(AX[d].bands[i].label || AX[d].bands[i].id) : NOPOS);
    const list = items.slice().sort((a, b) => ix(a, main) - ix(b, main) || (sub ? ix(a, sub) - ix(b, sub) : 0) || M.get(a).order - M.get(b).order);
    const lead = new Map(), prev = i => (i ? list[i - 1] : null);
    list.forEach((id, i) => { const p = prev(i), newMain = p == null || ix(p, main) !== ix(id, main); lead.set(id, { main: newMain, sub: sub && (newMain || ix(p, sub) !== ix(id, sub)) }); });
    const room = id => (lead.get(id).main ? 44 : 0) + (lead.get(id).sub ? 16 : 0);
    const L = columns(Object.assign({}, ctx, { roots: list, exp: new Set(), fixed: true, lead: room, width: ctx.view.w - 24, label: t => ({ w: Math.ceil(textW(t, 11, 500)) + 16, h: 20 }) }));
    const deco = [], X0 = Math.min(...list.map(id => L.rects.get(id).x)), X1 = Math.max(...list.map(id => L.rects.get(id).x + L.rects.get(id).w));
    const heads = list.filter(id => lead.get(id).main).map(id => ({ id, y: L.rects.get(id).y - room(id) - 4 }));
    heads.forEach((q, i) => {
      const end = i + 1 < heads.length ? heads[i + 1].y - 8 : L.bbox.y + L.bbox.h;
      deco.push(E('rect', { class: 'gx-ax-band', x: r1(X0 - 8), y: r1(q.y), width: r1(X1 - X0 + 16), height: r1(end - q.y), rx: 10 }), E('text', { class: 'gx-ax-bandt', x: r1(X0 + 4), y: r1(q.y + 22) }, null, name(ix(q.id, main), main)));
    });
    list.forEach(id => { if (lead.get(id).sub) deco.push(E('text', { class: 'gx-ax-range', x: r1(X0 + 4), y: r1(L.rects.get(id).y - 7), 'text-anchor': 'start' }, null, name(ix(id, sub), sub))); });
    const b = L.bbox, y = Math.min(b.y, heads.length ? heads[0].y - 4 : b.y);
    return { rects: L.rects, paths: L.paths, bbox: { x: Math.min(b.x, X0 - 10), y, w: Math.max(b.x + b.w, X1 + 10) - Math.min(b.x, X0 - 10), h: b.y + b.h - y + 4 }, deco, grow: true };
  }

  /* ---------- árbol de ficheros: sangrado como `tree` (hacia abajo) o en columnas (a la derecha) ---------- */
  /* Una carpeta abierta no es un contenedor: es una tarjeta más, y sus hijos cuelgan de ella. Las líneas
     no van en `paths` sino en `wires`: el motor las redibuja en cada fotograma con `wire()` a partir de
     dónde está cada tarjeta, así crecen con los hijos que nacen y se recogen con los que se pliegan.
     Cada hijo tiene dos tramos: el de tronco, que sale del codo del hermano anterior (no se solapan), y
     el codo hasta su tarjeta. El tronco toma el color del cambio más fuerte que queda por debajo; el
     codo, el de su hijo. `ctx.hidden` dice cuántos hijos ha ocultado el filtro en cada carpeta abierta:
     en su lugar va una pastilla «··· N más» que los muestra. `pos` dice, de cada hijo, su lado y su
     orden desde el padre (el motor lo usa para iluminar el tronco hasta él). */
  const TREE_IND = 44, TREE_TRUNK = 26, TREE_STEM = 24;
  const TONE = { removed: 3, added: 2, modified: 1 };
  function tree(ctx) {
    const { M, roots, vis, exp, vedges, textW } = ctx, { kids } = helpers(ctx), Lx = L10N[ctx.lang] || L10N.es;
    const hidden = ctx.hidden || new Map(), down = ctx.dir !== 'right';
    const rects = new Map(), heads = new Map(), wires = [], deco = [], order = [], pills = [], pos = new Map();
    const sz = id => ctx.size(id), headOf = id => { const z = sz(id); return z.head || z.h; };
    const toneOf = id => (M.get(id).delta && TONE[M.get(id).delta] ? M.get(id).delta : 'unchanged');
    const strongest = ids => ids.reduce((b, id) => ((TONE[toneOf(id)] || 0) > (TONE[b] || 0) ? toneOf(id) : b), 'unchanged');
    const pill = (id, x, y) => {
      const k = hidden.get(id), text = `··· ${k} ${Lx.more}`, w = Math.ceil(textW(text, 11.5, 600)) + 26, box = { x, y, w, h: 26 };
      pills.push(box);
      deco.push(E('g', { class: 'gx-more', 'data-more': id, transform: `translate(${x},${y})`, role: 'button', tabindex: 0 }, [
        E('rect', { width: w, height: 26, rx: 13 }), E('text', { x: w / 2, y: 17 }, null, text)]));
      return box;
    };
    /* los tramos de los hijos de una carpeta, ya colocados: `side` 0 (abajo) o -1 (arriba, en columnas) */
    const chain = (id, list, side, cols) => list.forEach((c, i) => {
      pos.set(c, { side, idx: i });
      wires.push({ from: id, to: c, prev: i ? list[i - 1] : null, kind: cols ? 'ctrunk' : 'trunk', side, idx: i, tone: strongest(list.slice(i)) },
        { from: id, to: c, kind: cols ? 'celbow' : 'elbow', side, idx: i, tone: toneOf(c) });
    });
    const top = roots.filter(r => vis.has(r));
    if (down) {
      /* los ficheros hermanos (con el detalle cerrado) tienen el mismo ancho: + y − y la letra de git en columna */
      const wOf = new Map();
      const even = id => { const fs = kids(id).filter(c => !M.get(c).children.length && !M.get(c)._open); const mx = Math.max(0, ...fs.map(c => sz(c).w)); fs.forEach(c => wOf.set(c, mx)); };
      let y = 0;
      const walk = (id, depth) => {
        const z = sz(id);
        rects.set(id, { x: depth * TREE_IND, y, w: wOf.get(id) || z.w, h: z.h }); heads.set(id, headOf(id)); order.push(id);
        y += z.h + 8;
        if (!exp.has(id)) return;
        even(id);
        const ks = kids(id);
        ks.forEach(c => walk(c, depth + 1));
        chain(id, ks, 0, false);
        if (hidden.get(id)) {
          /* la pastilla, en la fila del último hijo, a su derecha; sin hijos visibles, en su propia fila */
          const last = ks[ks.length - 1];
          if (last != null) {
            const r = rects.get(last), box = pill(id, r.x + r.w + 14, r.y + (heads.get(last) - 26) / 2);
            wires.push({ from: last, toBox: box, kind: 'side', more: true });
          } else {
            const box = pill(id, (depth + 1) * TREE_IND, y); y += 34;
            wires.push({ from: id, toBox: box, kind: 'trunk', more: true }, { from: id, toBox: box, kind: 'elbow', more: true });
          }
        }
      };
      top.forEach(r => walk(r, 0));
      /* raíces que el filtro ha ocultado enteras: su pastilla, al final */
      if (ctx.rootsKey && hidden.get(ctx.rootsKey)) pill(ctx.rootsKey, 0, y);
    } else {
      /* columnas: cada nivel, una columna tan ancha como su tarjeta más ancha; el padre, centrado en sus hijos */
      const colW = [];
      const measure = (id, d) => { colW[d] = Math.max(colW[d] || 0, sz(id).w); if (exp.has(id)) kids(id).forEach(c => measure(c, d + 1)); if (exp.has(id) && hidden.get(id)) colW[d + 1] = Math.max(colW[d + 1] || 0, 90); };
      top.forEach(r => measure(r, 0));
      const colX = [0]; for (let d = 1; d < colW.length + 1; d++) colX[d] = colX[d - 1] + (colW[d - 1] || 0) + 72;
      const place = (id, d, y) => {
        const z = sz(id), ks = exp.has(id) ? kids(id) : [], hd = headOf(id), more = exp.has(id) && hidden.get(id);
        order.push(id); heads.set(id, hd);
        if (!ks.length && !more) { rects.set(id, { x: colX[d], y, w: z.w, h: z.h }); return y + z.h; }
        let cy = y; const anchors = [];
        ks.forEach(c => { const b = place(c, d + 1, cy); anchors.push(rects.get(c).y + heads.get(c) / 2); cy = b + 10; });
        let box = null;
        if (more) { box = pill(id, colX[d + 1], cy); anchors.push(box.y + 13); cy += 36; }
        const py = Math.max(y, (anchors[0] + anchors[anchors.length - 1]) / 2 - hd / 2), y0 = py + hd / 2;
        rects.set(id, { x: colX[d], y: py, w: z.w, h: z.h });
        /* un tallo corto y, desde él, un tronco hacia arriba y otro hacia abajo con los hijos de cada lado */
        const upper = ks.filter(c => rects.get(c).y + heads.get(c) / 2 < y0 - .5).reverse(), lower = ks.filter(c => !upper.includes(c));
        wires.push({ from: id, kind: 'cstem', tone: strongest(ks) });
        chain(id, upper, -1, true); chain(id, lower, 0, true);
        if (box) { wires.push({ from: id, toBox: box, kind: 'ctrunk', prev: lower[lower.length - 1] || null, more: true }, { from: id, toBox: box, kind: 'celbow', more: true }); }
        return Math.max(cy - 10, py + z.h);
      };
      let y = 0; top.forEach(r => { y = place(r, 0, y) + 18; });
      if (ctx.rootsKey && hidden.get(ctx.rootsKey)) pill(ctx.rootsKey, 0, y);
      /* el orden de lectura es el de la pantalla: de arriba abajo */
      order.sort((a, b) => rects.get(a).y - rects.get(b).y || rects.get(a).x - rects.get(b).x);
    }
    /* referencias entre ficheros (imports, usos): un arco por fuera, a la derecha de las tarjetas */
    const paths = new Map(), arcs = [];
    for (const v of vedges) {
      const a = rects.get(v.from), b = rects.get(v.to); if (!a || !b) continue;
      let d, lx, ly;
      if (down) {
        const ya = a.y + heads.get(v.from) / 2, yb = b.y + heads.get(v.to) / 2, xa = a.x + a.w, xb = b.x + b.w;
        const cx = Math.max(xa, xb) + clamp(30 + Math.abs(yb - ya) * .2, 40, 180);
        d = `M${xa},${ya} C${cx},${ya} ${cx},${yb} ${xb + 6},${yb}`; lx = .125 * xa + .75 * cx + .125 * xb; ly = (ya + yb) / 2;
      } else {
        const pa = { x: a.x + a.w / 2, y: a.y + heads.get(v.from) / 2 }, pb = { x: b.x + b.w / 2, y: b.y + heads.get(v.to) / 2 };
        d = `M${pa.x},${pa.y} C${pa.x},${pa.y - 60} ${pb.x},${pb.y - 60} ${pb.x},${pb.y}`; lx = (pa.x + pb.x) / 2; ly = Math.min(pa.y, pb.y) - 45;
      }
      arcs.push({ x: lx, y: ly, w: 1, h: 1 });
      const lw = v.label ? Math.ceil(textW(v.label, 11, 500)) + 16 : 0;
      paths.set(v.id, { d, label: v.label ? { x: lx - lw / 2, y: ly - 10, w: lw, h: 20 } : null });
    }
    return { rects, paths, bbox: bboxOf(rects, pills.concat(arcs)), deco, wires, heads, order, pos };
  }
  /* El trazo de un tramo del árbol con las tarjetas donde están ahora (también a mitad de animación).
     `a`: el padre (o, en `side`, el último hijo); `b`: el hijo o la pastilla; `p`: el hermano anterior. */
  function wire(kind, a, b, ha, hb, p, hp) {
    const f = r1;
    if (kind === 'side') return `M${f(a.x + a.w)},${f(a.y + ha / 2)} H${f(b.x)}`;
    if (kind === 'trunk' || kind === 'elbow' || kind === 'indent') {
      const x0 = a.x + Math.min(TREE_TRUNK, a.w / 2), rad = x => Math.max(0, Math.min(10, x - x0));
      const y1 = b.y + hb / 2, r = rad(b.x);
      if (kind === 'elbow') return r < 1 ? `M${f(x0)},${f(y1)} H${f(b.x)}` : `M${f(x0)},${f(y1 - r)} Q${f(x0)},${f(y1)} ${f(x0 + r)},${f(y1)} H${f(b.x)}`;
      const y0 = p ? p.y + hp / 2 - rad(p.x) : a.y + a.h;
      if (kind === 'trunk') return `M${f(x0)},${f(y0)} V${f(Math.max(y0, y1 - r))}`;
      return `M${f(x0)},${f(y0)} V${f(y1 - r)} Q${f(x0)},${f(y1)} ${f(x0 + r)},${f(y1)} H${f(b.x)}`;
    }
    /* columnas: tallo, tronco y codo, con el tronco en x = mx, a la derecha del padre */
    const mx = a.x + a.w + TREE_STEM, y0 = a.y + ha / 2;
    if (kind === 'cstem') return `M${f(a.x + a.w)},${f(y0)} H${f(mx)}`;
    const yk = b.y + hb / 2, dir = yk < y0 - .5 ? -1 : 1, r = Math.max(0, Math.min(10, Math.abs(yk - y0), b.x - mx));
    if (kind === 'celbow') return r < 1 ? `M${f(mx)},${f(yk)} H${f(b.x)}` : `M${f(mx)},${f(yk - dir * r)} Q${f(mx)},${f(yk)} ${f(mx + r)},${f(yk)} H${f(b.x)}`;
    /* desde donde el codo del hermano anterior deja el tronco */
    const yp = p ? p.y + hp / 2 : y0, ys = p ? yp - dir * Math.max(0, Math.min(10, Math.abs(yp - y0), p.x - mx)) : y0;
    return `M${f(mx)},${f(ys)} V${f(yk - dir * r)}`;
  }

  /* Consultas estructurales independientes del layout original. O(V + E), sin enumerar rutas. */
  function relations(nodes, edges) {
    const ids = nodes.map(n => typeof n === 'string' ? n : n.id), known = new Set(ids);
    if (known.size !== ids.length) throw new Error('GraphX: duplicate analysis node');
    const out = new Map(ids.map(id => [id, []])), incoming = new Map(ids.map(id => [id, []]));
    edges.forEach(e => {
      if (!known.has(e.from) || !known.has(e.to)) throw new Error('GraphX: unknown analysis endpoint');
      out.get(e.from).push(e); incoming.get(e.to).push(e);
    });
    function distances(start, blocked, reverse) {
      const d = new Map(); if (!known.has(start) || blocked.has(start)) return d;
      const q = [start]; d.set(start, 0);
      for (let i = 0; i < q.length; i++) for (const e of (reverse ? incoming : out).get(q[i])) {
        const to = reverse ? e.from : e.to;
        if (!blocked.has(to) && !d.has(to)) { d.set(to, d.get(q[i]) + 1); q.push(to); }
      }
      return d;
    }
    // Kosaraju iterativo: también admite cadenas profundas sin desbordar la pila de JS.
    function components(blocked) {
      const seen = new Set(), finish = [];
      for (const start of ids) {
        if (blocked.has(start) || seen.has(start)) continue;
        seen.add(start); const stack = [[start, 0]];
        while (stack.length) {
          const top = stack[stack.length - 1], list = out.get(top[0]);
          if (top[1] >= list.length) { finish.push(top[0]); stack.pop(); continue; }
          const to = list[top[1]++].to;
          if (!blocked.has(to) && !seen.has(to)) { seen.add(to); stack.push([to, 0]); }
        }
      }
      const groups = [], membership = new Map();
      for (let i = finish.length - 1; i >= 0; i--) {
        const start = finish[i]; if (membership.has(start)) continue;
        const group = [], index = groups.length, stack = [start]; membership.set(start, index);
        while (stack.length) {
          const id = stack.pop(); group.push(id);
          for (const e of incoming.get(id)) if (!blocked.has(e.from) && !membership.has(e.from)) { membership.set(e.from, index); stack.push(e.from); }
        }
        groups.push(group);
      }
      const cyclic = new Set(); groups.forEach((g, i) => { if (g.length > 1) cyclic.add(i); });
      edges.forEach(e => { if (e.from === e.to && membership.has(e.from)) cyclic.add(membership.get(e.from)); });
      return { groups, membership, cyclic };
    }
    function corridor(source, target, blocked, reverse) {
      const a = distances(source, blocked, reverse), b = distances(target, blocked, !reverse), distance = a.get(target);
      const set = new Set();
      if (distance != null) for (const [id, n] of a) if (n + b.get(id) === distance) set.add(id);
      const links = edges.filter(e => {
        const from = reverse ? e.to : e.from, to = reverse ? e.from : e.to;
        return set.has(from) && set.has(to) && a.get(from) + 1 + b.get(to) === distance;
      });
      // Cuenta secuencias de nodos distintas: aristas paralelas no inventan alternativas.
      const ways = new Map([[source, 1]]), next = new Map(); let capped = false;
      links.forEach(e => { const from = reverse ? e.to : e.from, to = reverse ? e.from : e.to; if (!next.has(from)) next.set(from, new Set()); next.get(from).add(to); });
      [...set].sort((x, y) => a.get(x) - a.get(y)).forEach(id => (next.get(id) || []).forEach(to => {
        const count = (ways.get(to) || 0) + (ways.get(id) || 0); if (count > Number.MAX_SAFE_INTEGER) capped = true;
        ways.set(to, Math.min(Number.MAX_SAFE_INTEGER, count));
      }));
      return { nodes: set, edges: links, layers: a, distance: distance == null ? null : distance, paths: distance == null ? 0 : ways.get(target), capped };
    }
    function query(options) {
      const o = options || {}, view = o.view || 'impact', source = o.source || ids[0], target = o.target || ids[ids.length - 1];
      if (!['impact', 'corridor', 'cycles'].includes(view)) throw new Error('GraphX: unknown structural view');
      if (view !== 'cycles' && (!known.has(source) || (view === 'corridor' && !known.has(target)))) throw new Error('GraphX: unknown structural selection');
      const blocked = new Set(o.exclude || []);
      if ([...blocked].some(id => !known.has(id))) throw new Error('GraphX: unknown excluded node');
      const reverse = o.direction === 'incoming', baseline = distances(source, new Set(), reverse), after = distances(source, blocked, reverse);
      const lost = new Set([...baseline.keys()].filter(id => !after.has(id) && !blocked.has(id)));
      const base = { view, source, target, blocked, lost, reachableBefore: Math.max(0, baseline.size - (baseline.has(source) ? 1 : 0)), reachable: Math.max(0, after.size - (after.has(source) ? 1 : 0)), total: ids.length, direction: reverse ? 'incoming' : 'outgoing' };
      if (view === 'cycles') {
        const c = components(blocked), set = new Set(ids.filter(id => !blocked.has(id) && (o.onlyCycles === false || c.cyclic.has(c.membership.get(id)))));
        return Object.assign(base, c, { nodes: set, edges: edges.filter(e => set.has(e.from) && set.has(e.to)), layers: new Map(), cycleCount: c.cyclic.size, onlyCycles: o.onlyCycles !== false });
      }
      if (view === 'corridor') {
        const c = corridor(source, target, blocked, reverse), b = corridor(source, target, new Set(), reverse);
        return Object.assign(base, c, { baselineDistance: b.distance, baselinePaths: b.paths });
      }
      const maxDepth = Math.max(0, ...after.values()), hops = o.hops == null ? maxDepth : clamp(Math.floor(Number(o.hops) || 0), 0, maxDepth);
      const set = new Set([...after].filter(([, d]) => d <= hops).map(([id]) => id));
      return Object.assign(base, { nodes: set, edges: edges.filter(e => set.has(e.from) && set.has(e.to)), layers: after, hops, maxDepth });
    }
    return { query, distances, components };
  }

  /* Nuevas proyecciones del mismo modelo: ondas, corredores y componentes fuertemente conexas. */
  function structural(ctx) {
    const { result: q, size } = ctx, rects = new Map(), deco = [], groups = [], bounds = [];
    const ids = [...q.nodes], sizes = new Map(ids.map(id => [id, size(id)]));
    const maxW = Math.max(100, ...[...sizes.values()].map(z => z.w)), maxH = Math.max(50, ...[...sizes.values()].map(z => z.h));
    const label = (text, x, y) => E('text', { class: 'gx-insight-axis', x, y, 'text-anchor': 'middle' }, [], text);
    const es = ctx.lang !== 'en';
    function put(id, x, y) { const z = sizes.get(id); rects.set(id, { x: x - z.w / 2, y: y - z.h / 2, w: z.w, h: z.h }); }
    if (q.view === 'impact') {
      const bins = new Map(); ids.forEach(id => { const d = q.layers.get(id); if (!bins.has(d)) bins.set(d, []); bins.get(d).push(id); });
      let radius = 0;
      for (const [d, members] of [...bins].sort((a, b) => a[0] - b[0])) {
        if (!d) { put(members[0], 0, 0); continue; }
        const sx = 1.3, sy = .7, diagonal = Math.hypot(maxW / sx, maxH / sy) + 32;
        radius = Math.max(radius + diagonal, members.length > 1 ? diagonal / (2 * Math.sin(Math.PI / members.length)) : diagonal);
        const rx = radius * sx, ry = radius * sy;
        bounds.push({ x: -rx - maxW / 2, y: -ry - maxH / 2 - 30, w: 2 * rx + maxW, h: 2 * ry + maxH + 60 });
        deco.push(E('ellipse', { class: 'gx-insight-ring', cx: 0, cy: 0, rx, ry }));
        deco.push(label(`${d} ${es ? (d === 1 ? 'salto' : 'saltos') : (d === 1 ? 'hop' : 'hops')} · ${members.length}`, 0, -ry - maxH / 2 - 18));
        members.forEach((id, i) => { const a = -Math.PI / 2 + (i + .5) * Math.PI * 2 / members.length; put(id, Math.cos(a) * rx, Math.sin(a) * ry); });
      }
    } else if (q.view === 'corridor') {
      const bins = new Map(); ids.forEach(id => { const d = q.layers.get(id); if (!bins.has(d)) bins.set(d, []); bins.get(d).push(id); });
      const height = Math.max(1, ...[...bins.values()].map(b => b.length)) * (maxH + 65);
      for (const [d, members] of [...bins].sort((a, b) => a[0] - b[0])) {
        const x = d * (maxW + 130), span = members.length * (maxH + 65);
        deco.push(E('line', { class: 'gx-insight-column', x1: x, x2: x, y1: -height / 2 - 20, y2: height / 2 + 20 }));
        deco.push(label(`${es ? 'Paso' : 'Step'} ${d}`, x, -height / 2 - 42));
        members.forEach((id, i) => put(id, x, -span / 2 + (i + .5) * (maxH + 65)));
      }
    } else {
      // El grafo de componentes es un DAG. Las columnas muestran su orden topológico.
      const outgoing = q.groups.map(() => new Set()), indegree = q.groups.map(() => 0), rank = q.groups.map(() => 0);
      q.edges.forEach(e => { const a = q.membership.get(e.from), b = q.membership.get(e.to); if (a !== b && !outgoing[a].has(b)) { outgoing[a].add(b); indegree[b]++; } });
      const queue = []; indegree.forEach((n, i) => { if (!n) queue.push(i); });
      for (let i = 0; i < queue.length; i++) outgoing[queue[i]].forEach(b => { rank[b] = Math.max(rank[b], rank[queue[i]] + 1); if (!--indegree[b]) queue.push(b); });
      const boxes = q.groups.map((members, index) => {
        const radius = members.length > 1 ? Math.max(140, (Math.hypot(maxW, maxH) + 45) / (2 * Math.sin(Math.PI / members.length))) : 0;
        return { members, index, radius, w: radius * 2 + maxW + 65, h: radius * 2 + maxH + 100 };
      }).filter(b => b.members.some(id => q.nodes.has(id)));
      const columns = new Map(); boxes.forEach(b => { const r = rank[b.index]; if (!columns.has(r)) columns.set(r, []); columns.get(r).push(b); });
      let x = 0;
      for (const [, boxes] of [...columns].sort((a, b) => a[0] - b[0])) {
        const width = Math.max(...boxes.map(b => b.w)), height = boxes.reduce((n, b) => n + b.h + 55, -55); let y = -height / 2;
        boxes.forEach(b => {
          const cx = x + width / 2, cy = y + b.h / 2;
          const box = { x: cx - b.w / 2, y, w: b.w, h: b.h, index: b.index, cyclic: q.cyclic.has(b.index) };
          groups.push(box);
          deco.push(E('rect', { class: 'gx-insight-cluster' + (box.cyclic ? ' cyclic' : ''), x: box.x, y: box.y, width: box.w, height: box.h, rx: 20 }));
          deco.push(label(`${box.cyclic ? (es ? 'Ciclo' : 'Cycle') : (es ? 'Sin ciclo' : 'Acyclic')} · ${b.members.length}`, cx, y + 27));
          b.members.forEach((id, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / b.members.length; put(id, cx + Math.cos(a) * b.radius, cy + 12 + Math.sin(a) * b.radius); });
          y += b.h + 55;
        });
        x += width + 120;
      }
    }
    const bbox = bboxOf(rects, groups.concat(bounds)); bbox.x -= 30; bbox.y -= 70; bbox.w += 60; bbox.h += 110;
    return { rects, bbox, deco, groups };
  }

  /* ---------- columnas: piezas apiladas con las líneas por los pasillos ---------- */
  /* Coloca un grafo en columnas de tarjetas apiladas, una debajo de otra. Sirve para dos cosas que ELK no
     hace: un móvil, donde todo cabe en una sola columna que se lee bajando; y unos carriles, donde cada
     carril ocupa el ancho de una tarjeta aunque dentro haya un recorrido largo. Los contenedores abiertos
     son cajas dentro de su columna. Las líneas: recta entre dos piezas seguidas; si no, sale por el lado, va
     por el pasillo que hay entre columnas y, para saltarse una columna, cruza entre dos de sus tarjetas.
     ctx: { M, roots, vis, exp, vedges, size(id, w), label(texto) → {w,h}, lanes, framed, width } */
  function columns(ctx) {
    const { M, vedges } = ctx, { kids, open } = helpers(ctx), single = !ctx.lanes;
    const HEADH = 46, PADX = single ? 9 : 14, PADB = single ? 12 : 16, GAP = single ? 30 : 26, STEP = 9;
    const order = id => M.get(id).order, over = ctx.over || (() => 0);
    /* columnas: un carril abierto cada una; lo que no es carril se junta en la suya */
    const cols = [];
    if (single) cols.push({ id: null, kids: ctx.roots.filter(r => ctx.vis.has(r)) });
    else ctx.roots.filter(r => ctx.vis.has(r)).forEach(r => {
      if (M.get(r).isLane && open(r)) cols.push({ id: r, kids: kids(r) });
      else if (M.get(r).isLane || !cols.length || cols[cols.length - 1].id !== null) cols.push({ id: null, kids: [r], lane: M.get(r).isLane });
      else cols[cols.length - 1].kids.push(r);
    });
    const colOf = new Map(), up = new Map();
    const walk = (id, c, p) => { colOf.set(id, c); up.set(id, p); if (open(id)) kids(id).forEach(k => walk(k, c, id)); };
    cols.forEach((c, i) => { if (c.id != null) { colOf.set(c.id, i); up.set(c.id, null); } c.kids.forEach(k => walk(k, i, c.id)); });
    const chain = id => { const out = []; for (let p = id; p != null; p = up.get(p)) out.push(p); return out; };
    const E0 = vedges.filter(v => colOf.has(v.from) && colOf.has(v.to));

    /* --- orden dentro de cada columna: el del recorrido, sin romper contenedores --- */
    const sortKids = (list, bary) => {
      if (ctx.fixed) return list;
      const inSet = new Set(list), rep = id => chain(id).find(x => inSet.has(x));
      const next = new Map(), indeg = new Map(list.map(k => [k, 0]));
      E0.forEach(v => { const a = rep(v.from), b = rep(v.to); if (a == null || b == null || a === b) return; if (!next.has(a)) next.set(a, new Set()); if (!next.get(a).has(b)) { next.get(a).add(b); } });
      /* las aristas que cierran un ciclo no cuentan para el orden */
      const state = new Map(), cut = new Set();
      const dfs = id => { state.set(id, 1); (next.get(id) || []).forEach(t => { if (state.get(t) === 1) cut.add(id + '\u0000' + t); else if (!state.get(t)) dfs(t); }); state.set(id, 2); };
      const by = list.slice().sort((a, b) => order(a) - order(b));
      const fed = new Set(); next.forEach(set => set.forEach(t => fed.add(t)));
      by.filter(id => !fed.has(id)).concat(by).forEach(id => { if (!state.get(id)) dfs(id); });
      next.forEach((set, a) => set.forEach(t => { if (!cut.has(a + '\u0000' + t)) indeg.set(t, indeg.get(t) + 1); }));
      const out = [], ready = by.filter(id => !indeg.get(id)); let last = null;
      const key = id => (bary && bary.has(id) ? bary.get(id) : order(id) * (bary ? 0 : 1));
      while (ready.length) {
        /* sigue por donde iba el recorrido; si se acaba, la siguiente por posición o por orden escrito */
        const cont = !bary && last != null && ready.filter(id => next.get(last) && next.get(last).has(id)).sort((a, b) => order(a) - order(b))[0];
        const pick = cont != null && cont !== false ? cont : ready.slice().sort((a, b) => key(a) - key(b) || order(a) - order(b))[0];
        ready.splice(ready.indexOf(pick), 1); out.push(pick); last = pick;
        (next.get(pick) || []).forEach(t => { if (cut.has(pick + '\u0000' + t)) return; indeg.set(t, indeg.get(t) - 1); if (!indeg.get(t)) ready.push(t); });
      }
      return out;
    };
    const arrange = new Map();
    const sortAll = (list, key, bary) => { const s = sortKids(list, bary); arrange.set(key, s); s.forEach(id => { if (open(id)) sortAll(kids(id), id, null); }); };
    cols.forEach((c, i) => sortAll(c.kids, i, null));

    /* --- medidas --- */
    const inner = id => { let d = 0; for (let p = up.get(id); p != null; p = up.get(p)) if (!(M.get(p).isLane && cols[colOf.get(p)].id === p)) d++; return d; };
    const sizes = new Map(); let rail = { l: 0, r: 0 };
    const measure = () => {
      cols.forEach((c, i) => {
        const leaves = []; const go = ids => ids.forEach(id => (open(id) ? go(arrange.get(id)) : leaves.push(id))); go(arrange.get(i));
        c.leaves = leaves;
        const depth = Math.max(0, ...leaves.map(inner));
        const want = single ? Math.max(ctx.width - rail.l - rail.r, 180) : 0;
        leaves.forEach(id => sizes.set(id, ctx.size(id, single ? want - 2 * PADX * inner(id) : 0)));
        c.w = Math.max(single ? want : 0, ...leaves.map(id => sizes.get(id).w + 2 * PADX * inner(id)), depth ? 150 : 0);
      });
    };

    /* --- por dónde va cada línea --- */
    const leafIx = new Map();
    const index = () => cols.forEach(c => c.leaves.forEach((id, i) => leafIx.set(id, i)));
    const headBetween = (a, b) => { const A = new Set(chain(a)); return chain(b).some(x => x !== b && !A.has(x) && open(x)); };
    const direct = new Map();
    let rects, paths, bb;
    const kindKey = v => `${v.kind || ''}|${v.delta || ''}|${v.hero ? 1 : 0}`;
    const setup = () => {
      index(); direct.clear(); const used = new Set();
      E0.forEach(v => {
        const c = colOf.get(v.from); if (c !== colOf.get(v.to) || !leafIx.has(v.from) || !leafIx.has(v.to)) return;
        const i = leafIx.get(v.from), j = leafIx.get(v.to), lo = Math.min(i, j);
        if (Math.abs(i - j) !== 1 || used.has(c + ':' + lo)) return;
        const L = cols[c].leaves; if (headBetween(L[lo], L[lo + 1])) return;
        used.add(c + ':' + lo); direct.set(v.id, true);
      });
    };

    /* `need`: lo que las líneas y etiquetas piden en cada hueco; se conoce tras la primera pasada */
    let need = null;
    const labels = new Map(); E0.forEach(v => { if (v.label) labels.set(v.id, ctx.label(v.label)); });
    const place = targets => {
      rects = new Map();
      cols.forEach((c, i) => {
        const tail = k => (need && need.tail[i][k]) || 0, mid = k => (need && need.mid[i][k]) || 0;
        let li = 0;
        const blocks = arrange.get(i).map(id => ({ id, from: li, h: 0 }));
        /* cada bloque (una tarjeta o un contenedor entero) se mide desde 0 y luego se sube o baja entero */
        const put = (id, x0, w, y, rel) => {
          if (!open(id)) { const z = sizes.get(id), wide = Math.min(Math.max(z.w, z.fill ? w : 0), Math.max(w, z.w)); rel.set(id, { x: x0 + (w - wide) / 2, y, w: wide, h: z.h }); li++; return y + z.h + tail(li - 1); }
          let yy = y + HEADH; const list = arrange.get(id);
          list.forEach((k, n) => { if (n) yy += Math.max(GAP, mid(li)); yy = put(k, x0 + PADX, w - 2 * PADX, yy, rel); });
          rel.set(id, { x: x0, y, w, h: yy + PADB - y }); return yy + PADB;
        };
        blocks.forEach(b => { b.from = li; b.rel = new Map(); b.h = put(b.id, 0, c.w, 0, b.rel); });
        c.blocks = blocks;
        const lead = mid(0);
        const extra = ctx.lead || (() => 0), off = []; let acc = lead; blocks.forEach((b, n) => { if (n) acc += Math.max(GAP, mid(b.from)); acc += extra(b.id); off.push(acc); acc += b.h; });
        /* altura deseada: a la de lo que tiene conectado, sin cambiar el orden (regresión isótona) */
        let tops = off.slice();
        if (targets) {
          const want = blocks.map((b, n) => { const t = targets.get(b.id); return t == null ? null : Math.max(0, t - b.h / 2 - off[n]); });
          const pools = [];
          want.forEach((d, n) => { let p = { s: d == null ? 0 : d, w: d == null ? .001 : 1, n: 1 }; p.s *= p.w; while (pools.length && pools[pools.length - 1].s / pools[pools.length - 1].w > p.s / p.w) { const q = pools.pop(); p = { s: p.s + q.s, w: p.w + q.w, n: p.n + q.n }; } pools.push(p); });
          let n = 0; pools.forEach(p => { for (let q = 0; q < p.n; q++, n++) tops[n] = off[n] + p.s / p.w; });
        }
        blocks.forEach((b, n) => b.rel.forEach((r, id) => rects.set(id, { x: r.x, y: r.y + tops[n], w: r.w, h: r.h })));
        c.h = Math.max(0, ...blocks.map((b, n) => tops[n] + b.h));
      });
    };
    const mids = r => r.y + Math.min(r.h, 120) / 2;

    const route = () => {
      paths = new Map();
      const N = cols.length, G = Array.from({ length: N + 1 }, () => []), tail = cols.map(() => []), mid = cols.map(() => []), cross = cols.map(c => Array.from({ length: c.leaves.length + 1 }, () => []));
      const H = Math.max(...cols.map(c => c.h));
      /* zona libre de cada hueco de la columna: de lo que acaba arriba a lo que empieza abajo */
      const gapOf = cols.map(c => { const out = []; for (let i = 0; i <= c.leaves.length; i++) {
        const a = c.leaves[i - 1], b = c.leaves[i], A = a != null ? new Set(chain(a)) : new Set(), B = b != null ? new Set(chain(b)) : new Set();
        const lo = a == null ? -Infinity : Math.max(...[...A].filter(x => !B.has(x) && rects.has(x)).map(x => rects.get(x).y + rects.get(x).h));
        const hi = b == null ? Infinity : Math.min(...[...B].filter(x => !A.has(x) && rects.has(x)).map(x => rects.get(x).y));
        out.push({ lo: a == null ? Math.min(hi - 24, 0) : lo, hi: b == null ? Math.max(H + 30, lo + 60) : hi });
      } return out; });
      const plan = E0.filter(v => !direct.has(v.id)).map(v => {
        const a = rects.get(v.from), b = rects.get(v.to), ca = colOf.get(v.from), cb = colOf.get(v.to), ya = mids(a), yb = mids(b);
        const p = { v, a, b, ca, cb, ya, yb, hops: [] };
        if (ca === cb) { p.dir = 0; const fwd = ya <= yb; p.side = !single || fwd || v.from === v.to ? 1 : -1; p.g = p.side > 0 ? ca + 1 : ca; return p; }
        p.dir = cb > ca ? 1 : -1;
        let y = ya;
        for (let c = ca + p.dir; c !== cb; c += p.dir) {
          let best = null;
          gapOf[c].forEach((q, i) => { const yy = clamp((y * 2 + yb) / 3, q.lo + 8, q.hi - 8), d = Math.abs(yy - y) + Math.abs(yy - yb) * .6 + cross[c][i].length * 14; if (!best || d < best.d) best = { d, i, y: yy, c }; });
          cross[c][best.i].push(p); p.hops.push(best); y = best.y;
        }
        return p;
      });
      /* varias líneas por el mismo hueco: una altura para cada una */
      cross.forEach((gaps, c) => gaps.forEach((list, i) => {
        if (!list.length) return;
        const q = gapOf[c][i], hop = p => p.hops.find(h => h.c === c), step = Math.min(STEP, (q.hi - q.lo - 10) / list.length);
        list.sort((p, r) => hop(p).y - hop(r).y);
        let y = -Infinity; list.forEach(p => { y = Math.max(hop(p).y, y + step); hop(p).y = y; });
        const over = y - (q.hi - 7); if (over > 0) { let z = q.hi - 7; for (let n = list.length - 1; n >= 0; n--) { hop(list[n]).y = Math.min(hop(list[n]).y, z); z = hop(list[n]).y - step; } }
        mid[c][i] = list.length * STEP + 16;
      }));
      /* puertos: lo que llega con el mismo aspecto comparte entrada; lo que sale con etiqueta tiene la suya */
      const ports = new Map();
      const port = (id, side, key, y) => { const k = id + '\u0000' + side; if (!ports.has(k)) ports.set(k, new Map()); const m = ports.get(k); if (!m.has(key)) m.set(key, { ys: [] }); m.get(key).ys.push(y); return m.get(key); };
      plan.forEach(p => {
        const { v } = p, sa = p.dir || p.side, sb = p.dir ? -p.dir : p.side;
        p.sa = sa; p.sb = sb;
        p.pa = port(v.from, sa, 'o' + (v.label ? v.id : kindKey(v)), p.hops.length ? p.hops[0].y : p.yb);
        p.pb = port(v.to, sb, 'i' + kindKey(v) + (v.back ? 'b' : ''), p.hops.length ? p.hops[p.hops.length - 1].y : p.ya);
      });
      ports.forEach((m, k) => {
        const r = rects.get(k.split('\u0000')[0]), h = open(k.split('\u0000')[0]) ? 40 : r.h;
        const list = [...m.values()].sort((p, q) => p.ys.reduce((a, b) => a + b, 0) / p.ys.length - q.ys.reduce((a, b) => a + b, 0) / q.ys.length), n = list.length;
        const step = n > 1 ? Math.min((h - 14) / (n - 1), single ? 14 : 24) : 0;
        list.forEach((q, i) => { q.y = r.y + Math.min(h, 120) / 2 + (i - (n - 1) / 2) * step; });
      });
      /* dos puertos casi a la misma altura: una recta, no un escalón */
      plan.forEach(p => { if (p.dir && !p.hops.length && Math.abs(p.pa.y - p.pb.y) < 9 && p.pb.ys.length === 1 && p.pa.ys.length === 1) p.pa.y = p.pb.y = (p.pa.y + p.pb.y) / 2; });
      /* tramos verticales por pasillo; los que van a la misma entrada (o salen de la misma salida) comparten vía */
      /* `hug`: en un pasillo interior, las que van hacia atrás o se quedan en la columna se arriman a la
         izquierda, y las que avanzan, a la derecha; en medio queda el sitio de las etiquetas */
      const lane = (g, key, y1, y2, hug) => { let s = G[g].find(q => q.key === key && q.hug === hug); if (!s) { s = { key, y1: Infinity, y2: -Infinity, hug }; G[g].push(s); } s.y1 = Math.min(s.y1, y1, y2); s.y2 = Math.max(s.y2, y1, y2); return s; };
      const uid = new Map(), idOf = o => { if (!uid.has(o)) uid.set(o, uid.size); return uid.get(o); };
      plan.forEach(p => {
        const into = 'i' + idOf(p.pb), from = 'o' + idOf(p.pa);
        if (!p.dir) { p.segs = [lane(p.g, into, p.pa.y, p.pb.y, 'L')]; return; }
        const ys = [p.pa.y, ...p.hops.map(h => h.y), p.pb.y]; p.segs = [];
        for (let i = 0; i < ys.length - 1; i++) {
          const g = p.dir > 0 ? p.ca + 1 + i : p.ca - i, lastOne = i === ys.length - 2;
          p.segs.push(Math.abs(ys[i] - ys[i + 1]) < 1 ? null : lane(g, lastOne && (p.pb.ys.length > 1 || i) ? into : i ? 'e' + p.v.id : from, ys[i], ys[i + 1], p.dir > 0 ? 'R' : 'L'));
        }
      });
      const inside = g => !single && g > 0 && g < N;
      if (!single) [0, N].forEach(g => G[g].forEach(s => { s.hug = 'L'; }));
      const tracks = G.map((all, g) => { const out = {}; ['L', 'R'].forEach(hug => {
        /* las cortas, más cerca de las tarjetas: así las largas las rodean sin cruzarlas */
        const rows = [], list = all.filter(s => s.hug === hug);
        list.sort((a, b) => (a.y2 - a.y1) - (b.y2 - b.y1) || a.y1 - b.y1).forEach(s => { let t = rows.findIndex(r => r.every(q => s.y1 > q.y2 + 6 || s.y2 < q.y1 - 6)); if (t < 0) { t = rows.length; rows.push([]); } rows[t].push(s); s.t = t; });
        out[hug] = rows.length; }); return out;
      });
      /* etiquetas: la de una línea que sale hacia otra columna va en el pasillo, sobre su primer tramo;
         la de una que baja o sube por un lateral, en el hueco de debajo de su pieza de origen */
      const wide = G.map(() => 0);
      plan.forEach(p => { const l = labels.get(p.v.id); if (!l) return; if (p.dir) { const g = p.dir > 0 ? p.ca + 1 : p.ca; wide[g] = Math.max(wide[g], l.w + 12); } });
      const gw = G.map((_, g) => {
        const edge = g === 0 || g === N, t = tracks[g].L + tracks[g].R;
        if (single) return t ? 13 + (t - 1) * STEP + 6 : 0;
        return (edge ? (t ? 18 + t * STEP : 0) : Math.max(44, 30 + t * STEP + wide[g]));
      });
      const x0 = []; let x = 0; cols.forEach((c, i) => { x += gw[i]; x0.push(x); x += c.w; });
      rects.forEach((r, id) => { r.x += x0[colOf.get(id)]; });
      const xOf = (g, s) => {
        if (single || g === 0 || g === N) return (g === 0 ? x0[0] - 13 - s.t * STEP : x0[N - 1] + cols[N - 1].w + 13 + s.t * STEP);
        return s.hug === 'L' ? x0[g - 1] + cols[g - 1].w + 12 + s.t * STEP : x0[g] - 16 - s.t * STEP;
      };
      /* debajo de una pieza, la primera altura en la que la etiqueta no pisa a otra */
      const held = new Map();
      const under = (id, x, l) => {
        const r = rects.get(id), list = held.get(id) || []; held.set(id, list);
        let y = r.y + r.h + 9; for (let q; (q = list.find(o => x < o.x + o.w + 4 && x + l.w > o.x - 4 && y < o.y + o.h + 3 && y + l.h > o.y - 3));) y = q.y + q.h + 4;
        list.push({ x, y, w: l.w, h: l.h });
        const c = colOf.get(id), i = leafIx.get(id); if (i != null) tail[c][i] = Math.max(tail[c][i] || 0, y + l.h + (l.arrow || 0) - r.y - r.h);
        return y;
      };
      E0.filter(v => direct.has(v.id)).forEach(v => {
        const a = rects.get(v.from), b = rects.get(v.to), down = a.y < b.y, lo = Math.max(a.x, b.x), hi = Math.min(a.x + a.w, b.x + b.w), cx = (lo + hi) / 2;
        const p = [{ x: cx, y: down ? a.y + a.h + over(v.from) : a.y }, { x: cx, y: down ? b.y : b.y + b.h + over(v.to) }], l = labels.get(v.id);
        const upper = down ? v.from : v.to;
        if (l) { const y = under(upper, cx - l.w / 2, { w: l.w, h: l.h }); paths.set(v.id, { pts: p, label: { x: cx - l.w / 2, y, w: l.w, h: l.h } }); }
        else paths.set(v.id, { pts: p, label: null });
      });
      plan.forEach(p => {
        const { a, b, v } = p, xa = p.sa > 0 ? a.x + a.w + over(v.from) : a.x, xb = p.sb > 0 ? b.x + b.w + over(v.to) : b.x, pts = [{ x: xa, y: p.pa.y }];
        let lab = null; const l = labels.get(v.id);
        if (v.from === v.to) { const xs = xOf(p.g, p.segs[0]); pts[0].y = a.y + a.h * .3; pts.push({ x: xs, y: pts[0].y }, { x: xs, y: a.y + a.h * .7 }, { x: xa, y: a.y + a.h * .7 }); }
        else if (!p.dir) { const xs = xOf(p.g, p.segs[0]); pts.push({ x: xs, y: p.pa.y }, { x: xs, y: p.pb.y }, { x: xb, y: p.pb.y }); }
        else {
          const ys = [p.pa.y, ...p.hops.map(h => h.y), p.pb.y];
          p.segs.forEach((s, i) => { if (!s) return; const g = p.dir > 0 ? p.ca + 1 + i : p.ca - i, xs = xOf(g, s); pts.push({ x: xs, y: ys[i] }, { x: xs, y: ys[i + 1] }); });
          pts.push({ x: xb, y: p.pb.y });
        }
        if (l) {
          if (p.dir) { const g = p.dir > 0 ? p.ca + 1 : p.ca, t = inside(g) ? tracks[g] : { L: 0, R: 0 }, x1 = p.dir > 0 ? x0[p.ca] + cols[p.ca].w + 8 + t.L * STEP : x0[p.ca] - 10 - t.R * STEP - l.w; lab = { x: x1, y: p.pa.y - l.h / 2, w: l.w, h: l.h }; }
          else {
            const xs = pts[1].x;
            /* sobre la vía, dentro de la columna: no ensancha el dibujo */
            const lx = p.side > 0 ? xs - l.w + 9 : xs - 9, y = under(p.pa.y < p.pb.y ? v.from : prevOf(v.from) || v.from, lx, l);
            lab = { x: lx, y, w: l.w, h: l.h };
          }
        }
        paths.set(v.id, { pts, label: lab });
      });
      const all = [...rects.values(), ...[...paths.values()].flatMap(p => p.pts.map(q => ({ x: q.x, y: q.y, w: 0, h: 0 })).concat(p.label ? [p.label] : []))];
      const X0 = Math.min(...all.map(r => r.x)), Y0 = Math.min(...all.map(r => r.y)), X1 = Math.max(...all.map(r => r.x + r.w)), Y1 = Math.max(...all.map(r => r.y + r.h)), pad = single ? 6 : 24;
      bb = { x: X0 - pad, y: Y0 - pad, w: X1 - X0 + 2 * pad, h: Y1 - Y0 + 2 * pad };
      return { tail, mid, gw };
    };
    const prevOf = id => { const c = cols[colOf.get(id)], i = leafIx.get(id); return i > 0 ? c.leaves[i - 1] : null; };

    measure(); setup();
    if (!single) {
      /* carriles: cada tarjeta a la altura de las que tiene conectadas en los demás, en unas pocas pasadas */
      const near = new Map(); E0.forEach(v => { if (colOf.get(v.from) !== colOf.get(v.to)) [[v.from, v.to], [v.to, v.from]].forEach(([p, q]) => { if (!near.has(p)) near.set(p, []); near.get(p).push(q); }); });
      const pull = (only) => { const t = new Map(); cols.forEach((c, i) => arrange.get(i).forEach(id => {
        const ys = []; const go = x => { (near.get(x) || []).forEach(y => { if (rects.has(y) && (!only || only(i, colOf.get(y)))) ys.push(mids(rects.get(y))); }); if (open(x)) kids(x).forEach(go); }; go(id);
        if (ys.length) t.set(id, ys.reduce((a, b) => a + b, 0) / ys.length); })); return t; };
      place(null);
      for (let n = 0; n < 3; n++) { const t = pull(n % 2 ? (c, d) => d > c : (c, d) => d < c); cols.forEach((c, i) => { const cur = new Map(arrange.get(i).map(id => [id, t.has(id) ? t.get(id) : mids(rects.get(id))])); arrange.set(i, sortKids(arrange.get(i), cur)); }); measure(); setup(); place(null); }
      let t = pull((c, d) => d < c); place(t); need = route(); 
      place(t); t = pull((c, d) => d < c); place(t); need = route(); place(t); route();
    } else {
      place(null); need = route(); rail = { l: need.gw[0], r: need.gw[1] }; measure(); place(null); need = route(); place(null); route();
    }
    /* un carril es la caja de sus piezas (los marcos se dibujan después); sin marcos, con su cabecera */
    cols.forEach((c, i) => {
      if (c.id == null) return; const R = c.blocks.map(b => rects.get(b.id)); if (!R.length) return;
      const x = Math.min(...R.map(r => r.x)), y = Math.min(...R.map(r => r.y)), top = ctx.framed ? 16 : HEADH;
      const q = { x: x - 16, y: y - top, w: Math.max(...R.map(r => r.x + r.w)) - x + 32, h: Math.max(...R.map(r => r.y + r.h)) - y + top + 16 };
      rects.set(c.id, q); bb = { x: Math.min(bb.x, q.x - 12), y: Math.min(bb.y, q.y - 12), w: Math.max(bb.x + bb.w, q.x + q.w + 12) - Math.min(bb.x, q.x - 12), h: Math.max(bb.y + bb.h, q.y + q.h + 12) - Math.min(bb.y, q.y - 12) };
    });
    return { rects, paths, bbox: bb, back: new Set() };
  }

  /* ---------- encuadre: dónde se pone la cámara ---------- */
  /* Huecos rectangulares (los mayores posibles) que dejan los elementos flotantes `spots` dentro de `area` */
  function freeAreas(area, spots) {
    let out = [area];
    spots.forEach(s => {
      const next = [];
      out.forEach(a => {
        if (s.x >= a.x + a.w || s.x + s.w <= a.x || s.y >= a.y + a.h || s.y + s.h <= a.y) { next.push(a); return; }
        if (s.x > a.x) next.push({ x: a.x, y: a.y, w: s.x - a.x, h: a.h });
        if (s.x + s.w < a.x + a.w) next.push({ x: s.x + s.w, y: a.y, w: a.x + a.w - s.x - s.w, h: a.h });
        if (s.y > a.y) next.push({ x: a.x, y: a.y, w: a.w, h: s.y - a.y });
        if (s.y + s.h < a.y + a.h) next.push({ x: a.x, y: s.y + s.h, w: a.w, h: a.y + a.h - s.y - s.h });
      });
      out = next.filter((a, i) => a.w > 60 && a.h > 60 && !next.some((b, j) => j !== i && b.x <= a.x && b.y <= a.y && b.x + b.w >= a.x + a.w && b.y + b.h >= a.y + a.h && (j < i || b.w * b.h > a.w * a.h)));
    });
    return out;
  }
  const hits = (cam, r, s) => r.x * cam.k + cam.x < s.x + s.w && (r.x + r.w) * cam.k + cam.x > s.x && r.y * cam.k + cam.y < s.y + s.h && (r.y + r.h) * cam.k + cam.y > s.y;
  /* Encuadra la caja `b` entera, lo más grande posible, sin que un elemento flotante tape ninguna pieza de
     `items`. Un flotante solo quita sitio si de verdad estorba: si cae en una esquina vacía del dibujo, el
     diagrama usa el lienzo entero. o: { w, h, pad, max, min, spots: [{x,y,w,h}] en px, items: rects del mundo,
     top: pegado arriba (un lienzo que crece con el diagrama) } */
  function frame(b, o) {
    const pad = o.pad == null ? 28 : o.pad, items = o.items || [], bw = Math.max(b.w, 1), bh = Math.max(b.h, 1);
    let full = { x: pad, y: pad, w: Math.max(o.w - 2 * pad, 40), h: Math.max(o.h - 2 * pad, 40) };
    const spots = (o.spots || []).filter(s => s.x < o.w && s.y < o.h && s.x + s.w > 0 && s.y + s.h > 0).map(s => ({ x: s.x - 8, y: s.y - 8, w: s.w + 16, h: s.h + 16 })).sort((p, q) => q.w * q.h - p.w * p.h).slice(0, 5);
    let best = null;
    const order = Array.from({ length: 1 << spots.length }, (_, m) => m).sort((p, q) => bits(p) - bits(q));
    for (const m of order) {
      const avoid = spots.filter((_, i) => m >> i & 1), rest = spots.filter((_, i) => !(m >> i & 1));
      for (const a of freeAreas(full, avoid)) {
        const k = clamp(Math.min(a.w / bw, a.h / bh), o.min || .12, o.max || 1.6);
        if (best && k <= best.k * 1.02) continue;
        const sx = a.w - bw * k, sy = a.h - bh * k;
        /* con holgura, basta con correr el dibujo para que nada quede debajo */
        const slides = sx < 2 && sy < 2 ? [[.5, .5]] : [...(o.top ? [[.5, 0]] : []), [.5, .5], [.5, 0], [.5, 1], [0, .5], [1, .5], [1, 0], [0, 0], [0, 1], [1, 1], [.75, .25], [.25, .75]];
        for (const [fx, fy] of slides) {
          const cam = { k, x: a.x + sx * fx - b.x * k, y: a.y + sy * fy - b.y * k };
          if (rest.some(s => items.length ? items.some(r => hits(cam, r, s)) : hits(cam, b, s))) continue;
          best = cam; break;
        }
      }
    }
    if (best) return best;
    const k = clamp(Math.min(full.w / bw, full.h / bh), o.min || .12, o.max || 1.6);
    return { k, x: full.x + (full.w - bw * k) / 2 - b.x * k, y: full.y + (full.h - bh * k) / 2 - b.y * k };
  }
  const bits = n => { let c = 0; while (n) { c += n & 1; n >>= 1; } return c; };
  /* Encuadre de lectura: el diagrama no cabe entero a un tamaño que se lea, así que se abre por donde
     empieza (`start`: las piezas del principio) a la escala `k`, corriendo lo justo para que entren más
     piezas enteras y ninguna quede debajo de un flotante. */
  function reading(b, o) {
    const pad = o.pad == null ? 20 : o.pad, items = o.items || [], start = o.start || [], W = o.w - 2 * pad, H = o.h - 2 * pad;
    /* si en un eje falta muy poco, se encoge ese poco y solo hay que desplazar en el otro */
    let k = o.k;
    [W / b.w, H / b.h].forEach(f => { if (f < k && f >= o.k * .86) k = f; });
    const spots = (o.spots || []).map(s => ({ x: s.x - 6, y: s.y - 6, w: s.w + 12, h: s.h + 12 }));
    const axis = (len, room, size, b0, lo, hi) => {
      if (len * k <= room + 1) { const mid = size / 2 - (b0 + len / 2) * k, slack = (room - len * k) / 2; return slack > 6 ? [mid, mid - slack / 2, mid + slack / 2, mid - slack, mid + slack] : [mid]; }
      /* de empezar por el borde a dejar el principio en el centro, sin pasar del otro borde */
      const first = pad - b0 * k, last = size - pad - (b0 + len) * k, mid = size / 2 - (lo + hi) / 2 * k, out = new Set([first, clamp(mid, last, first)]);
      const far = Math.max(last, Math.min(first, mid) - room * .5);
      for (let v = first; v >= far; v -= 16) out.add(v);
      return [...out];
    };
    const S0 = start.length ? start : items.slice(0, 1).concat(items.length ? [] : [b]);
    const lo = f => Math.min(...S0.map(f)), hi = f => Math.max(...S0.map(f));
    const xs = axis(b.w, W, o.w, b.x, lo(r => r.x), hi(r => r.x + r.w)), ys = axis(b.h, H, o.h, b.y, lo(r => r.y), hi(r => r.y + r.h));
    const isStart = new Set(S0);
    let best = null;
    for (const x of xs) for (const y of ys) {
      const cam = { k, x, y }; let score = -(2 + items.length * .12) * (Math.abs(xs[0] - x) / o.w + Math.abs(ys[0] - y) / o.h);
      const top = o.sticky != null && o.sticky * k + y < 6 ? [{ x: 0, y: 0, w: o.w, h: 34 }] : [];
      for (const r of items) {
        const x0 = r.x * k + x, y0 = r.y * k + y, x1 = x0 + r.w * k, y1 = y0 + r.h * k;
        if (x1 <= 0 || y1 <= 0 || x0 >= o.w || y0 >= o.h) continue;
        if (x0 < 0 || y0 < 0 || x1 > o.w || y1 > o.h) { score -= .35; continue; }
        if (spots.some(s => hits(cam, r, s)) || top.some(s => hits(cam, r, s))) { score -= .8; continue; }
        score += isStart.has(r) ? 4 : 1;
      }
      if (!best || score > best.score + 1e-6) best = { score, cam };
    }
    return best ? best.cam : { k, x: xs[0], y: ys[0] };
  }

  const modes = { gantt, git, sankey, treemap, timeline, journey, grid, tree, axes };
  /* `flat`: modos en los que una pieza abierta no envuelve a sus hijos (sigue siendo una tarjeta) */
  const FLAT = { tree: 1 };
  return Object.assign({ names: Object.keys(modes), squarify, wire, relations, structural, frame, reading, freeAreas, columns, AXIS_PRESETS, resolveAxes, has: m => Object.prototype.hasOwnProperty.call(modes, m), flat: m => Object.prototype.hasOwnProperty.call(FLAT, m) }, modes);
});
