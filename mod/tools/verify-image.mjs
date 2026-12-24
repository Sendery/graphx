#!/usr/bin/env node
/* La imagen del motor que enseñan Claude Desktop, el editor y los terminales con gráficos: el calor, el medidor, el
 * anillo y el progreso tienen que salir resueltos, porque rsvg no entiende variables de CSS ni `pathLength`.
 *   node mod/tools/verify-image.mjs        (necesita `node mod/build.mjs`) */
import path from 'path';
import { fileURLToPath } from 'url';
import { createEngine } from '../graphx-mod/server/engine.mjs';

let bad = 0;
const ok = (c, m) => { console.log(`  ${c ? '✓' : '✗'} ${m}`); if (!c) bad++; };
const engine = createEngine(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'graphx-mod'));
if (!engine) { console.error('✗ falta el mod montado: ejecuta `node mod/build.mjs`'); process.exit(1); }
const spec = {
  nodes: [
    { id: 'a', label: 'Pagos', heat: 80, progress: 40 },
    { id: 'g', label: 'CPU', shape: 'gauge', value: 30 },
    { id: 'd', label: 'Métodos', shape: 'donut', parts: [{ label: 'Tarjeta', value: 95 }, { label: 'Otros', value: 5 }] }
  ],
  edges: [], fx: { heat: { domain: [0, 100] }, progress: true }
};
await engine.render({ source: { kind: 'spec', spec }, patches: [], signs: [], banner: null, guide: { steps: [], at: -1, seq: 0 }, view: { seq: 0 } }, 1, { open: new Set(), close: new Set() });
for (const flat of [true, false]) {
  const { svg } = engine.svg('light', { flat, maxChars: Infinity }), how = flat ? 'imagen' : 'SVG';
  const dash = c => [...svg.matchAll(new RegExp(`<path[^>]*class="${c}[ "][^>]*>`, 'g'))].map(([m]) => (/pathLength/.test(m) ? NaN : +/stroke-dasharray:\s*([\d.]+)/.exec(m)[1]));
  const near = (a, b) => Math.abs(a - b) < .5, ring = 2 * Math.PI * 40;
  const [card, other] = dash('gx-dn-s');
  ok(near(card, ring * .942) && near(other, ring * .042), `${how}: el anillo reparte 95 y 5 (${card} y ${other} de ${ring.toFixed(1)})`);
  const [arc] = dash('gx-g-v'); ok(near(arc, Math.PI * 56 * .3), `${how}: el medidor llega al 30 % (${arc})`);
  const [pr] = dash('gx-pr-a'); ok(pr > 0, `${how}: el aro de progreso, en unidades reales (${pr})`);
  if (flat) { const f = /\.hh-\w+ \.gx-hb rect\{fill:([^;}]+)/.exec(svg); ok(f && /^(#|rgb|hsl)/.test(f[1].trim()), `${how}: la etiqueta de calor tiene su color (${f && f[1]})`); }
}
console.log(bad ? `\n${bad} fallos` : '\n✓ imagen correcta');
process.exit(bad ? 1 : 0);
