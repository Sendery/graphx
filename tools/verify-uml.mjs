/* Verificación de lo que GraphX sabe de UML, sin navegador.
 *   node tools/verify-uml.mjs
 * 1. las formas de UML se miden y se dibujan, con su estereotipo y su casco;
 * 2. `rel` pone las puntas y el trazo de cada relación, y lo que la arista declara a mano manda;
 * 3. montado: marcos de paquete y de nodo, relaciones paralelas, leyenda con puntas, insignias de fila,
 *    trazo punteado, grosor propio y los eventos que recibe la página que aloja el diagrama;
 * 4. cada ejemplo de examples/uml/ se monta sin avisos.                                              */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { JSDOM } from 'jsdom';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); console.log((c ? '  ✓ ' : '  ✗ ') + m); };

console.log('— formas —');
vm.runInThisContext(R('graphx-shapes.js'));
vm.runInThisContext(R('graphx.js'));
const GX = globalThis.GraphX, S = GX.shapes;
const UML = ['component', 'package', 'uml-node', 'artifact', 'state', 'object', 'usecase', 'interface', 'boundary', 'control', 'entity', 'signal-send', 'signal-receive', 'flow-final', 'history', 'history-deep'];
ok(UML.every(k => S.has(k)), `${UML.length} formas de UML registradas`);
const bad = [];
for (const dir of ['right', 'down']) for (const k of UML) {
  const n = { id: 'x', shape: k, label: 'Repositorio de pedidos', stereotype: ['entity', 'root'], rows: ['entry / abrir', { name: 'total', type: '12' }] };
  const lay = S.measure(n, { dir }), t = JSON.stringify(S.render(n, lay.w, lay.h, { dir }, lay));
  if (!(lay.w > 0 && lay.h > 0) || /NaN|undefined|Infinity/.test(t) || !t.includes('gx-card')) bad.push(k + '/' + dir);
}
ok(!bad.length, 'todas se miden y se dibujan en las dos orientaciones' + (bad.length ? ': ' + bad.join(', ') : ''));
const draw = n => { const lay = S.measure(n, {}); return JSON.stringify(S.render(n, lay.w, lay.h, {}, lay)); };
ok(S.stereotype({ stereotype: ['<<entity>>', 'root'] }) === '«entity, root»' && S.stereotype({}) === '', 'el estereotipo se escribe entre comillas angulares, uno o varios');
ok(['component', 'class', 'rect', 'usecase', 'interface'].every(k => draw({ shape: k, label: 'A', stereotype: 'service', rows: [] }).includes('«service»')), 'las formas de UML, las de flujo y la clase dibujan su estereotipo');
ok(S.stereoNative('class') && S.stereoNative('component') && !S.stereoNative('table') && !S.stereoNative('c4'), 'las que no lo dibujan lo dicen (el motor lo pasa al subtítulo)');
ok(draw({ shape: 'state', label: 'Abierto', rows: ['entry / abrir'] }).includes('entry / abrir') && draw({ shape: 'object', label: 'p1', rows: [{ name: 'total', type: '12' }] }).includes('total = 12'), 'estado con actividades internas y objeto con sus valores');
ok(['usecase', 'interface', 'boundary', 'control', 'entity', 'flow-final', 'history', 'uml-node', 'signal-send'].every(k => { const n = { shape: k, label: 'x' }, l = S.measure(n, {}); return !!S.hull(n, l.w, l.h); }), 'las aristas acaban en el contorno (elipse, bola, pentágono, canto del nodo)');
{
  const t = draw({ shape: 'class', label: 'Pedido', rows: [{ name: 'recalcular()', section: 'method', badge: { text: 'cc 12', tone: 'crit' } }, { name: 'total()', section: 'method', badge: 'cc 3' }] });
  ok(t.includes('cc 12') && t.includes('gx-rb t-crit') && t.includes('gx-rb t-muted'), 'clase: insignia por fila con su tono');
  const many = { shape: 'class', label: 'A', maxRows: 20, rows: Array.from({ length: 30 }, (_, i) => ({ name: 'm' + i + '()', section: 'method' })) };
  ok(S.measure(many, {}).rows.length === 20 && S.measure(Object.assign({}, many, { maxRows: undefined }), {}).rows.length === 14, 'clase: `maxRows` cambia el tope de filas');
}
ok(S.markers.socket && S.markers.contain, 'puntas nuevas: interfaz requerida (socket) y contención');

console.log('— relaciones —');
const model = edges => GX.buildModel({ nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'i', label: 'I', shape: 'interface' }], edges });
const one = e => model([Object.assign({ id: 'e', from: 'a', to: 'b' }, e)]).edges[0];
const WANT = { generalization: ['triangle', undefined, undefined], realization: ['triangle', undefined, 'dashed'], association: ['none', undefined, undefined], navigable: ['open', undefined, undefined],
  aggregation: ['none', 'odiamond', undefined], composition: ['none', 'diamond', undefined], dependency: ['open', undefined, 'dashed'], usage: ['open', undefined, 'dashed'],
  include: ['open', undefined, 'dashed'], extend: ['open', undefined, 'dashed'], import: ['open', undefined, 'dashed'], provides: ['lollipop', undefined, undefined], requires: ['socket', undefined, undefined], containment: ['none', 'contain', undefined] };
ok(GX.uml.rels.length === Object.keys(WANT).length && GX.uml.rels.every(k => { const e = one({ rel: k }), w = WANT[k]; return e.head === w[0] && e.tail === w[1] && e.line === w[2]; }), `${GX.uml.rels.length} relaciones con sus puntas y su trazo`);
ok(one({ rel: 'inherits' }).rel === 'generalization' && one({ rel: 'implements' }).rel === 'realization' && one({ rel: 'composes' }).rel === 'composition', 'alias: inherits, implements, composes…');
ok(one({ rel: 'dependency', head: 'arrow', line: 'solid' }).head === 'arrow' && one({ rel: 'dependency', head: 'arrow', line: 'solid' }).line === 'solid', 'lo que la arista declara a mano manda');
ok(one({ rel: 'include' }).label === '«include»' && one({ rel: 'usage', label: 'lee' }).label === '«use» lee' && one({ stereotype: 'HTTPS' }).label === '«HTTPS»', 'el estereotipo de una arista encabeza su etiqueta');
ok(one({ rel: 'dependency' }).kind === 'dependency' && one({ rel: 'dependency', kind: 'event' }).kind === 'event' && one({ rel: 'no-existe' }).rel === undefined, 'una relación es una dependencia salvo que diga otro `kind`; una desconocida se ignora');
ok(model([{ id: 'p', from: 'a', to: 'i', rel: 'provides' }]).edges[0].head === 'none', 'una interfaz ofrecida que ya es una pieza no repite la bola');
{
  const m = GX.buildModel({ nodes: [{ id: 'a', label: 'A', stereotype: 'service' }, { id: 'b', label: 'B', shape: 'class', stereotype: 'entity', subtitle: 's' }, { id: 't', label: 'T', shape: 'table', stereotype: 'table', subtitle: 'pedidos' }] }).M;
  ok(m.get('a').subtitle === '«service»' && m.get('b').subtitle === 's' && m.get('b').stNative && m.get('t').subtitle === '«table» · pedidos', 'pieza: el estereotipo va al subtítulo si su forma no lo dibuja');
}

console.log('— motor —');
const page = spec => `<!doctype html><html><head><style>${R('graphx.css')}</style></head><body>
<div data-gx><script type="application/json" class="gx-spec">${JSON.stringify(spec).replace(/</g, '\\u003c')}</script></div>
<script>${R('vendor/elk.bundled.js')}</script><script>${R('graphx-shapes.js')}</script><script>${R('graphx-layouts.js')}</script><script>${R('graphx.js')}</script><script>${R('graphx-fx.js')}</script>
<script>window.__ev = []; ['select', 'edge', 'open', 'message'].forEach(n => document.addEventListener('gx:' + n, e => window.__ev.push([n, e.detail]))); GraphX.mountAll(document)</script></body></html>`;
async function mount(spec) {
  const dom = new JSDOM(page(spec), { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }); w.HTMLCanvasElement.prototype.getContext = () => null; } });
  const w = dom.window; await new Promise(r => w.addEventListener('load', r));
  const host = w.document.querySelector('[data-gx]'); await host._gx.ready; await new Promise(r => setTimeout(r, 700));
  return { w, host, gx: host._gx };
}
const J = f => JSON.parse(R('examples/uml/' + f));
{
  const spec = J('clases.json');
  spec.edges.push({ id: 'extra', from: 'Pedido', to: 'Entidad', rel: 'dependency', label: 'valida' }, { id: 'pt', from: 'Repo', to: 'Pasarela', kind: 'event', line: 'dotted', width: 4 });
  const { w, host, gx } = await mount(spec);
  ok(host.querySelectorAll('.gx-group.fr-package .gx-gdeco').length === 2 && /^M0,1V-9/.test(host.querySelector('.gx-group.fr-package .gx-gdeco').getAttribute('d')), 'un contenedor con `frame: "package"` lleva la pestaña del paquete');
  const between = [...host.querySelectorAll('.gx-edge')].filter(g => /^v:Pedido>Entidad/.test(g.getAttribute('data-id')));
  ok(between.length === 2 && between.some(g => /-m-triangle-/.test(g.querySelector('.gx-eline').getAttribute('marker-end') || '')) && between.some(g => g.classList.contains('dashed')), 'dos relaciones distintas entre las mismas piezas son dos líneas, cada una con sus puntas');
  ok(!!host.querySelector('marker[id*="-m-diamond-"]') && !!host.querySelector('marker[id*="-m-odiamond-"]') && !!host.querySelector('marker[id*="-m-open-"]'), 'puntas de composición, agregación y dependencia');
  const dotted = host.querySelector('.gx-edge.dotted');
  ok(!!dotted && dotted.classList.contains('sized') && dotted.querySelector('.gx-eline').style.strokeWidth === '4.0px', '`line: "dotted"` y `width` en una arista');
  ok(host.querySelectorAll('.gx-rb').length === 3 && !!host.querySelector('.gx-rb.t-warn'), 'insignias de fila en la clase');
  const lg = host.querySelector('.gx-legend') || host;
  ok(lg.querySelectorAll('.gx-lg-m').length >= 5 && /composición/.test(lg.textContent) && /herencia/.test(lg.textContent), 'la leyenda lista las relaciones usadas, con sus puntas');
  ok(/«aggregate root»/.test(host.textContent) && /«layer»/.test(host.textContent), 'estereotipos en la clase y en la cabecera del contenedor');
  gx.select('Pedido'); gx.select('Linea');
  const ev = w.__ev;
  ok(ev.filter(e => e[0] === 'select').map(e => e[1].id).join() === 'Pedido,Linea', 'la página recibe `gx:select` con la pieza elegida');
  host.querySelector('.gx-node[data-id="Cliente"]').dispatchEvent(new w.MouseEvent('dblclick', { bubbles: true }));
  ok(ev.some(e => e[0] === 'open' && e[1].id === 'Cliente'), 'y `gx:open` con el doble clic');
  ok([...host.querySelectorAll('button')].filter(b => /Solo cambios/.test(b.textContent)).every(b => b.style.display === 'none'), 'sin `delta` en el JSON no se ofrece «Solo cambios»');
}
{
  const { host } = await mount(J('despliegue.json'));
  ok(host.querySelectorAll('.gx-group.fr-node .gx-gdeco').length === 3 && /l10,-10/.test(host.querySelector('.gx-group.fr-node .gx-gdeco').getAttribute('d')), 'un contenedor con `frame: "node"` lleva el canto del nodo de despliegue');
}
{
  const { w, host } = await mount({ title: 's', graphTab: false, nodes: [{ id: 'a', label: 'A', summary: 'a' }, { id: 'b', label: 'B', summary: 'b' }], edges: [], flows: [{ id: 'f', title: 'F', participants: ['a', 'b'], messages: [{ id: 'm1', from: 'a', to: 'b', label: 'hola' }] }] });
  host.querySelector('.gx-seq-msg').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  ok(w.__ev.some(e => e[0] === 'message' && e[1].id === 'm1' && e[1].flow === 'f'), 'un mensaje de una secuencia avisa con `gx:message`');
}
console.log('— ejemplos —');
for (const f of fs.readdirSync(path.join(ROOT, 'examples/uml')).filter(x => x.endsWith('.json')).sort()) {
  const spec = J(f), { host, gx } = await mount(spec);
  const leaves = [...gx.model.M.values()].filter(n => n.shape && !n.children.length).length;
  ok(GX.buildModel(spec).warn.length === 0 && host.querySelectorAll('.gx-shape').length === leaves && host.querySelectorAll('.gx-edge').length > 0, `${f}: ${leaves} formas y ${host.querySelectorAll('.gx-edge').length} aristas`);
}
console.log(fail.length ? `\n✗ ${fail.length} fallos` : '\n✓ todo en orden');
process.exit(fail.length ? 1 : 0);
