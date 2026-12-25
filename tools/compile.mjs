/* Compila las piezas de GraphX en memoria con el esbuild local (devDependencies): sin red y en torno a un segundo.
 *   const c = await compiler();  await c.module('core');  await c.elk();  await c.css('graphx.css');  await c.esm('mermaid') */
import { read, source, byId, ELK, VERSION } from './sources.mjs';

const TARGET = 'es2019';
/* los estilos que un módulo lleva dentro (const CSS = `…`): esbuild no entra en una plantilla */
const packCSS = s => s.replace(/const CSS = `([\s\S]*?)`;/g, (_, css) => 'const CSS = `' + css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{};,>])\s*/g, '$1').replace(/([{;])([a-z-]+):\s+/g, '$1$2:').replace(/;}/g, '}').trim() + '`;');

export const ELK_NOTICE = `/*! ELK ${ELK.version} (elkjs) · Copyright (c) Kiel University and others · EPL-2.0 OR GPL-3.0-or-later · https://github.com/kieler/elkjs
 * Modificado para GraphX: solo el algoritmo «layered». Fuente original y modificación (vendor/elk.bundled.js,
 * vendor/graphx-elk.js, tools/elk-slim.mjs): https://github.com/Sendery/graphx */\n`;

export async function compiler({ sourcemap = false } = {}) {
  let esbuild;
  try { esbuild = await import('esbuild'); } catch (_) { throw new Error('falta esbuild: ejecuta `npm install` (está en devDependencies)'); }
  const opts = { minify: true, target: TARGET, legalComments: 'none', logLevel: 'silent' };
  const js = async (code, file, more) => {
    const r = await esbuild.transform(code, Object.assign({}, opts, { sourcefile: file }, sourcemap ? { sourcemap: 'external', sourcesContent: true } : {}, more));
    return { code: r.code.trim() + '\n', map: r.map || null };
  };
  let elk = null;
  return {
    version: esbuild.version,
    module: id => js(packCSS(source(byId(id))), byId(id).file),
    css: async f => (await esbuild.transform(read(f), { minify: true, loader: 'css', logLevel: 'silent' })).code.trim(),
    text: (code, more) => js(code, 'inline.js', more),
    /* módulo ESM: el mismo código, que sigue registrándose en globalThis.GraphX, y su API como exports con nombre.
       `module` no existe en ESM; quitarlo evita que un bundler lo tome por CommonJS */
    esm: async id => {
      const m = byId(id), api = m.api || [id];
      const need = m.needs || [], deps = need.length ? need.map(n => `import { ${n} } from './${n}.mjs';\n`).join('') + `Object.assign(globalThis.GraphX, { ${need.join(', ')} });\n` : '';
      const code = deps + packCSS(source(m)) + `\nexport const { ${api.join(', ')} } = globalThis.GraphX;\n` + (id === 'core' ? 'export const GraphX = globalThis.GraphX;\n' : '');
      return (await js(code, m.file, { format: 'esm', define: { module: 'undefined' }, sourcemap: false })).code;
    },
    /* ELK reducido y perezoso; `raw`: solo ELK reducido, para compararlo con el original */
    elk: async ({ raw = false } = {}) => {
      const { slimELK } = await import('./elk-slim.mjs');
      elk = elk || slimELK(read(ELK.file));
      if (raw) return { code: elk.code, stats: elk.stats };
      const r = await js(read(ELK.wrapper).replace('/*__ELK__*/', () => elk.code + ';'), ELK.wrapper);
      return Object.assign(r, { code: ELK_NOTICE + r.code, stats: elk.stats });
    },
    VERSION
  };
}
