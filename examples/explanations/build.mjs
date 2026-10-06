import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const template = fs.readFileSync(path.join(here, 'template.html'), 'utf8');
// Bundle completo local: incluso el layout ELK funciona desconectado.
const result = template.replace('/* GRAPHX_JS */', () => read('dist/graphx.bundle.min.js').replace(/<\/script/gi, '<\\/script'));
fs.writeFileSync(path.join(here, 'index.html'), result);
console.log(`Demo offline: ${(Buffer.byteLength(result) / 1024).toFixed(1)} KiB`);
