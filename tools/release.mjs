#!/usr/bin/env node
/* Los distribuibles de una versión, clasificados, en release/<tag>/ (git lo ignora), listos para subir a una
 * release de GitHub con su SHA256SUMS.txt y sus notas.
 *   node tools/release.mjs [--tag v2.0.0]        (sin --tag: v<versión de package.json>)
 *
 *   navegador · todo en uno   graphx-<v>.bundle.min.js      ELK + motor + formas + Mermaid + efectos + estilos
 *   navegador · ligero        graphx-<v>.lite.min.js        lo mismo sin ELK (lo carga de jsDelivr)
 *   estudio de iconos       graphx-<v>-studio.html       demo interactiva sin conexión
 *   explorador de iconos    graphx-<v>-icons.html        la biblioteca entera, para buscar y copiar
 *   Agent Flow               graphx-<v>-agent-flow.zip     módulo React y visor offline
 *   por módulos               graphx-<v>-modules.zip        cada pieza minificada suelta, con sus estilos
 *   kit                       graphx-<v>-kit.zip            fuentes, dist/, react/, ELK y el ensamblador
 *   Excalidraw                graphx-<v>-excalidraw.zip     las bibliotecas de piezas editables y sus escenas de ejemplo
 *   Claude Code               graphx-claude-<v del mod>.zip la skill graphx, el mod graphx-mod montado (con su bundle y
 *                                                           jsdom) y el instalador: se descomprime y `node install.mjs`
 *
 * dist/ tiene que corresponder a las fuentes (`node tools/build-dist.mjs`); el mod se monta con mod/build.mjs.
 * Necesita `zip` en el PATH. */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { MODULES, SOURCE_FILES, PROFILES, ELK, CSS, distFresh, minName } from './sources.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const r = (...p) => path.join(ROOT, ...p);
const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const VERSION = JSON.parse(fs.readFileSync(r('package.json'), 'utf8')).version;
const MOD_VERSION = JSON.parse(fs.readFileSync(r('mod', 'graphx-mod', '.claude-plugin', 'plugin.json'), 'utf8')).version;
const TAG = opt('--tag') ?? `v${VERSION}`;
const V = TAG.replace(/^v/, '');
if (!V.startsWith(VERSION)) { console.error(`✗ la etiqueta ${TAG} no es de la versión ${VERSION} de package.json`); process.exit(1); }
const pre = V.slice(VERSION.length);
const MV = MOD_VERSION + pre;

/* dist/ al día: la misma huella que comprueba graphx-build.mjs */
if (!distFresh()) { console.error('✗ dist/ no corresponde a las fuentes: ejecuta `node tools/build-dist.mjs`'); process.exit(1); }

execFileSync(process.execPath, [r('tools', 'build-agent-flow.mjs')], { stdio: 'inherit' });

const OUT = r('release', TAG);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const STAGE = fs.mkdtempSync(path.join(OUT, '.stage-'));
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.cpSync(from, to, { recursive: true }); };
const zip = (name, dir) => execFileSync('zip', ['-qr', '-X', path.join(OUT, name), path.basename(dir)], { cwd: path.dirname(dir) });

const agentFlowName = 'graphx-' + V + '-agent-flow';
const agentFlow = path.join(STAGE, agentFlowName);
copy(r('dist', 'agent-flow'), agentFlow);
copy(r('docs', 'agent-flow.md'), path.join(agentFlow, 'README.md'));
zip(agentFlowName + '.zip', agentFlow);

/* navegador */
fs.copyFileSync(r('dist', 'graphx.bundle.min.js'), path.join(OUT, `graphx-${V}.bundle.min.js`));
fs.copyFileSync(r('dist', 'graphx.lite.min.js'), path.join(OUT, `graphx-${V}.lite.min.js`));

/* por módulos */
const mods = path.join(STAGE, `graphx-${V}-modules`);
const minCSS = f => path.basename(f, '.css') + '.min.css';
for (const f of [CSS, ...MODULES.map(m => m.css).filter(Boolean)].map(minCSS).concat(MODULES.map(minName), ELK.min, PROFILES.core.file)) copy(r('dist', f), path.join(mods, f));
copy(r('dist', 'esm'), path.join(mods, 'esm'));
copy(r('types'), path.join(mods, 'types'));
copy(r('react', 'index.d.ts'), path.join(mods, 'react', 'index.d.ts'));
fs.writeFileSync(path.join(mods, 'LEEME.txt'), `GraphX ${V} por módulos, minificados.

Con <script>: graphx.min.css · graphx-elk · ${MODULES.filter(m => m.bundle !== false).map(m => minName(m).replace('.min.js', '')).join(' · ')},
y después GraphX.mountAll(document).
Solo hacen falta las piezas que se usen: el motor necesita las formas y los layouts; paneles de datos, Mermaid, PlantUML, árboles,
efectos y temas son opcionales. graphx-icons (la biblioteca de iconos) no va en los bundles: se carga después del motor. Sin graphx-elk, ELK se carga de jsDelivr cuando un grafo lo necesita.
Con un bundler: esm/ (import { mount } from './esm/core.mjs'), con sus tipos en types/.
ELK (EPL-2.0) va modificado, solo con el algoritmo «layered»: la fuente original y la modificación están en el kit.
Para un solo fichero, graphx-${V}.bundle.min.js (con ELK) o graphx-${V}.lite.min.js (ELK bajo demanda).
`);
zip(`graphx-${V}-modules.zip`, mods);

/* kit: fuentes, dist, react, ELK y el ensamblador */
const kit = path.join(STAGE, `graphx-${V}-kit`);
for (const f of [...SOURCE_FILES, 'graphx-build.mjs', 'package.json', 'package-lock.json', 'README.md', 'README.es.md']) copy(r(f), path.join(kit, f));
copy(r('vendor'), path.join(kit, 'vendor'));
copy(r('types'), path.join(kit, 'types'));
copy(r('react'), path.join(kit, 'react'));
copy(r('agent-flow'), path.join(kit, 'agent-flow'));
copy(r('docs', 'agent-flow.md'), path.join(kit, 'docs', 'agent-flow.md'));
copy(r('examples', 'agent-flow.json'), path.join(kit, 'examples', 'agent-flow.json'));
for (const f of ['agent-flow-document.mjs', 'build-agent-flow.mjs', 'build-dist.mjs', 'sources.mjs', 'compile.mjs', 'elk-slim.mjs', 'page-runtime.mjs', 'check-panels.mjs']) {
  copy(r('tools', f), path.join(kit, 'tools', f));
}
for (const f of fs.readdirSync(r('dist'))) copy(r('dist', f), path.join(kit, 'dist', f));
/* El estudio se construye con el kit recién empaquetado para verificar que funciona sin el repositorio. */
for (const f of ['arquitectura.json', 'red.json', 'acabados.json', 'compra.json', 'iconos.mjs', 'iconos.tpl.html']) {
  copy(r('examples', 'fx', f), path.join(kit, 'examples', 'fx', f));
}
execFileSync(process.execPath, ['examples/fx/iconos.mjs'], { cwd: kit, stdio: 'inherit' });
/* el explorador de iconos, en un solo fichero sin conexión */
execFileSync(process.execPath, [r('examples', 'icons', 'explorador.mjs'), path.join(OUT, `graphx-${V}-icons.html`)], { stdio: ['ignore', 'ignore', 'inherit'] });
fs.renameSync(path.join(kit, 'examples', 'arquitectura.html'), path.join(OUT, `graphx-${V}-studio.html`));
zip(`graphx-${V}-kit.zip`, kit);

/* Excalidraw: las bibliotecas y las escenas, tal como están versionadas */
const excal = path.join(STAGE, `graphx-${V}-excalidraw`);
copy(r('excalidraw'), excal);
zip(`graphx-${V}-excalidraw.zip`, excal);

/* Claude Code: la skill, el mod montado y el instalador, listos para `node install.mjs` (sin npm ni compilar) */
const cc = path.join(STAGE, `graphx-claude-${MV}`);
execFileSync(process.execPath, [r('mod', 'build.mjs'), '--to', path.join(cc, 'mod', 'graphx-mod')], { stdio: ['ignore', 'ignore', 'inherit'] });
fs.rmSync(path.join(cc, 'mod', 'graphx-mod', 'tests'), { recursive: true, force: true });
copy(r('skills', 'graphx'), path.join(cc, 'skills', 'graphx'));
copy(r('install.mjs'), path.join(cc, 'install.mjs'));
fs.writeFileSync(path.join(cc, 'README.md'), `# GraphX ${MV} para Claude Code · for Claude Code

\`\`\`bash
node install.mjs          # casillas · checkboxes: skill, mod (terminal), mod (desktop app)
node install.mjs --all    # todo sin preguntar · everything, no questions
node install.mjs --help
\`\`\`

Necesita / needs \`node\` ≥ 18. Opcional / optional: \`rsvg-convert\` (librsvg) para la imagen del motor / for the
engine image. Se instala en / installs into \`~/.claude/skills\` (o / or \`$CLAUDE_CONFIG_DIR\`); abre una sesión nueva
de Claude Code / open a new Claude Code session:

| | |
|---|---|
| \`/graphx help\` | la skill: diagramas en lenguaje normal · the skill: diagrams in plain language |
| \`/graphx-mod help\` | el mod: el lienzo, el navegador, sus comandos y teclas · the mod: the canvas, the browser, its commands and keys |

\`node install.mjs --uninstall --all\` lo quita / removes it. GraphX ${V}: https://github.com/Sendery/graphx
`);
zip(`graphx-claude-${MV}.zip`, cc);

fs.rmSync(STAGE, { recursive: true, force: true });
const files = fs.readdirSync(OUT).filter(f => !f.startsWith('.')).sort();
fs.writeFileSync(path.join(OUT, 'SHA256SUMS.txt'), files.map(f => `${crypto.createHash('sha256').update(fs.readFileSync(path.join(OUT, f))).digest('hex')}  ${f}`).join('\n') + '\n');
const size = f => { const n = fs.statSync(path.join(OUT, f)).size; return n > 1 << 20 ? (n / (1 << 20)).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB'; };
for (const f of [...files, 'SHA256SUMS.txt']) console.log(`  ${f.padEnd(36)} ${size(f).padStart(8)}`);
console.log(`✓ ${TAG} en ${path.relative(ROOT, OUT)}/`);
