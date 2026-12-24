/* GraphX · paneles de datos: gráficos como piezas del diagrama y como bloques del panel lateral.
 *
 * Cada panel es una forma más de graphx-shapes (se registra al cargar este módulo), así que vale en
 * cualquier layout, se conecta con flechas y se exporta como SVG. Además trae el layout `dashboard`.
 *
 *   GraphX.panels.names                        → formas que añade
 *   GraphX.panels.block(bloque, { lang })      → HTML de un panel suelto (bloques del panel lateral)
 *   GraphX.panels.text(nodo, { lang, w })      → líneas de texto para un terminal
 *   GraphX.panels.table(nodo, { lang })        → { cols, rows }: los mismos datos en tabla
 *   GraphX.panels.attach(host, A)              → interacción y datos en vivo (lo llama el motor)
 *
 * En reposo todo se lee sin interacción: los valores van dibujados y el cursor solo añade detalle.
 * Las series se resumen por píxel (mínimo y máximo de cada columna) antes de dibujarse.             */
(function (root, factory) {
  const cjs = typeof module === 'object' && module.exports, G = root.GraphX || {};
  const api = factory(cjs ? require('./graphx-shapes.js') : G.shapes, cjs ? require('./graphx-layouts.js') : G.layouts);
  if (cjs) module.exports = api;
  else root.GraphX = Object.assign(root.GraphX || {}, { panels: api });
})(typeof window !== 'undefined' ? window : globalThis, function (SHP, LAY) {
  'use strict';
  const { E, P, T, tw, fit, clamp, r1, rectD, sparkPts, sparkD, safeColor, noData, LEVEL } = SHP.kit;
  const { fmt, fmtDelta, deltaTone, levelOf, wordUnit } = SHP;

  /* ---------- textos, fechas y escalas ---------- */
  const DAY = 864e5, HOUR = 36e5, MIN = 6e4;
  const I18N = {
    es: { months: 'ene feb mar abr may jun jul ago sep oct nov dic'.split(' '), wd: ['L', 'M', 'X', 'J', 'V', 'S', 'D'], data: 'Ver datos', rows: 'filas', colsN: 'columnas', of: 'de', last: 'último', min: 'mín', max: 'máx', avg: 'media', target: 'Meta', less: 'Menos', more: 'Más',
      left: 'Queda', used: 'gastado', budget: 'presupuesto de error', objective: 'objetivo', burn: 'consumo', over: 'Agotado', samples: 'muestras', earlier: 'anteriores', drop: 'se pierde', total: 'total', peak: 'máximo', time: 'Hora', value: 'Valor', name: 'Nombre', state: 'Estado', from: 'Desde', to: 'Hasta', step: 'Etapa', ofFirst: 'del inicio', ofPrev: 'del anterior', count: 'Recuento', range: 'Tramo', start: 'Inicio', dur: 'Duración', level: 'Nivel', msg: 'Mensaje', date: 'Fecha', perDay: 'al día', series: 'series', ok: 'correcto', info: 'información', hint: 'Flechas izquierda y derecha para recorrer los valores' },
    en: { months: 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), wd: ['M', 'T', 'W', 'T', 'F', 'S', 'S'], data: 'View data', rows: 'rows', colsN: 'columns', of: 'of', last: 'last', min: 'min', max: 'max', avg: 'mean', target: 'Target', less: 'Less', more: 'More',
      left: 'Left', used: 'spent', budget: 'error budget', objective: 'objective', burn: 'burn rate', over: 'Exhausted', samples: 'samples', earlier: 'earlier', drop: 'lost', total: 'total', peak: 'peak', time: 'Time', value: 'Value', name: 'Name', state: 'State', from: 'From', to: 'To', step: 'Stage', ofFirst: 'of first', ofPrev: 'of previous', count: 'Count', range: 'Range', start: 'Start', dur: 'Duration', level: 'Level', msg: 'Message', date: 'Date', perDay: 'per day', series: 'series', ok: 'ok', info: 'info', hint: 'Left and right arrows to walk through the values' }
  };
  const tr = ctx => I18N[ctx && ctx.lang === 'en' ? 'en' : 'es'];
  const arr = a => (Array.isArray(a) ? a : []);
  const isN = v => typeof v === 'number' && isFinite(v);
  const S = v => (v == null ? '' : String(v));
  /* una fecha sin zona se lee como está escrita (UTC): el dibujo no cambia con el ordenador que lo abre */
  const ms = v => {
    if (isN(v)) return v;
    const s = S(v), t = Date.parse(s.length === 10 ? s + 'T00:00:00Z' : s.replace(' ', 'T') + (/Z|[+-]\d\d:?\d\d$/.test(s) ? '' : 'Z'));
    return isNaN(t) ? null : t;
  };
  const UNIT = { ms: 1, s: 1e3, m: MIN, min: MIN, h: HOUR, d: DAY, w: 7 * DAY };
  const dur = v => { if (isN(v)) return v; const m = /^\s*(\d+(?:\.\d+)?)\s*(ms|s|min|m|h|d|w)\s*$/.exec(S(v)); return m ? +m[1] * UNIT[m[2]] : null; };
  const p2 = v => String(v).padStart(2, '0');
  function when(t, step, ctx) {
    const d = new Date(t), L = tr(ctx), day = `${d.getUTCDate()} ${L.months[d.getUTCMonth()]}`, hm = `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
    if (step >= 360 * DAY) return String(d.getUTCFullYear());
    if (step >= 27 * DAY) return L.months[d.getUTCMonth()] + (d.getUTCMonth() ? '' : ' ' + d.getUTCFullYear());
    if (step >= DAY) return day;
    if (step < 0) return -step >= DAY ? `${day} ${d.getUTCFullYear()}` : `${day} ${hm}` + (-step < MIN ? ':' + p2(d.getUTCSeconds()) : '');
    return t % DAY === 0 ? day : step >= MIN ? hm : `${hm}:${p2(d.getUTCSeconds())}`;
  }
  const TSTEPS = [1e3, 5e3, 15e3, 3e4, MIN, 5 * MIN, 10 * MIN, 15 * MIN, 30 * MIN, HOUR, 2 * HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 2 * DAY, 7 * DAY, 14 * DAY, 30 * DAY, 91 * DAY, 182 * DAY, 365 * DAY, 1826 * DAY];
  function timeTicks(a, b, max) {
    const step = TSTEPS.find(s => (b - a) / s <= max) || TSTEPS[TSTEPS.length - 1], out = [];
    if (step >= 30 * DAY) {
      const m = Math.round(step / (30.4 * DAY)) || 1, d = new Date(a);
      for (let y = d.getUTCFullYear(), k = Math.ceil(d.getUTCMonth() / m) * m, t; (t = Date.UTC(y, k, 1)) <= b; k += m) if (t >= a) out.push(t);
    } else { const off = step === 7 * DAY || step === 14 * DAY ? 4 * DAY : 0; for (let t = Math.ceil((a - off) / step) * step + off; t <= b; t += step) out.push(t); }
    return { step, ticks: out };
  }
  /* marcas redondas (1, 2, 2,5 y 5) que abarcan [lo, hi]; las horas y los minutos se cuentan de 60 en 60 */
  function nice(lo, hi, n, unit) {
    if (!(hi > lo)) { hi = lo + (Math.abs(lo) || 1); }
    const q = (unit === 's' || unit === 'min') && hi >= 120 ? 60 : 1, raw = (hi - lo) / q / Math.max(1, n), p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    const st = (f <= 1.001 ? 1 : f <= 2.001 ? 2 : f <= 2.501 ? 2.5 : f <= 5.001 ? 5 : 10) * p * q, a = Math.floor(lo / st + 1e-9), b = Math.ceil(hi / st - 1e-9), ticks = [];
    for (let i = a; i <= b; i++) ticks.push(+(i * st).toPrecision(12));
    return { lo: ticks[0], hi: ticks[ticks.length - 1], ticks, step: st };
  }
  /* etiquetas de un eje: compactas si no pierden precisión; si dos coinciden, con los decimales del paso */
  function tickText(ticks, step, n, ctx) {
    const unit = wordUnit(n.unit) ? '' : n.unit, big = Math.max(...ticks.map(Math.abs));
    let need = 0; while (need < 6 && Math.abs(step * Math.pow(10, need) - Math.round(step * Math.pow(10, need))) > 1e-6) need++;
    const short = ticks.map(v => fmt(v, { unit, lang: ctx.lang }));
    if (new Set(short).size === ticks.length && (big >= 1000 || !need)) return short;
    return ticks.map(v => fmt(v, { unit, lang: ctx.lang, dec: need }));
  }
  const show = (n, v, ctx) => fmt(v, { unit: n.unit, dec: n.decimals, lang: ctx.lang });
  const span = (v, ctx) => fmt(v, { unit: 'ms', lang: ctx.lang });
  const share = (f, ctx) => (f > 0 && f < .0005 ? '<' + fmt(.1, { unit: '%', lang: ctx.lang }) : f < 1 && f > .99 ? fmt(f * 100, { unit: '%', lang: ctx.lang }) : fmt(Math.round(f * 1000) / 10, { unit: '%', lang: ctx.lang }));
  const TONE = { ok: 'ok', warn: 'warn', crit: 'crit', info: 'info', none: 'none', good: 'ok', bad: 'crit', add: 'ok', mod: 'warn', del: 'crit' };
  const tone = t => (Object.prototype.hasOwnProperty.call(TONE, t) ? TONE[t] : 'info');
  const LV_MARK = { ok: '✓', warn: '▲', crit: '◆' };

  /* ---------- series y eje de abscisas ---------- */
  /* `series: [{ label, values, color }]` o, con una sola, `values`. Cinco colores como mucho, siempre en el mismo
     orden: de la sexta en adelante van en gris, porque un color repetido haría pasar una serie por otra. */
  function seriesOf(n) {
    const many = arr(n.series).filter(x => x && Array.isArray(x.values)), list = many.length ? many : Array.isArray(n.values) ? [{ values: n.values, color: n.color }] : [];
    return list.map((x, i) => ({ i, key: x.key || x.label || String(i), label: S(x.label) || (list.length > 1 ? String(i + 1) : S(n.label)), v: x.values.map(y => (isN(y) ? y : null)), dash: !!x.dashed,
      css: '--s:' + (safeColor(x.color) || (list.length === 1 ? 'var(--gx-c,var(--gx-accent))' : i < 5 ? `var(--gx-p${i})` : 'var(--gx-faint)')) }));
  }
  /* dónde cae cada muestra: `times`, `from` + `step`, `labels` o, sin nada, su posición */
  function axisOf(n, len) {
    let t = null, kind = 'index';
    if (arr(n.times).length) t = n.times.map(ms);
    else if (n.from != null && dur(n.step) && ms(n.from) != null) { const a = ms(n.from), st = dur(n.step); t = Array.from({ length: len }, (_, i) => a + i * st); }
    if (t && t.length && t.every(v => v != null)) kind = 'time'; else { t = null; if (arr(n.labels).length) kind = 'label'; }
    const labels = arr(n.labels), step = t && t.length > 1 ? (t[t.length - 1] - t[0]) / (t.length - 1) : 1;
    return {
      kind, t, len, step, at: i => (t ? t[i] : i), key: i => (t ? t[i] : kind === 'label' ? S(labels[i]) : i),
      name: (i, ctx) => (t ? when(t[i], -step, ctx) : kind === 'label' ? S(labels[i]) : '#' + (i + 1)),
      near(k) { let a = 0, b = t.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (t[m] <= k) a = m; else b = m; } return Math.abs(t[a] - k) <= Math.abs(t[b] - k) ? a : b; },
      /* índice de una clave de otro panel: la muestra más cercana en el tiempo o la misma etiqueta */
      find(k) {
        if (t) {
          if (typeof k === 'string') return t.findIndex(v => when(v, MIN, {}) === k || when(v, -HOUR, {}).endsWith(k));
          if (!isN(k)) return -1;
          const i = this.near(k); return Math.abs(t[i] - k) <= Math.max(step, 1) * 1.01 ? i : -1;
        }
        return kind === 'label' ? labels.findIndex(x => S(x) === S(k)) : isN(k) && k < len ? k : -1;
      }
    };
  }
  /* marcas del eje horizontal, sin que se pisen */
  function xTicks(X, xAt, x0, x1, y, ctx) {
    const out = [];
    if (X.kind === 'time' && X.len > 1) {
      const a = X.t[0], b = X.t[X.len - 1], k = timeTicks(a, b, Math.max(2, Math.floor((x1 - x0) / 62)));
      k.ticks.forEach(t => { const f = (t - a) / (b - a || 1), x = xAt(f), s = when(t, k.step, ctx), w = tw(ctx, s, 10, 500) / 2, xx = clamp(x, x0 - 14 + w, x1 + 10 - w), prev = out[out.length - 1]; if (Math.abs(xx - x) <= 14 && !(prev && xx - w < prev.x + prev.w + 6)) out.push({ x: xx, s, w }); });
      if (out.length > 1) return out;
      out.length = 0;
    }
    if (X.len < 1) return out;
    const names = i => (X.kind === 'time' ? when(X.t[i], X.step >= DAY ? DAY : MIN, ctx) : X.kind === 'label' ? S(X.name(i, ctx)) : String(i + 1));
    const cell = (x1 - x0) / X.len, probe = Math.max(...[0, X.len >> 1, X.len - 1].map(i => tw(ctx, names(i), 10, 500))) + 12, every = Math.max(1, Math.ceil(Math.min(probe, 96) / cell));
    let last = -Infinity;
    for (let i = 0; i < X.len; i += every) {
      const s = fit(ctx, names(i), Math.max(cell * every - 6, 24), 10, 500), w = tw(ctx, s, 10, 500), x = clamp(xAt(null, i), x0 - 10 + w / 2, x1 + 10 - w / 2);
      if (x - w / 2 > last + 4) { out.push({ x, s }); last = x + w / 2; }
    }
    return out;
  }
  const axisText = (list, y) => list.map(t => T(t.x, y, t.s, 'gx-pn-ax'));

  /* ---------- piezas comunes ---------- */
  /* cabecera: título, unidad si es una palabra, subtítulo y, a la derecha, la cifra que resume el panel */
  function head(n, w, ctx, right) {
    const kids = [], u = wordUnit(n.unit) && !(right && S(right.text).endsWith(S(n.unit))) ? S(n.unit) : '', max = w - 32;
    let rw = 0;
    if (right && right.text) { rw = Math.min(tw(ctx, right.text, 15, 700), max * .5); kids.push(T(w - 16, 25, fit(ctx, right.text, max * .5, 15, 700), 'gx-pn-hv' + (right.lvl ? ' l-' + right.lvl : ''), 'end', { 'data-lv': right.lv })); rw += 12; }
    const t = fit(ctx, n.label, max - rw, 12, 600), tx = tw(ctx, t, 12, 600);
    kids.push(T(16, 24, t, 'gx-pn-t', 'start'));
    const rest = max - rw - tx - 8, sub = [u, n.subtitle].filter(Boolean).join(' · ');
    if (sub && rest > 34) kids.push(T(16 + tx + 8, 24, fit(ctx, sub, rest, 11, 400), 'gx-pn-m', 'start'));
    return kids;
  }
  /* leyenda al pie, con el último valor de cada serie: identidad sin depender solo del color */
  function legend(items, w, ctx, maxRows) {
    const rows = [[]]; let x = 16, hid = 0;
    const cap = Math.max(60, Math.min(190, (w - 32) / Math.min(items.length, 2) - 10));
    items.forEach(it => {
      const lab = fit(ctx, it.label, cap - (it.val ? tw(ctx, it.val, 11, 600) + 6 : 0) - 14, 11, 500), lw = tw(ctx, lab, 11, 500), iw = 14 + lw + (it.val ? 6 + tw(ctx, it.val, 11, 600) : 0);
      if (hid || (x > 16 && x + iw > w - 16)) { if (hid || rows.length >= maxRows) { hid++; return; } rows.push([]); x = 16; }
      rows[rows.length - 1].push({ it, x, lab, lw, iw }); x += iw + 16;
    });
    return { h: items.length ? rows.length * 22 : 0, draw: y => rows.flatMap((r, j) => {
      const by = y + j * 22, g = r.map(o => E('g', { class: 'gx-pn-lg', 'data-s': o.it.i, style: o.it.css }, [
        E('rect', { x: r1(o.x - 5), y: by, width: r1(o.iw + 10), height: 22, class: 'gx-pn-hit' }), E('rect', { x: r1(o.x), y: by + 7, width: 8, height: 8, rx: 2, class: 'gx-pn-sw' + (o.it.cls ? ' ' + o.it.cls : '') }),
        T(o.x + 14, by + 15, o.lab, 'gx-pn-m', 'start')].concat(o.it.val ? [T(o.x + 20 + o.lw, by + 15, o.it.val, 'gx-pn-n', 'start', { 'data-lv': o.it.i })] : [])));
      if (hid && j === rows.length - 1) g.push(T(w - 16, by + 15, '+' + hid, 'gx-pn-m', 'end'));
      return g;
    }) };
  }
  const empty = (n, w, h, ctx, kids) => ({ kids: kids.concat(T(w / 2, (h + 30) / 2, noData(ctx), 'gx-pn-m')), aria: noData(ctx), probe: () => null });
  const lvlOf = (n, v) => (isN(v) ? levelOf(v, n.thresholds, n.good) : '');
  const lvlName = (l, ctx) => (l === 'warn' || l === 'crit' ? LEVEL[ctx.lang === 'en' ? 'en' : 'es'][l] : '');
  const lastOf = v => { for (let i = v.length - 1; i >= 0; i--) if (v[i] != null) return i; return -1; };

  /* ---------- serie temporal ---------- */
  /* Resume una serie a lo que se puede ver: por cada columna de un píxel, su mínimo y su máximo en el orden en que
     llegaron. Un pico de una sola muestra no desaparece, y 5.000 puntos en 200 px son 400, no 5.000. */
  function thin(v, x, width) {
    const n = v.length, out = [];
    if (n <= width * 2) { for (let i = 0; i < n; i++) out.push(v[i] == null ? null : [x(i), v[i]]); return out; }
    const cols = Math.max(1, Math.floor(width));
    for (let c = 0; c < cols; c++) {
      const a = Math.floor(c * n / cols), b = Math.floor((c + 1) * n / cols); let lo = -1, hi = -1;
      for (let i = a; i < b; i++) { if (v[i] == null) continue; if (lo < 0 || v[i] < v[lo]) lo = i; if (hi < 0 || v[i] > v[hi]) hi = i; }
      if (lo < 0) { out.push(null); continue; }
      const p = Math.min(lo, hi), q = Math.max(lo, hi); out.push([x(p), v[p]]); if (q !== p) out.push([x(q), v[q]]);
    }
    return out;
  }
  const runs = pts => { const out = []; let cur = null; pts.forEach(p => { if (!p) { cur = null; return; } if (!cur) out.push(cur = []); cur.push(p); }); return out; };
  const dLine = (r, step) => 'M' + r.map((p, i) => (step && i ? `H${r1(p[0])}V${r1(p[1])}` : (i ? 'L' : '') + `${r1(p[0])},${r1(p[1])}`)).join('') + (r.length === 1 ? 'h.01' : '');

  function timeseries(n, w, h, ctx) {
    const ser = seriesOf(n), len = Math.max(0, ...ser.map(s => s.v.length)), X = axisOf(n, len), vis = ser.filter(s => s.v.some(v => v != null)), one = ser.length === 1;
    if (!len || !vis.length) return empty(n, w, h, ctx, head(n, w, ctx));
    let plot = n.plot || 'line'; const stacked = plot === 'stack' || (n.stack === true && (plot === 'bars' || plot === 'area'));
    const lastI = ser.map(s => lastOf(s.v)), L = tr(ctx);
    const val0 = one ? ser[0].v[lastI[0]] : null, lv0 = one ? lvlOf(n, val0) : '';
    const kids = head(n, w, ctx, one ? { text: show(n, val0, ctx), lvl: lv0, lv: 0 } : null);
    const leg = one ? { h: 0, draw: () => [] } : legend(ser.map((s, i) => ({ i, label: s.label, val: lastI[i] < 0 ? '—' : show(n, s.v[lastI[i]], ctx), css: s.css })), w, ctx, h > 190 ? 2 : 1);
    const named = arr(n.annotations).concat(arr(n.bands)).some(a => a && a.label), y0 = named ? 58 : 42, y1 = h - 26 - (leg.h ? leg.h + 4 : 0);
    /* dominio: los datos, el umbral que esté cerca y, si se apila o se rellena, el cero */
    const acc = stacked ? Array.from({ length: len }, (_, i) => ser.reduce((a, s) => a + Math.max(0, s.v[i] || 0), 0)) : null;
    let lo = Infinity, hi = -Infinity;
    (acc ? [acc] : ser.map(s => s.v)).forEach(v => v.forEach(y => { if (y != null) { if (y < lo) lo = y; if (y > hi) hi = y; } }));
    const bars = plot === 'bars', near = v => isN(v) && v <= hi + (hi - Math.min(lo, 0)) * .45 && v >= lo - (hi - lo || Math.abs(hi) || 1) * .6;
    const th = arr(n.thresholds).filter(isN), tg = isN(n.target) ? n.target : null, refs = th.concat(tg == null ? [] : tg).filter(near);
    refs.forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); });
    if (bars || stacked || plot === 'area' && lo >= 0 || (lo >= 0 && lo < hi * .5)) lo = Math.min(0, lo);
    if (hi === lo) { hi += Math.abs(hi) * .1 || 1; if (lo) lo -= Math.abs(lo) * .1; }
    if (isN(n.min)) lo = n.min; if (isN(n.max)) hi = n.max;
    const sc = nice(lo, hi, clamp(Math.floor((y1 - y0) / 38), 2, 5), n.unit);
    if (isN(n.min)) sc.lo = n.min; if (isN(n.max)) sc.hi = n.max; else if (n.unit === '%' && hi <= 100 && sc.hi > 100) sc.hi = 100;
    sc.ticks = sc.ticks.filter(v => v >= sc.lo - 1e-9 && v <= sc.hi + 1e-9);
    const lab = tickText(sc.ticks, sc.step, n, ctx), x0 = Math.round(16 + Math.max(...lab.map(s => tw(ctx, s, 10, 500))) + 8), x1 = w - 16;
    const Y = v => y1 - (y1 - y0) * (clamp(v, sc.lo, sc.hi) - sc.lo) / (sc.hi - sc.lo || 1), band = (x1 - x0) / len, wide = bars && band >= 3;
    const t0 = X.t ? X.t[0] : 0, tr0 = X.t ? (X.t[len - 1] - X.t[0]) || 1 : 1;
    const px = i => (wide ? x0 + band * (i + .5) : len === 1 ? (x0 + x1) / 2 : X.t ? x0 + (x1 - x0) * (X.t[i] - t0) / tr0 : x0 + (x1 - x0) * i / (len - 1));
    const xAt = (f, i) => (i != null ? px(i) : wide ? x0 + band / 2 + (x1 - x0 - band) * f : x0 + (x1 - x0) * f);
    /* fondo: bandas con nombre, zona crítica, rejilla y ejes */
    const place = v => { if (X.t) { const t = ms(v); return t == null || t < t0 - X.step || t > t0 + tr0 + X.step ? null : clamp(xAt((t - t0) / tr0), x0, x1); } const i = X.find(v); return i < 0 ? null : px(i); };
    const marks = [], busy = [];
    const tag = (x, s, y, cls) => { const lw = tw(ctx, s, 10, 600), a = clamp(x + 4, x0, x1 - lw), b = a + lw; if (busy.some(q => q.y === y && a < q.b + 6 && b > q.a - 6)) return false; busy.push({ a, b, y }); marks.push(T(a, y, s, 'gx-pn-tag ' + (cls || ''), 'start')); return true; };
    const bands = arr(n.bands).map(b => ({ b, a: place(b.from), z: place(b.to) })).filter(o => o.a != null || o.z != null).map(o => ({ b: o.b, a: o.a == null ? x0 : o.a, z: o.z == null ? x1 : o.z }));
    bands.forEach(o => { kids.push(E('rect', { x: r1(o.a), y: y0, width: r1(Math.max(o.z - o.a, 2)), height: y1 - y0, class: 'gx-pn-band t-' + tone(o.b.tone || 'none') })); if (o.b.label) tag(o.a, S(o.b.label), y0 - 4); });
    if (th.length === 2 && near(th[1])) { const y = Y(th[1]), up = levelOf(sc.hi, th, n.good) === 'crit'; kids.push(E('rect', { x: x0, y: r1(up ? y0 : y), width: x1 - x0, height: r1(Math.max(0, up ? y - y0 : y1 - y)), class: 'gx-pn-zone' })); }
    sc.ticks.forEach((v, i) => { const y = r1(Y(v)); kids.push(P(`M${x0},${y}H${x1}`, v === 0 ? 'gx-pn-base' : 'gx-pn-grid'), T(x0 - 8, y + 3.5, lab[i], 'gx-pn-ax', 'end')); });
    kids.push(...axisText(xTicks(X, xAt, x0, x1, y1, ctx), y1 + 16));
    /* datos */
    const base = Y(Math.max(sc.lo, Math.min(0, sc.hi))), body = [];
    if (plot === 'bars' && !wide) plot = 'area';
    if (bars && wide) {
      const each = stacked ? 1 : ser.length, gap = band > 8 ? Math.max(2, band * .22) : 1, bw = Math.max(1, (band - gap) / each);
      const bar = (x, a, b, ww) => { const top = Math.min(a, b), hh = Math.abs(a - b), r = Math.min(3, ww / 2, hh), up = b <= a; return up ? `M${r1(x)},${r1(top + hh)}V${r1(top + r)}Q${r1(x)},${r1(top)} ${r1(x + r)},${r1(top)}H${r1(x + ww - r)}Q${r1(x + ww)},${r1(top)} ${r1(x + ww)},${r1(top + r)}V${r1(top + hh)}Z` : `M${r1(x)},${r1(top)}V${r1(top + hh - r)}Q${r1(x)},${r1(top + hh)} ${r1(x + r)},${r1(top + hh)}H${r1(x + ww - r)}Q${r1(x + ww)},${r1(top + hh)} ${r1(x + ww)},${r1(top + hh - r)}V${r1(top)}Z`; };
      const from = new Array(len).fill(0);
      ser.forEach((s, k) => { let d = ''; s.v.forEach((v, i) => { if (v == null || !v) return; const x = x0 + band * i + gap / 2 + (stacked ? 0 : k * bw), a = stacked ? Y(from[i]) - (from[i] ? 1.5 : 0) : base, b = Y(stacked ? from[i] + v : v); if (stacked) from[i] += v; if (Math.abs(a - b) > .3) d += bar(x, a, b, Math.max(1, bw - (each > 1 && bw > 4 ? 1.5 : 0))); }); body.push(E('g', { class: 'gx-pn-s', 'data-s': k, style: s.css }, [P(d || 'M0,0', 'gx-pn-bar')])); });
    } else {
      const under = new Array(len).fill(0);
      ser.forEach((s, k) => {
        const v = stacked ? s.v.map((y, i) => (y == null ? null : under[i] + Math.max(0, y))) : s.v, rs = runs(thin(v, px, x1 - x0).map(p => p && [p[0], Y(p[1])])), step = plot === 'step', g = [];
        if (stacked) { const low = runs(thin(under.slice(), px, x1 - x0).map(p => [p[0], Y(p[1])]))[0] || [], up = rs.flat(); if (up.length) g.push(P(dLine(up) + 'L' + low.slice().reverse().map(p => `${r1(p[0])},${r1(p[1])}`).join('L') + 'Z', 'gx-pn-fill')); s.v.forEach((y, i) => { under[i] += Math.max(0, y || 0); }); }
        else if (plot === 'area' || (one && plot === 'line')) g.push(P(rs.map(r => dLine(r) + `V${r1(base)}H${r1(r[0][0])}Z`).join('') || 'M0,0', 'gx-pn-area'));
        g.push(P(rs.map(r => dLine(r, step)).join('') || 'M0,0', 'gx-pn-line' + (s.dash ? ' dash' : '')));
        const li = lastI[k]; if (!stacked && li >= 0 && ser.length <= 5) g.push(E('circle', { cx: r1(px(li)), cy: r1(Y(s.v[li])), r: 3.5, class: 'gx-pn-dot' }));
        body.push(E('g', { class: 'gx-pn-s', 'data-s': k, style: s.css }, g));
      });
    }
    if (stacked && !bars) body.reverse();
    kids.push(...body);
    /* referencias con nombre y valor, y anotaciones: la etiqueta que no cabe queda en el cursor */
    const ys = [];
    const ref = (v, cls, name) => { if (!near(v) || v < sc.lo || v > sc.hi) return; const y = Y(v), s = `${name} ${show(n, v, ctx)}`; kids.push(P(`M${x0},${r1(y)}H${x1}`, 'gx-pn-ref ' + cls)); const ty = y - y0 < 14 ? y + 12 : y - 4; if (!ys.every(q => Math.abs(q - ty) > 11)) return; ys.push(ty);
      /* la etiqueta va al lado donde los datos quedan más lejos */
      const sw = tw(ctx, s, 10.5, 600) + 10, air = (a, b) => { let m = 1e9; (acc ? [acc] : ser.map(q => q.v)).forEach(q => { for (let i = 0; i < len; i++) { const x = px(i); if (q[i] != null && x >= a && x <= b) m = Math.min(m, Math.abs(Y(q[i]) - ty + 4)); } }); return m; }, at = [0, 1, .5, .25, .75].map(f => x0 + (x1 - x0 - sw) * f); let best = at[0], gap = -1; at.some(a => { const g = air(a, a + sw); if (g > gap) { gap = g; best = a; } return g >= 12; }); kids.push(T(best + 5, ty, s, 'gx-pn-tag', 'start')); };
    if (th.length === 2) { ref(th[1], 'l-crit', lvlName('crit', ctx)); ref(th[0], 'l-warn', lvlName('warn', ctx)); }
    if (tg != null) ref(tg, '', L.target);
    const notes = arr(n.annotations).map(a => ({ a, x: place(a.at) })).filter(o => o.x != null);
    notes.forEach(o => { const c = 't-' + tone(o.a.tone); kids.push(P(`M${r1(o.x)},${y0}V${y1}`, 'gx-pn-note ' + c), P(`M${r1(o.x - 4)},${y0 - 6}h8l-4,7z`, 'gx-pn-flag ' + c)); if (o.a.label) tag(o.x + 2, S(o.a.label), y0 - 4); });
    kids.push(...marks, ...leg.draw(h - leg.h - 6));
    const stats = s => { const v = s.v.filter(isN); let a = Infinity, b = -Infinity; v.forEach(y => { if (y < a) a = y; if (y > b) b = y; }); return v.length ? `${s.label && !one ? s.label + ': ' : ''}${L.last} ${show(n, s.v[lastOf(s.v)], ctx)}, ${L.min} ${show(n, a, ctx)}, ${L.max} ${show(n, b, ctx)}` : ''; };
    const hit = i => {
      if (i < 0 || i >= len) return null;
      const x = px(i), extra = notes.filter(o => Math.abs(o.x - x) <= Math.max(5, (x1 - x0) / len / 2)).map(o => ({ tone: tone(o.a.tone), label: S(o.a.label) })).concat(bands.filter(o => o.b.label && x >= o.a - 1 && x <= o.z + 1).map(o => ({ tone: tone(o.b.tone || 'none'), label: S(o.b.label) })));
      let up = 0; const dots = [], vals = {};
      const rows = ser.map((s, k) => { const v = s.v[i] == null ? null : s.v[i], l = lvlOf(n, v); if (v != null && !wide) dots.push({ x, y: Y(stacked ? (up += Math.max(0, v)) : v), css: s.css }); vals[k] = v == null ? '—' : show(n, v, ctx); return { s: k, css: s.css, label: one ? '' : s.label, val: vals[k], lvl: l }; });
      return { key: X.key(i), i, x, y: dots.length ? dots[0].y : y0, y0, y1, dots, vals, box: wide ? { x: x0 + band * i, y: y0, w: band, h: y1 - y0 } : null, title: X.name(i, ctx), rows: rows.length > 8 ? rows.filter(r => r.val !== '—').slice(0, 8) : rows, extra };
    };
    return { kids, aria: vis.slice(0, 5).map(stats).filter(Boolean).join('; '), axis: X.kind === 'index' ? null : X.kind, len, start: Math.max(...lastI), hit, at: k => hit(X.find(k)),
      probe: (x, y) => { if (x < x0 - 6 || x > x1 + 6 || y < y0 - 6 || y > y1 + 6) return null; if (wide) return hit(clamp(Math.floor((x - x0) / band), 0, len - 1)); if (X.t) return hit(X.near(t0 + (x - x0) / (x1 - x0) * tr0)); return hit(clamp(Math.round((x - x0) / (x1 - x0) * (len - 1)), 0, len - 1)); } };
  }

  /* ---------- cifra con fondo por umbral ---------- */
  function stat(n, w, h, ctx) {
    const sp = arr(n.spark).filter(isN), v = isN(n.value) ? n.value : sp.length ? sp[sp.length - 1] : null, L = tr(ctx), txt = n.text != null ? S(n.text) : typeof n.value === 'string' ? n.value : null;
    const lvl = n.tone ? tone(n.tone) : lvlOf(n, v), d = isN(n.change) ? fmtDelta(n.change, ctx.lang) : null, none = v == null && txt == null, word = txt == null && v != null && wordUnit(n.unit);
    const kids = []; if (lvl && lvl !== 'none') kids.push(P(rectD(w, h, 12), 'gx-pn-bg l-' + lvl));
    const mark = LV_MARK[lvl]; if (mark) kids.push(T(w - 16, 25, mark, 'gx-pn-mark l-' + lvl, 'end'));
    kids.push(T(16, 24, fit(ctx, n.label, w - (mark ? 52 : 32), 12, 600), 'gx-pn-t', 'start'));
    const tall = sp.length > 1 && h >= 104, by = 60, dw = d ? tw(ctx, d.text, 12, 700) + 10 : 0;
    const num = T(16, by, txt != null ? txt : none ? '—' : fmt(v, { unit: word ? '' : n.unit, dec: n.decimals, lang: ctx.lang }), 'gx-pn-big', 'start', { 'data-m': 'v' });
    const size = (txt != null ? [32, 27, 22, 18, 15] : [32, 27, 22, 18]).find(z => tw(ctx, num.text, z, 700) <= w - 32 - dw) || (txt != null ? 15 : 18); num.attrs.style = `font-size:${size}px`; num.text = fit(ctx, num.text, w - 32 - dw, size, 700); kids.push(num);
    const ux = 24 + tw(ctx, num.text, size, 700), side = word && ux + tw(ctx, n.unit, 12, 500) <= w - 16 - dw; if (side) kids.push(T(ux, by, n.unit, 'gx-pn-m', 'start'));
    if (d) kids.push(T(w - 16, by, d.text, 'gx-kpi-c' + deltaTone(d, n.good), 'end'));
    const sub = [word && !side ? n.unit : '', n.subtitle, none ? noData(ctx) : ''].filter(Boolean).join(' · '), cl = d && n.changeLabel ? fit(ctx, n.changeLabel, sub ? w * .5 : w - 32, 11, 400) : '', cw = cl ? tw(ctx, cl, 11, 400) + 10 : 0;
    if (cl) kids.push(T(w - 16, by + 17, cl, 'gx-pn-m', 'end')); if (sub) kids.push(T(16, by + 17, fit(ctx, sub, w - 32 - cw, 11, 400), 'gx-pn-m', 'start'));
    let hit = () => null;
    if (tall) {
      const y0 = by + (sub || cl ? 28 : 16), y1 = h - 12, x = i => 14 + (w - 28) * i / (sp.length - 1), pts = sparkPts(sp, 14, w - 14, y0, y1), dd = dLine(runs(thin(sp, x, w - 28).map(p => [p[0], pts[Math.round((p[0] - 14) / (w - 28) * (sp.length - 1))][1]]))[0]);
      kids.push(E('g', { style: '--s:' + (lvl && lvl !== 'none' && lvl !== 'info' ? `var(--l-${lvl})` : 'var(--gx-c,var(--gx-accent))') }, [P(`${dd}V${h - 6}H14Z`, 'gx-pn-area'), P(dd, 'gx-pn-line'), E('circle', { cx: r1(w - 14), cy: r1(pts[pts.length - 1][1]), r: 3.2, class: 'gx-pn-dot' })]));
      hit = i => ({ key: i, i, x: pts[i][0], y: pts[i][1], y0, y1, dots: [{ x: pts[i][0], y: pts[i][1], css: '--s:var(--gx-c,var(--gx-accent))' }], title: `${i + 1} / ${sp.length}`, rows: [{ val: show(n, sp[i], ctx), label: '', lvl: lvlOf(n, sp[i]) }] });
      return { kids, aria: statAria(), len: sp.length, start: sp.length - 1, hit, probe: (px, py) => (py < y0 - 4 ? null : hit(clamp(Math.round((px - 14) / (w - 28) * (sp.length - 1)), 0, sp.length - 1))) };
    }
    function statAria() { return [none ? noData(ctx) : txt != null ? txt : show(n, v, ctx), lvl === 'ok' ? L.ok : lvlName(lvl, ctx), d && d.text + (n.changeLabel ? ' ' + n.changeLabel : ''), n.subtitle].filter(Boolean).join(', '); }
    return { kids, aria: statAria(), probe: () => null };
  }

  /* ---------- barras de nivel ---------- */
  const rowsOf = (list, room, rowH) => { const max = Math.max(1, Math.floor(room / rowH)); return list.length <= max ? { rows: list, more: 0 } : { rows: list.slice(0, Math.max(1, max - 1)), more: list.length - Math.max(1, max - 1) }; };
  const moreText = (k, y, ctx) => T(16, y, `+${k} ${tr(ctx).rows}`, 'gx-pn-m', 'start');
  const cellHit = (i, box, title, rows, extra) => ({ key: i, i, x: box.x + box.w / 2, y: box.y, box, dots: [], title, rows, extra: extra || [] });
  function pick(cells, make) { return { len: cells.length, start: 0, hit: i => (cells[i] ? make(cells[i], i) : null), probe: (x, y) => { const i = cells.findIndex(c => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h); return i < 0 ? null : make(cells[i], i); } }; }
  function bargauge(n, w, h, ctx) {
    const items = arr(n.items).filter(Boolean), kids = head(n, w, ctx), L = tr(ctx); if (!items.length) return empty(n, w, h, ctx, kids);
    const lo = isN(n.min) ? n.min : 0, hi = isN(n.max) ? n.max : n.unit === '%' ? 100 : Math.max(...items.map(x => Math.max(isN(x.value) ? x.value : 0, isN(x.target) ? x.target : 0)), 0) || 1, top = 40, room = h - top - 10, rh = clamp(room / items.length, 26, 40), R = rowsOf(items, room, rh);
    const vals = items.map(x => show(n, x.value, ctx)), lw = Math.min(w * .36, Math.max(...items.map(x => tw(ctx, S(x.label), 12, 500)))), vw = Math.max(...vals.map(s => tw(ctx, s, 12, 700))), x0 = 16 + lw + 10, x1 = w - 16 - vw - 10 - (n.thresholds ? 14 : 0), X = v => x0 + (x1 - x0) * clamp((v - lo) / (hi - lo || 1), 0, 1), th = arr(n.thresholds).filter(v => isN(v) && v > lo && v < hi), cells = [];
    R.rows.forEach((x, i) => {
      const y = top + rh * i + rh / 2, lvl = levelOf(x.value, x.thresholds || n.thresholds, x.good || n.good), bh = Math.min(12, rh - 14);
      kids.push(T(16, y + 4, fit(ctx, x.label, lw, 12, 500), 'gx-pn-l', 'start'), E('rect', { x: r1(x0), y: r1(y - bh / 2), width: r1(x1 - x0), height: r1(bh), rx: 3, class: 'gx-pn-track' }),
        E('rect', { x: r1(x0), y: r1(y - bh / 2), width: isN(x.value) ? r1(X(x.value) - x0) : 0, height: r1(bh), rx: 3, class: 'gx-pn-val mv' + (lvl ? ' l-' + lvl : ''), style: safeColor(x.color) && !lvl ? '--s:' + safeColor(x.color) : undefined }));
      th.forEach(t => kids.push(P(`M${r1(X(t))},${r1(y - bh / 2 - 3)}V${r1(y + bh / 2 + 3)}`, 'gx-pn-tick')));
      if (isN(x.target)) kids.push(E('rect', { x: r1(X(x.target) - 1), y: r1(y - bh / 2 - 3), width: 2, height: r1(bh + 6), rx: 1, class: 'gx-pn-goal' }));
      if (LV_MARK[lvl] && lvl !== 'ok') kids.push(T(w - 16 - vw - 6, y + 4, LV_MARK[lvl], 'gx-pn-mark sm l-' + lvl, 'end'));
      kids.push(T(w - 16, y + 4, vals[i], 'gx-pn-n b', 'end')); cells.push({ x: 8, y: y - rh / 2, w: w - 16, h: rh, d: x, lvl });
    });
    if (R.more) kids.push(moreText(R.more, top + rh * R.rows.length + rh / 2 + 4, ctx));
    return Object.assign({ kids, aria: items.slice(0, 8).map((x, i) => `${x.label} ${vals[i]}${lvlName(cells[i] && cells[i].lvl, ctx) ? ' ' + lvlName(cells[i].lvl, ctx) : ''}`).join(', ') }, pick(cells, (c, i) => cellHit(i, c, S(c.d.label), [{ val: vals[i], label: lvlName(c.lvl, ctx), lvl: c.lvl }].concat(isN(c.d.target) ? { val: show(n, c.d.target, ctx), label: L.target } : []))));
  }

  /* ---------- línea de estados ---------- */
  const GUESS = [[/^(ok|up|on|1|true|success|pass(ed)?|healthy|active|activo|running|operational|operativo|normal|correcto)$/i, 'ok'], [/^(warn(ing)?|degraded|degradado|slow|lento|pending|pendiente|partial|parcial|aviso|idle)$/i, 'warn'], [/^(crit(ical)?|down|ca[ií]do|error|fail(ed)?|fallo|outage|cr[ií]tico|stopped|parado)$/i, 'crit'], [/^(maint(enance)?|mantenimiento|info|paused|pausa)$/i, 'info']];
  function stateDefs(n, names) {
    const defs = n.states && typeof n.states === 'object' ? n.states : {}, out = new Map(); let k = 0;
    names.forEach(s => { const d = Object.prototype.hasOwnProperty.call(defs, s) ? defs[s] || {} : {}, g = GUESS.find(q => q[0].test(s)), c = safeColor(d.color), t = d.tone ? tone(d.tone) : c ? '' : g ? g[1] : ''; out.set(s, { label: S(d.label || s), tone: t, cls: t ? 't-' + t : '', css: t ? undefined : '--s:' + (c || (k < 5 ? `var(--gx-p${k++})` : 'var(--gx-faint)')) }); });
    return out;
  }
  function stateTracks(n) {
    const tracks = arr(n.tracks).filter(Boolean), len = Math.max(0, ...tracks.map(t => arr(t.values).length)), X = axisOf(n, len), byTime = tracks.some(t => arr(t.spans).length);
    let a = byTime ? Infinity : 0, b = byTime ? -Infinity : len;
    const rows = tracks.map(t => {
      const segs = [];
      if (byTime) arr(t.spans).forEach(q => { const f = ms(q.from), z = ms(q.to); if (f == null || z == null || z <= f) return; segs.push({ a: f, b: z, s: S(q.state) }); a = Math.min(a, f); b = Math.max(b, z); });
      else arr(t.values).forEach((v, i) => { if (v == null) return; const last = segs[segs.length - 1]; if (last && last.s === S(v) && last.b === i && n.plot !== 'status') last.b = i + 1; else segs.push({ a: i, b: i + 1, s: S(v) }); });
      return { label: S(t.label), segs };
    });
    if (byTime) { if (ms(n.from) != null) a = ms(n.from); if (ms(n.to) != null) b = ms(n.to); }
    const names = [...new Set(rows.flatMap(r => r.segs.map(q => q.s)))];
    return { rows, X, byTime, a, b, len, defs: stateDefs(n, names), names };
  }
  function states(n, w, h, ctx) {
    const M = stateTracks(n), kids = head(n, w, ctx), L = tr(ctx); if (!M.names.length || !(M.b > M.a)) return empty(n, w, h, ctx, kids);
    const count = new Map(); M.rows.forEach(r => r.segs.forEach(q => count.set(q.s, (count.get(q.s) || 0) + q.b - q.a)));
    const all = [...count.values()].reduce((x, y) => x + y, 0), pc = v => share(v, ctx);
    const leg = legend(M.names.map((s, i) => { const d = M.defs.get(s); return { i, label: d.label, val: pc(count.get(s) / all), css: d.css, cls: d.cls }; }), w, ctx, 1);
    const good = M.names.some(s => M.defs.get(s).tone === 'ok') && M.names.length > 1, okPart = M.rows.map(r => { const t = r.segs.reduce((x, q) => x + q.b - q.a, 0); return t ? r.segs.reduce((x, q) => x + (M.defs.get(q.s).tone === 'ok' ? q.b - q.a : 0), 0) / t : 0; });
    const lw = Math.min(w * .3, Math.max(...M.rows.map(r => tw(ctx, r.label, 12, 500)))), x0 = 16 + lw + 10, x1 = w - 16 - (good ? 46 : 0), top = 40, bottom = h - leg.h - 28, rh = clamp((bottom - top) / M.rows.length, 20, 40), R = rowsOf(M.rows, bottom - top, rh), X = v => x0 + (x1 - x0) * (v - M.a) / (M.b - M.a), cells = [];
    const edge = v => (M.byTime ? when(v, -HOUR, ctx) : M.X.kind === 'time' ? when(M.X.t[0] + v * M.X.step, -Math.max(MIN, Math.min(M.X.step, HOUR)), ctx) : M.X.kind === 'label' ? S(M.X.name(Math.min(v, M.len - 1), ctx)) : String(v + 1));
    R.rows.forEach((r, i) => {
      const y = top + rh * i + 2, bh = rh - 6; kids.push(T(16, y + bh / 2 + 4, fit(ctx, r.label, lw, 12, 500), 'gx-pn-l', 'start'));
      r.segs.forEach(q => {
        const a = X(clamp(q.a, M.a, M.b)), b = X(clamp(q.b, M.a, M.b)), ww = Math.max(b - a - 1.5, .8), d = M.defs.get(q.s); if (b <= a) return;
        const g = [E('rect', { x: r1(a), y: r1(y), width: r1(ww), height: r1(bh), rx: Math.min(3, ww / 2), class: 'gx-pn-seg' }), E('rect', { x: r1(a), y: r1(y + bh - 3), width: r1(ww), height: 3, rx: Math.min(1.5, ww / 2), class: 'gx-pn-bar' })];
        if (bh >= 15 && tw(ctx, d.label, 10.5, 600) + 10 <= ww) g.push(T(a + 6, y + bh / 2 + 2.5, d.label, 'gx-pn-sl', 'start'));
        kids.push(E('g', { class: 'gx-pn-s ' + d.cls, 'data-s': M.names.indexOf(q.s), style: d.css }, g)); cells.push({ x: a, y, w: b - a, h: bh, r, q, d });
      });
      if (good) kids.push(T(w - 16, y + bh / 2 + 4, pc(okPart[i]), 'gx-pn-n', 'end'));
    });
    if (R.more) kids.push(moreText(R.more, top + rh * R.rows.length + rh / 2 + 4, ctx));
    const y1 = top + rh * (R.rows.length + (R.more ? 1 : 0)), AX = M.byTime ? { kind: 'time', t: [M.a, M.b], len: 2, step: M.b - M.a } : M.X.kind === 'time' ? { kind: 'time', t: [M.X.t[0], M.X.t[0] + M.X.step * M.len], len: 2, step: M.X.step } : M.X;
    const time = AX.kind === 'time', xAt = (f, i) => (i != null ? (time ? [x0, x1][i] : x0 + (x1 - x0) * (i + .5) / M.len) : x0 + (x1 - x0) * f);
    kids.push(...axisText(xTicks(AX, xAt, x0, x1, y1, ctx), y1 + 13), ...leg.draw(h - leg.h - 6));
    const time0 = v => (M.byTime ? v : M.X.kind === 'time' ? M.X.t[0] + v * M.X.step : null), long = q => (time0(q.a) != null ? span(time0(q.b) - time0(q.a), ctx) : '');
    const P0 = pick(cells, (c, i) => Object.assign(cellHit(i, c, c.r.label, [{ val: c.d.label, label: long(c.q), cls: c.d.cls, css: c.d.css }], [{ label: `${edge(c.q.a)} – ${edge(c.q.b)}` }]), { key: time0(c.q.a) }));
    /* cursor de otro panel: una línea en ese instante */
    const at = k => { const v = isN(k) && time ? (M.byTime ? k : (k - M.X.t[0]) / M.X.step) : M.X.find ? M.X.find(k) + .5 : -1; if (!(v >= M.a && v <= M.b)) return null; const x = X(v); return { key: k, x, y: top, y0: top, y1, dots: [], rows: [], title: '' }; };
    return Object.assign({ kids, axis: time ? 'time' : M.X.kind === 'label' ? 'label' : null, at, aria: M.rows.slice(0, 8).map((r, i) => `${r.label}: ${good ? pc(okPart[i]) + ' ' + L.ok + ', ' : ''}${L.last} ${r.segs.length ? M.defs.get(r.segs[r.segs.length - 1].s).label : '—'}`).join('; ') }, P0);
  }

  /* ---------- mapa de calor ---------- */
  const HOT = 6;
  const heatClass = (v, lo, hi) => 'h' + (hi > lo ? clamp(Math.floor((v - lo) / (hi - lo) * HOT), 0, HOT - 1) : HOT >> 1);
  function heatKey(n, lo, hi, w, y, ctx) {
    const u = wordUnit(n.unit) ? Object.assign({}, n, { unit: '' }) : n, a = show(u, lo, ctx), b = show(u, hi, ctx), bw = tw(ctx, b, 10, 500), x = w - 16 - bw - 8 - HOT * 14, k = [T(x - 6, y + 9, a, 'gx-pn-ax', 'end'), T(w - 16, y + 9, b, 'gx-pn-ax', 'end')];
    for (let i = 0; i < HOT; i++) k.push(E('rect', { x: r1(x + i * 14), y, width: 13, height: 10, rx: 2, class: 'gx-pn-h h' + i }));
    return k;
  }
  const flatMinMax = rows => { let lo = Infinity, hi = -Infinity; rows.forEach(r => arr(r).forEach(v => { if (isN(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } })); return [lo, hi]; };
  function heatmap(n, w, h, ctx) {
    const rows = arr(n.cells).map(arr), kids = head(n, w, ctx), len = Math.max(0, ...rows.map(r => r.length)); let [lo, hi] = flatMinMax(rows);
    if (!len || lo === Infinity) return empty(n, w, h, ctx, kids);
    if (isN(n.min)) lo = n.min; if (isN(n.max)) hi = n.max;
    const names = rows.map((_, i) => S(arr(n.rowLabels)[i])), X = axisOf(n, len), lw = Math.min(w * .3, Math.max(0, ...names.map(s => tw(ctx, s, 11, 500)))), x0 = 16 + (lw ? lw + 8 : 0), x1 = w - 16, y0 = 40, y1 = h - 44, cols = Math.min(len, Math.floor((x1 - x0) / 3)), cw = (x1 - x0) / cols, rh = Math.max(3, (y1 - y0) / rows.length), gap = cw > 8 && rh > 8 ? 2 : cw > 4 ? 1 : 0, cells = [];
    const label = cw >= 34 && rh >= 17, every = Math.ceil(12 / rh);
    rows.forEach((r, j) => {
      const y = y0 + rh * j; if (names[j] && j % every === 0) kids.push(T(x0 - 8, y + rh / 2 + 3.5, fit(ctx, names[j], lw, 11, 500), 'gx-pn-m', 'end'));
      for (let c = 0; c < cols; c++) {
        /* más columnas que sitio: cada celda es el máximo de las suyas, que es lo que se busca en un mapa de calor */
        const a = Math.floor(c * len / cols), b = Math.max(a + 1, Math.floor((c + 1) * len / cols)); let v = null, at = a; for (let i = a; i < b; i++) if (isN(r[i]) && (v == null || r[i] > v)) { v = r[i]; at = i; }
        const cls = v == null ? 'h-' : heatClass(v, lo, hi), box = { x: x0 + cw * c, y, w: cw, h: rh, v, i: at, j };
        kids.push(E('rect', { x: r1(box.x), y: r1(y), width: r1(Math.max(cw - gap, .8)), height: r1(rh - gap), rx: gap > 1 ? 2.5 : 0, class: 'gx-pn-h ' + cls }));
        if (label && v != null) kids.push(T(box.x + (cw - gap) / 2, y + rh / 2 + 3, fit(ctx, fmt(v, { lang: ctx.lang, dec: n.decimals }), cw - 6, 10, 600), 'gx-pn-ht ' + cls));
        cells.push(box);
      }
    });
    const xAt = (f, i) => (i != null ? x0 + (x1 - x0) * (i + .5) / len : x0 + (x1 - x0) * (f * (len - 1) + .5) / len);
    kids.push(...axisText(xTicks(X, xAt, x0, x1, y1, ctx), y1 + 13), ...heatKey(n, lo, hi, w, h - 20, ctx));
    let top = cells.find(c => c.v != null); cells.forEach(c => { if (c.v != null && c.v > top.v) top = c; });
    const L = tr(ctx), P0 = pick(cells, (c, i) => Object.assign(cellHit(i, c, [names[c.j], X.name(c.i, ctx)].filter(Boolean).join(' · '), [{ val: c.v == null ? noData(ctx) : show(n, c.v, ctx), label: '' }]), { key: X.key(c.i) }));
    return Object.assign({ kids, axis: X.kind === 'index' ? null : X.kind, at: k => { const i = X.find(k); return i < 0 ? null : { key: k, x: xAt(0, i), y: y0, y0, y1, dots: [], rows: [], title: '' }; }, aria: `${L.min} ${show(n, lo, ctx)}, ${L.max} ${show(n, hi, ctx)}${top ? ` (${[names[top.j], X.name(top.i, ctx)].filter(Boolean).join(', ')})` : ''}`, cols }, P0);
  }

  /* ---------- histograma con percentiles ---------- */
  function binsOf(n) {
    if (arr(n.buckets).length) { let prev = isN(n.min) ? n.min : 0; const b = n.buckets.filter(x => x && isN(x.count)).map(x => { const from = isN(x.from) ? x.from : prev; prev = isN(x.to) ? x.to : isN(x.le) ? x.le : from + 1; return { a: from, b: prev, c: Math.max(0, x.count) }; }); return { bins: b, total: b.reduce((s, x) => s + x.c, 0) }; }
    const v = arr(n.values).filter(isN); if (!v.length) return { bins: [], total: 0 };
    const sorted = v.slice().sort((a, b) => a - b), q = p => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))], iqr = q(.75) - q(.25), lo = isN(n.min) ? n.min : sorted[0], hi = isN(n.max) ? n.max : sorted[sorted.length - 1];
    const raw = isN(n.bins) ? n.bins : iqr ? (hi - lo) / (2 * iqr / Math.cbrt(v.length)) : 12, sc = nice(lo, hi, clamp(Math.round(raw), 5, 40), n.unit), bins = sc.ticks.slice(0, -1).map((a, i) => ({ a, b: sc.ticks[i + 1], c: 0 }));
    v.forEach(x => { const i = clamp(Math.floor((x - sc.lo) / sc.step + 1e-9), 0, bins.length - 1); bins[i].c++; });
    return { bins, total: v.length, sorted };
  }
  function quantile(H, p) {
    if (H.sorted) { const k = (H.sorted.length - 1) * p, i = Math.floor(k); return H.sorted[i] + (H.sorted[Math.min(i + 1, H.sorted.length - 1)] - H.sorted[i]) * (k - i); }
    let acc = 0; for (const b of H.bins) { if (acc + b.c >= p * H.total) return b.a + (b.b - b.a) * (b.c ? (p * H.total - acc) / b.c : 0); acc += b.c; } return H.bins.length ? H.bins[H.bins.length - 1].b : 0;
  }
  function histogram(n, w, h, ctx) {
    const H = binsOf(n), L = tr(ctx), kids = head(n, w, ctx, H.total ? { text: `${fmt(H.total, { lang: ctx.lang })} ${L.samples}` } : null); if (!H.total) return empty(n, w, h, ctx, head(n, w, ctx));
    kids.forEach(k => { if (k.attrs.class === 'gx-pn-hv') k.attrs.class = 'gx-pn-m'; });
    const ps = (Array.isArray(n.percentiles) ? n.percentiles : [50, 95, 99]).filter(p => isN(p) && p > 0 && p < 100).map(p => ({ p, v: quantile(H, p / 100) })), lo = H.bins[0].a, hi = H.bins[H.bins.length - 1].b, y0 = 40 + Math.min(ps.length, 3) * 13, y1 = h - 26, x0 = 16, x1 = w - 16, X = v => x0 + (x1 - x0) * clamp((v - lo) / (hi - lo || 1), 0, 1), mx = Math.max(...H.bins.map(b => b.c)) || 1, cells = [];
    H.bins.forEach(b => { const x = X(b.a), ww = X(b.b) - x, hh = (y1 - y0) * b.c / mx, lvl = lvlOf(n, (b.a + b.b) / 2); kids.push(E('rect', { x: r1(x + .75), y: r1(y1 - hh), width: r1(Math.max(ww - 1.5, 1)), height: r1(hh), rx: Math.min(2, ww / 3), class: 'gx-pn-val mv' + (lvl && lvl !== 'ok' ? ' l-' + lvl : '') })); cells.push({ x, y: y0, w: ww, h: y1 - y0, b, lvl }); });
    kids.push(P(`M${x0},${y1}H${x1}`, 'gx-pn-base'));
    const sc = nice(lo, hi, Math.max(2, Math.floor((x1 - x0) / 70)), n.unit), tk = sc.ticks.filter(v => v >= lo - 1e-9 && v <= hi + 1e-9), tt = tickText(tk, sc.step, n, ctx);
    tk.forEach((v, i) => { const s = tt[i], hw = tw(ctx, s, 10, 500) / 2; kids.push(T(clamp(X(v), x0 + hw, x1 - hw), y1 + 16, s, 'gx-pn-ax')); });
    ps.slice(0, 3).forEach((q, i) => { const x = X(q.v), s = `p${String(q.p).replace('.', '')} ${show(n, q.v, ctx)}`, sw = tw(ctx, s, 11, 600), y = 48 + i * 13, end = x + 6 + sw > x1; kids.push(P(`M${r1(x)},${y - 8}V${y1}`, 'gx-pn-pct'), T(end ? x - 5 : x + 5, y, s, 'gx-pn-tag b', end ? 'end' : 'start')); });
    const rng = b => `${show(n, b.a, ctx)} – ${show(n, b.b, ctx)}`;
    return Object.assign({ kids, aria: `${H.total} ${L.samples}, ${ps.map(q => `p${q.p} ${show(n, q.v, ctx)}`).join(', ')}` }, pick(cells, (c, i) => cellHit(i, c, rng(c.b), [{ val: fmt(c.b.c, { lang: ctx.lang }), label: L.count }, { val: share(c.b.c / H.total, ctx), label: '' }])));
  }

  /* ---------- tabla con celdas de color, barras y tendencias ---------- */
  const colsOf = n => { const data = arr(n.data), given = arr(n.columns); return (given.length ? given : data[0] && !Array.isArray(data[0]) ? Object.keys(data[0]) : arr(data[0]).map((_, i) => String(i + 1))).map((c, i) => { const o = typeof c === 'string' ? { label: c, key: c } : Object.assign({}, c); o.key = o.key != null ? o.key : o.label; o.get = r => (Array.isArray(r) ? r[i] : r && r[o.key]); const v = data.map(o.get); o.num = v.some(isN) && v.every(x => x == null || isN(x)); o.type = o.type || (v.some(Array.isArray) ? 'spark' : o.num ? 'number' : 'text'); if (o.num) { o.lo = isN(o.min) ? o.min : Math.min(0, ...v.filter(isN)); o.hi = isN(o.max) ? o.max : Math.max(...v.filter(isN)); } return o; }); };
  const cellText = (c, v, ctx) => (v == null ? '—' : Array.isArray(v) ? fmt(v.filter(isN).slice(-1)[0], { unit: c.unit, dec: c.decimals, lang: ctx.lang }) : c.type === 'delta' && isN(v) ? fmtDelta(v, ctx.lang).text : isN(v) ? fmt(v, { unit: c.unit, dec: c.decimals, lang: ctx.lang }) : S(v));
  function datatable(n, w, h, ctx) {
    const data = arr(n.data).filter(Boolean), every = colsOf(n); let kids = head(n, w, ctx), cols = every; if (!data.length || !cols.length) return empty(n, w, h, ctx, kids);
    const words = new Set(); cols.filter(c => c.type === 'status').forEach(c => data.forEach(r => { if (c.get(r) != null) words.add(S(c.get(r))); })); const defs = stateDefs(n, [...words]), seen = (c, r) => (c.type === 'status' && c.get(r) != null ? defs.get(S(c.get(r))).label : cellText(c, c.get(r), ctx));
    const top = 62, rh = 26, R = rowsOf(data, h - top - 8, rh);
    const need = every.map(c => Math.max(tw(ctx, S(c.label), 10.5, 600), ...R.rows.map(r => tw(ctx, seen(c, r), 12, 600) + (c.type === 'color' ? 12 : c.type === 'status' ? 14 : c.type === 'bar' ? 64 : c.type === 'spark' ? 58 : 0)))), least = c => { const x = need[every.indexOf(c)]; return c.num || c.type === 'spark' || c.type === 'bar' ? x : Math.min(x, 72); };
    /* no caben todas: ceden el sitio las tendencias y después las últimas; siguen en el tooltip y en la tabla de datos */
    const tight = () => cols.reduce((a, c) => a + least(c), (cols.length - 1) * 12) > w - 32; while (cols.length > 2 && tight()) { const sp = cols.find((c, i) => i && c.type === 'spark') || cols[cols.length - 1]; cols = cols.filter(c => c !== sp); }
    if (cols.length < every.length) kids = head(n, w, ctx, { text: `+${every.length - cols.length} ${tr(ctx).colsN}` }).map(k => { if (k.attrs.class === 'gx-pn-hv') k.attrs.class = 'gx-pn-m'; return k; });
    const free = w - 32 - (cols.length - 1) * 12, want = cols.map(c => need[every.indexOf(c)]), sum = want.reduce((a, b) => a + b, 0);
    /* si sobra sitio, para la primera columna y las barras; si falta, encogen los textos antes que las cifras */
    let ww = want.slice(); if (sum <= free) { const g = cols.map((c, i) => (i === 0 ? 1.4 : c.type === 'bar' || c.type === 'spark' ? 1 : .25)), t = g.reduce((a, b) => a + b, 0); ww = want.map((x, i) => x + (free - sum) * g[i] / t); } else { const tx = cols.map((c, i) => (c.num ? 0 : want[i])), t = tx.reduce((a, b) => a + b, 0) || 1, over = sum - free; ww = want.map((x, i) => Math.max(28, x - over * (t > 1 ? tx[i] / t : x / sum))); }
    let x = 16; const cells = [];
    cols.forEach((c, i) => { c.x = x; c.w = ww[i]; x += ww[i] + 12; const e = c.num && c.type !== 'bar'; kids.push(T(e ? c.x + c.w : c.x, 48, fit(ctx, S(c.label), c.w, 10.5, 600), 'gx-pn-th', e ? 'end' : 'start')); });
    kids.push(P(`M16,${top - 7}H${w - 16}`, 'gx-pn-base'));
    R.rows.forEach((r, j) => {
      const y = top + rh * j, my = y + rh / 2 + 1; if (j) kids.push(P(`M16,${y - .5}H${w - 16}`, 'gx-pn-grid'));
      cols.forEach(c => {
        const v = c.get(r), s = cellText(c, v, ctx), lvl = isN(v) ? levelOf(v, c.thresholds, c.good) : '';
        if (c.type === 'bar' && isN(v)) { const tx = Math.min(tw(ctx, s, 12, 600), c.w * .6), bw = Math.max(12, c.w - tx - 8); kids.push(E('rect', { x: r1(c.x), y: r1(my - 4), width: r1(bw), height: 8, rx: 2.5, class: 'gx-pn-track' }), E('rect', { x: r1(c.x), y: r1(my - 4), width: r1(bw * clamp((v - c.lo) / (c.hi - c.lo || 1), 0, 1)), height: 8, rx: 2.5, class: 'gx-pn-val mv' + (lvl ? ' l-' + lvl : '') }), T(c.x + c.w, my + 4, s, 'gx-pn-n', 'end')); }
        else if (c.type === 'spark' && Array.isArray(v)) { const p = v.filter(isN); if (p.length > 1) { const tx = tw(ctx, s, 12, 600), pts = sparkPts(p.length > 60 ? thin(p, i => i, 30).map(q => q[1]) : p, c.x, c.x + c.w - tx - 8, my - 7, my + 7); kids.push(P(sparkD(pts), 'gx-pn-line thin'), T(c.x + c.w, my + 4, s, 'gx-pn-n', 'end')); } }
        else if (c.type === 'status' && v != null) { const d = defs.get(S(v)); kids.push(E('g', { class: 'gx-pn-s ' + d.cls, style: d.css }, [E('circle', { cx: r1(c.x + 5), cy: my, r: 4, class: 'gx-pn-bar' })]), T(c.x + 14, my + 4, fit(ctx, d.label, c.w - 14, 12, 500), 'gx-pn-l', 'start')); }
        else {
          if (c.type === 'color' && isN(v)) kids.push(E('rect', { x: r1(c.x + c.w - Math.min(c.w, tw(ctx, s, 12, 600) + 12)), y: r1(y + 3), width: r1(Math.min(c.w, tw(ctx, s, 12, 600) + 12)), height: rh - 6, rx: 4, class: lvl ? 'gx-pn-bg l-' + lvl : 'gx-pn-h ' + heatClass(v, c.lo, c.hi) }));
          const d = c.type === 'delta' && isN(v) ? deltaTone(fmtDelta(v, ctx.lang), c.good) : '', e = c.num, pad = c.type === 'color' ? 6 : 0;
          kids.push(T(e ? c.x + c.w - pad : c.x, my + 4, fit(ctx, s, c.w - pad, 12, c.num ? 600 : 500), c.type === 'color' && !lvl && isN(v) ? 'gx-pn-ht b ' + heatClass(v, c.lo, c.hi) : c.type === 'delta' ? 'gx-kpi-c' + d : c.num ? 'gx-pn-n' : 'gx-pn-l', e ? 'end' : 'start'));
        }
      });
      cells.push({ x: 8, y, w: w - 16, h: rh, r });
    });
    if (R.more) kids.push(moreText(R.more, top + rh * R.rows.length + 18, ctx));
    return Object.assign({ kids, aria: `${data.length} ${tr(ctx).rows}: ${data.slice(0, 5).map(r => cols.map(c => cellText(c, c.get(r), ctx)).join(' ')).join('; ')}` }, pick(cells, (c, i) => cellHit(i, c, cellText(cols[0], cols[0].get(c.r), ctx), every.slice(1).map(k => ({ val: cellText(k, k.get(c.r), ctx), label: S(k.label), lvl: isN(k.get(c.r)) ? levelOf(k.get(c.r), k.thresholds, k.good) : '' })))));
  }

  /* ---------- registro (logs) ---------- */
  const LOG = [[/^(f(atal)?|e(rr(or)?)?|crit(ical)?|panic)$/i, 'crit', 'ERR'], [/^w(arn(ing)?)?$/i, 'warn', 'WRN'], [/^(i(nfo)?|notice)$/i, 'info', 'INF'], [/^(d(ebug)?|t(race)?)$/i, 'none', 'DBG']];
  const logLine = x => {
    if (typeof x !== 'string') x = x || {}; else { const m = /^\s*(\d[\d:.TZ-]*(?:\s\d\d:\d\d(?::\d\d)?)?)?\s*\[?(fatal|error|err|critical|warning|warn|info|notice|debug|trace)?\]?[:\s]\s*(.*)$/i.exec(x) || [0, '', '', x]; x = { time: m[1], level: m[2], text: m[3] }; }
    const l = LOG.find(q => q[0].test(S(x.level))) || [0, 'none', x.level ? S(x.level).slice(0, 3).toUpperCase() : '']; let t = S(x.time); if (/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/.test(t)) t = t.slice(11, 19); else if (isN(x.time)) t = when(x.time, 1, {}).slice(-8);
    return { t, tone: l[1], tag: l[2], text: S(x.text != null ? x.text : x.message), src: S(x.source || '') };
  };
  function logs(n, w, h, ctx) {
    const all = arr(n.lines), kids = head(n, w, ctx), L = tr(ctx); if (!all.length) return empty(n, w, h, ctx, kids);
    const top = 38, rh = 19, max = Math.max(1, Math.floor((h - top - 8) / rh)), rows = all.slice(-(all.length > max ? max : all.length)).map(logLine), hid = all.length - rows.length, cells = [];
    if (hid > 0) kids.push(T(w - 16, 24, `+${fmt(hid, { lang: ctx.lang })} ${L.earlier}`, 'gx-pn-m', 'end'));
    const tw0 = Math.max(0, ...rows.map(r => tw(ctx, r.t, 10.5, 400, true))), tx = 22 + tw0 + (tw0 ? 8 : 0), mx = tx + 30;
    rows.forEach((r, i) => {
      const y = top + rh * i; if (r.tone === 'crit' || r.tone === 'warn') kids.push(E('rect', { x: 10, y, width: w - 20, height: rh - 1, rx: 3, class: 'gx-pn-bg l-' + r.tone }));
      kids.push(E('rect', { x: 12, y: y + 3, width: 3, height: rh - 7, rx: 1.5, class: 'gx-pn-lv l-' + r.tone }), T(22, y + 13, r.t, 'gx-pn-mono m', 'start'), T(tx, y + 13, r.tag, 'gx-pn-mono b', 'start'));
      const src = r.src ? fit(ctx, r.src, (w - mx) * .4, 10.5, 400, true) : '', sw = src ? tw(ctx, src, 10.5, 400, true) + 9 : 0, msg = fit(ctx, r.text, w - 14 - mx - sw, 10.5, 400, true);
      if (src) kids.push(T(mx, y + 13, src, 'gx-pn-mono m', 'start')); kids.push(T(mx + sw, y + 13, msg, 'gx-pn-mono', 'start'));
      cells.push({ x: 10, y, w: w - 20, h: rh, r });
    });
    const c = k => rows.filter(r => r.tone === k).length;
    return Object.assign({ kids, aria: `${all.length} ${L.rows}, ${c('crit')} ${lvlName('crit', ctx)}, ${c('warn')} ${lvlName('warn', ctx)}` }, pick(cells, (q, i) => cellHit(i, q, [q.r.t, q.r.tag, q.r.src].filter(Boolean).join(' · '), [], [{ label: q.r.text }])));
  }

  /* ---------- traza: cascada o llamas ---------- */
  function spansOf(n) {
    const src = arr(n.spans).filter(s => s && (isN(s.start) || ms(s.start) != null)), byId = new Map(), num = v => (isN(v) ? v : ms(v));
    const all = src.map((s, i) => { const a = num(s.start), d = isN(s.duration) ? s.duration : num(s.end) != null ? num(s.end) - a : 0, o = { i, id: s.id != null ? S(s.id) : '#' + i, label: S(s.label || s.name), svc: S(s.service), a, d: Math.max(0, d), par: s.parent != null ? S(s.parent) : null, err: !!s.error || tone(s.tone || 'info') === 'crit', kids: [], depth: isN(s.depth) ? s.depth : 0 }; byId.set(o.id, o); return o; });
    const roots = all.filter(o => { const p = o.par != null && byId.get(o.par); if (p && p !== o) { p.kids.push(o); return false; } return true; }), out = [], seen = new Set();
    const go = (o, dep) => { if (seen.has(o)) return; seen.add(o); if (o.par != null) o.depth = dep; out.push(o); o.kids.sort((x, y) => x.a - y.a).forEach(c => go(c, o.depth + 1)); }; roots.forEach(r => go(r, 0)); all.forEach(o => { if (!seen.has(o)) { o.depth = 0; out.push(o); } });
    const lo = Math.min(...out.map(o => o.a)), hi = Math.max(...out.map(o => o.a + o.d)); return { spans: out, lo, hi: hi > lo ? hi : lo + 1, svcs: [...new Set(out.map(o => o.svc))] };
  }
  function trace(n, w, h, ctx) {
    const Q = spansOf(n), kids = head(n, w, ctx, Q.spans.length ? { text: span(Q.hi - Q.lo, ctx) } : null); if (!Q.spans.length) return empty(n, w, h, ctx, head(n, w, ctx));
    const css = s => { const i = Q.svcs.indexOf(s); return '--s:' + (Q.svcs.length < 2 ? 'var(--gx-c,var(--gx-accent))' : i < 5 ? `var(--gx-p${i})` : 'var(--gx-faint)'); };
    const leg = Q.svcs.length > 1 ? legend(Q.svcs.map((s, i) => ({ i, label: s || '—', css: css(s) })), w, ctx, 1) : { h: 0, draw: () => [] }, flame = n.plot === 'flame', top = 58, bottom = h - 8 - leg.h, cells = [];
    const names = Q.spans.map(o => Math.min(o.depth, 6) * 10 + tw(ctx, o.label, 11.5, 500)), lw = flame ? 0 : Math.min(w * .36, Math.max(...names)), x0 = 16 + (flame ? 0 : lw + 12), x1 = w - 16, X = t => x0 + (x1 - x0) * (t - Q.lo) / (Q.hi - Q.lo);
    const sc = nice(0, Q.hi - Q.lo, Math.max(2, Math.floor((x1 - x0) / 80)), 'ms'); sc.ticks.filter(t => t <= Q.hi - Q.lo).forEach((t, i) => { const x = X(Q.lo + t), s = span(t, ctx), hw = tw(ctx, s, 10, 500); if (x + hw / 2 > x1 + 4) return; kids.push(P(`M${r1(x)},50V${bottom}`, 'gx-pn-grid'), T(i ? x : x0, 45, s, 'gx-pn-ax', i ? 'middle' : 'start')); });
    const bar = (o, x, y, ww, bh) => E('g', { class: 'gx-pn-s', 'data-s': Q.svcs.indexOf(o.svc), style: css(o.svc) }, [E('rect', { x: r1(x), y: r1(y), width: r1(ww), height: r1(bh), rx: Math.min(3, ww / 2), class: 'gx-pn-bar' + (o.err ? ' err' : '') })]);
    if (flame) {
      const deep = Math.max(...Q.spans.map(o => o.depth)) + 1, rh = clamp((bottom - top) / deep, 18, 30);
      Q.spans.forEach(o => { const y = top + o.depth * rh, x = X(o.a), ww = Math.max(X(o.a + o.d) - x - 1.5, 1); if (y + rh > bottom + 1) return; const g = bar(o, x, y, ww, rh - 2); g.children[0].attrs.class += ' soft'; g.children.push(E('rect', { x: r1(x), y: r1(y), width: Math.min(3, ww), height: rh - 2, rx: 1, class: 'gx-pn-bar' + (o.err ? ' err' : '') })); const s = `${o.err ? '◆ ' : ''}${o.label} ${span(o.d, ctx)}`; if (ww > 34) g.children.push(T(x + 8, y + rh / 2 + 3, fit(ctx, s, ww - 12, 11, 500), 'gx-pn-sl', 'start')); kids.push(g); cells.push({ x, y, w: ww + 1.5, h: rh, o }); });
    } else {
      const rh = clamp((bottom - top) / Q.spans.length, 18, 28), R = rowsOf(Q.spans, bottom - top, rh);
      R.rows.forEach((o, i) => {
        const y = top + rh * i, my = y + rh / 2, x = X(o.a), ww = Math.max(X(o.a + o.d) - x, 2), ind = Math.min(o.depth, 6) * 10, s = span(o.d, ctx), sw = tw(ctx, s, 10.5, 600), bh = Math.min(14, rh - 6);
        kids.push(T(16 + ind, my + 4, fit(ctx, o.label, lw - ind, 11.5, 500), 'gx-pn-l' + (o.err ? ' err' : ''), 'start'), bar(o, x, my - bh / 2, ww, bh));
        const lw1 = sw + (o.err ? 12 : 0), right = x + ww + 6 + lw1 <= x1 + 4, inn = !right && ww > lw1 + 12 && bh >= 11; kids.push(T(right ? x + ww + 6 : inn ? x + ww - 5 : x - 6, my + 4, (o.err ? '◆ ' : '') + s, inn ? 'gx-pn-in' : 'gx-pn-tag' + (o.err ? ' l-crit' : ''), right ? 'start' : 'end')); cells.push({ x: 8, y, w: w - 16, h: rh, o });
      });
      if (R.more) kids.push(moreText(R.more, top + rh * R.rows.length + rh / 2 + 4, ctx));
    }
    kids.push(...leg.draw(h - leg.h - 6)); const L = tr(ctx), slow = Q.spans.filter(o => !o.kids.length).sort((a, b) => b.d - a.d)[0];
    return Object.assign({ kids, aria: `${Q.spans.length} spans, ${span(Q.hi - Q.lo, ctx)}${slow ? `, ${L.max} ${slow.label} ${span(slow.d, ctx)}` : ''}${Q.spans.some(o => o.err) ? `, ${Q.spans.filter(o => o.err).length} error` : ''}` }, pick(cells, (c, i) => cellHit(i, c, c.o.label, [{ val: span(c.o.d, ctx), label: c.o.svc, css: css(c.o.svc) }, { val: '+' + span(c.o.a - Q.lo, ctx), label: L.start }, { val: share(c.o.d / (Q.hi - Q.lo), ctx), label: L.total }], c.o.err ? [{ tone: 'crit', label: 'error' }] : [])));
  }

  /* ---------- embudo ---------- */
  function funnel(n, w, h, ctx) {
    const items = arr(n.items).filter(x => x && isN(x.value)), kids = head(n, w, ctx, items.length > 1 && items[0].value ? { text: share(items[items.length - 1].value / items[0].value, ctx) } : null), L = tr(ctx); if (!items.length) return empty(n, w, h, ctx, head(n, w, ctx));
    const top = 40, rh = clamp((h - top - 10) / items.length, 34, 56), R = rowsOf(items, h - top - 10, rh), mx = Math.max(...items.map(x => x.value)) || 1, cells = [], pc = v => share(v, ctx);
    const drops = items.map((x, i) => (i && items[i - 1].value ? 1 - x.value / items[i - 1].value : 0)), worst = drops.indexOf(Math.max(...drops)), x1 = w - 16;
    R.rows.forEach((x, i) => {
      const y = top + rh * i, bh = Math.min(14, rh - 24), ww = (x1 - 16) * Math.max(0, x.value) / mx, v = show(n, x.value, ctx), of = i && items[0].value ? pc(x.value / items[0].value) : '', vw = tw(ctx, v, 12, 700), bad = i && i === worst && drops[i] > 0;
      const loss = i && drops[i] > 0 ? `${bad ? '▼ ' : '−'}${pc(drops[i])}` : '', lw = loss ? tw(ctx, loss, 11, 600) + 12 : 0, ow = of ? tw(ctx, of, 11, 500) + 10 : 0;
      kids.push(T(16, y + 12, fit(ctx, x.label, x1 - 16 - vw - ow - lw - 12, 12, 500), 'gx-pn-l', 'start'), T(x1, y + 12, v, 'gx-pn-n b', 'end'));
      if (of) kids.push(T(x1 - vw - 10, y + 12, of, 'gx-pn-m', 'end')); if (loss) kids.push(T(x1 - vw - ow - 10, y + 12, loss, 'gx-pn-tag' + (bad ? ' l-crit' : ''), 'end'));
      if (i) { const pw = (x1 - 16) * Math.max(0, items[i - 1].value) / mx; if (pw > ww) kids.push(E('rect', { x: 16, y: r1(y + 18), width: r1(pw), height: r1(bh), rx: 3, class: 'gx-pn-lost mv' })); }
      kids.push(E('rect', { x: 16, y: r1(y + 18), width: r1(Math.max(ww, 2)), height: r1(bh), rx: 3, class: 'gx-pn-val mv' })); cells.push({ x: 8, y, w: w - 16, h: rh, x0: x, i });
    });
    if (R.more) kids.push(moreText(R.more, top + rh * R.rows.length + 16, ctx));
    return Object.assign({ kids, aria: items.map((x, i) => `${x.label} ${show(n, x.value, ctx)}${i && items[0].value ? ` (${pc(x.value / items[0].value)})` : ''}`).join(', ') }, pick(cells, (c, i) => cellHit(i, c, S(c.x0.label), [{ val: show(n, c.x0.value, ctx), label: '' }].concat(c.i ? [{ val: items[0].value ? pc(c.x0.value / items[0].value) : '—', label: L.ofFirst }, { val: items[c.i - 1].value ? pc(c.x0.value / items[c.i - 1].value) : '—', label: L.ofPrev }] : []))));
  }

  /* ---------- dispersión ---------- */
  function scatter(n, w, h, ctx) {
    const pts = arr(n.points).map((p, i) => (Array.isArray(p) ? { x: p[0], y: p[1], label: S(p[2]), i } : Object.assign({}, p, { i, label: S(p && p.label) }))).filter(p => isN(p.x) && isN(p.y)), kids = head(Object.assign({}, n, { unit: '' }), w, ctx); if (!pts.length) return empty(n, w, h, ctx, kids);
    const groups = [...new Set(pts.map(p => S(p.group)))], gi = p => groups.indexOf(S(p.group)), css = i => '--s:' + (groups.length < 2 ? 'var(--gx-c,var(--gx-accent))' : i < 5 ? `var(--gx-p${i})` : 'var(--gx-faint)'), leg = groups.length > 1 ? legend(groups.map((g, i) => ({ i, label: g || '—', css: css(i) })), w, ctx, 1) : { h: 0, draw: () => [] };
    const nx = { unit: n.xUnit, decimals: n.xDecimals }, ny = { unit: n.unit, decimals: n.decimals }, rng = (k, a, b) => { let lo = Infinity, hi = -Infinity; pts.forEach(p => { if (p[k] < lo) lo = p[k]; if (p[k] > hi) hi = p[k]; }); if (lo >= 0 && lo < hi * .4) lo = 0; return [isN(a) ? a : lo, isN(b) ? b : hi]; };
    const [ya, yb] = rng('y', n.min, n.max), [xa, xb] = rng('x', n.xMin, n.xMax), yt = n.yLabel ? 14 : 0, y0 = 40 + yt, y1 = h - 26 - (n.xLabel ? 14 : 0) - (leg.h ? leg.h + 2 : 0), sy = nice(ya, yb, clamp(Math.floor((y1 - y0) / 40), 2, 5), n.unit), ly = tickText(sy.ticks, sy.step, ny, ctx), x0 = Math.round(24 + Math.max(...ly.map(s => tw(ctx, s, 10, 500)))), x1 = w - 18, sx = nice(xa, xb, Math.max(2, Math.floor((x1 - x0) / 80)), n.xUnit), lx = tickText(sx.ticks, sx.step, nx, ctx);
    const X = v => x0 + (x1 - x0) * clamp((v - sx.lo) / (sx.hi - sx.lo || 1), 0, 1), Y = v => y1 - (y1 - y0) * clamp((v - sy.lo) / (sy.hi - sy.lo || 1), 0, 1);
    if (n.yLabel) kids.push(T(16, y0 - 12, fit(ctx, n.yLabel, w - 32, 10, 500), 'gx-pn-ax', 'start')); if (n.xLabel) kids.push(T(x1, y1 + 29, fit(ctx, n.xLabel, x1 - x0, 10, 500), 'gx-pn-ax', 'end'));
    sy.ticks.forEach((v, i) => kids.push(P(`M${x0},${r1(Y(v))}H${x1}`, i ? 'gx-pn-grid' : 'gx-pn-base'), T(x0 - 8, Y(v) + 3.5, ly[i], 'gx-pn-ax', 'end'))); sx.ticks.forEach((v, i) => kids.push(T(clamp(X(v), x0, x1 - tw(ctx, lx[i], 10, 500) / 2 + 8), y1 + 16, lx[i], 'gx-pn-ax')));
    arr(n.thresholds).filter(isN).forEach((v, i) => { if (v >= sy.lo && v <= sy.hi) kids.push(P(`M${x0},${r1(Y(v))}H${x1}`, 'gx-pn-ref l-' + ['warn', 'crit'][i]), T(x0 + 5, Y(v) - 4, `${lvlName(['warn', 'crit'][i], ctx)} ${show(ny, v, ctx)}`, 'gx-pn-tag', 'start')); });
    /* miles de puntos: uno por celda de 3 px, que es lo que el ojo separa */
    let ms0 = 0; pts.forEach(p => { if (isN(p.size) && p.size > ms0) ms0 = p.size; }); const seen = new Set(), draw = [], used = [];
    pts.forEach(p => { p.px = X(p.x); p.py = Y(p.y); p.r = ms0 ? 4 + 11 * Math.sqrt(Math.max(0, p.size || 0) / ms0) : pts.length > 400 ? 2.5 : 4; if (pts.length > 800) { const k = `${Math.round(p.px / 3)},${Math.round(p.py / 3)},${gi(p)}`; if (seen.has(k)) return; seen.add(k); } draw.push(p); });
    draw.slice().sort((a, b) => b.r - a.r).forEach(p => kids.push(E('g', { class: 'gx-pn-s', 'data-s': gi(p), style: safeColor(p.color) ? '--s:' + safeColor(p.color) : css(gi(p)) }, [E('circle', { cx: r1(p.px), cy: r1(p.py), r: r1(p.r), class: 'gx-pn-pt' })])));
    /* nombres sueltos: los que caben sin pisar otro nombre ni otro punto */
    if (draw.length <= 60) draw.filter(p => p.label).sort((a, b) => b.r - a.r || b.y - a.y).forEach(p => { const lw = tw(ctx, p.label, 10.5, 500), opt = [[p.px + p.r + 4, p.py + 3.5, 'start', p.px + p.r + 4], [p.px - p.r - 4, p.py + 3.5, 'end', p.px - p.r - 4 - lw]].find(o => o[3] > x0 && o[3] + lw < x1 + 6 && used.every(u => o[3] > u.x + u.w || o[3] + lw < u.x || Math.abs(u.y - o[1]) > 12) && draw.every(q => q === p || q.px + q.r < o[3] || q.px - q.r > o[3] + lw || Math.abs(q.py - p.py) > q.r + 6)); if (opt) { used.push({ x: opt[3], w: lw, y: opt[1] }); kids.push(T(opt[0], opt[1], p.label, 'gx-pn-tag', opt[2])); } });
    kids.push(...leg.draw(h - leg.h - 6)); const L = tr(ctx);
    const hit = i => { const p = draw[i]; return p ? { key: i, i, x: p.px, y: p.py, y0, y1, noLine: true, dots: [{ x: p.px, y: p.py, r: p.r + 2, css: css(gi(p)) }], title: p.label || S(p.group), rows: [{ val: show(ny, p.y, ctx), label: S(n.yLabel || 'y') }, { val: show(nx, p.x, ctx), label: S(n.xLabel || 'x') }].concat(isN(p.size) ? { val: fmt(p.size, { unit: n.sizeUnit, lang: ctx.lang }), label: S(n.sizeLabel) } : []) } : null; };
    return { kids, len: draw.length, start: 0, hit, aria: `${pts.length} ${L.samples}; ${S(n.xLabel || 'x')} ${show(nx, xa, ctx)}–${show(nx, xb, ctx)}, ${S(n.yLabel || 'y')} ${show(ny, ya, ctx)}–${show(ny, yb, ctx)}`, probe: (x, y) => { let b = -1, d = 24 * 24; draw.forEach((p, i) => { const q = (p.px - x) * (p.px - x) + (p.py - y) * (p.py - y); if (q < d) { d = q; b = i; } }); return b < 0 ? null : hit(b); }, drawn: draw.length };
  }

  /* ---------- presupuesto de error de un SLO ---------- */
  function budget(n) { const goal = isN(n.target) ? n.target : 99.9, v = isN(n.value) ? n.value : null, room = 100 - goal, left = v == null ? null : room > 0 ? (v - goal) / room : v >= 100 ? 1 : 0, win = dur(n.window) || 30 * DAY; return { goal, v, left, win, total: win * room / 100 }; }
  function slo(n, w, h, ctx) {
    const B = budget(n), L = tr(ctx), en = ctx.lang === 'en', pct = x => fmt(x, { unit: '%', lang: ctx.lang, dec: isN(n.decimals) ? n.decimals : (String(x).split('.')[1] || '').length > 2 ? 2 : undefined }), lvl = B.left == null ? '' : B.left <= 0 ? 'crit' : B.left < .25 ? 'warn' : 'ok';
    const kids = head(Object.assign({}, n, { unit: '', subtitle: '' }), w, ctx, { text: B.v == null ? '—' : pct(B.v) }); kids.push(T(16, 41, fit(ctx, `${L.objective} ${pct(B.goal)} · ${span(B.win, ctx)}`, w - 32, 11, 400), 'gx-pn-m', 'start')); if (B.left == null) return empty(n, w, h, ctx, kids);
    const big = `${Math.round(clamp(B.left, -9.99, 1) * 100)}%`, bw = tw(ctx, big, 26, 700), tx = 16 + bw + 8, lostMs = B.total * (1 - B.left);
    kids.push(T(16, 74, big.replace('-', '−'), 'gx-pn-big', 'start', { style: 'font-size:26px' }), T(tx, 65, fit(ctx, (B.left <= 0 ? L.over + ': ' : '') + L.budget, w - 16 - tx, 11, 500), 'gx-pn-m', 'start'),
      T(tx, 78, fit(ctx, B.left > 0 ? `${L.left} ${span(B.total * B.left, ctx)} ${L.of} ${span(B.total, ctx)}` : `${span(lostMs, ctx)} ${L.used} ${L.of} ${span(B.total, ctx)}`, w - 16 - tx, 11, 600), 'gx-pn-n', 'start'),
      E('rect', { x: 16, y: 88, width: w - 32, height: 10, rx: 4, class: 'gx-pn-track' }), E('rect', { x: 16, y: 88, width: r1((w - 32) * clamp(B.left, 0, 1)), height: 10, rx: 4, class: 'gx-pn-val mv l-' + lvl }));
    if (lvl !== 'ok') kids.push(T(w - 16, 74, `${LV_MARK[lvl]} ${lvlName(lvl, ctx)}`, 'gx-pn-mark sm l-' + lvl, 'end'));
    if (isN(n.burn)) kids.push(T(w - 16, 41, `${L.burn} ${fmt(n.burn, { lang: ctx.lang })}×`, 'gx-pn-n', 'end'));
    const v = arr(n.values).map(x => (isN(x) ? x : null)), y0 = 112, y1 = h - 22, x0 = 16, x1 = w - 16, len = v.length, aria = `${pct(B.v)}, ${L.objective} ${pct(B.goal)}, ${L.budget} ${big}, ${lvl === 'ok' ? L.ok : lvlName(lvl, ctx)}`;
    if (len < 2 || y1 - y0 < 24) return { kids, aria, probe: () => null };
    const X = axisOf(n, len), px = i => x0 + (x1 - x0) * i / (len - 1), lo = Math.min(0, ...v.filter(isN)), Y = q => y1 - (y1 - y0) * (clamp(q, lo, 100) - lo) / (100 - lo), rs = runs(thin(v, px, x1 - x0).map(p => p && [p[0], Y(p[1])]));
    kids.push(P(`M${x0},${r1(Y(0))}H${x1}`, 'gx-pn-base'), P(`M${x0},${r1(Y(100))}L${x1},${r1(Y(0))}`, 'gx-pn-ref'), E('g', { style: `--s:var(--l-${lvl})` }, [P(rs.map(r => dLine(r) + `V${r1(Y(0))}H${r1(r[0][0])}Z`).join(''), 'gx-pn-area'), P(rs.map(r => dLine(r)).join(''), 'gx-pn-line')]), ...axisText(xTicks(X, (f, i) => (i != null ? px(i) : x0 + (x1 - x0) * f), x0, x1, y1, ctx), h - 7));
    const hit = i => (i < 0 || i >= len ? null : { key: X.key(i), i, x: px(i), y0, y1, dots: v[i] == null ? [] : [{ x: px(i), y: Y(v[i]), css: `--s:var(--l-${lvl})` }], title: X.name(i, ctx), rows: [{ val: v[i] == null ? '—' : fmt(v[i], { unit: '%', lang: en ? 'en' : 'es' }), label: L.budget }] });
    return { kids, aria, axis: X.kind === 'index' ? null : X.kind, len, start: len - 1, hit, at: k => hit(X.find(k)), probe: (x, y) => (y < y0 - 6 ? null : hit(clamp(Math.round((x - x0) / (x1 - x0) * (len - 1)), 0, len - 1))) };
  }

  /* ---------- calendario de actividad ---------- */
  function daysOf(n) {
    const m = new Map(); arr(n.days).forEach(d => { const t = ms(d && d.date), v = d && (isN(d.value) ? d.value : d.count); if (t != null && isN(v)) m.set(Math.floor(t / DAY), v); }); const a = ms(n.from); if (a != null) arr(n.values).forEach((v, i) => { if (isN(v)) m.set(Math.floor(a / DAY) + i, v); });
    if (!m.size) return null; let lo = Infinity, hi = -Infinity; m.forEach((_, k) => { if (k < lo) lo = k; if (k > hi) hi = k; }); hi = Math.min(hi, lo + 3660); const wd = d => (d + 3) % 7; /* el día 0 (1-1-1970) fue jueves; la semana empieza en lunes */ return { m, lo, hi, first: lo - wd(lo), weeks: Math.floor((hi - (lo - wd(lo))) / 7) + 1, wd };
  }
  function calendar(n, w, h, ctx) {
    const C = daysOf(n), L = tr(ctx); if (!C) return empty(n, w, h, ctx, head(n, w, ctx)); let sum = 0, peak = null, lo = Infinity, hi = 0; C.m.forEach((v, k) => { sum += v; if (v > 0 && v < lo) lo = v; if (peak == null || v > hi) { hi = v; peak = k; } });
    const kids = head(n, w, ctx, { text: `${show(n, sum, ctx)}` }), x0 = 34, y0 = 58, fitW = Math.floor((w - 16 - x0) / 9), weeks = Math.min(C.weeks, fitW), skip = C.weeks - weeks, s = Math.min((w - 16 - x0) / weeks, (h - y0 - 34) / 7, 24), cells = [], mons = []; let lastM = -1;
    [0, 2, 4].forEach(i => kids.push(T(x0 - 8, y0 + s * i + s / 2 + 3.5, L.wd[i], 'gx-pn-ax', 'end')));
    for (let c = 0; c < weeks; c++) for (let d = 0; d < 7; d++) {
      const day = C.first + (c + skip) * 7 + d; if (day < C.lo || day > C.hi) continue; const v = C.m.get(day), x = x0 + s * c, y = y0 + s * d, dt = new Date(day * DAY), mo = dt.getUTCMonth();
      if (mo !== lastM) { mons.push({ x, s: L.months[mo] }); lastM = mo; }
      kids.push(E('rect', { x: r1(x), y: r1(y), width: r1(s - 2), height: r1(s - 2), rx: 2, class: 'gx-pn-h ' + (!v ? 'h-' : heatClass(v, 0, hi)) })); cells.push({ x, y, w: s, h: s, v: v == null ? 0 : v, day });
    }
    /* el nombre de un mes cortado cede el sitio al del siguiente */
    if (mons.length > 1 && mons[1].x - mons[0].x < 26) mons.shift(); let lastX = -99; mons.forEach(m => { if (m.x - lastX > 26 && m.x + 20 < w) { kids.push(T(m.x, y0 - 7, m.s, 'gx-pn-ax', 'start')); lastX = m.x; } });
    const date = d => when(d * DAY, -DAY, ctx); kids.push(...heatKey(n, 0, hi, w, h - 20, ctx), T(16, h - 11, fit(ctx, `${L.peak} ${show(n, hi, ctx)} · ${date(peak)}`, w - 190, 11, 500), 'gx-pn-m', 'start'));
    return Object.assign({ kids, aria: `${L.total} ${show(n, sum, ctx)}, ${L.peak} ${show(n, hi, ctx)} (${date(peak)})` }, pick(cells, (c, i) => Object.assign(cellHit(i, c, date(c.day), [{ val: show(n, c.v, ctx), label: '' }]), { key: c.day * DAY })));
  }

  /* ---------- tamaños por defecto y registro ---------- */
  const HGT = (base, per, list, min, max) => clamp(base + per * list, min, max);
  const PANELS = {
    timeseries: { draw: timeseries, size: n => [420, 216 + (arr(n.series).length > 1 ? 24 : 0)], span: 6 },
    stat: { draw: stat, size: n => [212, arr(n.spark).length > 1 ? 122 : 98], span: 3 },
    bargauge: { draw: bargauge, size: n => [360, HGT(50, 32, arr(n.items).length, 98, 370)], span: 4 },
    states: { draw: states, size: n => [440, HGT(92, 28, arr(n.tracks).length, 120, 400)], span: 6 },
    heatmap: { draw: heatmap, size: n => [440, HGT(84, 22, arr(n.cells).length, 128, 420)], span: 6 },
    histogram: { draw: histogram, size: () => [380, 220], span: 6 },
    datatable: { draw: datatable, size: n => [clamp(140 + 90 * colsOf(n).length, 320, 640), HGT(72, 26, arr(n.data).length, 124, 384)], span: 6 },
    logs: { draw: logs, size: n => [480, HGT(48, 19, arr(n.lines).length, 86, 276)], span: 6 },
    trace: { draw: trace, size: n => { const Q = arr(n.spans); if (n.plot === 'flame' && Q.length) return [520, HGT(94, 26, Math.max(...spansOf(n).spans.map(o => o.depth)) + 1, 120, 400)]; return [520, HGT(94, 24, Q.length, 120, 420)]; }, span: 6 },
    funnel: { draw: funnel, size: n => [360, HGT(50, 42, arr(n.items).length, 92, 400)], span: 4 },
    scatter: { draw: scatter, size: n => [400, 250 + (n.xLabel ? 14 : 0)], span: 6 },
    slo: { draw: slo, size: n => [300, arr(n.values).length > 1 ? 196 : 114], span: 4 },
    calendar: { draw: calendar, size: n => { const C = daysOf(n); return [C ? clamp(50 + C.weeks * 14, 260, 800) : 300, 194]; }, span: 6 }
  };
  const has = s => Object.prototype.hasOwnProperty.call(PANELS, s), names = Object.keys(PANELS);
  /* el dibujo y lo que necesita el cursor, de una vez */
  function build(n, w, h, ctx) {
    const m = PANELS[n.shape].draw(n, w, h, ctx || {});
    m.w = w; m.h = h; m.tree = E('g', { class: 'gx-pn', 'data-w': r1(w), 'data-h': r1(h), 'data-ax': m.axis || undefined }, m.kids); m.label = [n.label, m.aria].filter(Boolean).join(' — ');
    return m;
  }
  names.forEach(k => SHP.register(k, {
    family: 'panel',
    measure: n => { const z = PANELS[k].size(n); return { w: isN(n.w) ? clamp(n.w, 140, 2400) : z[0], h: isN(n.h) ? clamp(n.h, 80, 1600) : z[1] }; },
    render: (n, w, h, ctx) => { const m = build(n.shape === k ? n : Object.assign({}, n, { shape: k }), w, h, ctx); return { children: [P(rectD(w, h, 12), 'gx-card'), m.tree], chrome: { x: w - 8, y: h - 10 }, ariaLabel: m.label }; }
  }));

  /* ---------- los mismos datos en tabla y en texto ---------- */
  const LIMIT = 200;
  function table(n, ctx) {
    ctx = ctx || {}; const L = tr(ctx), s = n.shape || n.type, name = L.name, val = v => show(n, v, ctx); let cols = [], rows = [];
    if (s === 'timeseries') { const ser = seriesOf(n), len = Math.max(0, ...ser.map(x => x.v.length)), X = axisOf(n, len); cols = [L.time].concat(ser.map(x => x.label || L.value)); rows = Array.from({ length: len }, (_, i) => [X.name(i, ctx)].concat(ser.map(x => (x.v[i] == null ? '—' : val(x.v[i]))))).reverse(); }
    else if (s === 'stat') { cols = [name, L.value]; rows = [[S(n.label), n.text != null ? S(n.text) : isN(n.value) ? val(n.value) : S(n.value) || '—']].concat(arr(n.spark).map((v, i) => ['#' + (i + 1), val(v)])); }
    else if (s === 'bargauge') { cols = [name, L.value, L.state]; rows = arr(n.items).map(x => [S(x.label), val(x.value), lvlName(levelOf(x.value, x.thresholds || n.thresholds, x.good || n.good), ctx)]); if (rows.every(r => !r[2])) { cols.pop(); rows.forEach(r => r.pop()); } }
    else if (s === 'funnel') { cols = [L.step, L.value, L.ofFirst, L.ofPrev]; const it = arr(n.items).filter(x => x && isN(x.value)), pc = (a, b) => (b ? share(a / b, ctx) : '—'); rows = it.map((x, i) => [S(x.label), val(x.value), pc(x.value, it[0].value), i ? pc(x.value, it[i - 1].value) : '—']); }
    else if (s === 'states') { const M = stateTracks(n), at = v => (M.byTime ? when(v, -HOUR, ctx) : M.X.kind === 'time' ? when(M.X.t[0] + v * M.X.step, -HOUR, ctx) : M.X.name(Math.min(v, M.len - 1), ctx)); cols = [name, L.state, L.from, L.to]; rows = M.rows.flatMap(r => r.segs.map(q => [r.label, M.defs.get(q.s).label, at(q.a), at(q.b)])); }
    else if (s === 'heatmap') { const c = arr(n.cells).map(arr), len = Math.max(0, ...c.map(r => r.length)), X = axisOf(n, len); cols = [''].concat(Array.from({ length: Math.min(len, 60) }, (_, i) => X.name(i, ctx))); rows = c.map((r, j) => [S(arr(n.rowLabels)[j])].concat(r.slice(0, 60).map(val))); }
    else if (s === 'histogram') { const H = binsOf(n); cols = [L.range, L.count]; rows = H.bins.map(b => [`${val(b.a)} – ${val(b.b)}`, fmt(b.c, { lang: ctx.lang })]); }
    else if (s === 'datatable') { const c = colsOf(n); cols = c.map(x => S(x.label)); rows = arr(n.data).filter(Boolean).map(r => c.map(x => cellText(x, x.get(r), ctx))); }
    else if (s === 'logs') { cols = [L.time, L.level, L.msg]; rows = arr(n.lines).map(logLine).map(l => [l.t, l.tag, (l.src ? l.src + ' ' : '') + l.text]).reverse(); }
    else if (s === 'trace') { const Q = spansOf(n); cols = [name, L.start, L.dur]; rows = Q.spans.map(o => ['\u2003'.repeat(Math.min(o.depth, 6)) + o.label + (o.err ? ' ◆' : ''), span(o.a - Q.lo, ctx), span(o.d, ctx)]); }
    else if (s === 'scatter') { cols = [name, S(n.xLabel || 'x'), S(n.yLabel || 'y')]; rows = arr(n.points).filter(Boolean).map(p => (Array.isArray(p) ? { x: p[0], y: p[1], label: p[2] } : p)).map(p => [S(p.label || p.group), fmt(p.x, { unit: n.xUnit, dec: n.xDecimals, lang: ctx.lang }), val(p.y)]); }
    else if (s === 'slo') { const B = budget(n), X = axisOf(n, arr(n.values).length); cols = [name, L.value]; rows = [[S(n.label), B.v == null ? '—' : fmt(B.v, { unit: '%', lang: ctx.lang })], [L.objective, fmt(B.goal, { unit: '%', lang: ctx.lang })], [L.budget, B.left == null ? '—' : Math.round(B.left * 100) + '%']].concat(arr(n.values).map((v, i) => [X.name(i, ctx), fmt(v, { unit: '%', lang: ctx.lang })])); }
    else if (s === 'calendar') { const C = daysOf(n); cols = [L.date, L.value]; rows = C ? [...C.m].sort((a, b) => b[0] - a[0]).map(([d, v]) => [when(d * DAY, -DAY, ctx), val(v)]) : []; }
    return { cols, rows };
  }
  const TICK = '▁▂▃▄▅▆▇█', SHADE = ' ░▒▓█';
  function bits(v, w, chars) {
    const f = v.filter(isN); if (!f.length) return ''; const k = Math.min(w, v.length), [lo, hi] = flatMinMax([f]); let s = '';
    for (let c = 0; c < k; c++) { const cell = v.slice(Math.floor(c * v.length / k), Math.max(Math.floor((c + 1) * v.length / k), Math.floor(c * v.length / k) + 1)).filter(isN); s += cell.length ? chars[hi > lo ? clamp(Math.floor((Math.max(...cell) - lo) / (hi - lo) * chars.length), 0, chars.length - 1) : chars.length >> 1] : ' '; }
    return s;
  }
  const TX = { ok: '✓', warn: '▲', crit: '◆', info: '●', none: '·', '': '●' };
  /* sin color, ▲ ya dice «aviso»: aquí una variación lleva flecha */
  const turn = t => t.replace('▲', '↑').replace('▼', '↓');
  /* → [{ t, tone }], cada línea de `w` columnas como mucho y sin colores: el tono va aparte */
  function text(n, o) {
    o = o || {}; const ctx = { lang: o.lang }, w = clamp(o.w || 40, 12, 200), max = o.rows || 8, L = tr(ctx), s = n.shape || n.type, out = [], val = v => show(n, v, ctx);
    const cut = (t, k) => { t = S(t); return t.length > k ? t.slice(0, Math.max(0, k - 1)) + '…' : t; }, put = (t, tn) => out.push({ t: cut(t, w), tone: tn && tn !== 'ok' && tn !== 'none' ? tn : '' });
    const pair = (a, b, tn) => { b = S(b); const k = Math.max(4, w - b.length - 1); put(cut(a, k).padEnd(k) + ' ' + b, tn); }, bar = (f, k) => '█'.repeat(Math.round(clamp(f, 0, 1) * k)).padEnd(k, '░');
    const list = (items, fn) => { const k = items.length > max ? max - 1 : items.length; items.slice(0, k).forEach(fn); if (items.length > k) put(`+${items.length - k} ${L.rows}`); };
    if (s === 'timeseries') { const ser = seriesOf(n), lw = Math.min(Math.floor(w * .3), Math.max(0, ...ser.map(x => (ser.length > 1 ? x.label.length : 0)))); list(ser.filter(x => lastOf(x.v) >= 0), x => { const last = x.v[lastOf(x.v)], v = val(last), l = lvlOf(n, last), pre = lw ? cut(x.label, lw).padEnd(lw) + ' ' : ''; put(pre + bits(x.v, Math.max(4, w - pre.length - v.length - 3), TICK) + ' ' + v + (LV_MARK[l] && l !== 'ok' ? ' ' + LV_MARK[l] : ''), l); }); }
    else if (s === 'stat') { const v = isN(n.value) ? n.value : null, l = n.tone ? tone(n.tone) : lvlOf(n, v); if (n.text != null || v != null || typeof n.value === 'string') put(`${LV_MARK[l] ? LV_MARK[l] + ' ' : ''}${n.text != null ? n.text : v != null ? val(v) : n.value}${isN(n.change) ? '  ' + turn(fmtDelta(n.change, ctx.lang).text) : ''}`, l); if (arr(n.spark).length > 1) put(bits(n.spark, Math.min(w, 32), TICK)); }
    else if (s === 'bargauge' || s === 'funnel') { const it = arr(n.items).filter(x => x && isN(x.value)), hi = isN(n.max) ? n.max : n.unit === '%' ? 100 : Math.max(1e-9, ...it.map(x => x.value)), lw = Math.min(Math.floor(w * .36), Math.max(0, ...it.map(x => S(x.label).length))), vw = Math.max(0, ...it.map(x => val(x.value).length)), lo = isN(n.min) ? n.min : 0; list(it, x => { const l = s === 'funnel' ? '' : levelOf(x.value, x.thresholds || n.thresholds, x.good || n.good); put(`${cut(x.label, lw).padEnd(lw)} ${bar((x.value - lo) / (hi - lo || 1), Math.max(4, w - lw - vw - 2))} ${val(x.value).padStart(vw)}`, l); }); }
    else if (s === 'states') {
      /* un signo por estado: los de tono, el suyo; los demás, tramas por orden y una línea que las explica */
      const M = stateTracks(n), lw = Math.min(Math.floor(w * .3), Math.max(0, ...M.rows.map(r => r.label.length))), k = Math.max(6, w - lw - 1), ink = new Map(), RANK = ['crit', 'warn', '', 'info', 'ok', 'none']; let free = 0;
      M.defs.forEach((d, q) => ink.set(q, { crit: '█', warn: '▓', ok: '─', none: '·', info: '▒' }[d.tone] || '▓█░'[free++ % 3]));
      list(M.rows, r => {
        let t = '', worst = '';
        for (let c = 0; c < k; c++) {
          const a = M.a + (M.b - M.a) * c / k, b = M.a + (M.b - M.a) * (c + 1) / k, q = r.segs.filter(x => x.a < b && x.b > a).sort((x, y) => RANK.indexOf(M.defs.get(x.s).tone) - RANK.indexOf(M.defs.get(y.s).tone))[0], tn = q ? M.defs.get(q.s).tone : '';
          t += q ? ink.get(q.s) : ' '; if (tn === 'crit' || (tn === 'warn' && !worst)) worst = tn;
        }
        put(cut(r.label, lw).padEnd(lw) + ' ' + t, worst);
      });
      if (free || [...M.defs.values()].some(d => d.tone === 'info')) put([...M.defs].map(([q, d]) => `${ink.get(q)} ${d.label}`).join('  '));
    }
    else if (s === 'heatmap') { const c = arr(n.cells).map(arr), lb = arr(n.rowLabels).map(S), lw = Math.min(Math.floor(w * .3), Math.max(0, ...lb.map(x => x.length))), [lo, hi] = flatMinMax(c); list(c, (r, j) => { const k = Math.min(r.length, w - lw - 1); let t = ''; for (let i = 0; i < k; i++) { const cell = r.slice(Math.floor(i * r.length / k), Math.max(Math.floor(i * r.length / k) + 1, Math.floor((i + 1) * r.length / k))).filter(isN); t += cell.length ? SHADE[hi > lo ? clamp(Math.floor((Math.max(...cell) - lo) / (hi - lo) * 5), 0, 4) : 2] : ' '; } put((lb[j] ? cut(lb[j], lw) : '').padEnd(lw) + ' ' + t); }); if (lo < Infinity) put(`${val(lo)} – ${val(hi)}`); }
    else if (s === 'histogram') { const H = binsOf(n); if (H.total) { put(bits(H.bins.map(b => b.c), Math.min(w, 40), TICK)); const ps = (Array.isArray(n.percentiles) ? n.percentiles : [50, 95, 99]).map(p => `p${p} ${val(quantile(H, p / 100))}`), one = ps.join('  '); if (one.length <= w) put(one); else ps.forEach(p => put(p)); } }
    else if (s === 'datatable') { const c = colsOf(n), d = arr(n.data).filter(Boolean), cell = (x, r) => (x.type === 'delta' ? turn(cellText(x, x.get(r), ctx)) : cellText(x, x.get(r), ctx)), ws = c.map(x => Math.max(S(x.label).length, ...d.slice(0, max).map(r => cell(x, r).length))); let used = 0, k = 0; while (k < c.length && used + ws[k] + (k ? 2 : 0) <= w) { used += ws[k] + (k ? 2 : 0); k++; } k = Math.max(k, 1); if (d.length) put(c.slice(0, k).map((x, i) => (x.num ? S(x.label).padStart(ws[i]) : S(x.label).padEnd(ws[i]))).join('  ')); list(d, r => { let tn = ''; put(c.slice(0, k).map((x, i) => { const v = x.get(r), l = isN(v) ? levelOf(v, x.thresholds, x.good) : ''; if (l === 'crit' || (l === 'warn' && !tn)) tn = l; return x.num ? cell(x, r).padStart(ws[i]) : cell(x, r).padEnd(ws[i]); }).join('  '), tn); }); }
    else if (s === 'logs') { const all = arr(n.lines), r = all.slice(-max).map(logLine); r.forEach(x => put((w < 26 ? [x.tag, x.text] : [x.t, x.tag, x.src, x.text]).filter(Boolean).join(' '), x.tone === 'info' ? '' : x.tone)); if (all.length > max) put(`+${all.length - max} ${L.earlier}`); }
    else if (s === 'trace') { const Q = spansOf(n), k = Math.max(8, Math.floor(w * .4)), lw = w - k - 10; if (Q.spans.length) list(Q.spans, o2 => { if (w < 28) { pair(' '.repeat(Math.min(o2.depth, 3)) + o2.label, span(o2.d, ctx), o2.err ? 'crit' : ''); return; } const a = Math.round((o2.a - Q.lo) / (Q.hi - Q.lo) * k), b = Math.max(1, Math.round(o2.d / (Q.hi - Q.lo) * k)); put(cut(' '.repeat(Math.min(o2.depth, 4)) + o2.label, lw).padEnd(lw) + ' ' + (' '.repeat(Math.min(a, k - 1)) + '█'.repeat(b)).slice(0, k).padEnd(k) + ' ' + span(o2.d, ctx).padStart(8), o2.err ? 'crit' : ''); }); }
    else if (s === 'scatter') { const p = arr(n.points).filter(Boolean).map(x => (Array.isArray(x) ? { x: x[0], y: x[1], label: x[2] } : x)).filter(x => isN(x.x) && isN(x.y)); if (p.length) { put(`${p.length} ${L.samples}`); list(p.slice().sort((a, b) => b.y - a.y).filter(x => x.label), x => pair(x.label, `${fmt(x.x, { unit: n.xUnit, lang: ctx.lang })} · ${val(x.y)}`)); } }
    else if (s === 'slo') { const B = budget(n); if (B.left != null) { const l = B.left <= 0 ? 'crit' : B.left < .25 ? 'warn' : 'ok'; const v = fmt(B.v, { unit: '%', lang: ctx.lang }); if (w < 24) put(v); else pair(v, `${L.objective} ${fmt(B.goal, { unit: '%', lang: ctx.lang })}`); put(`${bar(B.left, Math.max(6, Math.min(24, w - 8)))} ${Math.round(B.left * 100)}% ${LV_MARK[l]}`, l); const of = w < 28 ? '' : ` ${L.of} ${span(B.total, ctx)}`; put(B.left > 0 ? `${L.left} ${span(B.total * B.left, ctx)}${of}` : `${L.over}: ${span(B.total * (1 - B.left), ctx)}${of}`); } }
    else if (s === 'calendar') { const C = daysOf(n); if (C) { const v = []; for (let d = C.lo; d <= C.hi; d++) v.push(C.m.get(d) || 0); put(bits(v, w, TICK)); let sum = 0, pk = C.lo; C.m.forEach((x, d) => { sum += x; if (x > (C.m.get(pk) || 0)) pk = d; }); put(`${val(sum)} · ${L.peak} ${val(C.m.get(pk))} (${when(pk * DAY, DAY, ctx)})`); } }
    if (!out.length) put(noData(ctx)); return out;
  }

  /* ---------- HTML: bloques y panel lateral ---------- */
  const esc = v => S(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const str = t => `<${t.tag}${Object.keys(t.attrs).map(k => (t.attrs[k] == null ? '' : ` ${k}="${esc(t.attrs[k])}"`)).join('')}>${t.text != null ? esc(t.text) : ''}${t.children.map(str).join('')}</${t.tag}>`;
  function rowsHTML(n, ctx) {
    const D = table(n, ctx), L = tr(ctx), k = D.rows.length, few = D.rows.slice(0, LIMIT);
    return { k, html: `<table class="gx-bk-table"><thead><tr>${D.cols.map((c, i) => `<th scope="col"${i ? ' class="num"' : ''}>${esc(c)}</th>`).join('')}</tr></thead><tbody>${few.map(r => `<tr>${r.map((c, i) => `<td${i ? ' class="num"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>${k > LIMIT ? `<p class="gx-pn-few">${LIMIT} ${L.of} ${k} ${L.rows}</p>` : ''}` };
  }
  const tableHTML = (n, ctx) => { const R = rowsHTML(n, ctx); return R.k ? `<details class="gx-pn-tab"><summary>${tr(ctx).data} <small>${R.k} ${tr(ctx).rows}</small></summary><div class="gx-bk-tw">${R.html}</div></details>` : ''; };
  const KIND = { line: ['line'], area: ['area'], bar: ['bars'], stack: ['bars', true] };
  /* un bloque es la misma pieza sin tarjeta alrededor; `ctx.node` si es la vista ampliada de una pieza del diagrama */
  function block(b, ctx) {
    ctx = Object.assign({ textW: measure }, ctx); const chart = b.type === 'chart', kind = chart && KIND[b.kind] ? b.kind : 'line', shape = chart ? 'timeseries' : b.shape && ctx.node != null ? b.shape : b.type; if (!has(shape)) return '';
    const n = Object.assign({}, b, { shape, label: b.label || b.title || '' }); if (chart) { n.plot = KIND[kind][0]; n.stack = KIND[kind][1]; } delete n.w; delete n.h;
    const w = b.type === 'stat' ? 300 : 340, z = PANELS[shape].size(n), h = isN(b.height) ? clamp(b.height, 80, 900) : chart ? 176 + (arr(n.series).length > 1 ? 24 : 0) : z[1], m = build(n, w, h, ctx), keep = {};
    KEYS.concat('shape', 'label', 'subtitle').forEach(k => { if (n[k] !== undefined) keep[k] = n[k]; });
    return `<div class="gx-pn-block"><svg class="gx-pnb${chart ? ` gx-bk-chart k-${esc(kind)}` : ''}" viewBox="0 0 ${w} ${r1(h)}" role="img"${m.len ? ' tabindex="0"' : ''} aria-label="${esc(m.label)}" ${ctx.node != null ? `data-gxn="${esc(ctx.node)}"` : `data-gxp="${esc(JSON.stringify(keep))}"`}><g class="fam-panel sh-${shape}">${str(m.tree)}</g></svg>${shape === 'stat' && !arr(n.spark).length ? '' : tableHTML(n, ctx)}</div>`;
  }
  const KEYS = ['plot', 'stack', 'series', 'values', 'times', 'labels', 'from', 'to', 'step', 'unit', 'decimals', 'min', 'max', 'thresholds', 'good', 'target', 'annotations', 'bands', 'items', 'tracks', 'states', 'cells', 'rowLabels', 'bins', 'buckets', 'percentiles', 'columns', 'data', 'lines', 'spans', 'points', 'xUnit', 'xLabel', 'yLabel', 'xMin', 'xMax', 'xDecimals', 'sizeUnit', 'sizeLabel', 'days', 'window', 'burn', 'text', 'tone', 'value', 'change', 'changeLabel', 'spark', 'color'];
  let measure; // la medida de texto del motor, para los bloques que se piden sin ella
  const wants = n => !!(n && has(n.shape));
  const side = (n, ctx) => (wants(n) ? block(Object.assign({}, n, { type: n.shape }), Object.assign({}, ctx, { node: n.id })) : '');

  /* ---------- datos en vivo ---------- */
  /* `append` añade muestras por la derecha y suelta las viejas: `{ time|label, value }`, `{ time, values: [...] }` (una por
     serie, en orden o por nombre) o `{ line|lines }` en un registro. `window` fija cuántas se conservan. */
  function append(n, a) {
    if (Array.isArray(a)) { a.forEach(x => append(n, x)); return; }
    const own = k => { if (!Array.isArray(n[k])) n[k] = []; return n[k]; }, trim = (k, max) => { if (n[k] && n[k].length > max) n[k].splice(0, n[k].length - max); };
    if (n.shape === 'logs') { own('lines').push(...(a.lines || [a.line != null ? a.line : a])); trim('lines', isN(n.window) ? n.window : 500); return; }
    if (n.shape === 'stat') { if (isN(a.value)) { n.value = a.value; own('spark').push(a.value); trim('spark', n._keep = n._keep || Math.max(isN(n.window) ? n.window : 0, n.spark.length - 1, 30)); } return; }
    if (n.shape === 'scatter') { own('points').push(...(a.points || [a])); trim('points', isN(n.window) ? n.window : 2000); return; }
    const many = arr(n.series), len = Math.max(arr(n.values).length, ...many.map(s => arr(s.values).length)), keep = n._keep = n._keep || (isN(n.window) ? n.window : Math.max(len, 30));
    if (n.from != null && n.step && !arr(n.times).length) { const f = ms(n.from), st = dur(n.step); n.times = Array.from({ length: len }, (_, i) => f + i * st); delete n.from; }
    if (many.length) many.forEach((s, i) => { const v = Array.isArray(a.values) ? a.values[i] : a.values ? a.values[s.key != null ? s.key : s.label] : null; (s.values = arr(s.values)).push(isN(v) ? v : null); if (s.values.length > keep) s.values.splice(0, s.values.length - keep); });
    else { own('values').push(isN(a.value) ? a.value : null); trim('values', keep); }
    if (a.time != null || arr(n.times).length) { const t = own('times'); t.push(a.time != null ? a.time : ms(t[t.length - 1]) + (t.length > 1 ? ms(t[t.length - 1]) - ms(t[t.length - 2]) : 1e3)); trim('times', keep); }
    else if (a.label != null || arr(n.labels).length) { own('labels').push(a.label != null ? a.label : ''); trim('labels', keep); }
  }
  /* al añadir se modifican las listas: la primera vez se copian, para no tocar el JSON de quien llama */
  function owned(n) { if (n._own) return; n._own = true; ['values', 'times', 'labels', 'spark', 'lines', 'points'].forEach(k => { if (Array.isArray(n[k])) n[k] = n[k].slice(); }); if (Array.isArray(n.series)) n.series = n.series.map(s => Object.assign({}, s, { values: arr(s && s.values).slice() })); }
  function assign(n, d) {
    let hit = false; KEYS.forEach(k => { if (d[k] !== undefined) { n[k] = d[k]; hit = true; if (k !== 'value') n._own = n._keep = 0; } });
    if (d.append) { owned(n); append(n, d.append); hit = true; } return hit;
  }
  /* lo que una columna de la línea de tiempo le da a un panel en el instante `i`: una serie temporal enseña lo
     recorrido hasta ahí, sobre el eje entero; lo demás recibe el valor y su ventana reciente */
  function feed(n, sr, i, labels, win) {
    if (!has(n.shape)) return null; /* las formas del catálogo (un `kpi`) las alimenta graphx-fx.js */
    if (n.shape !== 'timeseries') return sr.field === 'value' ? Object.assign({ value: sr.vals[i] }, n.shape === 'stat' ? { spark: win } : null) : null;
    const v = sr.vals.map((x, k) => (k <= i ? x : null)), many = arr(n.series); if (!many.length) return { values: v, labels, times: null, from: null };
    const j = many.findIndex(s => s && (s.key === sr.field || s.label === sr.field)); return j < 0 ? null : { series: many.map((s, k) => (k === j ? Object.assign({}, s, { values: v }) : s)), labels, times: null, from: null };
  }

  /* ---------- estilos: todo sale de los tokens del tema ---------- */
  const CSS = `
.gx-pn, .gx-pn-cur, .gx-pn-tip { --l-ok: var(--gx-add); --l-warn: var(--gx-mod); --l-crit: var(--gx-del); --l-info: var(--gx-accent); --l-none: var(--gx-neu); --s: var(--gx-c, var(--gx-accent)); }
.gx-pn text { fill: var(--gx-ink); font-variant-numeric: tabular-nums; }
.gx-pn .gx-pn-t { font-size: 12px; font-weight: 600; fill: var(--gx-muted); }
.gx-pn .gx-pn-m { font-size: 11px; font-weight: 400; fill: var(--gx-muted); }
.gx-pn .gx-pn-l { font-size: 12px; font-weight: 500; } .gx-pn .gx-pn-l.err { font-weight: 650; }
.gx-pn .gx-pn-n { font-size: 11px; font-weight: 600; } .gx-pn .gx-pn-n.b { font-size: 12px; font-weight: 700; }
.gx-pn .gx-pn-hv { font-size: 15px; font-weight: 700; letter-spacing: -.01em; }
.gx-pn .gx-pn-big { font-weight: 700; letter-spacing: -.02em; }
.gx-pn .gx-pn-ax { font-size: 10px; font-weight: 500; fill: var(--gx-muted); }
.gx-pn .gx-pn-th { font-size: 10.5px; font-weight: 600; fill: var(--gx-muted); }
.gx-pn .gx-pn-sl { font-size: 10.5px; font-weight: 600; }
.gx-pn .gx-pn-tag { font-size: 10.5px; font-weight: 600; fill: var(--gx-ink); paint-order: stroke; stroke: var(--gx-card); stroke-width: 3px; stroke-linejoin: round; }
.gx-pn .gx-pn-tag.b { font-size: 11px; } .gx-pn .gx-pn-in { font-size: 10.5px; font-weight: 650; fill: var(--gx-card); }
.gx-pn .gx-pn-mono { font: 400 10.5px var(--gx-mono); white-space: pre; } .gx-pn .gx-pn-mono.m { fill: var(--gx-muted); } .gx-pn .gx-pn-mono.b { font-weight: 700; }
.gx-pn .gx-pn-mark { font-size: 13px; font-weight: 700; } .gx-pn .gx-pn-mark.sm { font-size: 11px; }
.gx-pn .gx-kpi-c { fill: var(--gx-muted); } .gx-pn .gx-kpi-c.good { fill: var(--gx-add); } .gx-pn .gx-kpi-c.bad { fill: var(--gx-del); }
.gx-pn text.l-ok { fill: var(--l-ok); } .gx-pn text.l-warn { fill: var(--l-warn); } .gx-pn text.l-crit { fill: var(--l-crit); } .gx-pn text.l-info { fill: var(--l-info); }
.gx-pn .gx-pn-hv.l-ok { fill: var(--gx-ink); }
.gx-pn-grid { stroke: var(--gx-line); stroke-width: 1; fill: none; opacity: .65; }
.gx-pn-base { stroke: var(--gx-faint); stroke-width: 1; fill: none; opacity: .7; }
.gx-pn-line { fill: none; stroke: var(--s); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; } .gx-pn-line.dash { stroke-dasharray: 5 4; } .gx-pn-line.thin { stroke-width: 1.6; }
.gx-pn-area { fill: var(--s); fill-opacity: .11; stroke: none; }
.gx-pn-fill { fill: color-mix(in srgb, var(--s) 72%, var(--gx-card)); stroke: var(--gx-card); stroke-width: 1; }
.gx-pn-bar { fill: var(--s); } .gx-pn-bar.soft { fill: color-mix(in srgb, var(--s) 26%, var(--gx-card)); } .gx-pn-bar.err { stroke: var(--l-crit); stroke-width: 1.5; }
.gx-pn-dot { fill: var(--s); stroke: var(--gx-card); stroke-width: 2; }
.gx-pn-pt { fill: var(--s); fill-opacity: .72; stroke: var(--gx-card); stroke-width: 1.2; }
.gx-pn-ref { fill: none; stroke: var(--gx-muted); stroke-width: 1.3; stroke-dasharray: 5 4; } .gx-pn-ref.l-warn { stroke: var(--l-warn); } .gx-pn-ref.l-crit { stroke: var(--l-crit); }
.gx-pn-pct { fill: none; stroke: var(--gx-ink); stroke-width: 1.2; stroke-dasharray: 3 3; opacity: .75; }
.gx-pn-zone { fill: var(--l-crit); fill-opacity: .06; }
.gx-pn-band { fill: var(--b); fill-opacity: .13; } .gx-pn-note { stroke: var(--b); stroke-width: 1.3; fill: none; } .gx-pn-flag { fill: var(--b); }
.gx-pn .t-ok { --b: var(--l-ok); --s: var(--l-ok); } .gx-pn .t-warn { --b: var(--l-warn); --s: var(--l-warn); } .gx-pn .t-crit { --b: var(--l-crit); --s: var(--l-crit); } .gx-pn .t-info { --b: var(--l-info); --s: var(--l-info); } .gx-pn .t-none { --b: var(--l-none); --s: var(--l-none); }
.gx-pn-track { fill: var(--gx-glyph-bg); } .gx-pn-tick { stroke: var(--gx-muted); stroke-width: 1.2; opacity: .8; } .gx-pn-goal { fill: var(--gx-ink); }
.gx-pn-val { fill: var(--s); } .gx-pn-val.l-ok { fill: var(--l-ok); } .gx-pn-val.l-warn { fill: var(--l-warn); } .gx-pn-val.l-crit { fill: var(--l-crit); }
.gx-pn-lost { fill: color-mix(in srgb, var(--s) 16%, var(--gx-card)); }
.gx-pn-seg { fill: color-mix(in srgb, var(--s) 24%, var(--gx-card)); } .gx-pn .t-ok .gx-pn-seg { fill: color-mix(in srgb, var(--s) 15%, var(--gx-card)); } .gx-pn .t-crit .gx-pn-seg { fill: color-mix(in srgb, var(--s) 34%, var(--gx-card)); }
.gx-pn-bg.l-ok { fill: var(--gx-add-soft); } .gx-pn-bg.l-warn { fill: var(--gx-mod-soft); } .gx-pn-bg.l-crit { fill: var(--gx-del-soft); } .gx-pn-bg.l-info { fill: var(--gx-accent-soft); }
path.gx-pn-bg { stroke-width: 1.4; } path.gx-pn-bg.l-ok { stroke: var(--l-ok); } path.gx-pn-bg.l-warn { stroke: var(--l-warn); } path.gx-pn-bg.l-crit { stroke: var(--l-crit); } path.gx-pn-bg.l-info { stroke: var(--l-info); }
.gx-pn-lv { fill: var(--l-none); } .gx-pn-lv.l-info { fill: var(--l-info); } .gx-pn-lv.l-warn { fill: var(--l-warn); } .gx-pn-lv.l-crit { fill: var(--l-crit); }
${[8, 20, 34, 49, 66, 100].map((p, i) => `.gx-pn-h.h${i} { fill: color-mix(in srgb, var(--gx-c, var(--gx-accent)) ${p}%, var(--gx-card)); }`).join('\n')}
.gx-pn-h.h- { fill: var(--gx-glyph-bg); } .gx-pn .gx-pn-ht { font-size: 10px; font-weight: 600; } .gx-pn .gx-pn-ht.b { font-size: 12px; } .gx-pn .gx-pn-ht.h5 { fill: var(--gx-card); }
.gx-pn-hit { fill: transparent; } .gx-pn-lg { cursor: pointer; } .gx-pn-lg:hover text { fill: var(--gx-ink); } .gx-pn-sw { fill: var(--s); }
.gx-pn-s, .gx-pn-lg { transition: opacity .15s; } .gx-pn.hl .gx-pn-s:not(.on) { opacity: .14; } .gx-pn.hl .gx-pn-lg:not(.on) { opacity: .45; }
.gx-pn .mv { transition: width .45s cubic-bezier(.2, .8, .2, 1), x .45s, y .45s, height .45s; } .gx-pn-fast .gx-pn .mv { transition: none; }
.gx-pn-cur { pointer-events: none; } .gx-pn-cx { stroke: var(--gx-muted); stroke-width: 1; } .gx-pn-cb { fill: none; stroke: var(--gx-ink); stroke-width: 1.6; } .gx-pn-cd { fill: var(--s); stroke: var(--gx-card); stroke-width: 2; }
.gx-pn-now { pointer-events: none; } .gx-pn-now path { stroke: var(--gx-ink); stroke-width: 1.4; opacity: .55; }
.gx-probing .gx-tip:not(.gx-pn-tip) { display: none; } .gx-probing .gx-dim .fam-panel:not(.lit) { opacity: 1; } .gx-mode-dashboard:not(.gx-probing) .gx-dim :is(.fam-panel, .fam-chart):not(.lit) { opacity: .45; }
.gx-autoh:not(.gx-present, .gx-expanded) .gx-panel { position: fixed; z-index: 60; } .gx-autoh.gx-nomini:not(.gx-present, .gx-expanded) .gx-mini { display: none; } .gx-autoh .gx-tip.gx-pn-tip { position: fixed; left: 0; top: 0; z-index: 70; }
.gx-tip.gx-pn-tip { min-width: 0; max-width: 300px; padding: 8px 10px; transition: opacity .12s; }
.gx-pn-tip time { display: block; font-size: 11px; color: var(--gx-muted); margin-bottom: 3px; overflow-wrap: anywhere; } .gx-pn-tip div { display: flex; align-items: center; gap: 7px; font-size: 12px; line-height: 1.55; }
.gx-pn-tip i { flex: none; width: 10px; height: 3px; border-radius: 2px; background: var(--s); } .gx-pn-tip b { font-weight: 700; font-variant-numeric: tabular-nums; } .gx-pn-tip span { color: var(--gx-muted); overflow-wrap: anywhere; } .gx-pn-tip em { font-style: normal; font-weight: 700; }
${['ok', 'warn', 'crit', 'info', 'none'].map(t => `.gx-pn-tip .t-${t} { --s: var(--l-${t}); } .gx-pn-tip em.t-${t} { color: var(--l-${t}); }`).join('\n')}
.gx-pn-block { margin: 6px 0 12px; } svg.gx-pnb { display: block; width: 100%; height: auto; border: 1px solid var(--gx-line); border-radius: 10px; background: var(--gx-card); } svg.gx-pnb:focus-visible { outline: 2px solid var(--gx-accent); outline-offset: 2px; }
.gx-pn-tab { margin-top: 4px; font-size: 12px; } .gx-pn-tab summary { cursor: pointer; padding: 5px 2px; color: var(--gx-muted); } .gx-pn-tab summary small { opacity: .85; } .gx-pn-tab .gx-bk-tw { max-height: 280px; overflow: auto; } .gx-pn-few { margin: 4px 0 0; font-size: 11px; color: var(--gx-muted); }
.gx-pn-tab table { width: 100%; border-collapse: collapse; } .gx-pn-tab th, .gx-pn-tab td { padding: 3px 6px; text-align: left; border-bottom: 1px solid var(--gx-line); white-space: nowrap; } .gx-pn-tab .num { text-align: right; font-variant-numeric: tabular-nums; }
.gx-pn-live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (prefers-reduced-motion: reduce) { .gx-pn .mv, .gx-pn-s, .gx-pn-lg, .gx-tip.gx-pn-tip { transition: none; } }
@media (forced-colors: active) { .gx-pn-line, .gx-pn-ref { stroke: CanvasText; } .gx-pn-val, .gx-pn-bar { fill: Highlight; } }
`;
  function injectCSS(doc) { doc = doc || document; if (!doc.head || doc.getElementById('gx-panels-css')) return; const s = doc.createElement('style'); s.id = 'gx-panels-css'; s.textContent = CSS; doc.head.appendChild(s); }

  /* ---------- interacción ---------- */
  const NS = 'http://www.w3.org/2000/svg';
  function dom(t) { const el = document.createElementNS(NS, t.tag); for (const k in t.attrs) if (t.attrs[k] != null) el.setAttribute(k, t.attrs[k]); if (t.text != null) el.textContent = t.text; t.children.forEach(c => el.appendChild(dom(c))); return el; }
  /* pone al día un dibujo tocando sólo lo que cambia: barato con muchas actualizaciones por segundo, y las barras
     que siguen en su sitio pueden animar su tamaño por CSS */
  function patch(el, kids) {
    let c = el.firstElementChild;
    kids.forEach(t => {
      if (!c) { el.appendChild(dom(t)); return; }
      const next = c.nextElementSibling;
      if (c.localName !== t.tag) el.replaceChild(dom(t), c);
      else {
        for (const k in t.attrs) { const v = t.attrs[k]; if (v == null) c.removeAttribute(k); else if (c.getAttribute(k) !== String(v)) c.setAttribute(k, v); }
        if (c.attributes.length > Object.keys(t.attrs).length) [...c.attributes].forEach(a => { if (t.attrs[a.name] == null) c.removeAttribute(a.name); });
        if (t.children.length || c.firstElementChild) { if (t.text == null && !c.firstElementChild) c.textContent = ''; patch(c, t.children); } if (t.text != null && c.textContent !== t.text) c.textContent = t.text;
      }
      c = next;
    });
    while (c) { const next = c.nextElementSibling; el.removeChild(c); c = next; }
  }
  /* A: { stage, panel, M, S, lang, textW, busy() }. Los eventos se delegan en el host: no hay un manejador por panel. */
  function attach(host, A) {
    const { M, stage } = A, ctx = { lang: A.lang, textW: A.textW }, cache = new WeakMap(), L = tr(ctx), later = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : f => setTimeout(f, 16);
    measure = A.textW; let tip = null, voice = null, on = null, pinned = null, now = null, dead = false;
    if ([...M.values()].some(n => wants(n) || arr(n.blocks).length)) injectCSS(host.ownerDocument);
    const boxOf = t => (t && t.closest ? t.closest('.gx-node.fam-panel, svg.gx-pnb') : null), pnOf = b => b && b.querySelector('.gx-pn');
    function modelOf(pn) {
      let m = cache.get(pn); if (m) return m; const b = boxOf(pn); let n;
      if (b.localName === 'svg') { try { n = b.dataset.gxn != null ? sideNode(b.dataset.gxn) : JSON.parse(b.dataset.gxp); } catch (_) { return null; } } else n = M.get(b.dataset.id);
      if (!n || !has(n.shape)) return null; m = build(n, +pn.dataset.w, +pn.dataset.h, ctx); cache.set(pn, m); return m;
    }
    const sideNode = id => M.get(id);
    const layer = (pn, cls, list) => { const p = pn.parentNode; let g = [...p.children].find(x => x.classList.contains(cls)); if (!list) { if (g) g.remove(); return; } if (!g) { g = document.createElementNS(NS, 'g'); g.setAttribute('class', cls); p.appendChild(g); } patch(g, list); };
    function mark(pn, q) {
      const k = []; if (q.box) k.push(E('rect', { x: r1(q.box.x), y: r1(q.box.y), width: r1(q.box.w), height: r1(q.box.h), rx: 3, class: 'gx-pn-cb' })); else if (!q.noLine) k.push(P(`M${r1(q.x)},${r1(q.y0)}V${r1(q.y1)}`, 'gx-pn-cx'));
      q.dots.forEach(d => k.push(E('circle', { cx: r1(d.x), cy: r1(d.y), r: d.r || 4.5, class: 'gx-pn-cd', style: d.css }))); layer(pn, 'gx-pn-cur', k);
      if (q.vals) pn.querySelectorAll('[data-lv]').forEach(t => { if (t._v == null) t._v = t.textContent; const v = q.vals[t.getAttribute('data-lv')]; if (v != null) t.textContent = v; });
    }
    function unmark(pn) { layer(pn, 'gx-pn-cur', null); pn.querySelectorAll('[data-lv]').forEach(t => { if (t._v != null) { t.textContent = t._v; t._v = null; } }); }
    const mates = (pn, axis) => (axis ? [...host.querySelectorAll(`.gx-pn[data-ax="${axis}"]`)].filter(x => x !== pn) : []);
    function clear() { if (!on) return; const o = on; on = null; [o.pn].concat(o.mates).forEach(unmark); host.classList.remove('gx-probing'); if (tip) tip.classList.remove('on'); }
    function tipHTML(q) {
      const row = r => `<div>${r.css || r.cls ? `<i class="${esc(r.cls || '')}" style="${esc(r.css || '')}"></i>` : ''}<b>${esc(r.val)}</b>${LV_MARK[r.lvl] && r.lvl !== 'ok' ? `<em class="t-${r.lvl}">${LV_MARK[r.lvl]}</em>` : ''}${r.label ? `<span>${esc(r.label)}</span>` : ''}</div>`;
      return `<time>${esc(q.title)}</time>${q.rows.map(row).join('')}${(q.extra || []).map(x => `<div>${x.tone ? `<em class="t-${x.tone}">${LV_MARK[x.tone] || '●'}</em>` : ''}<span>${esc(x.label)}</span></div>`).join('')}`;
    }
    const toScreen = (pn, x, y) => { const m = pn.getScreenCTM && pn.getScreenCTM(); if (!m) { const r = pn.getBoundingClientRect(); return { x: r.left + x, y: r.top + y, k: 1 }; } return { x: m.a * x + m.e, y: m.d * y + m.f, k: m.a }; };
    function show(pn, m, q, at) {
      if (on && on.pn !== pn) clear(); if (!q) { clear(); return; }
      if (on && on.pn === pn && on.i === q.i && on.key === q.key) { on.at = at || on.at; place(); return; }
      const old = on ? on.mates : []; mark(pn, q); const near = mates(pn, m.axis).filter(o => { const mm = modelOf(o), z = mm && mm.at && mm.at(q.key); if (!z) { if (old.includes(o)) unmark(o); return false; } mark(o, z); return true; });
      on = { pn, m, q, i: q.i, key: q.key, mates: near, at }; host.classList.add('gx-probing');
      if (!tip) { tip = document.createElement('div'); tip.className = 'gx-tip gx-pn-tip'; tip.setAttribute('role', 'presentation'); stage.appendChild(tip); }
      tip.innerHTML = tipHTML(q); tip.classList.add('on'); place();
    }
    function place() {
      const fixed = host.classList.contains('gx-autoh'), r = fixed ? { left: 0, top: 0, width: innerWidth, height: innerHeight } : stage.getBoundingClientRect(), q = on.q, p = on.at || toScreen(on.pn, q.x, q.y == null ? q.y0 : q.y), w = tip.offsetWidth || 160, h = tip.offsetHeight || 60; let x = p.x - r.left + 16, y = p.y - r.top - h - 12;
      if (x + w > r.width - 8) x = p.x - r.left - w - 16; if (y < 8) y = p.y - r.top + 20; tip.style.transform = `translate(${Math.round(clamp(x, 8, Math.max(8, r.width - w - 8)))}px,${Math.round(clamp(y, 8, Math.max(8, r.height - h - 8)))}px)`;
    }
    function probe(ev) {
      const pn = pnOf(boxOf(ev.target)); if (!pn) { clear(); return; } const m = modelOf(pn); if (!m) return; const o = toScreen(pn, 0, 0); show(pn, m, m.probe((ev.clientX - o.x) / (o.k || 1), (ev.clientY - o.y) / (o.k || 1)), { x: ev.clientX, y: ev.clientY });
    }
    /* resaltar una serie: al pasar por la leyenda, o fija con un clic */
    function light(pn, s) { pn.classList.toggle('hl', s != null); pn.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x.getAttribute('data-s') === s)); }
    const legOf = t => (t && t.closest ? t.closest('.gx-pn-lg') : null), pin = pn => (pinned && pinned.pn === pn ? pinned.s : null);
    let queued = null;
    const onMove = ev => { if (ev.pointerType === 'touch') return; const first = !queued; queued = ev; if (first) later(() => { const e = queued; queued = null; if (e && !dead) probe(e); }); };
    const onOver = ev => { const g = legOf(ev.target); if (g) light(g.closest('.gx-pn'), g.getAttribute('data-s')); }, onOut = ev => { const g = legOf(ev.target); if (g && !g.contains(ev.relatedTarget)) { const pn = g.closest('.gx-pn'); light(pn, pin(pn)); } };
    const onLeave = () => { queued = null; later(() => { if (!queued) clear(); }); }, onDown = ev => { if (ev.pointerType === 'touch') probe(ev); };
    const onClick = ev => { const g = legOf(ev.target); if (!g) return; ev.stopPropagation(); const pn = g.closest('.gx-pn'), s = g.getAttribute('data-s'); if (pinned && pinned.pn !== pn) light(pinned.pn, null); pinned = pin(pn) === s ? null : { pn, s }; light(pn, pin(pn)); };
    const onKey = ev => {
      const b = boxOf(ev.target), pn = b === ev.target && pnOf(b); if (!pn || (b.localName !== 'svg' && A.busy())) return; if (ev.key === 'Escape' && on) { clear(); ev.stopPropagation(); return; }
      const m = modelOf(pn), to = { ArrowRight: 1, ArrowLeft: -1, Home: -1e9, End: 1e9 }[ev.key]; if (!to || !m || !m.len || !m.hit) return;
      ev.preventDefault(); ev.stopPropagation(); const i = on && on.pn === pn ? clamp(on.i + to, 0, m.len - 1) : to === -1e9 ? 0 : to === 1e9 ? m.len - 1 : clamp(m.start, 0, m.len - 1), q = m.hit(i); if (!q) return; show(pn, m, q);
      if (!voice) { voice = document.createElement('div'); voice.className = 'gx-pn-live'; voice.setAttribute('aria-live', 'polite'); host.appendChild(voice); } voice.textContent = [q.title].concat(q.rows.map(r => [r.label, r.val, lvlName(r.lvl, ctx)].filter(Boolean).join(' ')), (q.extra || []).map(x => x.label)).filter(Boolean).join(', ');
    };
    const onBlur = ev => { if (on && boxOf(ev.target) === boxOf(on.pn)) clear(); };
    const EV = [['pointermove', onMove], ['pointerover', onOver], ['pointerout', onOut], ['pointerleave', onLeave], ['pointerdown', onDown], ['click', onClick, true], ['keydown', onKey, true], ['focusout', onBlur], ['wheel', clear, { passive: true }]]; EV.forEach(e => host.addEventListener(e[0], e[1], e[2]));

    /* datos nuevos sin rehacer la pieza ni recolocar: se juntan los del mismo fotograma y se dibuja una vez */
    const dirty = new Set(); let last = 0, tableT = 0;
    function paint() {
      dirty.forEach(id => {
        const n = M.get(id), el = A.S.els.get(id), list = []; n._card = null; if (el && pnOf(el)) list.push(pnOf(el)); if (A.S.selected === id) A.panel.querySelectorAll('svg.gx-pnb[data-gxn]').forEach(s => { if (s.dataset.gxn === id) list.push(pnOf(s)); });
        list.forEach((pn, j) => {
          const m = build(n, +pn.dataset.w, +pn.dataset.h, ctx); pn.querySelectorAll('[data-lv]').forEach(t => { t._v = null; }); patch(pn, m.kids); cache.set(pn, m); boxOf(pn).setAttribute('aria-label', m.label); if (pin(pn) != null) light(pn, pin(pn));
          if (on && on.pn === pn) { const q = m.axis ? m.at(on.key) : m.hit && m.hit(on.i); on.key = NaN; if (q) show(pn, m, q, on.at); else clear(); } else if (on && on.mates.includes(pn)) { const q = m.at && m.at(on.key); if (q) mark(pn, q); else unmark(pn); }
          if (boxOf(pn).localName === 'svg' && Date.now() - tableT > 500) { const d = boxOf(pn).parentNode.querySelector('.gx-pn-tab'); if (d && d.open) { tableT = Date.now(); d.querySelector('.gx-bk-tw').innerHTML = rowsHTML(n, ctx).html; } }
        });
      }); dirty.clear(); if (now != null) nowAt(now);
    }
    /* → true si el cambio se ha resuelto aquí (sólo datos del panel); si no, sigue el camino de cualquier pieza */
    function live(id, d) {
      const n = M.get(id); if (!wants(n)) return false; const only = Object.keys(d).every(k => k === 'append' || (k !== 'color' && KEYS.includes(k))); assign(n, d); if (!only) return false;
      const t = Date.now(); host.classList.toggle('gx-pn-fast', t - last < 350); last = t; if (!dirty.size) later(() => { if (!dead) paint(); }); dirty.add(id); return true;
    }
    function nowAt(k) { now = k; host.querySelectorAll('.gx-pn[data-ax]').forEach(pn => { const m = modelOf(pn), q = k != null && m && m.at && m.at(k); layer(pn, 'gx-pn-now', q ? [P(`M${r1(q.x)},${r1(q.y0)}V${r1(q.y1)}`, '')] : null); }); }
    return { live, feed, now: nowAt, side: n => side(n, ctx), clear, destroy() { dead = true; clear(); EV.forEach(e => host.removeEventListener(e[0], e[1], e[2])); } };
  }

  /* ---------- layout `dashboard` ---------- */
  /* Rejilla de 12 columnas que llena el ancho del visor: cada pieza ocupa `grid.span` columnas (o las que pide su
     forma) y, si trae `grid.c` y `grid.r`, esa posición; `grid.rows` la hace más alta. Los paneles y gráficos se
     estiran a su celda y las tarjetas conservan su tamaño; un grupo abierto es una sección con su propia rejilla.
     Por debajo de `stackBelow` (640) se apila en una columna, con las cifras de dos en dos. */
  const SPAN = { kpi: 3, gauge: 3, dial: 4, bullet: 4, donut: 4, diverging: 4 }, PAIR = { kpi: 1, stat: 1, gauge: 1 };
  function dashboard(ctx) {
    const { M, vis, exp, vedges, textW } = ctx, opt = (ctx.spec && ctx.spec.layout) || {}, view = ctx.view || { w: 1200 }, narrow = !!ctx.stacked, wired = vedges.length > 0;
    const G = isN(opt.gap) ? clamp(opt.gap, 0, 80) : wired ? (narrow ? 30 : 40) : 14, COLS = narrow ? 2 : clamp(Math.floor(opt.columns) || 12, 1, 24), W = narrow ? clamp(view.w - 24, 300, 600) : isN(opt.width) ? clamp(opt.width, 480, 2400) : clamp(view.w - 48, 860, 1640), HEAD = 44, PAD = 14;
    const kids = id => M.get(id).children.filter(c => vis.has(c)), open = id => exp.has(id) && kids(id).length > 0, stretch = n => { const f = SHP.has(n.shape) && SHP.families[n.shape]; return f === 'panel' || f === 'chart'; }, rects = new Map();
    const auto = (n, id, cols) => { const d = open(id) ? 12 : has(n.shape) ? PANELS[n.shape].span : SPAN[n.shape] || 3; return clamp(Math.round(d * cols / 12), 1, cols); };
    const natural = (id, w) => { const n = M.get(id), z = ctx.size(id); if (isN(n.h) || !stretch(n)) return z.h; if (n.shape === 'calendar') { const C = daysOf(n); return C ? 92 + 7 * clamp((w - 50) / C.weeks, 9, 22) : z.h; } /* lo ancho pide algo más de alto, sin pasarse */ return has(n.shape) && ['timeseries', 'histogram', 'scatter'].includes(n.shape) ? Math.max(z.h, Math.min(300, Math.round(w * .3))) : z.h; };
    function flow(ids, x0, y0, width, cols) {
      const cw = (width - G * (cols - 1)) / cols, cells = [], busy = new Set(), free = (r, c, s, rows) => { for (let i = r; i < r + rows; i++) for (let j = c; j < c + s; j++) if (busy.has(i + ',' + j)) return false; return true; }, take = q => { for (let i = q.r; i < q.r + q.rows; i++) for (let j = q.c; j < q.c + q.s; j++) busy.add(i + ',' + j); cells.push(q); };
      const items = ids.map((id, k) => { const n = M.get(id), g = n.grid || {}, two = j => { const m = M.get(ids[j]); return m && PAIR[m.shape]; }; let k0 = k; while (two(k0 - 1)) k0--; /* la última de una tanda impar ocupa la fila */ const s = narrow ? (two(k) && ((k - k0) % 2 || two(k + 1)) ? 1 : 2) : g.span ? clamp(Math.floor(g.span), 1, cols) : auto(n, id, cols); return { id, n, k, s, fixed: !narrow && isN(g.c) && isN(g.r), c: clamp(Math.floor(g.c) || 0, 0, cols - s), r: Math.max(0, Math.floor(g.r) || 0), rows: narrow ? 1 : clamp(Math.floor(g.rows) || 1, 1, 8), given: !!g.span }; });
      items.filter(q => q.fixed).forEach(take); let r = 0, c = 0;
      items.filter(q => !q.fixed).forEach(q => { while (c + q.s > cols || !free(r, c, q.s, q.rows)) { c++; if (c + q.s > cols) { c = 0; r++; } } q.r = r; q.c = c; take(q); c += q.s; });
      const rowsN = Math.max(0, ...cells.map(q => q.r + q.rows)), hs = new Array(rowsN).fill(0);
      /* una fila que no se llena reparte lo que sobra entre las piezas cuyo ancho no se ha pedido */
      for (let i = 0; i < rowsN; i++) { const row = cells.filter(q => q.r <= i && q.r + q.rows > i).sort((a, b) => a.c - b.c); const grow = q => stretch(q.n) || open(q.id); if (row.some(q => q.fixed || q.rows > 1 || q.given) || !row.some(grow)) continue; const used = row.reduce((a, q) => a + q.s, 0), able = row.reduce((a, q) => a + (grow(q) ? q.s : 0), 0); if (used >= cols) continue; let x = 0; row.forEach(q => { q.f0 = x; x += (q.s + (grow(q) ? (cols - used) * q.s / able : 0)) / cols; q.f1 = x; }); row.forEach(q => { const k = row.length, tot = width - G * (k - 1), j = row.indexOf(q); q.x = q.f0 * tot + G * j; q.w = (q.f1 - q.f0) * tot; }); }
      cells.forEach(q => { if (q.w == null) { q.x = q.c * (cw + G); q.w = q.s * cw + (q.s - 1) * G; } q.h = open(q.id) ? (q.box = flow(kids(q.id), 0, 0, q.w - PAD * 2, narrow ? 2 : clamp(Math.round(cols * q.w / width), 1, cols))).h + HEAD + PAD : natural(q.id, q.w); });
      cells.filter(q => q.rows === 1).forEach(q => { hs[q.r] = Math.max(hs[q.r], q.h); });
      cells.filter(q => q.rows > 1).forEach(q => { const now = hs.slice(q.r, q.r + q.rows).reduce((a, b) => a + b, 0) + G * (q.rows - 1); if (now < q.h) for (let i = q.r; i < q.r + q.rows; i++) hs[i] += (q.h - now) / q.rows; });
      const ys = []; let y = 0; hs.forEach((h, i) => { ys[i] = y; y += h + G; });
      return { h: Math.max(0, y - G), put(ox, oy) { cells.forEach(q => { const x = ox + q.x, yy = oy + ys[q.r], h = hs.slice(q.r, q.r + q.rows).reduce((a, b) => a + b, 0) + G * (q.rows - 1); if (open(q.id)) { rects.set(q.id, { x, y: yy, w: q.w, h }); q.box.put(x + PAD, yy + HEAD); return; } if (stretch(q.n)) { rects.set(q.id, { x, y: yy, w: q.w, h }); return; } const z = ctx.size(q.id), w = Math.min(z.w, q.w); rects.set(q.id, { x: x + (q.w - w) / 2, y: yy + (h - z.h) / 2, w, h: z.h }); }); } };
    }
    flow(ctx.roots.filter(id => vis.has(id)), 0, 0, W, COLS).put(0, 0);
    let x0 = 0, y0 = 0, x1 = W, y1 = 0; rects.forEach(r => { y1 = Math.max(y1, r.y + r.h); });
    const paths = wired ? route(rects, vedges, id => !open(id), G, textW, (a, b) => { for (let p = M.get(b).parent; p != null; p = M.get(p).parent) if (p === a) return true; return false; }) : new Map(); paths.forEach(p => p.pts.forEach(q => { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }));
    /* una etiqueta en el pasillo del borde no se sale del tablero */
    paths.forEach(p => { if (p.label) p.label.x = clamp(p.label.x, x0, Math.max(x0, x1 - p.label.w)); });
    return { rects, paths, bbox: { x: x0 - 2, y: y0 - 2, w: x1 - x0 + 4, h: y1 - y0 + 4 }, deco: [], fit: 'width' };
  }
  /* aristas en ángulo recto por los pasillos de la rejilla: camino más corto con penalización por giro y por pisar
     un tramo que ya usa otra arista */
  function route(rects, vedges, solid, G, textW, holds) {
    const g = Math.max(6, G / 2), out = new Map(), ends = new Set(vedges.flatMap(v => [v.from, v.to])), walls = [...rects].filter(([id]) => solid(id)), X = [], Y = [];
    walls.forEach(([id, r]) => { X.push(r.x - g, r.x + r.w + g); Y.push(r.y - g, r.y + r.h + g); if (ends.has(id)) { X.push(r.x + r.w / 2); Y.push(r.y + r.h / 2); } }); ends.forEach(id => { const r = rects.get(id); if (r && !solid(id)) { X.push(r.x - g, r.x + r.w + g, r.x + r.w / 2); Y.push(r.y - g, r.y + r.h + g, r.y + r.h / 2); } });
    const uniq = a => a.sort((p, q) => p - q).filter((v, i) => !i || v - a[i - 1] > .5), xs = uniq(X), ys = uniq(Y), nx = xs.length, ny = ys.length, near = (a, v) => { let b = 0; a.forEach((q, i) => { if (Math.abs(q - v) < Math.abs(a[b] - v)) b = i; }); return b; }, used = new Map();
    const hitWall = (x, y) => walls.some(([, r]) => x > r.x - 1 && x < r.x + r.w + 1 && y > r.y - 1 && y < r.y + r.h + 1), okPt = new Int8Array(nx * ny), okSeg = new Map();
    const free = i => { if (!okPt[i]) okPt[i] = hitWall(xs[i % nx], ys[Math.floor(i / nx)]) ? 2 : 1; return okPt[i] === 1; }, pass = (i, j) => { const k = i < j ? i * 1e6 + j : j * 1e6 + i; if (!okSeg.has(k)) okSeg.set(k, !hitWall((xs[i % nx] + xs[j % nx]) / 2, (ys[Math.floor(i / nx)] + ys[Math.floor(j / nx)]) / 2)); return okSeg.get(k); };
    const D = [[1, 0], [0, 1], [-1, 0], [0, -1]], ports = r => [[r.x + r.w, r.y + r.h / 2, 0], [r.x + r.w / 2, r.y + r.h, 1], [r.x, r.y + r.h / 2, 2], [r.x + r.w / 2, r.y, 3]].map(([x, y, d]) => ({ x, y, d, i: near(ys, y + D[d][1] * g) * nx + near(xs, x + D[d][0] * g) }));
    vedges.forEach(v => {
      const a = rects.get(v.from), b = rects.get(v.to); if (!a || !b) return; const w = v.label ? Math.ceil(textW(v.label, 11, 500)) + 16 : 0;
      const finish = pts => { let s = 0, best = -1; for (let i = 1; i < pts.length; i++) { const dx = Math.abs(pts[i].x - pts[i - 1].x), l = dx > 0 ? dx : (pts[i].y === pts[i - 1].y ? 0 : Math.abs(pts[i].y - pts[i - 1].y) * .8); if (l > best) { best = l; s = i; } } const p = pts[s - 1], q = pts[s]; out.set(v.id, { pts, label: w ? { x: (p.x + q.x) / 2 - w / 2, y: (p.y + q.y) / 2 - 10, w, h: 20 } : null }); };
      if (v.from === v.to || holds(v.from, v.to) || holds(v.to, v.from)) { finish([{ x: a.x + a.w / 2, y: a.y + a.h / 2 }, { x: b.x + b.w / 2, y: b.y + b.h / 2 }]); return; }
      const cost = new Map(), prev = new Map(), heap = [], push = (c, k) => { heap.push([c, k]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i; const p = 2 * i + 1; if (p < heap.length && heap[p][0] < heap[m][0]) m = p; if (p + 1 < heap.length && heap[p + 1][0] < heap[m][0]) m = p + 1; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
      const from = ports(a).filter(p => free(p.i)), to = ports(b).filter(p => free(p.i)), goal = new Map(to.map(p => [p.i * 4 + (p.d + 2) % 4, p]));
      from.forEach(p => { const k = p.i * 4 + p.d; cost.set(k, 0); push(0, k); }); let end = null;
      while (heap.length) {
        const [c, k] = pop(); if (c > cost.get(k)) continue; const i = k >> 2, d = k & 3; if (goal.has(k)) { end = k; break; } const cx = i % nx, cy = Math.floor(i / nx);
        for (let e = 0; e < 4; e++) { if (e === (d + 2) % 4) continue; const mx = cx + D[e][0], my = cy + D[e][1]; if (e !== d) { const kk = i * 4 + e, cc = c + 60; if (!cost.has(kk) || cc < cost.get(kk)) { cost.set(kk, cc); prev.set(kk, k); push(cc, kk); } continue; } if (mx < 0 || my < 0 || mx >= nx || my >= ny) continue; const j = my * nx + mx; if (!free(j) || !pass(i, j)) continue; const len = Math.abs(xs[mx] - xs[cx]) + Math.abs(ys[my] - ys[cy]), sk = Math.min(i, j) * 1e6 + Math.max(i, j), u = used.get(sk), cc = c + len + (u && u !== v.to && u !== v.from ? 24 + len * .5 : 0), kk = j * 4 + e; if (!cost.has(kk) || cc < cost.get(kk)) { cost.set(kk, cc); prev.set(kk, k); push(cc, kk); } }
      }
      if (end == null) { finish([{ x: a.x + a.w / 2, y: a.y + a.h / 2 }, { x: b.x + b.w / 2, y: b.y + b.h / 2 }]); return; }
      const chain = []; for (let k = end; k != null; k = prev.get(k)) chain.unshift(k); const idx = chain.map(k => k >> 2); for (let i = 1; i < idx.length; i++) if (idx[i] !== idx[i - 1]) used.set(Math.min(idx[i], idx[i - 1]) * 1e6 + Math.max(idx[i], idx[i - 1]), v.to);
      const p0 = from.find(p => p.i * 4 + p.d === chain[0]), p1 = goal.get(end), all = [{ x: p0.x, y: p0.y }].concat(idx.map(i => ({ x: xs[i % nx], y: ys[Math.floor(i / nx)] })), { x: p1.x, y: p1.y }).filter((p, i, l) => !i || Math.abs(p.x - l[i - 1].x) + Math.abs(p.y - l[i - 1].y) > .6);
      finish(all.filter((p, i) => { const q = all[i - 1], n = all[i + 1]; return !q || !n || !((Math.abs(q.x - p.x) < .6 && Math.abs(p.x - n.x) < .6) || (Math.abs(q.y - p.y) < .6 && Math.abs(p.y - n.y) < .6)); }));
    });
    return out;
  }
  if (LAY && !LAY.has('dashboard')) { const has0 = LAY.has; LAY.names.push('dashboard'); LAY.dashboard = dashboard; LAY.has = m => m === 'dashboard' || has0(m); }

  return { names, has, build, block, side, table, text, attach, css: CSS, injectCSS, keys: KEYS, dashboard, axis: { ms, dur, thin, nice, quantile, binsOf } };
});
