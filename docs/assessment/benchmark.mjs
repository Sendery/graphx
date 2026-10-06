// Diagnóstico del assessment: Node + jsdom, sin red, pintura ni animaciones.
// Ejecutar desde cualquier directorio: node docs/assessment/benchmark.mjs > resultados.json
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { JSDOM } from 'jsdom';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const sources = ['vendor/elk.bundled.js', 'graphx-shapes.js', 'graphx-layouts.js', 'graphx-tree.js', 'graphx.js'];
const sparse = n => ({ title: `DAG ${n}`, nodes: Array.from({ length: n }, (_, i) => ({ id: `n${i}`, label: `Servicio ${i}`, kind: 'service' })), edges: Array.from({ length: n - 1 }, (_, i) => ({ id: `e${i}`, from: `n${i}`, to: `n${i + 1}` })) });
const cyclic = n => { const s = sparse(n); for (let i = 9; i < n; i += 10) s.edges.push({ id: `back${i}`, from: `n${i}`, to: `n${i - 9}` }); return s; };
const wide = n => { const s = sparse(n); s.edges = []; for (let i = 0; i < n - 30; i++) for (const offset of [30, 31]) if (i + offset < n) s.edges.push({ id: `e${i}-${offset}`, from: `n${i}`, to: `n${i + offset}` }); return s; };

function environment() {
  const dom = new JSDOM('<!doctype html><div id="host"></div>', { runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = q => ({ matches: q.includes('reduced-motion'), media: q });
  w.HTMLCanvasElement.prototype.getContext = () => null;
  const errors = [];
  w.console.error = (...a) => errors.push(a.join(' '));
  for (const f of sources) w.eval(read(f));
  const NativeELK = w.ELK;
  const calls = [];
  w.ELK = class extends NativeELK {
    async layout(...a) { const t = performance.now(); try { return await super.layout(...a); } finally { calls.push(performance.now() - t); } }
  };
  return { dom, w, host: w.document.getElementById('host'), calls, errors };
}

const rows = [];
for (const [name, make] of [
  ['PR 73 nodos', () => JSON.parse(read('examples/pr-review-stack-202.json'))],
  ['DAG 100', () => sparse(100)], ['DAG 300', () => sparse(300)], ['DAG 1000', () => sparse(1000)],
  ['DAG ancho 300', () => wide(300)],
  ['Ciclos 300', () => cyclic(300)],
  ['Árbol 1000 ficheros', w => w.GraphX.tree.fromPaths(Array.from({ length: 1000 }, (_, i) => `src/mod${Math.floor(i / 20)}/file${i}.ts`), { root: 'repo' })]
]) {
  for (let run = 1; run <= 3; run++) {
    const { dom, w, host, calls, errors } = environment();
    const spec = make(w);
    let gx;
    try {
      for (const action of ['mount', 'expandAll', 'repeatExpandAll']) {
        const before = calls.length;
        let maxTimerDriftMs = 0, last = performance.now();
        const timer = setInterval(() => { const now = performance.now(); maxTimerDriftMs = Math.max(maxTimerDriftMs, now - last - 5); last = now; }, 5);
        const start = performance.now();
        if (action === 'mount') { gx = w.GraphX.mount(host, spec); await gx.ready; }
        else await gx.expandTo(gx.model.maxDepth + 1);
        const elapsedMs = performance.now() - start;
        await new Promise(r => setTimeout(r, 0));
        clearInterval(timer);
        const svgElementsImmediate = host.querySelectorAll('svg *').length;
        // fadeOut conserva elementos 200 ms incluso con reduced-motion; medir también el estado estable.
        await new Promise(r => setTimeout(r, 230));
        rows.push({ name, run, action, elapsedMs, elkCalls: calls.length - before, elkMs: calls.slice(before).reduce((a, b) => a + b, 0), maxTimerDriftMs, visible: gx.state.visible.size, svgElementsImmediate, svgElementsSettled: host.querySelectorAll('svg *').length, errors: [...errors] });
      }
    } finally { gx?.destroy(); dom.window.close(); }
  }
}

const probes = {};
{
  const { dom, w, host, errors } = environment();
  w.ELK = class { async layout() { throw new Error('assessment layout failure'); } };
  const gx = w.GraphX.mount(host, sparse(2));
  try { await gx.ready; probes.layoutFailureReady = 'resolved'; } catch { probes.layoutFailureReady = 'rejected'; }
  probes.layoutFailureConsoleErrors = errors.length;
  gx.destroy(); dom.window.close();
}
{
  const { dom, w, host } = environment();
  const gx = w.GraphX.mount(host, { graphTab: false, nodes: [{ id: 'a', label: 'A', files: [{ path: 'a.js', url: 'javascript:void(0)' }], details_html: '<img src="x" onerror="void(0)">' }, { id: 'b', label: 'B' }], flows: [{ id: 'f', title: 'F', participants: ['a', 'b'], messages: [{ id: 'm', from: 'a', to: 'b', label: 'Mensaje' }] }] });
  await gx.ready;
  gx.select('a');
  probes.rawHtmlEventAttributePreserved = !!host.querySelector('img[onerror]');
  probes.fileJavascriptHrefPreserved = !!host.querySelector('a[href^="javascript:"]');
  gx.showView('flow:f');
  host.querySelector('[data-sq="play"]').click();
  gx.destroy();
  probes.sequenceTimerPresentAfterDestroy = gx.state.seqPlay != null;
  dom.window.close();
}
console.log(JSON.stringify({ environment: { node: process.version, platform: process.platform, arch: process.arch, cpu: os.cpus()[0]?.model, reducedMotion: true, renderer: 'jsdom; no browser paint; estimated text widths; Node timers' }, rows, probes }, null, 2));
