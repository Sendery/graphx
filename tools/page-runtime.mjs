/* El runtime de una página autocontenida: qué código lleva y cómo.
 *   const rt = await pageRuntime(spec, GraphX, { mode, extra, compress });
 *   rt.head · rt.block(json, atributos) · rt.tail · rt.what (para el resumen)
 *
 * mode  full    (defecto) lo que este spec necesita, sin red: ELK solo si su layout lo usa; sin conversores
 *       lite    lo mismo, con ELK de jsDelivr
 *       bundle  dist/graphx.bundle.min.js entero, para páginas que llaman a la API con otros diagramas
 *       dev     las fuentes sin minificar
 * compress: estilos, datos y código en un solo bloque gzip en base64 que la página descomprime al abrirse. */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { MODULES, PROFILES, ELK, CSS, VERSION, read, src, minName, byId, distFresh, pageModules, bootScript, inline } from './sources.mjs';

export const MODES = ['full', 'lite', 'bundle', 'dev'];

/* Se ejecuta en la página comprimida. Usa DecompressionStream y, si no existe, un inflate propio (RFC 1951). Escribe
   el JSON en su sitio y evalúa el código con un <script> creado a mano: no hace peticiones, así que vale en file://,
   en un iframe con sandbox="allow-scripts" y donde la CSP admita scripts en línea. Se incrusta con toString(). */
/* eslint-disable no-var */
export function inflateRaw(u, i) {
  var out = new Uint8Array(new DataView(u.buffer, u.byteOffset + u.length - 4, 4).getUint32(0, true)), o = 0, bit = 0, hold = 0;
  function bits(n) { while (bit < n) { hold |= u[i++] << bit; bit += 8; } var v = hold & (1 << n) - 1; hold >>>= n; bit -= n; return v; }
  function tree(len) {
    var count = new Uint16Array(16), at = new Uint16Array(16), sym = new Uint16Array(len.length), k;
    for (k = 0; k < len.length; k++) count[len[k]]++;
    count[0] = 0; for (k = 1; k < 16; k++) at[k] = at[k - 1] + count[k - 1];
    for (k = 0; k < len.length; k++) if (len[k]) sym[at[len[k]]++] = k;
    return { c: count, s: sym };
  }
  function read(t) { var code = 0, first = 0, index = 0, k = 1; for (; k < 16; k++) { code |= bits(1); var n = t.c[k]; if (code - n < first) return t.s[index + code - first]; index += n; first = first + n << 1; code <<= 1; } throw new Error('gzip'); }
  var LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  var DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], order = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  var last, type, lit, dist, k, n, s;
  do {
    last = bits(1); type = bits(2);
    if (!type) { hold = bit = 0; n = u[i] | u[i + 1] << 8; i += 4; out.set(u.subarray(i, i + n), o); o += n; i += n; continue; }
    if (type === 1) {
      lit = new Uint8Array(288); for (k = 0; k < 288; k++) lit[k] = k < 144 ? 8 : k < 256 ? 9 : k < 280 ? 7 : 8;
      lit = tree(lit); dist = tree(new Uint8Array(30).fill(5));
    } else {
      var nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, len = new Uint8Array(19), all = new Uint8Array(nl + nd);
      for (k = 0; k < nc; k++) len[order[k]] = bits(3);
      var ct = tree(len);
      for (k = 0; k < nl + nd;) { s = read(ct); if (s < 16) all[k++] = s; else { var v = s === 16 ? all[k - 1] : 0; n = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); while (n--) all[k++] = v; } }
      lit = tree(all.subarray(0, nl)); dist = tree(all.subarray(nl));
    }
    while ((s = read(lit)) !== 256) {
      if (s < 256) { out[o++] = s; continue; }
      n = LB[s -= 257] + bits(LX[s]); s = read(dist);
      var from = o - DB[s] - bits(s < 2 ? 0 : (s >> 1) - 1);
      while (n--) out[o++] = out[from++];
    }
  } while (!last);
  return out;
}
function unpack(inflate) {
  var box = document.getElementById('gx-z'), b = atob(box.textContent), n = b.length, u = new Uint8Array(n);
  while (n--) u[n] = b.charCodeAt(n);
  function run(text) {
    var p = text.split('\0'), js = document.createElement('script'), css = document.createElement('style');
    css.setAttribute('data-gx-css', p[0]); css.textContent = p[1]; document.head.appendChild(css);
    document.querySelector('script.gx-spec').textContent = p[2];
    box.remove(); js.textContent = p[3]; document.body.appendChild(js);
  }
  function own() { run(new TextDecoder().decode(inflate(u, 10))); }
  if (typeof DecompressionStream !== 'function') return own();
  new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text().then(run, own);
}

/* piezas compiladas: las de dist/ si está al día; si no, se compilan al vuelo con el esbuild local */
async function pieces(p, log, dist) {
  const D = f => fs.readFileSync(path.join(dist, f), 'utf8');
  if (distFresh(dist)) return { css: D('graphx.min.css').trim(), elk: p.elk ? D(ELK.min) : '', code: p.modules.map(id => D(minName(byId(id)))) };
  let c;
  try { const { compiler } = await import('./compile.mjs'); c = await compiler(); } catch (_) { return null; }
  log('dist/ no existe o no corresponde a las fuentes: compilo al vuelo (`npm run dist` lo pone al día)');
  return { css: await c.css(CSS), elk: p.elk ? (await c.elk()).code : '', code: await Promise.all(p.modules.map(async id => (await c.module(id)).code)) };
}

export async function pageRuntime(spec, GraphX, { mode = 'full', extra = [], compress = false, dist = src('dist'), log = () => { } } = {}) {
  if (!MODES.includes(mode)) throw new Error(`--mode ${mode} desconocido (válidos: ${MODES.join(', ')})`);
  const plain = (json, attrs) => `<div class="gx-host" data-gx${attrs}><script type="application/json" class="gx-spec">${json}</script></div>`;
  let p = mode === 'bundle' ? PROFILES.bundle : pageModules(spec, GraphX, extra);
  if (mode === 'lite') p = { ...p, elk: false };
  const got = mode === 'dev' ? null : await pieces(p, log, dist);
  if (!got) {
    if (mode !== 'dev') log('dist/ no está al día y falta esbuild (`npm install`): uso las fuentes (modo dev)');
    const tags = [read(ELK.file), ...MODULES.filter(m => m.bundle !== false).map(m => read(m.file))].map(t => `<script>${inline(t)}</script>`);
    return { head: `<style>${read(CSS)}</style>\n`, block: plain, tail: tags.join('\n') + '\n<script>GraphX.mountAll(document);</script>', what: 'fuentes' };
  }
  const js = `/*! GraphX ${VERSION} · https://github.com/Sendery/graphx */\n` + got.elk + got.code.join('') + (mode === 'bundle' ? bootScript(got.css) : 'GraphX.mountAll(document);') + '\n';
  const what = [p.elk ? 'con ELK' : 'sin ELK', ...p.modules.filter(id => byId(id).page !== undefined)].join(' + ');
  if (!compress) return { head: mode === 'bundle' ? '' : `<style data-gx-css="${VERSION}">${got.css}</style>\n`, block: plain, tail: `<script>${inline(js)}</script>`, what };
  let data = '';
  return {
    head: '', what: what + ', comprimida',
    block: (json, attrs) => { data = json; return plain('', attrs); },
    get tail() {
      if (/\0/.test(got.css + data + js)) throw new Error('un NUL en el contenido rompería la página comprimida');
      const z = zlib.gzipSync(Buffer.from([VERSION, got.css, data, js].join('\0')), { level: 9 });
      return `<script type="text/plain" id="gx-z">${z.toString('base64')}</script>\n<script>(${unpack})(${inflateRaw})</script>`;
    }
  };
}
