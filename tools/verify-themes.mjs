/* Verificación de los temas (graphx-themes.js), sin navegador.
 *   node tools/verify-themes.mjs [--table]
 * 1. contraste: cada tema, en claro y en oscuro, cumple AA (AAA en «contraste») en todas las parejas de texto,
 *    trazo y relleno que pinta; también los que salen de 1 a 4 colores de marca;
 * 2. paletas: ocho colores que no se confunden; la de daltonismo, tampoco con visión dicromática; la de
 *    impresión, tampoco en escala de grises;
 * 3. el motor: elegir por nombre, por objeto y por atributo; tokens encima; colores del JSON armonizados;
 *    colores automáticos; cambio en vivo sin perder la selección; volver al aspecto de siempre;
 * 4. el selector y `define`. `--table` imprime el contraste mínimo de cada tema. */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { JSDOM } from 'jsdom';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); console.log((c ? '  ✓ ' : '  ✗ ') + m); };

vm.runInThisContext(R('graphx-themes.js'));
const TH = globalThis.GraphX.themes, C = TH.color, MODES = ['light', 'dark'];
const pal = (n, m) => { const t = TH.tokens(n, m); return Array.from({ length: 8 }, (_, i) => t['p' + i]); };
const minD = (p, f) => { let d = 9; p.forEach((a, i) => p.slice(i + 1).forEach(b => { d = Math.min(d, C.dE(f(a), f(b))); })); return d; };

console.log('— contraste —');
ok(TH.names.length >= 12, `${TH.names.length} temas`);
for (const n of TH.names) { const x = TH.check(n); ok(!x.length, `${n}: AA en claro y oscuro${x.length ? ' — ' + x.slice(0, 3).map(i => `${i.mode} ${i.what} ${i.ratio}`).join('; ') : ''}`); }
if (process.argv.includes('--table')) for (const n of TH.names) MODES.forEach(m => { const t = TH.tokens(n, m); console.log('   ', n.padEnd(12), m.padEnd(5), ['ink', 'muted', 'faint', 'accent'].map(k => `${k} ${Math.min(C.contrast(t[k], t.card), C.contrast(t[k], t.canvas)).toFixed(1)}`).join('  '), ' paleta', Math.min(...pal(n, m).map(p => Math.min(C.contrast(p, t.card), C.contrast(p, t.canvas)))).toFixed(1)); });
ok(MODES.every(m => { const t = TH.tokens('contraste', m); return C.contrast(t.ink, t.card) >= 15 && C.contrast(t.muted, t.canvas) >= 7; }), 'alto contraste: texto a 7:1 o más');
/* marcas difíciles: muy claras, muy oscuras, grises, saturadas y dos casi iguales */
const brands = [['#5b2be0', '#ff7a59'], ['#ffff00'], ['#ffffff', '#000000', '#777777'], ['#00ff88', '#00ff99'], ['#001133', '#112200'], ['#e60023', '#0a66c2', '#ffcc00', '#00a87e'], ['rgb(250 128 114)'], ['hsl(200 90% 40%)']];
ok(brands.every(b => !TH.check({ brand: b }).length), `de marca: ${brands.length} combinaciones difíciles, todas AA`);
ok(brands.every(b => TH.names.every(n => !TH.check({ brand: b, base: n }).length)), 'de marca sobre la estructura de cualquier tema: AA');
ok(brands.every(b => MODES.every(m => minD(Array.from({ length: 8 }, (_, i) => TH.tokens({ brand: b }, m)['p' + i]), x => x) > .035)), 'de marca: la paleta se completa con tonos distintos de los de la marca');
ok(TH.check({ name: 'menta', light: { muted: '#cccccc' } }).some(x => x.mode === 'light' && /^muted/.test(x.what)), 'un token cambiado a mano que no contrasta lo dice `check`');
ok(C.contrast(C.on('#767676'), '#767676') >= 4.5 && Array.from({ length: 256 }, (_, i) => C.hex([i / 255, i / 255, i / 255])).every(g => C.contrast(C.on(g), g) >= 4.5), 'el texto sobre un relleno contrasta con cualquier gris');

console.log('— paletas —');
for (const n of TH.names) ok(MODES.every(m => minD(pal(n, m), x => x) >= .055), `${n}: ocho colores distinguibles`);
for (const k of ['protan', 'deutan', 'tritan']) ok(MODES.every(m => minD(pal('daltonismo', m), x => C.simulate(x, k)) >= .09), `daltonismo: distinguibles con ${k}opía`);
ok(MODES.every(m => { const t = TH.tokens('daltonismo', m), d = ['add', 'mod', 'del'].map(k => t[k]); return ['protan', 'deutan', 'tritan'].every(k => minD(d, x => C.simulate(x, k)) >= .09); }), 'daltonismo: añadido, modificado y eliminado también se distinguen');
const grey = c => { const y = C.parse(c).slice(0, 3).map(v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return Math.cbrt(.2126 * y[0] + .7152 * y[1] + .0722 * y[2]); };
ok(MODES.every(m => { const g = pal('impresion', m).map(grey).sort((a, b) => a - b); return g.slice(1).every((v, i) => v - g[i] >= .04); }), 'impresión: ocho grises distintos en blanco y negro');
{
  /* que no sean variaciones del mismo: lienzo, tipografía, fondo, radio, cabecera y trazo */
  const sig = n => { const d = TH.resolve(n).def; return [d.font, d.cv, d.r, d.head, d.sw, d.ew, d.lab, !!d.sh, d.edge || '', !!d.ink]; };
  const near = TH.names.flatMap((a, i) => TH.names.slice(i + 1).map(b => [a, b, sig(a).filter((v, k) => v !== sig(b)[k]).length])).filter(x => x[2] < 4);
  ok(!near.length, 'cada tema se diferencia de los demás en al menos cuatro rasgos' + (near.length ? ' — ' + near.join(' / ') : ''));
}
ok(!/url\(|@import|https?:/.test(TH.css) && Object.values(TH.fonts).every(f => /sans-serif$|serif$|monospace$/.test(f)), 'sin recursos externos: pilas de fuentes del sistema con genérica al final');
ok(!/\n\.gx\.gx-cv-/.test(TH.css) && /\.gx\.gx-themed\.gx-cv-glow > \.gx-stage/.test(TH.css), 'el lienzo del tema gana a la cuadrícula de `fx`, se inyecte antes o después');
ok(/\.gx-stale\) > [^{]*\{ stroke-width: max\(1\.4px/.test(TH.css) && /\.gx-fig \{ stroke-width: max\(1\.8px/.test(TH.css) && /\.gx-seq-p[^{]*\{ stroke-width: max\(1px/.test(TH.css), 'un tema sin contorno no borra lo que el contorno dice, las figuras de solo trazo ni las cabeceras de secuencia');

console.log('— en el motor —');
const page = (spec, attrs, themes) => `<!doctype html><html><head><style>${R('graphx.css')}</style></head><body>
<div data-gx ${attrs || ''}><script type="application/json" class="gx-spec">${JSON.stringify(spec).replace(/</g, '\\u003c')}</script></div>
<script>${R('vendor/elk.bundled.js')}</script><script>${R('graphx-shapes.js')}</script><script>${R('graphx-layouts.js')}</script><script>${R('graphx.js')}</script><script>${R('graphx-mermaid.js')}</script><script>${R('graphx-fx.js')}</script>${themes === false ? '' : `<script>${R('graphx-themes.js')}</script>`}<script>GraphX.mountAll(document)</script></body></html>`;
async function mount(spec, attrs, themes) {
  const warns = [];
  const dom = new JSDOM(page(spec, attrs, themes), { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.matchMedia = q => ({ matches: /reduce/.test(q), media: q, addEventListener() {}, removeEventListener() {} });
    w.HTMLCanvasElement.prototype.getContext = () => null;
    w.console.warn = (...a) => warns.push(a.join(' ')); w.console.error = (...a) => process.stderr.write('[page] ' + a.join(' ') + '\n');
  } });
  const w = dom.window; await new Promise(r => w.addEventListener('load', r));
  const host = w.document.querySelector('[data-gx]'); await host._gx.ready;
  return { w, host, gx: host._gx, warns, q: s => host.querySelectorAll(s), sheet: () => [...host.querySelectorAll(':scope > style')].map(x => x.textContent).join('') };
}
const base = () => ({ title: 'T', nodes: [
  { id: 'g1', label: 'Compra' }, { id: 'a', parent: 'g1', label: 'Carrito', kind: 'service' }, { id: 'b', parent: 'g1', label: 'Pagos', kind: 'service' },
  { id: 'g2', label: 'Datos' }, { id: 'c', parent: 'g2', label: 'Pedidos', kind: 'datastore' }, { id: 'd', parent: 'g2', label: 'Cola', kind: 'queue' }],
  edges: [{ id: 'e1', from: 'a', to: 'b' }, { id: 'e2', from: 'b', to: 'c' }, { id: 'e3', from: 'b', to: 'd', kind: 'event' }], defaultDepth: 2 });
/* el marcado sin lo que cambia de un montaje a otro */
const shape = m => m.host.querySelector('.gx-stage').outerHTML.replace(/gx\d+/g, 'gxN');
{
  const plain = await mount(base()), without = await mount(base(), '', false);
  ok(shape(plain) === shape(without) && plain.sheet().replace(/gx\d+/g, '') === without.sheet().replace(/gx\d+/g, ''), 'sin `theme`, el diagrama es idéntico con y sin el módulo');
  const tk = { light: { accent: '#2c56c9' }, dark: { accent: '#8aa8ff' } };
  const a = await mount(Object.assign(base(), { theme: tk })), b = await mount(Object.assign(base(), { theme: tk }), '', false);
  ok(a.sheet().replace(/gx\d+/g, '') === b.sheet().replace(/gx\d+/g, '') && !a.host.classList.contains('gx-themed'), 'un `theme` solo de tokens da la hoja de siempre');
  ok(plain.gx.theme === 'graphx' && without.gx.theme === null, 'sin tema, `gx.theme` dice «graphx»; sin el módulo, null');
}
{
  const m = await mount(Object.assign(base(), { theme: 'sunset' })), css = m.sheet(), L = TH.tokens('atardecer', 'light'), D = TH.tokens('atardecer', 'dark');
  ok(m.gx.theme === 'atardecer' && m.host.classList.contains('gx-themed') && m.host.classList.contains('gx-cv-glow'), 'por su nombre en inglés: clases del tema en el host');
  ok(css.includes(`--gx-canvas:${L.canvas}`) && css.includes(`--gx-canvas:${D.canvas}`) && css.includes('prefers-color-scheme: dark') && css.includes('[data-theme="dark"]'), 'la hoja trae el claro y el oscuro, por preferencia y por atributo');
  ok(m.q('.gx-leaf.has-c').length === 4 && css.includes(`--gx-u0:${L.p0}`) && css.includes(`--gx-u1:${L.p1}`), 'sin colores en el JSON, cada grupo toma uno de la paleta del tema');
  ok(m.q('.gx-group > .gx-gband').length === 2 && m.q('.gx-edge.gx-grad').length > 0 && m.q('.gx-cshadow').length === 4, 'cabecera de grupo, conexiones en degradado y sombra sin filtros');
  m.gx.select('b'); const cam = JSON.stringify(m.gx.state.cam);
  let ev = null; m.host.addEventListener('gx:theme', e => { ev = e.detail; });
  await m.gx.setTheme('metro');
  ok(m.gx.theme === 'metro' && ev && ev.name === 'metro' && !m.host.classList.contains('gx-cv-glow') && m.host.classList.contains('gx-head-solid'), 'setTheme cambia clases y avisa con gx:theme');
  ok(m.gx.state.selected === 'b' && !!cam && m.host.querySelector('.gx-node[data-id="b"]').classList.contains('sel'), 'la selección se queda');
  const e2 = m.host.querySelector('.gx-edge[data-id="v:b>c"]:not(.gx-out)');
  ok(e2.classList.contains('has-c') && e2.style.getPropertyValue('--gx-c') === m.host.querySelector('.gx-node[data-id="b"]').style.getPropertyValue('--gx-c'), 'metro: la conexión toma el color de donde sale');
  ok(+m.host.querySelector('marker[id*="-mk-"]').getAttribute('markerWidth') < 4, 'con línea gruesa, la punta se achica');
  m.gx.select(null); await m.gx.setTheme(null);
  const fresh = await mount(base());
  ok(m.gx.theme === 'graphx' && !m.q('.has-c').length && !m.q('.gx-gband, .gx-cshadow').length && ![...m.host.classList].some(c => /^gx-(themed|cv|head|lab|ink|r\d)/.test(c)), 'setTheme(null) vuelve al aspecto de siempre');
  ok(m.host.querySelector('.gx-card').getAttribute('rx') === fresh.host.querySelector('.gx-card').getAttribute('rx') && m.host.querySelector('marker').getAttribute('markerWidth') === '7', 'radios y puntas, como al principio');
  await m.gx.setTheme('neon');
  ok(m.host.classList.contains('gx-skin-neon') && m.gx.theme === 'neon', 'una piel de graphx-fx también se pide como tema');
  await m.gx.setTheme('menta'); ok(!m.host.classList.contains('gx-skin-neon'), 'y se quita al poner otro');
  m.gx.destroy(); ok(!/gx-/.test(m.host.className), 'destroy deja el host sin clases');
}
{
  const spec = base(); spec.theme = { name: 'editorial', light: { accent: '#0b5' + '394' } };
  Object.assign(spec.nodes[1], { color: '#e11d48' }); Object.assign(spec.nodes[2], { color: { light: '#0ea5e9', dark: '#38bdf8' } }); Object.assign(spec.nodes[4], { fill: '#123456', textColor: '#ffffff' });
  const m = await mount(spec), css = m.sheet(), light = css.slice(0, css.indexOf('@media')), u = i => light.match(new RegExp(`--gx-u${i}:(#[0-9a-f]+)`))[1];
  ok(light.includes('--gx-accent:#0b5394') && !css.slice(css.indexOf('@media')).includes('#0b5394'), 'los tokens del JSON van encima, y solo en su modo');
  ok(u(0) === TH.tokens('editorial', 'light').p1 && u(1) === TH.tokens('editorial', 'light').p0, 'un rojo del JSON pasa al rojo del tema y un azul, al azul');
  ok(light.includes('#123456') && light.includes('#ffffff'), '`fill` y `textColor` no se tocan');
  ok(m.q('.gx-leaf.has-c').length === 2, 'si el JSON trae colores, no se reparten automáticos');
  ok(/--gx-u0-on:#[0-9a-f]{6}/.test(light), 'cada color lleva calculado el del texto que va encima');
  const k = await mount(Object.assign(base(), { nodes: base().nodes.map(n => (n.id === 'a' ? Object.assign(n, { color: '#e11d48' }) : n)), theme: { name: 'editorial', colors: 'keep' } }));
  ok(k.sheet().includes('--gx-u0:#e11d48'), '`colors: "keep"` deja los colores declarados tal cual');
}
{
  const diff = base(); diff.nodes[1].delta = 'added'; diff.theme = 'menta';
  ok(!(await mount(diff)).q('.has-c').length, 'en un diff el color es del cambio: nada de colores automáticos');
  const pin = await mount(Object.assign(base(), { theme: { name: 'pop', mode: 'dark' } }));
  ok(!pin.sheet().includes('@media') && pin.sheet().includes(TH.tokens('pop', 'dark').canvas) && pin.host.classList.contains('gx-pin'), '`mode: "dark"` lo fija diga lo que diga la página');
  const bad = await mount(Object.assign(base(), { theme: 'atardeser' }));
  ok(bad.gx.theme === 'graphx' && bad.warns.some(x => /atardeser/.test(x)), 'un nombre que no existe avisa y deja el aspecto de siempre');
  const at = await mount(base(), 'data-gx-theme="print"'); ok(at.gx.theme === 'impresion', 'data-gx-theme en la página');
  const own = base(); own.owners = { x: { label: 'Compra' }, y: { label: 'Datos' } }; own.nodes[0].owner = 'x'; own.nodes[3].owner = 'y'; own.fx = { autoColor: 'teams' };
  const ow = await mount(own), cv = id => ow.host.querySelector(`.gx-node[data-id="${id}"]`).style.getPropertyValue('--gx-c');
  ok(cv('a') && cv('a') === cv('b') && cv('c') !== cv('a'), 'autoColor "teams": el color del equipo');
  const dp = await mount(Object.assign(base(), { fx: { autoColor: 'depth' } })); ok(dp.q('.gx-leaf.has-c').length === 4 && dp.q('.gx-group.has-c').length === 2, 'autoColor "depth": un color por nivel');
}

console.log('— selector y temas propios —');
{
  const m = await mount(base()), box = m.w.document.createElement('div'); m.w.document.body.appendChild(box);
  const p = m.gx.mountThemePicker(box), rs = [...box.querySelectorAll('[role=radio]')];
  ok(rs.length === m.w.GraphX.themes.names.length + 1 && box.querySelector('[role=radiogroup]').getAttribute('aria-label') === 'Tema' && rs[0].getAttribute('aria-checked') === 'true', 'un grupo de radio con todos y el original marcado');
  rs[1].click(); ok(m.gx.theme === rs[1].dataset.theme && rs[1].getAttribute('aria-checked') === 'true' && rs[1].tabIndex === 0 && rs[0].tabIndex === -1, 'un clic lo pone');
  rs[1].dispatchEvent(new m.w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); ok(m.gx.theme === rs[2].dataset.theme && m.w.document.activeElement === rs[2], 'las flechas pasan al siguiente');
  await m.gx.setTheme('pop'); ok(rs.find(r => r.dataset.theme === 'pop').getAttribute('aria-checked') === 'true', 'sigue a setTheme');
  p.destroy(); ok(!box.children.length, 'destroy lo quita');
  const T2 = m.w.GraphX.themes; T2.define('acme', { brand: ['#5b2be0', '#ff7a59'], label: ['Acme', 'Acme'], base: 'menta' });
  await m.gx.setTheme('acme'); ok(m.gx.theme === 'acme' && T2.list('en').some(x => x.name === 'acme'), 'define: un tema propio con nombre');
  let threw = 0; for (const a of [['x y z!', { brand: ['#fff'] }], ['malo', {}], ['malo', { light: {}, dark: {} }]]) try { T2.define(...a); } catch (_) { threw++; }
  ok(threw === 3, 'define rechaza lo que está a medias');
}
{
  const l = TH.list('es'), e = TH.list('en');
  ok(l.every((x, i) => x.label && x.about && e[i].label && e[i].about && x.light.colors.length === 8 && x.alias), '`list` da nombre, descripción y muestra, en español y en inglés');
}

console.log('— Mermaid y React —');
{
  const m = await mount(base());
  m.w.eval(R('graphx-mermaid.js'));
  const F = t => m.w.GraphX.fromMermaid(t).spec;
  ok(F('---\nconfig:\n  theme: atardecer\n---\nflowchart LR\nA-->B').theme === 'atardecer' && F('%%{init: {"theme":"mint"}}%%\nflowchart LR\nA-->B').theme === 'menta', 'Mermaid: `theme` admite un tema de GraphX en el frontmatter y en init');
  ok(F('%%{init: {"theme":"forest"}}%%\nflowchart LR\nA-->B').theme.light.accent === '#13540c' && !F('%%{init: {"theme":"default"}}%%\nflowchart LR\nA-->B').theme, 'Mermaid: sus propios temas siguen igual');
  ok(F('%% @gx { "theme": { "brand": ["#0b6e4f"] } }\nflowchart LR\nA-->B').theme.brand[0] === '#0b6e4f', 'Mermaid: un tema de marca en `%% @gx`');
  const s = F('flowchart LR\nA e1@--> B\ne1@{ latency: 120, retry: 2, error: 503, protocol: grpc }\nB@{ queue: "930/1000", age: 15m }'), e = s.edges[0], b = s.nodes.find(n => n.label === 'B');
  ok(e.latency === 120 && e.retry === 2 && String(e.error) === '503' && e.protocol === 'grpc' && b.queue.value === 930 && b.queue.max === 1000 && b.age === '15m', 'Mermaid: las señales en @{…}');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  m.w.eval(R('node_modules/react/umd/react.development.js')); const React = m.w.React;
  m.w.eval(R('node_modules/react-dom/umd/react-dom.development.js')); m.w.eval(R('react/graphx-react.js'));
  const box = m.w.document.createElement('div'); m.w.document.body.appendChild(box);
  const C = m.w.GraphXReact.GraphX, spec = base(); let inst = null, n = 0;
  const root = m.w.ReactDOM.createRoot(box), draw = theme => root.render(React.createElement(C, { spec, theme, onReady: i => { inst = i; n++; } }));
  draw('menta'); await wait(900); const t0 = inst.theme; draw('pop'); await wait(900);
  ok(t0 === 'menta' && inst.theme === 'pop' && n === 1, 'React: cambiar `theme` no vuelve a montar el diagrama');
  root.unmount();
}

console.log('\n' + (fail.length ? `FALLOS (${fail.length}):\n - ` + fail.join('\n - ') : '✅ Sin fallos'));
process.exit(fail.length ? 1 : 0);
