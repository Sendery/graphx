/* Verificación de los recorridos, sin navegador.
 *   node tools/verify-tours.mjs
 * 1. `tours`: la lista, el paso de uno a otro, la API, el teclado y los pasos en la ficha de una pieza;
 * 2. el filtro en el que se ve cada uno y la vuelta a lo que había al salir;
 * 3. la versión fácil: el botón, el foco y la memoria del navegador, también si no se puede escribir;
 * 4. con `tour`, o sin ninguno, nada de esto sale; los avisos del ensamblador y las anotaciones de Mermaid.        */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { JSDOM } from 'jsdom';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); console.log((c ? '  ✓ ' : '  ✗ ') + m); };
const copy = o => JSON.parse(JSON.stringify(o));
const DEMO = JSON.parse(R('examples/biblioteca.json'));

const dom = new JSDOM('<!doctype html><html lang="es"><body></body></html>', { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window, d = w.document;
w.matchMedia = () => ({ matches: true, addEventListener() { }, removeEventListener() { } });
w.HTMLCanvasElement.prototype.getContext = () => null;
w.SVGElement.prototype.getTotalLength = () => 400; w.SVGElement.prototype.getPointAtLength = n => ({ x: n, y: 30 });
['vendor/elk.bundled.js', 'graphx-shapes.js', 'graphx-icons.js', 'graphx-layouts.js', 'graphx.js', 'graphx-mermaid.js'].forEach(f => w.eval(R(f)));
const open = async (spec, opts) => { const host = d.createElement('div'); d.body.append(host); const gx = w.GraphX.mount(host, spec, opts); await gx.ready; return { host, gx, q: s => host.querySelector(s), qa: s => [...host.querySelectorAll(s)], key: (k, at) => (at || host).dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })), shown: () => [...gx.state.els.keys()].sort().join() }; };
const settle = () => new Promise(r => setTimeout(r, 60));

console.log('— varios recorridos —');
{
  const { host, gx, q, qa, key } = await open(copy(DEMO));
  ok(gx.model.tours.length === 3 && gx.state.tour === -1, 'el modelo los trae y no empieza ninguno solo');
  ok(qa('.gx-tours [data-tour]').length === 3 && DEMO.tours.every((t, i) => qa('.gx-tours [data-tour] b')[i].textContent === t.question), 'la lista enseña la pregunta de cada uno');
  ok(!q('.gx-tour [data-t="next"]'), 'sin un «Empezar» que no diría cuál');
  key('t'); ok(d.activeElement === qa('.gx-tour [data-tour]')[0], 'T lleva a la lista');
  key('ArrowDown', d.activeElement); ok(d.activeElement === qa('.gx-tour [data-tour]')[1], 'las flechas la recorren'); key('ArrowUp', d.activeElement); key('ArrowUp', d.activeElement); ok(d.activeElement === qa('.gx-tour [data-tour]')[2], 'y dan la vuelta');
  qa('.gx-tour [data-tour]')[1].click(); await settle();
  ok(gx.state.tour === 0 && gx.state.tourIx === 1 && gx.model.steps.length === 6, 'elegir uno lo empieza por su primer paso');
  ok(q('.gx-tour-q span').textContent === DEMO.tours[1].question && qa('.gx-dotb').length === 6, 'la caja enseña su pregunta y sus pasos');
  ok(d.activeElement === q('[data-t="tours"]'), 'el foco no se pierde: queda en la pregunta');
  ok(q('.gx-live').textContent.includes(DEMO.tours[1].question), 'y se anuncia cuál es');
  await gx.goStep(3); ok(gx.state.tour === 3 && gx.state.tourIx === 1, 'goStep se mueve por el recorrido activo');
  key('t'); ok(q('.gx-tour-w.on') && q('[data-t="tours"]').getAttribute('aria-expanded') === 'true' && d.activeElement.getAttribute('aria-current') === 'true', 'T abre la lista sobre el activo');
  key('Escape', d.activeElement); ok(!q('.gx-tour-w.on') && gx.state.tour === 3 && d.activeElement === q('[data-t="tours"]'), 'Esc cierra la lista, no el recorrido');
  q('[data-t="tours"]').click(); qa('.gx-tour-w [data-tour]')[1].click(); ok(!q('.gx-tour-w.on') && gx.state.tour === 3, 'elegir el que ya se ve no lo reinicia');
  q('[data-t="tours"]').click(); qa('.gx-tour-w [data-tour]')[2].click(); await settle(); ok(gx.state.tourIx === 2 && gx.state.tour === 0 && gx.model.steps.length === 4, 'se pasa a otro sin salir');
  /* la ficha de una pieza lista los pasos del activo, no los de todos */
  gx.select('sedes'); ok(q('.gx-steps-k').textContent === 'En «Añadir una sede»' && qa('.gx-panel [data-step]').map(b => +b.dataset.step).join() === '0,1', 'la ficha enseña en qué pasos del recorrido activo sale la pieza');
  await gx.startTour('reserva', 4); ok(gx.state.tourIx === 1 && gx.state.tour === 4, 'startTour elige por id y paso'); gx.select('sedes'); ok(qa('.gx-panel [data-step]').map(b => +b.dataset.step).join() === '3', 'y la ficha cambia con él');
  await gx.startTour(0); ok(gx.state.tourIx === 0 && gx.state.tour === 0, 'también por índice'); await gx.startTour('no-existe'); ok(gx.state.tourIx === 0, 'uno que no existe no hace nada');
  gx.setPresent(true); await settle(); await gx.startTour(2); ok(gx.state.present && gx.state.tourIx === 2, 'presentando también se cambia'); key('ArrowRight'); await settle(); ok(gx.state.tour === 1, 'y las flechas siguen al nuevo'); key('Escape'); await settle(); ok(!gx.state.present && gx.state.tour === -1 && q('.gx-tours'), 'al salir vuelve la lista');
  gx.destroy(); host.remove();
}

console.log('— el filtro de cada uno —');
{
  const { host, gx, q, key, shown } = await open(copy(DEMO));
  const before = shown();
  await gx.startTour('nueva-sede'); ok(gx.state.focus && gx.state.focus.label === 'Sedes', 'sin nombrar filtro, el más pequeño que cubre sus pasos');
  const few = gx.state.els.size; ok(few < before.split(',').length, 'el mapa queda en lo suyo');
  await gx.startTour('reserva'); ok(gx.state.focus.label === 'Reserva y envío', 'el que nombra, al pasar a otro');
  await gx.startTour('partes'); ok(!gx.state.focus && gx.state.els.size > few, '`filter: false` enseña el mapa entero');
  key('Escape'); await settle(); ok(gx.state.tour === -1 && !gx.state.focus && shown() === before, 'al salir, el mapa de antes');
  /* con un filtro y una carpeta abierta puestos a mano, se vuelve a ellos */
  await gx.toggle('prestamos'); await gx.filter(['web', 'reservas'], { label: 'Mío' }); await settle();
  const mine = shown(); ok(mine !== before && gx.state.focus.label === 'Mío', 'antes de empezar hay un filtro puesto a mano');
  await gx.startTour('nueva-sede'); await gx.startTour('reserva'); q('.gx-tour [data-t="stop"]').click(); await settle();
  ok(gx.state.tour === -1 && shown() === mine && gx.state.focus.label === 'Mío', 'al salir se vuelve a él, también tras pasar por dos recorridos');
  await gx.startTour('nueva-sede'); await gx.resetView(); ok(!gx.state.focus && shown() === before, 'resetView, en cambio, deja el diagrama como se abrió');
  gx.destroy(); host.remove();
  /* lo que señala un paso se ve aunque su filtro no lo traiga */
  const s = copy(DEMO); s.tours[1].filter = 'Sedes'; const b = await open(s); await b.gx.startTour('reserva', 1); ok(b.gx.state.els.has('reglas'), 'un paso fuera de su filtro enseña igual lo que señala'); b.gx.destroy(); b.host.remove();
  const t = copy(DEMO); t.filters = [{ label: 'Poco', nodes: ['web'] }]; const c = await open(t); await c.gx.startTour('nueva-sede'); ok(!c.gx.state.focus, 'si ningún filtro los cubre, el mapa entero'); c.gx.destroy(); c.host.remove();
}

console.log('— la versión fácil —');
{
  w.localStorage.clear();
  let { host, gx, q, qa } = await open(copy(DEMO));
  ok(q('.gx-tours .gx-easy') && q('.gx-easy').getAttribute('aria-pressed') === 'false', 'el botón sale si alguno la trae');
  await gx.startTour('partes'); ok(!q('.gx-easy'), 'pero no dentro de uno que no la trae');
  await gx.startTour('reserva'); const e = q('.gx-easy'); e.focus(); e.click();
  ok(q('.gx-tour h3').textContent === DEMO.tours[1].steps[0].simple.title && q('.gx-tour-b').textContent === DEMO.tours[1].steps[0].simple.body, 'cambia el título y el texto del paso');
  ok(q('.gx-tour-q span').textContent === DEMO.tours[1].simple.question, 'y la pregunta');
  ok(q('.gx-easy').getAttribute('aria-pressed') === 'true' && d.activeElement === q('.gx-easy') && gx.state.tour === 0, 'el foco se queda en el botón, en el mismo paso');
  gx.destroy(); host.remove();
  ({ host, gx, q, qa } = await open(copy(DEMO))); ok(gx.state.easy && q('.gx-easy').getAttribute('aria-pressed') === 'true', 'se recuerda en la siguiente visita');
  await gx.startTour('partes'); ok(q('.gx-tour h3').textContent === DEMO.tours[0].steps[0].title, 'lo que no la trae se lee como siempre');
  gx.setEasy(false); ok(!w.localStorage.getItem('graphx:easy'), 'setEasy(false) la quita'); gx.destroy(); host.remove();
  const html = copy(DEMO); Object.assign(html.tours[1].steps[0], { body_html: '<i>técnico</i>' }); html.tours[1].steps[1].simple = { body_html: '<b>fácil</b>' };
  ({ host, gx, q, qa } = await open(html)); gx.setEasy(true); await gx.startTour('reserva'); ok(!q('.gx-tour-b i') && q('.gx-tour-b').textContent === DEMO.tours[1].steps[0].simple.body, 'un simple.body manda sobre el body_html técnico');
  await gx.goStep(1); ok(q('.gx-tour-b b') && q('.gx-tour h3').textContent === DEMO.tours[1].steps[1].title, 'admite body_html, y lo que falte sale del paso'); gx.setEasy(false); gx.destroy(); host.remove();
  const real = Object.getOwnPropertyDescriptor(w, 'localStorage'); Object.defineProperty(w, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
  ({ host, gx, q, qa } = await open(copy(DEMO))); await gx.startTour('reserva'); q('.gx-easy').click(); ok(q('.gx-easy').getAttribute('aria-pressed') === 'true', 'sin localStorage también funciona'); gx.destroy(); host.remove();
  if (real) Object.defineProperty(w, 'localStorage', real); else delete w.localStorage;
}

console.log('— con tour, como siempre —');
{
  const { tours, ...base } = copy(DEMO), one = { ...base, tour: { title: 'Uno', summary: 'Resumen', steps: tours[2].steps } };
  let { host, gx, q, qa } = await open(one);
  ok(q('.gx-tour [data-t="next"].gx-primary') && !q('.gx-tours') && !q('[data-tour]') && !q('.gx-easy') && !q('.gx-tour-q'), 'la caja de siempre, sin lista, selector ni botón');
  await gx.goStep(0); ok(!gx.state.focus && !gx.state.tourBack && !q('.gx-tour-w'), 'no pone filtro ni guarda la vista'); gx.select('sedes'); ok(q('.gx-steps-k').textContent === 'En el recorrido', 'la ficha dice «En el recorrido»');
  host.dispatchEvent(new w.KeyboardEvent('keydown', { key: 't', bubbles: true })); ok(gx.state.tour === 0, 'T no hace nada'); await gx.resetView(); gx.destroy(); host.remove();
  ({ host, gx, q, qa } = await open({ ...base, tour: { title: 'No', steps: tours[0].steps }, tours: [tours[2]] })); ok(gx.model.tours.length === 1 && gx.model.steps.length === 4 && q('.gx-tour-k').textContent === 'Añadir una sede' && !q('.gx-tours'), 'con los dos manda tours; si solo hay uno, no hay lista'); await gx.goStep(0); ok(gx.state.focus.label === 'Sedes', 'pero sí su filtro'); gx.destroy(); host.remove();
  ({ host, gx, q, qa } = await open(base)); await gx.startTour(); ok(q('.gx-tour').style.display === 'none' && !gx.model.tours.length && gx.state.tour === -1, 'sin recorrido, nada'); gx.destroy(); host.remove();
  const en = await open({ ...copy(DEMO), lang: 'en' }); ok(en.q('.gx-easy').textContent === 'ELI5' && en.q('.gx-tour-k').textContent === 'Guided tours', 'en inglés: ELI5 y Guided tours'); en.gx.destroy(); en.host.remove();
}

console.log('— ensamblador y Mermaid —');
{
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gx-tours-')), 's.json');
  const check = edit => { const s = copy(DEMO); edit(s); fs.writeFileSync(tmp, JSON.stringify(s)); const r = spawnSync(process.execPath, [path.join(ROOT, 'graphx-build.mjs'), tmp, '--check'], { encoding: 'utf8' }); return { out: r.stdout + r.stderr, code: r.status }; };
  const says = (edit, re, bad, m) => { const r = check(edit); ok(re.test(r.out) && (r.code !== 0) === bad, m); };
  const clean = check(() => { }); ok(clean.code === 0 && !/tours «/.test(clean.out), 'el ejemplo pasa sin avisos');
  ok(spawnSync(process.execPath, [path.join(ROOT, 'graphx-build.mjs'), path.join(ROOT, 'examples/en/biblioteca.json'), '--check'], { encoding: 'utf8' }).status === 0, 'y el inglés también');
  says(s => { s.tour = { steps: s.tours[0].steps }; }, /manda tours/, false, 'avisa si hay tour y tours');
  says(s => { delete s.tours[0].title; }, /sin title/, false, 'sin título'); says(s => { s.tours[0].steps = []; }, /sin pasos/, false, 'sin pasos');
  says(s => { delete s.tours[1].steps[2].simple; }, /sin simple en 1 de 6 pasos \(3\)/, false, 'pasos sin simple, y cuáles'); says(s => { delete s.tours[1].simple; }, /falta simple\.question/, false, 'simple sin pregunta');
  says(s => { s.tours[1].filter = 'Nada'; }, /«Nada» no está en filters/, true, 'falla si el filtro no existe'); says(s => { s.tours[1].id = 'partes'; }, /id repetido/, true, 'o si se repite un id');
  says(s => { s.tours[2].steps[0].focus.nodes = ['fantasma']; }, /nueva-sede.*paso 1.*fantasma/, true, 'o si un paso señala algo que no está, y dice en cuál'); says(s => { s.tours = {}; }, /debe ser una lista/, true, 'o si no es una lista');
  fs.rmSync(path.dirname(tmp), { recursive: true });
  const m = w.GraphX.fromMermaid('flowchart LR\n a --> b\n%% @gx { "tours": [ { "title": "Uno", "steps": [ { "title": "A", "focus": { "nodes": ["a"] } } ] }, { "title": "Dos", "steps": [ { "title": "B", "focus": { "nodes": ["b"] } } ] } ] }').spec;
  ok(m.tours && m.tours.length === 2, 'en Mermaid, `%% @gx { "tours": […] }`');
  const g = await open(m); ok(g.qa('.gx-tours [data-tour]').length === 2, 'y se eligen igual'); g.gx.destroy();
}

console.log(fail.length ? `\n✗ ${fail.length} fallos` : '\n✓ recorridos verificados');
process.exit(fail.length ? 1 : 0);
