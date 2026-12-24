#!/usr/bin/env node
/* Compacta GraphX para incluirlo en artifacts, webs o bundlers.
 *   node tools/build-dist.mjs [--out <carpeta>] [--sourcemap] [--profile <nombre>=<módulo,módulo…>]…
 *
 * dist/graphx.bundle.min.js   UN solo fichero: ELK + motor + formas + conversores + efectos + estilos (se inyectan
 *                             solos) + montaje automático de todo [data-gx] al cargar la página
 * dist/graphx.lite.min.js     lo mismo SIN ELK: lo carga de jsDelivr la primera vez que un diagrama lo necesita
 * dist/graphx.core.min.js     solo motor, formas y layouts propios: sin efectos, árbol ni conversores
 * dist/graphx-elk.min.js      ELK reducido a `layered`, que no se evalúa hasta usarlo
 * dist/graphx.min.js, graphx.min.css, graphx-<módulo>.min.js   cada pieza suelta
 * dist/esm/*.mjs              los mismos módulos con exports de verdad, para un bundler (sus tipos, en types/)
 * dist/manifest.json          versión, huella de las fuentes, módulos de cada bundle y tamaño y sha256 de cada fichero
 *
 * --profile crea un bundle a medida, dist/graphx.<nombre>.min.js. Con `elk` en la lista lo lleva dentro:
 *   node tools/build-dist.mjs --profile docs=shapes,layouts,core,mermaid,elk
 * --sourcemap añade un .map por fichero (no se publican).
 * Las fuentes, los módulos y los perfiles están en tools/sources.mjs. */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import crypto from 'crypto';
import { MODULES, PROFILES, ELK, CSS, VERSION, ROOT, src, minName, byId, sourceHash, bootScript } from './sources.mjs';
import { compiler } from './compile.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const DIST = path.resolve(opt('--out', src('dist'))), sourcemap = args.includes('--sourcemap');
const t0 = Date.now();
const profiles = { ...PROFILES };
args.forEach((a, i) => {
  if (args[i - 1] !== '--profile') return;
  const [name, list = ''] = a.split('='), ids = list.split(',').filter(Boolean), bad = ids.filter(x => x !== 'elk' && !byId(x));
  if (!/^[a-z][a-z0-9-]*$/.test(name) || !ids.length || bad.length) { console.error(`✗ --profile ${a}: ${bad.length ? 'módulo desconocido ' + bad.join(', ') : 'usa <nombre>=<módulos>'} (hay: elk, ${MODULES.map(m => m.id).join(', ')})`); process.exit(2); }
  profiles[name] = { file: `graphx.${name}.min.js`, elk: ids.includes('elk'), modules: MODULES.filter(m => ids.includes(m.id)).map(m => m.id), about: 'a medida: ' + ids.join(', ') };
});

const c = await compiler({ sourcemap });
const out = new Map();   /* nombre → contenido */
const put = (name, r) => { out.set(name, r.map ? r.code + `//# sourceMappingURL=${path.basename(name)}.map\n` : r.code); if (r.map) out.set(name + '.map', r.map); };

const [elk, css, ...mods] = await Promise.all([c.elk(), c.css(CSS), ...MODULES.map(m => c.module(m.id))]);
const code = new Map(MODULES.map((m, i) => [m.id, mods[i].code]));
MODULES.forEach((m, i) => put(minName(m), mods[i]));
put(ELK.min, elk);
out.set('graphx.min.css', css + '\n');
for (const m of MODULES) if (m.css) out.set(path.basename(m.css, '.css') + '.min.css', await c.css(m.css) + '\n');

/* bundles */
for (const p of Object.values(profiles)) {
  const head = `/*! GraphX ${VERSION} · ${p.about}${p.elk ? ` · ELK ${ELK.version} (EPL-2.0, https://eclipse.dev/elk)` : ''} */\n`;
  out.set(p.file, head + (p.elk ? elk.code : '') + p.modules.map(id => code.get(id)).join('') + bootScript(css) + '\n');
}

/* ESM: `mod/` lleva el código y no se declara con efectos, así que un bundler descarta el que no se usa; la entrada
   de cada módulo (graphx/mermaid) sí los declara y registra su API en GraphX aunque se importe sin nombres */
const names = m => (m.api || [m.id]).concat(m.id === 'core' ? 'GraphX' : []);
const barrel = MODULES.filter(m => m.bundle !== false && m.barrel !== false), taken = barrel.flatMap(names), twice = taken.find((n, i) => taken.indexOf(n) !== i);
if (twice) { console.error(`✗ dos módulos exportan «${twice}»: cambia su \`api\` en tools/sources.mjs`); process.exit(1); }
for (const m of MODULES) {
  out.set(`esm/mod/${m.id}.mjs`, await c.esm(m.id));
  out.set(`esm/${m.id}.mjs`, `import { ${names(m).join(', ')} } from './mod/${m.id}.mjs';\nObject.assign(globalThis.GraphX, { ${names(m).filter(n => n !== 'GraphX').join(', ')} });\nexport { ${names(m).join(', ')} };\n`);
}
out.set('esm/index.mjs', barrel.map(m => `export { ${names(m).join(', ')} } from './mod/${m.id}.mjs';\n`).join(''));
out.set('esm/elk.mjs', elk.code + 'export const loadELK = () => Promise.resolve(globalThis.ELK);\n');

/* lo que se generó antes y ya no existe no se queda en dist/ (dist/agent-flow/ es de build-agent-flow.mjs) */
fs.mkdirSync(DIST, { recursive: true });
fs.rmSync(path.join(DIST, 'esm'), { recursive: true, force: true });
for (const f of fs.readdirSync(DIST)) if (/^graphx.*\.(js|css|map)$/.test(f) && !out.has(f)) fs.rmSync(path.join(DIST, f));
const files = {};
for (const [name, text] of out) {
  const f = path.join(DIST, name), b = Buffer.from(text);
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b);
  if (!name.endsWith('.map')) files[name] = { bytes: b.length, gzip: zlib.gzipSync(b, { level: 9 }).length, sha256: crypto.createHash('sha256').update(b).digest('hex') };
}
const hash = sourceHash();
fs.writeFileSync(path.join(DIST, 'SOURCE_HASH'), hash + '\n');
fs.writeFileSync(path.join(DIST, 'manifest.json'), JSON.stringify({
  version: VERSION, source: hash, esbuild: c.version,
  elk: { version: ELK.version, algorithms: ['layered'], license: 'EPL-2.0 OR GPL-3.0-or-later', modified: true },
  profiles: Object.fromEntries(Object.entries(profiles).map(([k, p]) => [k, { file: p.file, modules: (p.elk ? ['elk'] : []).concat(p.modules) }])), files
}, null, 2) + '\n');

const kb = n => (n / 1024).toFixed(0).padStart(6) + ' KB';
for (const [name, f] of Object.entries(files)) if (!name.startsWith('esm/')) console.log(`  ${name.padEnd(26)} ${kb(f.bytes)}  · gzip ${kb(f.gzip)}`);
console.log(`✓ ${path.relative(ROOT, DIST) || DIST} · GraphX ${VERSION} · ${Date.now() - t0} ms`);
