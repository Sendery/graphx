/* Verificación de los iconos (graphx-icons.js y los estilos de graphx-shapes.js), sin navegador.
 *   node tools/verify-icons.mjs
 * 1. el catálogo: generado al día, trazados válidos y dentro de la rejilla, nombres y sinónimos sin choques, licencia;
 * 2. la búsqueda: nombres, sinónimos en español e inglés, área, sugerencias;
 * 3. lo que se incrusta: solo los iconos que usa el JSON;
 * 4. el dibujo: los cinco estilos, los `icon` y `kind` de siempre intactos, `icons` del JSON por delante;
 * 5. en el motor, en Mermaid, en el ensamblador y en la exportación, con y sin la biblioteca cargada;
 * 6. los ejemplos y el explorador.
 * jsdom no aplica color relativo ni mezcla de colores: aquí se comprueba qué se dibuja, no el tono. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { standaloneSVG } from '../mod/graphx-mod/server/svgout.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const fail = [];
const ok = (c, m, extra) => { if (!c) fail.push(m); console.log((c ? '  ✓ ' : '  ✗ ') + m + (c || extra == null ? '' : '\n      ' + String(extra).slice(0, 400))); };
const run = (...a) => { const r = spawnSync(process.execPath, a, { cwd: ROOT, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };

/* 1 · el catálogo */
console.log('— catálogo —');
const chk = run('tools/build-icons.mjs', '--check');
ok(chk.code === 0, 'graphx-icons.js corresponde a tools/icon-catalog.mjs', chk.out);
const bare = vm.createContext({ console }); bare.globalThis = bare;
vm.runInContext(R('graphx-shapes.js'), bare);
const S0 = bare.GraphX.shapes;
vm.runInThisContext(R('graphx-shapes.js')); vm.runInThisContext(R('graphx-icons.js'));
const S = globalThis.GraphX.shapes, L = globalThis.GraphX.iconLib;
const own = Object.values(S.iconSets).flat();
ok(L.areas.length >= 15 && L.names.length >= 400, `${L.names.length} iconos en ${L.areas.length} áreas`);
ok(L.areas.every(a => a.es && a.en && a.names.length >= 20), 'cada área tiene nombre en los dos idiomas y al menos 20 iconos');
ok(new Set(L.names).size === L.names.length && L.names.every(n => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(n)), 'nombres únicos, en minúsculas y con guiones');
ok(!L.names.some(n => own.includes(n)), 'ningún nombre tapa un emblema propio');
ok(L.names.every(n => { const x = L.info(n); return x.es.every(Boolean) && x.en.every(Boolean) && x.es.length && x.en.length; }), 'todos tienen sinónimos en español y en inglés');
const alias = new Map(), clash = [];
L.names.forEach(n => { const x = L.info(n); x.es.concat(x.en).forEach(a => { const to = L.resolve(a); if (to !== n) clash.push(a + ' → ' + to); alias.set(a, n); }); });
ok(!clash.length, 'cada sinónimo lleva a su icono', clash.join('; '));
const legal = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]*$/, bad = [];
/* caja aproximada de una silueta `M…l…z`: los polígonos son relativos y se siguen punto a punto */
const box = d => { let x = 0, y = 0, b = [99, 99, -99, -99]; for (const t of d.split('M').slice(1)) { x = y = 0; const v = (t.match(/-?(?:\d*\.)?\d+/g) || []).map(Number); for (let i = 0; i + 1 < v.length; i += 2) { x += v[i]; y += v[i + 1]; b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; } } return b; };
L.names.concat(own).forEach(n => {
  const d = L.get(n);
  if (!d || !(d.o + d.i) || ![d.o, d.i, d.s].every(p => legal.test(p) && p.length < 6000 && !/NaN|undefined/.test(p))) return bad.push(n);
  if (d.s) { const b = box(d.s); if (b[0] < -.6 || b[1] < -.6 || b[2] > 24.6 || b[3] > 24.6) bad.push(n + ' ' + b); }
});
ok(!bad.length, 'trazados válidos y dentro de la rejilla de 24, también los de los 56 emblemas', bad.join('; '));
ok(/MIT License/.test(L.license) && /Hugeicons/.test(L.license) && /above copyright notice/.test(L.license), 'la biblioteca lleva el aviso y el texto de la licencia MIT');
ok(R('vendor/hugeicons.LICENSE.md').includes('MIT License'), 'vendor/ guarda la licencia de los trazos');
const brands = /\b(github|gitlab|google|aws|amazon|azure|docker|kubernetes|figma|slack|twitter|facebook|instagram|linkedin|youtube|whatsapp|android|chrome|react|python|openai|chatgpt|claude|spotify|paypal|mastercard|bitcoin|notion|jira)\b/;
const branded = L.names.filter(n => [n].concat(L.info(n).en, L.info(n).es).some(a => brands.test(a.toLowerCase())));
ok(!branded.length, 'sin logotipos de marcas', branded.join());

/* 2 · la búsqueda */
console.log('\n— búsqueda —');
ok(L.resolve('gavel') === 'gavel' && L.resolve('Médico') === 'doctor' && L.resolve('medico') === 'doctor' && L.resolve('nada de esto') === null, 'resolve: nombre, sinónimo, con o sin acentos');
ok(L.resolve('fa:truck') === 'truck' && L.resolve('mdi:heart') === 'heart' && L.resolve('fa:fa-truck') === 'truck', 'resolve: admite el prefijo de otra colección');
ok(L.search('microscop')[0] === 'microscope' && L.search('barco').includes('cargo-ship') && L.search('contratos')[0] === 'contract', 'search: principios de palabra, español y plurales');
ok(L.search('', { area: 'health' }).length === L.areas.find(a => a.id === 'health').names.length && L.search('hospital', { area: 'travel' }).length === 0, 'search: por área y sin texto');
ok(L.search('puerto barco').length > 1 && L.search('zzzz').length === 0 && L.search('a', { limit: 4 }).length === 4, 'search: varias palabras, ninguna y límite');
ok(L.suggest('micrscope')[0] === 'microscope' && L.suggest('stetoscope')[0] === 'stethoscope' && L.suggest('ambulancai')[0] === 'ambulance' && L.suggest('').length === 0, 'suggest: erratas en los dos idiomas');

/* 3 · lo que se incrusta */
console.log('\n— pick y embed —');
const spec = { nodes: [{ id: 'a', icon: 'gavel' }, { id: 'b', icon: 'server' }, { id: 'c', icon: 'juzgado' }, { id: 'd', kind: 'service' }, { id: 'e', kind: 'service', cells: [{ icon: 'dna' }] }] };
ok(Object.keys(L.pick(spec)).sort().join() === 'dna,gavel,juzgado', 'solo los que usa y no dibuja ya el núcleo, a cualquier profundidad', Object.keys(L.pick(spec)));
ok(Object.keys(L.pick({ iconStyle: 'line', nodes: spec.nodes })).sort().join() === 'dna,gavel,juzgado,server,service', 'con un estilo, también los propios', Object.keys(L.pick({ iconStyle: 'line', nodes: spec.nodes })));
ok(Object.keys(L.pick({ icons: { gavel: 'M1 1h14' }, nodes: spec.nodes })).sort().join() === 'dna,juzgado', 'los `icons` del JSON mandan');
const e = L.embed(spec, ['heart']);
ok(e !== spec && !spec.iconData && e.iconData.heart && /MIT/.test(e.iconData.$), 'embed no toca el original, admite extras y firma los trazos');
const plain = { nodes: [{ id: 'a', kind: 'service', icon: 'server' }] };
ok(L.embed(plain) === plain, 'sin iconos de biblioteca el JSON queda idéntico');
ok(JSON.stringify(e.iconData).length < 6000, `cinco iconos ocupan ${(JSON.stringify(e.iconData).length / 1024).toFixed(1)} KB`);

/* 4 · el dibujo */
console.log('\n— estilos y compatibilidad —');
const flat = n => JSON.stringify(n), cls = t => flat(t).match(/gx-i-\w+|gx-f-\w+/g) || [];
ok(own.every(n => flat(S.iconAt({ icon: n }, 9, 9, 24)) === flat(S0.iconAt({ icon: n }, 9, 9, 24))), 'los 56 emblemas se dibujan igual con la biblioteca cargada');
ok(['service', 'method', 'user', 'cpu', 'other'].every(k => S.iconAt({ kind: k }, 9, 9, 24).tag === 'glyph' && S.iconAt({ icon: k }, 9, 9, 24).tag === 'glyph'), 'un `kind` sin estilo sigue siendo el icono de siempre');
ok(own.every(n => cls(S.iconAt({ icon: n }, 0, 0, 24)).some(c => c.startsWith('gx-f-'))), 'sin estilo, los emblemas conservan su volumen');
ok(S.iconStyles.join() === 'relief,line,duotone,solid,badge', 'cinco estilos');
const sig = { relief: 'gx-i-e', line: 'gx-i-l', duotone: 'gx-i-t', solid: 'gx-i-f', badge: 'gx-i-g' };
ok(S.iconStyles.every(s => cls(S.iconAt({ icon: 'gavel', iconStyle: s }, 0, 0, 24)).includes(sig[s])), 'cada estilo usa sus capas');
ok(flat(S.iconAt({ icon: 'gavel' }, 0, 0, 24)) === flat(S.iconAt({ icon: 'gavel', iconStyle: 'relief' }, 0, 0, 24)) && flat(S.iconAt({ icon: 'gavel', iconStyle: 'nada' }, 0, 0, 24)) === flat(S.iconAt({ icon: 'gavel' }, 0, 0, 24)), 'relieve de inicio, también con un estilo que no existe');
ok(own.concat('service', 'user').every(n => S.iconAt({ icon: n, iconStyle: 'duotone' }, 0, 0, 24).tag === 'g'), 'los nombres propios admiten estilo');
ok(L.names.every(n => S.iconStyles.every(s => !/NaN|undefined/.test(flat(S.iconAt({ icon: n, iconStyle: s }, 0, 0, 24))))), `${L.names.length} × 5 dibujos sin valores rotos`);
S0.addIcons({ bueno: { o: 'M1 1h2', i: '', s: '' }, malo: { o: 'M1 1"/><script>', i: '', s: '' }, raro: 'x' });
ok(S0.hasIcon('bueno') && !S0.hasIcon('malo') && !S0.hasIcon('raro'), 'addIcons solo acepta comandos de trazado');
const embl = (n, sh) => flat(sh.render({ id: 'x', shape: 'emblem', label: 'X', ...n }, 120, 140, {}));
ok(/gx-i-relief/.test(embl({ icon: 'dna' }, S)) && /gx-i-badge/.test(embl({ icon: 'dna', iconStyle: 'badge', iconEffect: 'sonar' }, S)), 'shape "emblem" dibuja cualquiera, con estilo y efecto');

/* 5 · en el motor */
console.log('\n— en el motor —');
async function mount(json, lib) {
  const warns = [], page = `<!doctype html><html><head><style>${R('graphx.css')}</style></head><body><div data-gx><script type="application/json" class="gx-spec">${JSON.stringify(json).replace(/</g, '\\u003c')}</script></div>
<script>${R('vendor/elk.bundled.js')}</script>${['graphx-shapes.js', 'graphx-layouts.js', 'graphx.js', 'graphx-mermaid.js', 'graphx-fx.js'].concat(lib ? ['graphx-icons.js'] : []).map(f => `<script>${R(f).replace(/<\/script/gi, '<\\/script')}</script>`).join('')}<script>GraphX.mountAll(document)</script></body></html>`;
  const dom = new JSDOM(page, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
    w.HTMLCanvasElement.prototype.getContext = () => null; w.console.warn = (...a) => warns.push(a.join(' '));
  } });
  const w = dom.window, host = w.document.querySelector('[data-gx]'), gx = host._gx;
  if (gx && gx.ready) await gx.ready;
  await new Promise(r => setTimeout(r, 60));
  return { w, host, gx, warns, at: id => host.querySelector(`.gx-node[data-id="${id}"]`) };
}
const live = { title: 't', lang: 'es', icons: { bone: 'M1 1h14v14' }, nodes: [{ id: 'a', label: 'A', icon: 'gavel' }, { id: 'b', label: 'B', kind: 'service' }, { id: 'c', label: 'C', icon: 'bone' }, { id: 'd', label: 'D', icon: 'server' }, { id: 'e', label: 'E', shape: 'emblem', icon: 'dna', iconStyle: 'duotone', iconColor: '#123456' }], edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'd' }, { from: 'd', to: 'e' }] };
{
  const m = await mount(L.embed(live), false);
  ok(m.at('a').querySelector('.gx-symbol-gavel.gx-i-relief') && m.at('e').querySelector('.gx-symbol-dna.gx-i-duotone'), 'con iconData basta: no hace falta cargar la biblioteca');
  ok(!m.at('c').querySelector('.gx-i') && /M1 1h14v14/.test(m.at('c').innerHTML) && !m.at('b').querySelector('.gx-i') && m.at('d').querySelector('.gx-f-base'), '`icons`, `kind` y los emblemas no cambian');
  ok(!m.warns.length, 'sin avisos', m.warns.join());
  const { svg } = standaloneSVG(m.w, m.host, m.host.querySelector('.gx-stage > .gx-svg'), { flat: true, theme: 'dark', bbox: m.gx.state.bbox });
  ok(/gx-symbol-gavel/.test(svg) && /\.gx-i-f\s*\{/.test(svg), 'la exportación a SVG lleva el icono y sus estilos');
  const d = L.get('gavel').s, mix = /(color-mix|var)\(/;
  ok(svg.includes(`d="${d}"`) && (svg.match(/\.gx-i-[emu][^{]*\{[^}]*\}/g) || []).every(x => !mix.test(x)), 'y llegan enteros: trazos sin redondear y tonos ya resueltos, para el PNG');
  await m.gx.setData({ nodes: { a: { iconStyle: 'badge' } } }); await new Promise(r => setTimeout(r, 60));
  ok(m.at('a').querySelector('.gx-i-badge'), 'setData cambia el estilo en vivo');
  m.gx.destroy();
}
{
  const m = await mount(live, true);
  ok(m.at('a').querySelector('.gx-symbol-gavel') && !m.warns.length, 'o con la biblioteca cargada en la página');
  m.gx.destroy();
  const u = await mount({ nodes: [{ id: 'a', label: 'A', icon: 'micrscope' }] }, true);
  ok(/micrscope/.test(u.warns.join()) && /microscope/.test(u.warns.join()) && u.at('a'), 'un nombre desconocido avisa con sugerencias y la pieza se dibuja', u.warns.join());
  u.gx.destroy();
  const v = await mount({ nodes: [{ id: 'a', label: 'A', icon: 'gavel' }] }, false);
  ok(/graphx-icons\.js/.test(v.warns.join()), 'sin biblioteca ni iconData, el aviso dice cómo cargarla', v.warns.join());
  v.gx.destroy();
  const all = await mount({ iconStyle: 'line', nodes: [{ id: 'a', label: 'A', kind: 'service' }, { id: 'b', label: 'B', icon: 'server', iconStyle: 'solid' }] }, true);
  ok(all.at('a').querySelector('.gx-i-line') && all.at('b').querySelector('.gx-i-solid'), 'iconStyle en la raíz, con prioridad para el de la pieza');
  all.gx.destroy();
}

console.log('\n— Mermaid y ensamblador —');
vm.runInThisContext(R('graphx-layouts.js')); vm.runInThisContext(R('graphx.js')); vm.runInThisContext(R('graphx-mermaid.js'));
const M = src => globalThis.GraphX.fromMermaid(src), nd = (r, id) => r.spec.nodes.find(n => n.id === id);
{
  const r = M('flowchart LR\n a[Juicio] --> b\n%% @gx a {"icon":"gavel","iconStyle":"badge"}\n%% @gx {"iconStyle":"duotone"}');
  ok(nd(r, 'a').icon === 'gavel' && nd(r, 'a').iconStyle === 'badge' && r.spec.iconStyle === 'duotone', '%% @gx admite icon e iconStyle, en la pieza y en la raíz');
  const f = M('flowchart LR\n a@{ icon: "fa:truck", label: "A" }\n b@{ icon: "fa:no-existe-nada-asi", label: "B" }');
  ok(nd(f, 'a').icon === 'truck' && !nd(f, 'b').icon && f.warnings.some(x => /no-existe/.test(x)), 'los iconos con prefijo toman el equivalente, o avisan', JSON.stringify(f.warnings));
  const a = M('architecture-beta\n group g(cloud)[G]\n service s(server)[S] in g\n service d(database)[D] in g\n service h(hospital)[H] in g\n service t(logos:truck)[T] in g\n s:R --> L:h');
  ok(!nd(a, 's').icon && !nd(a, 'd').icon && nd(a, 'h').icon === 'hospital' && nd(a, 't').icon === 'truck', 'architecture-beta: los iconos nativos quedan igual y los demás salen de la biblioteca');
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gx-icons-')), file = (n, v) => { const p = path.join(tmp, n); fs.writeFileSync(p, typeof v === 'string' ? v : JSON.stringify(v)); return p; };
{
  const out = path.join(tmp, 'a.html'), r = run('graphx-build.mjs', file('a.json', { ...live, title: 'T', summary: 's' }), '--out', out);
  const html = r.code === 0 ? fs.readFileSync(out, 'utf8') : '', data = JSON.parse((/class="gx-spec">([\s\S]*?)<\/script>/.exec(html) || [0, '{}'])[1]);
  ok(r.code === 0 && Object.keys(data.iconData || {}).sort().join() === '$,dna,gavel' && !html.includes('iconLib:'), 'el ensamblador incrusta solo los iconos usados, no la biblioteca', r.out);
  const none = path.join(tmp, 'b.html'); run('graphx-build.mjs', file('b.json', { title: 'T', nodes: plain.nodes.map(n => ({ ...n, label: 'A' })) }), '--out', none);
  ok(!/"iconData"/.test(fs.readFileSync(none, 'utf8').split('class="gx-spec">')[1].split('</script>')[0]), 'sin iconos de biblioteca no añade nada');
  const u = run('graphx-build.mjs', file('c.json', { title: 'T', nodes: [{ id: 'a', label: 'A', icon: 'stetoscope' }] }), '--check');
  ok(u.code === 1 && /stethoscope/.test(u.out), 'un icono desconocido es un error con sugerencias', u.out);
  const s = run('graphx-build.mjs', file('d.json', { title: 'T', nodes: [{ id: 'a', label: 'A', icon: 'gavel', iconStyle: 'neon' }] }), '--check');
  ok(s.code === 1 && /duotone/.test(s.out), 'un iconStyle desconocido dice cuáles valen', s.out);
}

/* 6 · ejemplos y explorador */
console.log('\n— ejemplos —');
for (const f of fs.readdirSync(path.join(ROOT, 'examples/icons')).filter(x => /\.(json|mmd)$/.test(x))) {
  const r = run('graphx-build.mjs', 'examples/icons/' + f, '--check', '--strict'); ok(r.code === 0, 'examples/icons/' + f, r.out);
}
{
  const out = path.join(tmp, 'iconos.html'), r = run('examples/icons/explorador.mjs', out), html = fs.readFileSync(out, 'utf8'), errs = [];
  const { window: w } = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(x) { x.matchMedia = () => ({ matches: false, addEventListener() {} }); x.scrollTo = () => {}; x.Element.prototype.scrollIntoView = () => {}; x.addEventListener('error', ev => errs.push(ev.message)); } });
  const q = s => w.document.querySelector(s), all = s => w.document.querySelectorAll(s);
  ok(r.code === 0 && !errs.length && all('main [data-icon]').length === L.names.length + own.length, 'el explorador enseña todos los iconos', errs.join());
  ok(!/(src|href)="https?:|@import|url\(["']?https?:/.test(html), 'el explorador no pide nada fuera');
  const type = t => { q('.search').value = t; q('.search').dispatchEvent(new w.Event('input', { bubbles: true })); };
  type('vacuna'); ok(all('main [data-icon]').length >= 1 && q('[data-icon="vaccine"]'), 'filtra por texto');
  q('[data-icon="vaccine"]').click(); ok(/vaccine/.test(q('.detail pre').textContent) && !q('.detail').hidden, 'abre la ficha con el JSON');
  type(''); q('[data-area="legal"]').click(); ok(all('main [data-icon]').length === L.areas.find(a => a.id === 'legal').names.length, 'filtra por área');
  w.close();
}
fs.rmSync(tmp, { recursive: true, force: true });

console.log('\n' + (fail.length ? `FALLOS (${fail.length}):\n - ` + fail.join('\n - ') : '✅ Sin fallos'));
process.exit(fail.length ? 1 : 0);
