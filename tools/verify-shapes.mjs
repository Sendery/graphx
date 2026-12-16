/* Verificación de las formas (graphx-shapes.js), de su uso en el motor y de los componentes de
 * React, sin navegador.
 *   node tools/verify-shapes.mjs
 * 1. cada forma se mide y se dibuja en las dos orientaciones sin valores rotos;
 * 2. el motor pinta cada pieza con su forma, crea las puntas de arista y, en una secuencia,
 *    los marcos, las notas y las activaciones;
 * 3. React y el motor dibujan lo mismo: mismo contorno y mismos textos para cada pieza (también las
 *    de UML), y <GraphX plantuml> monta como <GraphX mermaid>.                                      */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { JSDOM } from 'jsdom';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); console.log((c ? '  ✓ ' : '  ✗ ') + m); };

/* 1 · las formas por sí solas */
console.log('— formas —');
vm.runInThisContext(R('graphx-shapes.js'));
vm.runInThisContext(R('graphx.js'));
vm.runInThisContext(R('graphx-mermaid.js'));
const S = globalThis.GraphX.shapes;
ok(S.names.length >= 50, `${S.names.length} formas registradas`);
const sample = shape => ({ id: 'x', shape, kind: 'other', label: 'Una etiqueta bastante larga para partir en líneas', subtitle: 'sub', summary: 'Una descripción de prueba para las cajas de C4.',
  rows: [{ name: 'id', type: 'int', keys: 'PK' }, { name: 'nombre', vis: '+', section: 'attr' }, { name: 'hacer()', type: 'void', vis: '-', section: 'method' }],
  span: { start: '2026-09-02', end: '2026-09-06', live: true }, score: 4, badge: 'v1', avatar: 'AR', value: 6, head: true });
let broken = [];
for (const dir of ['right', 'down']) for (const k of S.names) {
  const ctx = { dir, span: { min: Date.UTC(2026, 8, 1), max: Date.UTC(2026, 8, 10) }, maxValue: 10, now: Date.UTC(2026, 8, 4) };
  const n = sample(k), lay = S.measure(n, ctx), t = S.render(n, lay.w, lay.h, ctx, lay);
  const bad = !(lay.w > 0 && lay.h > 0) || !t.children.length || /NaN|undefined|Infinity/.test(JSON.stringify(t)) || !JSON.stringify(t).includes('gx-card');
  if (bad) broken.push(`${k}/${dir}`);
}
ok(!broken.length, `todas se miden y se dibujan en las dos orientaciones${broken.length ? ': ' + broken.join(', ') : ''}`);
ok(S.measure({ label: 'x', shape: 'fork' }, { dir: 'down' }).w > S.measure({ label: 'x', shape: 'fork' }, { dir: 'right' }).w, 'la bifurcación es perpendicular al sentido del diagrama');
ok(Object.values(S.markers).every(m => /^[MmLlHhVvAaZz0-9.,\s-]+$/.test(m.d)), `${Object.keys(S.markers).length} puntas de arista con trazados válidos`);

function draw(n, ctx = {}) {
  const lay = S.measure(n, ctx);
  return S.render(n, lay.w, lay.h, ctx, lay);
}
const arrow = S.hull({ shape: 'chevron' }, 144, 48);
ok(S.hit(arrow, { x: -20, y: 24 }, { x: 72, y: 24 }).x === 16, 'la flecha entra hasta la muesca del chevrón');
const note = { shape: 'callout', label: 'Aviso', summary: 'Texto muy largo '.repeat(40), maxWidth: 168, maxRows: 2 };
ok(draw(note).children.filter(k => k.tag === 'text').length === 3 && draw(note).ariaLabel.includes(note.summary), 'aviso acotado con texto íntegro accesible');
const bullet = draw({ shape: 'bullet', value: 120, target: 0, unit: '%' }, { lang: 'en' });
const mark = (tr, name) => tr.children.find(k => k.attrs['data-m'] === name).attrs;
ok(mark(bullet, 'bar').width === 236 && mark(bullet, 'goal').x === 15 && bullet.ariaLabel.includes('120% — Target 0%'), 'objetivo cero y valor por encima del máximo');
ok(mark(draw({ shape: 'bullet', min: -10, max: 10, value: 0 }), 'bar').width === 118, 'el cero se sitúa en mitad de una escala simétrica');
const dial = draw({ shape: 'dial', value: 50, target: 0, unit: '%' });
const face = dial.children.find(c => c.tag === 'g');
ok(mark(face, 'goal').transform === 'rotate(-135)' && mark(face, 'tip').transform === 'rotate(0)' && mark(face, 'arc')['stroke-dasharray'] === '141.4 300', 'esfera con valor a mitad del arco y objetivo en cero');
ok(!JSON.stringify(draw({ shape: 'dial' })).includes('gx-dial-tip'), 'una esfera sin valor conserva la escala sin dibujar un dato falso');
const names = Object.values(S.iconSets).flat();
ok(names.length === 56 && new Set(names).size === names.length && names.every(icon => S.hasFacet(icon) &&
  JSON.stringify(draw({ shape: 'emblem', icon, label: icon })).includes('gx-symbol-' + icon)), 'siete colecciones, con un símbolo para cada nombre');
for (const finish of S.finishes.slice(1)) {
  ok(['text', 'rect', 'rounded', 'callout', 'quote', 'note'].every(shape => {
    const tree = JSON.stringify(draw({ shape, finish, label: 'API', summary: 'Entrega' }));
    return tree.includes('gx-surface') && !/NaN|undefined/.test(tree) && tree.includes('API');
  }), 'acabado sobre cajas de texto y anotaciones · ' + finish);
}
const effects = S.iconEffects.map(iconEffect => JSON.stringify(S.iconAt({icon: 'robot', iconEffect}, 20, 20, 26)));
ok(new Set(effects).size === 8 && effects.every(x => x.includes('gx-symbol-robot') && !x.includes('NaN')), 'siete efectos y la variante sin adornos mantienen el icono');
ok(['tile', 'rect', 'callout', 'kpi'].every(shape => JSON.stringify(draw({ shape, kind: 'service', icon: 'database', iconSize: 20, label: 'API' })).includes('gx-symbol-database')), 'los iconos se insertan dentro de la pieza sin cambiar su tipo');
ok(S.measure({ shape: 'emblem', iconSize: 36 }).h < S.measure({ shape: 'emblem' }).h && S.measure({ shape: 'emblem' }).h < S.measure({ shape: 'emblem', iconSize: 96 }).h, 'el emblema pide solo el espacio que ocupa');
ok(!S.hasFacet('constructor') && !S.hasFacet('__proto__'), 'las propiedades del prototipo no son iconos');
const emblem = S.hull({ shape: 'emblem' }, 268, 158);
ok(S.hit(emblem, { x: 134, y: 198 }, { x: 134, y: 79 }).y === 154, 'el conector vertical del emblema deja espacio al título');
ok(['cart', 'card', 'mail', 'other'].every(kind => JSON.stringify(draw({ shape: 'emblem', kind })).includes('gx-symbol-' + (kind === 'other' ? 'gem' : kind))), 'paquete, tarjeta, avión y gema predeterminada');
const signed = { shape: 'diverging', parts: [{ label: 'A', value: -7 }, { label: 'B', value: 7 }, { value: 0 }] };
const chart = draw(signed);
ok(mark(chart, 'bar0').x + mark(chart, 'bar0').width === mark(chart, 'bar1').x && mark(chart, 'bar2').width === 0 && chart.ariaLabel.includes('+7'), 'variaciones con cero común, signo y proporción');
const large = draw({ shape: 'diverging', parts: Array(5000).fill({ label: 'A', value: 2 }) });
ok(large.children.length === 19 && large.ariaLabel.endsWith('+4995') && draw({ shape: 'diverging' }).ariaLabel === 'Sin datos', 'coste acotado, recuento de filas omitidas y estado vacío');
const meta = globalThis.GraphX.fromMermaid('flowchart LR\n  a[Meta]\n  %% @gx a {"shape":"bullet","target":85}').spec.nodes[0];
ok(meta.shape === 'bullet' && meta.target === 85, 'Mermaid conserva la forma y el objetivo');

/* 2 · en el motor */
console.log('— motor —');
const page = mmd => `<!doctype html><html><head><style>${R('graphx.css')}</style></head><body>
<div data-gx><script type="text/plain" class="gx-mermaid">${R('examples/mermaid/' + mmd).replace(/<\/script/gi, '<\\/script')}</script></div>
<script>${R('vendor/elk.bundled.js')}</script><script>${R('graphx-shapes.js')}</script><script>${R('graphx-layouts.js')}</script><script>${R('graphx.js')}</script><script>${R('graphx-mermaid.js')}</script><script>GraphX.mountAll(document)</script></body></html>`;
async function mount(mmd) {
  const dom = new JSDOM(page(mmd), { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }); w.HTMLCanvasElement.prototype.getContext = () => null; } });
  const w = dom.window; await new Promise(r => w.addEventListener('load', r));
  const host = w.document.querySelector('[data-gx]'); await host._gx.ready; await new Promise(r => setTimeout(r, 900));
  return { w, host, gx: host._gx };
}
const mounted = {};
for (const f of ['shapes.mmd', 'class.mmd', 'er.mmd', 'gantt.mmd']) {
  const m = mounted[f] = await mount(f);
  const want = m.gx.model.M.size ? [...m.gx.model.M.values()].filter(n => n.shape && !n.children.length).length : 0;
  const got = m.host.querySelectorAll('.gx-shape').length;
  ok(got === want, `${f}: ${got} de ${want} piezas dibujadas con su forma`);
}
const cls = mounted['class.mmd'];
ok(!!cls.host.querySelector('marker[id*="-m-triangle-"]') && !!cls.host.querySelector('marker[id*="-m-diamond-"]') && !!cls.host.querySelector('marker[id*="-m-odiamond-"]'), 'clases: puntas de herencia, composición y agregación');
ok(cls.host.querySelectorAll('.gx-eend').length >= 4, 'clases: cardinalidades en los extremos');
ok(!!mounted['er.mmd'].host.querySelector('marker[id*="-m-zero-many-"]') && !!mounted['er.mmd'].host.querySelector('.gx-key.k-pk'), 'ER: patas de gallo y claves');
{
  const { host, gx } = mounted['gantt.mmd'];
  const r = id => gx.state.rects.get(id), back = gx.state.rects.get('dev1'), front = gx.state.rects.get('dev2');
  ok(host.querySelectorAll('.gx-shape.sh-gbar').length === 7 && !!host.querySelector('.gx-gbms') && host.querySelectorAll('.gx-deco .gx-lg-tick').length > 5, 'gantt: barras, hito y eje de fechas');
  ok(Math.abs(back.x - front.x) < 1 && back.w > front.w && r('des1').x < r('des2').x, 'gantt: cada barra empieza en su fecha y dura lo que dura');
}
{
  const { host, gx } = await mountSpec(globalThis.GraphX.fromMermaid(R('examples/mermaid/git.mmd')).spec);
  const commits = [...gx.model.M.values()].filter(n => !n.isLane).sort((a, b) => a.order - b.order);
  const xs = commits.map(n => { const r = gx.state.rects.get(n.id); return r.x + r.w / 2; });
  void host;
  ok(xs.every((x, i) => i === 0 || x > xs[i - 1]), 'gitGraph: los commits avanzan en orden cronológico, una columna cada uno');
}
{
  const { gx } = await mountSpec(globalThis.GraphX.fromMermaid(R('examples/mermaid/sankey.mmd')).spec);
  const h = id => gx.state.rects.get(id).h;
  ok(Math.abs(h('Red') / h('Solar') - 105 / 60) < .05, 'sankey: la altura de cada barra es proporcional a su valor');
}
{
  const { gx } = await mountSpec(globalThis.GraphX.fromMermaid(R('examples/mermaid/treemap.mmd')).spec);
  const area = lbl => { const n = [...gx.model.M.values()].find(x => x.label === lbl); const r = gx.state.rects.get(n.id); return r.w * r.h; };
  ok(Math.abs(area('Salarios') / area('Equipos') - 3.5) < .6, 'treemap: el área de cada hoja es proporcional a su valor');
}
{
  const { gx, host } = mounted['shapes.mmd'];
  gx.select('ok'); await new Promise(r => setTimeout(r, 400));
  ok(host.querySelector('.gx-shape[data-id="ok"]').classList.contains('sel'), 'una forma se selecciona como una tarjeta');
  const t = host.querySelector('.gx-shape[data-id="ok"]').getAttribute('transform');
  ok(/^translate\([^)]*\)$/.test(t), 'en reposo, una forma solo se traslada (la escala es para la animación)');
}
{
  const { host } = await mount('sequence.mmd');
  ok(host.querySelectorAll('.gx-seq-fr').length === 2 && host.querySelectorAll('.gx-seq-else').length === 1, 'secuencia: dos marcos y un separador else');
  ok(host.querySelectorAll('.gx-seq-note-b').length === 1 && host.querySelectorAll('.gx-seq-act').length >= 1, 'secuencia: la nota y la barra de activación');
  ok(!!host.querySelector('.gx-seq-p.sh-actor') && !!host.querySelector('.gx-seq-p.sh-datastore'), 'secuencia: cabeceras de actor y de base de datos');
  ok(!!host.querySelector('.gx-seq svg marker, .gx-seq marker[id*="-m-cross-"]'), 'secuencia: punta de aspa en el mensaje perdido');
  host.querySelector('.gx-seq-msg[data-id="m10"]').dispatchEvent(new host.ownerDocument.defaultView.MouseEvent('click', { bubbles: true }));
  ok([...host.querySelectorAll('.gx-seq-fr')].some(f => f.classList.contains('lit')), 'secuencia: iluminar un mensaje ilumina su marco');
}

/* regresiones: lo que encontró la revisión de código */
console.log('— regresiones —');
async function mountSpec(spec) {
  const html = `<!doctype html><html><head><style>${R('graphx.css')}</style></head><body><div data-gx><script type="application/json" class="gx-spec">${JSON.stringify(spec).replace(/</g, '\\u003c')}</script></div>
<script>${R('vendor/elk.bundled.js')}</script><script>${R('graphx-shapes.js')}</script><script>${R('graphx-layouts.js')}</script><script>${R('graphx.js')}</script><script>GraphX.mountAll(document)</script></body></html>`;
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }); w.HTMLCanvasElement.prototype.getContext = () => null; } });
  const w = dom.window; await new Promise(r => w.addEventListener('load', r));
  const host = w.document.querySelector('[data-gx]'); await host._gx.ready; await new Promise(r => setTimeout(r, 900));
  return { host, gx: host._gx };
}
{
  const { host, gx } = await mountSpec(globalThis.GraphX.fromMermaid('stateDiagram-v2\n[*] --> A\nstate f <<fork>>\nA --> f\nf --> B\nf --> C').spec);
  const d0 = host.querySelector('.gx-shape.sh-fork .gx-card').getAttribute('d');
  await gx.setDirection('right'); await new Promise(r => setTimeout(r, 900));
  const el = host.querySelector('.gx-shape.sh-fork');
  ok(el.querySelector('.gx-card').getAttribute('d') !== d0 && /^translate\([^)]*\)$/.test(el.getAttribute('transform')), 'al girar el diagrama, la bifurcación se rehace (sin quedar escalada)');
}
{
  const spec = { title: 't', graphTab: false, nodes: [{ id: 'A', label: 'A', summary: 'a' }, { id: 'B', label: 'B', summary: 'b' }], edges: [],
    flows: [{ id: 'f', participants: ['A', 'B'], messages: [{ id: 'r1', kind: 'note', side: 'left', over: ['A'], label: 'Una nota bastante larga a la izquierda del primero' }, { id: 'r2', kind: 'note', over: 'B', label: 'over mal formado' }, { id: 'm1', from: 'A', to: 'B', label: 'hola', delta: 'raro' }] }] };
  const { host, gx } = await mountSpec(spec);
  ok(gx.state.seq && gx.state.seq.bbox.x < 0, 'una nota a la izquierda del primer participante entra en el encuadre');
  ok(host.querySelectorAll('.gx-seq-note-b').length === 2 && host.querySelectorAll('.gx-seq-msg').length === 1, 'un over que no es lista no rompe la secuencia');
  ok(!/raro/.test(host.querySelector('.gx-seq-msg .gx-eline').getAttribute('marker-end')), 'un delta desconocido no llega al marcador');
}
{
  const { host } = await mountSpec({ title: 't', nodes: [{ id: 'a', label: 'A', summary: 'a' }, { id: 'b', label: 'B', summary: 'b' }], edges: [{ id: 'e1', from: 'a', to: 'b', weight: 50 }] });
  ok(/-m-arrow-/.test(host.querySelector('.gx-edge .gx-eline').getAttribute('marker-end')), 'una arista gruesa lleva la flecha de tamaño fijo');
}

{
  const { host, gx } = mounted['shapes.mmd'];
  const r = gx.state.rects.get('ok'), line = host.querySelector('.gx-edge[data-id="v:revisar>ok"] .gx-eline');
  const end = line && line.getAttribute('d').match(/(-?[\d.]+),(-?[\d.]+)\s*$/);
  const lx = end ? +end[1] - r.x : NaN, ly = end ? +end[2] - r.y : NaN;
  const onDiamond = Math.abs(Math.abs(lx - r.w / 2) / (r.w / 2) + Math.abs(ly - r.h / 2) / (r.h / 2) - 1) < .03;
  ok(onDiamond, `la arista que entra en el rombo acaba en su contorno, no en su caja (${Math.round(lx)},${Math.round(ly)} en ${Math.round(r.w)}×${Math.round(r.h)})`);
}
{
  const { host } = await mountSpec(globalThis.GraphX.fromMermaid('sequenceDiagram\nbox Aqua Front\nparticipant A\nend\nparticipant B\nA->>B: hola\ncreate participant C\nB->>C: nace\ndestroy C\nB-xC: adiós').spec);
  ok(host.querySelectorAll('.gx-seq-box').length === 1 && host.querySelectorAll('.gx-seq-x').length === 1, 'secuencia: caja de box y aspa de destroy');
  const cy = host.querySelector('.gx-seq-p[data-id="C"]').getAttribute('transform').match(/,(-?[\d.]+)\)/)[1], ay = host.querySelector('.gx-seq-p[data-id="A"]').getAttribute('transform').match(/,(-?[\d.]+)\)/)[1];
  ok(+cy > +ay + 40, 'create: la cabecera nace en su fila, no arriba');
}
{
  const { host } = await mountSpec(globalThis.GraphX.fromMermaid('flowchart LR\na[A] --> b[B]\nclassDef azul fill:#1e3a8a,color:#fff\nclass a azul').spec);
  const a = host.querySelector('.gx-shape[data-id="a"]');
  ok(a.classList.contains('has-f') && a.classList.contains('has-t'), 'classDef fill y color → relleno y texto propios');
}
{
  const { host } = await mountSpec(globalThis.GraphX.fromMermaid(R('examples/mermaid/mindmap.mmd')).spec);
  ok(host.querySelectorAll('.gx-edge.curved').length === 12 && !host.querySelector('.gx-edge.curved .gx-eline[marker-end]'), 'mindmap: ramas curvas y sin flechas');
}

{
  const spec = JSON.parse(R('examples/fx/compra.json'));
  spec.layout.stackBelow = 1000;
  const { host, gx } = mounted.compra = await mountSpec(spec);
  ok(new Set([...gx.state.rects.values()].map(r => r.x)).size === 1 && host.querySelector('.gx-stacked'), 'la rejilla automática se apila cuando el contenedor es estrecho');
  ok(host.querySelector('.sh-diverging').getAttribute('aria-label').includes('Redes -21'), 'el lector de pantalla recibe los datos con signo');
}
{
  const nodes = Array.from({ length: 10 }, (_, i) => ({ id: 'a' + i, label: 'Pago ' + i }));
  nodes.push({ id: 'final', label: 'Págo' });
  const { host } = await mountSpec({ title: 'Buscar', nodes, edges: [] });
  const w = host.ownerDocument.defaultView, input = host.querySelector('.gx-search input');
  const key = k => input.dispatchEvent(new w.KeyboardEvent('keydown', { key: k }));
  input.focus(); input.value = 'pago'; input.dispatchEvent(new w.Event('input'));
  const opts = host.querySelectorAll('[role=option]');
  ok(opts.length === 8 && opts[0].dataset.go === 'final', 'una coincidencia exacta supera más de ocho prefijos incluso con tilde');
  key('ArrowUp');
  ok(input.getAttribute('aria-activedescendant') === opts[7].id && opts[7].getAttribute('aria-selected') === 'true', 'el teclado y el lector de pantalla comparten resultado activo');
  key('Escape'); key('Enter');
  ok(input.getAttribute('aria-expanded') === 'false' && !input.hasAttribute('aria-activedescendant') && w.document.activeElement === input, 'tras cerrar, Intro no abre un resultado antiguo');
}

/* 3 · React dibuja lo mismo que el motor */
console.log('— React —');
const { renderToStaticMarkup } = await import('react-dom/server');
const React = (await import('react')).default;
const RX = await import('../react/index.mjs');
ok(typeof RX.GraphX === 'function' && typeof RX.GraphXShape === 'function' && Object.keys(RX.Shapes).length === S.names.length, `componentes: GraphX, GraphXShape y ${Object.keys(RX.Shapes).length} formas con nombre`);
let compared = 0, diffs = [];
for (const f of ['shapes.mmd', 'class.mmd', 'er.mmd', 'compra']) {
  const { host, gx } = mounted[f];
  const nodes = [...gx.model.M.values()].filter(n => n.shape && !n.children.length);
  for (const n of nodes) {
    const el = host.querySelector(`.gx-shape[data-id="${n.id}"]`); if (!el) continue;
    /* La rejilla estira las formas hasta el ancho de la columna. */
    const width = f === 'compra' ? gx.state.rects.get(n.id).w : undefined;
    const html = renderToStaticMarkup(React.createElement(RX.GraphXShape, { node: n, width, dir: gx.state.dir, pad: 0 }));
    const dom = new JSDOM(`<body>${html}</body>`).window.document;
    const pick = root => ({ d: [...root.querySelectorAll('.gx-card')].map(x => x.getAttribute('d')).join('|'), t: [...root.querySelectorAll('text')].map(x => x.textContent).join('|') });
    const a = pick(el), b = pick(dom.querySelector('g'));
    compared++;
    if (a.d !== b.d || a.t !== b.t) diffs.push(`${f}:${n.id}`);
  }
}
ok(compared > 20 && !diffs.length, `${compared} piezas: mismo contorno y mismos textos en React y en el motor${diffs.length ? ' — distintas: ' + diffs.join(', ') : ''}`);
/* las formas de UML: el motor y React, también con estereotipo y con la pila de `collections` */
{
  const uml = [{ id: 'act', shape: 'actor', label: 'Cliente', stereotype: 'humano' }, { id: 'col', shape: 'collections', label: 'Workers', stereotype: 'pool' }, { id: 'uc', shape: 'usecase', label: 'Pagar pedido' },
    { id: 'cmp', shape: 'component', label: 'API', stereotype: 'service' }, { id: 'st', shape: 'state', label: 'Abierto', rows: ['entry / abrir'] }, { id: 'ifc', shape: 'interface', label: 'IPago' }].map(n => Object.assign({ summary: n.label }, n));
  const { host, gx } = await mountSpec({ title: 'uml', nodes: uml, edges: [{ id: 'e1', from: 'act', to: 'uc' }, { id: 'e2', from: 'uc', to: 'col' }] });
  const bad = [];
  for (const n of uml) {
    const el = host.querySelector(`.gx-shape[data-id="${n.id}"]`);
    const html = renderToStaticMarkup(React.createElement(RX.GraphXShape, { node: gx.model.M.get(n.id), dir: gx.state.dir, pad: 0 }));
    const dom = new JSDOM(`<body>${html}</body>`).window.document;
    const pick = root => ({ d: [...root.querySelectorAll('.gx-card')].map(x => x.getAttribute('d')).join('|'), t: [...root.querySelectorAll('text')].map(x => x.textContent).join('|') });
    const a = el && pick(el), b = pick(dom.querySelector('g'));
    if (!a || a.d !== b.d || a.t !== b.t) bad.push(n.id);
  }
  ok(!bad.length, `UML: ${uml.length} formas con el mismo contorno y los mismos textos en React y en el motor${bad.length ? ' — distintas: ' + bad.join(', ') : ''}`);
  ok(!!RX.Shapes.Collections && /«humano»/.test(renderToStaticMarkup(React.createElement(RX.Shapes.Actor, { node: { label: 'Cliente', stereotype: 'humano' } }))), 'React: Shapes.Collections y el estereotipo del actor');
}
/* <GraphX plantuml={…}> convierte con graphx-plantuml y monta como con `mermaid` (motor de mentira) */
{
  const { JSDOM: J } = await import('jsdom');
  const win = new J('<!doctype html><body><div id="r"></div></body>').window;
  globalThis.window = win; globalThis.document = win.document; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { createRoot } = await import('react-dom/client');
  const calls = [];
  const fake = { fromPlantUML: (t, o) => { calls.push(['puml', t, o.lang]); return { spec: { title: 'p', nodes: [] }, warnings: ['w1'] }; }, mount: (el, spec, o) => { calls.push(['mount', spec.title, typeof o.on]); o.on('select', { id: 'a' }); return { destroy() { calls.push(['destroy']); } }; } };
  const api = globalThis.GraphXReactFactory(React, () => fake);
  const seen = [], warns = [];
  const root = createRoot(win.document.getElementById('r'));
  await React.act(async () => { root.render(React.createElement(api.GraphX, { plantuml: '@startuml\nA -> B\n@enduml', lang: 'en', on: (n, d) => seen.push(n + ':' + d.id), onWarnings: w => warns.push(...w) })); });
  await React.act(async () => { root.unmount(); });
  ok(calls[0][0] === 'puml' && calls[0][2] === 'en' && calls[1][0] === 'mount' && calls[1][2] === 'function' && seen.join() === 'select:a' && warns.join() === 'w1' && calls[2][0] === 'destroy',
    '<GraphX plantuml>: convierte, monta, pasa los avisos y los eventos (`on`) y destruye al desmontar');
  delete globalThis.window; delete globalThis.document;
}
ok(/class="gx-node gx-leaf gx-shape fam-flow sh-decision d-unchanged lit has-c"/.test(renderToStaticMarkup(React.createElement(RX.Shapes.Decision, { node: { label: '¿Sí?' }, state: 'lit', color: '#c00' }))), 'estado y color: las mismas clases que usa el motor');

console.log(fail.length ? `\n❌ ${fail.length} fallos` : '\n✅ Sin fallos');
process.exit(fail.length ? 1 : 0);
