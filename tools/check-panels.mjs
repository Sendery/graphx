/* Validación de los paneles de datos (graphx-panels.js) para graphx-build.mjs: qué necesita cada forma
   y qué le pasa a un campo mal escrito. `P` es GraphX.panels; `where` nombra la pieza o el bloque. */
const num = v => typeof v === 'number' && Number.isFinite(v), list = v => Array.isArray(v), obj = v => v && typeof v === 'object' && !list(v);
const some = v => list(v) && v.length > 0, nums = v => list(v) && v.every(x => x == null || num(x));
const TONES = ['ok', 'warn', 'crit', 'info', 'none'];
/* forma → [campo de los datos, cómo se escribe, comprobación de cada elemento] */
const ITEM = {
  bargauge: ['items', '{ label, value }', x => obj(x) && x.label != null && (x.value == null || num(x.value))],
  funnel: ['items', '{ label, value } con value ≥ 0', x => obj(x) && x.label != null && num(x.value) && x.value >= 0],
  states: ['tracks', '{ label, values: [estado…] } o { label, spans: [{ from, to, state }] }', x => obj(x) && x.label != null && (list(x.values) || list(x.spans))],
  heatmap: ['cells', 'filas de números: [[1, 2], [3, null]]', nums],
  logs: ['lines', '{ time, level, source, text } o una línea de texto', x => typeof x === 'string' || (obj(x) && (x.text != null || x.message != null))],
  trace: ['spans', '{ id, parent, label, start, duration } con start y duration en ms', x => obj(x) && x.label != null && num(x.start) && num(x.duration) && x.duration >= 0],
  scatter: ['points', '{ x, y, label?, group?, size? } o [x, y]', x => (list(x) ? num(x[0]) && num(x[1]) : obj(x) && num(x.x) && num(x.y))],
  datatable: ['data', 'objetos o listas de celdas', x => obj(x) || list(x)]
};
const PLOTS = { timeseries: ['line', 'area', 'stack', 'bars', 'step'], states: ['timeline', 'status'], trace: ['waterfall', 'flame'] };
const COLS = ['text', 'number', 'bar', 'spark', 'status', 'color', 'delta'];

export function checkPanel(P, n, where, errors, warns) {
  const s = n.shape || n.type, X = P.axis, bad = m => errors.push(`${where}: ${m}`), odd = m => warns.push(`${where}: ${m}`);
  if (!P.has(s)) return;
  const date = (v, k) => { if (v != null && X.ms(v) == null) bad(`${k} «${v}» no es una fecha (AAAA-MM-DD, AAAA-MM-DDThh:mm o milisegundos)`); };
  if (ITEM[s]) {
    const [k, how, ok] = ITEM[s];
    if (n[k] == null) odd(`${s} sin ${k}: se pinta «sin datos»`);
    else if (!list(n[k])) bad(`${k} debe ser una lista de ${how}`);
    else { const i = n[k].findIndex(x => !ok(x)); if (i >= 0) bad(`${k}[${i}] no válido; se espera ${how}`); }
  }
  if (n.plot != null && PLOTS[s] && !PLOTS[s].includes(n.plot)) odd(`plot «${n.plot}» desconocido (válidos: ${PLOTS[s].join(', ')})`);
  if (n.good != null && !['up', 'down', 'high', 'low'].includes(n.good)) odd(`good «${n.good}» desconocido (válidos: high, low, up, down)`);
  if (n.tone != null && !TONES.includes(n.tone)) odd(`tone «${n.tone}» desconocido (válidos: ${TONES.join(', ')})`);
  if (n.decimals != null && !(Number.isInteger(n.decimals) && n.decimals >= 0 && n.decimals <= 6)) bad('decimals debe ser un entero de 0 a 6');
  if (num(n.min) && num(n.max) && n.min >= n.max) bad('min debe ser menor que max');
  if (n.step != null && !X.dur(n.step)) bad(`step «${n.step}» no válido (usa 30s, 5m, 1h, 1d o milisegundos)`);
  date(n.from, 'from'); date(n.to, 'to');
  if (list(n.times)) { const t = n.times.map(X.ms), i = t.findIndex((v, k) => v == null || (k && v < t[k - 1])); if (i >= 0) bad(`times[${i}] no es una fecha o va hacia atrás`); }

  if (s === 'timeseries') {
    const many = list(n.series), all = many ? n.series : list(n.values) ? [{ values: n.values }] : null;
    if (!all) odd('timeseries sin series ni values: se pinta «sin datos»');
    else {
      const i = all.findIndex(x => !obj(x) || !nums(x.values));
      if (i >= 0) bad(`${many ? `series[${i}].values` : 'values'} debe ser una lista de números o null`);
      else {
        const len = Math.max(0, ...all.map(x => x.values.length)), short = all.findIndex(x => x.values.length !== len);
        if (short >= 0) odd(`series[${short}] trae ${all[short].values.length} muestras y otra ${len}: se alinean por el principio`);
        ['times', 'labels'].forEach(k => { if (list(n[k]) && n[k].length !== len) odd(`${k} trae ${n[k].length} elementos para ${len} muestras`); });
      }
      if (many && all.length > 1 && all.some(x => obj(x) && x.label == null)) odd('hay series sin label: la leyenda las numera');
      if (all.length > 5) odd(`${all.length} series: de la sexta en adelante van en gris`);
    }
    if (n.from != null && n.step == null && !list(n.times)) odd('from necesita step (o usa times): sin él no hay eje de tiempo');
  }
  if (s === 'stat' && n.value == null && n.text == null) odd('stat sin value ni text: se pinta «sin datos»');
  if (s === 'histogram') {
    if (n.values == null && n.buckets == null) odd('histogram sin values ni buckets: se pinta «sin datos»');
    if (n.values != null && !nums(n.values)) bad('values debe ser una lista de números');
    if (n.buckets != null) { const i = list(n.buckets) ? n.buckets.findIndex(b => !obj(b) || !num(b.count) || !(num(b.to) || num(b.le))) : 0; if (i >= 0) bad(`buckets${list(n.buckets) ? `[${i}]` : ''} no válido; se espera una lista de { from?, to, count }`); }
    if (n.percentiles != null && !(list(n.percentiles) && n.percentiles.every(p => num(p) && p > 0 && p < 100))) bad('percentiles debe ser una lista de números entre 0 y 100 (por ejemplo [50, 95, 99])');
  }
  if (s === 'slo') {
    if (!num(n.target) || n.target <= 0 || n.target >= 100) bad('slo necesita target: el objetivo en %, entre 0 y 100 (por ejemplo 99.9)');
    if (n.value != null && (n.value < 0 || n.value > 100)) bad('value debe ser el cumplimiento en %, entre 0 y 100');
    if (n.values != null && !nums(n.values)) bad('values debe ser una lista de números: el % de presupuesto que queda en cada momento');
  }
  if (s === 'calendar') {
    if (n.days == null && n.values == null) odd('calendar sin days ni values: se pinta «sin datos»');
    if (n.values != null && n.from == null) bad('calendar con values necesita from: el primer día (AAAA-MM-DD)');
    if (obj(n.days)) { const k = Object.keys(n.days).find(d => X.ms(d) == null || !(n.days[d] == null || num(n.days[d]))); if (k) bad(`days[«${k}»] no válido; se espera { "AAAA-MM-DD": número }`); }
  }
  if (s === 'heatmap' && some(n.cells)) {
    const w = Math.max(0, ...n.cells.map(r => (list(r) ? r.length : 0)));
    if (list(n.rowLabels) && n.rowLabels.length !== n.cells.length) odd(`rowLabels trae ${n.rowLabels.length} nombres para ${n.cells.length} filas`);
    if (list(n.labels) && n.labels.length !== w) odd(`labels trae ${n.labels.length} nombres para ${w} columnas`);
  }
  if (s === 'trace' && some(n.spans)) {
    const known = new Set(n.spans.map(x => x && x.id).filter(x => x != null)), i = n.spans.findIndex(x => obj(x) && x.parent != null && !known.has(x.parent));
    if (i >= 0) odd(`spans[${i}].parent «${n.spans[i].parent}» no existe: se pinta en la raíz`);
  }
  if (s === 'states' && list(n.tracks)) n.tracks.forEach((t, i) => (obj(t) && list(t.spans) ? t.spans : []).forEach((q, j) => { if (!q || X.ms(q.from) == null || X.ms(q.to) == null || X.ms(q.to) <= X.ms(q.from)) bad(`tracks[${i}].spans[${j}] necesita from y to como fechas, con from anterior a to`); }));
  if (s === 'datatable' && n.columns != null) {
    if (!list(n.columns)) bad('columns debe ser una lista de nombres o de { key, label, type?, unit? }');
    else n.columns.forEach((c, i) => {
      if (typeof c !== 'string' && !(obj(c) && (c.key != null || c.label != null))) return bad(`columns[${i}] necesita key o label`);
      if (obj(c) && c.type != null && !COLS.includes(c.type)) odd(`columns[${i}].type «${c.type}» desconocido (válidos: ${COLS.join(', ')})`);
      const k = obj(c) ? c.key ?? c.label : c; if (list(n.data) && n.data.length && n.data.every(r => obj(r) && !(k in r))) odd(`columns[${i}]: ninguna fila trae «${k}»`);
    });
  }
  ['annotations', 'bands'].forEach(k => {
    if (n[k] == null) return; if (!list(n[k])) return bad(`${k} debe ser una lista`);
    n[k].forEach((a, i) => { if (!obj(a) || (k === 'bands' ? a.from == null || a.to == null : a.at == null)) bad(`${k}[${i}] necesita ${k === 'bands' ? 'from y to' : 'at'}`); else if (a.tone != null && !TONES.includes(a.tone)) odd(`${k}[${i}].tone «${a.tone}» desconocido (válidos: ${TONES.join(', ')})`); });
  });
}
