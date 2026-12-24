/* Estudio de temas: una página autocontenida con el mismo diagrama en todos los temas, seis tipos de
 * diagrama para compararlos, un tema a partir de colores de marca y cada señal con el JSON que la produce.
 *   node examples/temas/build.mjs <salida.html> [--lang es|en]
 * Usa dist/graphx.bundle.min.js (motor, ELK y temas en un fichero): regenera dist antes. No pide nada a la red. */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { TEXT, sample, signals } from './textos.mjs';
import '../../graphx-tree.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..');
const args = process.argv.slice(2), li = args.indexOf('--lang'), lang = li >= 0 ? args[li + 1] : 'es', out = args.find((a, i) => !a.startsWith('--') && (li < 0 || i !== li + 1));
if (!out || !TEXT[lang]) { console.error('uso: node examples/temas/build.mjs <salida.html> [--lang es|en]'); process.exit(2); }

const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), dir = lang === 'en' ? 'examples/en/' : 'examples/';
const json = v => JSON.stringify(v).replace(/</g, '\\u003c'), T = TEXT[lang];
const bundle = read('dist/graphx.bundle.min.js');
if (!bundle.includes('themes')) { console.error('dist/graphx.bundle.min.js no lleva los temas: ejecuta `npm run dist`'); process.exit(1); }

/* el tablero: solo las tarjetas con datos y los gráficos de la galería */
const board = JSON.parse(read(dir + 'fx/galeria.json'));
board.nodes = board.nodes.filter(n => ['g-cards', 'g-charts'].includes(n.id) || ['g-cards', 'g-charts'].includes(n.parent));
const ids = new Set(board.nodes.map(n => n.id));
board.edges = (board.edges || []).filter(e => ids.has(e.from) && ids.has(e.to));

const tree = globalThis.GraphX.tree.fromPaths(['README.md', 'package.json', 'docs/guide.md', 'docs/api.md', 'src/index.ts', 'src/cart/cart.ts', 'src/cart/cart.test.ts', 'src/checkout/pay.ts', 'src/checkout/form.tsx', 'src/ui/button.tsx', 'src/ui/theme.css'], { root: T.repo, title: T.repo, lang });

const arch = JSON.parse(read(dir + 'fx/senales.json')); delete arch.theme;
const data = {
  lang, text: T, sample: sample(lang), signals: signals(lang),
  diagrams: {
    arch, board, tree,
    seq: { mermaid: read(dir + 'mermaid/sequence.mmd') }, cls: { mermaid: read(dir + 'mermaid/class.mmd') }, gantt: { mermaid: read(dir + 'mermaid/gantt.mmd') }
  }
};
const page = read('examples/temas/estudio.tpl.html')
  .replace(/__([a-zA-Z]+)__/g, (m, k) => (T[k] != null ? T[k] : k === 'lang' ? lang : m))
  .replace('/*ENGINE*/', () => bundle.replace(/<\/script/gi, '<\\/script'))
  .replace('/*DATA*/null', () => json(data));
fs.writeFileSync(out, page);
console.log(`✓ ${out} (${Math.round(Buffer.byteLength(page) / 1024)} KB, ${lang})`);
