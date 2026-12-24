#!/usr/bin/env node
/* Banco de rendimiento en un navegador real, reproducible y con salida JSON.
 *
 *   node tools/bench-browser.mjs [--only load,run] [--runs 5] [--filter texto] [--json salida.json]
 *                                [--compare anterior.json] [--dist carpeta] [--throttle 4] [--elk-worker]
 *
 * load · páginas autocontenidas abiertas desde file://, cada una en un contexto nuevo:
 *   bytes, script (evaluar los <script>), ready (de la navegación al primer dibujo), fcp, heap
 * run  · un `mount()` tras otro sobre el bundle completo, con grafos sintéticos de 100, 300 y 1.000 piezas
 *        (por carriles y contenedores, con aristas entre ellos) y los ejemplos grandes:
 *   mount    de mount() a `ready` en un documento caliente (ELK ya evaluado)
 *   expand   abrir todos los niveles · again  repetir lo mismo · dir  cambiar la orientación
 *   camera   duración mediana y p95 de cada fotograma mientras la rueda acerca, aleja y desplaza
 *   long     la tarea más larga del hilo principal durante montar y expandir
 *   dom, heap  elementos del SVG y memoria viva (tras recoger la basura) con el diagrama abierto
 *   pan, zoom, resize  ms del hilo principal por fotograma, con tres eventos en cada uno; …Lay, layouts del navegador
 *   leak     memoria que no se recupera después de `destroy()`
 * Tiempos en ms y memoria en KB; de cada medida se dan la mediana y todas las muestras.
 *
 * `--dist` mide otro dist/ (una versión anterior) y `--compare` enfrenta las medianas de dos salidas. `--throttle N`
 * frena la CPU N veces (un móvil). Necesita Playwright, como tools/audit-visual.mjs: PLAYWRIGHT y CHROMIUM.
 * Los números solo se comparan en el mismo equipo y sin otra carga. */
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import { execFileSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const only = opt('--only', 'load,run').split(','), RUNS = +opt('--runs', 5), filter = opt('--filter', ''), throttle = +opt('--throttle', 1);
const DIST = path.resolve(opt('--dist', path.join(ROOT, 'dist')));
const round = v => Math.round(v * 10) / 10;
const quant = (a, q) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? round(s[Math.min(s.length - 1, Math.floor(s.length * q))]) : null; };

/* --- casos --- */
/* grafo sintético y siempre igual: 4 carriles, contenedores de 10 piezas, cadena más saltos hacia delante */
export function synthetic(n) {
  let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const nodes = [], edges = [], L = 4, per = Math.ceil(n / L), kinds = ['service', 'module', 'datastore', 'queue', 'ui'];
  for (let i = 0; i < n; i++) {
    const lane = Math.min(L - 1, Math.floor(i / per)), box = `g${Math.floor(i / 10)}`;
    if (i % 10 === 0) nodes.push({ id: box, label: `Grupo ${i / 10}`, parent: `l${lane}`, summary: 'Contenedor' });
    nodes.push({ id: `n${i}`, label: `Pieza ${i}`, subtitle: `mod/${i % 7}`, kind: kinds[i % 5], parent: box, summary: 'Pieza sintética' });
    if (i) edges.push({ id: `e${i}`, from: `n${i - 1}`, to: `n${i}`, label: i % 6 ? undefined : 'usa' });
    if (i % 3 === 0 && i + 12 < n) edges.push({ id: `s${i}`, from: `n${i}`, to: `n${i + 2 + Math.floor(rnd() * 10)}` });
  }
  return { title: `Sintético ${n}`, summary: 'Banco', lanes: Array.from({ length: L }, (_, i) => ({ id: `l${i}`, label: `Carril ${i}`, summary: 'Carril' })), nodes, edges, initialDepth: 1 };
}
const ex = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', f), 'utf8'));
const cases = [
  ['sintetico-100', () => synthetic(100)], ['sintetico-300', () => synthetic(300)], ['sintetico-1000', () => synthetic(1000)],
  ['pr-review', () => ex('pr-review-stack-202.json')], ['pr-radar', () => ex('warehouses-pr-radar.json')],
  ['plataforma-viva', () => ex('fx/plataforma-viva.json')], ['tienda', () => ex('systems/tienda.json')], ['software', () => ex('fx/software.json')]
].filter(([n]) => n.includes(filter));
/* página, ejemplo y opciones del ensamblador */
const pages = [
  ['onboarding', 'examples/onboarding-proceso.json', []], ['pr-review', 'examples/pr-review-stack-202.json', []],
  ['gantt', 'examples/mermaid/gantt.mmd', []], ['secuencia', 'examples/mermaid/sequence.mmd', []], ['compra', 'examples/fx/compra.json', []]
].filter(([n]) => n.includes(filter));
const MODES = opt('--modes', 'full').split(',');

const { chromium } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright').then(m => m.chromium ? m : m.default);
const browser = await chromium.launch(Object.assign({ args: ['--enable-precise-memory-info', '--js-flags=--expose-gc'] }, process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'graphx-bench-'));
const git = (...a) => { try { return execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (_) { return null; } };
const out = { when: new Date().toISOString(), commit: git('rev-parse', '--short', 'HEAD'), dirty: !!git('status', '--porcelain'), browser: browser.version(), cpu: os.cpus()[0].model, load: os.loadavg().map(round), runs: RUNS, throttle, load_pages: {}, run: {} };

async function newPage() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  return { ctx, page, cdp };
}
const collect = (acc, s) => { for (const k in s) (acc[k] = acc[k] || []).push(s[k]); };
const summary = acc => { const r = {}; for (const k in acc) r[k] = quant(acc[k], .5); r.samples = acc; return r; };

/* --- páginas autocontenidas --- */
if (only.includes('load')) for (const [name, src, extra] of pages) for (const m of MODES) {
  const [mode, compress] = m.split('+'), file = path.join(TMP, `${name}-${m}.html`);
  if (opt('--dist')) { /* un dist/ anterior: el mismo cascarón con su bundle entero */
    const base = path.join(TMP, 'frag.html');
    execFileSync(process.execPath, ['graphx-build.mjs', src, '--fragment', '--out', base], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
    fs.writeFileSync(file, `<!doctype html><meta charset="utf-8">${fs.readFileSync(base, 'utf8')}<script>${fs.readFileSync(path.join(DIST, 'graphx.bundle.min.js'), 'utf8')}</script>`);
  } else execFileSync(process.execPath, ['graphx-build.mjs', src, '--mode', mode, ...(compress ? ['--compress'] : []), ...extra, '--out', file], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  const bytes = fs.readFileSync(file), acc = {};
  for (let i = -1; i < RUNS; i++) {
    const { ctx, page, cdp } = await newPage();
    await cdp.send('Performance.enable');
    await page.goto(pathToFileURL(file).href);
    const r = await page.evaluate(async () => {
      const el = document.querySelector('[data-gx]');
      while (!el._gx) await new Promise(f => setTimeout(f, 1));
      await el._gx.ready; const ready = performance.now();
      await new Promise(f => requestAnimationFrame(() => setTimeout(f, 0)));
      const fcp = performance.getEntriesByName('first-contentful-paint')[0];
      return { ready, dcl: performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd, fcp: fcp ? fcp.startTime : NaN };
    });
    const met = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
    if (i >= 0) collect(acc, { ready: round(r.ready), dcl: round(r.dcl), fcp: round(r.fcp), script: round(met.ScriptDuration * 1000), heap: Math.round(met.JSHeapUsedSize / 1024) });
    await ctx.close();
  }
  out.load_pages[MODES.length > 1 || m !== 'full' ? `${name} · ${m}` : name] = Object.assign({ kb: Math.round(bytes.length / 1024), gzip: Math.round(zlib.gzipSync(bytes, { level: 9 }).length / 1024) }, summary(acc));
}

/* --- ejecución --- */
if (only.includes('run')) {
  const harness = path.join(TMP, 'run.html');
  fs.writeFileSync(harness, `<!doctype html><meta charset="utf-8"><body style="margin:0"><div id="h" class="gx-host"></div><script>${fs.readFileSync(path.join(DIST, 'graphx.bundle.min.js'), 'utf8')}</script>`);
  for (const [name, make] of cases) {
    const spec = make(), acc = {}, frames = [];
    const { ctx, page, cdp } = await newPage();
    await cdp.send('Performance.enable');
    await page.goto(pathToFileURL(harness).href);
    if (args.includes('--elk-worker')) await page.evaluate(() => { GraphX.elkWorker = true; });
    await page.evaluate(() => {
      window.longs = []; new PerformanceObserver(l => l.getEntries().forEach(e => longs.push(e.duration))).observe({ entryTypes: ['longtask'] });
      window.rest = ms => new Promise(f => setTimeout(f, ms));
      window.live = async () => { for (let i = 0; i < 3; i++) { gc(); await rest(20); } return performance.memory.usedJSHeapSize / 1024; };
      /* calentar: ELK evaluado y el texto medido */
      const g = GraphX.mount(document.getElementById('h'), { nodes: [{ id: 'a', label: 'a', summary: 'a' }, { id: 'b', label: 'b', summary: 'b' }], edges: [{ id: 'e', from: 'a', to: 'b' }] }); return g.ready.then(() => g.destroy());
    });
    for (let i = -1; i < RUNS; i++) {
      const s = await page.evaluate(async spec => {
        const host = document.getElementById('h'), base = await live(), t = () => performance.now(), r = {};
        longs.length = 0;
        const at = async f => { const a = t(); await f(); return t() - a; };
        let g; r.mount = await at(() => { g = GraphX.mount(host, spec, { height: 860 }); return g.ready; }); await rest(60);
        r.expand = await at(() => g.expandTo(9)); await rest(60);
        r.again = await at(() => g.expandTo(9)); await rest(60);
        r.long = Math.max(0, ...longs);
        r.dir = await at(() => g.setDirection('down')); await rest(60);
        await g.setDirection('right'); await rest(120);
        r.dom = host.querySelectorAll('svg *').length;
        r.heap = await live() - base;
        window.g = g;
        window.ticks = []; let last = t(); (function tick() { const n = t(); ticks.push(n - last); last = n; window.raf = requestAnimationFrame(tick); })();
        return r;
      }, spec);
      /* cuánto trabaja el hilo principal por fotograma al desplazar, ampliar y redimensionar, con tres eventos por
         fotograma como un panel táctil. La cámara puede ir a 60 fps y aun así comerse el margen */
      const busy = async act => {
        const m = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value])), a = await m();
        const n = await page.evaluate(async act => {
          const st = document.querySelector('.gx-stage'), q = st.getBoundingClientRect(), host = document.getElementById('h'), N = 30, W = 1440;
          /* sin haber entrado en el diagrama, la rueda es de la página */
          window.g.state.engaged = true;
          for (let i = 0; i < N; i++) {
            await new Promise(requestAnimationFrame);
            if (act === 'resize') host.style.width = W - 6 * (i < N / 2 ? i : N - i) + 'px';
            else for (let k = 0; k < 3; k++) st.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: q.left + 700, clientY: q.top + 400, ctrlKey: act === 'zoom', shiftKey: act === 'pan', deltaX: act === 'pan' ? (i < N / 2 ? 14 : -14) : 0, deltaY: act === 'zoom' ? (i < N / 2 ? -4 : 4) : 0 }));
          }
          await new Promise(requestAnimationFrame); await rest(act === 'resize' ? 250 : 0); host.style.width = ''; return N;
        }, act);
        const b = await m(); return { ms: (b.TaskDuration - a.TaskDuration) * 1000 / n, layouts: (b.LayoutCount - a.LayoutCount) / n };
      };
      for (const act of ['pan', 'zoom', 'resize']) { const x = await busy(act); s[act] = x.ms; s[act + 'Lay'] = x.layouts; }
      await page.evaluate(() => { ticks.length = 0; });
      /* la cámara, con el ratón de verdad: acercar, arrastrar y alejar */
      const zoom = async dy => { await page.mouse.move(720, 700); await page.keyboard.down('Control'); for (let k = 0; k < 20; k++) await page.mouse.wheel(0, dy); await page.keyboard.up('Control'); };
      await zoom(-12);
      await page.mouse.down(); for (let k = 1; k <= 30; k++) await page.mouse.move(720 - k * 8, 700 - k * 5); await page.mouse.up();
      await zoom(12);
      Object.assign(s, await page.evaluate(async () => {
        cancelAnimationFrame(raf); const f = ticks.slice(1).sort((a, b) => a - b); g.destroy(); window.g = null; const base = await live();
        return { camera: f[Math.floor(f.length / 2)], camera95: f[Math.floor(f.length * .95)], after: base };
      }));
      if (i >= 0) collect(acc, Object.fromEntries(Object.entries(s).map(([k, v]) => [k, round(v)])));
    }
    const r = summary(acc); r.leak = round((acc.after[acc.after.length - 1] - acc.after[0]) / Math.max(1, RUNS - 1)); delete r.after;
    out.run[name] = Object.assign({ nodes: spec.nodes.length, edges: spec.edges.length }, r);
    await ctx.close();
  }
}
await browser.close();
fs.rmSync(TMP, { recursive: true, force: true });

const table = (title, rows, cols) => { if (!Object.keys(rows).length) return; console.log(title.padEnd(30) + cols.map(c => c.padStart(9)).join('')); for (const [k, r] of Object.entries(rows)) console.log(k.padEnd(30) + cols.map(c => String(r[c] ?? '–').padStart(9)).join('')); };
table('página', out.load_pages, ['kb', 'gzip', 'script', 'fcp', 'ready', 'heap']);
table('diagrama', out.run, ['nodes', 'edges', 'mount', 'expand', 'again', 'dir', 'long', 'camera', 'camera95', 'pan', 'panLay', 'zoom', 'zoomLay', 'resize', 'resizeLay', 'dom', 'heap', 'leak']);
if (opt('--compare')) {
  const was = JSON.parse(fs.readFileSync(opt('--compare'), 'utf8'));
  for (const part of ['load_pages', 'run']) for (const [k, r] of Object.entries(out[part])) {
    const b = (was[part] || {})[k]; if (!b) continue;
    console.log(`Δ ${k}: ` + Object.keys(r).filter(c => typeof r[c] === 'number' && b[c] && !['nodes', 'edges', 'leak'].includes(c)).map(c => `${c} ${b[c]}→${r[c]} (${r[c] >= b[c] ? '+' : ''}${Math.round((r[c] / b[c] - 1) * 100)} %)`).join(' · '));
  }
}
if (opt('--json')) { fs.writeFileSync(opt('--json'), JSON.stringify(out, null, 1)); console.log('→ ' + opt('--json')); }
