/* Verificación de los paneles de datos (graphx-panels.js), sin navegador.
 *   node tools/verify-panels.mjs
 * 1. escalas: marcas de tiempo, resumen de series largas y percentiles;
 * 2. cada forma con datos corrientes, vacíos, nulos y extremos: ni NaN ni nada fuera de la pieza;
 * 3. tabla y texto de cada forma, en español y en inglés;
 * 4. validación en graphx-build.mjs, con un mensaje útil por cada error;
 * 5. en el motor: tablero, cursor sincronizado, leyenda, teclado, datos en vivo sin recolocar,
 *    línea de tiempo, bloques del panel lateral y exportación sin variables. */
import fs from 'fs';
import os from 'os';
import path from 'path';
import vm from 'vm';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { JSDOM } from 'jsdom';
import { standaloneSVG } from '../mod/graphx-mod/server/svgout.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); console.log((c ? '  ✓ ' : '  ✗ ') + m); };
const wait = ms => new Promise(r => setTimeout(r, ms));

const box = { console }; box.globalThis = box; vm.createContext(box);
['graphx-shapes.js', 'graphx-layouts.js', 'graphx-panels.js'].forEach(f => vm.runInContext(R(f), box));
const { panels: P, shapes: S, layouts: Lay } = box.GraphX, X = P.axis;
const walk = (t, f) => { f(t); t.children.forEach(c => walk(c, f)); };
const all = t => { const out = []; walk(t, x => out.push(x)); return out; };
const words = t => all(t).filter(x => x.text != null).map(x => x.text);

console.log('— escalas —');
ok(X.ms('2026-03-01') === Date.UTC(2026, 2, 1) && X.ms('ayer') == null && X.dur('5m') === 3e5 && X.dur('2h') === 72e5 && !X.dur('pronto'), 'fechas y duraciones: las válidas se leen y las demás se rechazan');
{
  const n = X.nice(0, 1174, 5, 'ms'); ok(n.lo === 0 && n.hi >= 1174 && n.ticks.length >= 3 && n.ticks.length <= 8, `marcas redondas: ${n.ticks.join(' ')}`);
  const long = Array.from({ length: 5000 }, (_, i) => (i === 3210 ? 1e6 : i % 7)), t = X.thin(long, i => i * 200 / 5000, 200).flat();
  ok(t.length < 1000 && t.includes(1e6), `5000 muestras en 200 px quedan en ${t.length / 2} puntos y el pico sobrevive`);
  const H = X.binsOf({ values: Array.from({ length: 101 }, (_, i) => i) }); ok(X.quantile(H, .5) === 50 && X.quantile(H, .95) === 95, 'percentiles exactos cuando hay muestras');
  const B = X.binsOf({ buckets: [{ to: 10, count: 5 }, { le: 20, count: 5 }] }); ok(B.total === 10 && X.quantile(B, .75) === 15, 'percentiles interpolados con tramos ya contados (to o le)');
}

console.log('— formas —');
const day = '2026-03-12', nums = Array.from({ length: 48 }, (_, i) => 100 + 40 * Math.sin(i / 6));
const good = {
  timeseries: { series: [{ label: 'p50', values: nums }, { label: 'p95', values: nums.map(v => v * 2) }], from: day, step: '30m', unit: 'ms', thresholds: [200, 260], annotations: [{ at: '2026-03-12T10:00', label: 'v2' }], bands: [{ from: '2026-03-12T10:00', to: '2026-03-12T12:00', tone: 'crit' }] },
  stat: { value: 1850, unit: 'ms', thresholds: [1000, 1500], change: 12, good: 'down', spark: [1, 2, 3] },
  bargauge: { items: [{ label: 'CPU', value: 64 }, { label: 'Disco', value: 93 }], unit: '%', thresholds: [70, 90] },
  states: { from: day, step: '1h', tracks: [{ label: 'web', values: ['ok', 'ok', 'down', 'ok'] }, { label: 'api', values: ['ok', 'warn', 'ok', 'ok'] }] },
  heatmap: { cells: [[1, 2, 3], [4, 5, 9]], rowLabels: ['a', 'b'], labels: ['x', 'y', 'z'] },
  histogram: { values: nums, unit: 'ms' },
  datatable: { columns: ['Zona', { key: 'v', label: 'Ventas', type: 'bar', unit: 'EUR' }, { key: 'd', label: 'Var.', type: 'delta' }, { key: 't', label: 'Año', type: 'spark' }, { key: 'e', label: 'Estado', type: 'status' }], data: [{ Zona: 'Norte', v: 1200, d: 4, t: [1, 2, 3], e: 'ok' }, { Zona: 'Sur', v: 800, d: -2, t: [3, 2, 1], e: 'down' }] },
  logs: { lines: ['10:00:01 [error] plazo agotado', { time: '10:00:02', level: 'info', source: 'api', text: 'listo' }] },
  trace: { spans: [{ id: 'a', label: 'GET /', start: 0, duration: 120 }, { id: 'b', parent: 'a', label: 'sql', start: 20, duration: 80, error: true }] },
  funnel: { items: [{ label: 'Visitas', value: 1000 }, { label: 'Compra', value: 80 }] },
  scatter: { points: [{ x: 1, y: 2, label: 'a', group: 'g' }, [3, 4]], xLabel: 'coste', yLabel: 'venta' },
  slo: { target: 99.9, value: 99.95, window: '30d', values: [100, 80, 50] },
  calendar: { from: '2026-01-01', values: nums }
};
const hard = {
  timeseries: [{ series: [] }, { values: [] }, { values: [null, null] }, { values: [5] }, { values: [0, 0, 0] }, { values: [-3, null, 1e12, NaN] }, { plot: 'bars', values: [-5, 5] }, { plot: 'stack', series: [{ values: [1] }, { values: [1, 2, 3] }] }, { plot: 'step', values: [1, 2] }],
  stat: [{}, { value: null }, { value: -1e15, unit: 'EUR', change: 0 }, { text: 'x'.repeat(200) }], bargauge: [{}, { items: [] }, { items: [{ label: 'a', value: null }, { label: 'b', value: -4 }] }],
  states: [{}, { tracks: [] }, { tracks: [{ label: 'a', values: [null] }] }, { plot: 'status', tracks: [{ label: 'a', spans: [{ from: day, to: '2026-03-13', state: 'on' }] }] }],
  heatmap: [{}, { cells: [[]] }, { cells: [[0, 0], [0, 0]] }, { cells: [[null, 1], [2]] }], histogram: [{}, { values: [] }, { values: [7] }, { values: [7, 7, 7] }], datatable: [{}, { data: [] }, { data: [[1, 'a'], [2, null]] }],
  logs: [{}, { lines: [] }, { lines: ['x'.repeat(500), {}] }], trace: [{}, { spans: [] }, { plot: 'flame', spans: [{ label: 'a', start: 0, duration: 0 }] }, { spans: [{ id: 1, parent: 2, label: 'a', start: 0, duration: 1 }, { id: 2, parent: 1, label: 'b', start: 0, duration: 1 }] }],
  funnel: [{}, { items: [{ label: 'a', value: 0 }] }], scatter: [{}, { points: [] }, { points: [[1, 1]] }], slo: [{ target: 99.9 }, { target: 99.9, value: 90 }, { target: 99.9, value: 100 }], calendar: [{}, { days: {} }, { days: { '2026-01-01': 0 } }]
};
ok(P.names.length === 13 && P.names.every(k => good[k] && hard[k] && S.has(k) && S.families[k] === 'panel'), 'las 13 formas están registradas en la familia «panel»');
/* dentro de la pieza: rectángulos, círculos y anclas de texto */
const inside = (m, w, h) => all(m.tree).every(t => { const a = t.attrs, n = k => (a[k] == null ? 0 : +a[k]); return t.tag === 'rect' ? n('x') >= -1 && n('y') >= -1 && n('x') + n('width') <= w + 1 && n('y') + n('height') <= h + 1 : t.tag === 'circle' ? n('cx') >= -1 && n('cx') <= w + 1 && n('cy') >= -1 && n('cy') <= h + 1 : t.tag === 'text' ? n('x') >= -1 && n('x') <= w + 1 && n('y') >= 0 && n('y') <= h + 1 : true; });
const clean = m => !/NaN|undefined|Infinity/.test(JSON.stringify(m.tree) + m.label);
for (const k of P.names) {
  const bad = []; let count = 0;
  for (const [i, d] of [good[k], ...hard[k]].entries()) for (const lang of ['es', 'en']) for (const [w, h] of [[220, 110], [340, 220], [900, 300]]) {
    count++; const n = { id: 'n', label: 'Título', shape: k, ...d };
    try { const m = P.build(n, w, h, { lang }); if (!clean(m)) bad.push(`caso ${i} a ${w}×${h}: NaN`); if (!inside(m, w, h)) bad.push(`caso ${i} a ${w}×${h}: algo se sale`); if (!m.label) bad.push('sin texto alternativo'); if (m.hit) for (let j = 0; j < Math.min(m.len, 60); j++) m.hit(j); if (m.probe) m.probe(w / 2, h / 2); } catch (e) { bad.push(`caso ${i} a ${w}×${h}: ${e.message}`); }
  }
  ok(!bad.length, `${k}: ${count} dibujos dentro de su pieza${bad.length ? ' → ' + [...new Set(bad)].slice(0, 4).join(' · ') : ''}`);
}
ok(P.names.every(k => words(P.build({ label: 'x', shape: k, ...(k === 'slo' ? { target: 99.9 } : {}) }, 340, 200, { lang: 'es' }).tree).some(t => /Sin datos/i.test(t))) && words(P.build({ label: 'x', shape: 'timeseries' }, 340, 200, { lang: 'en' }).tree).includes('No data'), 'sin datos lo dicen, en los dos idiomas');
{
  const m = P.build({ label: 'x', shape: 'timeseries', series: Array.from({ length: 7 }, (_, i) => ({ label: 's' + i, values: [i, i + 1] })) }, 500, 260, {}), css = all(m.tree).map(t => t.attrs.style).filter(Boolean).join(' ');
  ok(['p0', 'p4'].every(c => css.includes(`--gx-${c}`)) && !/--gx-p[5-9]/.test(css) && css.includes('--gx-faint'), 'cinco colores de serie como mucho; de la sexta en adelante, gris');
  const flat = JSON.stringify(P.names.map(k => P.build({ label: 'x', shape: k, ...good[k] }, 400, 240, {}).tree)) + P.css; ok(!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(flat), 'ni un color fijo: todo sale de los tokens del tema');
  const st = P.build({ label: 'x', shape: 'stat', ...good.stat }, 220, 110, { lang: 'es' }), t = words(st.tree); ok(t.includes('◆') && t.some(x => /1,85/.test(x)) && /crítico/.test(st.label), 'el umbral se marca con símbolo y se dice en el texto alternativo, no solo con color');
  const big = P.build({ label: 'x', shape: 'timeseries', values: Array.from({ length: 5000 }, (_, i) => Math.sin(i / 50)) }, 400, 220, {}); ok(JSON.stringify(big.tree).length < 30000, `5000 puntos: el dibujo pesa ${(JSON.stringify(big.tree).length / 1024).toFixed(0)} KB`);
}

console.log('— tabla y texto —');
for (const k of P.names) {
  const n = { label: 'x', shape: k, ...good[k] }, es = P.table(n, { lang: 'es' }), tx = [20, 40, 90].map(w => ({ w, l: P.text(n, { lang: 'es', w }) }));
  ok(es.rows.length > 0 && es.rows.every(r => r.length === es.cols.length) && tx.every(({ w, l }) => l.length && l.every(x => x.t.length <= w && !/NaN|undefined/.test(x.t))), `${k}: tabla de ${es.rows.length} filas y texto de ${tx[1].l.length} líneas`);
}
ok(P.names.every(k => hard[k].every(d => { const n = { label: 'x', shape: k, ...d }; P.table(n, {}); return P.text(n, { lang: 'en', w: 30 }).length > 0; })), 'los casos vacíos y extremos también tienen texto');

{ const t = (n, w) => P.text({ label: 'x', ...n }, { lang: 'es', w }).map(x => x.t).join('\n');
  ok(/▓ alto {2}█ bajo/.test(t({ shape: 'states', tracks: [{ label: 'a', values: ['alto', 'bajo'] }] }, 30)), 'los estados sin tono llevan una trama cada uno y la línea que las explica');
  ok(/^▲ 95%  ↑ 3/.test(t({ shape: 'stat', value: 95, unit: '%', change: 3, thresholds: [90, 98] }, 30)), 'en texto, el aviso es ▲ y la variación ↑'); }
{ vm.runInContext(R('graphx-mermaid.js'), box);
  const n = box.GraphX.fromMermaid('flowchart LR\n  a --> b\n  %% @gx a { "shape": "timeseries", "step": "5m", "series": [{ "label": "p95", "values": [1, 2] }] }\n  %% @gx b { "series": [] }').spec.nodes;
  ok(n[0].series && n[0].step === '5m' && !n[1].series, 'un panel entra por `%% @gx` en Mermaid; sus campos no pasan a otras formas'); }

console.log('— validación —');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gx-panels-'));
const check = spec => { const f = path.join(tmp, 'a.json'); fs.writeFileSync(f, JSON.stringify(spec)); const r = spawnSync(process.execPath, [path.join(ROOT, 'graphx-build.mjs'), f, '--check'], { encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };
const one = (shape, d) => ({ title: 't', nodes: [{ id: 'n', label: 'N', summary: 's', shape, ...d }] });
{ const r = check({ title: 't', layout: { mode: 'dashboard' }, nodes: P.names.map(k => ({ id: k, label: k, summary: 's', shape: k, ...good[k], blocks: [{ type: k, title: k, ...good[k] }] })) }); ok(r.code === 0 && !/⚠/.test(r.out), 'las 13 formas, como piezas y como bloques, pasan sin avisos' + (r.code || /⚠/.test(r.out) ? '\n' + r.out : '')); }
for (const [shape, d, re, bad] of [
  ['timeseries', { series: [{ label: 'a', values: [1, 'dos'] }] }, /series\[0\]\.values debe ser una lista de números/, 1], ['timeseries', { values: [1, 2], from: 'ayer', step: '1h' }, /from «ayer» no es una fecha/, 1],
  ['timeseries', { values: [1, 2], from: day, step: 'pronto' }, /step «pronto» no válido/, 1], ['timeseries', { values: [1], plot: 'tarta' }, /plot «tarta» desconocido \(válidos: line/, 0], ['timeseries', { values: [1, 2], labels: ['a'] }, /labels trae 1 elementos para 2 muestras/, 0],
  ['stat', {}, /stat sin value ni text/, 0], ['bargauge', { items: [{ label: 'a', value: 'x' }] }, /items\[0\] no válido; se espera \{ label, value \}/, 1], ['states', { tracks: [{ label: 'a' }] }, /tracks\[0\] no válido/, 1],
  ['heatmap', { cells: [[1], [2]], rowLabels: ['a'] }, /rowLabels trae 1 nombres para 2 filas/, 0], ['histogram', { values: [1], percentiles: [150] }, /percentiles debe ser/, 1], ['datatable', { data: [{ a: 1 }], columns: [{ key: 'b' }] }, /ninguna fila trae «b»/, 0],
  ['trace', { spans: [{ label: 'a', start: 0, duration: 5, parent: 'z' }] }, /parent «z» no existe/, 0], ['scatter', { points: [{ x: 1 }] }, /points\[0\] no válido/, 1], ['slo', { value: 99 }, /slo necesita target/, 1], ['calendar', { values: [1, 2] }, /necesita from/, 1], ['logs', { lines: 'texto' }, /lines debe ser una lista/, 1]
]) { const r = check(one(shape, d)); ok(re.test(r.out) && (r.code !== 0) === !!bad, `${shape}: ${bad ? 'error' : 'aviso'} «${(re.exec(r.out) || ['no sale'])[0]}»`); }
fs.rmSync(tmp, { recursive: true, force: true });
ok(['servicio', 'negocio', 'energia'].every(f => { const r = spawnSync(process.execPath, [path.join(ROOT, 'graphx-build.mjs'), path.join(ROOT, `examples/panels/${f}.json`), '--check', '--strict'], { encoding: 'utf8' }); return r.status === 0; }), 'los tres ejemplos pasan con --strict');

console.log('— motor —');
async function mount(spec, { width = 1200, panels = true, attrs = '' } = {}) {
  const src = ['vendor/elk.bundled.js', 'graphx-shapes.js', 'graphx-layouts.js', panels && 'graphx-panels.js', 'graphx.js', 'graphx-fx.js'].filter(Boolean);
  const dom = new JSDOM(`<!doctype html><html><head><style>${R('graphx.css')}</style></head><body><div data-gx ${attrs}><script type="application/json" class="gx-spec">${JSON.stringify(spec).replace(/</g, '\\u003c')}</script></div>${src.map(f => `<script>${R(f)}</script>`).join('')}<script>GraphX.mountAll(document)</script></body></html>`, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }); w.HTMLCanvasElement.prototype.getContext = () => null; w.Element.prototype.setPointerCapture = function () {};
    Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { get() { return width; } }); w.Element.prototype.getBoundingClientRect = function () { return { left: 0, top: 0, x: 0, y: 0, width, height: 700, right: width, bottom: 700 }; };
    if (!w.PointerEvent) w.PointerEvent = class extends w.MouseEvent { constructor(t, o = {}) { super(t, o); this.pointerId = 1; this.pointerType = o.pointerType || 'mouse'; } };
    w.console.error = (...a) => { fail.push('error en la página: ' + a.join(' ').slice(0, 200)); };
  } });
  const w = dom.window; await new Promise(r => w.addEventListener('load', r)); const host = w.document.querySelector('[data-gx]'); await host._gx.ready; await wait(700);
  return { w, host, gx: host._gx, el: id => host.querySelector(`.gx-node[data-id="${id}"]`), rect: id => host._gx.state.rects.get(id) };
}
const servicio = JSON.parse(R('examples/panels/servicio.json')), energia = JSON.parse(R('examples/panels/energia.json')), clone = o => JSON.parse(JSON.stringify(o));
{
  const m = await mount(servicio), { host, w, el, rect } = m, ids = servicio.nodes.map(n => n.id);
  ok(Lay.has('dashboard') && host.classList.contains('gx-mode-dashboard') && ids.every(id => el(id) && el(id).querySelector('.gx-pn, .gx-shape')), 'el tablero dibuja sus trece paneles');
  const over = (a, b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1, rs = ids.map(rect);
  ok(rs.every((a, i) => rs.every((b, j) => j <= i || !over(a, b))) && Math.abs(rect('disp').x - rect('lat').x) < 1 && Math.abs(rect('deploy').x + rect('deploy').w - rect('traf').x - rect('traf').w) < 1, 'nada se pisa y las filas llenan el ancho');
  const lat = el('lat'), pn = lat.querySelector('.gx-pn'), ev = (t, target, o) => target.dispatchEvent(new w.PointerEvent(t, Object.assign({ bubbles: true, clientX: 300, clientY: 120 }, o)));
  ev('pointermove', pn); await wait(80); const tip = host.querySelector('.gx-pn-tip');
  ok(tip && tip.classList.contains('on') && /p95/.test(tip.textContent) && /ms|s/.test(tip.textContent), `el cursor dice su valor: «${tip && tip.textContent.slice(0, 40)}»`);
  ok(el('traf').querySelector('.gx-pn-cur') && el('estado').querySelector('.gx-pn-cur') && !el('hist').querySelector('.gx-pn-cur'), 'los paneles con el mismo eje de tiempo se marcan a la vez; los demás, no');
  ev('pointerleave', host); await wait(80); ok(!tip.classList.contains('on') && !host.querySelector('.gx-pn-cur'), 'al salir no queda nada marcado');
  const lg = lat.querySelectorAll('.gx-pn-lg')[1]; lg.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); ok(lat.querySelector('.gx-pn').classList.contains('hl') && lat.querySelectorAll('.gx-pn-s.on').length > 0 && !m.gx.state.selected, 'un clic en la leyenda resalta su serie sin abrir el panel'); lg.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); ok(!lat.querySelector('.gx-pn').classList.contains('hl'), 'otro clic lo quita');
  lat.focus(); const key = k => lat.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); key('End'); key('ArrowLeft'); ok(/23:30/.test((host.querySelector('.gx-pn-live') || {}).textContent || ''), `con el teclado se recorre y se anuncia: «${(host.querySelector('.gx-pn-live') || {}).textContent}»`); key('Escape'); ok(!tip.classList.contains('on'), 'Escape lo cierra');

  const before = JSON.stringify([...m.gx.state.rects]), node = lat, seen = lat.getAttribute('aria-label'), t0 = Date.now();
  for (let i = 0; i < 500; i++) m.gx.setData({ nodes: { lat: { append: { values: [100 + i, 200 + i, 300 + i] } }, p95: { value: i }, uso: { items: [{ label: 'CPU', value: i % 100 }] }, logs: { append: { line: `10:00:00 [warn] línea ${i}` } } } });
  const spent = Date.now() - t0; await wait(120);
  ok(JSON.stringify([...m.gx.state.rects]) === before && el('lat') === node && node.getAttribute('aria-label') !== seen, 'los datos en vivo cambian el dibujo sin recolocar ni rehacer la pieza');
  ok(spent < 1000, `500 lotes en ${spent} ms: se juntan y se pintan una vez por fotograma`);
  ok(/799 ms/.test(node.textContent) && /línea 499/.test(el('logs').textContent) && m.gx.model.M.get('lat').series[0].values.length === 96 && servicio.nodes.find(n => n.id === 'lat').series[0].values.length === 96, 'append mantiene la ventana y no toca el JSON de partida');
  const { svg } = standaloneSVG(w, host, host.querySelector('.gx-stage > .gx-svg'), { flat: true, theme: 'dark', bbox: m.gx.state.bbox }); ok(!svg.includes('var(--') && !svg.includes('NaN') && /fill:rgba\(|stroke:#/.test(svg), 'la exportación plana sale con los colores resueltos');
  m.gx.destroy(); w.close();
}
{
  const { host, rect, w } = await mount(energia);
  ok(energia.edges.length === host.querySelectorAll('.gx-edge').length && rect('inv').w < rect('prod').w, 'tarjetas y paneles conviven conectados; las tarjetas conservan su tamaño');
  w.close();
  const s = await mount(servicio, { width: 366 }); ok(Math.abs(s.rect('disp').y - s.rect('p95').y) < 1 && s.rect('lat').w > 300 && s.rect('traf').y > s.rect('lat').y + s.rect('lat').h - 1 && s.host.classList.contains('gx-autoh'), 'en estrecho: cifras de dos en dos, lo demás en una columna a lo ancho y el lienzo tan alto como haga falta'); s.w.close();
}
{
  const spec = { title: 't', layout: { mode: 'dashboard' }, nodes: [{ id: 'lat', label: 'Latencia', shape: 'timeseries', series: [{ label: 'p50', values: [1] }, { label: 'p95', values: [1] }] }, { id: 'cpu', label: 'CPU', shape: 'stat', value: 0, unit: '%' }, { id: 'api', label: 'API', kind: 'service', blocks: [{ type: 'chart', kind: 'bar', labels: ['a', 'b'], series: [{ label: 's', values: [1, 2] }] }, { type: 'bargauge', title: 'Discos', items: [{ label: 'sda', value: 3 }] }, { type: 'slo', title: 'SLO', target: 99.9, value: 99.95 }] }], timeline: { data: 'time\tcpu\tlat.p50\tlat.p95\n10:00\t10\t5\t9\n10:01\t20\t6\t12\n10:02\t30\t7\t15' } };
  const { host, w, el, gx } = await mount(spec), sl = host.querySelector('[role="slider"]'); sl.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); await wait(120);
  ok(/20%/.test(el('cpu').textContent) && /12/.test(el('lat').getAttribute('aria-label')) && el('lat').querySelector('.gx-pn-now'), 'la línea de tiempo alimenta los paneles, serie a serie, y marca el instante');
  gx.select('api'); await wait(150); const pb = [...host.querySelectorAll('.gx-panel svg.gx-pnb')]; ok(pb.length === 3 && pb[0].classList.contains('gx-bk-chart') && host.querySelectorAll('.gx-panel .gx-pn-tab table').length >= 2, 'los bloques del panel lateral usan los mismos paneles, con su tabla de datos');
  gx.select('lat'); await wait(150); ok(host.querySelector('.gx-panel svg.gx-pnb[data-gxn="lat"]'), 'al abrir un panel, el lateral lo enseña ampliado'); w.close();
}
{
  const spec = { title: 't', nodes: [{ id: 'k', label: 'Pedidos', shape: 'kpi', value: 0 }], timeline: { data: 'time\tk.value\n10:00\t1\n10:01\t2\n10:02\t4' } }, h = async panels => { const m = await mount(spec, { panels }), z = m.rect('k').h; m.w.close(); return z; };
  const [a, b] = [await h(true), await h(false)]; ok(a === b && a > 100, `un kpi con línea de tiempo conserva su tendencia con el módulo cargado (${a} y ${b} px)`);
}
{
  const spec = clone(servicio); delete spec.layout; const { host, w } = await mount(spec, { attrs: 'data-fx="false"' }); ok(host.querySelectorAll('.gx-pn').length > 10, 'fuera del tablero y sin efectos, los paneles se dibujan igual'); w.close();
  const old = await mount({ title: 't', nodes: [{ id: 'a', label: 'A', shape: 'timeseries', values: [1, 2] }, { id: 'b', label: 'B', blocks: [{ type: 'chart', labels: ['a', 'b'], series: [{ label: 's', values: [1, 2] }] }] }] }, { panels: false }); ok(old.el('a') && !old.host.querySelector('.gx-pn'), 'sin cargar el módulo, una forma suya se queda en tarjeta y nada se rompe'); old.w.close();
}

console.log(fail.length ? `\n❌ ${fail.length} fallos:\n  - ${fail.join('\n  - ')}` : '\n✅ Sin fallos');
process.exit(fail.length ? 1 : 0);
