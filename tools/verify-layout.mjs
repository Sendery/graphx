/* Verificación del layout del grafo (ELK) y del layout sobre ejes, sin navegador.
 *   node tools/verify-layout.mjs
 * 1. ELK: tarjetas de un mismo ancho, carriles sueltos con su caja alrededor de sus piezas, troncos
 *    compartidos con una sola etiqueta y orígenes en la primera columna;
 * 2. ejes: bandas, números, mezcla, carriles como bandas y lo que no tiene posición;
 * 3. el builder avisa de bandas y números que no existen;
 * 4. bucles de realimentación: signos, retrasos, R/B, oscilación, insignias y avisos;
 * 5. encuadre y adaptación al lienzo: huecos entre flotantes, escala de lectura, una columna en un móvil,
 *    filas en un lienzo ancho, secuencia a lo ancho y todo lo que se puede fijar a mano.             */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { JSDOM } from 'jsdom';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); console.log((c ? '  ✓ ' : '  ✗ ') + m); };
/* `size`: jsdom no mide; con esto el lienzo dice tener ese tamaño */
async function mountSpec(spec, fx, size) {
  const html = `<!doctype html><html><head><style>${R('graphx.css')}</style></head><body><div data-gx><script type="application/json" class="gx-spec">${JSON.stringify(spec).replace(/</g, '\\u003c')}</script></div>
<script>${R('vendor/elk.bundled.js')}</script><script>${R('graphx-shapes.js')}</script><script>${R('graphx-layouts.js')}</script><script>${R('graphx.js')}</script>${fx ? `<script>${R('graphx-fx.js')}</script>` : ''}<script>GraphX.mountAll(document)</script></body></html>`;
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }); w.HTMLCanvasElement.prototype.getContext = () => null;
    if (size) { const box = w.Element.prototype.getBoundingClientRect; w.Element.prototype.getBoundingClientRect = function () { return this.closest && (this.matches('.gx-stage') || this.matches('.gx-svg')) ? { x: 0, y: 0, left: 0, top: 0, right: size[0], bottom: size[1], width: size[0], height: size[1] } : box.call(this); }; } } });
  const w = dom.window; await new Promise(r => w.addEventListener('load', r));
  const host = w.document.querySelector('[data-gx]'); await host._gx.ready; await new Promise(r => setTimeout(r, 900));
  return { host, gx: host._gx, win: w };
}
const inside = (a, b) => a.x >= b.x - .5 && a.y >= b.y - .5 && a.x + a.w <= b.x + b.w + .5 && a.y + a.h <= b.y + b.h + .5;
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const cx = r => r.x + r.w / 2, cy = r => r.y + r.h / 2;

/* 1 · ELK */
console.log('— grafo —');
const lanes = {
  title: 't', lanes: [{ id: 'l1', label: 'Uno' }, { id: 'l2', label: 'Un carril con un nombre largo de verdad' }, { id: 'l3', label: 'Tres' }],
  nodes: [
    { id: 'a', lane: 'l1', label: 'A', summary: 's' }, { id: 'b', lane: 'l1', label: 'Una etiqueta bastante más larga', summary: 's' },
    { id: 'c', lane: 'l2', label: 'C', summary: 's' }, { id: 'd', lane: 'l3', label: 'D', summary: 's' }, { id: 'e', lane: 'l3', label: 'E', summary: 's' }],
  edges: [
    { id: 'x1', from: 'a', to: 'd', kind: 'event', label: 'pedido' }, { id: 'x2', from: 'b', to: 'd', kind: 'event', label: 'pedido' },
    { id: 'x3', from: 'c', to: 'e', kind: 'call', label: 'lee' }, { id: 'x4', from: 'a', to: 'c', kind: 'call' }]
};
{
  const { host, gx } = await mountSpec(lanes), r = id => gx.state.rects.get(id);
  const ws = ['a', 'b', 'c', 'd', 'e'].map(id => Math.round(r(id).w));
  ok(new Set(ws).size === 1, `tarjetas del mismo ancho (${ws[0]})`);
  ok(['a', 'b'].every(id => inside(r(id), r('l1'))) && inside(r('c'), r('l2')) && ['d', 'e'].every(id => inside(r(id), r('l3'))), 'carril suelto: su caja envuelve a sus piezas');
  ok(r('l1').x + r('l1').w <= r('l2').x && r('l2').x + r('l2').w <= r('l3').x, 'carriles sueltos: en orden y sin pisarse');
  const band = gx.state.bands.find(b => b.id === 'l2');
  ok(band && band.w >= 290, `la columna de un carril estrecho cabe su cabecera (${band && Math.round(band.w)} px)`);
  const labs = [...host.querySelectorAll('.gx-elabel')].map(l => l.textContent);
  ok(labs.filter(t => t === 'pedido').length === 1 && labs.includes('lee'), 'tronco: dos aristas iguales hacia D, una sola etiqueta');
}
{
  const fit = JSON.parse(JSON.stringify(lanes)); fit.layout = { cards: 'fit', trunks: false };
  const { host, gx } = await mountSpec(fit), r = id => gx.state.rects.get(id);
  ok(r('a').w < r('b').w, '`cards: "fit"`: cada tarjeta a su texto');
  ok([...host.querySelectorAll('.gx-elabel')].filter(l => l.textContent === 'pedido').length === 2, '`trunks: false`: cada arista con su etiqueta');
}
{
  const flat = { title: 't', layout: { frames: false }, lanes: lanes.lanes, nodes: lanes.nodes, edges: lanes.edges };
  const { gx } = await mountSpec(flat), r = id => gx.state.rects.get(id);
  ok(['a', 'b'].every(id => inside(r(id), r('l1'))) && !gx.state.bands.length, 'sin marcos, el carril sigue siendo una caja');
}
{
  const src = { title: 't', nodes: [{ id: 'g', label: 'Grupo', summary: 's' }, { id: 'p', parent: 'g', label: 'P', summary: 's' }, { id: 'q', parent: 'g', label: 'Q', summary: 's' }, { id: 'z', parent: 'g', label: 'Origen', summary: 's' }, { id: 'out', label: 'Fuera', summary: 's' }],
    edges: [{ id: 'y1', from: 'p', to: 'q' }, { id: 'y2', from: 'z', to: 'out' }], initialDepth: 2 };
  const { gx } = await mountSpec(src), r = id => gx.state.rects.get(id);
  ok(r('z').x <= r('p').x + 1, 'un origen empieza en la primera columna de su contenedor');
}

/* 2 · ejes */
console.log('— ejes —');
{
  const spec = JSON.parse(R('examples/axes/blueprint.json'));
  const { host, gx } = await mountSpec(spec), r = id => gx.state.rects.get(id);
  const byY = b => spec.nodes.filter(n => n.at.y === b).map(n => r(n.id));
  const rows = ['customer', 'frontstage', 'backstage', 'support'].map(byY);
  ok(spec.nodes.every(n => r(n.id)), 'blueprint: todas las piezas colocadas');
  ok(rows.every((l, i) => i === 0 || Math.min(...l.map(q => q.y)) > Math.max(...rows[i - 1].map(q => q.y + q.h))), 'blueprint: cada banda debajo de la anterior');
  const cols = ['find', 'buy', 'pay', 'wait'].map(b => spec.nodes.filter(n => n.at.x === b).map(n => cx(r(n.id))));
  ok(cols.every((l, i) => i === 0 || Math.min(...l) > Math.max(...cols[i - 1])), 'blueprint: las etapas de izquierda a derecha');
  ok(host.querySelectorAll('.gx-deco .gx-ax-line').length === 3 && host.querySelectorAll('.gx-deco .gx-ax-linet').length === 3, 'blueprint: las tres líneas con nombre');
  ok(host.classList.contains('gx-mode-axes') && !host.classList.contains('gx-framed'), 'el modo se elige solo con `axes`, sin marcos');
}
{
  const spec = JSON.parse(R('examples/axes/wardley.json'));
  const { gx } = await mountSpec(spec), r = id => gx.state.rects.get(id), list = spec.nodes.map(n => r(n.id));
  ok(list.every((a, i) => list.every((b, j) => i >= j || !overlap(a, b))), 'Wardley: ninguna pieza pisa a otra');
  ok(cx(r('cloud')) > cx(r('reco')) && cy(r('buyer')) < cy(r('cloud')), 'Wardley: más evolucionado a la derecha, más visible arriba');
}
{
  const spec = { title: 't', lanes: [{ id: 'w', label: 'Web' }, { id: 'p', label: 'Pagos' }],
    axes: { y: { bands: 'lanes' }, x: { range: [0, 10] } },
    nodes: [{ id: 'a', lane: 'w', label: 'A', summary: 's', at: { x: 9 } }, { id: 'b', lane: 'w', label: 'B', summary: 's', at: { x: 8.8 } }, { id: 'c', lane: 'p', label: 'C', summary: 's', at: { x: 1 } }, { id: 'd', lane: 'p', label: 'D', summary: 's' }] };
  const { host, gx } = await mountSpec(spec), r = id => gx.state.rects.get(id);
  ok(!overlap(r('a'), r('b')) && Math.abs(cx(r('a')) - cx(r('b'))) < 40, 'mezcla: dos piezas en el mismo punto abren otra fila');
  ok(cy(r('c')) > Math.max(cy(r('a')), cy(r('b'))), 'carriles como bandas: cada pieza en la banda de su carril');
  ok(r('d').x + r('d').w < r('c').x && [...host.querySelectorAll('.gx-ax-bandt.lost')].some(t => /sin posición/.test(t.textContent)), 'lo que no tiene número va aparte, rotulado');
}

/* 3 · builder */
console.log('— builder —');
const tmp = path.join(ROOT, 'examples', '.verify-axes.json');
fs.writeFileSync(tmp, JSON.stringify({ title: 't', axes: { preset: 'blueprint', x: { range: [0, 1] } }, nodes: [{ id: 'a', label: 'A', summary: 's', at: { x: 2, y: 'nada' } }, { id: 'b', label: 'B', summary: 's', at: { x: .5 } }] }));
let out = '';
try { out = execFileSync(process.execPath, [path.join(ROOT, 'graphx-build.mjs'), tmp, '--check'], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
fs.unlinkSync(tmp);
ok(/at\.y «nada» no es una banda/.test(out), 'avisa de una banda que no existe');
ok(/at\.x debe ser un número entre 0 y 1/.test(out), 'avisa de un número fuera del rango');
ok(/nodo b: sin at\.y/.test(out), 'avisa de una pieza sin posición');

/* 4 · bucles */
console.log('— bucles —');
{
  vm.runInThisContext(R('graphx-fx.js'));
  const FXM = globalThis.GraphX.fx;
  const spec = JSON.parse(R('examples/systems/tienda.json')), out = FXM.findLoops(spec), by = new Map(out.loops.map(l => [l.name, l]));
  ok(out.loops.map(l => l.name).join(',') === 'B1,R1,B2', `tres bucles, del más corto al más largo (${out.loops.map(l => l.name).join(', ')})`);
  ok(by.get('R1').type === 'R' && by.get('B1').type === 'B' && by.get('B2').type === 'B', 'un número par de «−» refuerza; uno impar equilibra');
  ok(by.get('B1').osc && by.get('B2').osc && !by.get('R1').osc, 'equilibra con retraso: puede oscilar');
  ok(by.get('B1').goal && by.get('R1').label && !out.unmatched.length, 'los bucles nombrados en `loops` reciben su nombre y su meta');
  const ids = 'abcdefg'.split(''), full = { edges: ids.flatMap(a => ids.filter(b => b !== a).map(b => ({ id: a + b, from: a, to: b, polarity: '+' }))) };
  const big = FXM.findLoops(full);
  ok(big.truncated && big.loops.length === 60, 'un grafo denso se corta en 60 bucles y lo dice');
  ok(!FXM.findLoops({ edges: [{ id: 'x', from: 'a', to: 'b' }, { id: 'y', from: 'b', to: 'a' }] }).loops.length, 'sin polarity no hay bucle causal');
}
{
  const { host } = await mountSpec(JSON.parse(R('examples/systems/tienda.json')), true);
  ok(host.querySelectorAll('.gx-loop').length === 3 && host.querySelectorAll('.gx-lg-loops li').length === 3, 'una insignia y una línea de leyenda por bucle');
  ok(host.querySelectorAll('.gx-epol').length === 12 && host.querySelectorAll('.gx-epol.neg').length === 2, 'el signo junto a cada punta, dos «−»');
  ok(host.querySelectorAll('.gx-edelay').length === 4 && [...host.querySelectorAll('.gx-edelayt')].some(t => t.textContent === '6 semanas'), 'dos rayas y el tiempo en las aristas con retraso');
}
{
  const spec = { title: 't', collapsed: ['g'], nodes: [{ id: 'g', label: 'G', summary: 's' }, { id: 'a', parent: 'g', label: 'A', summary: 's' }, { id: 'b', parent: 'g', label: 'B', summary: 's' }],
    edges: [{ id: 'x', from: 'a', to: 'b', polarity: '+' }, { id: 'y', from: 'b', to: 'a', polarity: '-' }] };
  const { host } = await mountSpec(spec, true);
  ok(!host.querySelectorAll('.gx-loop').length && host.querySelectorAll('.gx-lg-loops li').length === 1, 'un bucle plegado dentro de una pieza no tiene insignia, pero sigue en la leyenda');
}
{
  const tmp2 = path.join(ROOT, 'examples', '.verify-loops.json');
  fs.writeFileSync(tmp2, JSON.stringify({ title: 't', nodes: [{ id: 'a', label: 'A', summary: 's' }, { id: 'b', label: 'B', summary: 's' }],
    edges: [{ id: 'x', from: 'a', to: 'b', polarity: '+' }, { id: 'y', from: 'b', to: 'a', polarity: 'raro' }], loops: [{ edges: ['x', 'y'], label: 'no cierra' }] }));
  let o2 = '';
  try { o2 = execFileSync(process.execPath, [path.join(ROOT, 'graphx-build.mjs'), tmp2, '--check'], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { o2 = (e.stdout || '') + (e.stderr || ''); }
  fs.unlinkSync(tmp2);
  ok(/polarity «raro» desconocida/.test(o2), 'el builder avisa de una polaridad desconocida');
  ok(/loops «no cierra»: sus aristas no forman un bucle/.test(o2), 'y de un bucle nombrado que no cierra');
}

/* 5 · encuadre y adaptación */
console.log('— encuadre —');
{
  const box = { x: 0, y: 0, w: 1000, h: 500 }, item = (x, y) => ({ x, y, w: 160, h: 60 }), at = (c, r) => ({ x: r.x * c.k + c.x, y: r.y * c.k + c.y, w: r.w * c.k, h: r.h * c.k });
  const { win } = await mountSpec({ title: 't', nodes: [{ id: 'a', label: 'A', summary: 's' }], edges: [] }), LY = win.GraphX.layouts;
  const spot = { x: 20, y: 380, w: 200, h: 100 }, free = LY.frame(box, { w: 1060, h: 560, pad: 28, spots: [spot], items: [item(0, 0), item(840, 440)] });
  const none = LY.frame(box, { w: 1060, h: 560, pad: 28, spots: [], items: [item(0, 0), item(840, 440)] });
  ok(Math.abs(free.k - none.k) < 1e-6, 'un flotante sobre una esquina vacía no encoge el diagrama');
  const busy = LY.frame(box, { w: 1060, h: 560, pad: 28, spots: [spot], items: [item(0, 440), item(840, 0)] });
  ok(busy.k < none.k && !overlap(at(busy, item(0, 440)), spot), 'si taparía una pieza, el encuadre se la quita de debajo');
  const items = Array.from({ length: 12 }, (_, i) => item(i * 300, 100)), read = LY.reading({ x: 0, y: 0, w: 3500, h: 300 }, { w: 800, h: 500, k: 1, items, start: [items[0]] });
  ok(read.k === 1 && at(read, items[0]).x >= 0 && at(read, items[0]).x + 160 <= 800, 'lo que no cabe se abre por el principio, a tamaño de lectura');
  const areas = LY.freeAreas({ x: 0, y: 0, w: 100, h: 100 }, [{ x: 0, y: 0, w: 30, h: 100 }]);
  ok(areas.length === 1 && areas[0].x === 30 && areas[0].w === 70, 'huecos libres alrededor de un flotante');
}
const PHONE = [358, 460], WIDE = [1320, 620], EMBED = [788, 470];
const leaves = gx => [...gx.state.rects].filter(([id]) => !gx.model.M.get(id).children.length).map(([, r]) => r);
const clash = rs => rs.some((a, i) => rs.slice(i + 1).some(b => overlap(a, b)));
{
  const { host, gx } = await mountSpec(lanes, false, PHONE), rs = leaves(gx);
  ok(gx.state.form === 'column' && gx.state.flow === 'down', 'móvil: un diagrama hacia la derecha pasa a una columna');
  ok(!clash(rs) && Math.max(...rs.map(r => r.x + r.w)) - Math.min(...rs.map(r => r.x)) <= PHONE[0] / 1.1, 'móvil: las piezas caben a lo ancho a tamaño de lectura, sin pisarse');
  ok(gx.state.cam.k >= 1 && host.querySelector('.gx-stage').classList.contains('gx-stacked'), `móvil: texto legible (×${gx.state.cam.k.toFixed(2)}) y el lienzo crece con el diagrama`);
  await gx.setDirection('right'); await new Promise(r => setTimeout(r, 700));
  ok(gx.state.form !== 'column' && gx.state.flow === 'right', 'móvil: la dirección elegida con el botón manda');
}
{
  const own = await mountSpec(Object.assign({}, lanes, { layout: { adapt: false } }), false, PHONE);
  ok(own.gx.state.flow === 'right' && !own.gx.state.form, '`layout.adapt: false`: se queda como lo escribió su autor');
  const all = await mountSpec(Object.assign({}, lanes, { layout: { adapt: false, fit: 'all' } }), false, PHONE);
  ok(all.gx.state.whole === true, '`layout.fit: "all"`: abre entero aunque salga pequeño');
}
{
  const N = 14, chain = { title: 't', nodes: Array.from({ length: N }, (_, i) => ({ id: 'n' + i, label: 'Paso número ' + i, summary: 's' })), edges: Array.from({ length: N - 1 }, (_, i) => ({ id: 'e' + i, from: 'n' + i, to: 'n' + (i + 1), kind: 'call' })) };
  const auto = await mountSpec(chain, false, WIDE), fixed = await mountSpec(Object.assign({}, chain, { layout: { adapt: false } }), false, WIDE);
  const fits = g => Math.min(WIDE[0] / g.state.bbox.w, WIDE[1] / g.state.bbox.h);
  ok(fits(auto.gx) > 1.5 * fits(fixed.gx) && !clash(leaves(auto.gx)), `cadena larga: se parte en filas (cabe a ×${fits(auto.gx).toFixed(2)}, antes ×${fits(fixed.gx).toFixed(2)})`);
  const s0 = auto.gx.state, first = s0.rects.get('n0'), c = s0.cam;
  ok(first.x * c.k + c.x >= 0 && first.y * c.k + c.y >= 0 && first.x * c.k + c.x < WIDE[0] / 2, 'cadena larga: el principio se ve al abrir');
}
{
  const long = JSON.parse(JSON.stringify(lanes)); long.edges[2].label = 'lee el inventario disponible de todos los almacenes de la zona';
  const { host } = await mountSpec(long, false, EMBED), g = [...host.querySelectorAll('.gx-elabel')].find(l => /inventario/.test(l.textContent));
  ok(g.textContent.replace(/\s+/g, ' ') === long.edges[2].label && g.querySelectorAll('tspan').length > 1 && +g.querySelector('rect').getAttribute('width') < 200, 'etiqueta larga de arista: completa y en varias líneas');
}
{
  const people = ['Cliente', 'Web', 'API de pedidos', 'Pagos', 'Almacén'], seq = {
    title: 't', nodes: people.map((l, i) => ({ id: 'p' + i, label: l, summary: 's' })), edges: [],
    flows: [{ id: 'f', title: 'F', participants: people.map((_, i) => ({ node: 'p' + i })), messages: Array.from({ length: 16 }, (_, i) => ({ id: 'm' + i, from: 'p' + i % 4, to: 'p' + (i % 4 + 1), label: 'Mensaje con un texto algo largo ' + i, kind: 'sync' })) }]
  };
  const { host, gx } = await mountSpec(seq, false, PHONE); gx.showView('flow:f'); await new Promise(r => setTimeout(r, 700));
  const q = gx.state.seq, c = gx.state.seqCam;
  ok(q.bbox.w * c.k <= PHONE[0] + 1 && c.k >= .85, `secuencia en un móvil: caben los cinco participantes (×${c.k.toFixed(2)})`);
  ok(host.querySelectorAll('.gx-seq-pin .gx-seq-head').length === 5 || q.pin.querySelectorAll('[data-id]').length === 5, 'secuencia: las cabeceras van juntas para quedarse arriba al desplazar');
}
{
  const { host, gx, win } = await mountSpec(lanes, false, WIDE), stage = host.querySelector('.gx-stage'), n0 = gx.safeArea().spots.length;
  const add = v => { const d = win.document.createElement('div'); d.setAttribute('data-gx-float', v); d.getBoundingClientRect = () => ({ left: 10, top: 10, right: 110, bottom: 60, width: 100, height: 50, x: 10, y: 10 }); Object.defineProperty(d, 'offsetParent', { value: null }); stage.append(d); };
  add(''); const n1 = gx.safeArea().spots.length; add('ignore');
  ok(n1 === n0 + 1 && gx.safeArea().spots.length === n1, '`data-gx-float`: un flotante nuevo cuenta en los márgenes; con "ignore", no');
}

console.log(fail.length ? `\n❌ ${fail.length} fallos` : '\n✅ Sin fallos');
process.exit(fail.length ? 1 : 0);
