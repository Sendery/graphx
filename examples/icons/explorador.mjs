/* Compone el explorador de iconos en un solo HTML, sin recursos externos.
 *   node examples/icons/explorador.mjs [salida.html]      (por defecto examples/iconos.html)
 * Solo lleva las formas, la biblioteca y los estilos: no necesita el motor de diagramas. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const script = f => read(f).replace(/<\/script/gi, '<\\/script');
const out = path.resolve(process.argv[2] || path.join(root, 'examples/iconos.html'));

const html = read('examples/icons/explorador.tpl.html')
  .replace('/*CSS*/', () => read('graphx.css').replace(/<\/style/gi, '<\\/style'))
  .replace('/*SHAPES*/', () => script('graphx-shapes.js'))
  .replace('/*ICONS*/', () => script('graphx-icons.js'));
fs.writeFileSync(out, html);
console.log(`✓ ${path.relative(process.cwd(), out)} · ${Math.round(html.length / 1024)} KB`);
