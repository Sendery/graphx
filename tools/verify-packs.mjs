/* Verificación de los packs de dominio, sin navegador.
 *   node tools/verify-packs.mjs
 * 1. los seis packs de packs/ están bien escritos y `software` es el vocabulario de siempre;
 * 2. resolver, heredar y los mensajes de un pack con errores;
 * 3. las reglas: anidado, extremos, cardinalidad, trace, etiquetas, presupuesto y fuentes;
 * 4. el motor: iconos, nombres, trazo, leyenda, fuentes y confianza; un pack resuelto sin el módulo, y solo el nombre;
 * 5. el ensamblador: qué mete en la página y qué dice cuando algo no vale.                       */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { JSDOM } from 'jsdom';
import { MODULES, ROOT, source } from './sources.mjs';

const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), J = f => JSON.parse(R(f));
const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); console.log((c ? '  ✓ ' : '  ✗ ') + m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const clone = x => JSON.parse(JSON.stringify(x));
const caught = f => { try { f(); return ''; } catch (e) { return e.message; } };

const page = (ids) => {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; w.matchMedia = q => ({ matches: false, media: q, addEventListener() { }, removeEventListener() { } });
  w.HTMLCanvasElement.prototype.getContext = () => null; w.said = []; w.console.warn = (...a) => w.said.push(a.join(' '));
  w.eval(R('vendor/elk.bundled.js'));
  MODULES.filter(m => ids.includes(m.id)).forEach(m => w.eval(source(m)));
  return w;
};
const BASE = ['shapes', 'layouts', 'fx', 'systems', 'core'], full = page(BASE.concat('icons', 'packs')), bare = page(BASE);
const P = full.GraphX.packs, hasIcon = k => full.GraphX.iconLib.has(k) || !!full.GraphX.shapes.icons?.[k];
const mount = async (w, spec, o) => { const el = w.document.createElement('div'); w.document.body.appendChild(el); const g = w.GraphX.mount(el, spec, Object.assign({ lang: 'es' }, o)); await g.ready; await wait(30); return { el, g }; };
const q = (el, id) => el.querySelector(`.gx-node[data-id="${id}"]`);

console.log('— los seis packs —');
const names = ['business', 'concept', 'process', 'software', 'systems', 'tree'];
ok([...P.names].sort().join() === names.join(), `registrados: ${[...P.names].join(', ')}`);
for (const n of names) {
  const d = J(`packs/${n}.json`), r = P.resolve(n), kinds = Object.values(d.nodeKinds).concat(Object.values(d.edgeKinds));
  ok(d.name === n && P.lint(r).length === 0, `${n}: bien escrito (${Object.keys(r.nodeKinds).length} tipos de pieza, ${Object.keys(r.edgeKinds).length} de conexión)`);
  if (n !== 'software') ok(kinds.every(k => k.label && k.label.es && k.label.en), `${n}: todos los tipos tienen nombre en español y en inglés`);
}
{
  const build = R('graphx-build.mjs'), list = re => [...re.exec(build)[1].matchAll(/'([^']+)'/g)].map(m => m[1]).filter(k => k !== 'other').sort().join();
  const sw = P.resolve('software'), keys = o => Object.keys(o).filter(k => k !== 'other').sort().join();
  ok(keys(sw.nodeKinds) === list(/const KINDS = new Set\(\[([\s\S]*?)\]/) && keys(sw.edgeKinds) === list(/const EKINDS = new Set\(\[([\s\S]*?)\]/), 'software tiene los mismos tipos que el ensamblador sin pack');
}

console.log('— resolver y heredar —');
const mine = P.resolve({ extends: 'process', name: 'obra', nodeKinds: { step: { icon: 'cpu' }, grua: { category: 'resource', label: { es: 'grúa', en: 'crane' } } }, bannedLabels: ['Cosa'] });
ok(mine.nodeKinds.step.icon === 'cpu' && mine.nodeKinds.step.category === P.resolve('process').nodeKinds.step.category && mine.nodeKinds.grua, 'extends conserva lo heredado y cambia solo lo que escribe');
ok(mine.bannedLabels.includes('Cosa') && mine.bannedLabels.length === P.resolve('process').bannedLabels.length + 1 && mine.extends === undefined, 'las reglas se suman');
ok(P.resolve('process').nodeKinds.step.icon !== 'cpu', 'heredar no toca el pack de origen');
P.define({ name: 'uno', extends: 'dos' }); P.define({ name: 'dos', extends: 'uno' });
ok(/círculo \(uno → dos → uno\)/.test(caught(() => P.resolve('uno'))), 'extends en círculo: lo dice con el camino');
ok(/«cocina» no existe \(hay: .*process/.test(caught(() => P.resolve('cocina'))), 'pack inexistente: lo dice y enumera los que hay');
ok(/nodeKinds debe ser un objeto/.test(caught(() => P.resolve({ name: 'x', nodeKinds: [] }))) && /debe ser el nombre/.test(caught(() => P.resolve(7))), 'un pack mal formado no pasa');
ok(/minúsculas/.test(caught(() => P.define({ name: 'Mi pack' }))), 'define exige un nombre válido');
{
  const e = P.lint(P.resolve({ name: 'mal', nodeKinds: { a: {}, b: { category: 'actor', icon: 'nohay', role: 'rey' } }, edgeKinds: { r: { style: 'ondulado', blast: 'arriba', from: ['zz'] } }, nesting: { zz: ['a'] }, cardinality: [{ edge: 'no', min: 1 }, { edge: 'r' }], trace: [{ from: ['a'], to: ['b'], via: ['no'] }], budget: 5 }), k => k !== 'nohay').join('\n');
  for (const [re, what] of [[/nodeKinds\.a necesita category \(actor, unit/, 'tipo sin categoría'], [/icon «nohay» no existe/, 'icono que no existe'], [/role «rey» no vale/, 'papel desconocido'], [/style «ondulado» no vale \(solid/, 'trazo desconocido'], [/blast «arriba» no vale \(back/, 'dirección de impacto'],
    [/edgeKinds\.r\.from nombra «zz»/, 'extremo desconocido'], [/nesting nombra «zz»/, 'anidado desconocido'], [/cardinality\[0\]\.edge «no»/, 'cardinalidad de un tipo que no hay'], [/cardinality\[1\] necesita min o max/, 'cardinalidad sin tope'], [/trace\[0\]\.via nombra «no»/, 'trace por un tipo que no hay'], [/budget debe ser/, 'presupuesto']]) ok(re.test(e), `error claro: ${what}`);
}

console.log('— reglas —');
const rules = P.resolve({ name: 'club', requireSources: true, budget: { view: 3 }, bannedLabels: ['Sistema'],
  nodeKinds: { club: { category: 'unit' }, bote: { category: 'resource' }, persona: { category: 'actor' }, meta: { category: 'state' } },
  edgeKinds: { rema: { from: ['persona'], to: ['resource'] }, busca: { to: ['meta'], requireLabel: true } }, nesting: { club: ['resource'] },
  cardinality: [{ edge: 'rema', side: 'to', kinds: ['bote'], min: 1, max: 1 }], trace: [{ from: ['persona'], to: ['meta'], via: ['busca'] }] });
const check = (nodes, edges, extra) => { const s = Object.assign({ nodes: nodes.map(n => Object.assign({ label: n.id, sources: ['x'] }, n)), edges: (edges || []).map((e, i) => Object.assign({ id: 'e' + i, sources: ['x'] }, e)) }, extra); return P.check(s, rules, { model: full.GraphX.buildModel(clone(s)) }).warns; };
const good = [{ id: 'c', kind: 'club' }, { id: 'b', kind: 'bote', parent: 'c' }, { id: 'p', kind: 'persona' }, { id: 'm', kind: 'meta' }], goodE = [{ from: 'p', to: 'b', kind: 'rema' }, { from: 'p', to: 'm', kind: 'busca', label: 'quiere' }];
ok(check(good, goodE).length === 0, 'un mapa que cumple no avisa: ' + check(good, goodE).join(' | '));
const has = (w, re, what) => ok(w.some(x => re.test(x)), `${what} → ${w.find(x => re.test(x)) || w.join(' | ') || 'nada'}`);
has(check([{ id: 'c', kind: 'club' }, { id: 'p', kind: 'persona', parent: 'c' }]), /«persona» no va dentro de «club»/, 'anidado');
has(check(good, [{ from: 'b', to: 'p', kind: 'rema' }]), /rema no sale de «bote»/, 'extremo de salida');
has(check(good, [{ from: 'b', to: 'p', kind: 'rema' }]), /rema no llega a «persona»/, 'extremo de llegada');
has(check(good, [goodE[1]]), /b: necesita al menos 1 rema/, 'cardinalidad mínima');
has(check(good.concat({ id: 'p2', kind: 'persona' }), goodE.concat({ from: 'p2', to: 'b', kind: 'rema' })), /b: admite como mucho 1 rema \(tiene 2\)/, 'cardinalidad máxima');
has(check(good, [goodE[0]]), /«p» no lleva a nada de tipo meta/, 'trace');
has(check(good, [goodE[0], { from: 'p', to: 'm', kind: 'busca' }]), /busca necesita label/, 'etiqueta obligatoria');
has(check([Object.assign({}, good[1], { label: 'sistema', parent: undefined })]), /«sistema» es demasiado genérico/, 'etiqueta genérica');
has(check([Object.assign({}, good[3], { sources: null })]), /sin sources/, 'fuentes obligatorias');
has(check([1, 2, 3, 4].map(i => ({ id: 'm' + i, kind: 'meta' }))), /enseña 4 piezas \(club recomienda 3/, 'presupuesto de la vista');
has(check([{ id: 'z', kind: 'unmapped' }]), /unmapped necesita category/, 'unmapped sin categoría');
ok(P.check({ nodes: [{ id: 'a', label: 'A', kind: 'constructor' }], edges: [] }, rules).errors.length === 0, 'un tipo llamado como algo de Object no engaña');
ok(P.checkFields({ nodes: [{ id: 'a', confidence: 2, category: 'cosa', sources: 'x' }], edges: [{ id: 'e', from: 'a', to: 'a', style: 'roto' }] }).length === 4, 'confidence, category, sources y style se validan');

console.log('— el motor —');
const spec = { lang: 'es', pack: { extends: 'process', nodeKinds: { faro: { category: 'resource', label: { es: 'faro', en: 'lighthouse' } } } },
  nodes: [{ id: 'a', label: 'A', kind: 'step', summary: 's', confidence: .4, sources: ['El acta', { quote: 'se <b>dijo</b>', ref: 'pág. 3' }] }, { id: 'b', label: 'B', kind: 'wait' }, { id: 'c', label: 'C', kind: 'faro' }, { id: 'd', label: 'D', kind: 'unmapped', category: 'actor' }],
  edges: [{ from: 'a', to: 'b', kind: 'handoff', confidence: .7 }, { from: 'b', to: 'c', kind: 'handoff', style: 'solid' }, { from: 'c', to: 'd', kind: 'next' }] };
{
  const { el, g } = await mount(full, clone(spec)), ps = P.resolve('process');
  ok(q(el, 'a').textContent.includes(ps.nodeKinds.step.label.es) && q(el, 'b').textContent.includes(ps.nodeKinds.wait.label.es) && q(el, 'c').textContent.includes('faro'), 'las tarjetas llevan el nombre del tipo');
  ok(/actor/.test(q(el, 'd').textContent), 'lo que no encaja en un tipo lleva el nombre de su categoría');
  const de = [...el.querySelectorAll('.gx-edge')].map(e => e.classList.contains('dashed'));
  ok(ps.edgeKinds.handoff.style === 'dashed' && de[0] && !de[1], 'cada tipo de conexión lleva su trazo y style manda');
  const lg = el.querySelector('.gx-legend').textContent;
  ok([ps.nodeKinds.step.label.es, 'faro', ps.edgeKinds.handoff.label.es].every(t => lg.includes(t)), 'la leyenda usa los nombres del pack');
  g.select('a'); await wait(20);
  const panel = el.querySelector('.gx-panel');
  ok(/40\s*%/.test(panel.textContent) && /El acta/.test(panel.textContent) && /pág\. 3/.test(panel.textContent), 'el panel enseña la confianza y las fuentes');
  ok(!panel.querySelector('.gx-srcs b') && /se <b>dijo<\/b>/.test(panel.textContent), 'el texto de una fuente no se interpreta como HTML');
  g.destroy(); el.remove();
  const en = await mount(full, clone(Object.assign({}, spec, { lang: 'en' })), { lang: 'en' });
  ok(en.el.textContent.includes('lighthouse') && en.el.querySelector('.gx-legend').textContent.includes(ps.edgeKinds.handoff.label.en), 'en inglés, los nombres en inglés'); en.g.destroy(); en.el.remove();
}
{
  /* la dirección del impacto de cada tipo */
  const b = { pack: { nodeKinds: { x: { category: 'unit' } }, edgeKinds: { va: { blast: 'forward' }, viene: { blast: 'back' } } }, fx: true, nodes: ['a', 'b', 'c'].map(id => ({ id, label: id, kind: 'x' })), edges: [{ from: 'b', to: 'a', kind: 'va' }, { from: 'b', to: 'c', kind: 'viene' }] };
  const { el, g } = await mount(bare, b); g.select('b'); g.blast('b'); await wait(20);
  const t = el.querySelector('.gx-panel').textContent; ok(/\ba\b/.test(t) && q(el, 'a').getAttribute('class') !== q(el, 'c').getAttribute('class'), 'el impacto sigue el blast de cada tipo'); g.destroy(); el.remove();
}
{
  const { el, g } = await mount(bare, { lang: 'es', pack: P.pick(P.resolve(clone(spec.pack)), spec), nodes: clone(spec.nodes), edges: clone(spec.edges) });
  ok(q(el, 'c').textContent.includes('faro') && bare.said.length === 0, 'un pack ya resuelto funciona sin el módulo (script, ESM, React)'); g.destroy(); el.remove();
  const only = await mount(bare, { lang: 'es', pack: 'process', nodes: clone(spec.nodes), edges: clone(spec.edges) });
  ok(q(only.el, 'a') && bare.said.some(s => /process/.test(s)), 'solo con el nombre y sin el módulo dibuja igual y lo dice en la consola: ' + bare.said[0]); only.g.destroy(); only.el.remove();
  const by = await mount(full, { lang: 'es', pack: 'process', nodes: clone(spec.nodes), edges: clone(spec.edges) });
  ok(q(by.el, 'a').textContent.includes(P.resolve('process').nodeKinds.step.label.es), 'con el módulo cargado, el nombre basta'); by.g.destroy(); by.el.remove();
}
{
  const s = { lang: 'es', nodes: [{ id: 'a', label: 'A', kind: 'service' }, { id: 'b', label: 'B', kind: 'datastore' }], edges: [{ from: 'a', to: 'b', kind: 'data' }, { from: 'b', to: 'a', kind: 'event' }] };
  const A = await mount(full, clone(s)), B = await mount(full, Object.assign(clone(s), { pack: 'software' }));
  const norm = el => el.querySelector('.gx-world').innerHTML.replace(/gx\d+[\w-]*/g, 'gx').replace(/ title="[^"]*"/g, '');
  ok(norm(A.el) === norm(B.el), 'pack software dibuja lo mismo que no poner pack');
  const m = full.GraphX.buildModel(clone(s)); ok(m.pack == null && m.warn.length === 0, 'sin pack no hay nada que resolver');
}

console.log('— el ensamblador —');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gx-packs-'));
const build = (spec, ...args) => { const f = path.join(TMP, 'x.json'); fs.writeFileSync(f, JSON.stringify(spec)); const r = spawnSync(process.execPath, [path.join(ROOT, 'graphx-build.mjs'), f, ...args], { encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };
{
  let r = build(clone(spec), '--mode', 'dev', '--out', path.join(TMP, 'x.html'), '--json-out', path.join(TMP, 'y.json')); const y = JSON.parse(fs.readFileSync(path.join(TMP, 'y.json'), 'utf8'));
  ok(r.code === 0 && Object.keys(y.pack.nodeKinds).sort().join() === 'faro,step,wait' && Object.keys(y.pack.edgeKinds).sort().join() === 'handoff,next', 'en la página solo van los tipos que usa el diagrama');
  ok(!fs.readFileSync(path.join(TMP, 'x.html'), 'utf8').includes('GraphX · packs de dominio'), 'el módulo de packs no entra en la página');
  r = build(Object.assign(clone(spec), { pack: 'cocina' }), '--check'); ok(r.code !== 0 && /«cocina» no existe \(hay:/.test(r.out), 'pack inexistente: ' + r.out.trim().split('\n')[0]);
  r = build({ pack: 'process', nodes: [{ id: 'a', label: 'A', kind: 'cacerola' }], edges: [] }, '--check'); ok(r.code === 0 && /«cacerola» desconocido en el pack process \(hay: .*con una categoría: actor/.test(r.out), 'un tipo que no está: dice los que hay y ofrece las categorías');
  fs.writeFileSync(path.join(TMP, 'propio.json'), JSON.stringify({ name: 'propio', nodeKinds: { faro: { category: 'resource' } } }));
  ok(build({ pack: 'propio.json', nodes: [{ id: 'a', label: 'A', kind: 'faro', summary: 's' }], edges: [] }, '--strict', '--check').code === 0, 'un fichero propio junto al diagrama');
  r = build({ pack: './no.json', nodes: [{ id: 'a', label: 'A' }], edges: [] }, '--check'); ok(r.code !== 0 && /no existe el fichero/.test(r.out), 'un fichero que no está: lo dice');
  ok(build({ nodes: [{ id: 'a', label: 'A', kind: 'service', summary: 's' }], edges: [] }, '--strict', '--check').code === 0, 'sin pack no hay avisos nuevos');
  r = build({ nodes: [{ id: 'a', label: 'A', kind: 'service', summary: 's', category: 'mía', confidence: 'alta', leverage: 1.5, purpose: 3 }], edges: [] }, '--check'); ok(r.code === 0, 'un JSON sin pack que ya usaba esos nombres para otra cosa sigue siendo válido');
}
const examples = ['packs', 'en/packs'].flatMap(d => fs.readdirSync(path.join(ROOT, 'examples', d)).filter(f => f.endsWith('.json')).map(f => `examples/${d}/${f}`));
for (const f of examples) { const r = spawnSync(process.execPath, [path.join(ROOT, 'graphx-build.mjs'), path.join(ROOT, f), '--check'], { encoding: 'utf8' }), w = r.stdout.split('\n').filter(l => /⚠/.test(l) && !/puede oscilar/.test(l)); ok(r.status === 0 && !w.length, `${f} cumple su pack${w.length ? ': ' + w.join(' ') : ''}`); }
{ const same = examples.filter(f => !f.includes('/en/')).every(f => { const ids = s => JSON.stringify([s.nodes.map(n => [n.id, n.kind, n.parent]), (s.edges || []).map(e => [e.from, e.to, e.kind])]); return ids(J(f)) === ids(J(f.replace('examples/', 'examples/en/'))); }); ok(same, 'cada ejemplo y su versión en inglés tienen la misma estructura'); }
fs.rmSync(TMP, { recursive: true, force: true });

console.log(fail.length ? `\n✗ ${fail.length} fallos:\n- ` + fail.join('\n- ') : '\n✓ packs: todo correcto');
process.exit(fail.length ? 1 : 0);
