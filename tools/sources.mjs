/* Las fuentes de GraphX, en un solo sitio. Lo leen tools/compile.mjs, build-dist.mjs, graphx-build.mjs, release.mjs
 * y los ejemplos que comprueban si dist/ está al día.
 *
 * Registrar un módulo nuevo es añadir una línea a MODULES, en su orden de carga:
 *   { id: 'panels', file: 'graphx-panels.js' }
 * Con eso entra en la huella, en los bundles, en dist/graphx-panels.min.js, en dist/esm/panels.mjs, en la validación
 * del ensamblador, en las páginas y en el kit. Campos opcionales:
 *   page     cuándo lo lleva una página autocontenida: true (defecto), false o (spec, GraphX) => bool. Si duda, true.
 *   bundle   false: se compila suelto y no entra en los bundles
 *   barrel   false: no se reexporta desde `graphx`, porque el motor lo busca al montar y hay que importarlo aparte
 *   needs    módulos que tienen que estar registrados antes que él (los importa su módulo ESM)
 *   api      nombres que exporta su módulo ESM, tomados de `GraphX` (defecto: [id])
 *   css      hoja de estilos propia, que se compila a dist/<nombre>.min.css
 *   data     { dir, call }: los JSON de esa carpeta van detrás de su código, cada uno registrado con esa función de su API
 * La API tiene que colgar de `window.GraphX` al evaluarse el fichero: el motor la busca al montar. Si al cargarse usa
 * otro módulo, va después de él en la lista y lo declara en `needs`.
 * Sus tipos, si los tiene, van en types/<id>.d.mts. package.json necesita además su línea en `exports` si se quiere importar como `graphx/<id>`. */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

export const MODULES = [
  { id: 'shapes', file: 'graphx-shapes.js' },
  { id: 'layouts', file: 'graphx-layouts.js' },
  /* registra sus formas y el layout `dashboard`; los nombres se buscan en todo el JSON porque valen en piezas y en bloques */
  { id: 'panels', file: 'graphx-panels.js', needs: ['shapes', 'layouts'], barrel: false, page: (spec, GraphX) => (spec.layout || {}).mode === 'dashboard' || new RegExp(`:"(${GraphX.panels.names.join('|')})"`).test(JSON.stringify(spec)) },
  /* solo construye specs a partir de rutas: una página ya trae el suyo */
  { id: 'tree', file: 'graphx-tree.js', page: false },
  /* sin ningún efecto encendido, el motor no crea nada de este módulo */
  { id: 'fx', file: 'graphx-fx.js', barrel: false, page: (spec, GraphX) => GraphX.fx.resolve(spec.fx) !== null || GraphX.systems.wants(spec) },
  /* trampas, palancas y acumulados sobre los bucles de los efectos: solo si el JSON lo pide */
  { id: 'systems', file: 'graphx-systems.js', needs: ['fx'], barrel: false, page: (spec, GraphX) => GraphX.systems.wants(spec) },
  { id: 'core', file: 'graphx.js', needs: ['shapes', 'layouts'], min: 'graphx.min.js', api: ['mount', 'mountAll', 'buildModel', 'withPack', 'resolveLink', 'safeColor', 'loadELK', 'uml', 'THEME_KEYS', 'version'] },
  /* los conversores: el ensamblador ya entrega el JSON convertido */
  { id: 'mermaid', file: 'graphx-mermaid.js', page: false, api: ['fromMermaid', 'mountMermaid', 'replaceMermaid', 'MermaidError', 'mermaidTypes'] },
  { id: 'plantuml', file: 'graphx-plantuml.js', page: false, api: ['fromPlantUML', 'mountPlantUML', 'replacePlantUML', 'PlantUMLError', 'plantuml'] },
  /* sin un tema con nombre, el motor resuelve los tokens del JSON por su cuenta */
  { id: 'themes', file: 'graphx-themes.js', barrel: false, page: (spec, GraphX) => { const t = GraphX.themes.resolve(spec.theme); return !!(t.def || t.skin); } },
  /* la biblioteca entera de iconos: el ensamblador incrusta en el JSON (`iconData`) solo los que se usan */
  { id: 'icons', file: 'graphx-icons.js', bundle: false, page: false, api: ['iconLib'] },
  /* los vocabularios de packs/*.json: el ensamblador mete en el JSON los tipos que usa el diagrama */
  { id: 'packs', file: 'graphx-packs.js', bundle: false, page: false, data: { dir: 'packs', call: 'define' } },
  { id: 'visuals', file: 'graphx-visuals.js', bundle: false, page: false, css: 'graphx-visuals.css' }
];
export const CSS = 'graphx.css';

/* bundles de un solo <script>, con los estilos y el montaje automático dentro. `elk`: incluido o de jsDelivr. */
const all = MODULES.filter(m => m.bundle !== false).map(m => m.id);
export const PROFILES = {
  bundle: { file: 'graphx.bundle.min.js', elk: true, modules: all, about: 'motor completo · incluye ELK' },
  lite: { file: 'graphx.lite.min.js', elk: false, modules: all, about: 'motor sin ELK: lo carga bajo demanda desde jsDelivr (o desde GraphX.elkURL)' },
  core: { file: 'graphx.core.min.js', elk: false, modules: all.filter(id => !['tree', 'fx', 'mermaid', 'plantuml', 'themes', 'panels', 'systems'].includes(id)), about: 'solo el motor, las formas y los layouts propios; ELK bajo demanda' }
};

/* ELK: la fuente intacta, su envoltorio perezoso y los algoritmos que se conservan (tools/elk-slim.mjs) */
export const ELK = { file: 'vendor/elk.bundled.js', wrapper: 'vendor/graphx-elk.js', min: 'graphx-elk.min.js', version: '0.12.0' };

export const src = f => path.join(ROOT, f);
export const read = f => fs.readFileSync(src(f), 'utf8');
export const VERSION = JSON.parse(read('package.json')).version;
export const byId = id => MODULES.find(m => m.id === id);
export const minName = m => m.min || path.basename(m.file, '.js') + '.min.js';
const dataFiles = m => (m.data ? fs.readdirSync(src(m.data.dir)).filter(f => f.endsWith('.json')).sort().map(f => `${m.data.dir}/${f}`) : []);
/* el código de un módulo, con sus datos ya registrados */
export const source = m => read(m.file) + (m.data ? `;(function (api) { [${dataFiles(m).map(f => JSON.stringify(JSON.parse(read(f)))).join(',\n')}].forEach(function (d) { api.${m.data.call}(d); }); })(typeof module === 'object' && module.exports ? module.exports : (typeof window !== 'undefined' ? window : globalThis).GraphX.${m.id});\n` : '');
/* ficheros fuente que hacen falta para usar GraphX sin compilar */
export const SOURCE_FILES = [CSS, ...MODULES.flatMap(m => [m.file, ...(m.css ? [m.css] : []), ...dataFiles(m)])];

/* Huella de las fuentes: los ensambladores la comparan con dist/SOURCE_HASH para saber si dist/ está al día. Las
   fechas no sirven, porque una copia o un `git clone` las cambian. Cuenta también cómo se compila. */
const INPUTS = [...SOURCE_FILES, ELK.file, ELK.wrapper, 'tools/elk-slim.mjs', 'tools/compile.mjs', 'tools/sources.mjs'];
export function sourceHash() {
  return INPUTS.reduce((h, f) => h.update(f + '\0').update(fs.readFileSync(src(f))), crypto.createHash('sha256').update(VERSION)).digest('hex');
}
export function distFresh(dist = src('dist')) {
  const f = path.join(dist, 'SOURCE_HASH');
  return fs.existsSync(f) && fs.readFileSync(f, 'utf8').trim() === sourceHash();
}

/* Los layouts que coloca graphx-layouts.js y las páginas de solo secuencia no llaman a ELK. Los dos datos salen del
   spec y no cambian una vez montado el diagrama (ni al cambiar de orientación, filtrar o explorar la estructura). */
export function needsELK(spec, GraphX) {
  const mode = (spec.layout && spec.layout.mode) || (spec.axes ? 'axes' : null);
  if (mode && GraphX.layouts.has(mode)) return false;
  return spec.graphTab !== false || !(spec.flows || []).length;
}
/* lo que necesita la página de este spec, en orden de carga; `extra`: módulos pedidos a mano */
export function pageModules(spec, GraphX, extra = []) {
  const want = m => (typeof m.page === 'function' ? m.page(spec, GraphX) : m.page !== false);
  return { elk: extra.includes('elk') || needsELK(spec, GraphX), modules: MODULES.filter(m => extra.includes(m.id) || want(m)).map(m => m.id) };
}

/* arranque de los bundles y de las páginas: estilos una vez y montar todo [data-gx] */
export const bootScript = css => `;(function(){if(typeof document==="undefined")return;function css(){if(document.querySelector("style[data-gx-css]"))return;var s=document.createElement("style");s.setAttribute("data-gx-css","${VERSION}");s.textContent=${JSON.stringify(css)};(document.head||document.documentElement).appendChild(s)}function go(){css();window.GraphX&&window.GraphX.mountAll(document)}window.GraphX&&(window.GraphX.injectCSS=css);if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",go);else go()})();`;
/* dentro de un <script> de HTML, `</script` cerraría la etiqueta */
export const inline = js => js.replace(/<\/script/gi, '<\\/script');
