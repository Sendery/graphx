/* Tiempo de medida y construcción del árbol SVG en Node, sin layout ni navegador.
 * Ejecutar con node tools/bench-shapes.mjs. Las pruebas funcionales verifican el
 * número de elementos, los tiempos solo sirven para comparar en el mismo equipo. */
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import '../graphx-shapes.js';

const { nodes } = JSON.parse(readFileSync(new URL('../examples/fx/compra.json', import.meta.url)));
const shapes = globalThis.GraphX.shapes, ctx = { lang: 'es', dir: 'right' };
const rows = nodes.find(n => n.shape === 'diverging');
const cases = [...new Set(nodes.map(n => n.shape))].map(k => nodes.find(n => n.shape === k));
cases.push({ ...rows, parts: Array.from({ length: 5000 }, (_, i) => rows.parts[i % rows.parts.length]) });
const elements = tree => tree.children.reduce((sum, c) => sum + 1 + elements(c), 0);
const count = 5000, samples = 9;
console.log('Mediana de %d tandas de %d piezas con %s', samples, count, process.version);
for (const n of cases) {
  const ms = [];
  let tree;
  for (let run = -2; run < samples; run++) {
    const start = performance.now();
    for (let i = 0; i < count; i++) {
      const lay = shapes.measure(n, ctx);
      tree = shapes.render(n, lay.w, lay.h, ctx, lay);
    }
    if (run >= 0) ms.push(performance.now() - start);
  }
  const median = ms.sort((a, b) => a - b)[Math.floor(samples / 2)];
  const label = n.shape + (n.parts ? ' (' + n.parts.length + ')' : '');
  console.log(label.padEnd(18), (median * 1000 / count).toFixed(2), 'µs/pieza ·', elements(tree), 'elementos SVG');
}
