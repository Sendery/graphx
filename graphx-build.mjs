#!/usr/bin/env node
/* Ensamblador de GraphX: valida el JSON, lo enriquece con las stats de git y emite
 * una página autocontenida (motor + ELK + estilos + datos) o un fragmento para la
 * plantilla de revisión.
 *
 *   node graphx-build.mjs <graph.json> [--out page.html] [--git <repo> --base <ref> --head <ref>]
 *                                      [--fragment] [--height 640] [--strict]
 *
 * --git     rellena additions/deletions de cada fichero con `git diff --numstat` y el
 *           enlace al diff de la PR (`links.pr`) si el JSON no los trae.
 * --fragment emite solo el bloque `[data-gx]`, sin motor: la plantilla lo inyecta una vez.
 * --strict  convierte los avisos en error.
 * --check   solo valida (lo usa el ensamblador de la plantilla).
 * --mode full|lite|bundle|dev  full (defecto) solo los módulos que usa este diagrama, sin red · lite igual, con ELK desde
 *           jsDelivr · bundle el bundle completo · dev fuentes. tools/page-runtime.mjs explica cada uno.
 * --with mermaid,tree  añade módulos a la página (para llamar a su API desde ella)
 * --compress  estilos, datos y código en gzip dentro de la página: menos de la mitad del peso, a cambio de no ser legible
 * --json-out <f> guarda el JSON ya enriquecido (stats y enlaces) para inlinearlo en otra página.
 *
 * La entrada también puede ser Mermaid: un `.mmd`/`.mermaid`, o un `.md` del que se toma el bloque
 * ```mermaid número --block N (el primero por defecto). graphx-mermaid.js lo traduce al JSON y el
 * resto del camino es el mismo. --lang en|es fija el idioma de los textos generados.               */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { checkPanel } from './tools/check-panels.mjs';
import { agentFlowHtml, validateAgentFlowDocument } from './tools/agent-flow-document.mjs';
import { MODULES, byId, source } from './tools/sources.mjs';
import { pageRuntime, MODES } from './tools/page-runtime.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const flag = k => args.includes(k);
/* el fichero de entrada es el primer argumento que no es valor de una opción */
const VALUED = new Set(['--out', '--title', '--height', '--json-out', '--mode', '--git', '--base', '--head', '--block', '--lang', '--theme', '--with']);
const src = args.find((a, i) => !a.startsWith('--') && !VALUED.has(args[i - 1]));
const SRC_RE = /\.(json|mmd|mermaid|md|markdown|puml|plantuml|pu|iuml)$/i;
if (!src || !SRC_RE.test(src)) { console.error('uso: graphx-build.mjs <graph.json | diagrama.mmd | diagrama.puml | doc.md> [--out x.html] [--git <repo> --base <ref>] [--theme nombre] [--fragment]'); process.exit(2); }

const input = /\.json$/i.test(src) ? JSON.parse(fs.readFileSync(src, 'utf8')) : null;
if (input && Object.prototype.hasOwnProperty.call(input, 'agentFlow')) {
  try {
    validateAgentFlowDocument(input);
    if (opt('--json-out')) fs.writeFileSync(opt('--json-out'), JSON.stringify(input, null, 2));
    if (flag('--check')) console.log('✓ Agent Flow válido');
    else {
      const dest = opt('--out', src.replace(SRC_RE, flag('--fragment') ? '.fragment.html' : '.html'));
      fs.writeFileSync(dest, agentFlowHtml(input, path.join(HERE, 'dist', 'agent-flow'),
        { title: opt('--title'), height: opt('--height'), fragment: flag('--fragment') }));
      console.log('✓ ' + dest + ' · Agent Flow');
    }
  } catch (error) {
    console.error('✗ Agent Flow: ' + error.message);
    process.exit(1);
  }
  process.exit(0);
}

const sandbox = { console: { warn() {}, error() {}, log() {} } };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const m of MODULES) vm.runInContext(source(m), sandbox);
const ICONS = sandbox.GraphX.iconLib, PACKS = sandbox.GraphX.packs;

const errors = [], warns = [];
let spec;
if (/\.json$/i.test(src)) spec = input;
else {
  /* --- Mermaid o PlantUML → JSON de GraphX --- */
  let text = fs.readFileSync(src, 'utf8');
  /* un `.puml` es PlantUML; en un `.md` cuentan, en orden, los bloques ```mermaid y ```plantuml (o ```puml) */
  let puml = /\.(puml|plantuml|pu|iuml)$/i.test(src);
  if (/\.(md|markdown)$/i.test(src)) {
    const blocks = [...text.matchAll(/^([ \t]*)(```|~~~)[ \t]*(mermaid|plantuml|puml)\b[^\n]*\n([\s\S]*?)^\1\2[ \t]*$/gm)].map(m => ({ lang: m[3], text: m[4] }));
    const k = +opt('--block', 1);
    if (!blocks.length) { console.error(`✗ ${src}: no hay ningún bloque \`\`\`mermaid ni \`\`\`plantuml`); process.exit(1); }
    if (!blocks[k - 1]) { console.error(`✗ ${src}: pides el bloque ${k} y solo hay ${blocks.length}`); process.exit(1); }
    text = blocks[k - 1].text; puml = blocks[k - 1].lang !== 'mermaid';
    if (blocks.length > 1) console.log(`${puml ? 'plantuml' : 'mermaid'}: bloque ${k} de ${blocks.length} (elige otro con --block N)`);
  }
  const from = puml ? 'plantuml' : 'mermaid';
  let r;
  try { r = sandbox.GraphX[puml ? 'fromPlantUML' : 'fromMermaid'](text, { lang: opt('--lang', 'es'), title: opt('--title') }); }
  catch (e) { console.error(`✗ ${from}, ${e.message}`); process.exit(1); }
  spec = JSON.parse(JSON.stringify(r.spec));
  r.warnings.forEach(w => warns.push(from + ', ' + w));
  console.log(`${from}: ${r.type} → ${spec.nodes.length} piezas, ${spec.edges.length} conexiones${(spec.flows || []).length ? `, ${spec.flows.length} flujo` : ''}`);
}

/* `--theme` manda sobre el tema del JSON (un nombre; los tokens del JSON se quedan encima) */
if (opt('--theme')) spec.theme = Object.assign({}, spec.theme && typeof spec.theme === 'object' ? spec.theme : null, { name: opt('--theme') });

/* --- pack de dominio: un nombre de packs/, un fichero .json junto al diagrama o un objeto con `extends`. Sin `pack` rige
   el vocabulario de siempre y no se aplica ninguna regla nueva --- */
let PACK = null;
if (spec.pack != null) {
  try {
    let ref = spec.pack;
    if (typeof ref === 'string' && /\.json$/i.test(ref)) {
      const f = path.resolve(path.dirname(src), ref);
      if (!fs.existsSync(f)) throw new Error(`pack «${ref}»: no existe el fichero (la ruta parte de ${path.basename(src)})`);
      try { ref = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { throw new Error(`pack «${ref}»: no es un JSON válido (${e.message})`); }
    }
    PACK = PACKS.resolve(ref);
  } catch (e) { console.error(`✗ ${e.message}`); process.exit(1); }
  /* a la página solo van los tipos que usa y lo que pinta el motor; sus dibujos, con los iconos propios del JSON */
  const { icons, ...slim } = PACKS.pick(PACK, spec);
  if (PACK.name) slim.name = PACK.name; else delete slim.name;
  spec.pack = JSON.parse(JSON.stringify(slim));
  if (icons) spec.icons = { ...icons, ...spec.icons };
}
/* --- el propio modelo del motor detecta ids duplicados, padres y extremos desconocidos, ciclos --- */
const G = sandbox.GraphX.buildModel(spec);
G.warn.forEach(w => errors.push(w));

const ids = new Set([...(spec.lanes || []).map(l => l.id), ...(spec.nodes || []).map(n => n.id)]);
const eids = new Set((spec.edges || []).map(e => e.id).filter(Boolean));
const KINDS = new Set(['service', 'app', 'module', 'function', 'method', 'class', 'file', 'folder', 'route', 'job', 'queue', 'datastore', 'cache', 'external', 'ui', 'config', 'test', 'package', 'other',
  'user', 'mobile', 'cloud', 'lock', 'key', 'shield', 'card', 'cart', 'search', 'mail', 'bell', 'cpu', 'bug', 'branch', 'chart', 'gauge',
  'component', 'interface', 'state', 'usecase', 'artifact', 'node', 'enum', 'actor'].filter(k => !PACK || k === 'other'));
const DELTAS = new Set(['added', 'modified', 'removed', 'unchanged']);
const EKINDS = new Set(['call', 'http', 'rpc', 'event', 'queue', 'data', 'dependency', 'render', 'async', 'other'].filter(k => !PACK || k === 'other'));
if (PACK) { [...Object.keys(PACK.nodeKinds), ...PACKS.CATEGORIES, 'unmapped'].forEach(k => KINDS.add(k)); Object.keys(PACK.edgeKinds).forEach(k => EKINDS.add(k)); }
const of = PACK ? ` en el pack ${PACK.name || 'del diagrama'} (hay: ` : null;

/* iconos propios, estados propios y leyenda (1.4) */
const PATH_RE = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/;
const iconNames = new Set([...Object.keys(sandbox.GraphX.icons), ...Object.values(sandbox.GraphX.shapes.iconSets).flat(), ...Object.keys(spec.icons || {})]);
const checkIconSize = (n, where) => {
  if (n.iconSize != null && (!Number.isFinite(n.iconSize) || n.iconSize < 12 || n.iconSize > 120)) errors.push(where + ': iconSize debe estar entre 12 y 120 px');
};
checkIconSize(spec, 'spec');
const checkIconStyle = (n, where) => { const S = sandbox.GraphX.shapes.iconStyles; if (n.iconStyle != null && !S.includes(n.iconStyle)) errors.push(`${where}: iconStyle desconocido «${n.iconStyle}» (válidos: ${S.join(', ')})`); };
checkIconStyle(spec, 'spec');
const SHAPE_NAMES = new Set(sandbox.GraphX.shapes.names);
const UML = sandbox.GraphX.uml;
if (spec.layout?.gap != null && !(Number.isFinite(spec.layout.gap) && spec.layout.gap >= 0 && spec.layout.gap <= 120)) errors.push('layout.gap debe estar entre 0 y 120 px');
if (spec.layout?.stackBelow != null && !(Number.isFinite(spec.layout.stackBelow) && spec.layout.stackBelow > 0)) errors.push('layout.stackBelow debe ser un ancho en píxeles mayor que cero');
if (spec.layout && spec.layout.mode != null && !sandbox.GraphX.layouts.has(spec.layout.mode)) warns.push(`layout.mode «${spec.layout.mode}» desconocido (válidos: ${sandbox.GraphX.layouts.names.join(', ')}); se usa ELK`);
if (spec.layout && spec.layout.backEdges != null && spec.layout.backEdges !== 'route') warns.push(`layout.backEdges «${spec.layout.backEdges}» desconocido (válido: route)`);
if (spec.layout?.fit != null && spec.layout.fit !== 'all') warns.push(`layout.fit «${spec.layout.fit}» desconocido (válido: all)`);
if (spec.layout?.orient != null && spec.layout.orient !== 'auto') warns.push(`layout.orient «${spec.layout.orient}» desconocido (válido: auto)`);
if (spec.layout && spec.layout.cards != null && spec.layout.cards !== 'fit') warns.push(`layout.cards «${spec.layout.cards}» desconocido (válido: fit)`);
/* ejes: que cada pieza caiga en una banda que exista o en un número dentro del rango; la que no, se pinta
   aparte («sin posición»), así que es un aviso y no un error */
if (spec.axes != null) {
  const LAY = sandbox.GraphX.layouts, AX = spec.axes && typeof spec.axes === 'object' && !Array.isArray(spec.axes) ? LAY.resolveAxes(spec) : null;
  if (!AX) errors.push('axes debe ser un objeto { preset, x, y }');
  else {
    if (spec.axes.preset != null && !LAY.AXIS_PRESETS[spec.axes.preset]) warns.push(`axes.preset «${spec.axes.preset}» desconocido (válidos: ${Object.keys(LAY.AXIS_PRESETS).join(', ')})`);
    if (!AX.x && !AX.y) warns.push('axes sin x ni y: pon un preset o define al menos un eje');
    if (spec.layout && spec.layout.mode && spec.layout.mode !== 'axes') warns.push(`axes no se usa: manda layout.mode «${spec.layout.mode}»`);
    const parents = new Set((spec.nodes || []).map(n => n.parent).filter(Boolean));
    for (const d of ['x', 'y']) {
      const ax = AX[d]; if (!ax) continue;
      if (Array.isArray(ax.bands)) {
        if (ax.bands.some(b => !b || b.id == null)) errors.push(`axes.${d}.bands: cada banda necesita id`);
        const ids = new Set(ax.bands.map(b => b && b.id));
        (ax.lines || []).forEach(l => { if (!ids.has(l.after)) warns.push(`axes.${d}.lines: after «${l.after}» no es una banda de ${d}`); });
        for (const n of spec.nodes || []) {
          const v = n.at && n.at[d];
          if (v != null && !ids.has(v)) warns.push(`nodo ${n.id}: at.${d} «${v}» no es una banda de ${d} (hay: ${[...ids].join(', ')})`);
          else if (v == null && !ax.lanes && !parents.has(n.id)) warns.push(`nodo ${n.id}: sin at.${d}; se pinta aparte, sin posición`);
        }
      } else {
        const [lo, hi] = ax.range;
        if (!(typeof lo === 'number' && typeof hi === 'number' && hi > lo)) errors.push(`axes.${d}.range debe ser [mínimo, máximo]`);
        for (const n of spec.nodes || []) {
          const v = n.at && n.at[d];
          if (v != null && (typeof v !== 'number' || v < lo || v > hi)) warns.push(`nodo ${n.id}: at.${d} debe ser un número entre ${lo} y ${hi}`);
          else if (v == null && !parents.has(n.id)) warns.push(`nodo ${n.id}: sin at.${d}; se pinta aparte, sin posición`);
        }
      }
    }
  }
}
const MARKER_NAMES = new Set(['arrow', 'none', 'line', ...Object.keys(sandbox.GraphX.shapes.markers)]);
for (const [k, v] of Object.entries(spec.icons || {})) {
  const d = typeof v === 'string' ? v : v && v.path;
  if (typeof d !== 'string' || !PATH_RE.test(d) || d.length >= 6000) errors.push(`icons.${k}: path SVG no válido (solo comandos y números, <6000 caracteres)`);
  else KINDS.add(k);
}
const STATUSES = spec.statuses || {};
for (const [k, v] of Object.entries(STATUSES)) {
  if (!v || typeof v !== 'object' || !v.label) errors.push(`statuses.${k}: necesita label`);
}
for (const [i, e] of ((spec.legend && spec.legend.edges) || []).entries()) {
  if (!e.label && !(e.rel && UML.ends(e.rel))) errors.push(`legend.edges[${i}]: sin label`);
  if (e.style && !['solid', 'dashed', 'dotted', 'hero', 'flow', 'muted'].includes(e.style)) errors.push(`legend.edges[${i}]: style «${e.style}» inválido`);
}
for (const n of spec.nodes || []) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/.test(n.id)) errors.push(`nodo ${n.id}: id con caracteres no admitidos`);
  checkIconSize(n, n.id);
  if (n.finish != null && !sandbox.GraphX.shapes.finishes.includes(n.finish)) errors.push(n.id + ': finish desconocido «' + n.finish + '»');
  if (n.iconEffect != null && !sandbox.GraphX.shapes.iconEffects.includes(n.iconEffect)) errors.push(n.id + ': iconEffect desconocido «' + n.iconEffect + '»');
  if (n.icon != null && !iconNames.has(n.icon) && !ICONS.has(n.icon)) errors.push(n.id + ': icon desconocido «' + n.icon + '»' + (ICONS.suggest(n.icon).length ? '; parecidos: ' + ICONS.suggest(n.icon).join(', ') : ''));
  checkIconStyle(n, n.id);
  if (n.kind && !KINDS.has(n.kind)) warns.push(`nodo ${n.id}: kind «${n.kind}» desconocido${of ? of + Object.keys(PACK.nodeKinds).join(', ') + '); lo que no encaje, con una categoría: ' + PACKS.CATEGORIES.join(', ') : ' (se pinta como other)'}`);
  if (n.status && !STATUSES[n.status]) errors.push(`nodo ${n.id}: status «${n.status}» no está en statuses`);
  if (n.delta && !DELTAS.has(n.delta)) errors.push(`nodo ${n.id}: delta «${n.delta}» inválido`);
  /* un fichero o carpeta de un árbol se explica con su ruta y sus métricas */
  if (!n.summary && !n.path) warns.push(`nodo ${n.id}: sin summary — el tooltip y el panel saldrán vacíos`);
  if (!n.label) errors.push(`nodo ${n.id}: sin label`);
  /* formas (graphx-shapes.js) y sus datos */
  if (n.shape != null && !SHAPE_NAMES.has(n.shape)) warns.push(`nodo ${n.id}: shape «${n.shape}» desconocida (se pinta como tarjeta)`);
  if (n.openShape != null && !SHAPE_NAMES.has(n.openShape)) warns.push(`nodo ${n.id}: openShape «${n.openShape}» desconocida`);
  if (n.metrics != null && (!Array.isArray(n.metrics) || n.metrics.some(m => !m || m.label == null || m.value == null))) errors.push(`nodo ${n.id}: metrics debe ser una lista de { label, value }`);
  if (n.rows != null && (!Array.isArray(n.rows) || n.rows.some(r => !(typeof r === 'string' && (n.shape === 'state' || n.shape === 'object')) && (!r || typeof r !== 'object' || typeof r.name !== 'string')))) errors.push(`nodo ${n.id}: rows debe ser una lista de { name, type?, keys?, vis?, section? }`);
  if (n.span != null) {
    /* la misma lectura de fechas que el motor: AAAA-MM-DD, con hora y, si la trae, zona */
    const date = v => typeof v === 'number' || !isNaN(Date.parse(String(v).length === 10 ? v + 'T00:00:00Z' : String(v).replace(' ', 'T') + (/Z|[+-]\d\d:?\d\d$/.test(v) ? '' : 'Z')));
    if (typeof n.span !== 'object' || n.span.start == null || !date(n.span.start) || (n.span.end != null && !date(n.span.end))) errors.push(`nodo ${n.id}: span necesita start (y end, si lo trae) como fecha AAAA-MM-DD o número`);
  }
  ['score', 'value'].forEach(k => { if (n[k] != null && typeof n[k] !== 'number') errors.push(`nodo ${n.id}: ${k} debe ser un número`); });
  ['badge', 'avatar'].forEach(k => { if (n[k] != null && typeof n[k] !== 'string') errors.push(`nodo ${n.id}: ${k} debe ser texto`); });
  if (n.grid != null && (typeof n.grid !== 'object' || ['r', 'c', 'span'].some(k => n.grid[k] != null && !(Number.isInteger(n.grid[k]) && n.grid[k] >= (k === 'span' ? 1 : 0))))) errors.push(`nodo ${n.id}: grid debe ser { r, c, span } con enteros (r y c desde 0, span desde 1)`);
  if (n.frame != null && !['dashed', 'dotted', 'solid', 'package', 'node', 'rounded', 'network'].includes(n.frame)) warns.push(`nodo ${n.id}: frame «${n.frame}» desconocido (válidos: solid, dashed, dotted, package, node, rounded, network)`);
  if (n.stereotype != null && !(typeof n.stereotype === 'string' || (Array.isArray(n.stereotype) && n.stereotype.every(x => typeof x === 'string')))) errors.push(`nodo ${n.id}: stereotype debe ser un texto o una lista de textos`);
  if (n.maxRows != null && !(Number.isInteger(n.maxRows) && n.maxRows > 0)) errors.push(`nodo ${n.id}: maxRows debe ser un entero positivo`);
  (Array.isArray(n.rows) ? n.rows : []).forEach(r => { const b = r && r.badge; if (b != null && typeof b === 'object' && b.tone != null && !['warn', 'crit', 'good', 'info', 'muted'].includes(b.tone)) warns.push(`nodo ${n.id}: badge.tone «${b.tone}» desconocido (válidos: warn, crit, good, info, muted)`); });
}
for (const e of spec.edges || []) {
  if (!e.id) warns.push(`arista ${e.from}→${e.to}: sin id — un paso del recorrido no podrá apuntarla`);
  ['head', 'tail'].forEach(k => { if (e[k] != null && !MARKER_NAMES.has(e[k])) warns.push(`arista ${e.id}: ${k} «${e[k]}» desconocido (válidos: ${[...MARKER_NAMES].join(', ')})`); });
  if (e.weight != null && (typeof e.weight !== 'number' || e.weight < 0)) errors.push(`arista ${e.id}: weight debe ser un número positivo`);
  if (e.width != null && !(typeof e.width === 'number' && e.width > 0)) errors.push(`arista ${e.id}: width debe ser un número positivo (px)`);
  if (e.kind && !EKINDS.has(e.kind)) warns.push(`arista ${e.id}: kind «${e.kind}» desconocido${of ? of + Object.keys(PACK.edgeKinds).join(', ') + ')' : ''}`);
  if (e.rel != null && !UML.ends(e.rel)) warns.push(`arista ${e.id}: rel «${e.rel}» desconocida (válidas: ${UML.rels.join(', ')})`);
  if (e.line != null && !['solid', 'dashed', 'dotted'].includes(e.line)) warns.push(`arista ${e.id}: line «${e.line}» desconocido (válidos: solid, dashed, dotted)`);
  if (e.stereotype != null && !(typeof e.stereotype === 'string' || (Array.isArray(e.stereotype) && e.stereotype.every(x => typeof x === 'string')))) errors.push(`arista ${e.id}: stereotype debe ser un texto o una lista de textos`);
  if (e.delta && !DELTAS.has(e.delta)) errors.push(`arista ${e.id}: delta «${e.delta}» inválido`);
  if (e.polarity != null && !['+', '-', '−', 'same', 'opposite'].includes(e.polarity)) warns.push(`arista ${e.id}: polarity «${e.polarity}» desconocida (válidas: +, -)`);
  if (e.delay != null && !(typeof e.delay === 'boolean' || typeof e.delay === 'string' || (typeof e.delay === 'object' && !Array.isArray(e.delay)))) warns.push(`arista ${e.id}: delay debe ser true, un texto («2 meses») o { duration }`);
}
/* --- campos neutros (sources, confidence, category, style) y, si hay pack, sus reglas --- */
/* sin pack solo avisan: el JSON podía traer campos propios con esos nombres */
(PACK ? errors : warns).push(...PACKS.checkFields(spec));
if (PACK) {
  const r = PACKS.check(spec, PACK, { model: G, hasIcon: k => iconNames.has(k) || ICONS.has(k) });
  errors.push(...r.errors); warns.push(...r.warns);
}
/* --- efectos (graphx-fx.js): `fx` y los datos que dibujan (caudal, calor, series, progreso, alertas) --- */
{
  const FX = sandbox.GraphX.fx, KEYS = Object.keys(FX.DEFAULTS), PRESETS = Object.keys(FX.PRESETS);
  const fx = spec.fx;
  if (typeof fx === 'string' && !PRESETS.includes(fx) && !/^(false|off|none)$/.test(fx)) warns.push(`fx «${fx}»: preset desconocido (válidos: ${PRESETS.join(', ')})`);
  if (fx && typeof fx === 'object') {
    Object.keys(fx).forEach(k => { if (k !== 'preset' && !KEYS.includes(k)) warns.push(`fx.${k}: efecto desconocido (válidos: ${KEYS.join(', ')})`); });
    if (fx.preset && !PRESETS.includes(fx.preset)) warns.push(`fx.preset «${fx.preset}» desconocido (válidos: ${PRESETS.join(', ')})`);
    if (fx.skin && !['neon', 'blueprint', 'glass', 'orbital'].includes(fx.skin)) warns.push(`fx.skin «${fx.skin}» desconocida (válidas: neon, blueprint, glass, orbital)`);
    const h = fx.heat;
    if (h && typeof h === 'object') {
      if (h.domain != null && !(Array.isArray(h.domain) && h.domain.length === 2 && h.domain.every(v => typeof v === 'number') && h.domain[1] > h.domain[0])) errors.push('fx.heat.domain debe ser [mínimo, máximo] con mínimo < máximo');
      if (h.scheme != null && !(Array.isArray(h.scheme) ? h.scheme.length > 1 && h.scheme.every(c => /^#[0-9a-f]{6}$/i.test(c)) : FX.SCHEMES[h.scheme])) errors.push(`fx.heat.scheme: usa ${Object.keys(FX.SCHEMES).join(', ')} o una lista de colores #rrggbb`);
    }
  }
  const ALERTS = new Set(['crit', 'warn', 'info', 'ok']);
  for (const n of spec.nodes || []) {
    if (n.heat != null && (typeof n.heat !== 'number' || !isFinite(n.heat))) errors.push(`nodo ${n.id}: heat debe ser un número`);
    if (n.progress != null && (typeof n.progress !== 'number' || n.progress < 0 || n.progress > 100)) errors.push(`nodo ${n.id}: progress debe ser un número entre 0 y 1 (o 0–100)`);
    if (n.spark != null && (!Array.isArray(n.spark) || n.spark.length < 2 || n.spark.some(v => typeof v !== 'number' || !isFinite(v)))) errors.push(`nodo ${n.id}: spark debe ser una lista de al menos dos números`);
    if (n.alert != null && n.alert !== true && !ALERTS.has(n.alert)) warns.push(`nodo ${n.id}: alert «${n.alert}» desconocida (válidas: crit, warn, info, ok)`);
    if (n.shape === 'bullet' || n.shape === 'dial') {
      for (const k of ['target', 'min', 'max']) if (n[k] != null && !Number.isFinite(n[k])) errors.push(`nodo ${n.id}: ${k} debe ser un número`);
      if ((n.min ?? 0) >= (n.max ?? 100)) errors.push(`nodo ${n.id}: min debe ser menor que max`);
    }
    if (n.parts != null && (!Array.isArray(n.parts) || n.parts.some(p => !p || typeof p.value !== 'number'))) errors.push(`nodo ${n.id}: parts debe ser una lista de { label, value, color? }`);
    if (n.thresholds != null && !(Array.isArray(n.thresholds) && n.thresholds.length === 2 && n.thresholds.every(v => typeof v === 'number'))) errors.push(`nodo ${n.id}: thresholds debe ser [aviso, crítico]`);
    checkPanel(sandbox.GraphX.panels, n, `nodo ${n.id}`, errors, warns);
    if (Array.isArray(n.parts)) n.parts.forEach((p, i) => { if (p && p.color != null && !sandbox.GraphX.safeColor(p.color)) errors.push(`nodo ${n.id}: parts[${i}].color no válido`); });
  }
  /* señales: avance, latencia, cola, reintentos, antigüedad, antes/después y camino crítico */
  const DUR = v => typeof v === 'number' ? v >= 0 : /^\s*\d+(?:[.,]\d+)?\s*(ms|min|s|m|h|d|w)\s*$/i.test(String(v));
  for (const [what, list] of [['nodo', spec.nodes || []], ['arista', spec.edges || []]]) for (const x of list) {
    const at = `${what} ${x.id}`;
    for (const k of ['latency', 'duration']) if (x[k] != null && k === 'latency' && (!Number.isFinite(x[k]) || x[k] < 0)) errors.push(`${at}: latency debe ser un número de milisegundos`); else if (x[k] != null && spec.fx?.critical && !Number.isFinite(x[k])) warns.push(`${at}: ${k} no es un número y no cuenta en el camino crítico`);
    if (x.queue != null) { const q = typeof x.queue === 'number' ? { value: x.queue } : x.queue; if (!q || !Number.isFinite(q.value) || (q.max != null && !(Number.isFinite(q.max) && q.max > 0))) errors.push(`${at}: queue debe ser un número o { value, max }`); }
    if (x.before != null && (typeof x.before !== 'object' || Array.isArray(x.before))) warns.push(`${at}: before debe ser un objeto con los valores de antes ({ "heat": 310 }); no se compara`);
  }
  for (const n of spec.nodes || []) {
    if (n.updatedAt != null && isNaN(+new Date(n.updatedAt))) errors.push(`nodo ${n.id}: updatedAt debe ser una fecha (ISO 8601 o milisegundos)`);
    if (n.age != null && !DUR(n.age)) warns.push(`nodo ${n.id}: age «${n.age}» no se entiende (usa segundos o «15m», «2h», «3d»)`);
  }
  for (const e of spec.edges || []) {
    if (e.progress != null && (!Number.isFinite(e.progress) || e.progress < 0 || e.progress > 100)) errors.push(`arista ${e.id}: progress debe ser un número entre 0 y 1 (o 0–100)`);
    if (e.retry != null && !(typeof e.retry === 'boolean' || (Number.isFinite(e.retry) && e.retry >= 0))) errors.push(`arista ${e.id}: retry debe ser true o un número de reintentos`);
    if (e.protocol != null && typeof e.protocol !== 'string') warns.push(`arista ${e.id}: protocol debe ser un texto («https», «grpc», «amqp»…)`);
  }
  if (fx && typeof fx === 'object') {
    if (fx.freshness?.max != null && !DUR(fx.freshness.max)) errors.push('fx.freshness.max debe ser una duración («15m», «2h») o segundos');
    if (fx.critical?.by != null && !['duration', 'latency'].includes(fx.critical.by)) errors.push('fx.critical.by debe ser duration o latency');
  }
  /* equipos, bloques del panel y línea de tiempo (1.9) */
  const owners = spec.owners && typeof spec.owners === 'object' ? spec.owners : null;
  if (spec.owners != null && !owners) errors.push('owners debe ser un objeto { id: { label, color, short, contact, url } }');
  if (owners) Object.entries(owners).forEach(([k, o]) => { if (!o || typeof o !== 'object') errors.push(`owners.${k}: debe ser un objeto`); else if (o.color != null && !sandbox.GraphX.safeColor(typeof o.color === 'string' ? o.color : o.color.light || '')) errors.push(`owners.${k}: color no válido`); });
  const BLOCKS = new Set(['text', 'heading', 'divider', 'callout', 'quote', 'code', 'kv', 'list', 'checklist', 'table', 'stat', 'stats', 'spark', 'chart', 'bars', 'progress', 'gauge', 'donut', 'kpi', 'dial', 'bullet', 'diverging', 'timeline', 'events', 'heatstrip', 'badges', 'steps', 'image', ...sandbox.GraphX.panels.names]);
  for (const n of (spec.nodes || []).concat(spec.lanes || [])) {
    if (n.owner != null && owners && !owners[n.owner]) warns.push(`${n.id}: owner «${n.owner}» no está en owners (se le pone un color automático)`);
    if (n.blocks != null && !Array.isArray(n.blocks)) errors.push(`${n.id}: blocks debe ser una lista`);
    (Array.isArray(n.blocks) ? n.blocks : []).forEach((b, i) => {
      if (!b || !BLOCKS.has(b.type)) warns.push(`${n.id}: blocks[${i}] de tipo «${b && b.type}» desconocido (válidos: ${[...BLOCKS].join(', ')}); no se pinta`);
      else if (sandbox.GraphX.panels.has(b.type)) checkPanel(sandbox.GraphX.panels, b, `${n.id}: blocks[${i}]`, errors, warns);
      else if (b.type === 'image' && !/^(data:image\/(png|jpe?g|gif|webp|svg\+xml);|https:\/\/)/i.test(String(b.src || ''))) errors.push(`${n.id}: blocks[${i}] imagen sin src válido (data:image/… o https://)`);
    });
  }
  if (spec.timeline != null) {
    const t = spec.timeline;
    const tab = typeof t.data === 'string' ? FX.parseTable(t.data) : Array.isArray(t.rows) ? { rows: t.rows, columns: [...new Set(t.rows.flatMap(r => Object.keys(r || {})))] } : Array.isArray(t.values) ? { rows: t.values, columns: t.columns || [] } : null;
    if (!tab || tab.rows.length < 2) errors.push('timeline: necesita al menos dos filas (data en TSV/CSV, rows o columns + values)');
    else {
      const known = new Set([...ids, ...(spec.edges || []).map(e => e.id)]), lc = c => String(c).toLowerCase();
      const skip = /^(time|t|timestamp|ts|fecha|hora|date|event|evento|id|target|node|edge|pieza|arista|value|valor|v|field|metric|campo|metrica|métrica)$/;
      const unknown = tab.columns.filter(c => !skip.test(lc(c))).filter(c => { const d = String(c).lastIndexOf('.'); const id = d > 0 && !known.has(String(c)) && /^(heat|rate|value|target|progress|change|spark|weight|alert|latency|queue|retry|error|duration)$/.test(String(c).slice(d + 1)) ? String(c).slice(0, d) : String(c); return !known.has(id) && !(d > 0 && (spec.nodes || []).some(n => n.id === String(c).slice(0, d) && Array.isArray(n.series) && n.series.some(s => s && [s.key, s.label].includes(String(c).slice(d + 1))))); });
      if (unknown.length) warns.push(`timeline: ${unknown.length} columnas no apuntan a ninguna pieza ni arista (se ignoran): ${unknown.slice(0, 5).join(', ')}`);
    }
  }
  if (fx && typeof fx === 'object' && fx.blast && typeof fx.blast === 'object' && fx.blast.mode && !['auto', 'callers', 'downstream', 'both'].includes(fx.blast.mode)) warns.push(`fx.blast.mode «${fx.blast.mode}» desconocido (válidos: auto, callers, downstream, both)`);
  for (const e of spec.edges || []) {
    if (e.rate != null && (typeof e.rate !== 'number' || e.rate < 0)) errors.push(`arista ${e.id}: rate debe ser un número positivo (el caudal)`);
    if (e.speed != null && !(typeof e.speed === 'number' ? e.speed > 0 : ['fast', 'slow'].includes(e.speed))) warns.push(`arista ${e.id}: speed debe ser fast, slow o un número`);
  }
}
/* --- enlaces relacionados (opcionales): jira · pr · notion · artifact · doc · url · node --- */
const LKINDS = new Set(['jira', 'pr', 'notion', 'artifact', 'doc', 'url', 'node']);
const checkLinks = (list, where) => (list || []).forEach((l, i) => {
  const w = `${where}.links[${i}]`;
  if (!l || typeof l !== 'object') return errors.push(`${w}: debe ser un objeto`);
  const k = l.kind || 'url';
  if (!LKINDS.has(k)) warns.push(`${w}: kind «${k}» desconocido (se trata como url)`);
  if (k === 'node') { if (!ids.has(l.target)) errors.push(`${w}: target desconocido ${l.target}`); return; }
  if (k === 'jira' && !l.url && !l.key) errors.push(`${w}: jira necesita key o url`);
  if (k === 'pr' && !l.url && !l.number) errors.push(`${w}: pr necesita number o url`);
  if (k === 'pr' && !l.url && !l.repo && !(spec.links && spec.links.repo)) errors.push(`${w}: pr sin repo ni links.repo`);
  if (l.url && !/^https?:\/\//i.test(l.url)) errors.push(`${w}: solo se admiten URLs http(s) — «${String(l.url).slice(0, 40)}»`);
  if (['notion', 'artifact', 'doc', 'url'].includes(k) && !l.url) errors.push(`${w}: ${k} necesita url`);
});
(spec.lanes || []).forEach(n => checkLinks(n.links, `carril ${n.id}`));
(spec.nodes || []).forEach(n => checkLinks(n.links, `nodo ${n.id}`));
(spec.edges || []).forEach(e => checkLinks(e.links, `arista ${e.id}`));
checkLinks(spec.links && spec.links.related, 'links.related');
/* --- colores opcionales: solo valores de color CSS --- */
const checkColor = (v, where) => {
  if (v == null) return;
  const one = x => x == null || sandbox.GraphX.safeColor(x);
  const ok = typeof v === 'string' ? one(v) : (typeof v === 'object' && one(v.light) && one(v.dark) && (v.light || v.dark));
  if (!ok) errors.push(`${where}: color no válido ${JSON.stringify(v)} — usa hex, rgb()/hsl()/oklch(), un nombre CSS o { light, dark }`);
};
(spec.lanes || []).forEach(n => checkColor(n.color, `carril ${n.id}`));
(spec.nodes || []).forEach(n => { checkColor(n.color, `nodo ${n.id}`); checkColor(n.iconColor, `nodo ${n.id} (iconColor)`); checkColor(n.fill, `nodo ${n.id} (fill)`); checkColor(n.textColor, `nodo ${n.id} (textColor)`);
  if (n.extColor != null && (typeof n.extColor !== 'string' || !sandbox.GraphX.safeColor(n.extColor))) errors.push(`nodo ${n.id}: extColor no válido «${n.extColor}»`); });
/* filtros por rutas: el inicial (`focus`) y los que van en la barra (`filters`) */
const FILTER_KEYS = ['nodes', 'paths', 'delta', 'kinds', 'query'];
const checkFilter = (f, where) => {
  if (!f || typeof f !== 'object') return errors.push(`${where}: debe ser un objeto`);
  (f.nodes || []).forEach(id => { if (!ids.has(id)) errors.push(`${where}: nodo desconocido ${id}`); });
  [].concat(f.delta || []).forEach(d => { if (!DELTAS.has(d)) errors.push(`${where}: delta «${d}» inválido`); });
  if (!FILTER_KEYS.some(k => f[k] != null)) warns.push(`${where}: no selecciona nada (usa ${FILTER_KEYS.join(', ')})`);
};
if (spec.focus != null) checkFilter(spec.focus, 'focus');
(spec.filters || []).forEach((f, i) => { if (!f || !f.label) errors.push(`filters[${i}]: sin label`); checkFilter(f, `filters[${i}]`); });
(spec.edges || []).forEach(e => checkColor(e.color, `arista ${e.id}`));
Object.entries(spec.statuses || {}).forEach(([k, v]) => checkColor(v && v.color, `statuses.${k}`));
((spec.legend && spec.legend.edges) || []).forEach((e, i) => checkColor(e.color, `legend.edges[${i}]`));
(spec.flows || []).forEach(f => (f.messages || []).forEach(m => checkColor(m.color, `flujo ${f.id}, mensaje ${m.id}`)));
if (spec.theme) {
  const known = new Set(sandbox.GraphX.THEME_KEYS), TH = sandbox.GraphX.themes, th = spec.theme;
  const OWN = ['name', 'base', 'brand', 'label', 'mode', 'colors', 'font', 'radius', 'stroke', 'edgeWidth', 'tint', 'canvas', 'head', 'edges', 'labels'];
  const R = TH.resolve(JSON.parse(JSON.stringify(th))), named = typeof th === 'string' || OWN.some(k => th[k] != null);
  if (R.warn) (/^theme: /.test(R.warn) ? warns : errors).push(R.warn);
  if (named && typeof th === 'object') {
    if (th.mode != null && !['light', 'dark', 'auto'].includes(th.mode)) errors.push(`theme.mode «${th.mode}»: usa light, dark o auto`);
    TH.check(JSON.parse(JSON.stringify(th))).slice(0, 6).forEach(x => warns.push(`theme (${x.mode}), ${x.what}: contraste ${x.ratio}, por debajo de ${x.min}`));
  }
  const sets = named ? [['light', (typeof th === 'object' && th.light) || {}], ['dark', (typeof th === 'object' && th.dark) || {}]] : spec.theme.light || spec.theme.dark ? [['light', spec.theme.light || {}], ['dark', spec.theme.dark || {}]] : [['theme', spec.theme]];
  sets.forEach(([mode, set]) => Object.entries(set).forEach(([k, v]) => {
    if (!known.has(k)) warns.push(`theme.${mode}.${k}: token desconocido (válidos: ${[...known].join(', ')})`);
    else if (!sandbox.GraphX.safeColor(v)) errors.push(`theme.${mode}.${k}: color no válido «${v}»`);
  }));
}
const heroes = (spec.edges || []).filter(e => e.emphasis === 'hero').length;
if (heroes > 2) warns.push(`${heroes} aristas hero: con más de dos el énfasis deja de señalar nada`);
const anim = (spec.edges || []).filter(e => e.animated).length;
if (anim > Math.max(6, (spec.edges || []).length * .3)) warns.push(`${anim} aristas animadas: si todo se mueve, nada destaca`);

if (spec.initialView && !(spec.flows || []).some(f => 'flow:' + f.id === spec.initialView)) errors.push(`initialView: flujo desconocido ${spec.initialView}`);
if (spec.graphTab === false && !(spec.flows || []).length) errors.push('graphTab: false exige al menos un flujo');
const flowIds = new Set();
for (const f of spec.flows || []) {
  flowIds.add(f.id);
  const parts = new Set((f.participants || []).map(p => typeof p === 'string' ? p : p.node));
  parts.forEach(p => { if (!ids.has(p)) errors.push(`flujo ${f.id}: participante desconocido ${p}`); });
  const mids = new Set();
  for (const m of f.messages || []) {
    if (m.id && mids.has(m.id)) errors.push(`flujo ${f.id}: mensaje duplicado ${m.id}`); mids.add(m.id);
    if (m.kind === 'phase') { if (!m.label) warns.push(`flujo ${f.id}: fase sin label`); continue; }
    if (['block', 'else', 'end'].includes(m.kind)) continue;
    if (m.kind === 'note') {
      if (!Array.isArray(m.over) || !m.over.length) { errors.push(`flujo ${f.id}, nota ${m.id}: over debe ser una lista de participantes`); continue; }
      m.over.forEach(p => { if (!parts.has(p)) errors.push(`flujo ${f.id}, nota ${m.id}: participante desconocido ${p}`); });
      continue;
    }
    if (['activate', 'deactivate', 'create', 'destroy'].includes(m.kind)) { if (!parts.has(m.node)) errors.push(`flujo ${f.id}, ${m.kind} ${m.id}: participante desconocido ${m.node}`); continue; }
    [m.activate, m.deactivate].forEach(p => { if (p != null && !parts.has(p)) errors.push(`flujo ${f.id}, mensaje ${m.id}: activación de un participante desconocido ${p}`); });
    ['head', 'tail'].forEach(k => { if (m[k] != null && !MARKER_NAMES.has(m[k])) warns.push(`flujo ${f.id}, mensaje ${m.id}: ${k} «${m[k]}» desconocido (válidos: ${[...MARKER_NAMES].join(', ')})`); });
    /* encontrado (`from: null`, `found: true`) o perdido (`to: null`, `lost: true`): el otro extremo, de verdad */
    const found = m.from == null && m.found, lost = m.to == null && m.lost;
    if (found && lost) errors.push(`flujo ${f.id}, mensaje ${m.id || m.label}: un mensaje necesita al menos un extremo que sea participante`);
    else if ((!found && !parts.has(m.from)) || (!lost && !parts.has(m.to))) errors.push(`flujo ${f.id}, mensaje ${m.id || m.label}: extremo que no es participante${m.from == null || m.to == null ? ' (sin extremo, márcalo con found o lost)' : ''}`);
    if ((m.found || m.lost) && m.side != null && !['left', 'right'].includes(m.side)) warns.push(`flujo ${f.id}, mensaje ${m.id}: side «${m.side}» desconocido (válidos: left, right)`);
    if ((m.kind === 'self') !== (m.from === m.to)) errors.push(`flujo ${f.id}, mensaje ${m.id}: self exige from === to (y al revés)`);
  }
  f._mids = mids;
}
const checkStep = (st, i, at) => {
  const w = `${at}paso ${i + 1}`;
  const fo = st.focus || {};
  (fo.nodes || []).forEach(id => { if (!ids.has(id)) errors.push(`${w}: nodo desconocido ${id}`); });
  (fo.edges || []).forEach(id => { if (!eids.has(id)) errors.push(`${w}: arista desconocida ${id}`); });
  (st.expand || []).concat(st.collapse || []).forEach(id => { if (!ids.has(id)) errors.push(`${w}: expand/collapse desconocido ${id}`); });
  if (st.select && !ids.has(st.select)) errors.push(`${w}: select desconocido ${st.select}`);
  if (st.view && st.view.startsWith('flow:')) {
    const f = (spec.flows || []).find(x => 'flow:' + x.id === st.view);
    if (!f) errors.push(`${w}: flujo desconocido ${st.view}`);
    else (fo.messages || []).forEach(m => { if (!f._mids.has(m)) errors.push(`${w}: el mensaje ${m} no es del flujo ${f.id}`); });
  } else if ((fo.messages || []).length) errors.push(`${w}: messages exige view: "flow:<id>"`);
  if (!st.title) warns.push(`${w}: sin title`);
  const body = String(st.body_html || st.body || '').replace(/<[^>]+>/g, '');
  if (body.length < 80) warns.push(`${w}: explicación de ${body.length} caracteres — di qué pasa, qué viaja y qué lo dispara`);
  if (!(fo.nodes || []).length && !(fo.edges || []).length && !(fo.messages || []).length && st.depth == null) warns.push(`${w}: sin foco — el paso no señala nada en el dibujo`);
};
/* `tours` es una lista de recorridos; `tour`, uno solo. Los avisos de `tour` no llevan prefijo */
if (spec.tours != null && !Array.isArray(spec.tours)) errors.push('tours: debe ser una lista de recorridos ({ title, question, steps })');
const MANY = Array.isArray(spec.tours) && spec.tours.length > 0, TOURS = MANY ? spec.tours : spec.tour ? [spec.tour] : [];
if (MANY && spec.tour) warns.push('tour y tours a la vez: manda tours y tour no se ve');
TOURS.forEach((t, k) => {
  const name = MANY ? `tours «${(t && (t.id || t.title)) || k + 1}»` : 'tour', at = MANY ? name + ', ' : '';
  if (!t || typeof t !== 'object') return errors.push(`${name}: debe ser un objeto`);
  const steps = t.steps || [];
  steps.forEach((st, i) => checkStep(st, i, at));
  if (MANY) {
    if (!t.title) warns.push(`${name}: sin title`);
    if (!steps.length) warns.push(`${name}: sin pasos (steps), no sale en la lista`);
    if (t.id != null && TOURS.findIndex(x => x && x.id === t.id) < k) errors.push(`${name}: id repetido`);
    if (t.filter != null && typeof t.filter !== 'boolean' && !(spec.filters || []).some((f, i) => f && f.label && (f.label === t.filter || i === t.filter))) errors.push(`${name}: el filtro «${t.filter}» no está en filters`);
  } else if (t.filter != null) warns.push('tour: filter solo vale en tours');
  /* la versión fácil: o la llevan todos los pasos, o el lector cae en el texto técnico a mitad de camino */
  const easy = steps.filter(st => st.simple), bad = [t, ...steps].some(o => o.simple != null && typeof o.simple !== 'object');
  if (bad) errors.push(`${name}: simple debe ser un objeto ({ title, body } en un paso, { question } en el recorrido)`);
  if ((easy.length || t.simple) && easy.length < steps.length) warns.push(`${name}: sin simple en ${steps.length - easy.length} de ${steps.length} pasos (${steps.map((st, i) => (st.simple ? 0 : i + 1)).filter(Boolean).join(', ')}) — en modo fácil se ve ahí el texto técnico`);
  if (easy.length && t.question && !(t.simple && t.simple.question)) warns.push(`${name}: pasos con simple, pero falta simple.question`);
});
(spec.flows || []).forEach(f => delete f._mids);

/* --- enriquecimiento con git --- */
const gitDir = opt('--git');
if (gitDir) {
  const base = opt('--base', 'origin/main');
  /* --head fija la revisión: el worktree puede estar en otra rama. Por defecto, links.sha del JSON. */
  const head = opt('--head', (spec.links && spec.links.sha) || 'HEAD');
  let numstat = '';
  try { numstat = execFileSync('git', ['-C', gitDir, 'diff', '--numstat', `${base}...${head}`], { encoding: 'utf8', maxBuffer: 64 << 20 }); }
  catch (e) { warns.push('git diff --numstat falló: ' + e.message.split('\n')[0]); }
  const stat = new Map();
  numstat.split('\n').filter(Boolean).forEach(l => { const [a, d, p] = l.split('\t'); stat.set(p, { additions: +a || 0, deletions: +d || 0 }); });
  const repo = spec.links && spec.links.repo, pr = spec.links && spec.links.pr;
  let filled = 0, missing = [];
  for (const n of spec.nodes || []) for (const f of n.files || []) {
    const st = stat.get(f.path);
    if (st) { if (f.additions == null) f.additions = st.additions; if (f.deletions == null) f.deletions = st.deletions; filled++; }
    else if (f.additions == null && n.delta !== 'unchanged') missing.push(f.path);
    if (!f.diff_url && repo && pr && st) f.diff_url = `https://github.com/${repo}/pull/${pr}/files#diff-${crypto.createHash('sha256').update(f.path).digest('hex')}`;
  }
  if (missing.length) warns.push(`${missing.length} ficheros sin cambios en ${base}...${head} (¿ruta mal escrita o vecino sin tocar?): ${[...new Set(missing)].slice(0, 4).join(', ')}${missing.length > 4 ? '…' : ''}`);
  console.log(`git: ${filled} ficheros con stats`);
}

/* bucles de realimentación (aristas con `polarity`): se cuentan siempre; los que pueden oscilar y los
   nombrados en `loops` que no cierran son avisos */
const LOOPS = sandbox.GraphX.fx && sandbox.GraphX.fx.findLoops ? sandbox.GraphX.fx.findLoops(spec) : null;
if (LOOPS) {
  if (Array.isArray(spec.loops)) spec.loops.forEach((l, i) => { if (!l || !Array.isArray(l.edges)) errors.push(`loops[${i}]: necesita edges: [ids de aristas]`); });
  LOOPS.unmatched.forEach(l => { if (l && Array.isArray(l.edges)) warns.push(`loops «${l.label || l.edges.join(', ')}»: sus aristas no forman un bucle con polarity (${l.edges.join(' → ')})`); });
  LOOPS.loops.filter(l => l.osc).forEach(l => warns.push(`${l.name}${l.label ? ` «${l.label}»` : ''}: equilibra con retraso, puede oscilar`));
  if (LOOPS.loops.length) console.log(`bucles: ${LOOPS.loops.map(l => `${l.name}${l.label ? ` «${l.label}»` : ''} (${l.nodes.join(' → ')})`).join(' · ')}${LOOPS.truncated ? ' · hay más (se cuentan los primeros)' : ''}`);
}
/* análisis de sistemas (graphx-systems.js): los campos se miran si están; trampas, palancas y acumulados, si el JSON los pide */
{
  const SYS = sandbox.GraphX.systems, using = PACK || SYS.wants(spec), r2 = v => Math.round(v * 100) / 100, name = new Map((spec.nodes || []).map(n => [n.id, n.label]));
  for (const x of [...(spec.nodes || []), ...(spec.edges || [])]) {
    const at = x.from != null ? `arista ${x.id}` : `nodo ${x.id}`;
    if (using && typeof x.leverage === 'number' && !SYS.LEVELS.includes(x.leverage)) errors.push(`${at}: leverage ${x.leverage} no es un punto que se pueda asignar (${SYS.LEVELS.join(', ')}; el 7 y el 8 son bucles y el 1 no se ve en un dibujo)`);
    for (const k of ['statedPurpose', 'observedPurpose']) if (using && x[k] != null && typeof x[k] !== 'string') errors.push(`${at}: ${k} debe ser un texto`);
  }
  const aggs = spec.aggregates;
  if (aggs != null && !(Array.isArray(aggs) && aggs.every(a => a && typeof a.field === 'string'))) errors.push('aggregates debe ser una lista de { field, label, unit }');
  else {
    (aggs || []).forEach(a => { if (![...(spec.nodes || []), ...(spec.edges || [])].some(x => Number.isFinite(x[a.field]))) warns.push(`aggregates «${a.field}»: ninguna pieza ni arista lleva ese campo como número`); });
    if (SYS.wants(spec)) {
      const X = SYS.analyze(spec, { lang: 'es' });
      X.warnings.filter(w => !w.startsWith('posible trampa')).forEach(w => warns.push(w));
      X.aggregates.forEach(a => { if (a.nodes.length) console.log(`acumulado: ${a.label} ${r2(a.total)}${a.unit ? ' ' + a.unit : ''} (${a.nodes.map(id => name.get(id)).join(' → ')})`); });
      X.traps.forEach(t => console.log(`posible trampa: ${t.name} — ${t.why}. Salida: ${t.out}`));
      if (X.leverage.length) console.log(`dónde intervenir: ${X.leverage.map(g => `${g.level} ${g.name} (${g.items.length})`).join(' · ')}`);
    }
  }
}
warns.forEach(w => console.log('  ⚠ ' + w));
if (opt('--json-out')) { fs.writeFileSync(opt('--json-out'), JSON.stringify(spec, null, 2)); console.log('json enriquecido →', opt('--json-out')); }
errors.forEach(e => console.log('  ✗ ' + e));
if (errors.length || (flag('--strict') && warns.length)) { console.error(`✗ ${errors.length} errores${flag('--strict') ? `, ${warns.length} avisos (--strict)` : ''}`); process.exit(1); }

spec = ICONS.embed(spec); // en la página solo van los trazos de los iconos que usa
if (flag('--check')) { console.log(`✓ válido · ${warns.length} avisos`); process.exit(0); }
/* --- emisión --- */
const json = JSON.stringify(spec).replace(/</g, '\\u003c');
const height = opt('--height');
const attrs = height ? ` data-height="${+height}"` : '';
const escHtml = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let out, what = '';
if (flag('--fragment')) out = `<div class="gx-host" data-gx${attrs}><script type="application/json" class="gx-spec">${json}</script></div>`;
else {
  const mode = opt('--mode', 'full'), extra = opt('--with', '').split(',').filter(Boolean), bad = extra.filter(x => x !== 'elk' && !byId(x));
  if (!MODES.includes(mode)) { console.error(`✗ --mode ${mode} desconocido (válidos: ${MODES.join(', ')})`); process.exit(2); }
  if (bad.length) { console.error(`✗ --with: módulo desconocido ${bad.join(', ')} (hay: elk, ${MODULES.map(m => m.id).join(', ')})`); process.exit(2); }
  const rt = await pageRuntime(spec, sandbox.GraphX, { mode, extra, compress: flag('--compress'), log: m => console.log('  ⚠ ' + m) });
  const block = rt.block(json, attrs);
  what = ' · ' + rt.what;
  const orbital = (spec.fx?.skin || spec.fx?.preset || spec.fx) === 'orbital';
  /* el pie cuenta solo lo que hay, en el idioma del documento */
  const en = spec.lang === 'en', leaves = (spec.nodes || []).filter(n => !(spec.lanes || []).some(l => l.id === n.id));
  const counts = [[leaves.length, en ? 'part' : 'pieza', en ? 'parts' : 'piezas'], [(spec.edges || []).length, en ? 'connection' : 'conexión', en ? 'connections' : 'conexiones'], [(spec.flows || []).length, en ? 'flow' : 'flujo', en ? 'flows' : 'flujos'], [MANY ? TOURS.length : ((spec.tour && spec.tour.steps) || []).length, MANY ? (en ? 'tour' : 'recorrido') : en ? 'tour step' : 'paso de recorrido', MANY ? (en ? 'tours' : 'recorridos') : en ? 'tour steps' : 'pasos de recorrido']]
    .filter(([n]) => n).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`).join(' · ');
  out = `<!doctype html>
<html lang="${spec.lang || 'es'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escHtml(opt('--title', spec.title || 'Diagrama'))}</title>
<style>
:root { --bg: #fbfbfc; --ink: #1f2328; --muted: #59636e; --hairline: #d8dee4; --surface-2: #f3f5f8; --accent-ink: #0969da; color-scheme: light dark; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg: #0d1117; --ink: #e6edf3; --muted: #9198a1; --hairline: #30363d; --surface-2: #161b22; --accent-ink: #4493f8; } }
:root[data-theme="dark"] { --bg: #0d1117; --ink: #e6edf3; --muted: #9198a1; --hairline: #30363d; --surface-2: #161b22; --accent-ink: #4493f8; }
html, body { margin: 0; background: var(--bg); color: var(--ink); }
body { font: 15px/1.55 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { box-sizing: border-box; max-width: 1560px; min-height: 100vh; margin: 0 auto; padding: 24px clamp(12px, 2.5vw, 32px) 20px; display: flex; flex-direction: column; gap: 16px; }
main > header h1 { margin: 0; font-size: clamp(20px, 1.2rem + .5vw, 26px); font-weight: 680; line-height: 1.2; letter-spacing: -.018em; text-wrap: balance; }
main > header p { margin: 6px 0 0; color: var(--muted); max-width: 80ch; text-wrap: pretty; }
.gx-host { --gx-h: clamp(420px, calc(100vh - 340px), 900px); }
/* el lienzo se queda con el alto que sobra en la ventana: diagrama y recorrido se ven sin desplazar */
main > .gx-host:not(.gx-expanded):not(.gx-present) { flex: 1 0 auto; } main > .gx-host > .gx-stage { flex: 1 0 auto; }
main > footer { margin-top: auto; padding-top: 4px; color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
@media (max-width: 720px) { body { font-size: 14px; } main { padding: 16px 10px 16px; gap: 12px; } }
@media print { main { max-width: none; min-height: 0; } }
${orbital ? `
html, body { color-scheme: dark; background: #080e1a; color: #f3f6ff; }
main { max-width: 1200px; gap: 14px; padding: 26px 26px 20px; }
main > header { position: relative; padding-left: 64px; }
main > header svg { position: absolute; left: 0; top: 5px; width: 49px; }
main > header h1 { font-size: clamp(24px, 3vw, 32px); font-weight: 650; letter-spacing: -.04em; }
main > header p { font-size: 13px; margin: 3px 0 0; color: #97a8c4; }
main > .gx.gx-host.gx-skin-orbital:not(.gx-expanded):not(.gx-present) { background: transparent; padding: 0; }
main > footer { display: none; }
@media (max-width: 720px) { main { padding: 16px 10px; } main > header { padding-left: 50px; } main > header svg { width: 39px; } }
` : ''}
</style>
${rt.head}</head>
<body>
<main>
<header>${orbital ? '<svg viewBox="0 0 52 52" fill="none" stroke="#77e9db" stroke-width="2" aria-hidden="true"><circle cx="26" cy="26" r="16" stroke="#a997ff"/><ellipse cx="26" cy="26" rx="26" ry="8" transform="rotate(-32 26 26)"/><circle cx="42" cy="10" r="3" fill="#77e9db"/><path d="M25 14Q26 23 34 24Q26 25 25 34Q24 25 16 24Q24 23 25 14" fill="white" stroke="none"/></svg>' : ''}<h1>${escHtml(spec.title || '')}</h1>${spec.summary ? `<p>${escHtml(spec.summary)}</p>` : ''}</header>
${block}
${counts ? `<footer>${counts}</footer>` : ''}
</main>
${rt.tail}
</body>
</html>`;
}
const dest = opt('--out', src.replace(SRC_RE, flag('--fragment') ? '.fragment.html' : '.html'));
fs.writeFileSync(dest, out);
console.log(`✓ ${dest} (${Math.round(Buffer.byteLength(out) / 1024)} KB${what}) · ${(spec.nodes || []).length} nodos · ${(spec.edges || []).length} aristas · profundidad ${G.maxDepth + 1} · ${warns.length} avisos`);
