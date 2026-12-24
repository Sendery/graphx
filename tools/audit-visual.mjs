#!/usr/bin/env node
/* Auditoría visual en un navegador real: abre cada ejemplo en varios tamaños, mide si se lee y guarda la captura.
 *
 *   node tools/audit-visual.mjs [filtro…] [--out <dir>] [--views desktop,laptop,embed,mobile] [--theme light|dark]
 *                               [--json <f>] [--baseline <f>] [--sheet] [--no-shots]
 *
 * Mide, con el diagrama tal como se abre:
 *   px       tamaño efectivo en pantalla del texto (percentil 10 y mediana de los <text> visibles)
 *   zoom     escala de la cámara
 *   ven      parte de las piezas que se ve entera sin mover nada; si no es todo, tiene que avisar («hay más»)
 *   out      piezas que quedan fuera del lienzo o cortadas por su borde
 *   covered  piezas tapadas por un elemento flotante (panel, leyenda, minimapa, recorrido, controles)
 *   overlap  piezas hermanas que se pisan
 *   clip     textos más anchos que la tarjeta que los contiene
 *   use      parte del lienzo que ocupa el diagrama
 *   bar      alto de la barra superior; hscroll: la página se desborda en horizontal
 * --baseline compara con un --json anterior y termina con error si algo empeora: piezas tapadas, solapes, textos
 * cortados, partes fuera sin aviso, o un texto que baja y se queda por debajo de 11 px (12 en un móvil).
 *
 * Necesita Playwright (`playwright` instalado o PLAYWRIGHT=/…/playwright/index.mjs) y, si su Chromium no está,
 * CHROMIUM=/ruta/al/ejecutable. */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const VALUED = new Set(['--out', '--views', '--theme', '--json', '--baseline']);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const flag = k => args.includes(k);
const filters = args.filter((a, i) => !a.startsWith('--') && !VALUED.has(args[i - 1]));
const VIEWS = {
  desktop: { width: 1440, height: 900 }, laptop: { width: 1180, height: 720 },
  embed: { width: 820, height: 560 }, mobile: { width: 390, height: 780, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }
};
const views = opt('--views', 'desktop,mobile').split(',');
const theme = opt('--theme', 'light');
const OUT = path.resolve(opt('--out', path.join(os.tmpdir(), 'graphx-audit')));
fs.mkdirSync(OUT, { recursive: true });

const list = [];
(function walk(dir) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) { if (!/^(en|datos|gallery|visuals|explanations|insights)$/.test(d.name)) walk(p); }
    else if (/\.(json|mmd|puml)$/.test(d.name)) list.push(path.relative(ROOT, p));
  }
})(path.join(ROOT, 'examples'));
const chosen = list.filter(f => !f.startsWith('examples/agent-flow') && (!filters.length || filters.some(x => f.includes(x)))).sort();

const { chromium } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright').then(m => m.chromium ? m : m.default);
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

const measure = () => {
  const host = document.querySelector('[data-gx]'), stage = host && host.querySelector('.gx-stage');
  if (!stage) return { error: 'sin lienzo' };
  const S = stage.getBoundingClientRect(), R = e => e.getBoundingClientRect(), seen = e => { const r = R(e), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > .05; };
  const hit = (a, b, m = 0) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > m && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > m;
  const svg = [...stage.querySelectorAll('svg')].filter(v => seen(v) && R(v).width > 200 && !v.closest('.gx-mini,.gx-panel,.gx-legend'))[0];
  if (!svg) return { error: 'sin svg' };
  const texts = [...svg.querySelectorAll('text')].filter(t => t.textContent.trim() && seen(t));
  const px = texts.map(t => { const m = t.getScreenCTM(); return parseFloat(getComputedStyle(t).fontSize) * Math.hypot(m.a, m.b); }).sort((a, b) => a - b);
  const q = p => px.length ? +px[Math.min(px.length - 1, Math.floor(px.length * p))].toFixed(1) : null;
  const nodes = [...svg.querySelectorAll('.gx-node')].filter(seen);
  const box = n => R(n.querySelector('.gx-card') || n);
  const boxes = nodes.map(n => ({ n, r: box(n) }));
  const bad = { out: [], covered: [], overlap: [], clip: [] };
  const label = n => (n.getAttribute('aria-label') || n.dataset.id || n.textContent || '').trim().slice(0, 40);
  const float = [...host.querySelectorAll('.gx-panel,.gx-legend.on,.gx-mini,.gx-heatkey,.gx-tour,.gx-seqctl,.gx-sticky,.gx-hint.on,.gx-timeline,.gx-tl,.gx-scale')].filter(seen).map(R);
  boxes.forEach(({ n, r }, i) => {
    if (r.left < S.left - 1 || r.right > S.right + 1 || r.top < S.top - 1 || r.bottom > S.bottom + 1) bad.out.push(label(n));
    else if (float.some(f => hit(f, r, 3))) bad.covered.push(label(n));
    for (let j = i + 1; j < boxes.length; j++) if (!n.contains(boxes[j].n) && !boxes[j].n.contains(n) && hit(r, boxes[j].r, 2)) bad.overlap.push(label(n) + ' × ' + label(boxes[j].n));
    const card = n.querySelector('rect.gx-card');
    if (card) n.querySelectorAll('text').forEach(t => { const a = R(t); if (seen(t) && (a.right > r.right + 2 || a.left < r.left - 2) && hit(a, r)) bad.clip.push(t.textContent.trim().slice(0, 40)); });
  });
  const inside = boxes.filter(({ r }) => r.left >= S.left - 1 && r.right <= S.right + 1 && r.top >= S.top - 1 && r.bottom <= S.bottom + 1 && !float.some(f => hit(f, r, 3))).length;
  const all = boxes.map(b => b.r); const u = all.length ? { l: Math.min(...all.map(r => r.left)), r: Math.max(...all.map(r => r.right)), t: Math.min(...all.map(r => r.top)), b: Math.max(...all.map(r => r.bottom)) } : null;
  const bar = host.querySelector('.gx-bar'), world = svg.querySelector('g[transform]'), m = world && world.getScreenCTM();
  return {
    nodes: nodes.length, seen: nodes.length ? +(inside / nodes.length).toFixed(2) : 0, more: !!host.querySelector('.gx-moreb:not([hidden])'), p10: q(.1), p50: q(.5), zoom: m ? +Math.hypot(m.a, m.b).toFixed(2) : null,
    out: bad.out.length, covered: bad.covered.length, overlap: bad.overlap.length, clip: bad.clip.length,
    use: u ? +(Math.max(0, Math.min(u.r, S.right) - Math.max(u.l, S.left)) * Math.max(0, Math.min(u.b, S.bottom) - Math.max(u.t, S.top)) / (S.width * S.height)).toFixed(2) : 0,
    stage: [Math.round(S.width), Math.round(S.height)], bar: bar ? Math.round(R(bar).height) : 0, hscroll: document.documentElement.scrollWidth > innerWidth + 1,
    detail: Object.fromEntries(Object.entries(bad).filter(([, v]) => v.length).map(([k, v]) => [k, v.slice(0, 6)]))
  };
};

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'graphx-audit-pages-'));
const results = {}, errors = [];
const slug = f => f.replace(/^examples\//, '').replace(/[\/.]/g, '-');
for (const f of chosen) execFileSync(process.execPath, ['graphx-build.mjs', f, '--mode', 'dev', '--out', path.join(TMP, slug(f) + '.html')], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
const jobs = chosen.flatMap(f => views.map(v => [f, v]));
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let job; (job = jobs.shift());) {
    const [f, v] = job, { width, height, ...rest } = VIEWS[v];
    const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: theme, reducedMotion: 'reduce', ...rest });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(`${slug(f)} · ${v}: ${e.message}`));
    try {
      await p.goto(pathToFileURL(path.join(TMP, slug(f) + '.html')).href);
      await p.evaluate(async t => { document.documentElement.dataset.theme = t; const g = document.querySelector('[data-gx]')._gx; if (g && g.ready) await g.ready; }, theme);
      await p.waitForTimeout(500);
      results[`${slug(f)} · ${v}`] = await p.evaluate(measure);
      if (!flag('--no-shots')) await p.screenshot({ path: path.join(OUT, `${slug(f)}.${v}.${theme}.png`) });
    } catch (e) { errors.push(`${slug(f)} · ${v}: ${e.message.split('\n')[0]}`); }
    await ctx.close();
  }
}));

/* texto que se lee sin esfuerzo: la referencia de cada tamaño */
const GOAL = k => (/ mobile$/.test(k) ? 12 : 11);
/* un fichero de datos que no monta ninguna pieza (un catálogo de bloques, un atlas) no es un diagrama: no cuenta */
Object.keys(results).forEach(k => { if (!results[k].error && !results[k].nodes) { delete results[k]; console.log(`· ${k}: sin piezas, no se mide`); } });
const keys = Object.keys(results).sort();
console.log('diagrama · vista'.padEnd(46) + ['piezas', 'px10', 'px50', 'zoom', 'ven', 'out', 'cover', 'solape', 'clip', 'uso', 'barra'].map(x => x.padStart(7)).join(''));
for (const k of keys) { const r = results[k]; console.log(k.padEnd(46) + (r.error ? '  ' + r.error : [r.nodes, r.p10, r.p50, r.zoom, r.seen, r.out, r.covered, r.overlap, r.clip, r.use, r.bar].map(x => String(x ?? '–').padStart(7)).join('') + (r.hscroll ? '  ↔' : ''))); }
for (const v of views) {
  const rs = keys.filter(k => k.endsWith(' · ' + v) && !results[k].error).map(k => results[k]), mid = f => rs.map(f).sort((a, b) => a - b)[rs.length >> 1];
  if (rs.length) console.log(`${v}: ${rs.length} diagramas · texto mediano ${mid(r => r.p50)} px · ${rs.filter(r => r.p50 < 9).length} por debajo de 9 px · ${rs.filter(r => r.seen === 1).length} se ven enteros · ${rs.filter(r => r.seen < 1 && r.out && !r.more).length} cortados sin avisar`);
}
errors.forEach(e => console.log('✗ ' + e));
if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(results, null, 1));

if (flag('--sheet')) for (const v of views) {
  const { width, height } = VIEWS[v], cols = v === 'mobile' ? 8 : 4, w = v === 'mobile' ? 230 : 460;
  const cells = chosen.map(f => `<figure><img src="${pathToFileURL(path.join(OUT, `${slug(f)}.${v}.${theme}.png`)).href}"><figcaption>${slug(f)} · ${results[`${slug(f)} · ${v}`]?.p50 ?? '–'} px</figcaption></figure>`);
  for (let i = 0, n = 1, per = v === 'mobile' ? 16 : 12; i < cells.length; i += per, n++) {
    const html = path.join(TMP, `sheet-${v}-${n}.html`);
    fs.writeFileSync(html, `<style>body{margin:12px;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:12px;font:13px system-ui;background:#888}figure{margin:0;background:#fff}img{width:100%;aspect-ratio:${width}/${height};display:block}figcaption{padding:4px 8px}</style>${cells.slice(i, i + per).join('')}`);
    const p = await browser.newPage({ viewport: { width: cols * (w + 12) + 12, height: 800 } });
    await p.goto(pathToFileURL(html).href); await p.screenshot({ path: path.join(OUT, `sheet-${v}-${theme}-${n}.png`), fullPage: true }); await p.close();
  }
}
await browser.close();
fs.rmSync(TMP, { recursive: true, force: true });

let worse = 0;
if (opt('--baseline')) {
  const base = JSON.parse(fs.readFileSync(opt('--baseline'), 'utf8'));
  for (const k of keys) {
    const a = base[k], b = results[k]; if (!a || a.error) continue;
    const w = [b.error && 'error', b.p50 < a.p50 * .93 && b.p50 < GOAL(k) && `texto ${a.p50}→${b.p50}px`, b.seen < 1 && b.out && !b.more && 'recorta sin avisar', ...['covered', 'overlap', 'clip'].map(m => b[m] > a[m] && `${m} ${a[m]}→${b[m]}`), b.hscroll && !a.hscroll && 'desborde'].filter(Boolean);
    if (w.length) { worse++; console.log(`✗ peor · ${k}: ${w.join(', ')}`); }
  }
  console.log(worse ? `✗ ${worse} vistas empeoran` : '✓ ninguna vista empeora');
}
process.exit(errors.length || worse ? 1 : 0);
