import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..');
const template=fs.readFileSync(path.join(here,'template.html'),'utf8');
const bundle=fs.readFileSync(path.join(root,'dist/graphx.bundle.min.js'),'utf8');
const html=template.replace('/* GRAPHX_RUNTIME */',()=>bundle.replace(/<\/script/gi,'<\\/script'));
fs.writeFileSync(path.join(here,'index.html'),html);console.log(`Structural demo: ${(Buffer.byteLength(html)/1024).toFixed(1)} KiB`);
