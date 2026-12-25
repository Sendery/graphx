#!/usr/bin/env node
/* Genera la biblioteca de Excalidraw (excalidraw/) desde el motor: mismas formas, iconos, colores y layouts.
   No lee nada de fuera del repositorio ni depende de la hora: dos ejecuciones dan los mismos ficheros. */
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { gzipSync } from 'zlib';
import { createEngine } from './excalidraw/engine.mjs';
import { pieces, readSpec } from './excalidraw/pieces.mjs';
import { EXAMPLES } from './excalidraw/catalog.mjs';
import { sceneOf, sequenceOf } from './excalidraw/scene.mjs';

export const ROOT = fileURLToPath(new URL('../excalidraw/', import.meta.url));
const SOURCE = 'https://github.com/Sendery/graphx';
/* área → fichero; el principal es el que se importa siempre */
export const FILES = { principal: 'graphx', tarjetas: 'graphx-tarjetas', plantillas: 'graphx-plantillas', iconos: 'graphx-iconos', temas: 'graphx-temas', packs: 'graphx-packs', 'agent-flow': 'graphx-agent-flow' };

/* una pieza por línea: el diff dice cuáles cambian */
const library = items => `{"type":"excalidrawlib","version":2,"source":${JSON.stringify(SOURCE)},"libraryItems":[\n${items.map(i => JSON.stringify({ id: i.id, status: 'published', created: 1, name: i.name, elements: i.els })).join(',\n')}\n]}\n`;
const document = (els, bg) => `{"type":"excalidraw","version":2,"source":${JSON.stringify(SOURCE)},"elements":[\n${els.map(e => JSON.stringify(e)).join(',\n')}\n],"appState":{"viewBackgroundColor":${JSON.stringify(bg)},"gridSize":null},"files":{}}\n`;

/* ruta relativa a excalidraw/ → contenido */
export async function generate() {
  const engine = createEngine();
  try {
    const { out, draw, af } = await pieces(engine), files = new Map();
    for (const [area, name] of Object.entries(FILES)) files.set(name + '.excalidrawlib', library(out.filter(i => i.file === area)));
    for (const [name, { from, flow, width }] of Object.entries(EXAMPLES)) {
      const spec = readSpec(engine.GraphX, from), prefix = 'gx.ejemplo-' + name;
      const s = from === 'agent-flow.json' ? af.scene(spec, prefix) : await draw(spec, { prefix, width }, flow ? (m, G, o) => { m.inst.showView('flow:' + spec.flows[0].id); return sequenceOf(m, o); } : sceneOf);
      files.set(`examples/${name}.excalidraw`, document(s.els, s.bg));
    }
    return { files, items: out };
  } finally { engine.close(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { files, items } = await generate(), kb = n => `${(n / 1024).toFixed(0)} KB`;
  for (const [name, text] of files) {
    const file = path.join(ROOT, name), area = Object.keys(FILES).find(k => FILES[k] + '.excalidrawlib' === name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text);
    console.log(`${name.padEnd(36)} ${(area ? items.filter(i => i.file === area).length + ' piezas' : '').padEnd(12)} ${kb(Buffer.byteLength(text)).padStart(8)}  gzip ${kb(gzipSync(text, { level: 9 }).length)}`);
  }
  process.exit(0);
}
