// Self-contained HTML, no bundler, CDN, fonts or runtime dependencies.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import scenarios from './data.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const script = source => source.replace(/<\/script/gi, '<\\/script');
let html = read('examples/visuals/demo.tpl.html')
  .replace('__STYLE__', () => read('graphx-visuals.css') + '\n' + read('examples/visuals/demo.css'))
  .replace('__DATA__', () => JSON.stringify(scenarios).replace(/</g, '\\u003c'))
  .replace('__ENGINE__', () => script(read('graphx-visuals.js')))
  .replace('__APP__', () => script(read('examples/visuals/demo.js')));
html = html.replace('__SIZE__', Math.ceil(Buffer.byteLength(html) / 1024) + ' KiB');
const dest = process.argv[2] || path.join(here, 'index.html');
fs.writeFileSync(dest, html);
console.log(`${dest}: ${(Buffer.byteLength(html) / 1024).toFixed(1)} KiB; gzip ${(zlib.gzipSync(html, { level: 9 }).length / 1024).toFixed(1)} KiB`);
