/* Vuelca el SVG de una profundidad dada, sin foco, para mirarlo rasterizado.
 * Con un JSON solo de secuencia (`graphTab: false`) vuelca la secuencia. */
import { JSDOM } from 'jsdom'; import fs from 'fs';
const [, , file, depth, out, dir] = process.argv;
const dom = new JSDOM(fs.readFileSync(file, 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true,
  beforeParse(w) { w.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }); w.HTMLCanvasElement.prototype.getContext = () => null; } });
const w = dom.window; await new Promise(r => w.addEventListener('load', r));
const host = w.document.querySelector('[data-gx]'), gx = host._gx;
await gx.ready;
const seq = gx.state.view !== 'graph';
if (!seq) { if (dir) await gx.setDirection(dir); await gx.expandTo(+depth); }
await new Promise(r => setTimeout(r, 900));
const svg = host.querySelector(seq ? '.gx-svg.gx-seq' : '.gx-svg:not(.gx-seq)').cloneNode(true), b = seq ? gx.state.seq.bbox : gx.state.bbox;
svg.querySelector('.gx-world').setAttribute('transform', '');
/* fuera del host, la regla que oculta la vista de secuencia (.gx-seq) ya no tiene quien la anule */
if (seq) svg.setAttribute('style', 'display:block');
/* el rótulo de un contenedor visto de lejos (graphx-fx) solo se ve con la cámara alejada, y el volcado
   va a escala 1 (sin cámara); su CSS no viaja con el SVG: se quita en vez de quedar flotando */
svg.querySelectorAll('.gx-lodt').forEach(t => t.remove());
svg.setAttribute('class', svg.getAttribute('class') + ' ' + [...host.classList].filter(c => c.startsWith('gx-framed')).join(' '));
svg.setAttribute('viewBox', `${b.x} ${b.y} ${b.w} ${b.h}`); svg.setAttribute('width', b.w); svg.setAttribute('height', b.h); svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
/* la paleta de la instancia (colores declarados en el JSON) viaja con el SVG para poder rasterizarlo */
const inst = host.querySelector('style'); if (inst) svg.setAttribute('data-gx-theme', inst.textContent);
fs.writeFileSync(out, svg.outerHTML); console.log(out, Math.round(b.w) + '×' + Math.round(b.h)); process.exit(0);
