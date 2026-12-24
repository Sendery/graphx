/* GraphX · formas.
 *
 * Las piezas de GraphX son tarjetas. Este módulo añade las formas que Mermaid sabe dibujar y
 * una tarjeta no: rombos, círculos, cilindros, hexágonos, notas, tablas de entidades y clases,
 * barras de gantt, commits, iconos de arquitectura, personas de C4…
 *
 * Cada forma es una función pura: dada la pieza (`node`), su tamaño y un contexto (medir texto,
 * orientación, rango de fechas), devuelve un árbol SVG descriptivo `{ tag, attrs, children, text }`.
 * No toca el DOM. El motor lo convierte en nodos SVG y el paquete de React en elementos de React,
 * así una forma se escribe una sola vez y se ve igual en los dos sitios.
 *
 * El contorno de cada forma lleva la clase `gx-card`: los efectos del motor (hover, iluminado,
 * selección, color de pieza `has-c`, deltas) funcionan igual que en una tarjeta.
 *
 *   GraphX.shapes.has(name)                       → bool
 *   GraphX.shapes.measure(node, ctx)              → { w, h, ... }  (tamaño para el layout)
 *   GraphX.shapes.render(node, w, h, ctx, lay)    → árbol SVG
 *   GraphX.shapes.names                           → lista de formas                                   */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GraphX = Object.assign(root.GraphX || {}, { shapes: api });
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  /* ---------- texto ---------- */
  /* estimador de ancho (el mismo que usa el motor cuando no hay canvas) */
  function estW(text, size, weight, mono) {
    if (mono) return String(text).length * size * .62;
    let w = 0; for (const ch of String(text)) w += /[A-ZÁÉÍÓÚÑ#@MW]/.test(ch) ? .7 : /[\s.,:;'|il]/.test(ch) ? .3 : /[0-9]/.test(ch) ? .56 : .54;
    return w * size * (weight >= 600 ? 1.05 : 1);
  }
  const tw = (ctx, t, size, weight, mono) => (ctx.textW || estW)(t, size, weight, mono);
  function fit(ctx, text, max, size, weight, mono) {
    text = String(text == null ? '' : text);
    if (tw(ctx, text, size, weight, mono) <= max) return text;
    let lo = 0, hi = text.length;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (tw(ctx, text.slice(0, m) + '…', size, weight, mono) <= max) lo = m; else hi = m - 1; }
    return text.slice(0, lo).trimEnd() + '…';
  }
  /* reparte un texto en como mucho `maxLines` líneas de `max` px; la última se recorta con … */
  function wrap(ctx, text, max, size, weight, maxLines, mono) {
    const lines = [];
    /* cada salto de línea escrito (<br> en Mermaid) empieza una línea nueva */
    String(text == null ? '' : text).split('\n').forEach(par => {
      const words = par.split(/\s+/).filter(Boolean); let cur = '';
      for (const w of words) {
        const t = cur ? cur + ' ' + w : w;
        if (tw(ctx, t, size, weight, mono) <= max) { cur = t; continue; }
        if (cur) lines.push(cur);
        cur = w;
        /* una ruta o un identificador más ancho que la línea se parte por sus separadores */
        if (tw(ctx, w, size, weight, mono) > max) {
          cur = '';
          for (const p of w.split(/(?<=[#:_./-])/)) { if (cur && tw(ctx, cur + p, size, weight, mono) > max) { lines.push(cur); cur = ''; } cur += p; }
        }
      }
      if (cur) lines.push(cur);
    });
    if (!lines.length) return [''];
    if (lines.length > maxLines) { const head = lines.slice(0, maxLines - 1); head.push(lines.slice(maxLines - 1).join(' ')); lines.length = 0; lines.push(...head); }
    return lines.map(l => fit(ctx, l, max, size, weight, mono));
  }
  const widest = (ctx, lines, size, weight, mono) => Math.max(0, ...lines.map(l => tw(ctx, l, size, weight, mono)));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const r1 = v => Math.round(v * 10) / 10;

  /* ---------- árbol ---------- */
  const E = (tag, attrs, children, text) => ({ tag, attrs: attrs || {}, children: children || [], text: text == null ? undefined : String(text) });
  const P = (d, cls, extra) => E('path', Object.assign({ d, class: cls }, extra || {}));
  const T = (x, y, text, cls, anchor, extra) => E('text', Object.assign({ x: r1(x), y: r1(y), class: cls, 'text-anchor': anchor || 'middle' }, extra || {}), null, text);
  /* un bloque de líneas centrado en (cx, cy): título en negrita y, debajo, el subtítulo */
  function textBlock(cx, cy, lines, sub, opt) {
    opt = opt || {};
    const subs = Array.isArray(sub) ? sub : sub ? [sub] : [];
    const lh = opt.lh || 17, total = lines.length * lh + subs.length * 14 + (subs.length ? 1 : 0) + (opt.pre ? 14 : 0);
    let y = cy - total / 2 + 12.5;
    const out = [];
    /* el estereotipo («interface», «service»…) va encima del nombre, como en UML */
    if (opt.pre) { out.push(T(cx, y - 2, opt.pre, 'gx-tha', opt.anchor)); y += 14; }
    lines.forEach(l => { out.push(T(cx, y, l, opt.cls || 'gx-t', opt.anchor)); y += lh; });
    subs.forEach((l, i) => out.push(T(cx, y - 2 + i * 14, l, opt.subCls || 'gx-st', opt.anchor)));
    return out;
  }

  /* estereotipo de UML: `stereotype: "interface"` o `["entity", "aggregate"]` → «entity, aggregate» */
  function guil(n) {
    const a = [].concat(n && n.stereotype != null ? n.stereotype : []).map(x => String(x).replace(/^[«<\s]+|[»>\s]+$/g, '')).filter(Boolean);
    return a.length ? '«' + a.join(', ') + '»' : '';
  }

  /* ---------- geometría ---------- */
  /* rectángulo redondeado en (x, y) */
  const rectD = (w, h, r, x, y) => {
    x = x || 0; y = y || 0; r = Math.min(r, w / 2, h / 2);
    if (!r) return `M${x},${y}H${x + w}V${y + h}H${x}Z`;
    return `M${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x + w - r},${y + h}H${x + r}A${r},${r} 0 0 1 ${x},${y + h - r}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`;
  };
  const circleD = (cx, cy, r) => `M${cx - r},${cy}A${r},${r} 0 1 1 ${cx + r},${cy}A${r},${r} 0 1 1 ${cx - r},${cy}Z`;
  const poly = pts => 'M' + pts.map(p => `${r1(p[0])},${r1(p[1])}`).join('L') + 'Z';
  /* nube: arcos hacia fuera entre puntos de una elipse */
  function cloudD(w, h) {
    const n = 11, cx = w / 2, cy = h / 2, rx = w / 2 - 7, ry = h / 2 - 6, pts = [];
    for (let i = 0; i < n; i++) { const a = Math.PI * 2 * i / n - Math.PI / 2; pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
    let d = `M${r1(pts[0][0])},${r1(pts[0][1])}`;
    for (let i = 1; i <= n; i++) { const p = pts[i % n], q = pts[i - 1], r = Math.hypot(p[0] - q[0], p[1] - q[1]) * .62; d += `A${r1(r)},${r1(r)} 0 0 1 ${r1(p[0])},${r1(p[1])}`; }
    return d + 'Z';
  }
  function bangD(w, h) {
    const n = 16, cx = w / 2, cy = h / 2, pts = [];
    for (let i = 0; i < n * 2; i++) { const a = Math.PI * i / n, k = i % 2 ? .74 : 1; pts.push([cx + (w / 2) * k * Math.cos(a), cy + (h / 2) * k * Math.sin(a)]); }
    return poly(pts);
  }

  /* ---------- formas con el texto en el centro (flowchart, mindmap, bloques) ---------- */
  /* `fit(tw, th)` da el tamaño a partir del texto; `outline(w, h)` el contorno; `box(w, h)` la zona
     donde va el texto; `lines` las líneas secundarias del dibujo (los lados de una subrutina…). */
  function flow(o) {
    return {
      family: o.family || 'flow', stereo: true,
      measure(n, ctx) {
        /* el texto entero, en más líneas y menos ancho: la pieza crece hacia abajo y no estira el diagrama */
        const maxW = Math.max(o.maxW || 150, n.maxWidth || 0);
        const lines = wrap(ctx, n.label, maxW, 13, 600, Math.max(o.maxLines || 4, String(n.label || '').split('\n').length));
        const sub = n.subtitle ? wrap(ctx, n.subtitle, maxW, 11, 400, 2, true) : [];
        const st = fit(ctx, guil(n), maxW, 10.5, 500);
        const w0 = Math.max(widest(ctx, lines, 13, 600), widest(ctx, sub, 11, 400, true), st ? tw(ctx, st, 10.5, 500) : 0, 24);
        const h0 = lines.length * 17 + (sub.length ? sub.length * 14 + 1 : 0) + (st ? 14 : 0);
        const size = n.icon ? iconSize(n, 20, 40) : 0;
        const z = o.fit(w0 + (size ? size + 8 : 0), Math.max(h0, size), ctx);
        if (n.shape === 'text' && finishOf(n)) { z.h += 18; z.w += 20; }
        return { w: Math.round(z.w), h: Math.round(z.h), lines, sub, st };
      },
      render(n, w, h, ctx, lay) {
        const b = o.box ? o.box(w, h) : { x: 0, y: 0, w, h };
        const kids = [P(o.outline(w, h, ctx), 'gx-card' + (o.ghost ? ' ghost' : ''))];
        /* lo que va detrás de la tarjeta (la segunda hoja de una pila) */
        if (o.back) kids.unshift(P(o.back(w, h), 'gx-card gx-stk'));
        if (o.lines) kids.push(P(o.lines(w, h), 'gx-shl'));
        const size = n.icon ? iconSize(n, 20, 40) : 0, offset = size ? size / 2 + 4 : 0;
        if (size) kids.push(iconAt(n, b.x + b.w / 2 - Math.max(widest(ctx, lay.lines, 13, 600), widest(ctx, lay.sub, 11, 400, true), tw(ctx, lay.st, 10.5, 500)) / 2 - 4, b.y + b.h / 2, size));
        kids.push(...textBlock(b.x + b.w / 2 + offset, b.y + b.h / 2, lay.lines, lay.sub, { pre: lay.st }));
        return { children: kids, chrome: { x: b.x + b.w / 2 + 34, y: b.y + b.h - 8 } };
      }
    };
  }
  /* vértices de las formas poligonales: el contorno y el casco (donde se anclan las aristas) salen de aquí */
  const PTS = {
    chevron: (w, h) => [[0, 0], [w - 16, 0], [w, h / 2], [w - 16, h], [0, h], [16, h / 2]],
    hexagon: (w, h) => { const k = h * .28; return [[k, 0], [w - k, 0], [w, h / 2], [w - k, h], [k, h], [0, h / 2]]; },
    decision: (w, h) => [[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]],
    io: (w, h) => [[16, 0], [w, 0], [w - 16, h], [0, h]],
    'io-l': (w, h) => [[0, 0], [w - 16, 0], [w, h], [16, h]],
    trapezoid: (w, h) => [[16, 0], [w - 16, 0], [w, h], [0, h]],
    'trapezoid-t': (w, h) => [[0, 0], [w, 0], [w - 16, h], [16, h]],
    flag: (w, h) => [[0, 0], [w, 0], [w, h], [0, h], [17, h / 2]],
    triangle: (w, h) => [[w / 2, 0], [w, h], [0, h]],
    'triangle-down': (w, h) => [[0, 0], [w, 0], [w / 2, h]],
    'arrow-right': (w, h) => [[0, h * .2], [w - h * .5, h * .2], [w - h * .5, 0], [w, h / 2], [w - h * .5, h], [w - h * .5, h * .8], [0, h * .8]],
    'arrow-left': (w, h) => [[w, h * .2], [h * .5, h * .2], [h * .5, 0], [0, h / 2], [h * .5, h], [h * .5, h * .8], [w, h * .8]],
    'arrow-up': (w, h) => [[w * .2, h], [w * .2, w * .5], [0, w * .5], [w / 2, 0], [w, w * .5], [w * .8, w * .5], [w * .8, h]],
    'arrow-down': (w, h) => [[w * .2, 0], [w * .2, h - w * .5], [0, h - w * .5], [w / 2, h], [w, h - w * .5], [w * .8, h - w * .5], [w * .8, 0]],
    choice: (w, h) => [[w / 2, 1], [w - 1, h / 2], [w / 2, h - 1], [1, h / 2]],
    'signal-send': (w, h) => [[0, 0], [w - 17, 0], [w, h / 2], [w - 17, h], [0, h]],
    'signal-receive': (w, h) => [[0, 0], [w, 0], [w, h], [0, h], [17, h / 2]],
    'uml-node': (w, h) => [[0, 9], [9, 0], [w, 0], [w, h - 9], [w - 9, h], [0, h]]
  };
  const pad = (w0, h0, px, py, minW, maxW, minH) => ({ w: clamp(w0 + px, minW || 96, maxW || 260), h: Math.max(minH || 46, h0 + py) });

  const SHAPES = {
    chevron: flow({ fit: (w, h) => pad(w, h, 60, 26, 116), outline: (w, h) => poly(PTS.chevron(w, h)) }),
    envelope: flow({
      fit: (w, h) => pad(w, h, 36, 44, 112),
      outline: (w, h) => rectD(w, h, 6),
      lines: w => `M1,4L${w / 2 - 5},20Q${w / 2},22 ${w / 2 + 5},20L${w - 1},4`,
      box: (w, h) => ({ x: 0, y: 20, w, h: h - 20 })
    }),
    rect: flow({ fit: (w, h) => pad(w, h, 36, 26), outline: (w, h) => rectD(w, h, 5) }),
    rounded: flow({ fit: (w, h) => pad(w, h, 38, 26), outline: (w, h) => rectD(w, h, 15) }),
    terminal: flow({ fit: (w, h) => { const hh = Math.max(46, h + 24); return { w: clamp(w + hh * .9 + 10, 96, 280), h: hh }; }, outline: (w, h) => rectD(w, h, h / 2) }),
    subroutine: flow({ fit: (w, h) => pad(w, h, 56, 26), outline: (w, h) => rectD(w, h, 3), lines: (w, h) => `M10,0V${h}M${w - 10},0V${h}` }),
    datastore: flow({
      fit: (w, h) => pad(w, h, 38, 42, 96, 240, 62),
      outline: (w, h) => `M0,8A${w / 2},8 0 0 1 ${w},8V${h - 8}A${w / 2},8 0 0 1 0,${h - 8}Z`,
      lines: w => `M0,8A${w / 2},8 0 0 0 ${w},8`,
      box: (w, h) => ({ x: 0, y: 12, w, h: h - 16 })
    }),
    'cylinder-h': flow({
      fit: (w, h) => pad(w, h, 52, 26),
      outline: (w, h) => `M10,0H${w - 10}A10,${h / 2} 0 0 1 ${w - 10},${h}H10A10,${h / 2} 0 0 1 10,0Z`,
      lines: (w, h) => `M${w - 10},0A10,${h / 2} 0 0 0 ${w - 10},${h}`,
      box: (w, h) => ({ x: 8, y: 0, w: w - 28, h })
    }),
    circle: flow({ maxW: 118, maxLines: 3, fit: (w, h) => { const d = clamp(Math.max(w, h * 1.25) + 30, 58, 176); return { w: d, h: d }; }, outline: (w) => circleD(w / 2, w / 2, w / 2) }),
    dcircle: flow({ maxW: 110, maxLines: 3, fit: (w, h) => { const d = clamp(Math.max(w, h * 1.25) + 40, 64, 184); return { w: d, h: d }; }, outline: (w) => circleD(w / 2, w / 2, w / 2), lines: (w) => circleD(w / 2, w / 2, w / 2 - 5) }),
    hexagon: flow({ fit: (w, h) => { const hh = Math.max(46, h + 26); return { w: clamp(w + hh * .56 + 26, 110, 290), h: hh }; }, outline: (w, h) => poly(PTS.hexagon(w, h)) }),
    decision: flow({
      maxW: 104,
      /* un rectángulo de texto cabe en un rombo si w/W + h/H ≤ 1: la pregunta va en más líneas y el rombo no se ensancha */
      fit: (w, h) => { const W = clamp(w * 1.5 + 34, 104, 260); return { w: W, h: Math.max(h / Math.max(1 - w / W, .3) * .94 + 8, W * .48, 72) }; },
      outline: (w, h) => poly(PTS.decision(w, h)),
      box: (w, h) => ({ x: w * .2, y: h * .2, w: w * .6, h: h * .6 })
    }),
    io: flow({ fit: (w, h) => pad(w, h, 64, 26, 110, 290), outline: (w, h) => poly(PTS.io(w, h)) }),
    'io-l': flow({ fit: (w, h) => pad(w, h, 64, 26, 110, 290), outline: (w, h) => poly(PTS['io-l'](w, h)) }),
    trapezoid: flow({ fit: (w, h) => pad(w, h, 64, 26, 110, 290), outline: (w, h) => poly(PTS.trapezoid(w, h)) }),
    'trapezoid-t': flow({ fit: (w, h) => pad(w, h, 64, 26, 110, 290), outline: (w, h) => poly(PTS['trapezoid-t'](w, h)) }),
    flag: flow({ fit: (w, h) => pad(w, h, 52, 26), outline: (w, h) => poly(PTS.flag(w, h)), box: (w, h) => ({ x: 14, y: 0, w: w - 14, h }) }),
    document: flow({ fit: (w, h) => pad(w, h, 38, 38, 96, 260, 58), outline: (w, h) => `M0,0H${w}V${h - 10}C${w * .75},${h - 23} ${w * .25},${h + 3} 0,${h - 10}Z`, box: (w, h) => ({ x: 0, y: 0, w, h: h - 10 }) }),
    cloud: flow({ fit: (w, h) => pad(w, h, 66, 44, 120, 300, 70), outline: (w, h) => cloudD(w, h), box: (w, h) => ({ x: w * .15, y: h * .15, w: w * .7, h: h * .7 }) }),
    bang: flow({ fit: (w, h) => pad(w, h, 78, 56, 130, 300, 84), outline: (w, h) => bangD(w, h), box: (w, h) => ({ x: w * .2, y: h * .2, w: w * .6, h: h * .6 }) }),
    triangle: flow({ maxW: 130, fit: (w, h) => { const W = clamp(w * 1.7 + 50, 110, 280); return { w: W, h: Math.max(h + W * .34, 70) }; }, outline: (w, h) => poly(PTS.triangle(w, h)), box: (w, h) => ({ x: w * .2, y: h * .42, w: w * .6, h: h * .55 }) }),
    'triangle-down': flow({ maxW: 130, fit: (w, h) => { const W = clamp(w * 1.7 + 50, 110, 280); return { w: W, h: Math.max(h + W * .34, 70) }; }, outline: (w, h) => poly(PTS['triangle-down'](w, h)), box: (w, h) => ({ x: w * .2, y: h * .04, w: w * .6, h: h * .55 }) }),
    hourglass: flow({ maxW: 120, fit: (w, h) => { const W = clamp(w + 50, 90, 220); return { w: W, h: Math.max(h + 44, 70) }; }, outline: (w, h) => poly([[0, 0], [w, 0], [0, h], [w, h]]), box: (w, h) => ({ x: 0, y: h * .3, w, h: h * .4 }) }),
    delay: flow({ fit: (w, h) => pad(w, h, 50, 26), outline: (w, h) => `M0,0H${w - h / 2}A${h / 2},${h / 2} 0 0 1 ${w - h / 2},${h}H0Z`, box: (w, h) => ({ x: 0, y: 0, w: w - h * .3, h }) }),
    card: flow({ fit: (w, h) => pad(w, h, 40, 26), outline: (w, h) => poly([[15, 0], [w, 0], [w, h], [0, h], [0, 15]]) }),
    text: flow({ fit: (w, h) => pad(w, h, 16, 12, 40, 280, 30), outline: (w, h) => rectD(w, h, 6), ghost: true }),
    'arrow-right': flow({ fit: (w, h) => { const hh = Math.max(54, h + 32); return { w: clamp(w + hh * .5 + 36, 110, 300), h: hh }; }, outline: (w, h) => poly(PTS['arrow-right'](w, h)), box: (w, h) => ({ x: 4, y: 0, w: w - h * .5, h }) }),
    'arrow-left': flow({ fit: (w, h) => { const hh = Math.max(54, h + 32); return { w: clamp(w + hh * .5 + 36, 110, 300), h: hh }; }, outline: (w, h) => poly(PTS['arrow-left'](w, h)), box: (w, h) => ({ x: h * .5, y: 0, w: w - h * .5 - 4, h }) }),
    'arrow-up': flow({ maxW: 110, fit: (w, h) => { const W = clamp(w / .6 + 16, 100, 240); return { w: W, h: Math.max(h + W * .5 + 24, 96) }; }, outline: (w, h) => poly(PTS['arrow-up'](w, h)), box: (w, h) => ({ x: w * .2, y: w * .45, w: w * .6, h: h - w * .45 }) }),
    'arrow-down': flow({ maxW: 110, fit: (w, h) => { const W = clamp(w / .6 + 16, 100, 240); return { w: W, h: Math.max(h + W * .5 + 24, 96) }; }, outline: (w, h) => poly(PTS['arrow-down'](w, h)), box: (w, h) => ({ x: w * .2, y: 0, w: w * .6, h: h - w * .45 }) })
  };

  /* ---------- nota ---------- */
  /* El texto completo sigue disponible en el panel y como nombre accesible. */
  const noteIcon = n => n.kind === 'test' ? 'M-3 -8H3M-2 -8V-2L-7 6Q-8 8 -5 8H5Q8 8 7 6L2 -2V-8M-4 2Q-1 0 4 2' :
    n.kind === 'ui' ? 'M-8 -6H8V5H-8ZM-3 8H3M0 5V8M-3 -1L-1 1L3 -3' : '';
  function annotation(quote) {
    return {
      family: 'note',
      measure(n, ctx) {
        const w = clamp(Math.round(+n.maxWidth || 244), 168, 360), x = !quote && n.icon ? iconSize(n, 20, 32) + 22 : quote || noteIcon(n) ? 38 : 20;
        const width = w - x - 16, rows = clamp(Math.floor(+n.maxRows || 4), 1, 8);
        const title = quote && !n.summary ? '' : fit(ctx, n.label, width, quote ? 12 : 13, 600);
        const body = n.summary || (quote ? n.label : '');
        const lines = body ? wrap(ctx, body, width, 12, 400, rows) : [];
        return { w, h: 28 + (title ? 20 : 0) + lines.length * 17, x, lines, title };
      },
      render(n, w, h, ctx, { x, lines, title }) {
        const kids = [P(rectD(w, h, 12), 'gx-card')];
        if (quote) kids.push(T(12, 39, '“', 'gx-quotation', 'start'));
        else if (n.icon) kids.push(iconAt(n, x / 2, 23, x - 22));
        else if (noteIcon(n)) kids.push(P(noteIcon(n), 'gx-note-icon', { transform: 'translate(20,23)' }));
        else kids.push(E('rect', { x: 8, y: 12, width: 3, height: h - 24, rx: 1.5, class: 'gx-accent-fill' }));
        if (title) kids.push(T(x, quote ? h - 16 : 28, title, quote ? 'gx-kpi-l' : 'gx-t', 'start'));
        lines.forEach((line, i) => kids.push(T(x, (quote || !title ? 27 : 47) + 17 * i, line, 'gx-nt', 'start')));
        return { children: kids, ariaLabel: [n.label, n.summary].filter(Boolean).join(' — '), chrome: { x: w - 12, y: h - 8 } };
      }
    };
  }
  SHAPES.callout = annotation(false);
  SHAPES.quote = annotation(true);
  SHAPES.note = {
    family: 'note',
    measure(n, ctx) {
      const lines = wrap(ctx, n.label, 196, 12, 400, 6);
      const w = clamp(widest(ctx, lines, 12, 400) + 34, 120, 230);
      return { w: Math.round(w), h: lines.length * 16 + 24, lines };
    },
    render(n, w, h, ctx, lay) {
      const kids = [P(poly([[0, 0], [w - 14, 0], [w, 14], [w, h], [0, h]]), 'gx-card'), P(`M${w - 14},0V14H${w}`, 'gx-shl')];
      lay.lines.forEach((l, i) => kids.push(T(12, 20 + i * 16, l, 'gx-nt', 'start')));
      return { children: kids, chrome: { x: w - 8, y: h - 9 } };
    }
  };

  /* ---------- puntos y marcas: inicio, fin, uniones, commits ---------- */
  function dotBox(w, h, body, extra) {
    return { children: [E('rect', { class: 'gx-shhit', width: w, height: h })].concat(body, extra || []), chrome: null };
  }
  SHAPES.start = { family: 'dot', measure: () => ({ w: 26, h: 26 }), render: (n, w, h) => dotBox(w, h, [P(circleD(w / 2, h / 2, 9), 'gx-card gx-shfill')]) };
  SHAPES.end = { family: 'dot', measure: () => ({ w: 28, h: 28 }), render: (n, w, h) => dotBox(w, h, [P(circleD(w / 2, h / 2, 12), 'gx-card gx-shring'), P(circleD(w / 2, h / 2, 6.5), 'gx-shfill2')]) };
  SHAPES.junction = { family: 'dot', measure: () => ({ w: 16, h: 16 }), render: (n, w, h) => dotBox(w, h, [P(circleD(w / 2, h / 2, 5.5), 'gx-card gx-shfill')]) };
  SHAPES.choice = { family: 'dot', measure: () => ({ w: 34, h: 34 }), render: (n, w, h) => dotBox(w, h, [P(poly(PTS.choice(w, h)), 'gx-card')]) };
  /* barra de bifurcación: perpendicular al sentido del diagrama */
  SHAPES.fork = {
    family: 'dot',
    measure: (n, ctx) => ctx.dir === 'down' ? { w: 84, h: 12 } : { w: 12, h: 72 },
    render: (n, w, h) => dotBox(w, h, [P(rectD(w, h, 3), 'gx-card gx-shfill')])
  };
  /* commits de gitGraph: el punto va en el centro (ahí llegan las aristas), la etiqueta debajo y
     el tag encima. Los de fusión son un anillo; los destacados, un cuadrado; los de reversión, una cruz. */
  /* historial en vertical: los textos van a la derecha del punto y por debajo de su línea, repartidos en el ancho de su rama */
  function beside(n, cx, cy, ctx, lay) {
    const lines = wrap(ctx, n.label, n._labelRoom || 120, 11, 500, 3), out = lines.map((l, i) => T(cx + 18, cy + 17 + i * 13, l, 'gx-dl', 'start'));
    if (lay.tag) {
      const tag = fit(ctx, n.badge, (n._labelRoom || 120) - 12, 10, 700), tw0 = tw(ctx, tag, 10, 700) + 12;
      out.push(E('g', { class: 'gx-tag', transform: `translate(${r1(cx + 18)},${r1(cy - 21)})` }, [P(rectD(tw0, 15, 3), 'gx-tagbg'), T(tw0 / 2, 11, tag, 'gx-tagt')]));
    }
    return out;
  }
  function commitShape(variant) {
    return {
      family: 'dot',
      measure(n, ctx) {
        const label = fit(ctx, n.label, 150, 11, 500), tag = n.badge ? fit(ctx, n.badge, 120, 10, 700) : '';
        return { w: Math.round(Math.max(34, tw(ctx, label, 11, 500) + 8, tag ? tw(ctx, tag, 10, 700) + 18 : 0)), h: 66, label, tag };
      },
      render(n, w, h, ctx, lay) {
        const cx = w / 2, cy = h / 2, body = [];
        if (variant === 'highlight') body.push(P(rectD(20, 20, 3, cx - 10, cy - 10), 'gx-card gx-shfill'));
        else if (variant === 'merge') body.push(P(circleD(cx, cy, 10.5), 'gx-card gx-shring gx-shthick'));
        else body.push(P(circleD(cx, cy, 10), 'gx-card gx-shfill'));
        if (variant === 'reverse') body.push(P(`M${cx - 4.5},${cy - 4.5}L${cx + 4.5},${cy + 4.5}M${cx + 4.5},${cy - 4.5}L${cx - 4.5},${cy + 4.5}`, 'gx-shx'));
        if (n.head) body.push(P(circleD(cx, cy, 15), 'gx-pulse'));
        if (n.labelSide === 'row') return dotBox(w, h, body, beside(n, cx, cy, ctx, lay));
        const extra = [T(cx, cy + 27, lay.label, 'gx-dl')];
        if (lay.tag) {
          const tw0 = tw(ctx, lay.tag, 10, 700) + 12;
          extra.push(E('g', { class: 'gx-tag', transform: `translate(${r1(cx - tw0 / 2)},${cy - 32})` }, [
            P(`M0,0H${tw0}V15H${tw0 / 2 + 4}L${tw0 / 2},19L${tw0 / 2 - 4},15H0Z`, 'gx-tagbg'), T(tw0 / 2, 11, lay.tag, 'gx-tagt')]));
        }
        return dotBox(w, h, body, extra);
      }
    };
  }
  SHAPES.commit = commitShape('normal');
  SHAPES['commit-merge'] = commitShape('merge');
  SHAPES['commit-highlight'] = commitShape('highlight');
  SHAPES['commit-reverse'] = commitShape('reverse');

  /* ---------- tablas: entidades de ER, clases UML y requisitos ---------- */
  const MAX_ROWS = 14, ROW = 21;
  const VIS = { '+': 'pub', '-': 'priv', '#': 'prot', '~': 'pkg' };
  const TONES = { warn: 1, crit: 1, good: 1, info: 1, muted: 1 };
  const badgeOf = r => { const b = r && r.badge; if (b == null || b === '') return null; const o = typeof b === 'object' ? b : { text: b }; return o.text == null || o.text === '' ? null : { text: String(o.text), tone: TONES[o.tone] ? o.tone : 'muted' }; };
  function tableShape(kind) {
    return {
      family: 'table', stereo: kind !== 'table',
      measure(n, ctx) {
        const cap = n.maxRows > 0 ? Math.min(n.maxRows, 60) : MAX_ROWS;
        const rows = (n.rows || []).slice(0, cap);
        const more = Math.max(0, (n.rows || []).length - cap);
        const anno = kind === 'class' || kind === 'requirement' ? (guil(n) || n.subtitle || '') : '';
        const headH = anno ? 44 : 36;
        const keyW = kind === 'table' && rows.some(r => r.keys) ? 34 : 0;
        const visW = kind === 'class' && rows.some(r => r.vis) ? 14 : 0;
        const mono = kind === 'class';
        let rowW = 0;
        rows.forEach(r => { rowW = Math.max(rowW, keyW + visW + tw(ctx, r.name, 12, 500, mono) + (r.comment ? tw(ctx, r.comment, 11, 400) + 12 : 0) + (r.type ? tw(ctx, r.type, 11, 400, true) + 22 : 0) + (badgeOf(r) ? tw(ctx, badgeOf(r).text, 10, 600) + 20 : 0)); });
        const headW = tw(ctx, n.label, 13, 700) + (kind === 'table' ? 52 : 28);
        const w = clamp(Math.max(rowW + 28, headW, anno ? tw(ctx, anno, 10.5, 500) + 24 : 0), kind === 'table' && !rows.length ? 120 : 170, 380);
        const sections = kind === 'class' ? 2 : 1;
        const body = rows.length ? rows.length * ROW + (more ? ROW : 0) + 8 + (kind === 'class' && rows.some(r => r.section === 'method') && rows.some(r => r.section !== 'method') ? 7 : 0) : (sections === 2 ? 26 : kind === 'table' ? 0 : 10);
        return { w: Math.ceil(w) + 1, h: headH + body, rows, more, headH, keyW, visW, anno, mono };
      },
      render(n, w, h, ctx, lay) {
        const H = lay.headH, empty = kind === 'table' && !lay.rows.length;
        const kids = [P(rectD(w, h, 9), 'gx-card'), P(empty ? rectD(w, h, 9) : `M0,${H}V9A9,9 0 0 1 9,0H${w - 9}A9,9 0 0 1 ${w},9V${H}Z`, 'gx-shhead')];
        if (!empty) kids.push(P(`M0,${H}H${w}`, 'gx-shl'));
        if (kind === 'table') {
          kids.push(iconAt(n, 20.5, 18.5, iconSize(n, 21, 26)));
          kids.push(T(40, 23, fit(ctx, n.label, w - 52, 13, 700), 'gx-t gx-tht', 'start'));
        } else {
          if (lay.anno) kids.push(T(w / 2, 16, fit(ctx, lay.anno, w - 20, 10.5, 500), 'gx-tha'));
          kids.push(T(w / 2, lay.anno ? 34 : 23, fit(ctx, n.label, w - 24, 13, 700), 'gx-t gx-tht' + (n.abstract ? ' gx-abs' : '')));
        }
        let y = H + 4; let prevSec = null;
        lay.rows.forEach((r, i) => {
          if (kind === 'class' && prevSec && r.section !== prevSec) { kids.push(P(`M0,${y + 2}H${w}`, 'gx-shl')); y += 7; }
          prevSec = r.section;
          const row = [E('rect', { class: 'gx-row' + (i % 2 ? ' alt' : ''), x: 1, y, width: w - 2, height: ROW })];
          let x = 12;
          if (lay.keyW) { if (r.keys) { const kw = tw(ctx, r.keys, 9, 700) + 8; row.push(E('rect', { class: 'gx-key k-' + String(r.keys).split(/[\s,]+/)[0].toLowerCase(), x, y: y + 4, width: kw, height: 13, rx: 3 }), T(x + kw / 2, y + 14, r.keys, 'gx-keyt')); } x += lay.keyW; }
          if (lay.visW) { if (r.vis) row.push(T(x + 3, y + 15, r.vis, 'gx-vis v-' + (VIS[r.vis] || 'pkg'))); x += lay.visW; }
          const typeW = r.type ? Math.min(tw(ctx, r.type, 11, 400, true), (w - x) * .45) : 0;
          /* insignia de la fila (una métrica del miembro: complejidad, cobertura…), a la derecha, con su tono */
          const bd = badgeOf(r), bw = bd ? tw(ctx, bd.text, 10, 600) + 10 : 0;
          if (bd) { const bx = w - 10 - (typeW ? typeW + 8 : 0) - bw; row.push(E('rect', { class: 'gx-rbg t-' + bd.tone, x: r1(bx), y: y + 4, width: r1(bw), height: 13, rx: 3 }), T(bx + bw / 2, y + 14, bd.text, 'gx-rb t-' + bd.tone)); }
          const room = w - x - 14 - (typeW ? typeW + 10 : 0) - (bw ? bw + 6 : 0), nameTxt = fit(ctx, r.name, room, 12, 500, lay.mono);
          row.push(T(x, y + 15, nameTxt, 'gx-rn' + (r.static ? ' gx-static' : '') + (r.abstract ? ' gx-abs' : '') + (lay.mono ? ' mono' : ''), 'start'));
          if (r.comment) { const nx = x + tw(ctx, nameTxt, 12, 500, lay.mono) + 8, left = room - (nx - x); if (left > 24) row.push(T(nx, y + 15, fit(ctx, r.comment, left, 11, 400), 'gx-rc', 'start')); }
          if (r.type) row.push(T(w - 12, y + 15, fit(ctx, r.type, typeW, 11, 400, true), 'gx-rt', 'end'));
          kids.push(E('g', { class: 'gx-trow' }, row));
          y += ROW;
        });
        if (lay.more) kids.push(T(w / 2, y + 15, '+' + lay.more, 'gx-rt'));
        if (kind === 'class' && !lay.rows.length) kids.push(P(`M0,${H + 13}H${w}`, 'gx-shl'));
        return { children: kids, chrome: { x: w - 10, y: 18 } };
      }
    };
  }
  SHAPES.table = tableShape('table');
  SHAPES.class = tableShape('class');
  SHAPES.requirement = tableShape('requirement');

  /* ---------- iconos: servicios de arquitectura y actores ---------- */
  /* una baldosa con el icono grande; la etiqueta, debajo */
  SHAPES.tile = {
    family: 'tile',
    measure(n, ctx) { const label = fit(ctx, n.label, 150, 12, 600); return { w: Math.round(Math.max(68, tw(ctx, label, 12, 600) + 12)), h: 68, label }; },
    render(n, w, h, ctx, lay) {
      const x = w / 2 - 30;
      return {
        children: [E('rect', { class: 'gx-shhit', width: w, height: h + 24 }), P(rectD(60, 60, 16, x, 4), 'gx-card'),
          iconAt(n, w / 2, 34, iconSize(n, 36, 48), true), T(w / 2, h + 16, lay.label, 'gx-tl gx-halo')],
        chrome: { x: x + 66, y: 10 }
      };
    }
  };
  /* el estereotipo («system», «external»…) va bajo la figura, encima del nombre, como en los iconos de UML */
  SHAPES.actor = {
    family: 'tile', stereo: true,
    measure(n, ctx) {
      const label = fit(ctx, n.label, 160, 12, 600), st = fit(ctx, guil(n), 170, 10.5, 500);
      return { w: Math.round(Math.max(70, tw(ctx, label, 12, 600) + 16, st ? tw(ctx, st, 10.5, 500) + 14 : 0)), h: 90 + (st ? 13 : 0), label, st };
    },
    render(n, w, h, ctx, lay) {
      const c = w / 2, kids = [E('rect', { class: 'gx-shhit', width: w, height: h }),
        P(`${circleD(c, 15, 10)}M${c},25V50M${c - 17},34H${c + 17}M${c},50L${c - 13},68M${c},50L${c + 13},68`, 'gx-card gx-fig')];
      if (lay.st) kids.push(T(c, 82, lay.st, 'gx-tha'));
      kids.push(T(c, lay.st ? 97 : 84, lay.label, 'gx-tl'));
      return { children: kids, chrome: null };
    }
  };

  /* ---------- C4: cajas rellenas con nombre, tipo y descripción ---------- */
  function c4Shape(variant) {
    return {
      family: 'c4',
      measure(n, ctx) {
        const w = 200, name = wrap(ctx, n.label, w - 28, 13.5, 700, 3), sub = n.subtitle ? wrap(ctx, n.subtitle, w - 28, 10.5, 500, 2) : [];
        const desc = n.summary ? wrap(ctx, n.summary, w - 28, 11.5, 400, 5) : [];
        const top = variant === 'person' ? 34 : variant === 'db' ? 14 : 0;
        return { w, h: top + 34 + (name.length - 1) * 17 + sub.length * 14 + desc.length * 15 + (desc.length ? 10 : 0), desc, top, name, sub };
      },
      render(n, w, h, ctx, lay) {
        const t = lay.top;
        let outline;
        /* persona: la cabeza entera encima del cuerpo, separada por un hueco (sin borde que la cruce) */
        if (variant === 'person') outline = circleD(w / 2, 17, 15) + rectD(w, h - 36, 12, 0, 36);
        else if (variant === 'db') outline = `M0,10A${w / 2},10 0 0 1 ${w},10V${h - 10}A${w / 2},10 0 0 1 0,${h - 10}Z`;
        else if (variant === 'queue') outline = `M12,0H${w - 12}A12,${h / 2} 0 0 1 ${w - 12},${h}H12A12,${h / 2} 0 0 1 12,0Z`;
        else outline = rectD(w, h, 9);
        const kids = [P(outline, 'gx-card')];
        if (variant === 'db') kids.push(P(`M0,10A${w / 2},10 0 0 0 ${w},10`, 'gx-shl'));
        if (variant === 'queue') kids.push(P(`M${w - 12},0A12,${h / 2} 0 0 0 ${w - 12},${h}`, 'gx-shl'));
        let y = t + 24;
        lay.name.forEach(l => { kids.push(T(w / 2, y, l, 'gx-c4n')); y += 17; });
        lay.sub.forEach((l, i) => { kids.push(T(w / 2, y - 1 + i * 14, l, 'gx-c4s')); });
        y += lay.sub.length * 14 + 3;
        lay.desc.forEach(l => { kids.push(T(w / 2, y, l, 'gx-c4d')); y += 15; });
        return { children: kids, chrome: { x: w - 10, y: h - 10 } };
      }
    };
  }
  SHAPES.person = c4Shape('person');
  SHAPES.c4 = c4Shape('box');
  SHAPES['c4-db'] = c4Shape('db');
  SHAPES['c4-queue'] = c4Shape('queue');

  /* ---------- UML: componentes, paquetes, nodos, artefactos, estados, objetos, casos de uso ---------- */
  /* Cajas con el nombre centrado, su estereotipo encima y el adorno de su tipo. `rows` (en `state` y
     `object`) abre un compartimento debajo: las actividades internas de un estado (`entry / abrir`) o
     los valores de un objeto (`nombre = "Ana"`). */
  const ellD = (w, h) => `M0,${r1(h / 2)}A${r1(w / 2)},${r1(h / 2)} 0 1 1 ${w},${r1(h / 2)}A${r1(w / 2)},${r1(h / 2)} 0 1 1 0,${r1(h / 2)}Z`;
  function umlBox(variant) {
    const top = variant === 'package' ? 13 : variant === 'uml-node' ? 9 : 0, side = variant === 'uml-node' ? 9 : 0;
    const icon = variant === 'component' || variant === 'artifact' ? 22 : 0, withRows = variant === 'state' || variant === 'object';
    return {
      family: 'uml', stereo: true,
      measure(n, ctx) {
        const st = fit(ctx, guil(n), 220, 10.5, 500);
        const lines = wrap(ctx, n.label, 166, 13, 600, 4);
        const sub = n.subtitle ? wrap(ctx, n.subtitle, 166, 11, 400, 2, true) : [];
        const rows = withRows ? (n.rows || []).slice(0, 8).map(r => typeof r === 'string' ? r : [r.name, r.type].filter(v => v != null && v !== '').join(variant === 'object' ? ' = ' : ' / ')) : [];
        const headH = (st ? 14 : 0) + lines.length * 17 + (sub.length ? sub.length * 14 + 1 : 0) + 22;
        const w0 = Math.max(widest(ctx, lines, 13, 600), st ? tw(ctx, st, 10.5, 500) : 0, widest(ctx, sub, 11, 400, true), ...rows.map(r => tw(ctx, r, 11.5, 400, true) - 8));
        const w = clamp(w0 + 36 + icon + side, variant === 'package' ? 132 : 120, 320);
        return { w: Math.round(w), h: top + Math.max(headH, 44) + (rows.length ? rows.length * 17 + 12 : 0), st, lines, sub, rows: rows.map(r => fit(ctx, r, w - 24 - side, 11.5, 400, true)), headH: Math.max(headH, 44), top, side };
      },
      render(n, w, h, ctx, lay) {
        const t = lay.top, fw = w - lay.side, kids = [];
        if (variant === 'package') {
          const tab = clamp(w * .42, 46, 96);
          kids.push(P(`M0,13V4A4,4 0 0 1 4,0H${r1(tab - 4)}A4,4 0 0 1 ${r1(tab)},4V13H${w - 5}A5,5 0 0 1 ${w},18V${h - 5}A5,5 0 0 1 ${w - 5},${h}H5A5,5 0 0 1 0,${h - 5}Z`, 'gx-card'), P(`M0,13H${r1(tab)}`, 'gx-shl'));
        } else if (variant === 'uml-node') {
          kids.push(P(poly(PTS['uml-node'](w, h)), 'gx-card'), P(`M0,9H${fw}V${h}M${fw},9L${w},0`, 'gx-shl'));
        } else kids.push(P(rectD(w, h, variant === 'state' ? 14 : 5), 'gx-card'));
        if (variant === 'component') { const x = w - 21, y = 9; kids.push(P(`M${x},${y}h11v15h-11zM${x - 4},${y + 3}h7v3.4h-7zM${x - 4},${y + 8.6}h7v3.4h-7z`, 'gx-shl gx-umli')); }
        if (variant === 'artifact') { const x = w - 20, y = 8; kids.push(P(`M${x},${y}h7l4,4v11h-11zM${x + 7},${y}v4h4`, 'gx-shl gx-umli')); }
        const cx = (fw - icon * .5) / 2;
        kids.push(...textBlock(cx, t + lay.headH / 2, lay.lines, lay.sub, { pre: lay.st, cls: 'gx-t' + (variant === 'object' ? ' gx-static' : '') + (n.abstract ? ' gx-abs' : '') }));
        if (lay.rows.length) {
          let y = t + lay.headH;
          kids.push(P(`M0,${y}H${fw}`, 'gx-shl'));
          lay.rows.forEach((r, i) => kids.push(T(12, y + 18 + i * 17, r, 'gx-rn mono gx-umlr', 'start')));
        }
        return { children: kids, chrome: { x: fw - 10, y: h - 9 } };
      }
    };
  }
  SHAPES.component = umlBox('component');
  SHAPES.package = umlBox('package');
  SHAPES['uml-node'] = umlBox('uml-node');
  SHAPES.artifact = umlBox('artifact');
  SHAPES.state = umlBox('state');
  SHAPES.object = umlBox('object');
  SHAPES.usecase = flow({ family: 'uml', maxW: 126, maxLines: 4, fit: (w, h) => ({ w: clamp(w * 1.3 + 44, 124, 300), h: Math.max(56, h * 1.25 + 30) }), outline: (w, h) => ellD(w, h), box: (w, h) => ({ x: w * .12, y: h * .12, w: w * .76, h: h * .76 }) });
  /* colección de participantes (PlantUML `collections`): una tarjeta con otra detrás, desplazada */
  SHAPES.collections = flow({ family: 'uml', fit: (w, h) => pad(w, h, 44, 32, 104, 266, 52), outline: (w, h) => rectD(w - 6, h - 6, 5, 0, 6), back: (w, h) => rectD(w - 6, h - 6, 5, 6, 0), box: (w, h) => ({ x: 0, y: 6, w: w - 6, h: h - 6 }) });
  SHAPES['signal-send'] = flow({ family: 'uml', fit: (w, h) => pad(w, h, 58, 26, 110, 290), outline: (w, h) => poly(PTS['signal-send'](w, h)), box: (w, h) => ({ x: 0, y: 0, w: w - 14, h }) });
  SHAPES['signal-receive'] = flow({ family: 'uml', fit: (w, h) => pad(w, h, 58, 26, 110, 290), outline: (w, h) => poly(PTS['signal-receive'](w, h)), box: (w, h) => ({ x: 14, y: 0, w: w - 14, h }) });
  /* Iconos de UML con la etiqueta debajo: la bola de una interfaz y los tres de un diagrama de robustez
     (frontera, control, entidad). El dibujo va centrado arriba; ahí llegan las aristas. */
  function umlIcon(variant) {
    const R = variant === 'interface' ? 10 : 13;
    return {
      family: 'umli', stereo: true,
      measure(n, ctx) {
        const st = fit(ctx, guil(n), 170, 10.5, 500), label = fit(ctx, n.label, 170, 12, 600);
        return { w: Math.round(Math.max(64, tw(ctx, label, 12, 600) + 14, st ? tw(ctx, st, 10.5, 500) + 14 : 0)), h: R * 2 + 26 + (st ? 13 : 0), label, st };
      },
      render(n, w, h, ctx, lay) {
        const c = w / 2, cy = R + 4;
        let d = circleD(c, cy, R);
        if (variant === 'boundary') d += `M${c - R - 11},${cy - R}V${cy + R}M${c - R - 11},${cy}H${c - R}`;
        if (variant === 'control') d += `M${c + 1},${cy - R}l6,-4.5M${c + 1},${cy - R}l6,4.5`;
        if (variant === 'entity') d += `M${c - R},${cy + R}H${c + R}`;
        const kids = [E('rect', { class: 'gx-shhit', width: w, height: h }), P(d, 'gx-card gx-fig')];
        let y = cy + R + 16;
        if (lay.st) { kids.push(T(c, y - 2, lay.st, 'gx-tha')); y += 13; }
        kids.push(T(c, y, lay.label, 'gx-tl gx-halo'));
        return { children: kids, chrome: null };
      }
    };
  }
  SHAPES.interface = umlIcon('interface');
  SHAPES.boundary = umlIcon('boundary');
  SHAPES.control = umlIcon('control');
  SHAPES.entity = umlIcon('entity');
  /* fin de un flujo (un aspa en un círculo) y pseudoestados de historia (H, H*) */
  SHAPES['flow-final'] = { family: 'dot', measure: () => ({ w: 28, h: 28 }), render: (n, w, h) => dotBox(w, h, [P(circleD(w / 2, h / 2, 12), 'gx-card gx-shring'), P(`M${w / 2 - 6},${h / 2 - 6}L${w / 2 + 6},${h / 2 + 6}M${w / 2 + 6},${h / 2 - 6}L${w / 2 - 6},${h / 2 + 6}`, 'gx-shx gx-shxi')]) };
  const history = deep => ({ family: 'dot', measure: () => ({ w: 30, h: 30 }), render: (n, w, h) => dotBox(w, h, [P(circleD(w / 2, h / 2, 13), 'gx-card gx-shring'), T(w / 2, h / 2 + 4, deep ? 'H*' : 'H', 'gx-umlh')]) });
  SHAPES.history = history(false);
  SHAPES['history-deep'] = history(true);

  /* ---------- tarjetas con extras: gantt, journey, kanban, sankey, treemap ---------- */
  /* la misma tarjeta del motor (barra de acento, icono, título y subtítulo) con algo debajo */
  function cardBase(n, w, h, ctx, lay, opt) {
    opt = opt || {};
    const kids = [P(rectD(w, h, 10), 'gx-card')];
    if (!opt.noAccent) kids.push(E('rect', { class: 'gx-accent', x: 7, y: 12, width: 3, height: Math.max(h - 24, 4), rx: 1.5 }));
    kids.push(iconAt(n, 31, 31, iconSize(n, 28, 36)));
    lay.lines.forEach((l, i) => kids.push(T(55, 26 + i * 16, l, 'gx-t', 'start')));
    lay.sub.forEach((l, i) => kids.push(T(55, 26 + lay.lines.length * 16 + i * 14, l, 'gx-st', 'start')));
    return kids;
  }
  function cardMeasure(n, ctx, w, extraH) {
    const lines = wrap(ctx, n.label, w - 68, 13, 600, 4);
    const sub = n.subtitle ? wrap(ctx, n.subtitle, w - 66, 11, 400, 2, true) : [];
    return { w, h: 64 + (lines.length - 1) * 16 + Math.max(0, sub.length - 1) * 14 + extraH, lines, sub };
  }
  const ms = v => { if (v == null) return null; if (typeof v === 'number') return v; const t = Date.parse(String(v).length === 10 ? v + 'T00:00:00Z' : String(v).replace(' ', 'T') + (/Z|[+-]\d\d:?\d\d$/.test(v) ? '' : 'Z')); return isNaN(t) ? null : t; };
  SHAPES.bar = {
    family: 'card',
    /* ancho fijo: las pistas de todas las tareas quedan alineadas y leen como un gantt */
    measure: (n, ctx) => cardMeasure(n, ctx, 220, 14),
    render(n, w, h, ctx, lay) {
      const kids = cardBase(n, w, h, ctx, lay);
      const x0 = 55, x1 = w - 14, y = h - 17, span = ctx.span, s0 = ms(n.span && n.span.start), s1 = ms(n.span && n.span.end);
      kids.push(E('rect', { class: 'gx-bar-track', x: x0, y, width: x1 - x0, height: 6, rx: 3 }));
      if (span && s0 != null && span.max > span.min) {
        const f = v => x0 + (x1 - x0) * clamp((v - span.min) / (span.max - span.min), 0, 1);
        const a = f(s0), b = f(s1 != null ? s1 : s0);
        if (n.span.milestone || b - a < .5) kids.push(P(poly([[a, y - 3], [a + 6, y + 3], [a, y + 9], [a - 6, y + 3]]), 'gx-bar-ms'));
        else {
          kids.push(E('rect', { class: 'gx-bar-fill', x: r1(a), y, width: r1(Math.max(b - a, 4)), height: 6, rx: 3 }));
          if (n.span.live) kids.push(P(`M${r1(a + 2)},${y + 3}H${r1(Math.max(b - 2, a + 3))}`, 'gx-bar-live'));
        }
        if (ctx.now != null && ctx.now >= span.min && ctx.now <= span.max) { const xn = f(ctx.now); kids.push(P(`M${r1(xn)},${y - 5}V${y + 11}`, 'gx-bar-today')); }
      }
      return { children: kids, chrome: { x: w - 8, y: 18 } };
    }
  };
  SHAPES.score = {
    family: 'card',
    measure: (n, ctx) => cardMeasure(n, ctx, 190, 12),
    render(n, w, h, ctx, lay) {
      const kids = cardBase(n, w, h, ctx, lay), sc = clamp(Math.round(n.score || 0), 0, 5);
      for (let i = 0; i < 5; i++) kids.push(P(circleD(59 + i * 13, h - 15, 4.2), 'gx-pip' + (i < sc ? ' on' : '')));
      return { children: kids, chrome: { x: w - 8, y: h - 10 } };
    }
  };
  SHAPES.ticket = {
    family: 'card',
    measure(n, ctx) { const m = cardMeasure(n, ctx, 200, 16); m.badge = n.badge ? fit(ctx, n.badge, 90, 10, 600, true) : ''; return m; },
    render(n, w, h, ctx, lay) {
      const kids = cardBase(n, w, h, ctx, lay, { noAccent: true });
      /* franja de prioridad: los 4 px de arriba de la tarjeta, siguiendo sus esquinas */
      kids.splice(1, 0, P(`M2,4A10,10 0 0 1 10,0H${w - 10}A10,10 0 0 1 ${w - 2},4Z`, 'gx-tk-stripe'));
      if (lay.badge) { const bw = tw(ctx, lay.badge, 10, 600, true) + 12; kids.push(E('rect', { class: 'gx-tk-badge', x: 55, y: h - 24, width: bw, height: 15, rx: 4 }), T(55 + bw / 2, h - 13, lay.badge, 'gx-tk-bt')); }
      if (n.avatar) { kids.push(P(circleD(w - 20, h - 18, 10), 'gx-tk-av'), T(w - 20, h - 14.5, String(n.avatar).slice(0, 2).toUpperCase(), 'gx-tk-avt')); }
      return { children: kids, chrome: { x: w - (n.avatar ? 36 : 8), y: h - 10 } };
    }
  };
  SHAPES.flowbar = {
    family: 'card',
    measure: (n, ctx) => cardMeasure(n, ctx, 190, 0),
    render(n, w, h, ctx, lay) {
      const kids = cardBase(n, w, h, ctx, lay, { noAccent: true }), max = ctx.maxValue || 1, f = clamp((n.value || 0) / max, 0, 1);
      const bh = h - 20, fh = Math.max(4, bh * f);
      kids.push(E('rect', { class: 'gx-lvl-track', x: 6, y: 10, width: 5, height: bh, rx: 2.5 }), E('rect', { class: 'gx-lvl', x: 6, y: r1(10 + bh - fh), width: 5, height: r1(fh), rx: 2.5 }));
      return { children: kids, chrome: { x: w - 8, y: h - 10 } };
    }
  };
  /* hoja de treemap: el área crece con el valor */
  SHAPES.block = {
    family: 'card',
    measure(n, ctx) {
      const f = Math.sqrt(clamp((n.value || 0) / (ctx.maxValue || 1), 0, 1));
      const w = Math.round(132 + 150 * f), h = Math.round(64 + 76 * f);
      return { w, h, l1: fit(ctx, n.label, w - 24, 13, 600), f, val: n.subtitle || (n.value != null ? String(n.value) : '') };
    },
    render(n, w, h, ctx, lay) {
      /* el layout (treemap) decide el tamaño: el texto se ajusta a él y se calla si no cabe */
      const r = Math.min(10, w / 2, h / 2), fs = clamp(Math.min(14 + lay.f * 12, h * .38, w * .3), 10, 26);
      const kids = [P(rectD(w, h, r), 'gx-card'), E('rect', { class: 'gx-blk', x: 1, y: 1, width: Math.max(w - 2, 0), height: Math.max(h - 2, 0), rx: Math.max(r - 1, 0), style: `opacity:${r1(.1 + lay.f * .22)}` })];
      if (w >= 44 && h >= 30) kids.push(T(Math.min(12, w * .15), Math.min(24, h * .55), fit(ctx, n.label, w - Math.min(24, w * .3), 13, 600), 'gx-t', 'start'));
      if (w >= 40 && h >= 52 && lay.val) kids.push(T(w - Math.min(12, w * .15), h - 10, fit(ctx, lay.val, w - 16, fs, 700), 'gx-bignum', 'end', { style: `font-size:${r1(fs)}px` }));
      return { children: kids, chrome: w >= 60 && h >= 40 ? { x: w - 8, y: 18 } : null };
    }
  };

  /* ---------- barras de los layouts de gantt y sankey (su tamaño lo pone el layout) ---------- */
  /* barra de gantt: tan larga como su tarea; la etiqueta dentro si cabe, si no a la derecha; el hito, un rombo */
  SHAPES.gbar = {
    family: 'bar',
    measure(n, ctx) { const label = fit(ctx, n.label, 240, 12, 600); return { w: Math.round(tw(ctx, label, 12, 600) + 28), h: 24, label }; },
    render(n, w, h, ctx, lay) {
      const lw = tw(ctx, lay.label, 12, 600), kids = [], side = n.labelSide === 'left';
      if (n.span && n.span.milestone) {
        kids.push(P(poly(PTS.decision(w, h)), 'gx-card gx-gbms'), T(side ? -8 : w + 8, h / 2 + 4, lay.label, 'gx-gbt out', side ? 'end' : 'start'));
        return { children: kids, chrome: { x: w + lw + 52, y: h / 2 } };
      }
      const inside = lw + 16 <= w;
      kids.push(P(rectD(w, h, Math.min(6, h / 2)), 'gx-card'));
      /* en curso: una franja que avanza por el borde de abajo, sin tapar la etiqueta */
      if (n.span && n.span.live) kids.push(P(`M5,${h - 3}H${Math.max(w - 5, 6)}`, 'gx-bar-live gx-gbar-live'));
      kids.push(T(inside ? 9 : side ? -8 : w + 8, h / 2 + 4, lay.label, 'gx-gbt' + (inside ? '' : ' out'), !inside && side ? 'end' : 'start'));
      return { children: kids, chrome: { x: inside ? w - 4 : w + lw + 52, y: h / 2 } };
    }
  };
  /* barra de sankey: fina, alta según el valor; la etiqueta, al lado (a la izquierda en la última columna) */
  SHAPES.sbar = {
    family: 'bar',
    measure(n, ctx) { return { w: 16, h: 40, label: fit(ctx, n.label, 200, 12, 600), sub: n.subtitle ? fit(ctx, n.subtitle, 160, 11, 400, true) : '' }; },
    render(n, w, h, ctx, lay) {
      const left = n.labelSide === 'left', x = left ? -9 : w + 9, a = left ? 'end' : 'start';
      const kids = [P(rectD(w, h, 3), 'gx-card gx-sbar'), T(x, h / 2 + (lay.sub ? -2 : 4), lay.label, 'gx-t', a)];
      if (lay.sub) kids.push(T(x, h / 2 + 13, lay.sub, 'gx-st', a));
      return { children: kids, chrome: null };
    }
  };

  /* ---------- árbol de ficheros: fichero, carpeta plegada y carpeta abierta ---------- */
  /* Las tres comparten una tarjeta de detalle que se abre debajo de la cabecera (`n._open`): ruta,
     métricas, reparto por extensión, ficheros cambiados y resumen. `n._hits` es cuántas piezas de
     dentro coinciden con el filtro activo (búsqueda, cambios de un diff). Los colores que vienen en
     los datos (`extColor`, `tree.exts[].color`) van en un atributo style: solo pasan si son un color. */
  const COLOR_RE = /^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla|oklch|oklab|lab|lch)\([0-9.,%\s/+-]+(deg|turn|rad)?[0-9.,%\s/+-]*\)|[a-z]{3,20})$/i;
  const safeColor = v => (typeof v === 'string' && COLOR_RE.test(v.trim()) ? v.trim() : null);
  /* texto oscuro sobre un color claro (el amarillo de JS), blanco sobre el resto */
  const inkOn = c => {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c || ''); if (!m) return '#fff';
    const x = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1], [r, g, b] = [0, 2, 4].map(i => parseInt(x.slice(i, i + 2), 16) / 255);
    return .2126 * r + .7152 * g + .0722 * b > .6 ? '#1f2328' : '#fff';
  };
  const statOf = n => {
    const a = n.stat ? n.stat.additions : n.additions, d = n.stat ? n.stat.deletions : n.deletions;
    return a || d ? { a: a || 0, d: d || 0 } : null;
  };
  const GIT_LETTER = { added: 'A', modified: 'M', removed: 'D' };
  const gitLetter = n => (n.renamed ? 'R' : GIT_LETTER[n.delta] || '');
  const fmtN = v => (v >= 1e4 ? Math.round(v / 1e3) + 'k' : v >= 1e3 ? (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'k' : String(v));
  /* + y − en texto: el lado que vale cero no se escribe (es ruido) */
  const statParts = st => [st.a ? ['+' + fmtN(st.a), 'gx-fadd'] : null, st.d ? ['−' + fmtN(st.d), 'gx-fdel'] : null].filter(Boolean);
  const statTextW = (ctx, st, size) => statParts(st).reduce((w, [t], i) => w + tw(ctx, t, size || 11, 600, true) + (i ? 5 : 0), 0);
  /* + y − alineados a la derecha en xr, con los cinco cuadros de GitHub debajo: cuántos se colorean
     dice cuánto ha cambiado (escala logarítmica), y de esos, cuántos en verde, la proporción */
  function statBlock(ctx, st, xr, y, noSq) {
    const kids = []; let x = xr;
    statParts(st).reverse().forEach(([t, c]) => { kids.push(T(x, y, t, c, 'end')); x -= tw(ctx, t, 11, 600, true) + 5; });
    if (!noSq) {
      const tot = st.a + st.d, on = tot ? clamp(Math.round(Math.log10(tot + 1) / 3 * 5), 1, 5) : 0, ga = tot ? Math.round(on * st.a / tot) : 0;
      for (let i = 0; i < 5; i++) kids.push(E('rect', { class: 'gx-fsq' + (i < ga ? ' a' : i < on ? ' d' : ''), x: r1(xr - 38 + i * 8), y: y + 5, width: 6, height: 6, rx: 1.5 }));
    }
    return kids;
  }
  const statBlockW = (ctx, st, noSq) => Math.max(statTextW(ctx, st), noSq ? 0 : 38);
  /* los dos iconos pequeños de las cuentas de una carpeta (fichero y carpeta), de 10×10 */
  const MINI_FILE = (x, y) => P(`M${x + 1.5},${y}h4.5l2.5,2.5v7.5h-7z`, 'gx-fmini');
  const MINI_DIR = (x, y) => P(`M${x},${y + 1.5}h3.5l1.2,1.2h5.3v6.8h-10z`, 'gx-fmini');
  /* cuentas de una carpeta (▢ ficheros, ▢ subcarpetas) y su + y −: medida y dibujo salen de aquí */
  function countsOf(ctx, n) {
    const tr = n.tree || {}, items = [];
    if (tr.files != null) items.push({ icon: MINI_FILE, text: fmtN(tr.files) });
    if (tr.dirs) items.push({ icon: MINI_DIR, text: fmtN(tr.dirs) });
    items.forEach(it => { it.w = 14 + tw(ctx, it.text, 11, 500, true); });
    const st = statOf(n), stW = st ? statTextW(ctx, st) : 0;
    const w = items.reduce((a, it) => a + it.w + 9, 0) + (stW ? stW + 2 : 0);
    return { items, st, stW, w };
  }
  function drawCounts(ctx, c, x, y, maxX) {
    const kids = [];
    c.items.forEach(it => { kids.push(it.icon(x, y - 9), T(x + 14, y, it.text, 'gx-fcount', 'start')); x += it.w + 9; });
    /* el + y − solo si cabe entero antes de lo que haya a la derecha */
    if (c.st && x + c.stW <= maxX) statParts(c.st).forEach(([t, k]) => { kids.push(T(x, y, t, k, 'start')); x += tw(ctx, t, 11, 600, true) + 5; });
    return kids;
  }
  /* el icono de carpeta: cerrada (agrupando) o abierta (desplegada), de 28×22 en (x, y) */
  function folderIcon(x, y, open) {
    const back = P(`M${x},${y + 3}a3,3 0 0 1 3,-3h7l3,3.2h12a3,3 0 0 1 3,3V${y + 19}a3,3 0 0 1 -3,3H${x + 3}a3,3 0 0 1 -3,-3z`, 'gx-fold-b');
    if (!open) return [back, P(`M${x},${y + 8}H${x + 28}`, 'gx-fold-l')];
    return [back, P(`M${x + 2.5},${y + 9.5}H${x + 30}a1.5,1.5 0 0 1 1.4,2L${x + 27.6},${y + 20.6}a2,2 0 0 1 -1.9,1.4H${x + 1}z`, 'gx-fold-f')];
  }
  const hitsPill = (ctx, text, x, y, soft) => E('g', { class: 'gx-hits' + (soft ? ' soft' : '') }, [E('rect', { x, y, width: tw(ctx, text, 10.5, 700) + 22, height: 18, rx: 9 }), P(circleD(x + 9, y + 9, 3), 'gx-hitsd'), T(x + 15, y + 13, text, 'gx-hitst', 'start')]);
  const hitsW = (ctx, text) => (text ? tw(ctx, text, 10.5, 700) + 22 : 0);
  /* la letra de git en una pastilla: A, M, D, R */
  const letterPill = (x, y, letter, delta, sm) => E('g', { class: 'd-' + (delta || 'modified') }, [E('rect', { class: 'gx-gitl', x, y, width: sm ? 14 : 18, height: sm ? 14 : 20, rx: sm ? 3 : 4 }), T(x + (sm ? 7 : 9), y + (sm ? 10.5 : 14), letter, 'gx-gitlt' + (sm ? ' sm' : ''))]);
  /* La tarjeta de detalle: piezas apiladas con su alto; se mide una vez y se dibuja desde y0. Sin
     repetir lo que ya dice la cabecera: la ruta solo si no es el nombre, el + y − de un fichero como
     barra, el reparto por extensión y los cambiados (con su letra) de una carpeta y el resumen. */
  function detailOf(n, ctx, w) {
    const parts = [], tr = n.tree || {}, add = (h, draw) => parts.push({ h, draw });
    if (n.path && n.path !== n.label && n.path !== '.') {
      const lines = wrap(ctx, String(n.path).replace(/\//g, '/ '), w - 28, 10.5, 400, 3, true).map(l => l.replace(/\/ /g, '/'));
      add(lines.length * 14 + 6, y => lines.map((l, i) => T(14, y + 12 + i * 14, l, 'gx-dpath', 'start')));
    }
    (n.metrics || []).slice(0, 6).forEach(m => {
      const v = fit(ctx, m.value, w * .55, 11.5, 600), l = fit(ctx, m.label, w - 40 - tw(ctx, v, 11.5, 600), 11, 400);
      add(19, y => [T(14, y + 13, l, 'gx-dk', 'start'), T(w - 14, y + 13, v, 'gx-dv', 'end')]);
    });
    const st = statOf(n);
    if (st && !n.tree) {
      const tW = statTextW(ctx, st), bw = w - 28 - tW - 12, tot = st.a + st.d;
      add(22, y => {
        const out = [E('rect', { class: 'gx-dtrack', x: 14, y: y + 8, width: bw, height: 6, rx: 3 })];
        if (st.a) out.push(E('rect', { class: 'gx-dbar-a', x: 14, y: y + 8, width: r1(Math.max(3, bw * st.a / tot)), height: 6, rx: 3 }));
        if (st.d) out.push(E('rect', { class: 'gx-dbar-d', x: r1(14 + bw * st.a / tot), y: y + 8, width: r1(Math.max(3, bw * st.d / tot)), height: 6, rx: 3 }));
        let x = w - 14; statParts(st).reverse().forEach(([t, c]) => { out.push(T(x, y + 15, t, c, 'end')); x -= tw(ctx, t, 11, 600, true) + 5; });
        return out;
      });
    }
    const exts = (tr.exts || []).slice(0, 5), maxE = Math.max(1, ...exts.map(e => e.n || 0));
    if (exts.length) add(4, () => []);
    exts.forEach(e => {
      const c = safeColor(e.color), lab = String(e.ext || '·').slice(0, 4).toUpperCase(), bw = w - 28 - 34 - 34;
      add(19, y => [E('rect', { class: 'gx-fbadge sm', x: 14, y: y + 3, width: 28, height: 13, rx: 3.5, style: c ? `fill:${c}` : undefined }),
        T(28, y + 12.6, lab, 'gx-fbt sm', 'middle', c ? { style: `fill:${inkOn(c)}` } : null),
        E('rect', { class: 'gx-dtrack', x: 48, y: y + 7, width: bw, height: 5, rx: 2.5 }),
        E('rect', { class: 'gx-dfill', x: 48, y: y + 7, width: r1(Math.max(3, bw * (e.n || 0) / maxE)), height: 5, rx: 2.5, style: c ? `fill:${c}` : undefined }),
        T(w - 14, y + 13, fmtN(e.n || 0), 'gx-dv', 'end')]);
    });
    const ch = (tr.changed || []).slice(0, 5);
    if (ch.length) add(8, y => [P(`M14,${y + 4}H${w - 14}`, 'gx-shl')]);
    ch.forEach(f => {
      const fs = { a: f.additions || 0, d: f.deletions || 0 }, room = w - 50 - (fs.a || fs.d ? statTextW(ctx, fs, 10.5) + 12 : 0);
      add(20, y => {
        const out = [letterPill(14, y + 3, f.renamed ? 'R' : GIT_LETTER[f.delta] || 'M', f.delta, true), T(34, y + 14, fit(ctx, f.name || f.path, room, 11.5, 500), 'gx-dn', 'start')];
        let x = w - 14; statParts(fs).reverse().forEach(([t, c]) => { out.push(T(x, y + 14, t, c + ' sm', 'end')); x -= tw(ctx, t, 10.5, 600, true) + 4; });
        return out;
      });
    });
    if (tr.more) add(16, y => [T(34, y + 11, `+${tr.more}`, 'gx-dk', 'start')]);
    if (n.summary) {
      const lines = wrap(ctx, n.summary, w - 28, 12, 400, 4);
      add(lines.length * 16 + 8, y => lines.map((l, i) => T(14, y + 17 + i * 16, l, 'gx-dsum', 'start')));
    }
    const h = parts.reduce((s, p) => s + p.h, 0) + 14;
    return { h, draw(y0) { let y = y0 + 6; const out = [P(`M1,${y0}H${w - 1}`, 'gx-ddiv')]; parts.forEach(p => { out.push(...p.draw(y)); y += p.h; }); return out; } };
  }
  /* Las tres formas reservan a la derecha el sitio de los botones que añade el motor (+N o −, y el del
     detalle). `n._dense`: la variante compacta de un fichero, una sola línea, para árboles grandes. */
  SHAPES.file = {
    family: 'tree',
    measure(n, ctx) {
      const dense = !!n._dense, ext = n.badge || (n.ext ? String(n.ext).slice(0, 4).toUpperCase() : '');
      const st = statOf(n), letter = gitLetter(n), sub = !dense && n.subtitle ? fit(ctx, n.subtitle, 240, 10.5, 400, true) : '';
      const right = (st ? statBlockW(ctx, st, dense) + 12 : 0) + (letter ? 26 : 0) + 24;
      const name = fit(ctx, n.label, 260, 13, 600), head = dense ? 30 : 44;
      const w0 = clamp(54 + Math.max(tw(ctx, name, 13, 600), sub ? tw(ctx, sub, 10.5, 400, true) : 0) + 12 + right, 176, 420);
      const w = n._open ? Math.max(w0, 300) : w0, det = n._open ? detailOf(n, ctx, w) : null;
      return { w: Math.round(w), h: head + (det ? det.h : 0), head, dense, name, sub, ext, st, letter, det };
    },
    render(n, w, h, ctx, lay) {
      const c = safeColor(n.extColor), H = lay.head, by = (H - 20) / 2;
      const kids = [P(rectD(w, h, lay.dense ? 8 : 10), 'gx-card'), E('rect', { class: 'gx-accent', x: 6, y: lay.dense ? 8 : 11, width: 3, height: H - (lay.dense ? 16 : 22), rx: 1.5 })];
      kids.push(E('rect', { class: 'gx-fbadge', x: 14, y: by, width: 32, height: 20, rx: 5, style: c ? `fill:${c}` : undefined }));
      if (lay.ext) kids.push(T(30, by + 13.6, lay.ext, 'gx-fbt', 'middle', c ? { style: `fill:${inkOn(c)}` } : null));
      else kids.push(P(`M25,${by + 3}h5.5l3.5,3.5v10.5h-9z`, 'gx-fmini lg'));
      kids.push(T(54, lay.sub ? 20 : H / 2 + 4.5, lay.name, 'gx-t', 'start'));
      if (lay.sub) kids.push(T(54, 35, lay.sub, 'gx-st gx-fsub', 'start'));
      let xr = w - 30;
      if (lay.letter) { kids.push(letterPill(xr - 18, by, lay.letter, n.delta)); xr -= 26; }
      if (lay.st) kids.push(...statBlock(ctx, lay.st, xr, lay.dense ? H / 2 + 4 : 18, lay.dense || n.delta === 'removed'));
      if (lay.det) kids.push(...lay.det.draw(H));
      return { children: kids, chrome: { x: w - 30, y: H - 8, det: { x: w - 15, y: H / 2 } } };
    }
  };
  function folderShape(open) {
    return {
      family: 'tree',
      measure(n, ctx) {
        const hits = n._hits ? fmtN(n._hits) : '', hW = hitsW(ctx, hits), c = countsOf(ctx, n), head = open ? 40 : 62;
        let w0, name;
        if (open) {
          /* abierta: una cabecera fina, todo en una línea; el nombre se recorta a lo que deja el resto */
          const fixed = 50 + 12 + c.w + 8 + (hW ? hW + 8 : 0) + 64;
          name = fit(ctx, n.label, Math.min(280, 460 - fixed), 13, 700);
          w0 = clamp(fixed + tw(ctx, name, 13, 700), 190, 460);
        } else {
          /* plegada: nombre arriba (con la pastilla de coincidencias y el botón del detalle a su derecha), cuentas debajo */
          const top = 54 + 12 + (hW ? hW + 6 : 0) + 26;
          name = fit(ctx, n.label, Math.min(270, 400 - top), 13, 600);
          w0 = clamp(Math.max(top + tw(ctx, name, 13, 600), 54 + c.w + 54), 210, 400);
        }
        const w = n._open ? Math.max(w0, 300) : w0, det = n._open ? detailOf(n, ctx, w) : null;
        return { w: Math.round(w), h: head + (det ? det.h : 0), head, name, hits, hW, c, det };
      },
      render(n, w, h, ctx, lay) {
        const H = lay.head, tr = n.tree || {}, kids = [P(rectD(w, h, 10), 'gx-card' + (open ? ' gx-fopen' : ''))];
        kids.push(...folderIcon(12, open ? 9 : 13, open));
        if (open) {
          kids.push(T(50, 25, lay.name, 'gx-t gx-ftitle', 'start'));
          const px = w - 64 - lay.hW;
          kids.push(...drawCounts(ctx, lay.c, 50 + tw(ctx, lay.name, 13, 700) + 12, 25, (lay.hits ? px : w - 64) - 8));
          if (lay.hits) kids.push(hitsPill(ctx, lay.hits, px, 11, true));
        } else {
          kids.push(T(52, 26, lay.name, 'gx-t', 'start'));
          if (lay.hits) kids.push(hitsPill(ctx, lay.hits, w - 32 - lay.hW, 9));
          kids.push(...drawCounts(ctx, lay.c, 52, 45, w - 54));
          /* el reparto de ficheros por extensión, como la barra de lenguajes de GitHub */
          const exts = tr.exts || [], tot = exts.reduce((s, e) => s + (e.n || 0), 0);
          if (tot) {
            let bx = 14; const bw = w - 28;
            kids.push(E('rect', { class: 'gx-dtrack', x: 14, y: H - 10, width: bw, height: 4, rx: 2 }));
            exts.forEach(e => { const sw = bw * (e.n || 0) / tot, col = safeColor(e.color); if (sw >= .8) kids.push(E('rect', { class: 'gx-fseg', x: r1(bx), y: H - 10, width: r1(Math.max(sw - .8, .6)), height: 4, style: col ? `fill:${col}` : undefined })); bx += sw; });
          }
        }
        if (lay.det) kids.push(...lay.det.draw(H));
        return { children: kids, chrome: open ? { x: w - 34, y: 20, det: { x: w - 17, y: 20 } } : { x: w - 14, y: 40, det: { x: w - 17, y: 18 } } };
      }
    };
  }
  SHAPES.folder = folderShape(false);
  SHAPES['folder-open'] = folderShape(true);

  /* ---------- gráficos: KPI, gauge y donut ---------- */
  /* Piezas que son un dato: una cifra con su tendencia, un indicador sobre un rango o un reparto.
     Lo que cambia con los datos lleva `data-m` (una clave estable) y las cifras `data-num`: con
     datos en vivo (graphx-fx, `setData`) el motor anima de un dibujo al siguiente en vez de saltar. */
  const r3 = v => Math.round(v * 1000) / 1000;
  /* Cifras compactas con la coma o el punto del idioma: 1234 → 1,2k · 0.456 → 0,46 (y 99.94 % no se redondea a 100). Una unidad con
     familia sube de escalón en vez de acumular miles (1840 ms → 1,84 s · 1536 MB → 1,5 GB), y una moneda va
     donde la pone el idioma (4,2M € · €4.2M). Con `decimals` se respeta la unidad tal como llega. */
  const UP = [['µs', 'ms', 's'], ['B', 'kB', 'MB', 'GB', 'TB', 'PB'], ['B/s', 'kB/s', 'MB/s', 'GB/s', 'TB/s'], ['bit/s', 'kbit/s', 'Mbit/s', 'Gbit/s', 'Tbit/s'],
    ['W', 'kW', 'MW', 'GW', 'TW'], ['Wh', 'kWh', 'MWh', 'GWh', 'TWh'], ['Hz', 'kHz', 'MHz', 'GHz']];
  const ALIAS = { bytes: 'B', byte: 'B', KB: 'kB', 'bytes/s': 'B/s', 'KB/s': 'kB/s', us: 'µs', seg: 's', bps: 'bit/s', kbps: 'kbit/s', Mbps: 'Mbit/s' };
  const LONG = [['s', 120, 60, 'min'], ['min', 120, 60, 'h'], ['h', 72, 24, 'd']];
  const KIB = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];
  const CURRENCY = { EUR: '€', USD: '$', GBP: '£', JPY: '¥', '€': '€', '$': '$', '£': '£', '¥': '¥' };
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function scaleUnit(v, unit) {
    let u = own(ALIAS, unit) ? ALIAS[unit] : unit;
    const kib = KIB.indexOf(u) > 0 ? KIB : null, fam = kib || UP.find(f => f.indexOf(u) >= 0);
    if (!fam) return [v, unit];
    const step = kib ? 1024 : 1000;
    for (let i = fam.indexOf(u); i < fam.length - 1 && Math.abs(v) >= step * .9995; i++) { v /= step; u = fam[i + 1]; }
    LONG.forEach(([from, at, by, to]) => { if (u === from && Math.abs(v) >= at) { v /= by; u = to; } });
    return [v, u];
  }
  const group = (s, lang) => { const i = s.indexOf('.'), k = i < 0 ? s : s.slice(0, i); return k.replace('-', '').length < 5 ? s : k.replace(/\B(?=(\d{3})+$)/g, lang === 'en' ? ',' : '\u2009') + (i < 0 ? '' : s.slice(i)); };
  function fmtNum(v, o) {
    o = o || {};
    if (typeof v !== 'number' || !isFinite(v)) return '—';
    const dec = Number.isFinite(o.dec) ? clamp(o.dec, 0, 100) : null, en = o.lang === 'en';
    let unit = o.unit ? String(o.unit) : '';
    if (unit && dec == null) [v, unit] = scaleUnit(v, unit);
    const a = Math.abs(v);
    let s, suf = '';
    if (dec != null) s = v.toFixed(dec);
    else if (a >= 999.5e6 && en) { s = (v / 1e9).toFixed(a >= 1e10 ? 0 : 1); suf = 'B'; }
    else if (a >= 999.5e3) { s = (v / 1e6).toFixed(a >= 1e7 ? 0 : 1); suf = 'M'; }
    else if (a >= 1e4) { s = (v / 1e3).toFixed(0); suf = 'k'; }
    else if (a >= 1e3) { s = (v / 1e3).toFixed(1); suf = 'k'; }
    else if (unit === '%' && a > 99 && a < 100) s = v.toFixed([2, 3, 4].find(d => a <= 100 - Math.pow(10, -d) * .5) || 5);
    else if (a && a < .01) s = a < 1e-6 ? '0' : Number(v.toPrecision(1)).toFixed(7);
    else s = v.toFixed(a >= 100 || Number.isInteger(v) ? 0 : a >= 10 ? 1 : 2);
    if (dec == null && s.indexOf('.') >= 0) s = s.replace(/\.?0+$/, '');
    if (/^-[0.]*$/.test(s)) s = s.slice(1);
    s = en ? group(s, 'en') : group(s, 'es').replace('.', ',');
    const cur = own(CURRENCY, unit) ? CURRENCY[unit] : null;
    if (cur && en) return (s[0] === '-' ? '-' + cur + s.slice(1) : cur + s) + suf;
    unit = cur || unit;
    return s + suf + (unit ? (/^[%°‰]/.test(unit) ? '' : ' ') + unit : '');
  }
  /* Una unidad que es una palabra («pedidos/min») va aparte y en pequeño; un símbolo, pegado a la cifra. */
  const wordUnit = u => !!u && !own(CURRENCY, u) && !own(ALIAS, u) && !/^[%°‰]/.test(u) && !UP.concat([KIB]).some(f => f.indexOf(u) >= 0) && String(u).length > 3;
  /* variación en %: sin flecha si no llega a notarse y en veces («×13») cuando un porcentaje ya no se lee */
  function fmtDelta(v, lang) {
    const a = Math.abs(v), dec = { lang, unit: '%' };
    if (a < .05) return { dir: 0, text: '= 0%' };
    const text = v >= 1000 ? '×' + fmtNum(1 + v / 100, { lang, dec: 0 }) : fmtNum(a >= 10 ? Math.round(a) : Math.round(a * 10) / 10, dec);
    return { dir: v > 0 ? 1 : -1, text: (v > 0 ? '▲ ' : '▼ ') + text };
  }
  const deltaTone = (d, good) => (!d.dir ? '' : (d.dir > 0) === (good !== 'down' && good !== 'low') ? ' good' : ' bad');
  /* nivel de un valor contra `[aviso, crítico]`; con `good: "high"` lo malo es quedarse por debajo */
  function levelOf(v, th, good) {
    const t = nums(th); if (t.length !== 2 || typeof v !== 'number') return '';
    return good === 'high' || good === 'up' && t[1] < t[0] ? (v <= t[1] ? 'crit' : v <= t[0] ? 'warn' : 'ok') : (v >= t[1] ? 'crit' : v >= t[0] ? 'warn' : 'ok');
  }
  const LEVEL = { es: { warn: 'aviso', crit: 'crítico' }, en: { warn: 'warning', crit: 'critical' } };
  const noData = ctx => (ctx.lang === 'en' ? 'No data' : 'Sin datos');
  const nums = a => (Array.isArray(a) ? a.filter(v => typeof v === 'number' && isFinite(v)) : []);
  const sparkPts = (vals, x0, x1, y0, y1) => {
    const lo = Math.min(...vals), hi = Math.max(...vals), k = hi - lo || 1;
    return vals.map((v, i) => [x0 + (x1 - x0) * i / (vals.length - 1), hi === lo ? (y0 + y1) / 2 : y1 - (y1 - y0) * (v - lo) / k]);
  };
  const sparkD = pts => 'M' + pts.map(p => `${r1(p[0])},${r1(p[1])}`).join('L');
  /* la cifra lleva su valor y su formato: así se puede contar de un valor al siguiente */
  const numText = (x, y, v, n, ctx, cls, anchor, unit) => { const u = unit == null ? n.unit || '' : unit; return T(x, y, fmtNum(v, { unit: u, dec: n.decimals, lang: ctx.lang }), cls, anchor,
    { 'data-m': 'v', 'data-num': typeof v === 'number' ? v : '', 'data-unit': u, 'data-dec': typeof n.decimals === 'number' ? n.decimals : '' }); };
  /* reduce el cuerpo de una cifra hasta que cabe; si ni así, la recorta y deja de contar */
  function fitNum(t, ctx, max, sizes) {
    const size = sizes.find(z => tw(ctx, t.text, z, 700) <= max);
    if (size !== sizes[0]) t.attrs.style = 'font-size:' + (size || sizes[sizes.length - 1]) + 'px';
    if (!size) { t.text = fit(ctx, t.text, max, sizes[sizes.length - 1], 700); delete t.attrs['data-num']; }
    return t;
  }
  /* Símbolos facetados. Cada plano es una silueta, sin bitmaps ni referencias
     a ids compartidos. El emblema hereda el acento de la pieza. */
  const FACETS = {
    cart: [
      ['M-29 -12L-1 -26L30 -12L0 3Z', 'shade'],
      ['M-29 -12L0 3V35L-29 19Z', 'base'],
      ['M0 3L30 -12V19L0 35Z', 'mid'],
      ['M-29 -12L0 3L-13 15L-42 -1ZM0 3L30 -12L42 -2L13 15Z', 'light'],
      ['M-29 -12L-39 -22L-10 -35L-1 -26ZM-1 -26L10 -35L39 -22L30 -12Z', 'base'],
      ['M-29 -12L0 3L30 -12M0 3V35M-25 14L-15 19M-25 18L-21 20', 'line'],
      ['M-9 -17L-3 -21L-1 -30L3 -21L11 -17L3 -14L-1 -5L-4 -14Z', 'shine']
    ],
    card: [
      ['M-31 -26L20 -35Q25 -36 26 -31L31 -4L-30 6L-36 -20Q-37 -25 -31 -26Z', 'mid'],
      ['M-34 -15L27 -26L29 -19L-33 -8Z', 'shade'],
      ['M-31 -14Q-31 -21 -24 -20L30 -12Q36 -11 36 -5V27L-31 16Z', 'light'],
      ['M-33 -11Q-33 -18 -26 -17L27 -9Q33 -8 33 -2V26Q33 32 27 31L-27 23Q-33 22 -33 16Z', 'base'],
      ['M7 -12L28 -9Q33 -8 33 -2V26Q33 32 27 31L-13 25Z', 'mid'],
      ['M-25 -5L-13 -3V5L-25 3ZM-25 12L-17 13M-13 14L-5 15M-1 16L7 17', 'line'],
      ['M19 11L31 7L43 11V20Q43 30 31 36Q19 30 19 20Z', 'shine'],
      ['M25 21L29 25L37 16', 'check']
    ],
    mail: [
      ['M-44 -5L43 -34L-13 10Z', 'light'],
      ['M-13 10L43 -34L-6 34Z', 'mid'],
      ['M-6 34L-2 14L14 18Z', 'shade'],
      ['M-2 14L43 -34L27 30Z', 'base'],
      ['M-44 -5L43 -34L27 30M-13 10L43 -34L-2 14', 'line'],
      ['M-36 11L-51 21M-22 13L-48 32M-21 24L-31 32', 'trail']
    ],
    gem: [
      ['M0 -39L35 -7L0 37L-35 -7Z', 'base'],
      ['M0 -39L35 -7L0 0L-35 -7Z', 'light'],
      ['M0 0L35 -7L0 37Z', 'mid'],
      ['M0 -39L12 -3L0 37L-12 -3ZM-35 -7L0 0L35 -7', 'line']
    ]
  };
  /* Los planos se comparten entre el emblema, la tarjeta y la leyenda.
     Solo se materializan los trazados que pide el diagrama. */
  const planes = (base, mid, light, line, shade, shine) =>
    [[base, 'base'], [mid, 'mid'], [light, 'light'], [line, 'line'], [shade, 'shade'], [shine, 'shine']].filter(p => p[0]);
  const rack = y => planes(
    `M-39 ${y}l55 8v17l-55 -8Z`, `M16 ${y + 8}l23 -13v17L16 ${y + 25}Z`,
    `M-39 ${y}l23 -13 55 8 -23 13Z`, `M-32 ${y + 8}l17 2`, '', `M3 ${y + 12}a2.5 2.5 0 1 1 0 .1`);
  const wafer = y => planes(`M-41 ${y}l41 19 41 -19v7L0 ${y + 26}l-41 -19Z`, `M0 ${y + 19}l41 -19v7L0 ${y + 26}Z`,
    `M-41 ${y}l41 -19 41 19 -41 19Z`);
  const display = (mark, fill) => planes('M-39 -29H39V28H-39Z', 'M-39 -18H39V28H-39Z', 'M-39 -29H39V-18H-39Z', 'M-31 -24h3m5 0h3m5 0h3', '', fill || '').concat([[mark, 'mark']]);
  const shield = 'M0 -40L33 -27V-4Q33 21 0 40Q-33 21 -33 -4V-27Z';
  Object.assign(FACETS, {
    server: [...rack(12), ...rack(-9), ...rack(-30)],
    database: planes('M-34 -25H34V24C34 42 -34 42 -34 24Z','M9 -21H34V24Q34 34 9 37Z',
      'M-34 -25C-34 -43 34 -43 34 -25S-34 -7 -34 -25','M-34 -9C-34 9 34 9 34 -9M-34 7C-34 25 34 25 34 7'),
    layers: [...wafer(13), ...wafer(-3), ...wafer(-19)],
    container: planes('M-38 -18L0 -1V39L-38 21Z','M0 -1L38 -18V21L0 39Z','M-38 -18L0 -37L38 -18L0 -1Z',
      'M-38 -18L0 -1L38 -18M0 -1V39M-26 -24L12 -7V33M-14 -30L25 -12V27M-28 1L-14 7'),
    gateway: planes('M-36 32V-24L-7 -38V18Z','M-7 -38L11 -31V24L-7 18ZM-17 -17V40L-36 32Z',
      'M-36 -24L-7 -38L11 -31L-17 -17Z','M-17 40V-17L11 -31','M-17 -17L11 -31V24L-17 40Z',
      'M-5 1H24V-10L43 5L24 20V10H-5Z'),
    api: display('M-14 -5L-25 5L-14 15M14 -5L25 5L14 15M5 -8L-5 18'),
    terminal: display('M-24 -6L-11 5L-24 16M-4 16H19'),
    browser: display('M-26 -5H-11V16H-26ZM-1 -5H24M-1 5H24M-1 15H12'),
    monitor: display('M-30 6H-15L-9 -9L2 20L10 -3L15 6H30'),
    cloud: planes('M-22 26C-52 26 -51 -13 -25 -13C-17 -45 27 -40 28 -8C51 -5 49 26 26 26Z',
      'M-22 26Q-1 20 9 3Q19 -11 28 -8C51 -5 49 26 26 26Z','M-25 -13C-17 -45 27 -40 28 -8Q11 -34 -25 -13Z','M-35 2Q-34 -5 -24 -6'),
    queue: planes('M-40 -17H-20V17H-40ZM-12 -17H8V17H-12Z','M16 -17H36V17H16Z','M-40 -17L-34 -24H-14L-20 -17ZM-12 -17L-6 -24H14L8 -17ZM16 -17L22 -24H42L36 -17Z',
      'M-40 27H37M28 20L37 27L28 34','M-20 -17L-14 -24V10L-20 17ZM8 -17L14 -24V10L8 17ZM36 -17L42 -24V10L36 17Z'),
    cache: planes('M5 -41L-32 6H-7L-13 40L33 -11H7L18 -41Z','M-13 40L33 -11L-4 4Z','M5 -41L-32 6L7 -11L18 -41Z','M-32 6L7 -11H33'),
    network: planes('M0 -39L16 -30V-12L0 -3L-16 -12V-30Z','M-25 3L-9 12V30L-25 39L-41 30V12Z','M25 3L41 12V30L25 39L9 30V12Z',
      'M-16 -30L0 -21L16 -30M0 -21V-3M-41 12L-25 21L-9 12M-25 21V39M9 12L25 21L41 12M25 21V39M-21 -10L-28 0M21 -10L28 0M-5 25H5'),
    shield: planes(shield,'M0 -40L33 -27V-4Q33 21 0 40Z','M-33 -27L0 -40L33 -27L0 -18Z','M0 -18V40','','M-20 0L-14 -6L-5 4L15 -13L20 -7L-6 16Z'),
    lock: planes('M-31 -6H31V35H-31Z','M8 -6H31V35H-8Z','M-21 -6V-18A21 21 0 0 1 21 -18V-6H11V-18A11 11 0 0 0 -11 -18V-6Z','M-31 -6H31',
      'M-3 16A6 6 0 1 1 3 16L5 26H-5Z'),
    key: planes('M-8 -14A23 23 0 1 1 6 7L-26 34H-40V20L-8 -8Z','M-40 34L-4 -1L6 1L-4 11H-14V21H-23V30L-27 34Z',
      'M-8 -14A23 23 0 1 1 38 -14Z','M-32 23L-6 -3','M15 -24a7 7 0 1 1 0 14a7 7 0 1 1 0 -14'),
    folder: planes('M-38 28V-30H-9L0 -20H35V28Z','M-38 28V-20H35V28Z','M-38 28L-29 -12H43L34 28Z','M-28 -12H42M-25 18H-8'),
    document: planes('M-29 -38H9L29 -18V38H-29Z','M29 -18V38H-6Z','M9 -38V-18H29Z','M-16 -6H15M-16 5H15M-16 16H5'),
    chat: planes('M-39 -29H39V20H-5L-25 36V20H-39Z','M39 -29V20H-5L-25 36Z','M-39 -29H39L-39 -16Z','M-24 -9H22M-24 3H4'),
    calendar: planes('M-35 -28H35V33H-35Z','M-35 -12H35V33H-35Z','M-35 -28H35V-12H-35Z','M-19 -37V-21M19 -37V-21','','M-24 -2H-14V8H-24ZM-5 -2H5V8H-5ZM14 -2H24V8H14ZM-24 14H-14V24H-24ZM-5 14H5V24H-5Z'),
    chart: planes('M-11 32V-13H8V32Z','M-37 32V3H-18V32Z','M15 32V-35H34V32Z','M-40 33H40M-35 -10L-13 -32L-5 -25L4 -34'),
    pin: planes('M-30 -9A30 30 0 0 1 30 -9Q30 11 0 41Q-30 11 -30 -9','M0 41Q30 11 30 -9Q30 -25 18 -33Z','M-30 -9A30 30 0 0 1 18 -33Z','','M-12 -10a12 12 0 1 1 24 0a12 12 0 1 1 -24 0'),
    team: planes('M-40 26V13Q-40 -9 -20 -9T0 13V26Z','M0 26V13Q0 -9 20 -9T40 13V26Z','M-23 36V22Q-23 0 0 0T23 22V36Z',
      'M-23 36V22Q-23 0 0 0T23 22V36','M-20 -36a12 12 0 1 1 0 24a12 12 0 1 1 0 -24M20 -36a12 12 0 1 1 0 24a12 12 0 1 1 0 -24',
      'M0 -32a15 15 0 1 1 0 30a15 15 0 1 1 0 -30'),
    clock: planes(circleD(0,0,37),'M0 -37A37 37 0 0 1 37 0H0Z','M0 -37V0L-32 -18A37 37 0 0 1 0 -37','M0 -25V0L18 11','','M-4 0a4 4 0 1 1 8 0a4 4 0 1 1 -8 0')
  });
  /* Piezas compartidas por los símbolos de personas, entrega y red. */
  const mark = d => [d, 'mark'];
  const head = circleD(0, -21, 16);
  const torso = 'M-32 33V24Q-32 0 0 0T32 24V33Z';
  const avatar = planes(torso,'M0 0Q32 0 32 24V33H-10Z',head);
  const globe = [circleD(0,0,33),'M-33 0H33M-27 -17H27M-27 17H27M0 -33C-20 -29 -20 29 0 33C20 29 20 -29 0 -33Z'];
  const ports = 'M-29 12h7m5 0h7m5 0h7m5 0h7m5 0h7';
  const nodes3 = 'M-41 13h22v20h-22ZM-11 13h22v20h-22ZM19 13h22v20h-22Z';
  const hub = 'M0 -14V14M-30 14V0H30V14';
  const tick = 'M-15 0L-5 10L16 -11';
  const hex = 'M0 -42L36 -21V21L0 42L-36 21V-21Z';
  Object.assign(FACETS, {
    actor: [['M-29 -10H29V-3H4V11L24 35 18 40 0 18 -18 40 -24 35 -4 11V-3H-29Z','base'], ['M4 -3H29V-10H12ZM4 11L24 35 18 40 0 18V11Z','mid'], [circleD(0,-25,13),'base'], ['M-12 -26Q-11 -39 3 -38L-5 -18Z','light']],
    customer: [...avatar,['M7 10H40L43 37H4Z','shade'],mark('M16 15V9A7 7 0 0 1 31 9V15')],
    operator: [...avatar,mark('M-22 -15V-20A22 21 0 0 1 22 -20V-9Q22 -2 6 -2'), ['M-28 -21h10v14h-10ZM18 -21h10v14H18Z','base']],
    developer: [...avatar,['M-31 6H31L26 33H-26Z','shade'], ['M-38 33H38V39H-38Z','light'],mark('M-7 14L-14 20L-7 26M7 14L14 20L7 26M3 11L-3 29')],
    robot: planes('M-34 -21H34V31H-34Z','M-43 -8H-34V16H-43ZM34 -8H43V16H34ZM0 31L34 -21V31Z',
      circleD(0,-35,6)+'M-34 -21H34L-34 -12Z','M0 -29V-21M-10 23H10','M-26 -7H26V14H-26Z',circleD(-13,3,5)+circleD(13,3,5)),
    partner: planes('M-40 33V-12L0 -37V33Z','M0 33V-23L36 -8V33Z','M-40 -12L0 -37L36 -22L0 -10Z',
      'M-30 1H-22M-30 12H-22M-15 1H-7M-15 12H-7M10 1H26M10 12H26','M-13 22H0V33H-13Z'),
    usecase: planes('M-41 0C-41 -36 41 -36 41 0S-41 36 -41 0','M-35 14Q6 29 40 -7C50 26 -18 40 -35 14Z',
      'M-39 -8Q-26 -33 15 -25Q-24 -20 -39 -8Z','','','M-9 -13L13 0L-9 13Z'),
    approval: [...planes('M-31 -32H31V38H-31Z','M31 -32V38H-12Z','M-16 -24V-37H16V-24Z','M-20 27H20'),mark('M-16 3L-5 14L17 -8')],
    factory: planes('M-40 -5L-14 -22V-5L12 -22V-5L38 -22V34H-40Z','M12 -5L38 -22V34H12Z',
      'M-37 -11L-34 -38H-24L-22 -20ZM-40 -5L-14 -22L-14 -14Z','M-40 -5L-14 -22M-14 -5L12 -22M12 -5L38 -22','M-11 14H8V34H-11Z','M-32 1h10v8h-10ZM-6 1H4V9H-6ZM19 1H29V9H19Z'),
    pipeline: [mark('M-32 -19H0V20H32'),[circleD(-30,-19,13),'light'],[circleD(0,-19,13),'base'],[circleD(0,20,13),'mid'],[circleD(30,20,13),'base'],['M26 13L36 20L26 27Z','shine']],
    repository: [...planes('M-31 -35H32V35H-31Z','M-31 -35H-19V35H-31Z','M-20 26H32V35H-20Z','M-19 26V-35'),mark('M-5 -21V13M-5 -2Q14 -2 14 -14V-19'),[circleD(-5,-21,5)+circleD(-5,13,5)+circleD(14,-19,5),'shine']],
    build: [...planes(hex,'M0 -42L36 -21V21L0 42Z','M-36 -21L0 -42L36 -21L0 -6Z','M-36 -21L0 -6L36 -21M0 -6V42',circleD(0,0,23)),mark('M-14 14L11 -11M0 -18L18 0')],
    testbench: [...planes('M-12 -31H12V-9L36 31Q38 36 30 36H-30Q-38 36 -36 31L-12 -9Z','M-24 10Q-10 -1 0 7Q12 15 23 9L35 32H-35Z',
      'M-20 -38H20V-30H-20Z','M-24 10Q-10 -1 0 7Q12 15 23 9'),mark('M-11 18L-3 25L12 11')],
    deploy: planes('M-17 16Q-19 -18 22 -36L38 -40Q34 -2 2 19Z','M2 19L38 -40Q38 -4 13 10L9 33ZM-17 16L-32 3L-9 -7Z',
      'M-17 16Q-19 -18 38 -40L-5 17Z','M-15 20L-33 36M-7 25L-19 37M-21 14L-37 25',circleD(14,-15,9),circleD(12,-17,4)),
    release: [...planes('M-39 -32H4L41 5L6 40L-39 -5Z','M41 5L6 40L-17 17L19 -17Z','M-39 -32H4L-39 -20Z','',circleD(-23,-17,6)),mark('M-8 7L1 16L20 -3')],
    rollback: planes('M-17 -32L-42 -9L-17 14V0H6Q31 0 21 24Q17 33 0 35C51 40 56 -18 6 -18H-17Z',
      'M6 -18C56 -18 51 40 0 35Q40 26 6 -18Z','M-42 -9L-17 -32V-9Z'),
    firewall: planes('M-39 -28H39V32H-39Z','M-39 -8H39V12H-39ZM0 -28H28V-8H0ZM-28 12H0V32H-28Z',
      'M-39 -28L-29 -35H43L39 -28Z','M-39 -8H39M-39 12H39M-27 -28V-8M0 -28V-8M27 -28V-8M-13 -8V12M13 -8V12M-27 12V32M0 12V32M27 12V32'),
    router: [...planes('M-40 -7H40V12C40 36 -40 36 -40 12Z','M12 -7H40V12Q40 26 12 29Z','M-40 -7C-40 -37 40 -37 40 -7S-40 23 -40 -7','M-26 17h6m4 2h6'),
      ['M-28 -7L-18 -14V-10H-6V-4H-18V0ZM28 -7L18 -14V-10H6V-4H18V0ZM-9 -19H9L0 -10ZM-9 5H9L0 -4Z','shade']],
    switch: [...planes('M-40 -1H40V24H-40Z','M-40 -1L-24 -19H29L40 -1Z','M-40 -1H40V4H-40Z','','M-34 7H33V19H-34Z'),mark(ports)],
    balancer: [[nodes3, 'base'],[hub,'mark'],[circleD(0,-23,16),'mid'],mark('M-9 -23H9M3 -29L9 -23L3 -17')],
    subnet: [['M-40 -31H40V31H-40Z','shade'],['M-40 -31H40V31H-40Z','line'],['M-32 -18H-8V-1H-32ZM8 -18H32V-1H8Z','light'],['M-20 0V10H20V0M0 10V22','mark'],['M-10 16H10V26H-10Z','base']],
    vpc: [...planes(hex,'M0 -42L36 -21V21L0 42Z','M-36 -21L0 -42L36 -21L0 -34Z','M-29 -17L0 -34L29 -17V17L0 34L-29 17Z'),
      ['M-15 12C-28 12 -28 -6 -16 -6C-11 -23 12 -21 14 -5C28 -6 28 12 16 12Z','shine']],
    vpn: [...planes(globe[0],'M0 -33A33 33 0 0 1 0 33Z','',globe[1]),['M1 7H38V36H1Z','shade'],mark('M9 10V2A10 10 0 0 1 29 2V10M19 18V26')],
    dns: [...planes(globe[0],'M0 -33A33 33 0 0 1 0 33Z','',globe[1]),[circleD(14,10,14),'shade'],mark(circleD(14,10,14)+'M24 20L39 35')],
    cdn: [...planes(circleD(0,0,25),'M0 -25A25 25 0 0 1 0 25Z','','M0 -35L35 0L0 35L-35 0ZM-35 0H35M0 -35V35'),[circleD(0,-35,8)+circleD(0,35,8)+circleD(-35,0,8)+circleD(35,0,8),'light']],
    bucket: planes('M-35 -24H35L24 30Q0 41 -24 30Z','M10 -24H35L24 30Q11 36 0 35Z','M-35 -24C-35 -40 35 -40 35 -24S-35 -8 -35 -24','M-31 -7C-24 22 24 22 31 -7','M-25 -24C-25 -31 25 -31 25 -24S-25 -17 -25 -24'),
    cluster: [['M-41 0V-22L-20 -34L0 -22V0L-20 12Z','base'],['M0 -22L20 -34L41 -22V0L20 12L0 0Z','mid'],['M-20 12L0 0L20 12V32L0 43L-20 32Z','light'],['M-41 -22L-20 -10L0 -22L20 -10L41 -22M-20 -10V12L0 23L20 12V-10M0 23V43','line']],
    region: [[globe[0],'mid'],[globe[1],'line'],['M0 20Q-21 -4 -21 -16A21 21 0 0 1 21 -16Q21 -4 0 20','light'],[circleD(0,-16,10),'shade']]
  });
  const iconSets = {
    networking: 'firewall router switch balancer subnet vpc vpn dns cdn bucket cluster region'.split(' '),
    actors: 'actor customer operator developer robot partner usecase approval'.split(' '),
    delivery: 'factory pipeline repository build testbench deploy release rollback'.split(' '),
    architecture: 'gateway api server database cache queue container cloud network layers'.split(' '),
    operations: 'terminal monitor shield lock key browser'.split(' '),
    everyday: 'team calendar clock pin chat folder document chart'.split(' '),
    commerce: ['cart', 'card', 'mail', 'gem']
  };
  const hasFacet = k => Object.prototype.hasOwnProperty.call(FACETS, k);
  const iconSize = (n, def, max) => clamp(Math.round(+n.iconSize || def), 12, max);
  function symbol(k) {
    return E('g', { class: 'gx-facets gx-symbol-' + k }, FACETS[k].map(([d,c]) => P(d, 'gx-f-' + c)));
  }
  /* ---------- iconos en trazo: estilos ---------- */
  /* Vienen de graphx-icons.js, si está cargado, o del propio JSON (`iconData`, que escribe el
     ensamblador con los que usa). Cada uno trae contorno, detalle y silueta en una rejilla de 24;
     de ahí salen los cinco estilos. Sin `iconStyle`, un nombre propio se ve como siempre. */
  const iconStyles = ['relief', 'line', 'duotone', 'solid', 'badge'];
  const PACK = Object.create(null);
  const isPath = d => typeof d === 'string' && d.length < 6000 && /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]*$/.test(d);
  function addIcons(data) {
    Object.keys(data || {}).forEach(k => {
      const v = data[k];
      if (v && isPath(v.o) && isPath(v.i || '') && isPath(v.s || '')) PACK[k] = { o: v.o, i: v.i || '', s: v.s || '', k: v.k, box: v.box };
    });
  }
  const strokes = k => {
    if (PACK[k]) return PACK[k];
    const lib = ((typeof window !== 'undefined' ? window : globalThis).GraphX || {}).iconLib;
    return (lib && lib.get(k)) || null;
  };
  const hasIcon = k => hasFacet(k) || !!strokes(k);
  /* la parte de un polígono (`M…l…z`) que queda al lado positivo de a·x + b·y + c */
  function halfOf(d, a, b, c) {
    return d.split('M').slice(1).map(t => {
      let x = 0, y = 0; const v = (t.match(/-?(?:\d*\.)?\d+/g) || []).map(Number), pts = [];
      for (let i = 0; i + 1 < v.length; i += 2) pts.push([x += v[i], y += v[i + 1]]);
      const out = [], side = p => a * p[0] + b * p[1] + c;
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length], u = side(p), w = side(q);
        if (u >= 0) out.push(p);
        if (u >= 0 !== w >= 0) out.push([p[0] + (q[0] - p[0]) * u / (u - w), p[1] + (q[1] - p[1]) * u / (u - w)]);
      });
      return out.length > 2 ? 'M' + out.map(p => r1(p[0]) + ' ' + r1(p[1])).join('L') + 'Z' : '';
    }).join('');
  }
  const TILE = rectD(24, 24, 6);
  function styled(d, style, name) {
    const all = d.o + d.i, k = 24 / (d.box || 24);
    const at = (x, y, z, kids, cls) => E('g', { class: cls, transform: `translate(${x},${y}) scale(${z})` }, kids);
    /* los iconos propios del JSON (`icons`) van en una rejilla de 16 */
    const L = (t, cls) => k === 1 ? P(t, cls) : at(0, 0, k, [P(t, cls + ' own')]);
    let kids;
    if (style === 'line') kids = [L(all, 'gx-i-l')];
    else if (style === 'duotone') kids = [d.s ? P(d.s, 'gx-i-t') : L(all, 'gx-i-h'), L(all, 'gx-i-l')];
    else if (style === 'solid') kids = d.s ? [P(d.s, 'gx-i-f'), P(d.i, 'gx-i-k'), P(d.o, 'gx-i-l')] : [L(all, 'gx-i-l b')];
    else if (style === 'relief' && d.s) kids = [
      at(0, 1.8, 1, [P(d.s, 'gx-i-e'), P(d.o, 'gx-i-e s')]), at(0, .9, 1, [P(d.s, 'gx-i-e'), P(d.o, 'gx-i-e s')]),
      P(d.s, 'gx-i-f'), P(halfOf(d.s, 1, 1.6, -34), 'gx-i-m'), P(halfOf(d.s, -.5, -1, 15), 'gx-i-u'),
      P(d.i, 'gx-i-k'), P(d.o, 'gx-i-r')];
    else kids = [...(style === 'relief' ? [at(0, 1.6, 1, [P(TILE, 'gx-i-e')])] : []), P(TILE, 'gx-i-f'),
      P('M0 13V6A6 6 0 0 1 6 0H18A6 6 0 0 1 24 6V7Z', 'gx-i-u'), at(3.6, 3.6, .7, [...(d.s ? [P(d.s, 'gx-i-g')] : []), L(all, 'gx-i-k')])];
    return E('g', { class: `gx-facets gx-i gx-i-${style} gx-symbol-${name.replace(/[^\w-]/g, '')}` },
      [at(-43.2, style === 'relief' ? -46 : -43.2, 3.6, kids)]);
  }
  /* el dibujo de una pieza, o null si lo pinta el motor con el icono de su tipo */
  function drawing(n, name) {
    const style = iconStyles.includes(n.iconStyle) ? n.iconStyle : '';
    if (n.iconDef && style) return styled(n.iconDef, style, name);
    if (hasFacet(name) && (n.icon || style) && (!style || style === 'relief')) return symbol(name);
    const d = !n.iconOwn && strokes(name);
    if (d && (style || !d.k)) return styled(d, style || 'relief', name);
    return hasFacet(name) && n.icon ? symbol(name) : null;
  }

  /* Cada efecto ocupa el mismo marco local de 88 unidades. Los grupos giran
     alrededor del origen, sin medir cajas SVG ni actualizar puntos por frame. */
  const iconEffects = ['none', 'orbit', 'spark', 'pulse', 'sonar', 'comet', 'prism', 'signal'];
  const noAura = [];
  function aura(effect) {
    if (!effect || effect === 'none') return noAura;
    const arc = (r, cls) => E('circle', { r, class: cls });
    const star = (x,y,r,k) => E('g', {transform: `translate(${x},${y})`}, [
      P(`M0 ${-r}Q1 -1 ${r} 0Q1 1 0 ${r}Q-1 1 ${-r} 0Q-1 -1 0 ${-r}`, 'gx-glint ' + k)]);
    switch (effect) {
      case 'orbit': return [
        arc(53, 'gx-orb-bed'), arc(52, 'gx-orb-rim'),
        P('M-60 21C-52 46 72 3 60 -21S-71 -4 -60 21Z', 'gx-orb-orbit'),
        P('M-66 -30h10m-5 -5v10M53 29h8m-4 -4v8M-48 37h4m-2 -2v4', 'gx-orb-star'),
        E('g', { class: 'gx-satellite' }, [
          P('M-48 -20A52 52 0 0 1 -21 -47.6', 'gx-orb-tail'),
          E('circle', { cx: -21, cy: -47.6, r: 3, fill: 'currentColor' })
        ])
      ];
      case 'spark': return [star(-43,-30,11,'a'), star(39,-38,7,'b'), star(40,31,9,'c')];
      case 'pulse': return [arc(49,'gx-echo'),arc(49,'gx-echo late')];
      case 'sonar': return [arc(52,'gx-orb-rim'), E('g',{class:'gx-scanner'},[
        P('M0 0L-39 -35A52 52 0 0 1 0 -52Z','gx-sector'),P('M0 0V-52','gx-orb-tail'),
        E('circle',{cx:0,cy:-52,r:3,fill:'currentColor'})])];
      case 'comet': return [E('g',{transform:'rotate(-28) scale(1,.62)'},[
        E('g',{class:'gx-comet'},[P('M-54 25A60 60 0 0 1 0 -60','gx-orb-tail'),
          E('circle',{cy:-60,r:5,fill:'currentColor'}),E('circle',{cx:-14,cy:-58,r:2.5,fill:'currentColor'})])])];
      case 'prism': return [P('M0 -56L49 -28V28L0 56L-49 28V-28Z','gx-gem-ring'),
        P('M-49 -28L49 28M0 -56V56M49 -28L-49 28','gx-prism-axis')];
      case 'signal': return [0,1,2].map((i) => {
        const x = 40 + i * 8, y = 10 + i * 6;
        return P(`M${x} -${y}q${y*.7} ${y} 0 ${2*y} M-${x} -${y}q-${y*.7} ${y} 0 ${2*y}`, 'gx-signal s' + i);
      });
      default: return [];
    }
  }

  /* Las cajas heredan el acento de la pieza. Un plano inferior y detalles
     por encima de la cara dejan los textos y los controles en primer plano. */
  const finishes = ['flat', '3d', 'sunken', 'handwritten', 'wireframe', 'glass', 'circuit'];
  function finishLayers(f, w, h) {
    const back = [], front = [];
    const rim = (d, c) => front.push(P(d, 'gx-detail gx-' + c));
    if (f === '3d') {
      back.push(P(rectD(w,h,10,4,6), 'gx-plinth'));
      rim(`M5 ${h-5}Q6 ${h-2} 12 ${h-2}H${w-10}Q${w-2} ${h-2} ${w-2} ${h-11}V10`, 'bevel-dark');
      rim(`M3 ${h-10}V11Q3 3 11 3H${w-10}`, 'bevel-light');
    } else if (f === 'sunken') {
      rim(`M3 ${h-11}V11Q3 3 11 3H${w-9}`, 'recess');
      rim(`M9 ${h-2}H${w-10}Q${w-2} ${h-2} ${w-2} ${h-10}V9`, 'bevel-light');
    } else if (f === 'handwritten') {
      rim(`M1 4Q${w*.3} -2 ${w-1} 2Q${w-3} ${h*.5} ${w+1} ${h-2}Q${w*.65} ${h+2} 2 ${h-1}Q-2 ${h*.3} 2 1L${w*.65} 0M${w-43} ${h-6}l32 -2 -23 4`, 'pen');
      front.push(P(`M${w/2-18} -4l36 2 -3 10 -36 -3Z`, 'gx-tape'));
    } else if (f === 'wireframe') {
      rim(`M1 0H${w-1}V${h}H1ZM1 9H${w-1}M6 4h3m4 0h3m4 0h3`, 'draft');
      rim(`M3 10L${w-3} ${h-2}M3 ${h-2}L${w-3} 10`, 'construction');
    } else if (f === 'glass') {
      front.push(P(`M3 10Q3 3 11 3H${w*.74}L${w*.45} ${h*.51}L3 ${h*.7}Z`, 'gx-glaze'));
      rim(`M3 ${h*.45}V11Q3 3 11 3H${w*.67}M${w*.83} ${h-3}H${w-11}Q${w-3} ${h-3} ${w-3} ${h-10}`, 'bevel-light');
    } else if (f === 'circuit') {
      rim(`M0 19V9L9 0H${w*.32}l5 5h16M${w} ${h-19}v10l-9 9H${w*.68}l-5 -5h-16`, 'draft');
      front.push(P(circleD(w*.32+21,5,2.4)+circleD(w*.68-21,h-5,2.4), 'gx-pad'));
    }
    return { back, front };
  }
  const finishOf = n => n.finish && n.finish !== 'flat' && finishes.includes(n.finish) ? n.finish : '';

  function iconAt(n, cx, cy, size, bare) {
    const effect = aura(n.iconEffect), name = n.icon || n.kind || 'other', art = drawing(n, name);
    if (!effect.length && !art) return E('glyph', { kind: name, x: cx - size/2, y: cy - size/2, size, bare: bare || !!n.icon });
    const body = art || E('glyph', {kind: n.icon || n.kind, x:-36, y:-36, size:72, bare:true});
    const scale = size / (effect.length ? 112 : 88);
    return E('g', { class: 'gx-inset', transform: `translate(${cx},${cy}) scale(${scale})` }, [...effect, body]);
  }

  const emblemSize = n => clamp(iconSize(n, 64, 120), 24, 120);
  SHAPES.emblem = {
    family: 'tile',
    measure(n, ctx) {
      const size = emblemSize(n);
      return { w: Math.ceil(Math.max(size * 1.6, Math.min(208, tw(ctx, n.label || '', 14, 600) + 24))), h: Math.ceil(size * 1.38) + 36 };
    },
    render(n, w, h, ctx) {
      const size = Math.min(emblemSize(n), w / 1.6, Math.max(12, (h - 36) / 1.38));
      const icon = n.icon || (hasFacet(n.kind) || (n.iconStyle && strokes(n.kind)) ? n.kind : 'gem');
      const seal = E('g', { transform: `translate(${w / 2},${(h - 36) / 2}) scale(${size / 88})`, class: 'gx-seal' }, [
        ...aura(n.iconEffect || 'orbit'),
        drawing(n.icon ? n : Object.assign({}, n, { icon }), icon) || E('glyph', { kind: icon, x: -35, y: -35, size: 70, bare: true })
      ]);
      const title = fit(ctx, n.label, w - 22, 14, 600);
      return { children: [P(rectD(w, h, 14), 'gx-card ghost'), seal,
        T(w / 2, h - 17, title, 'gx-t gx-seal-label')], chrome: { x: w - 8, y: h - 8 } };
    }
  };

  /* ¿Se alcanza la meta? Sólo se afirma si `good` dice hacia qué lado está lo bueno: sin él, 1,8 s frente a 1,5 s no es ni éxito ni fallo. */
  const goalMet = n => !!n.good && Number.isFinite(n.value) && Number.isFinite(n.target) && (n.good === 'down' || n.good === 'low' ? n.value <= n.target : n.value >= n.target);
  /* extremo de una escala: con su unidad si cabe */
  const edge = (ctx, v, unit, max) => { const u = fmtNum(v, { lang: ctx.lang, unit: wordUnit(unit) ? '' : unit }); return tw(ctx, u, 10, 400, true) <= max ? u : fmtNum(v, { lang: ctx.lang }); };
  /* Un único arco graduado. Los datos animan su longitud y dos rotaciones. */
  SHAPES.dial = {
    family: 'chart',
    measure: () => ({ w: 268, h: 158 }),
    render(n, w, h, ctx) {
      const lo = Number.isFinite(n.min) ? n.min : 0;
      const hi = Number.isFinite(n.max) && n.max > lo ? n.max : Math.max(100, lo + 1);
      const frac = v => clamp((v - lo) / (hi - lo), 0, 1);
      const opts = { lang: ctx.lang, dec: n.decimals, unit: n.unit };
      const target = Number.isFinite(n.target) ? (ctx.lang === 'en' ? 'Target ' : 'Meta ') + fmtNum(n.target, opts) : '';
      const val = numText(0, 7, n.value, n, ctx, 'gx-kpi-v', 'middle');
      const ariaLabel = [n.label, val.text, target].filter(Boolean).join(' — ');
      if (tw(ctx, val.text, 27, 700) > 84) {
        val.attrs.class += ' gx-dial-small';
        val.text = fit(ctx, val.text, 85, 16, 700);
        delete val.attrs['data-num'];
      }
      const arc = 'M-42.43 42.43A60 60 0 1 1 42.43 42.43';
      const pointer = (v, key) => ({ transform: `rotate(${r1(frac(v) * 270 - 135)})`, 'data-m': key });
      const face = [P(arc, 'gx-dial-base'), P(arc, 'gx-dial-ticks', { transform: 'scale(.85)' })];
      if (Number.isFinite(n.value)) {
        const f = r3(frac(n.value));
        face.push(P(arc, 'gx-dial-arc', { 'stroke-dasharray': r1(f * 90 * Math.PI) + ' 300', 'data-m': 'arc' }),
          E('g', pointer(n.value, 'tip'), [E('circle', { cy: -60, r: 4, class: 'gx-dial-tip' })]));
      }
      if (target) face.push(P('M-4 -73L0 -66L4 -73Z', 'gx-g-nd', pointer(n.target, 'goal')));
      face.push(val, T(0, 25, fit(ctx, target, 98, 11, 600), 'gx-dial-meta'));
      const near = i => Number.isFinite(n.target) && Math.abs(frac(n.target) - i) < .09;
      [lo, hi].forEach((v, i) => { if (!near(i)) face.push(T(i ? 56 : -56, 44, edge(ctx, v, n.unit, 59), 'gx-g-mm', i ? 'start' : 'end')); });
      if (goalMet(n)) face.push(T(0, 41, '✓', 'gx-goal ok'));
      return { children: [P(rectD(w, h, 14), 'gx-card'),
        T(w / 2, 24, fit(ctx, n.label, w - 26, 12, 600), 'gx-kpi-l'),
        E('g', { transform: `translate(${w / 2},102)` }, face)], ariaLabel };
    }
  };
  /* Objetivo y valor comparten la escala. Solo se acota la geometría, nunca la cifra. */
  SHAPES.bullet = {
    family: 'chart',
    measure: () => ({ w: 268, h: 116 }),
    render(n, w, h, ctx) {
      const lo = Number.isFinite(n.min) ? n.min : 0;
      const hi = Number.isFinite(n.max) && n.max > lo ? n.max : Math.max(100, lo + 1);
      const span = w - 32, pos = v => r1(span * clamp((v - lo) / (hi - lo), 0, 1));
      const opts = { unit: n.unit, dec: n.decimals, lang: ctx.lang };
      const value = numText(16, 57, n.value, n, ctx, 'gx-kpi-v gx-g-val', 'start');
      const target = Number.isFinite(n.target) ? (ctx.lang === 'en' ? 'Target ' : 'Meta ') + fmtNum(n.target, opts) : '';
      const ariaLabel = [n.label, Number.isFinite(n.value) ? value.text : noData(ctx), target].filter(Boolean).join(' — ');
      const room = target ? span / 2 : span;
      if (tw(ctx, value.text, 22, 700) > room) {
        value.text = fit(ctx, value.text, room, 22, 700);
        delete value.attrs['data-num'];
      }
      const kids = [P(rectD(w, h, 12), 'gx-card'), T(16, 25, fit(ctx, n.label, span, 12, 600), 'gx-kpi-l', 'start'), value,
        E('rect', { x: 16, y: 71, rx: 5, width: span, height: 10, class: 'gx-dtrack' }),
        E('rect', { x: 16, y: 71, rx: 5, width: Number.isFinite(n.value) ? pos(n.value) : 0, height: 10, class: 'gx-accent-fill', 'data-m': 'bar' })];
      if (target) {
        kids.push(T(w - 16, 56, fit(ctx, (goalMet(n) ? '✓ ' : '') + target, span / 2 - 6, 12, 600), 'gx-kpi-l' + (goalMet(n) ? ' gx-goal ok' : ''), 'end'),
          E('rect', { x: 15 + pos(n.target), y: 66, width: 2, height: 20, rx: 1, class: 'gx-g-nd', 'data-m': 'goal' }));
      }
      [lo, hi].forEach((v, i) => kids.push(T(i ? w - 16 : 16, 101, fit(ctx, edge(ctx, v, n.unit, span / 2), span / 2, 10, 400, true), 'gx-g-mm', i ? 'end' : 'start')));
      return { children: kids, ariaLabel };
    }
  };
  /* Comparación con signo. Coste y tamaño acotados incluso en actualizaciones en vivo. */
  SHAPES.diverging = {
    family: 'chart',
    measure: () => ({ w: 268, h: 158 }),
    render(n, w, h, ctx) {
      const all = Array.isArray(n.parts) ? n.parts : [], rows = all.slice(0, 5), more = all.length - rows.length;
      const peak = Math.max(...rows.map(p => p && Number.isFinite(p.value) ? Math.abs(p.value) : 0), 0) || 1;
      const kids = [P(rectD(w, h, 12), 'gx-card'), T(16, 25, fit(ctx, n.label, w - (more ? 88 : 32), 12, 600), 'gx-kpi-l', 'start')];
      const aria = n.label ? [n.label] : [], zero = w - 124;
      if (!rows.length) {
        const empty = ctx.lang === 'en' ? 'No data' : 'Sin datos';
        kids.push(T(w / 2, 91, empty, 'gx-kpi-l')); aria.push(empty);
      }
      rows.forEach((part, i) => {
        const p = part || {}, v = Number.isFinite(p.value) ? p.value : 0, color = safeColor(p.color);
        const y = r1(91 + (i - (rows.length - 1) / 2) * (rows.length < 5 ? 26 : 22));
        const len = r1(v / peak * 49), label = p.label || '—';
        const val = (v > 0 ? '+' : '') + fmtNum(p.value, { lang: ctx.lang, unit: n.unit, dec: n.decimals });
        aria.push(label + ' ' + val);
        kids.push(T(16, y + 4, fit(ctx, label, zero - 72, 12, 400), 'gx-nt', 'start'),
          E('rect', { x: zero + Math.min(0, len), y: y - 5, width: Math.abs(len), height: 10, rx: 3,
            class: v < 0 ? 'gx-neg-fill' : 'gx-accent-fill', style: color ? 'fill:' + color : undefined, 'data-m': 'bar' + i }),
          T(w - 16, y + 4, fit(ctx, val, 53, 12, 600), 'gx-kpi-l', 'end'));
      });
      if (rows.length) kids.push(P(`M${zero},38V${h - 14}`, 'gx-shl'));
      if (more) { kids.push(T(w - 16, 25, '+' + more, 'gx-kpi-l', 'end')); aria.push('+' + more); }
      return { children: kids, ariaLabel: aria.join(' — ') };
    }
  };
  /* Una cifra con su variación (▲ 12 %) y, si trae `spark`, la serie debajo. La cifra manda: una unidad larga
     va al lado en pequeño o, si no cabe, a la línea de abajo; la variación nunca se le echa encima. */
  SHAPES.kpi = {
    family: 'chart',
    measure: n => ({ w: 212, h: nums(n.spark).length > 1 ? 122 : 90 }),
    render(n, w, h, ctx) {
      const sp = nums(n.spark), v = typeof n.value === 'number' ? n.value : (sp.length ? sp[sp.length - 1] : null);
      const icon = !!n.icon || !!n.iconEffect || (!!n.kind && n.kind !== 'other'), word = v != null && wordUnit(n.unit);
      const kids = [P(rectD(w, h, 12), 'gx-card')];
      if (icon) kids.push(iconAt(n, w - 26, 24, iconSize(n, 24, 32)));
      kids.push(T(16, 28, fit(ctx, n.label, w - (icon ? 62 : 32), 12, 600), 'gx-kpi-l', 'start'));
      const d = v != null && typeof n.change === 'number' && isFinite(n.change) ? fmtDelta(n.change, ctx.lang) : null, dw = d ? tw(ctx, d.text, 12, 700) + 12 : 0;
      const num = fitNum(numText(16, 64, v, n, ctx, 'gx-kpi-v', 'start', word ? '' : null), ctx, w - 30 - dw, [27, 23, 19]);
      kids.push(num);
      const full = fmtNum(v, { unit: n.unit, dec: n.decimals, lang: ctx.lang }), size = parseFloat((num.attrs.style || '').slice(10)) || 27;
      const ux = 23 + tw(ctx, num.text, size, 700), side = word && ux + tw(ctx, n.unit, 12, 500) <= w - 16 - dw;
      if (side) kids.push(T(ux, 64, n.unit, 'gx-kpi-u', 'start', { 'data-m': 'u' }));
      if (d) kids.push(T(w - 14, 64, d.text, 'gx-kpi-c' + deltaTone(d, n.good), 'end', { 'data-m': 'c' }));
      const sub = [word && !side ? n.unit : '', n.subtitle || '', n.changeLabel || ''].filter(Boolean).join(' · ') || (v == null ? noData(ctx) : '');
      if (sub) kids.push(T(16, 82, fit(ctx, sub, w - 32, 11, 400, true), 'gx-st', 'start'));
      if (sp.length > 1) {
        const pts = sparkPts(sp, 14, w - 14, h - 34, h - 12), d = sparkD(pts), last = pts[pts.length - 1];
        kids.push(P(`${d}L${w - 14},${h - 6}L14,${h - 6}Z`, 'gx-sp-a', { 'data-m': 'sa' }), P(d, 'gx-sp-l', { 'data-m': 'sl' }),
          E('circle', { class: 'gx-sp-d', cx: r1(last[0]), cy: r1(last[1]), r: 3.2, 'data-m': 'sd' }));
      }
      return { children: kids, chrome: sp.length > 1 ? { x: w - (icon ? 44 : 14), y: 24 } : { x: w - 8, y: h - 10 },
        ariaLabel: [n.label, v == null ? noData(ctx) : full, d && d.text + (n.changeLabel ? ' ' + n.changeLabel : ''), n.subtitle].filter(Boolean).join(' — ') };
    }
  };
  /* Un indicador sobre un rango (`min`–`max`, por defecto 0–100). `thresholds: [aviso, crítico]` lo colorea y dibuja
     sus tramos en un arco exterior (`good: "high"` si lo bueno es lo alto). Sin valor, ni aguja ni arco. */
  SHAPES.gauge = {
    family: 'chart',
    measure: () => ({ w: 188, h: 146 }),
    render(n, w, h, ctx) {
      const lo = typeof n.min === 'number' ? n.min : 0, hi = typeof n.max === 'number' ? n.max : 100;
      const has = typeof n.value === 'number' && isFinite(n.value), v = has ? n.value : lo, F = x => clamp((x - lo) / ((hi - lo) || 1), 0, 1), f = F(v);
      const cx = w / 2, cy = 97 + Math.max(0, (h - 146) / 2), r = 56, arc = `M${cx - r},${cy}A${r},${r} 0 0 1 ${cx + r},${cy}`;
      const th = nums(n.thresholds), lvl = has ? levelOf(v, th, n.good) : '';
      const kids = [P(rectD(w, h, 12), 'gx-card'), T(cx, 24, fit(ctx, n.label, w - 24, 12, 600), 'gx-kpi-l'),
        P(arc, 'gx-g-tr', { pathLength: 1 })];
      if (th.length === 2) {
        const R = r + 10, at = q => { const a = Math.PI * (1 - q); return `${r1(cx + R * Math.cos(a))},${r1(cy - R * Math.sin(a))}`; };
        const cut = th.slice().sort((a, b) => a - b).map(F), tones = n.good === 'high' ? ['crit', 'warn', 'ok'] : ['ok', 'warn', 'crit'];
        [[0, cut[0]], [cut[0], cut[1]], [cut[1], 1]].forEach(([a, b], i) => { if (b - a > .02) kids.push(P(`M${at(a + (a ? .008 : 0))}A${R},${R} 0 0 1 ${at(b - (b < 1 ? .008 : 0))}`, 'gx-g-z l-' + tones[i])); });
      }
      if (has) kids.push(
        P(arc, 'gx-g-v' + (lvl ? ' l-' + lvl : ''), { pathLength: 1, 'data-m': 'ga', style: `stroke-dasharray:${r3(f)} 2` + (f ? '' : ';opacity:0') }),
        E('g', { class: 'gx-g-n', transform: `rotate(${r1(-90 + 180 * f)},${cx},${cy})`, 'data-m': 'gn' }, [P(`M${cx - 3},${cy}L${cx},${cy - r + 15}L${cx + 3},${cy}Z`, 'gx-g-nd')]),
        P(circleD(cx, cy, 5.5), 'gx-g-hub'));
      const mm = x => edge(ctx, x, n.unit, 44);
      const word = has && wordUnit(n.unit), num = has ? fitNum(numText(cx, cy + 38, v, n, ctx, 'gx-kpi-v gx-g-val' + (lvl ? ' l-' + lvl : ''), 'middle', word ? '' : null), ctx, w - 24, [22, 18, 15]) : T(cx, cy + 36, noData(ctx), 'gx-kpi-l');
      kids.push(T(cx - r, cy + 17, mm(lo), 'gx-g-mm'), T(cx + r, cy + 17, mm(hi), 'gx-g-mm'), num);
      if (word) {
        const nw = tw(ctx, num.text, 22, 700), uw = tw(ctx, n.unit, 11, 500), x0 = cx - (nw + 5 + uw) / 2;
        if (nw + uw + 5 <= w - 24) { num.attrs.x = r1(x0 + nw / 2); kids.push(T(x0 + nw + 5, cy + 38, n.unit, 'gx-kpi-u', 'start', { 'data-m': 'u' })); }
        else kids.push(T(cx, cy + 17, fit(ctx, n.unit, 2 * r - 50, 10, 500), 'gx-dn-u'));
      }
      return { children: kids, chrome: { x: w - 8, y: h - 10 }, ariaLabel: [n.label, has ? fmtNum(v, { unit: n.unit, dec: n.decimals, lang: ctx.lang }) : noData(ctx), LEVEL[ctx.lang === 'en' ? 'en' : 'es'][lvl], `${mm(lo)}–${mm(hi)}`].filter(Boolean).join(' — ') };
    }
  };
  /* un reparto: `parts: [{ label, value, color? }]`, el total en el centro y la leyenda al lado */
  SHAPES.donut = {
    family: 'chart',
    measure(n) { const k = Math.min((Array.isArray(n.parts) ? n.parts.length : 0), 5); return { w: 248, h: Math.max(132, 58 + k * 19) }; },
    render(n, w, h, ctx) {
      let parts = (Array.isArray(n.parts) ? n.parts : []).filter(p => p && typeof p.value === 'number' && p.value > 0);
      if (parts.length > 5) parts = parts.slice(0, 4).concat({ label: ctx.lang === 'en' ? 'Other' : 'Otros', value: parts.slice(4).reduce((a, p) => a + p.value, 0) });
      const share = f => (f > 0 && f < .005 ? '<1%' : f < 1 && f > .995 ? '>99%' : fmtNum(f * 100, { unit: '%', dec: 0, lang: ctx.lang }));
      const total = parts.reduce((a, p) => a + p.value, 0), cx = 66, cy = h / 2 + 12, r = 40;
      const ring = `M${cx},${cy - r}A${r},${r} 0 1 1 ${cx},${cy + r}A${r},${r} 0 1 1 ${cx},${cy - r}`;
      const kids = [P(rectD(w, h, 12), 'gx-card'), T(16, 26, fit(ctx, n.label, w - 32, 12, 600), 'gx-kpi-l', 'start'), P(ring, 'gx-dn-tr')];
      let acc = 0;
      const y0 = cy - (parts.length - 1) * 9.5;
      parts.forEach((p, i) => {
        const f = total ? p.value / total : 0, col = safeColor(p.color), y = y0 + i * 19;
        kids.push(P(ring, 'gx-dn-s c' + (i % 8), { pathLength: 1, 'data-m': 'seg' + i, style: `stroke-dasharray:${r3(Math.max(f - .008, .001))} 2;stroke-dashoffset:${r3(-acc)}` + (col ? `;stroke:${col}` : '') }));
        kids.push(P(circleD(128, y - 4, 4.5), 'gx-dn-dot c' + (i % 8), col ? { style: `fill:${col}` } : null),
          T(139, y, fit(ctx, p.label, w - 196, 11.5, 500), 'gx-dn-lt', 'start'),
          T(w - 14, y, share(f), 'gx-dn-pc', 'end', { 'data-m': 'pc' + i }));
        acc += f;
      });
      /* el total en el hueco; la unidad, debajo y pequeña (no cabe al lado) */
      const ariaLabel = [n.label].concat(total ? [fmtNum(total, { unit: n.unit, lang: ctx.lang })].concat(parts.map(p => p.label + ' ' + share(p.value / total))) : noData(ctx)).filter(Boolean).join(' — ');
      if (!total) { kids.push(T(cx + 62, cy + 4, noData(ctx), 'gx-kpi-l', 'start')); return { children: kids, chrome: { x: w - 8, y: h - 10 }, ariaLabel }; }
      kids.push(T(cx, cy + (n.unit ? 2 : 6), fmtNum(total, { lang: ctx.lang }), 'gx-dn-t', 'middle', { 'data-m': 'v', 'data-num': total, 'data-unit': '', 'data-dec': '' }));
      if (n.unit) kids.push(T(cx, cy + 16, fit(ctx, n.unit, 52, 9.5, 500, true), 'gx-dn-u'));
      return { children: kids, chrome: { x: w - 8, y: h - 10 }, ariaLabel };
    }
  };

  /* ---------- API ---------- */
  const names = Object.keys(SHAPES), families = names.reduce((o, k) => (o[k] = SHAPES[k].family, o), {});
  /* formas de otros módulos (graphx-panels.js): el motor y React las usan como las de aquí */
  function register(name, def) { if (!SHAPES[name]) names.push(name); SHAPES[name] = def; families[name] = def.family; }
  function measure(n, ctx) { const sh = SHAPES[n.shape]; return sh ? sh.measure(n, ctx || {}) : null; }
  function render(n, w, h, ctx, lay) {
    const sh = SHAPES[n.shape]; if (!sh) return null;
    ctx = ctx || {}; lay = lay || sh.measure(n, ctx);
    const out = sh.render(n, w, h, ctx, lay);
    const f = finishOf(n);
    if (f && ['rect', 'rounded', 'text', 'callout', 'quote', 'note'].includes(n.shape)) {
      const { back, front } = finishLayers(f, w, h);
      const face = out.children[0];
      face.attrs.class = 'gx-card gx-surface';
      face.attrs.d = rectD(w,h, f === 'wireframe' || f === 'handwritten' ? 2 : 10);
      if (n.shape === 'note') out.children.splice(1,1);
      out.children.splice(1,0,...front);
      out.children.unshift(...back);
    }
    return { family: sh.family, children: out.children, chrome: out.chrome, ariaLabel: out.ariaLabel };
  }
  /* alto de la cabecera de una forma con tarjeta de detalle (ahí se anclan las líneas del árbol) */
  const headOf = (n, lay) => (lay && lay.head) || (lay && lay.h) || 0;
  /* Casco de una forma: dónde deben acabar las aristas. ELK las lleva hasta la caja; el motor las
     recorta contra esto para que toquen el rombo, el círculo o el punto, no el aire de alrededor.
     Las formas rectangulares no lo necesitan (su caja es su contorno). */
  const ell = (cx, cy, rx, ry) => ({ ellipse: [cx, cy, rx, ry] });
  const HULLS = {
    /* La caja incluye la etiqueta inferior. Una conexión vertical sale por debajo de ella. */
    emblem: (w, h) => {
      const r = Math.min(w / 2, (h - 36) * .56), x = w / 2;
      return { poly: [[x - r, r], [x, 0], [x + r, r], [x + r, h - 4], [x - r, h - 4]] };
    },
    circle: (w, h) => ell(w / 2, h / 2, w / 2, h / 2), dcircle: (w, h) => ell(w / 2, h / 2, w / 2, h / 2),
    cloud: (w, h) => ell(w / 2, h / 2, w / 2 - 5, h / 2 - 4), bang: (w, h) => ell(w / 2, h / 2, w * .43, h * .43),
    start: (w, h) => ell(w / 2, h / 2, 9, 9), end: (w, h) => ell(w / 2, h / 2, 12, 12), junction: (w, h) => ell(w / 2, h / 2, 5.5, 5.5),
    commit: (w, h) => ell(w / 2, h / 2, 10, 10), 'commit-merge': (w, h) => ell(w / 2, h / 2, 12, 12), 'commit-highlight': (w, h) => ({ poly: [[w / 2 - 10, h / 2 - 10], [w / 2 + 10, h / 2 - 10], [w / 2 + 10, h / 2 + 10], [w / 2 - 10, h / 2 + 10]] }), 'commit-reverse': (w, h) => ell(w / 2, h / 2, 10, 10),
    tile: w => ({ poly: [[w / 2 - 30, 4], [w / 2 + 30, 4], [w / 2 + 30, 64], [w / 2 - 30, 64]] }),
    hourglass: (w, h) => ({ poly: [[w / 2 - 1, h / 2 - 1], [w / 2 + 1, h / 2 - 1], [w / 2 + 1, h / 2 + 1], [w / 2 - 1, h / 2 + 1]] }),
    actor: w => ({ poly: [[w / 2 - 19, 3], [w / 2 + 19, 3], [w / 2 + 19, 70], [w / 2 - 19, 70]] }),
    usecase: (w, h) => ell(w / 2, h / 2, w / 2, h / 2),
    interface: w => ell(w / 2, 14, 10, 10), boundary: w => ell(w / 2 - 5, 17, 19, 13), control: w => ell(w / 2, 17, 13, 13), entity: w => ell(w / 2, 17, 13, 13),
    'flow-final': (w, h) => ell(w / 2, h / 2, 12, 12), history: (w, h) => ell(w / 2, h / 2, 13, 13), 'history-deep': (w, h) => ell(w / 2, h / 2, 13, 13),
    /* la pila entera: la hoja de delante y el canto de la de detrás */
    collections: (w, h) => ({ poly: [[0, 6], [6, 6], [6, 0], [w, 0], [w, h - 6], [w - 6, h - 6], [w - 6, h], [0, h]] })
  };
  Object.keys(PTS).forEach(k => { if (!HULLS[k]) HULLS[k] = (w, h) => ({ poly: PTS[k](w, h) }); });
  function hull(n, w, h) { const f = HULLS[n && n.shape]; return f ? f(w, h) : null; }
  /* primer corte de la recta que va de `a` a `b` (y más allá) con el casco, en coordenadas del casco */
  function inHull(hl, p) {
    if (hl.ellipse) { const [cx, cy, rx, ry] = hl.ellipse; return ((p.x - cx) / rx) ** 2 + ((p.y - cy) / ry) ** 2 < 1; }
    let c = false; const q = hl.poly;
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > p.y) !== (q[j][1] > p.y) && p.x < (q[j][0] - q[i][0]) * (p.y - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c;
    return c;
  }
  function hit(hl, a, b) {
    /* desde dentro no hay «primera entrada»: se deja el punto como está */
    if (inHull(hl, a)) return null;
    const dx = b.x - a.x, dy = b.y - a.y; let best = Infinity;
    if (hl.ellipse) {
      const [cx, cy, rx, ry] = hl.ellipse, ox = (a.x - cx) / rx, oy = (a.y - cy) / ry, ex = dx / rx, ey = dy / ry;
      const A = ex * ex + ey * ey, B = 2 * (ox * ex + oy * ey), Cc = ox * ox + oy * oy - 1, D = B * B - 4 * A * Cc;
      if (A > 0 && D >= 0 && Cc > 0) { const t = (-B - Math.sqrt(D)) / (2 * A); if (t > 1e-6) best = t; }
    } else if (hl.poly) {
      const pts = hl.poly;
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length], sx = x2 - x1, sy = y2 - y1, den = dx * sy - dy * sx;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((x1 - a.x) * sy - (y1 - a.y) * sx) / den, u = ((x1 - a.x) * dy - (y1 - a.y) * dx) / den;
        if (t > 1e-6 && u >= -1e-6 && u <= 1 + 1e-6 && t < best) best = t;
      }
    }
    return best === Infinity ? null : { x: a.x + dx * best, y: a.y + dy * best };
  }

  /* contorno solo (lo usa el motor para las copias apiladas de una pieza con hijos plegados) */
  function outlineOf(tree) { const c = tree.children.find(k => /\bgx-card\b/.test(k.attrs.class || '') && !/\bgx-stk\b/.test(k.attrs.class)); return c && c.tag === 'path' ? c.attrs.d : null; }

  /* ---------- marcadores de arista ---------- */
  /* Puntas para los dos extremos de una arista, en una caja de 20×20 que apunta a la derecha
     (x=20 es el extremo). `solid` se rellena con el color de la línea; `hollow`, con el lienzo;
     `line`, solo trazo (patas de gallo de ER). */
  const MARKERS = {
    arrow: { d: 'M2,4 L20,10 L2,16 z', fill: 'solid', w: 20 },
    triangle: { d: 'M1,2 L19,10 L1,18 z', fill: 'hollow', w: 20 },
    diamond: { d: 'M1,10 L10,4 L19,10 L10,16 z', fill: 'solid', w: 20 },
    odiamond: { d: 'M1,10 L10,4 L19,10 L10,16 z', fill: 'hollow', w: 20 },
    circle: { d: 'M5,10 a5,5 0 1 0 10,0 a5,5 0 1 0 -10,0', fill: 'hollow', w: 16 },
    cross: { d: 'M6,5 L16,15 M16,5 L6,15', fill: 'line', w: 18 },
    one: { d: 'M13,3 V17 M17,3 V17 M0,10 H20', fill: 'line', w: 20 },
    'zero-one': { d: 'M16,3 V17 M3,10 a4,4 0 1 0 8,0 a4,4 0 1 0 -8,0 M11,10 H20', fill: 'line-hollow', w: 20 },
    'one-many': { d: 'M9,3 V17 M11,10 L20,3 M11,10 L20,17 M0,10 H20', fill: 'line', w: 20 },
    'zero-many': { d: 'M1,10 a4,4 0 1 0 8,0 a4,4 0 1 0 -8,0 M9,10 L20,3 M9,10 L20,17 M9,10 H20', fill: 'line-hollow', w: 20 },
    lollipop: { d: 'M4,10 a6,6 0 1 0 12,0 a6,6 0 1 0 -12,0', fill: 'hollow', w: 16 },
    open: { d: 'M4,4 L19,10 L4,16', fill: 'line', w: 20 },
    /* interfaz requerida (el «enchufe» de UML): medio círculo abierto hacia el extremo */
    socket: { d: 'M19,3 A7,7 0 0 0 19,17 M0,10 H12', fill: 'line', w: 20 },
    /* contención (el aspa en un círculo): lo que cuelga pertenece a quien lleva la marca */
    contain: { d: 'M6,10 a7,7 0 1 0 14,0 a7,7 0 1 0 -14,0 M13,3 V17 M6,10 H20 M0,10 H6', fill: 'line-hollow', w: 20 },
    /* cuadrado relleno en el extremo (PlantUML `#--`) */
    square: { d: 'M8,4.5 H19 V15.5 H8 z', fill: 'solid', w: 20 },
    /* pata de gallo sin la barra (PlantUML `}--`): «muchos», sin decir si puede ser cero */
    many: { d: 'M10,10 L20,3 M10,10 L20,17 M0,10 H20', fill: 'line', w: 20 },
    /* media punta (PlantUML `-\` y `-/`): solo la barba de arriba o la de abajo, vista en el sentido del mensaje */
    'half-top': { d: 'M2,3 L20,10 L2,10 z', fill: 'solid', w: 20 },
    'half-bottom': { d: 'M2,10 L20,10 L2,17 z', fill: 'solid', w: 20 }
  };

  /* `kit`: las primitivas de dibujo, para los módulos que registran formas propias (graphx-panels.js) */
  const kit = { E, P, T, tw, fit, clamp, r1, rectD, nums, sparkPts, sparkD, fitNum, safeColor, noData, LEVEL };
  return { kit, has: n => !!SHAPES[n], names, register, iconSets, iconEffects, iconStyles, addIcons, hasIcon, finishes, finishOf, finishLayers, hasFacet, iconAt, iconSize, stereotype: guil, stereoNative: k => !!(SHAPES[k] && SHAPES[k].stereo), measure, render, outlineOf, headOf, safeColor, hull, hit, markers: MARKERS, wrap, fit, estW, fmt: fmtNum, fmtDelta, deltaTone, levelOf, wordUnit, sparkPts, sparkD, families };
});
