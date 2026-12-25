#!/usr/bin/env node
/* Comprueba los distribuibles. Compila a una carpeta temporal desde las fuentes: no usa ni toca dist/.
 *   node tools/verify-dist.mjs [filtro de ejemplos] [--shots <carpeta>] [--fuzz 400] [--no-browser]
 *
 * · manifest, huella y nombres de fichero · topes de tamaño (tools/budgets.json)
 * · ELK reducido = ELK original: misma salida en grafos al azar con todas las estrategias de `layered`
 * · ESM: exports de cada entrada, tipos (tsc) y que un bundler descarte lo que no se importa
 * · página comprimida: el inflate propio devuelve lo mismo que zlib
 * · en un navegador real, para cada ejemplo: la página a medida y la comprimida dan el mismo DOM que el bundle completo
 *   al abrir y tras cada interacción (niveles, orientación, selección, traza, impacto, explorar, matriz, recorrido, vistas,
 *   datos en vivo). La comprimida, además, dentro de un iframe con sandbox, con una CSP como la de un artifact y sin
 *   DecompressionStream. ELK en un worker, con y sin permiso.
 * Sin PLAYWRIGHT/CHROMIUM (véase tools/audit-visual.mjs) la parte del navegador se omite y se dice. */
import fs from 'fs';
import os from 'os';
import path from 'path';
import vm from 'vm';
import zlib from 'zlib';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import { pathToFileURL } from 'url';
import { build } from 'esbuild';
import { MODULES, PROFILES, ELK, ROOT, VERSION, read, src, sourceHash, minName, needsELK } from './sources.mjs';
import { compiler } from './compile.mjs';
import { inflateRaw, pageRuntime } from './page-runtime.mjs';

const args = process.argv.slice(2), VALUED = new Set(['--shots', '--fuzz']);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const filters = args.filter((a, i) => !a.startsWith('--') && !VALUED.has(args[i - 1]));
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ ') + m); };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'graphx-dist-')), DIST = path.join(TMP, 'dist'), D = f => fs.readFileSync(path.join(DIST, f), 'utf8');
const kb = b => [Math.round(b.length / 102.4) / 10, Math.round(zlib.gzipSync(b, { level: 9 }).length / 102.4) / 10];
const budgets = JSON.parse(read('tools/budgets.json'));
const budget = (name, buf, max) => { const s = kb(buf); ok(s[0] <= max[0] && s[1] <= max[1], `${name}: ${s[0]} KB, ${s[1]} gzip (tope ${max[0]} y ${max[1]})`); };

console.log('compilar');
execFileSync(process.execPath, [src('tools/build-dist.mjs'), '--out', DIST, '--profile', 'docs=shapes,layouts,core,elk'], { stdio: ['ignore', 'ignore', 'inherit'] });
const man = JSON.parse(D('manifest.json'));
ok(man.version === VERSION && man.source === sourceHash() && D('SOURCE_HASH').trim() === man.source, 'manifest y SOURCE_HASH con la versión y la huella de las fuentes');
ok(Object.entries(man.files).every(([f, x]) => { const b = fs.readFileSync(path.join(DIST, f)); return b.length === x.bytes && crypto.createHash('sha256').update(b).digest('hex') === x.sha256; }), `${Object.keys(man.files).length} ficheros con su tamaño y su sha256`);
ok(['graphx.min.js', 'graphx.min.css', 'graphx.bundle.min.js', 'graphx.lite.min.js', 'graphx-shapes.min.js', 'graphx-layouts.min.js', 'graphx-tree.min.js', 'graphx-fx.min.js', 'graphx-mermaid.min.js', 'graphx-plantuml.min.js'].every(f => man.files[f]), 'están los ficheros de siempre');
ok(man.profiles.docs.modules.join() === 'elk,shapes,layouts,core' && fs.statSync(path.join(DIST, 'graphx.docs.min.js')).size < man.files['graphx.bundle.min.js'].bytes, '--profile crea un bundle a medida');
ok(/EPL-2\.0/.test(D(ELK.min).slice(0, 500)) && /Modificado/.test(D(ELK.min).slice(0, 500)) && /Kiel University/.test(D('graphx.bundle.min.js')), 'el aviso de ELK (EPL-2.0, modificado) va en los ficheros que lo llevan');
for (const [f, max] of Object.entries(budgets.files)) budget(f, fs.readFileSync(path.join(DIST, f)), max);

console.log('módulos sueltos');
{
  const w = { console, setTimeout, clearTimeout }; w.window = w; w.globalThis = w; vm.createContext(w);
  for (const m of MODULES) vm.runInContext(D(minName(m)), w);
  const miss = MODULES.flatMap(m => (m.api || [m.id]).filter(k => w.GraphX[k] == null).map(k => m.id + '.' + k));
  ok(!miss.length, 'cada módulo registra en GraphX lo que declara' + (miss.length ? ': falta ' + miss : ''));
  vm.runInContext(D(ELK.min), w);
  const get = Object.getOwnPropertyDescriptor(w, 'ELK');
  ok(get && !!get.get && typeof w.ELK === 'function' && w.ELK === w.ELK, 'window.ELK se evalúa al leerlo, y una vez');
  const own = function () { }; w.ELK = own; ok(w.ELK === own, 'window.ELK se puede sustituir');
}

console.log('ELK reducido');
{
  const c = await compiler(), slim = await c.elk({ raw: true });
  const load = code => { const module = { exports: {} }; new Function('module', 'exports', code)(module, module.exports); return new module.exports(); };
  const A = load(read(ELK.file)), B = load(slim.code);
  ok(slim.stats.classes[1] < slim.stats.classes[0], `quita ${slim.stats.classes[0] - slim.stats.classes[1]} clases y ${slim.stats.functions[0] - slim.stats.functions[1]} funciones (${kb(Buffer.from(read(ELK.file)))[0]} → ${kb(Buffer.from(slim.code))[0]} KB sin minificar)`);
  let seed = 7; const R = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, pick = a => a[Math.floor(R() * a.length)];
  const O = {
    'elk.direction': ['RIGHT', 'DOWN', 'LEFT', 'UP'], 'elk.hierarchyHandling': ['INCLUDE_CHILDREN', 'SEPARATE_CHILDREN'], 'elk.edgeRouting': ['ORTHOGONAL', 'POLYLINE', 'SPLINES'],
    'elk.layered.considerModelOrder.strategy': ['NONE', 'NODES_AND_EDGES', 'PREFER_EDGES', 'PREFER_NODES'], 'elk.partitioning.activate': ['true', 'false'],
    'elk.layered.layering.strategy': ['NETWORK_SIMPLEX', 'LONGEST_PATH', 'LONGEST_PATH_SOURCE', 'COFFMAN_GRAHAM', 'INTERACTIVE', 'STRETCH_WIDTH', 'MIN_WIDTH', 'BF_MODEL_ORDER', 'DF_MODEL_ORDER'],
    'elk.layered.cycleBreaking.strategy': ['GREEDY', 'DEPTH_FIRST', 'INTERACTIVE', 'MODEL_ORDER', 'GREEDY_MODEL_ORDER'], 'elk.layered.nodePlacement.strategy': ['SIMPLE', 'NETWORK_SIMPLEX', 'BRANDES_KOEPF', 'LINEAR_SEGMENTS'],
    'elk.layered.compaction.postCompaction.strategy': ['NONE', 'LEFT', 'EDGE_LENGTH'], 'elk.layered.wrapping.strategy': ['OFF', 'SINGLE_EDGE', 'MULTI_EDGE'], 'elk.layered.highDegreeNodes.treatment': ['true', 'false'],
    'elk.layered.unnecessaryBendpoints': ['true', 'false'], 'elk.separateConnectedComponents': ['true', 'false'], 'elk.layered.crossingMinimization.strategy': ['LAYER_SWEEP', 'INTERACTIVE', 'NONE'],
    'elk.edgeLabels.inline': ['true', 'false'], 'elk.json.edgeCoords': ['ROOT', 'PARENT'], 'elk.layered.mergeEdges': ['true', 'false'], 'elk.portConstraints': ['FREE', 'FIXED_SIDE']
  };
  let same = 0, errs = 0; const N = +opt('--fuzz', 400);
  for (let k = 0; k < N; k++) {
    let id = 0; const ids = [], opts = { 'elk.algorithm': 'layered' }; for (const o in O) if (R() < .4) opts[o] = pick(O[o]);
    const mk = d => {
      const n = { id: 'n' + id++, layoutOptions: {} }; ids.push(n.id);
      if (d < 3 && R() < .25) { n.children = Array.from({ length: 1 + Math.floor(R() * 4) }, () => mk(d + 1)); Object.assign(n.layoutOptions, { 'elk.padding': '[top=46,left=18,bottom=18,right=18]', 'elk.nodeSize.constraints': 'MINIMUM_SIZE', 'elk.nodeSize.minimum': '(120,60)' }); }
      else { n.width = 40 + R() * 200; n.height = 20 + R() * 90; }
      if (R() < .2) n.layoutOptions['elk.partitioning.partition'] = String(Math.floor(R() * 3));
      if (R() < .1) n.layoutOptions['elk.layered.layering.layerConstraint'] = 'FIRST';
      if (R() < .2) n.ports = [{ id: n.id + 'p', width: 1, height: 1 }];
      return n;
    };
    const g = { id: 'root', layoutOptions: opts, children: Array.from({ length: 2 + Math.floor(R() * 14) }, () => mk(0)), edges: [] };
    for (let i = 0, m = Math.floor(R() * ids.length * 1.8); i < m; i++) g.edges.push({ id: 'e' + i, sources: [pick(ids)], targets: [pick(ids)], labels: R() < .4 ? [{ text: 'l', width: 50, height: 20 }] : [] });
    const run = async e => { try { return JSON.stringify(await e.layout(JSON.parse(JSON.stringify(g)))); } catch (x) { return 'ERR ' + String(x.message || x).split('\n')[0]; } };
    const [a, b] = await Promise.all([run(A), run(B)]);
    if (a === b) same++; if (a.startsWith('ERR')) errs++;
  }
  ok(same === N, `${same} de ${N} grafos al azar con el mismo resultado que el original (${errs} los rechazan los dos, con el mismo error)`);
}

console.log('ESM');
{
  const pkg = path.join(TMP, 'node_modules', 'graphx'); fs.mkdirSync(pkg, { recursive: true });
  for (const f of ['package.json', 'types', 'react', 'graphx.css', 'graphx-visuals.css']) fs.cpSync(src(f), path.join(pkg, f), { recursive: true });
  fs.cpSync(DIST, path.join(pkg, 'dist'), { recursive: true });
  const exp = JSON.parse(read('package.json')).exports;
  for (const m of MODULES) {
    const e = exp['./' + m.id]; if (!e) { ok(false, `package.json no exporta graphx/${m.id}`); continue; }
    const f = path.join(TMP, `use-${m.id}.mjs`), names = m.api || [m.id];
    fs.writeFileSync(f, `import { ${names.join(', ')} } from 'graphx/${m.id}';\nif ([${names.join(', ')}].some(x => x == null)) throw new Error('vacío');\nif (!globalThis.GraphX) throw new Error('sin registro');`);
    let err = ''; try { execFileSync(process.execPath, [f], { stdio: 'pipe' }); } catch (x) { err = String(x.stderr).split('\n').find(l => /Error/.test(l)) || 'error'; }
    ok(!err, `graphx/${m.id}: ${names.join(', ')}${err && ' → ' + err}`);
  }
  /* qué módulos conserva el bundler, según su propio informe */
  const bundle = async code => {
    const r = await build({ stdin: { contents: code, resolveDir: TMP }, bundle: true, minify: true, format: 'esm', write: false, metafile: true, logLevel: 'silent' });
    const used = Object.entries(Object.values(r.metafile.outputs)[0].inputs).filter(([f, x]) => x.bytesInOutput > 500 && /esm\/mod\//.test(f)).map(([f]) => path.basename(f, '.mjs')).sort();
    return { code: Buffer.from(r.outputFiles[0].contents), used };
  };
  for (const [code, max] of Object.entries(budgets.esm)) {
    const b = await bundle(code + `;\nconsole.log(${/{ (\w+) }/.exec(code)[1]});`), want = /fromPlantUML/.test(code) ? ['plantuml'] : /fromMermaid/.test(code) ? ['mermaid'] : ['core', 'layouts', 'shapes'];
    ok(want.every(id => b.used.includes(id)) && !b.used.some(id => id !== want[0] && /^(mermaid|plantuml|tree|fx|panels|themes|icons|visuals|elk|packs|systems)$/.test(id)), `${code}: el bundler deja solo ${b.used.join(', ')}`);
    budget('  ' + code, b.code, max);
  }
  ok((await bundle(`import 'graphx/mermaid';`)).used.includes('mermaid') && (await bundle(`import 'graphx/fx';`)).used.includes('fx'), 'importar un módulo sin nombres lo conserva y lo registra');
  fs.writeFileSync(path.join(TMP, 'use.mts'), `import { mount, fromMermaid, tree, shapes, type GraphXSpec } from 'graphx';\nimport { fx } from 'graphx/fx';\nimport { loadELK } from 'graphx/elk';\nimport { visuals } from 'graphx/visuals';\nimport { fromPlantUML } from 'graphx/plantuml';\nimport * as engine from 'graphx/engine';\nimport { packs } from 'graphx/packs';\nimport { systems } from 'graphx/systems';\nconst spec: GraphXSpec = { nodes: [{ id: 'a', label: 'A', shape: 'decision' }], edges: [{ from: 'a', to: 'a' }], layout: { mode: 'grid' } };\nconst g = mount(document.body, spec, { lang: 'en' });\ng.ready.then(() => g.expandTo(2));\nconst n: number = fromMermaid('graph TD; a-->b').spec.nodes.length;\ntree.fromPaths(['a/b.ts']); shapes.has('x'); fx.resolve('vivid'); loadELK(); visuals.version; fromPlantUML('').type; engine.version;\nconst bay: GraphXSpec = { pack: { extends: 'systems' }, nodes: [{ id: 'a', label: 'A', kind: 'stock', confidence: 0.5, sources: ['x'], leverage: 3 }], edges: [{ from: 'a', to: 'a', polarity: '-', delay: true }], aggregates: [{ field: 'days' }] };\nconst names: string[] = packs.names.concat(systems.analyze(bay).traps.map(t => t.name)); packs.resolve('systems'); g.seeAs(null); g.systems?.show('lever:3');\n// @ts-expect-error: el modo no existe\nconst no: GraphXSpec = { nodes: [], layout: { mode: 'espiral' } };\nexport { n, no, names };\n`);
  fs.symlinkSync(src('node_modules/@types'), path.join(TMP, 'node_modules', '@types'));
  let ts = ''; try { execFileSync(process.execPath, [src('node_modules/typescript/bin/tsc'), '--noEmit', '--strict', '--module', 'nodenext', '--target', 'es2022', '--lib', 'es2022,dom', path.join(TMP, 'use.mts')], { cwd: TMP, encoding: 'utf8', stdio: 'pipe' }); } catch (x) { ts = x.stdout || x.message; }
  ok(!ts, 'los tipos compilan en modo estricto' + (ts && ':\n' + ts));
}

/* --- páginas --- */
console.log('páginas');
const sandbox = { console: { warn() { }, error() { }, log() { } } }; sandbox.globalThis = sandbox; vm.createContext(sandbox);
for (const m of MODULES) vm.runInContext(read(m.file), sandbox);
{
  const raw = Buffer.from(D('graphx.lite.min.js')), z = zlib.gzipSync(raw, { level: 9 }), stored = zlib.gzipSync(raw, { level: 0 }), tiny = zlib.gzipSync(Buffer.from('hola hola'), { level: 9 });
  ok([[z, raw], [stored, raw], [tiny, Buffer.from('hola hola')]].every(([g, r]) => Buffer.from(inflateRaw(new Uint8Array(g), 10)).equals(r)), 'el inflate propio devuelve lo mismo que zlib (dinámico, sin comprimir y fijo)');
  const X = s => needsELK(s, sandbox.GraphX);
  ok(X({ nodes: [] }) && X({ layout: { mode: 'nada' } }) && X({ graphTab: false }) && !X({ layout: { mode: 'gantt' } }) && !X({ axes: {} }) && !X({ graphTab: false, flows: [{}] }), 'ELK solo si el layout del spec lo usa');
}
const list = [];
(function walk(dir) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) { if (!/^(en|datos|gallery|visuals|explanations|insights)$/.test(d.name)) walk(p); } else if (/\.(json|mmd|puml)$/.test(d.name)) list.push(path.relative(ROOT, p));
  }
})(src('examples'));
const chosen = list.filter(f => !f.startsWith('examples/agent-flow') && !/atlas\.json$/.test(f) && (!filters.length || filters.some(x => f.includes(x)))).sort();
const specs = new Map(), slug = f => f.replace(/^examples\//, '').replace(/[\/.]/g, '-');
const shell = (rt, spec, csp = '') => `<!doctype html><html lang="es"><head><meta charset="utf-8">${csp}<title>x</title><style>body{margin:0}</style>${rt.head}</head><body>${rt.block(JSON.stringify(spec).replace(/</g, '\\u003c'), '')}${rt.tail}</body></html>`;
for (const f of chosen) {
  const text = read(f), G = sandbox.GraphX;
  specs.set(f, JSON.parse(JSON.stringify(/\.json$/.test(f) ? JSON.parse(text) : /\.puml$/.test(f) ? G.fromPlantUML(text, { lang: 'es' }).spec : G.fromMermaid(text, { lang: 'es' }).spec)));
}
/* las páginas se montan con el código recién compilado, no con el de dist/ */
const make = (f, o) => pageRuntime(specs.get(f), sandbox.GraphX, { ...o, dist: DIST });
for (const [f, max] of Object.entries(budgets.pages)) if (specs.has(f)) budget('página ' + f, Buffer.from(shell(await make(f, {}), specs.get(f))), max);

const PW = process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright';
const pw = args.includes('--no-browser') ? null : await import(PW).then(m => (m.chromium ? m : m.default)).catch(() => null);
if (!pw) console.log('  ⚠ sin Playwright: no se compara en un navegador (define PLAYWRIGHT y CHROMIUM)');
else {
  const browser = await pw.chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  /* el mismo guion en las tres páginas; devuelve el DOM del diagrama tras cada paso, con ids de instancia y tiempos fuera */
  const script = async () => {
    const el = document.querySelector('[data-gx]'); for (let i = 0; !el._gx && i < 400; i++) await new Promise(r => setTimeout(r, 10));
    if (!el._gx) return { error: 'no se montó' };
    const g = el._gx, out = {}, rest = ms => new Promise(r => setTimeout(r, ms));
    const uid = /gx\d+(?=\b|-|_)/g, snap = k => { out[k] = (el.className + el.outerHTML.replace(/<script[\s\S]*?<\/script>/g, '')).replace(uid, 'gx#')
      /* «Aspecto» solo sale en las páginas que llevan los temas, y una a medida los lleva si los usa */
      .replace('gx-msec gx-look" hidden=""', 'gx-msec gx-look"'); };
    const step = async (k, f) => { try { await f(); } catch (e) { out[k + '!'] = String(e.message); } await rest(180); snap(k); };
    await g.ready; await rest(250); snap('abrir');
    const ids = [...g.model.M ? g.model.M.keys() : []], id = (ids.length ? ids : JSON.parse(el.querySelector('.gx-spec')?.textContent || '{"nodes":[{}]}').nodes.map(n => n.id)).find(x => el.querySelector(`[data-id="${CSS.escape(String(x))}"]`)) || null;
    await step('niveles', () => g.expandTo(9)); await step('orientar', () => g.setDirection('down')); await step('volver', () => g.setDirection('right'));
    await step('plegar', () => g.expandTo(1));
    if (id) { await step('elegir', () => g.select(id)); await step('trazar', () => g.trace(id, 'down')); await step('impacto', () => g.blast(id)); await step('quitar', () => g.clearBlast()); await step('datos', () => g.setData({ nodes: { [id]: { heat: 3, progress: 40 } } }, { duration: 0 })); }
    /* un grupo sin relaciones propias no está en el modelo estructural: se explora desde una pieza */
    const piece = ids.find(x => { const n = g.model.M.get(x); return !n.children.length && !n.isLane; }) || id;
    await step('explorar', () => g.explore({ view: 'impact', source: piece })); await step('cerrar', () => g.closeInsights()); await step('matriz', () => g.showMatrix()); await step('sin matriz', () => g.closeMatrix());
    await step('paso', () => g.goStep(0)); const flow = [...el.querySelectorAll('[role=tab]')].length > 1; if (flow) { el.querySelectorAll('[role=tab]')[1].click(); await rest(200); snap('vista'); }
    out.modules = Object.keys(GraphX).sort().join(); out.elkEager = !!Object.getOwnPropertyDescriptor(window, 'ELK');
    return out;
  };
  const open = async (html, { init, sandboxed, block } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, reducedMotion: 'reduce' });
    /* hora fija: los gantt y las edades dibujan «hoy» */
    await ctx.clock.setFixedTime(new Date('2026-03-02T10:00:00Z'));
    const page = await ctx.newPage(), net = [], errs = [];
    page.on('request', r => { if (/^https?:/.test(r.url())) net.push(r.url()); }); page.on('pageerror', e => errs.push(e.message));
    if (init) await page.addInitScript(init);
    let file = path.join(TMP, `p${crypto.randomBytes(5).toString('hex')}.html`); fs.writeFileSync(file, html);
    if (sandboxed) { const inner = path.basename(file); file = file.replace('.html', '-host.html'); fs.writeFileSync(file, `<!doctype html><iframe sandbox="allow-scripts" src="${inner}" style="width:1280px;height:860px;border:0"></iframe>`); }
    await page.goto(pathToFileURL(file).href);
    const frame = sandboxed ? page.frames()[1] : page;
    return { page, frame, net, errs, close: () => ctx.close() };
  };
  const jobs = chosen.slice(), diffs = [], thrown = new Map(); let steps = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let f; (f = jobs.shift());) {
      const spec = specs.get(f), res = {};
      for (const [k, o] of [['bundle', { mode: 'bundle' }], ['medida', {}], ['comprimida', { compress: true }]]) {
        const p = await open(shell(await make(f, o), spec));
        try { res[k] = await p.frame.evaluate(script); } catch (e) { res[k] = { error: e.message.split('\n')[0] }; }
        if (p.net.length || p.errs.length) diffs.push(`${slug(f)} · ${k}: ${[...p.net.map(u => 'pide ' + u), ...p.errs].slice(0, 3).join(' · ')}`);
        if (opt('--shots')) { fs.mkdirSync(opt('--shots'), { recursive: true }); await p.page.screenshot({ path: path.join(opt('--shots'), `${slug(f)}.${k}.png`) }); }
        await p.close();
      }
      /* un paso que falla igual en las tres páginas no prueba nada: se dice */
      for (const s in res.bundle) if (s.endsWith('!')) thrown.set(s.slice(0, -1) + ': ' + res.bundle[s], (thrown.get(s.slice(0, -1) + ': ' + res.bundle[s]) || 0) + 1);
      for (const k of ['medida', 'comprimida']) for (const s of new Set([...Object.keys(res.bundle), ...Object.keys(res[k])])) {
        if (s === 'modules' || s === 'elkEager') continue; steps++;
        const a = res.bundle[s], b = res[k][s];
        if (a !== b || s === 'error') { let i = 0; while (a && b && a[i] === b[i]) i++; diffs.push(`${slug(f)} · ${k} · ${s}: ${a == null || b == null || s === 'error' ? `${String(a).slice(0, 80)} ≠ ${String(b).slice(0, 80)}` : `…${a.slice(Math.max(0, i - 60), i + 60)}… ≠ …${b.slice(Math.max(0, i - 60), i + 60)}…`}`); }
      }
    }
  }));
  for (const [m, n] of thrown) console.log(`    el bundle completo rechaza el paso en ${n} ejemplos · ${m}`);
  diffs.slice(0, 20).forEach(d => console.log('    ' + d));
  ok(!diffs.length, `${chosen.length} ejemplos: la página a medida y la comprimida dibujan lo mismo que el bundle completo (${steps} comparaciones), sin red ni errores`);

  /* entornos cerrados */
  const elkPage = chosen.find(f => needsELK(specs.get(f), sandbox.GraphX)), own = chosen.find(f => !needsELK(specs.get(f), sandbox.GraphX));
  const mounted = async p => p.frame.evaluate(async () => { const el = document.querySelector('[data-gx]'); for (let i = 0; !el._gx && i < 300; i++) await new Promise(r => setTimeout(r, 10)); if (!el._gx) return 0; await el._gx.ready; return el.querySelectorAll('.gx-node').length; }).catch(e => e.message);
  const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; worker-src blob:">`;
  for (const f of [elkPage, own].filter(Boolean)) for (const compress of [false, true]) {
    const label = `${slug(f)}${compress ? ' comprimida' : ''}`, page = async csp => shell(await make(f, { compress }), specs.get(f), csp);
    for (const [name, html, o] of [['iframe con sandbox', await page(), { sandboxed: true }], ['CSP sin red', await page(CSP), {}], ['CSP en iframe con sandbox', await page(CSP), { sandboxed: true }], ...(compress ? [['sin DecompressionStream', await page(), { init: () => { delete window.DecompressionStream; } }]] : [])]) {
      const p = await open(html, o), n = await mounted(p); ok(n > 0 && !p.net.length && !p.errs.length, `${label} · ${name}: ${n} piezas${p.errs.length ? ' · ' + p.errs[0] : ''}`); await p.close();
    }
  }
  /* el worker de ELK: mismas posiciones que en la página, y alternativa si la CSP no lo permite */
  if (elkPage) {
    const rt = await make(elkPage, {}), html = csp => shell({ ...rt, tail: `<script>window.GraphX={elkWorker:true}</script>` + rt.tail }, specs.get(elkPage), csp), pos = [];
    for (const [name, h] of [['en la página', shell(rt, specs.get(elkPage))], ['en un worker', html()], ['worker prohibido por la CSP', html(CSP.replace('worker-src blob:', "worker-src 'none'"))]]) {
      const p = await open(h), n = await mounted(p); await p.page.waitForTimeout(100);
      pos.push(await p.frame.evaluate(() => [...document.querySelectorAll('.gx-node')].map(e => e.dataset.id + e.getAttribute('transform')).join())); const workers = p.page.workers().length;
      ok(n > 0 && pos[pos.length - 1] === pos[0] && workers === (name === 'en un worker' ? 1 : 0), `ELK ${name}: mismas posiciones, ${workers} workers`); await p.close();
    }
  }
  /* un diagrama grande va solo al worker, en cada entorno en que se abre una página; `elkWorker: false` lo impide */
  {
    const N = 110, big = { title: 'Grande', nodes: Array.from({ length: N }, (_, i) => ({ id: 'n' + i, label: 'Pieza ' + i })), edges: Array.from({ length: N - 1 }, (_, i) => ({ from: 'n' + (i >> 1), to: 'n' + (i + 1) })) }, pos = [];
    const rt = await pageRuntime(big, sandbox.GraphX, { dist: DIST }), off = { ...rt, tail: `<script>window.GraphX={elkWorker:false}</script>` + rt.tail };
    for (const [name, h, o, inWorker] of [['con elkWorker: false', shell(off, big), {}, false], ['desde un fichero', shell(rt, big), {}, true], ['con CSP', shell(rt, big, CSP), {}, true], ['con CSP en iframe con sandbox', shell(rt, big, CSP), { sandboxed: true }, true], ['con el worker prohibido por la CSP', shell(rt, big, CSP.replace('worker-src blob:', "worker-src 'none'")), {}, false]]) {
      const p = await open(h, o), n = await mounted(p); await p.page.waitForTimeout(100);
      pos.push(await p.frame.evaluate(() => [...document.querySelectorAll('.gx-node')].map(e => e.dataset.id + e.getAttribute('transform')).join())); const workers = p.page.workers().length;
      ok(n === N && pos[pos.length - 1] === pos[0] && workers > 0 === inWorker && !p.errs.length, `${N} piezas ${name}: mismas posiciones, ${workers} workers`); await p.close();
    }
  }
  /* una aplicación de React que importa el paquete por sus exports */
  {
    for (const m of ['react', 'react-dom', 'scheduler', 'loose-envify', 'js-tokens']) if (fs.existsSync(src('node_modules/' + m))) fs.symlinkSync(fs.realpathSync(src('node_modules/' + m)), path.join(TMP, 'node_modules', m));
    for (const m of MODULES) fs.copyFileSync(src(m.file), path.join(TMP, 'node_modules/graphx', m.file));
    const app = `import { createElement as h } from 'react'; import { createRoot } from 'react-dom/client'; import { GraphX } from 'graphx/react'; import 'graphx/engine'; import { fromMermaid } from 'graphx/mermaid';
      createRoot(document.getElementById('r')).render(h(GraphX, { spec: { ...fromMermaid('gantt\\n section S\\n a :a, 2026-01-01, 3d\\n b :b, after a, 2d').spec }, height: 400 }));`;
    const js = (await build({ stdin: { contents: app, resolveDir: TMP }, bundle: true, minify: true, write: false, format: 'iife', define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'silent' })).outputFiles[0].text;
    const p = await open('<!doctype html><meta charset="utf-8"><div id="r"></div><script>' + js.replace(/<\/script/g, '<\\/script') + '</script>');
    await p.page.waitForSelector('.gx-node', { timeout: 5000 }).catch(() => {});
    const n = await p.page.evaluate(() => document.querySelectorAll('.gx-node').length);
    ok(n >= 2 && !p.errs.length && !p.net.length, `graphx/react con graphx/engine y graphx/mermaid: ${n} piezas${p.errs.length ? ' · ' + p.errs[0] : ''}`); await p.close();
  }
  await browser.close();
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log(bad ? `✗ ${bad} comprobaciones fallan` : '✓ distribuibles correctos');
process.exit(bad ? 1 : 0);
