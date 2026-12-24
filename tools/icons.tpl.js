/* GraphX · biblioteca de iconos por áreas de conocimiento.
 *
 * FICHERO GENERADO por tools/build-icons.mjs a partir de tools/icon-catalog.mjs. No lo edites a mano.
 *
 * Es opcional: el núcleo no la lleva. Hay dos maneras de usarla:
 *   - cargar este fichero en la página, y todos los nombres valen en `icon`;
 *   - incrustar en el JSON solo los iconos que usa: `GraphX.iconLib.embed(spec)` (es lo que hace
 *     graphx-build.mjs). La página resultante no necesita este fichero.
 *
 *   GraphX.iconLib.areas                      → [{ id, es, en, names }]
 *   GraphX.iconLib.names                      → todos los nombres, sin los propios de GraphX
 *   GraphX.iconLib.resolve('juzgado')         → 'court' (nombre, sinónimo es/en, con o sin acentos) o null
 *   GraphX.iconLib.get(name)                  → { o, i, s } trazados: contorno, detalle y silueta, en 24×24
 *   GraphX.iconLib.info(name)                 → { name, area, es: [...], en: [...] }
 *   GraphX.iconLib.search(texto, { area, limit })  → nombres, del más al menos parecido
 *   GraphX.iconLib.suggest(name, max)         → nombres parecidos a uno que no existe
 *   GraphX.iconLib.pick(spec, extra)          → { nombre: trazados } de los iconos que usa el JSON
 *   GraphX.iconLib.embed(spec, extra)         → el mismo JSON con ellos en `iconData`
 *
 * Los trazos proceden de Hugeicons (@hugeicons/core-free-icons), con licencia MIT; las siluetas se
 * derivan de ellos. El aviso completo está en `GraphX.iconLib.license` y en vendor/hugeicons.LICENSE.md. */
(function (root, factory) {
  const api = factory(root);
  /* siempre en GraphX, también con un empaquetador: las formas buscan aquí la biblioteca */
  root.GraphX = Object.assign(root.GraphX || {}, { iconLib: api });
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const LICENSE = `MIT License

Copyright (c) 2025 Hugeicons

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;
  /* cada icono: contorno | detalle | silueta | sinónimos en español | sinónimos en inglés */
/*DATA*/

  const slug = s => String(s).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const RAW = new Map(), ALIAS = new Map(), INFO = new Map();
  const areas = AREAS.map(([id, es, en, icons]) => {
    for (const name of Object.keys(icons)) {
      const p = icons[name].split('|'), info = { name, area: id, es: p[3].split(','), en: p[4].split(',') };
      RAW.set(name, p); INFO.set(name, info);
      info.es.concat(info.en).forEach(a => ALIAS.set(slug(a), name));
    }
    return { id, es, en, names: Object.keys(icons) };
  });
  for (const name of Object.keys(NATIVE)) RAW.set(name, NATIVE[name].split('|'));
  const isNative = name => Object.prototype.hasOwnProperty.call(NATIVE, name);

  /* admite el prefijo de una colección ajena (`fa:truck`, `mdi:truck`), como lo escribe Mermaid */
  function resolve(name) {
    if (typeof name !== 'string' || !name) return null;
    if (RAW.has(name)) return name;
    const k = slug(name.replace(/^[\w-]+:(fa-)?/, ''));
    return RAW.has(k) ? k : ALIAS.get(k) || null;
  }
  /* `k` marca un nombre propio de GraphX: solo se usa cuando la pieza elige un estilo */
  function get(name) {
    const id = resolve(name); if (!id) return null;
    const p = RAW.get(id), d = { o: p[0], i: p[1], s: p[2] };
    if (isNative(id)) d.k = 1;
    return d;
  }
  const info = name => { const id = resolve(name); return id ? INFO.get(id) || { name: id, area: 'graphx', es: [], en: [] } : null; };

  const WORDS = new Map(areas.flatMap(a => a.names.map(n => {
    const x = INFO.get(n);
    return [n, { name: n, words: [n].concat(x.es, x.en).map(slug), area: slug(a.es + ' ' + a.en) }];
  })));
  function search(text, opt) {
    opt = opt || {};
    const terms = slug(text || '').split('-').filter(Boolean), whole = terms.join('-'), hits = [];
    let any = 0;
    for (const [name, w] of WORDS) {
      if (opt.area && INFO.get(name).area !== opt.area) continue;
      let score = 0, missing = 0;
      for (const t of terms) {
        let best = 0;
        w.words.forEach((word, i) => {
          const own = i ? 0 : 3;
          if (word === t || word === whole) best = Math.max(best, 12 + own);
          else if (word.startsWith(t)) best = Math.max(best, 8 + own);
          else if (word.includes('-' + t)) best = Math.max(best, 6 + own);
          else if (t.length > 2 && word.includes(t)) best = Math.max(best, 3 + own);
        });
        if (!best && t.length > 2 && ('-' + w.area).includes('-' + t)) best = 1;
        if (!best && t.length > 4 && t.endsWith('s') && w.words.some(word => ('-' + word + '-').includes('-' + t.replace(/e?s$/, '')))) best = 5;
        if (!best) missing++;
        score += best;
      }
      if (missing < Math.max(1, terms.length)) { hits.push([score, name, missing]); if (!missing) any++; }
    }
    /* se piden todas las palabras; si ningún icono las tiene todas, valen los que tengan alguna */
    if (any) hits.splice(0, hits.length, ...hits.filter(h => !h[2]));
    /* sin texto se respeta el orden del catálogo */
    if (terms.length) hits.sort((a, b) => b[0] - a[0]);
    return hits.slice(0, opt.limit || Infinity).map(h => h[1]);
  }

  /* distancia de edición con intercambio de vecinas, cortada en `max` */
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let two, one = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      for (let j = 1; j <= b.length; j++) {
        row[j] = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], two[j - 2] + 1);
      }
      two = one; one = row;
    }
    return one[b.length];
  }
  function suggest(name, max) {
    const k = slug(String(name).replace(/^[\w-]+:(fa-)?/, '')), best = new Map(); if (!k) return [];
    const limit = Math.max(1, Math.floor(k.length / 3));
    const see = (word, target) => {
      let d = distance(k, word, limit);
      if (d > limit) d = k.length > 3 && (word.startsWith(k) || k.startsWith(word) && word.length > 3) ? limit : Infinity;
      if (d < (best.has(target) ? best.get(target) : Infinity)) best.set(target, d);
    };
    RAW.forEach((_, n) => see(n, n)); ALIAS.forEach((n, a) => see(a, n));
    /* un nombre compuesto que no existe suele contener uno que sí: `delivery-van` → truck */
    if (!best.size) k.split('-').filter(t => t.length > 2).forEach(t => search(t, { limit: 3 }).forEach((n, i) => best.set(n, 10 + i)));
    return [...best].sort((a, b) => a[1] - b[1]).slice(0, max || 3).map(e => e[0]);
  }

  const styled = s => s && s !== 'relief';
  function pick(spec, extra) {
    const out = {}, own = (spec && spec.icons) || {}, shapes = (root.GraphX || {}).shapes;
    const facet = k => shapes ? shapes.hasFacet(k) : isNative(k);
    const add = (name, style) => {
      if (typeof name !== 'string' || !name || Object.prototype.hasOwnProperty.call(own, name) || out[name]) return;
      /* los propios ya los dibuja el núcleo: solo hace falta el trazo si se pide otro estilo */
      if (isNative(name) && !(facet(name) ? styled(style) : style)) return;
      const d = get(name); if (d) out[name] = d;
    };
    const root1 = (spec && spec.iconStyle) || '';
    const walk = v => {
      if (!v || typeof v !== 'object') return;
      if (Array.isArray(v)) { v.forEach(walk); return; }
      if (typeof v.icon === 'string') add(v.icon, v.iconStyle || root1);
      for (const k of Object.keys(v)) if (k !== 'icons' && k !== 'iconData') walk(v[k]);
    };
    walk(spec);
    ((spec && spec.nodes) || []).forEach(n => { if (!n.icon) add(n.kind || 'other', n.iconStyle || root1); });
    (extra || []).forEach(n => add(n, 'line'));
    return out;
  }
  function embed(spec, extra) {
    const data = pick(spec, extra);
    if (!Object.keys(data).length) return spec;
    return Object.assign({}, spec, { iconData: Object.assign({ $: 'Hugeicons, MIT, (c) 2025 Hugeicons' }, spec.iconData, data) });
  }

  return { areas, names: [...INFO.keys()], license: LICENSE, resolve, has: n => !!resolve(n), get, info, search, suggest, pick, embed };
});
