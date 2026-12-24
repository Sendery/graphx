/* GraphX · temas.
 *
 * Un módulo opcional: doce temas completos, cada uno en claro y en oscuro, y la forma de hacer uno propio
 * a partir de dos a cuatro colores de marca. Un tema es más que una paleta: fondo del lienzo, tipografía del
 * sistema, radios, grosor, sombra, cabeceras de grupo y trazo de las conexiones.
 *
 *   theme: "atardecer"                              uno de la casa (también por su nombre en inglés: "sunset")
 *   theme: { name: "pop", mode: "dark" }            fijado en oscuro, diga lo que diga la página
 *   theme: { brand: ["#5b2be0", "#ff7a59"] }        de los colores de una marca
 *   theme: { name: "menta", light: { accent: "#…" } }   uno de la casa con algún token cambiado
 *   theme: { light: {…}, dark: {…} }                solo tokens, como siempre
 *
 * El contraste se calcula, no se confía: las semillas de abajo pasan por `derive`, que mueve la claridad de
 * cada color (en OKLCH, sin tocar el tono) hasta que el texto llega a 4,5:1 y los gráficos a 3:1 sobre todos
 * los fondos en los que se pintan. `check(tema)` devuelve lo que no cumple.
 *
 * Sin dependencias ni recursos externos: las fuentes son pilas del sistema.   */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GraphX = Object.assign(root.GraphX || {}, { themes: api });
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  /* ---------- color ---------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const NAMED = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', orange: '#ffa500', purple: '#800080', teal: '#008080', gray: '#808080', grey: '#808080', yellow: '#ffff00', pink: '#ffc0cb', navy: '#000080', tomato: '#ff6347', crimson: '#dc143c', gold: '#ffd700', indigo: '#4b0082', coral: '#ff7f50', salmon: '#fa8072', steelblue: '#4682b4', seagreen: '#2e8b57', royalblue: '#4169e1', slategray: '#708090' };
  /* [r, g, b, a] con r, g, b de 0 a 1; null si no se sabe leer (un oklch() del autor, por ejemplo) */
  function parse(v) {
    if (Array.isArray(v)) return v;
    if (typeof v !== 'string') return null;
    let c = v.trim().toLowerCase(); c = NAMED[c] || c;
    let m = c.match(/^#([0-9a-f]{3,8})$/);
    if (m) {
      let h = m[1]; if (h.length === 3 || h.length === 4) h = h.replace(/./g, '$&$&');
      if (h.length !== 6 && h.length !== 8) return null;
      return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).concat(h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1);
    }
    m = c.match(/^(rgb|hsl)a?\(([^)]+)\)$/);
    if (!m) return null;
    const p = m[2].split(/[\s,/]+/).filter(Boolean), al = p[3] == null ? 1 : /%$/.test(p[3]) ? parseFloat(p[3]) / 100 : +p[3];
    if (m[1] === 'rgb') return p.slice(0, 3).map(x => /%$/.test(x) ? parseFloat(x) / 100 : +x / 255).concat(al);
    const H = ((parseFloat(p[0]) % 360) + 360) % 360, S = parseFloat(p[1]) / 100, L = parseFloat(p[2]) / 100, k = n => (n + H / 30) % 12, q = S * Math.min(L, 1 - L);
    return [0, 8, 4].map(n => L - q * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))).concat(al);
  }
  const hex = c => '#' + c.slice(0, 3).map(v => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
  const lin = v => (v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4));
  const gam = v => (v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055);
  const lum = c => { const p = parse(c); return .2126 * lin(p[0]) + .7152 * lin(p[1]) + .0722 * lin(p[2]); };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  /* mezcla en sRGB, como `color-mix(in srgb, a k, b)`, y composición de un color translúcido sobre su fondo */
  const mix = (a, b, k) => { const x = parse(a), y = parse(b); return hex([0, 1, 2].map(i => x[i] * k + y[i] * (1 - k))); };
  const over = (a, b) => { const x = parse(a); return x[3] >= 1 ? hex(x) : mix(x, b, x[3]); };
  const alpha = (c, a) => { const p = parse(c); return `rgba(${p.slice(0, 3).map(v => Math.round(v * 255)).join(', ')}, ${a})`; };
  function toLab(c) {
    const [r, g, b] = parse(c).slice(0, 3).map(lin);
    const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
  }
  const toLch = c => { const [L, a, b] = toLab(c); return { L, C: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180 / Math.PI) + 360) % 360 }; };
  function lchRaw(L, C, h) {
    const a = C * Math.cos(h * Math.PI / 180), b = C * Math.sin(h * Math.PI / 180);
    const l = Math.pow(L + .3963377774 * a + .2158037573 * b, 3), m = Math.pow(L - .1055613458 * a - .0638541728 * b, 3), s = Math.pow(L - .0894841775 * a - 1.291485548 * b, 3);
    return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
  }
  /* un color fuera de sRGB pierde croma, no tono */
  function lch(L, C, h) {
    L = clamp(L, 0, 1);
    for (let k = 0; k < 40; k++) { const c = lchRaw(L, C, h); if (c.every(v => v >= -.0005 && v <= 1.0005)) return hex(c.map(v => gam(clamp(v, 0, 1)))); C *= .92; }
    return hex(lchRaw(L, 0, h).map(v => gam(clamp(v, 0, 1))));
  }
  const dE = (a, b) => { const x = toLab(a), y = toLab(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  /* visión dicromática (Machado, 2009), para medir la paleta como la ve quien no distingue un par de tonos */
  const CVD = {
    protan: [.152286, 1.052583, -.204868, .114503, .786281, .099216, -.003882, -.048116, 1.051998],
    deutan: [.367322, .860646, -.227968, .280085, .672501, .047413, -.01182, .04294, .968881],
    tritan: [1.255528, -.076749, -.178779, -.078411, .930809, .147602, .004733, .691367, .3039]
  };
  const simulate = (c, kind) => { const m = CVD[kind]; if (!m) return hex(parse(c)); const p = parse(c).slice(0, 3).map(lin); return hex([0, 3, 6].map(i => gam(clamp(m[i] * p[0] + m[i + 1] * p[1] + m[i + 2] * p[2], 0, 1)))); };

  /* mueve la claridad de un color hasta que contrasta `min` con todos los fondos; el tono no cambia */
  function ensure(color, bgs, min) {
    const ok = c => bgs.every(b => contrast(c, b) >= min);
    const c0 = hex(parse(color)); if (ok(c0)) return c0;
    const o = toLch(c0), dark = bgs.reduce((a, b) => a + lum(b), 0) / bgs.length < .18, best = [];
    for (const dir of dark ? [1, -1] : [-1, 1]) for (let i = 1; i <= 200; i++) {
      const L = o.L + dir * i * .005; if (L < 0 || L > 1) break;
      const c = lch(L, o.C, o.h); if (ok(c)) return c; best.push(c);
    }
    return best.concat('#000000', '#ffffff').sort((a, b) => Math.min(...bgs.map(x => contrast(b, x))) - Math.min(...bgs.map(x => contrast(a, x))))[0];
  }
  /* texto sobre un relleno: el blanco si llega, si no un casi negro; uno de los dos siempre pasa de 4,5 */
  const on = c => (contrast('#ffffff', c) >= 4.5 ? '#ffffff' : contrast('#10131a', c) >= 4.5 ? '#10131a' : '#000000');

  /* ---------- tipografías del sistema ---------- */
  const FONTS = {
    sans: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    serif: '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, "Noto Serif", serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "DejaVu Sans Mono", monospace',
    rounded: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", Nunito, Quicksand, system-ui, sans-serif',
    humanist: '"Gill Sans", "Gill Sans MT", Optima, Candara, "Noto Sans", system-ui, sans-serif',
    geometric: '"Avenir Next", Avenir, "Century Gothic", Montserrat, "URW Gothic", system-ui, sans-serif',
    technical: 'Bahnschrift, "DIN Alternate", "Barlow", "Roboto Condensed", "Helvetica Neue", system-ui, sans-serif',
    hand: '"Chalkboard SE", "Segoe Print", "Comic Neue", "Comic Sans MS", system-ui, sans-serif'
  };
  const fontOf = f => FONTS[f] || (typeof f === 'string' && /^[\w\s"',.-]{2,200}$/.test(f) ? f : null);

  /* ---------- los temas ----------
     `r` radio de tarjeta · `gr` de grupo · `sw` grosor del contorno · `ew` de la conexión · `tint` cuánto color
     entra en el relleno · `sh` [dx, dy, opacidad] de la sombra (una copia de la tarjeta, sin filtros) · `cv` fondo
     del lienzo · `head` cabecera de grupo: band (franja suave), solid (del color), rule (filete) · `ink` contornos
     del color de la tinta · `edge` source (la conexión toma el color de donde sale) o gradient (origen → destino)
     · `lab` etiqueta de conexión: pill, box, plain · `heat` escala del mapa de calor. Las semillas de color van en `light` y `dark`; p, la paleta. */
  const DEF = {
    editorial: {
      en: 'editorial', label: ['Editorial', 'Editorial'], about: ['Papel cálido, serifa y filetes finos, como una doble página', 'Warm paper, serif type and thin rules, like a printed spread'],
      font: 'serif', r: 0, gr: 0, sw: 1, ew: 1.3, tint: .05, cv: 'plain', head: 'rule', lab: 'plain',
      light: { canvas: '#fbf7ee', card: '#fffdf8', ink: '#1c1814', accent: '#a8201a', p: ['#1f4e79', '#b3261e', '#4d7c3a', '#96690a', '#6b3f7c', '#127a72', '#c2571a', '#a0336b'] },
      dark: { canvas: '#15120e', card: '#1e1a15', ink: '#f4ecdf', accent: '#ff8d77', p: ['#8ab4e0', '#ff8d77', '#a5c882', '#e3b75c', '#c8a2dc', '#6fcabf', '#f0a068', '#ea93bb'] }
    },
    milimetrado: {
      en: 'graph-paper', label: ['Papel milimetrado', 'Graph paper'], about: ['Cuadrícula de delineante, rotulación técnica y lápiz rojo', 'Drafting grid, technical lettering and a red pencil'],
      font: 'technical', r: 2, gr: 2, sw: 1.4, ew: 1.5, tint: .08, cv: 'mm', head: 'rule', dash: 1, ink: true, lab: 'box',
      light: { canvas: '#f6fbf7', card: '#ffffff', ink: '#12324a', accent: '#c93a17', grid: '#4fa58a', p: ['#1f5fa8', '#c93a17', '#0f7d5c', '#7a4fb0', '#a86a00', '#0a7f94', '#b5307a', '#5c7a1f'] },
      dark: { canvas: '#0d2423', card: '#133130', ink: '#e4f5ee', accent: '#ff9470', grid: '#5cc3a4', p: ['#7fb9f5', '#ff9470', '#6fdcb0', '#c3a3f5', '#f0c060', '#5fd4e6', '#f596c6', '#b9d870'] }
    },
    atardecer: {
      en: 'sunset', label: ['Atardecer', 'Sunset'], about: ['Cielo de última hora: coral, magenta y violeta en degradado', 'Late sky: coral, magenta and violet gradients'],
      font: 'geometric', r: 14, gr: 18, sw: 1.2, ew: 2, tint: .13, sh: [0, 4, .12], cv: 'glow', head: 'band', edge: 'gradient', lab: 'pill',
      light: { canvas: '#fff3ea', card: '#fffaf6', ink: '#3a1a38', accent: '#b8285f', glow: ['#ffb38a', '#ff9fb8', '#c9b0ff'], p: ['#dd4f38', '#a32f94', '#6f48c9', '#b86e00', '#2b74ad', '#cf2f68', '#35805f', '#8a573a'] },
      dark: { canvas: '#1b0f27', card: '#281738', ink: '#ffeee6', accent: '#ff8fa8', glow: ['#a8421f', '#8f2465', '#46289c'], p: ['#ff8a6b', '#ec7fd9', '#b39bff', '#ffc061', '#7dbdf0', '#ff7fa5', '#7fd4a8', '#e0a987'] }
    },
    menta: {
      en: 'mint', label: ['Menta', 'Mint'], about: ['Fresco y redondeado, con rellenos suaves', 'Fresh and rounded, with soft fills'],
      font: 'rounded', r: 18, gr: 24, sw: 1.2, ew: 2, tint: .14, sh: [0, 3, .08], cv: 'dots', head: 'band', lab: 'pill',
      light: { canvas: '#e9f8f1', card: '#ffffff', ink: '#0f352b', accent: '#0a7357', p: ['#0c8f6a', '#2580c4', '#e05f42', '#8260d6', '#a87f00', '#d64f90', '#5b8a1c', '#128898'] },
      dark: { canvas: '#0a1d18', card: '#123029', ink: '#e3fbf1', accent: '#5fe3b8', p: ['#4fdcae', '#76bdf5', '#ff9c84', '#b9a2ff', '#f0cb52', '#ff95c4', '#aadb6c', '#5cd6e4'] }
    },
    pizarra: {
      en: 'chalkboard', label: ['Pizarra', 'Chalkboard'], about: ['Rotulador sobre pizarra blanca; tiza de colores en la verde', 'Marker on a whiteboard; coloured chalk on the green one'],
      font: 'hand', r: 9, gr: 12, sw: 2, ew: 2.3, tint: .06, cv: 'smudge', head: 'rule', dash: 1, lab: 'plain',
      light: { canvas: '#f6f8f9', card: '#ffffff', ink: '#1d2b33', accent: '#1460b8', p: ['#1460b8', '#cf2a2a', '#157f3f', '#c26200', '#7338b5', '#0a7f8d', '#b82a76', '#6f6000'] },
      dark: { canvas: '#1d3a32', card: '#22433a', ink: '#f7f4e8', accent: '#ffe28f', p: ['#a6dbff', '#ffa8a0', '#b9f0a6', '#ffcb8f', '#dfbbff', '#8fefdf', '#ffb5dc', '#ffe98f'] }
    },
    terminal: {
      en: 'terminal', label: ['Terminal', 'Terminal'], about: ['Monoespaciada y vídeo inverso; papel continuo en claro', 'Monospaced with reverse video; continuous-feed paper in light mode'],
      font: 'mono', r: 0, gr: 0, sw: 1.2, ew: 1.5, tint: .08, cv: 'scan', head: 'solid', lab: 'box',
      light: { canvas: '#f4f7ec', card: '#fdfff8', ink: '#12301d', accent: '#0a6a2c', grid: '#8fc79b', p: ['#0a7a34', '#00748f', '#8f6500', '#a32a86', '#b8351c', '#3d55b8', '#5f7300', '#7445b5'] },
      dark: { canvas: '#050b06', card: '#0a140c', ink: '#c4f7cd', accent: '#45ff83', grid: '#45ff83', p: ['#45ff83', '#4fd6ff', '#ffcf5c', '#ff86dd', '#ff8a70', '#a3b6ff', '#dcf55f', '#cba8ff'] }
    },
    pop: {
      en: 'pop', label: ['Pop', 'Pop'], about: ['Contornos negros, sombra dura y color a manchas', 'Black outlines, hard shadows and blocks of colour'],
      font: 'geometric', r: 10, gr: 14, sw: 2.2, ew: 2.4, tint: .42, sh: [4, 5, 1], cv: 'halftone', head: 'solid', ink: true, lab: 'box',
      light: { canvas: '#fff0b8', card: '#ffffff', ink: '#141216', accent: '#c4006a', grid: '#f0b400', p: ['#ff4d5e', '#2f6bff', '#00a06a', '#e07800', '#a13dff', '#0097b8', '#e83fa8', '#6d8c00'] },
      dark: { canvas: '#17132e', card: '#231d42', ink: '#ffffff', accent: '#ff7ac2', grid: '#6d4dff', shadow: '#000000', p: ['#ff7381', '#7ba4ff', '#3ddba0', '#ffb347', '#c58cff', '#45d3f0', '#ff85d0', '#c3e04a'] }
    },
    metro: {
      en: 'subway', label: ['Metro', 'Subway'], about: ['Líneas gruesas del color de su origen, como un plano de transporte', 'Thick lines in the colour of their origin, like a transit map'],
      font: 'humanist', r: 12, gr: 16, sw: 2.6, ew: 5, tint: 0, cv: 'plain', head: 'solid', edge: 'source', ink: true, lab: 'pill',
      light: { canvas: '#f7f7f5', card: '#ffffff', ink: '#14143a', accent: '#0a2ea8', p: ['#d6231e', '#0a4bc4', '#00833a', '#9b0c5e', '#d95f00', '#0088b8', '#8a5a14', '#6b4aa8'] },
      dark: { canvas: '#0f1220', card: '#181c2e', ink: '#f5f6ff', accent: '#8fb0ff', p: ['#ff6f66', '#7aa5ff', '#4fd488', '#f07ab8', '#ffa24d', '#52cbf5', '#d9ab66', '#bba2f5'] }
    },
    nordico: {
      en: 'nordic', label: ['Nórdico', 'Nordic'], about: ['Sin contornos: planos de color apagado y mucho aire', 'No outlines: muted planes of colour and plenty of air'],
      font: 'humanist', r: 8, gr: 12, sw: 0, ew: 1.6, tint: .26, sh: [0, 2, .1], cv: 'plain', head: 'band', lab: 'plain',
      light: { canvas: '#e8ecf0', card: '#fbfcfd', ink: '#27313d', accent: '#2f6192', p: ['#3f6f9e', '#b3574a', '#4f7f5a', '#94701f', '#7a5f9a', '#2f7f86', '#a85480', '#6f6f3a'] },
      dark: { canvas: '#1c222b', card: '#2a323e', ink: '#edf1f6', accent: '#98c0e8', p: ['#8ab8e6', '#e8937f', '#93cd9d', '#e6bd62', '#bda1e2', '#6fcdd6', '#e893bd', '#bcc873'] }
    },
    contraste: {
      en: 'high-contrast', label: ['Alto contraste', 'High contrast'], about: ['Texto a 7:1, trazo grueso y sin medias tintas', 'Text at 7:1, thick strokes and no half-tones'],
      font: 'sans', r: 4, gr: 6, sw: 2.4, ew: 2.6, tint: 0, cv: 'plain', head: 'solid', ink: true, lab: 'box', text: 7, gfx: 4.5,
      light: { canvas: '#ffffff', card: '#ffffff', ink: '#000000', accent: '#0a1fb0', p: ['#0a3fb8', '#b00020', '#00602b', '#7a4a00', '#6a1b9a', '#005b66', '#a1145c', '#4a5200'] },
      dark: { canvas: '#000000', card: '#000000', ink: '#ffffff', accent: '#ffe600', p: ['#8ab8ff', '#ff8f8f', '#6df09a', '#ffc24a', '#dca6ff', '#5ff0ff', '#ff9ed2', '#e2f05a'] }
    },
    daltonismo: {
      en: 'colorblind', label: ['Apto para daltonismo', 'Colour-blind safe'], about: ['Paleta que se distingue con protanopia, deuteranopia y tritanopia; los cambios, en azul y naranja', 'A palette that holds under protanopia, deuteranopia and tritanopia; changes in blue and orange'],
      font: 'sans', r: 9, gr: 13, sw: 1.8, ew: 2, tint: .1, cv: 'dots', head: 'band', lab: 'box', heat: 'viridis',
      light: { canvas: '#fafafa', card: '#ffffff', ink: '#1b1f27', accent: '#005a9c', add: '#0070c0', mod: '#4a3b00', del: '#c04a00', warn: '#8f2a6b', p: ['#044863', '#8c2c06', '#437d68', '#d159bd', '#939317', '#6543a0', '#1692ef', '#5e0c16'] },
      dark: { canvas: '#10141b', card: '#191f29', ink: '#eef2f8', accent: '#74c0f5', add: '#74c0f5', mod: '#ffe98a', del: '#e07b39', warn: '#f0a5d0', p: ['#1a79bf', '#f6842e', '#19cbab', '#fff1f6', '#fcd04a', '#7f91f1', '#a8d6fe', '#bb5a58'] }
    },
    impresion: {
      en: 'print', label: ['Impresión', 'Print'], about: ['Blanco y tinta: se distingue también en una impresora en blanco y negro', 'White and ink: it still reads on a black-and-white printer'],
      font: 'humanist', r: 3, gr: 3, sw: 1, ew: 1.2, tint: 0, cv: 'plain', head: 'rule', ink: true, lab: 'box', heat: 'cool',
      light: { canvas: '#ffffff', card: '#ffffff', ink: '#000000', accent: '#1a3f8f', p: ['#062a72', '#a5443b', '#48a260', '#603700', '#9e6dc0', '#035c60', '#916d0e', '#420229'] },
      dark: { canvas: '#111111', card: '#181818', ink: '#ffffff', accent: '#a9c4ff', p: ['#dde8fe', '#c77167', '#7ec78e', '#fecea2', '#926aae', '#5cd8df', '#c8a250', '#d07fa6'] }
    }
  };
  /* las pieles de graphx-fx también se piden como tema: su aspecto vive en su CSS */
  const SKINS = { neon: ['Neón', 'Neon'], blueprint: ['Plano', 'Blueprint'], glass: ['Cristal', 'Glass'], orbital: ['Orbital', 'Orbital'] };
  const ALIAS = { default: 'graphx', none: 'graphx', original: 'graphx', papel: 'milimetrado', graphpaper: 'milimetrado', slate: 'pizarra', blackboard: 'pizarra', whiteboard: 'pizarra', highcontrast: 'contraste', 'alto-contraste': 'contraste',
    colourblind: 'daltonismo', 'color-blind': 'daltonismo', cvd: 'daltonismo', transit: 'metro', underground: 'metro', imprimir: 'impresion' };
  const norm = s => String(s).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\s_]+/g, '-');
  function nameOf(s) {
    const k = norm(s);
    if (k === 'graphx' || DEF[k] || SKINS[k]) return k;
    return ALIAS[k] || Object.keys(DEF).find(n => DEF[n].en === k) || null;
  }

  /* ---------- de semillas a tokens ---------- */
  const SEM = { light: { add: '#1a7f37', mod: '#8a5d00', del: '#c4202c', warn: '#b04700' }, dark: { add: '#5fd47c', mod: '#e8b64a', del: '#ff8a80', warn: '#ff9f5c' } };
  const cache = new WeakMap();
  function derive(def, mode) {
    const hit = cache.get(def) || cache.set(def, {}).get(def);
    if (hit[mode]) return hit[mode];
    const m = def[mode], dk = mode === 'dark', txt = def.text || 4.5, gfx = def.gfx || 3, tint = def.tint || 0;
    const T = {}, canvas = hex(parse(m.canvas)), card = hex(parse(m.card));
    T.canvas = canvas; T.card = card;
    T.bg = m.bg || mix(card, canvas, .5);
    const ink0 = m.ink;
    T['glyph-bg'] = mix(ink0, card, dk ? .12 : .07);
    T.group = alpha(card, dk ? .45 : .55); T.lane = alpha(mix(ink0, canvas, .05), .7);
    T['band-a'] = mix(ink0, canvas, .015); T['band-b'] = mix(ink0, canvas, dk ? .05 : .04); T['band-head'] = card;
    T.note = m.note || (dk ? mix('#e8c04a', card, .16) : mix('#ffe680', card, .5)); T['note-line'] = dk ? mix('#e8c04a', card, .55) : mix('#b08a00', card, .6);
    /* la paleta primero: los rellenos que tiñe son fondos del texto */
    const pal = m.p.map(c => ensure(c, [card, canvas], gfx));
    const tints = tint ? pal.map(c => mix(c, card, tint)) : [];
    const heads = def.head === 'band' ? pal.map(c => mix(c, over(T.group, canvas), HEAD)) : [];
    const flat = [canvas, card, T.bg, T['glyph-bg'], T['band-a'], T['band-b'], over(T.group, canvas), over(T.lane, canvas)];
    T.ink = ensure(ink0, flat.concat(T.note, tints, heads), Math.max(txt, 7));
    const surf = flat.concat(tints, heads);
    T.muted = ensure(m.muted || mix(T.ink, canvas, .7), surf, Math.max(txt, 4.6));
    T.faint = ensure(m.faint || mix(T.ink, canvas, .58), flat, txt);
    const sem = (c, a) => { let x = c, soft; for (let i = 0; i < 3; i++) { soft = alpha(x, a); x = ensure(c, flat.concat(over(soft, card), over(soft, canvas)), txt); } return [x, alpha(x, a)]; };
    [['accent', m.accent], ['add', m.add], ['mod', m.mod], ['del', m.del]].forEach(([k, c]) => { const [x, soft] = sem(c || SEM[mode][k], dk ? .16 : .11); T[k] = x; T[k + '-soft'] = soft; });
    T.warn = ensure(m.warn || SEM[mode].warn, flat, txt);
    T.neu = ensure(m.neu || mix(T.ink, canvas, def.ink ? .62 : .48), [canvas, card], gfx);
    const ln = def.sw ? (dk ? .26 : .2) : .1;
    T.line = def.ink && def.sw > 2 ? T.ink : mix(T.ink, card, ln * .8);
    T['card-line'] = def.ink ? (def.sw > 1 ? T.ink : mix(T.ink, card, .7)) : mix(T.ink, card, ln + .04);
    T['group-line'] = def.ink ? mix(T.ink, canvas, .75) : mix(T.ink, canvas, ln + .06);
    T['lane-line'] = mix(T.ink, canvas, .12); T.frame = mix(T.ink, canvas, def.ink ? .6 : .24); T['band-div'] = mix(T.ink, canvas, .12);
    pal.forEach((c, i) => { T['p' + i] = c; });
    /* lo que no tenía token: texto sobre el acento y sobre lo neutro, sombra, trama y las tintas del código */
    T.on = on(T.accent); T['del-on'] = on(T.del); T['add-on'] = on(T.add);
    T.sh = def.sh ? alpha(m.shadow || (def.sh[2] >= 1 ? T.ink : dk ? '#000000' : T.ink), def.sh[2] >= 1 ? 1 : dk ? Math.min(.6, def.sh[2] * 3.5) : def.sh[2]) : 'transparent';
    T.shadow = def.sh && def.sh[2] >= 1 ? `${def.sh[0]}px ${def.sh[1]}px 0 ${T.sh}` : dk ? '0 1px 2px rgba(0, 0, 0, .4), 0 8px 24px rgba(0, 0, 0, .35)' : `0 1px 2px ${alpha(T.ink, .08)}, 0 6px 20px ${alpha(T.ink, .1)}`;
    T.grid = m.grid || mix(T.ink, canvas, .3);
    [2, 3, 5].forEach(i => { T['t' + i] = ensure(pal[i], [card, T['glyph-bg'], canvas], txt); });
    (m.glow || []).forEach((c, i) => { T['g' + (i + 1)] = alpha(c, dk ? .42 : .38); });
    return (hit[mode] = T);
  }
  const HEAD = .15;

  /* ---------- un tema con los colores de una marca ---------- */
  function fromBrand(colors, o) {
    o = o || {};
    const cs = [].concat(colors).map(parse).filter(Boolean).slice(0, 4).map(hex);
    if (!cs.length) return null;
    const main = toLch(cs[0]), hue = main.C > .02 ? main.h : 250, base = DEF[nameOf(o.base || '')] || null;
    /* el resto de la paleta: tonos repartidos, empezando por los que más lejos quedan de los de la marca */
    const paper = lch(.977, .009, hue), night = lch(.235, .026, hue), far = (l, c) => l.every(p => dE(p, c) > .06);
    const pal = [], Cm = clamp(cs.reduce((a, c) => a + toLch(c).C, 0) / cs.length, .09, .17), Lm = clamp(cs.reduce((a, c) => a + toLch(c).L, 0) / cs.length, .5, .62);
    const cand = Array.from({ length: 24 }, (_, i) => lch(Lm + (i % 2 ? .06 : -.05), Cm, hue + i * 15));
    /* dos colores de marca que, ajustados para leerse, quedan iguales cuentan como uno */
    cs.forEach(c => { const x = ensure(c, ['#ffffff', paper], 3); if (far(pal, x)) pal.push(x); });
    while (pal.length < 8) { let b = null, bd = -1; cand.map(c => ensure(c, ['#ffffff', paper], 3)).forEach(c => { const d = Math.min(...pal.map(p => dE(p, c))); if (d > bd) { bd = d; b = c; } }); pal.push(b); }
    /* en oscuro, el mismo tono más claro; la claridad exacta, la que más lo separa de los anteriores */
    const dkp = [];
    pal.forEach(c => {
      const x = toLch(c), L0 = clamp(x.L + .16, .72, .86), opts = [0, .05, -.05, .1, -.1].map(d => lch(clamp(L0 + d, .66, .93), Math.min(x.C, .15), x.h)), gap = o => (dkp.length ? Math.min(...dkp.map(p => dE(p, o))) : 9);
      dkp.push(opts.find(o => gap(o) > .07) || opts.sort((a, b) => gap(b) - gap(a))[0]);
    });
    const st = base || { font: 'sans', r: 10, gr: 14, sw: 1.3, ew: 1.8, tint: .1, sh: [0, 2, .08], cv: 'dots', head: 'band', lab: 'pill' };
    const S = { label: [o.label || 'Marca', o.label || 'Brand'], about: ['Colores de marca', 'Brand colours'], brand: cs };
    ['font', 'r', 'gr', 'sw', 'ew', 'tint', 'sh', 'cv', 'head', 'dash', 'ink', 'edge', 'lab', 'text', 'gfx'].forEach(k => { if (st[k] != null) S[k] = st[k]; });
    if (S.cv === 'glow') S.glow = 1;
    S.light = { canvas: paper, card: '#ffffff', ink: lch(.24, .035, hue), accent: cs[0], p: pal, grid: lch(.82, .06, hue) };
    S.dark = { canvas: lch(.185, .022, hue), card: night, ink: lch(.96, .008, hue), accent: dkp[0], p: dkp, grid: lch(.5, .07, hue) };
    if (S.glow) { S.light.glow = [0, 1, 2].map(i => pal[i]); S.dark.glow = [0, 1, 2].map(i => pal[i]); }
    return S;
  }

  /* ---------- resolver lo que pide el JSON ---------- */
  const STRUCT = { font: v => fontOf(v) && v, radius: v => (typeof v === 'number' ? clamp(v, 0, 40) : null), stroke: v => (typeof v === 'number' ? clamp(v, 0, 6) : null), edgeWidth: v => (typeof v === 'number' ? clamp(v, .5, 10) : null),
    tint: v => (typeof v === 'number' ? clamp(v, 0, .6) : null), canvas: v => (CANVAS.includes(v) ? v : null), head: v => (['band', 'solid', 'rule', 'none'].includes(v) ? v : null),
    edges: v => (['plain', 'source', 'gradient'].includes(v) ? v : null), labels: v => (['pill', 'box', 'plain'].includes(v) ? v : null) };
  const FIELD = { font: 'font', radius: 'r', stroke: 'sw', edgeWidth: 'ew', tint: 'tint', canvas: 'cv', head: 'head', edges: 'edge', labels: 'lab' };
  const CANVAS = ['dots', 'plain', 'mm', 'glow', 'smudge', 'scan', 'halftone'];
  const custom = new Map();
  /* `{ def, skin, name, mode, over, keep, warn }`; sin def ni skin, el aspecto de siempre con los tokens de `over` */
  function resolve(t) {
    const R = { def: null, skin: null, name: 'graphx', mode: 'auto', over: null, keep: false, warn: null };
    if (t == null || t === false) return R;
    if (typeof t === 'string') t = { name: t };
    if (typeof t !== 'object') return R;
    const nm = t.name || t.base;
    if (Array.isArray(t.brand) || typeof t.brand === 'string') { R.def = fromBrand(t.brand, { base: nm, label: t.label }); R.name = 'brand'; if (!R.def) R.warn = 'theme.brand: ningún color legible'; }
    else if (nm != null) {
      const c = custom.get(norm(nm)), k = c ? null : nameOf(nm);
      if (c) { R.def = c; R.name = norm(nm); } else if (DEF[k]) { R.def = DEF[k]; R.name = k; } else if (SKINS[k]) { R.skin = k; R.name = k; }
      else if (k !== 'graphx') R.warn = `theme: no conozco «${nm}» (hay ${names().join(', ')})`;
    }
    if (R.def) {
      let d = null;
      Object.keys(STRUCT).forEach(k => { if (t[k] == null) return; const v = STRUCT[k](t[k]); if (v == null || v === false) R.warn = `theme.${k}: valor no válido`; else { d = d || Object.assign({}, R.def); d[FIELD[k]] = v; if (k === 'radius') d.gr = v * 1.35; } });
      if (d) R.def = d;
      if (t.mode === 'light' || t.mode === 'dark') R.mode = t.mode;
      R.keep = t.colors === 'keep';
    }
    if (t.light || t.dark) R.over = { light: t.light || t.dark, dark: t.dark || t.light };
    else if (!R.def && !R.skin) R.over = { light: t, dark: t };
    /* solo `light` con un tema de la casa cambia lo claro; sin tema, vale para los dos, como siempre */
    if (R.over && (R.def || R.skin)) R.over = { light: t.light || {}, dark: t.dark || {} };
    return R;
  }
  /* un tema propio con nombre: colores de marca, o semillas como las de arriba */
  function define(name, d) {
    const k = norm(name || ''); if (!/^[a-z][\w-]{1,30}$/.test(k) || !d || typeof d !== 'object') throw new Error('GraphX.themes.define: nombre o tema no válido');
    let def = d.brand ? fromBrand(d.brand, d) : null;
    if (!def) {
      const ok = m => m && ['canvas', 'card', 'ink', 'accent'].every(x => parse(m[x])) && Array.isArray(m.p) && m.p.length === 8 && m.p.every(parse);
      if (!ok(d.light) || !ok(d.dark)) throw new Error('GraphX.themes.define: hacen falta `brand`, o `light` y `dark` con canvas, card, ink, accent y p (ocho colores)');
      def = Object.assign({ font: 'sans', r: 10, gr: 14, sw: 1.2, ew: 1.6, tint: .1, cv: 'dots', head: 'band', lab: 'pill' }, d);
    }
    if (d.label) def.label = [].concat(d.label, d.label).slice(0, 2);
    if (!def.label) def.label = [name, name];
    custom.set(k, def); return k;
  }

  const names = () => Object.keys(DEF).concat([...custom.keys()]);
  const swatch = (def, mode) => { const T = derive(def, mode); return { canvas: T.canvas, card: T.card, ink: T.ink, accent: T.accent, line: T['card-line'], colors: Array.from({ length: 8 }, (_, i) => T['p' + i]) }; };
  /* lo que necesita un selector: nombre, etiqueta, descripción y muestra de cada modo */
  function list(lang) {
    const i = lang === 'en' ? 1 : 0;
    return names().map(name => { const d = custom.get(name) || DEF[name]; return { name, alias: d.en || name, label: d.label[i], about: d.about ? d.about[i] : '', font: fontOf(d.font), radius: d.r, stroke: d.sw, light: swatch(d, 'light'), dark: swatch(d, 'dark') }; });
  }
  /* lo que un tema incumple: [{ mode, what, ratio, min }]. Vacío: cumple AA donde se pinta texto y trazo */
  function check(t) {
    const R = resolve(t), out = []; if (!R.def) return out;
    ['light', 'dark'].forEach(mode => {
      const T = Object.assign({}, derive(R.def, mode)), O = (R.over && R.over[mode]) || {}, txt = R.def.text || 4.5, gfx = R.def.gfx || 3;
      Object.keys(O).forEach(k => { if (parse(O[k])) T[k] = O[k]; });
      const grp = over(T.group, T.canvas), bgs = { canvas: T.canvas, card: T.card, bg: over(T.bg, T.canvas), 'glyph-bg': over(T['glyph-bg'], T.card), 'band-a': T['band-a'], 'band-b': T['band-b'], group: grp, lane: over(T.lane, T.canvas) };
      const test = (what, a, b, min) => { const r = contrast(a, b); if (r < min - .005) out.push({ mode, what, ratio: Math.round(r * 100) / 100, min }); };
      ['ink', 'muted', 'faint', 'accent', 'add', 'mod', 'del', 'warn'].forEach(k => Object.keys(bgs).forEach(b => test(`${k} / ${b}`, T[k], bgs[b], txt)));
      test('ink / note', T.ink, T.note, txt); test('on / accent', T.on, T.accent, 4.5); test('neu / canvas', T.neu, T.canvas, gfx);
      ['accent', 'add', 'mod', 'del'].forEach(k => test(`${k} / ${k}-soft`, T[k], over(T[k + '-soft'], T.card), txt));
      for (let i = 0; i < 8; i++) {
        const p = T['p' + i]; test(`p${i} / card`, p, T.card, gfx); test(`p${i} / canvas`, p, T.canvas, gfx); test(`on / p${i}`, on(p), p, 4.5);
        if (R.def.tint) ['ink', 'muted'].forEach(k => test(`${k} / p${i} ${R.def.tint * 100}%`, T[k], mix(p, T.card, R.def.tint), txt));
        if (R.def.head === 'band') ['ink', 'muted'].forEach(k => test(`${k} / cabecera p${i}`, T[k], mix(p, grp, HEAD), txt));
      }
    });
    return out;
  }

  /* ---------- los colores declarados en el JSON, dentro del tema ----------
     Cada uno pasa al color de la paleta con el tono más cercano (a 40° como mucho y sin repetir): un rojo sigue
     siendo rojo, pero el rojo de este tema. El que no encuentra sitio conserva su tono y ajusta la claridad.
     Los `fill` y `textColor` (raw) no se tocan: son una pareja que eligió quien escribió el JSON. */
  function harmonize(def, palette, keep) {
    const out = new Map(), taken = new Set(), TL = derive(def, 'light'), TD = derive(def, 'dark'), P = m => Array.from({ length: 8 }, (_, i) => (m === 'light' ? TL : TD)['p' + i]);
    const PL = P('light'), PD = P('dark'), hues = PL.map(c => toLch(c).h), gfx = def.gfx || 3;
    const Ls = p => { const x = p.map(c => toLch(c).L); return [Math.min(...x), Math.max(...x)]; }, rl = Ls(PL), rd = Ls(PD);
    const tune = (c, T, r) => { const o = toLch(c); return ensure(lch(clamp(o.L, r[0], r[1]), Math.min(o.C, .2), o.h), [T.card, T.canvas], gfx); };
    [...palette.values()].forEach(e => {
      if (e.slot != null) { const i = e.slot % 8; out.set(e.i, { light: PL[i], dark: PD[i] }); return; }
      const l = parse(e.c.light), d = parse(e.c.dark);
      if (e.raw || keep || !l || !d) { out.set(e.i, e.c); return; }
      const o = toLch(hex(l)); let best = -1, bd = 40;
      if (o.C > .045) hues.forEach((h, i) => { const g = hueGap(h, o.h); if (g < bd && !taken.has(i)) { bd = g; best = i; } });
      if (best >= 0) { taken.add(best); out.set(e.i, { light: PL[best], dark: PD[best] }); }
      else out.set(e.i, { light: tune(hex(l), TL, rl), dark: tune(hex(d), TD, rd) });
    });
    return out;
  }

  /* la hoja de una instancia. Orden: base (estructura y claro), y lo oscuro por preferencia o por atributo */
  function css(sel, R, palette, keys, safe) {
    const def = R.def, map = def ? harmonize(def, palette, R.keep) : null;
    const decl = mode => {
      const o = [], O = (R.over && R.over[mode]) || {};
      if (def) { const T = derive(def, mode); Object.keys(T).forEach(k => { if (!safe(O[k]) || !keys.includes(k)) o.push(`--gx-${k}:${T[k]}`); }); }
      keys.forEach(k => { const c = safe(O[k]); if (c) o.push(`--gx-${k}:${c}`); });
      if (def && safe(O.accent) && parse(O.accent)) o.push(`--gx-on:${on(O.accent)}`);
      palette.forEach(({ i, c }) => { const v = map ? map.get(i)[mode] : c[mode]; o.push(`--gx-u${i}:${v}`); if (def && parse(v)) o.push(`--gx-u${i}-on:${on(v)}`); });
      return o.join(';');
    };
    let st = '';
    if (def) {
      const f = fontOf(def.font);
      st = `--gx-font:${f};--gx-mono:${FONTS.mono};--gx-tint:${Math.round((def.tint || 0) * 100)}%;--gx-sw:${def.sw};--gx-ew:${def.ew};`;
    }
    const D = decl('dark'), L = decl('light'), sc = def ? ';color-scheme:' : '';
    if (R.mode === 'dark') return `${sel}.gx{${st}${D}${sc}dark}`;
    if (R.mode === 'light') return `${sel}.gx{${st}${L}${sc}light}`;
    return `${sel}.gx{${st}${L}}@media (prefers-color-scheme: dark){:root:not([data-theme="light"]) ${sel}.gx{${D}}}:root[data-theme="dark"] ${sel}.gx{${D}}`;
  }

  /* ---------- hoja común (una por documento) ---------- */
  const gs = 'var(--gx-gs, 22px)', g5 = 'calc(var(--gx-gs, 22px) * 5)', at = 'var(--gx-gx, 0) var(--gx-gy, 0)';
  const lines = (c, w) => `linear-gradient(${c} ${w}, transparent ${w}), linear-gradient(90deg, ${c} ${w}, transparent ${w})`;
  const CSS = `
.gx.gx-themed { font-family: var(--gx-font); }
.gx-themed .gx-node text, .gx-themed .gx-edges text, .gx-themed .gx-deco text { font-family: var(--gx-font); }
.gx-themed :is(.gx-st, .gx-gst, .gx-bandst, .gx-bandidx, .gx-rt, .gx-rn.mono, .gx-keyt, .gx-vis, .gx-eend, .gx-epol, .gx-tk-bt, .gx-fbt, .gx-fadd, .gx-fdel, .gx-gitlt, .gx-fcount, .gx-lg-tick, .gx-sig-p text) { font-family: var(--gx-mono) !important; }
.gx.gx-themed > .gx-stage { background-color: var(--gx-canvas); border-width: max(1px, calc(var(--gx-sw) * .7px)); }
.gx.gx-r0 :is(.gx-stage, .gx-btn, .gx-panel, .gx-tip, .gx-legend, .gx-tour, .gx-search input, .gx-search-list, .gx-seg, .gx-mini) { border-radius: 0; }
.gx.gx-r9 :is(.gx-btn, .gx-search input, .gx-seg) { border-radius: 99px; }
.gx.gx-r9 .gx-seg .gx-btn { border-radius: 0; }
/* un modo fijado puede no ser el de la página: el diagrama entero va sobre su propio fondo */
.gx.gx-pin { background: var(--gx-bg); padding: 12px; border-radius: 16px; }
.gx.gx-pin:is(.gx-present, .gx-expanded, .gx-r0) { border-radius: 0; }
/* el lienzo: con más peso que la cuadrícula de los efectos, que puede llegar después */
.gx.gx-themed.gx-cv-plain > .gx-stage { background-image: none; }
.gx.gx-themed.gx-cv-mm > .gx-stage { background-image: ${lines('color-mix(in srgb, var(--gx-grid) 38%, transparent)', '1px')}, ${lines('color-mix(in srgb, var(--gx-grid) 16%, transparent)', '1px')};
  background-size: ${g5} ${g5}, ${g5} ${g5}, ${gs} ${gs}, ${gs} ${gs}; background-position: ${at}; }
.gx.gx-themed.gx-cv-glow > .gx-stage { background-image: radial-gradient(90% 75% at 8% 100%, var(--gx-g1), transparent 70%), radial-gradient(80% 70% at 62% 112%, var(--gx-g2), transparent 70%), radial-gradient(85% 80% at 100% 0, var(--gx-g3), transparent 72%);
  background-size: 100% 100%; background-position: 0 0; }
.gx.gx-themed.gx-cv-smudge > .gx-stage { background-image: radial-gradient(48% 30% at 22% 26%, color-mix(in srgb, var(--gx-ink) 5%, transparent), transparent 70%), radial-gradient(52% 34% at 78% 68%, color-mix(in srgb, var(--gx-ink) 6%, transparent), transparent 72%), radial-gradient(30% 16% at 60% 12%, color-mix(in srgb, var(--gx-ink) 4%, transparent), transparent 70%);
  background-size: 100% 100%; background-position: 0 0; }
.gx.gx-themed.gx-cv-scan > .gx-stage { background-image: repeating-linear-gradient(0deg, color-mix(in srgb, var(--gx-grid) 9%, transparent) 0 1px, transparent 1px 4px); background-size: auto; background-position: 0 0; }
.gx.gx-themed.gx-cv-halftone > .gx-stage { background-image: radial-gradient(circle, color-mix(in srgb, var(--gx-grid) 42%, transparent) 2.1px, transparent 2.5px), radial-gradient(circle, color-mix(in srgb, var(--gx-grid) 42%, transparent) 2.1px, transparent 2.5px);
  background-size: ${gs} ${gs}; background-position: ${at}, calc(var(--gx-gx, 0px) + ${gs} / 2) calc(var(--gx-gy, 0px) + ${gs} / 2); }
/* tarjetas y formas: relleno suave del color de la pieza, contorno del tema */
.gx-themed .gx-card:not(.ghost), .gx-themed .gx-shape > .gx-card:not(.ghost) { stroke-width: calc(var(--gx-sw) * 1px); }
.gx-themed .gx-leaf.has-c:not(.has-f):not(.gx-shape) > .gx-card, .gx-themed .gx-shape.has-c:is(.fam-flow, .fam-card, .fam-tile):not(.has-f):not(.sh-gbar):not(.sh-sbar) > .gx-card:not(.ghost) { fill: color-mix(in srgb, var(--gx-c) var(--gx-tint), var(--gx-card)); }
/* las figuras de solo trazo (actor) no pueden quedarse sin él en un tema sin contorno */
/* donde el contorno es un dato (cambio, dato pasado de fecha), se dibuja aunque el tema no lleve */
.gx-themed .gx-node:is(.d-added, .d-removed, .gx-stale) > .gx-card:not(.ghost) { stroke-width: max(1.4px, calc(var(--gx-sw) * 1px)); }
.gx-themed .gx-shape > .gx-card.gx-fig { stroke-width: max(1.8px, calc(var(--gx-sw) * 1px)); }
.gx-themed.gx-ink .gx-leaf.has-c:not(.gx-shape) > .gx-card, .gx-themed.gx-ink .gx-shape.has-c:not(.fam-c4):not(.sh-sbar) > .gx-card:not(.ghost) { stroke: var(--gx-card-line); }
.gx-themed.gx-ink .gx-leaf.has-c:not(.gx-shape) > .gx-accent { opacity: 1; }
.gx-themed .gx-node:is(.lit, .sel) > .gx-card:not(.ghost) { stroke: var(--gx-accent); stroke-width: max(2.2px, calc(var(--gx-sw) * 1.35px)); }
.gx-themed .gx-node:focus-visible > .gx-card:not(.ghost) { stroke: var(--gx-accent); }
.gx-cshadow { fill: var(--gx-sh); stroke: none; pointer-events: none; }
.gx-themed .gx-leaf.d-removed > .gx-cshadow, .gx-themed .faded > .gx-cshadow { display: none; }
.gx-themed .gx-leaf:hover:not(.lit):not(.sel) { filter: none; }
.gx-themed .gx-leaf:hover > .gx-card:not(.ghost) { stroke: var(--gx-c, var(--gx-faint)); }
/* texto sobre un relleno del color: el que contrasta, calculado para cada uno */
.gx-themed :is(.gx-primary, .gx-primary:hover, .gx-stepn:hover, .gx-stepn:focus-visible, .gx-x2:hover, .gx-fx-play.on) { color: var(--gx-on); }
.gx-themed :is(.gx-exp:hover, .gx-fpill:hover, .gx-seq-msg.lit .gx-seq-n) text, .gx-themed :is(.gx-hitsd, .gx-hitst, .gx-ex-number) { fill: var(--gx-on); }
.gx-themed .gx-det:hover path { stroke: var(--gx-on); }
.gx-themed :is(.gx-stop:hover, .gx-blast-b.on) { color: var(--gx-del-on); }
.gx-themed .gx-bk-steps li.s-done i { color: var(--gx-add-on); }
.gx-themed .gx-shape.fam-c4:not(.has-t) :is(.gx-c4n, .gx-c4s, .gx-c4d) { fill: var(--gx-co, var(--gx-on)); }
.gx-themed .gx-shape.fam-c4 .gx-shl { stroke: color-mix(in srgb, var(--gx-co, var(--gx-on)) 45%, transparent); }
.gx-themed .gx-shape.sh-gbar.has-c > .gx-card { fill: var(--gx-c); }
.gx-themed .gx-shape.has-c .gx-gbt:not(.out) { fill: var(--gx-co, var(--gx-on)); }
.gx-themed .gx-band.has-c .gx-bandidx { fill: var(--gx-ink); }
.gx-themed .gx-bk-code .k { color: var(--gx-t2); } .gx-themed .gx-bk-code .s { color: var(--gx-t5); } .gx-themed .gx-bk-code .n { color: var(--gx-t3); }
/* grupos: la cabecera lleva la identidad */
.gx-themed .gx-gbox { stroke-width: max(1px, calc(var(--gx-sw) * .75px)); }
.gx-gband { pointer-events: none; fill: color-mix(in srgb, var(--gx-ink) 6%, transparent); }
.gx-head-band .has-c > .gx-gband { fill: color-mix(in srgb, var(--gx-c) ${HEAD * 100}%, transparent); }
.gx-head-rule .gx-gband { fill: var(--gx-neu); } .gx-head-rule .has-c > .gx-gband { fill: var(--gx-c); }
.gx-head-solid .gx-gband { fill: color-mix(in srgb, var(--gx-ink) 10%, transparent); } .gx-head-solid .has-c > .gx-gband { fill: var(--gx-c); }
.gx-head-solid .gx-group.has-c:not(.gx-lane) > .gx-ghead :is(.gx-gt, .gx-gst) { fill: var(--gx-co); }
.gx-head-solid .gx-group.has-c:not(.gx-lane) > .gx-ghead .gx-col path { stroke: var(--gx-co); }
.gx-head-solid .gx-group.has-c:not(.gx-lane) > .gx-ghead:hover .gx-col rect { fill: transparent; stroke: var(--gx-co); }
.gx-head-solid .gx-group.has-c:not(.gx-lane) > .gx-ghead .gx-chip rect { fill: var(--gx-card); }
.gx-themed .gx-group.has-c:not(.gx-lane) > .gx-gbox { fill: color-mix(in srgb, var(--gx-c) 5%, var(--gx-group)); }
.gx-themed.gx-ink .gx-group.has-c:not(.gx-lane) > .gx-gbox { stroke: var(--gx-group-line); }
.gx-gdash .gx-gbox { stroke-dasharray: 7 5; }
.gx-themed .gx-band.has-c .gx-bandhbg { fill: color-mix(in srgb, var(--gx-c) 12%, var(--gx-band-head)); }
/* conexiones */
.gx-themed .gx-edge:not(.weighted):not(.sized):not(.curved) > .gx-eline { stroke-width: calc(var(--gx-ew) * 1px); opacity: 1; }
.gx-themed .gx-edge.muted > .gx-eline { opacity: .45; }
.gx-themed .gx-edge.hero:not(.weighted) > .gx-eline { stroke-width: calc(var(--gx-ew) * 1px + 1.4px); }
.gx-themed .gx-edge:not(.weighted):is(:hover, .sel) > .gx-eline { stroke-width: calc(var(--gx-ew) * 1px + 1.2px); }
.gx-themed.gx-mode-gantt .gx-edge:not(.lit):not(:hover) > .gx-eline { opacity: .45; }
.gx-themed .gx-dim .gx-edge.lit > .gx-eline { stroke: var(--gx-accent); }
.gx-lab-pill .gx-elabel rect { rx: 10px; }
.gx-lab-box .gx-elabel rect { rx: 0; stroke: var(--gx-card-line); }
.gx-lab-plain .gx-elabel rect { fill: var(--gx-canvas); stroke: none; fill-opacity: .88; }
.gx-lab-plain .gx-elabel text { fill: var(--gx-ink); font-style: italic; }
/* los fines de semana de un gantt son un velo: pasan por encima de las cabeceras */
.gx-themed .gx-lg-wknd { fill: color-mix(in srgb, var(--gx-ink) 5%, transparent); }
/* secuencia: las cajas y los fondos de bloque tiñen, no tapan */
.gx-themed .gx-seq-box.has-c rect { fill: color-mix(in srgb, var(--gx-c) 10%, transparent); stroke: color-mix(in srgb, var(--gx-c) 60%, transparent); }
.gx-themed .gx-seq-box.has-c .gx-seq-boxt { fill: var(--gx-ink); }
.gx-themed .gx-seq-fr.has-c .gx-seq-rect { fill: color-mix(in srgb, var(--gx-c) 10%, transparent); }
.gx-themed .gx-seq-msg .gx-eline { stroke-width: clamp(1.4px, calc(var(--gx-ew) * 1px), 2.6px); }
/* las cabeceras de participante van sobre cajas teñidas: sin contorno se fundirían con ellas */
.gx-themed:not(.gx-ink) .gx-seq-p:not(.has-c):not(.lit) > .gx-card:not(.gx-fig) { stroke-width: max(1px, calc(var(--gx-sw) * 1px)); stroke: color-mix(in srgb, var(--gx-ink) 34%, var(--gx-card)); }
.gx-themed .gx-seq-life path { stroke: color-mix(in srgb, var(--gx-ink) 34%, transparent); }
/* selector de temas */
.gx-tp { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 8px; margin: 0; padding: 0; border: 0; min-width: 0; }
.gx-tp-b { display: block; text-align: left; font: 600 12px/1.25 system-ui, sans-serif; padding: 0 0 7px; border: 1px solid var(--gx-line, #8884); border-radius: 10px; overflow: hidden; cursor: pointer; background: var(--gx-card, Canvas); color: var(--gx-ink, CanvasText); }
.gx-tp-b > span { display: block; padding: 0 9px; }
.gx-tp-b svg { display: block; width: 100%; height: auto; margin-bottom: 6px; }
.gx-tp-b:hover { border-color: var(--gx-muted, currentColor); }
.gx-tp-b:focus-visible { outline: 2px solid var(--gx-accent, Highlight); outline-offset: 2px; }
.gx-tp-b[aria-checked="true"] { border-color: var(--gx-accent, Highlight); box-shadow: 0 0 0 1px var(--gx-accent, Highlight); }
`;
  function inject() {
    if (typeof document === 'undefined' || document.querySelector('style[data-gx-themes]')) return;
    const st = document.createElement('style'); st.setAttribute('data-gx-themes', ''); st.textContent = CSS; (document.head || document.documentElement).appendChild(st);
  }

  /* ---------- por instancia: clases del host y lo que el CSS no puede dibujar ---------- */
  const HOST = /^gx-(themed|pin|ink|gdash|r0|r9|(cv|head|lab)-\w+)$/;
  function create(A) {
    const { host, defs, s } = A;
    let R = resolve(null);
    const X = {
      get on() { return !!R.def; }, get def() { return R.def; }, get state() { return R; },
      get name() { return R.name; }, get skin() { return R.skin; },
      font: mono => (R.def ? (mono ? FONTS.mono : fontOf(R.def.font)) : null),
      autoColor: () => !!R.def,
      set(t) {
        R = resolve(t); if (R.warn && root.console) console.warn('[GraphX]', R.warn);
        [...host.classList].forEach(c => { if (HOST.test(c)) host.classList.remove(c); });
        if (R.def) {
          inject(); const d = R.def;
          host.classList.add('gx-themed', 'gx-cv-' + (d.cv || 'dots'), 'gx-head-' + (d.head || 'none'), 'gx-lab-' + (d.lab || 'box'));
          if (R.mode !== 'auto') host.classList.add('gx-pin');
          if (d.ink) host.classList.add('gx-ink'); if (d.dash) host.classList.add('gx-gdash');
          if (d.r <= 2) host.classList.add('gx-r0'); if (d.r >= 14) host.classList.add('gx-r9');
        }
        /* la punta crece con el grosor de la línea: con líneas gruesas se achica para que no tape la llegada */
        defs.querySelectorAll('marker[id*="-mk"]').forEach(X.marker);
        return R;
      },
      marker(m) { const w = R.def ? clamp(7 * 1.4 / Math.max(R.def.ew, 1), 2.6, 7.4) : 7; ['markerWidth', 'markerHeight'].forEach(k => m.setAttribute(k, +w.toFixed(2))); return m; },
      css: (sel, palette, keys, safe) => css(sel, R, palette, keys, safe),
      /* `edge: source`: una conexión sin color ni cambio toma el de la pieza de la que sale */
      edgeColor: v => (R.def && R.def.edge === 'source' && v.delta === 'unchanged' ? (A.M.get(v.from) || {}).cvar || null : null),
      leaf(g, n, box) {
        const d = R.def; if (!d) return;
        if (box) { box.setAttribute('rx', d.r); g.querySelectorAll(':scope > .gx-stack').forEach(x => x.setAttribute('rx', d.r)); }
        if (!d.sh) return;
        const c = box || g.querySelector(':scope > .gx-card:not(.ghost)'); if (!c || (n.finish && n.finish !== 'none')) return;
        const k = c.cloneNode(false); k.removeAttribute('data-m'); k.removeAttribute('style'); k.setAttribute('class', 'gx-cshadow'); k.setAttribute('transform', `translate(${d.sh[0]},${d.sh[1]})`);
        g.insertBefore(k, c); if (box) g._shd = k;
      },
      group(g, n, box) {
        const d = R.def; if (!d) return;
        if (!n.isLane && !n.frame) box.setAttribute('rx', d.gr);
        if (n.isLane || d.head === 'none' || !d.head) return;
        g._band = s('path', { class: 'gx-gband' }, g); g._bandR = Math.min(n.frame === 'rounded' ? 28 : n.frame ? 4 : d.gr, 20);
      },
      place(g, r) {
        if (g._shd) { g._shd.setAttribute('width', r.w); g._shd.setAttribute('height', r.h); }
        if (g._band) {
          const q = g._bandR, h = R.def && R.def.head === 'rule' ? 4 : 38;
          g._band.setAttribute('d', h === 4 && q > 4 ? `M${q},0H${r.w - q}V4H${q}Z` : `M0,${h}V${q}a${q},${q} 0 0 1 ${q},-${q}H${r.w - q}a${q},${q} 0 0 1 ${q},${q}V${h}Z`);
        }
      }
    };
    return X;
  }

  /* ---------- selector ----------
     Un grupo de botones de radio con una muestra de cada tema: `picker(gx, contenedor, { lang, names })`.
     Se maneja con las flechas y sigue a `setTheme` aunque el tema se cambie desde otro sitio. */
  function sample(d, mode) {
    const T = derive(d, mode), r = Math.min(d.r, 7), st = d.sw ? `stroke="${d.ink ? T['card-line'] : T.p0}" stroke-width="${Math.min(d.sw, 2)}"` : '', box = (x, y, i) => (d.sh ? `<rect x="${x + d.sh[0] * .6}" y="${y + d.sh[1] * .6}" width="38" height="18" rx="${r}" fill="${T.sh}"/>` : '')
      + `<rect x="${x}" y="${y}" width="38" height="18" rx="${r}" fill="${mix(T['p' + i], T.card, d.tint || 0)}" ${st.replace(T.p0, T['p' + i])}/><rect x="${x + 7}" y="${y + 7.5}" width="20" height="3" rx="1.5" fill="${T.ink}"/>`;
    return `<svg viewBox="0 0 120 58" aria-hidden="true"><rect width="120" height="58" fill="${T.canvas}"/><path d="M48,18H60V40H72" fill="none" stroke="${d.edge ? T.p0 : T.neu}" stroke-width="${Math.min(d.ew, 3.5)}" stroke-linejoin="round"/>${box(10, 9, 0)}${box(72, 31, 1)}${[2, 3, 4, 5].map((i, k) => `<circle cx="${14 + k * 10}" cy="46" r="3.4" fill="${T['p' + i]}"/>`).join('')}</svg>`;
  }
  function picker(gx, box, o) {
    o = o || {}; inject();
    const en = (o.lang || gx.lang) === 'en', host = gx.host, dark = () => { const t = document.documentElement.getAttribute('data-theme'); return t ? t === 'dark' : !!(root.matchMedia && root.matchMedia('(prefers-color-scheme: dark)').matches); };
    const items = [{ name: 'graphx', label: en ? 'Original' : 'Original', about: en ? 'The usual look' : 'El aspecto de siempre' }].concat(list(en ? 'en' : 'es')).filter(x => !o.names || o.names.includes(x.name));
    const w = document.createElement('div'); w.className = 'gx-tp'; w.setAttribute('role', 'radiogroup'); w.setAttribute('aria-label', en ? 'Theme' : 'Tema');
    const plain = '<svg viewBox="0 0 120 58" aria-hidden="true"><rect width="120" height="58" fill="var(--gx-glyph-bg,#eef1f5)"/><path d="M48,18H60V40H72" fill="none" stroke="#8c959f" stroke-width="1.4"/><g fill="var(--gx-card,#fff)" stroke="#8c959f"><rect x="10" y="9" width="38" height="18" rx="5"/><rect x="72" y="31" width="38" height="18" rx="5"/></g></svg>';
    const draw = () => items.forEach(x => { const d = custom.get(x.name) || DEF[x.name]; x.b.innerHTML = (d ? sample(d, dark() ? 'dark' : 'light') : plain) + '<span></span>'; x.b.lastChild.textContent = x.label; });
    const sync = () => { const cur = items.find(x => x.name === gx.theme) || null; items.forEach((x, i) => { x.b.setAttribute('aria-checked', String(x === cur)); x.b.tabIndex = x === cur || (!cur && !i) ? 0 : -1; }); };
    items.forEach((x, i) => {
      const b = x.b = document.createElement('button'); b.type = 'button'; b.className = 'gx-tp-b'; b.setAttribute('role', 'radio'); b.title = x.about; b.dataset.theme = x.name;
      b.onclick = () => { gx.setTheme(x.name === 'graphx' ? null : x.name); };
      b.onkeydown = ev => { const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key]; if (!k) return; ev.preventDefault(); ev.stopPropagation(); const y = items[(i + k + items.length) % items.length]; y.b.focus(); y.b.click(); };
      w.appendChild(b);
    });
    draw(); sync(); box.appendChild(w);
    if (host) host.addEventListener('gx:theme', sync);
    return { el: w, sync, redraw: draw, destroy() { if (host) host.removeEventListener('gx:theme', sync); w.remove(); } };
  }

  return { list, get names() { return names(); }, skins: Object.keys(SKINS), aliases: () => Object.assign({}, ALIAS, Object.fromEntries(Object.keys(DEF).map(k => [DEF[k].en, k]))), nameOf: s => { const k = norm(s); return custom.has(k) ? k : nameOf(s); },
    resolve, define, fromBrand, check, tokens: (t, mode) => { const R = resolve(t); return R.def ? Object.assign({}, derive(R.def, mode === 'dark' ? 'dark' : 'light')) : null; },
    create, picker, inject, css: CSS, canvases: CANVAS, fonts: FONTS,
    color: { parse, hex, contrast, mix, over, toLch, lch, dE, simulate, ensure, on }, version: '1.9.0' };
});
