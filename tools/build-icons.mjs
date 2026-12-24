#!/usr/bin/env node
/* Genera graphx-icons.js a partir de tools/icon-catalog.mjs y @hugeicons/core-free-icons (MIT).
 *   node tools/build-icons.mjs            (o npm run icons)
 *   node tools/build-icons.mjs --check    falla si el fichero no corresponde al catálogo
 *
 * De cada icono en trazo (rejilla de 24) salen tres trazados:
 *   outer   lo que dibuja el contorno o queda fuera de él
 *   inner   los detalles que caen dentro de la figura
 *   shape   la silueta rellena, un polígono que queda bajo el trazo
 * La silueta no viene en la fuente: se rasteriza el trazo, se cierran sus huecos pequeños, se inunda
 * el exterior y se vectoriza lo que queda. Con ella se pintan duotono, sólido y relieve. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AREAS, DRAWN, NATIVE } from './icon-catalog.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PKG = path.join(ROOT, 'node_modules/@hugeicons/core-free-icons');
const OUT = path.join(ROOT, 'graphx-icons.js');
const problems = [];

/* ---------- trazados: a segmentos absolutos y de vuelta ---------- */
function segments(d) {
  const tk = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi), out = [];
  let i = 0, cmd, x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0, last = '';
  const num = () => +tk[i++];
  /* las banderas de un arco pueden venir pegadas al número siguiente («01.5») */
  const flag = () => { const t = tk[i]; if (t.length > 1 && /^[01]/.test(t)) { tk[i] = t.slice(1); return +t[0]; } i++; return +t; };
  const push = (t, a) => out.push({ t, x0: x, y0: y, ...a });
  while (i < tk.length) {
    if (/[a-zA-Z]/.test(tk[i])) cmd = tk[i++];
    const r = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), bx = r ? x : 0, by = r ? y : 0;
    if (C === 'Z') { if (Math.hypot(x - sx, y - sy) > .004) push('L', { x: sx, y: sy }); push('Z', { x: sx, y: sy }); x = sx; y = sy; last = C; continue; }
    if (C === 'M') { x = bx + num(); y = by + num(); sx = x; sy = y; out.push({ t: 'M', x, y }); cmd = r ? 'l' : 'L'; last = C; continue; }
    let e;
    if (C === 'L') e = { t: 'L', x: bx + num(), y: by + num() };
    else if (C === 'H') e = { t: 'L', x: bx + num(), y };
    else if (C === 'V') e = { t: 'L', x, y: by + num() };
    else if (C === 'C') e = { t: 'C', x1: bx + num(), y1: by + num(), x2: bx + num(), y2: by + num(), x: bx + num(), y: by + num() };
    else if (C === 'S') { const q = /[CS]/.test(last); e = { t: 'C', x1: q ? 2 * x - px : x, y1: q ? 2 * y - py : y, x2: bx + num(), y2: by + num(), x: bx + num(), y: by + num() }; }
    else if (C === 'A') e = { t: 'A', rx: num(), ry: num(), rot: num(), big: flag(), cw: flag(), x: bx + num(), y: by + num() };
    else throw new Error('comando ' + cmd);
    if (e.t === 'C') { px = e.x2; py = e.y2; }
    push(e.t, e); x = e.x; y = e.y; last = C;
  }
  return out;
}
function arcPoints(s, n) {
  let { rx, ry } = s; const phi = s.rot * Math.PI / 180, c = Math.cos(phi), k = Math.sin(phi);
  const dx = (s.x0 - s.x) / 2, dy = (s.y0 - s.y) / 2, X = c * dx + k * dy, Y = -k * dx + c * dy;
  const l = X * X / rx / rx + Y * Y / ry / ry; if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
  const q = Math.max(0, (rx * rx * ry * ry - rx * rx * Y * Y - ry * ry * X * X) / (rx * rx * Y * Y + ry * ry * X * X));
  const f = (s.big === s.cw ? -1 : 1) * Math.sqrt(q), cx = f * rx * Y / ry, cy = -f * ry * X / rx;
  const a0 = Math.atan2((Y - cy) / ry, (X - cx) / rx); let da = Math.atan2((-Y - cy) / ry, (-X - cx) / rx) - a0;
  if (s.cw && da < 0) da += 2 * Math.PI; if (!s.cw && da > 0) da -= 2 * Math.PI;
  return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + da * i / n, u = rx * Math.cos(a) + cx, v = ry * Math.sin(a) + cy; return [c * u - k * v + (s.x0 + s.x) / 2, k * u + c * v + (s.y0 + s.y) / 2]; });
}
function sample(s) {
  if (s.t === 'M' || s.t === 'Z') return [];
  const span = s.t === 'C' ? Math.hypot(s.x1 - s.x0, s.y1 - s.y0) + Math.hypot(s.x2 - s.x1, s.y2 - s.y1) + Math.hypot(s.x - s.x2, s.y - s.y2) : s.t === 'A' ? Math.max(s.rx, s.ry) * 6.3 : Math.hypot(s.x - s.x0, s.y - s.y0);
  const n = Math.max(1, Math.ceil(span / .05));
  if (s.t === 'A') return arcPoints(s, n);
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = 1 - t;
    if (s.t === 'L') return [s.x0 + (s.x - s.x0) * t, s.y0 + (s.y - s.y0) * t];
    return [u * u * u * s.x0 + 3 * u * u * t * s.x1 + 3 * u * t * t * s.x2 + t * t * t * s.x, u * u * u * s.y0 + 3 * u * u * t * s.y1 + 3 * u * t * t * s.y2 + t * t * t * s.y];
  });
}
/* trazado relativo y sin ceros de más; arrastra el punto ya redondeado para no acumular error */
const nf = v => { v = Math.round(v * 100) / 100; return v === 0 ? '0' : String(v).replace(/^(-?)0\./, '$1.'); };
const join = a => a.reduce((s, v) => { const t = nf(v); return s + (s && t[0] !== '-' && !(t[0] === '.' && /\.\d*$/.test(s)) ? ' ' : '') + t; }, '');
function write(segs) {
  let out = '', x = 0, y = 0, prev = '', open = null, px, py;
  const r = v => Math.round(v * 100) / 100, add = (c, a) => { const t = join(a); out += (c === prev && c !== 'm' ? (/^[-]/.test(t) || (t[0] === '.' && /\.\d*$/.test(out)) ? '' : ' ') : c) + t; prev = c; };
  for (const s of segs) {
    if (s.t === 'Z') { if (open && Math.hypot(open[0] - x, open[1] - y) < .02) { out += 'z'; prev = 'z'; x = open[0]; y = open[1]; } continue; }
    const from = s.t === 'M' ? null : [s.x0, s.y0];
    if (from && (!open || Math.hypot(from[0] - x, from[1] - y) > .03)) { add('M', from); x = r(from[0]); y = r(from[1]); open = [x, y]; }
    if (s.t === 'M') { open = null; continue; }
    const X = r(s.x), Y = r(s.y), dx = X - x, dy = Y - y;
    if (s.t === 'L') { if (Math.abs(dx) < .005 && Math.abs(dy) < .005) { if (prev === 'M') add('h', [.01]); } else if (Math.abs(dy) < .005) add('h', [dx]); else if (Math.abs(dx) < .005) add('v', [dy]); else add('l', [dx, dy]); px = null; }
    else if (s.t === 'C') {
      const sm = px != null && Math.hypot(2 * x - px - s.x1, 2 * y - py - s.y1) < .012;
      if (sm) add('s', [s.x2 - x, s.y2 - y, dx, dy]); else add('c', [s.x1 - x, s.y1 - y, s.x2 - x, s.y2 - y, dx, dy]);
      px = s.x2; py = s.y2;
    } else { add('a', [s.rx, s.ry, s.rot, s.big, s.cw, dx, dy]); px = null; }
    x = X; y = Y;
  }
  return out;
}

/* ---------- la fuente ---------- */
async function source(name) {
  if (DRAWN[name]) return segments(DRAWN[name]);
  const mod = await import(pathToFileURL(path.join(PKG, 'dist/esm', name + 'Icon.js')));
  const segs = [];
  for (const [tag, a] of mod.default) {
    let d;
    if (tag === 'path') d = a.d;
    else if (tag === 'circle' || tag === 'ellipse') { const rx = +(a.r ?? a.rx), ry = +(a.r ?? a.ry); d = `M${+a.cx - rx} ${a.cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0z`; }
    else if (tag === 'rect') { const r = +(a.rx || 0), x = +(a.x || 0), y = +(a.y || 0), w = a.width - 2 * r, h = a.height - 2 * r; d = `M${x + r} ${y}h${w}a${r} ${r} 0 0 1 ${r} ${r}v${h}a${r} ${r} 0 0 1 ${-r} ${r}h${-w}a${r} ${r} 0 0 1 ${-r} ${-r}v${-h}a${r} ${r} 0 0 1 ${r} ${-r}z`.replace(/a0 0 0 0 1 0 0/g, ''); }
    else throw new Error(name + ': ' + tag);
    let own = segments(d);
    if (a.fill === 'currentColor') {
      /* un punto relleno pasa a ser un punto de trazo; un relleno mayor no tiene equivalente */
      const xs = own.map(s => s.x), ys = own.map(s => s.y), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
      if (Math.max(w, h) > 2.6) problems.push(`${name}: relleno de ${w.toFixed(1)}×${h.toFixed(1)}`);
      own = segments(`M${(Math.max(...xs) + Math.min(...xs)) / 2} ${(Math.max(...ys) + Math.min(...ys)) / 2}h.01`);
    }
    if (a.transform) {
      const [p, q, u, v, e, f] = a.transform.match(/-?[\d.]+(?:e-?\d+)?/g).map(Number), at = (x, y) => [p * x + u * y + e, q * x + v * y + f], mirror = p * v - q * u < 0;
      own = own.map(s => { const t = { ...s }; for (const [i, j] of [['x', 'y'], ['x0', 'y0'], ['x1', 'y1'], ['x2', 'y2']]) if (s[i] != null) [t[i], t[j]] = at(s[i], s[j]); if (s.t === 'A' && mirror) t.cw = 1 - s.cw; return t; });
    }
    segs.push(...own);
  }
  return segs;
}

/* ---------- la silueta ---------- */
const K = 14, PAD = 3, N = (24 + 2 * PAD) * K, INF = 1e9;
/* distancia euclídea al cuadrado a la máscara (Felzenszwalb), en píxeles */
function edt(mask) {
  const g = new Float64Array(N * N), f = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1);
  for (let i = 0; i < N * N; i++) g[i] = mask[i] ? 0 : INF;
  const pass = (o, st) => {
    for (let q = 0; q < N; q++) f[q] = g[o + q * st];
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < N; q++) {
      let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < N; q++) { while (z[k + 1] < q) k++; g[o + q * st] = (q - v[k]) ** 2 + f[v[k]]; }
  };
  for (let x = 0; x < N; x++) pass(x, N);
  for (let y = 0; y < N; y++) pass(y * N, 1);
  return g;
}
const mapMask = (g, fn) => { const m = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) m[i] = fn(g[i]) ? 1 : 0; return m; };
function flood(m, from, value, to) {
  const st = [from]; let n = 0; m[from] = to;
  while (st.length) { const i = st.pop(), x = i % N; n++; for (const j of [x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) if (j >= 0 && j < N * N && m[j] === value) { m[j] = to; st.push(j); } }
  return n;
}
function simplify(p, tol) {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p[p.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let far = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) { const h = L ? Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / L : Math.hypot(p[i][0] - a[0], p[i][1] - a[1]); if (h > far) { far = h; at = i; } }
  return far <= tol ? [a, b] : simplify(p.slice(0, at + 1), tol).slice(0, -1).concat(simplify(p.slice(at), tol));
}
function contours(m) {
  const seen = new Set(), out = [], on = (x, y) => x >= 0 && y >= 0 && x < N && y < N && m[y * N + x];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!on(x, y) || on(x, y - 1) || seen.has(y * N + x)) continue;
    /* recorre el borde por las aristas de los píxeles, con la figura a la derecha */
    let cx = x, cy = y, d = 0; const pts = [];
    do {
      if (d === 0) seen.add(cy * N + cx);
      pts.push([cx, cy]);
      const [ax, ay] = [[1, 0], [0, 1], [-1, 0], [0, -1]][d]; cx += ax; cy += ay;
      const L = [[cx, cy - 1], [cx, cy], [cx - 1, cy], [cx - 1, cy - 1]][d], R = [[cx, cy], [cx - 1, cy], [cx - 1, cy - 1], [cx, cy - 1]][d];
      if (on(...L)) d = (d + 3) % 4; else if (!on(...R)) d = (d + 1) % 4;
    } while (cx !== x || cy !== y || d !== 0);
    out.push(pts);
  }
  return out;
}
/* Un tramo que casi se cierra (un busto, una nube con hueco, un anillo) cuenta como cara y se cierra
   con una recta; con `all`, también los muy abiertos. `extra` es un polígono puesto a mano. */
function fillChains(segs, ink, all, extra) {
  const paint = ring => {
    for (let py = 0; py < N && ring.length > 2; py++) {
      const y = (py + .5) / K - PAD, xs = [];
      ring.forEach(([ax, ay], i) => { const [bx, by] = ring[(i + 1) % ring.length]; if (ay > y !== by > y) xs.push(ax + (bx - ax) * (y - ay) / (by - ay)); });
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let px = Math.ceil((xs[i] + PAD) * K); px <= (xs[i + 1] + PAD) * K; px++) ink[py * N + px] = 1;
    }
  };
  let ring = [];
  const close = () => {
    if (ring.length > 2 && all !== '-') {
      let len = 0, area = 0; const [a, b] = [ring[0], ring[ring.length - 1]];
      ring.forEach(([x, y], i) => { const [X, Y] = ring[(i + 1) % ring.length]; area += x * Y - X * y; if (i < ring.length - 1) len += Math.hypot(X - x, Y - y); });
      if (Math.abs(area) / 2 > 12 && (all === '+' || Math.hypot(a[0] - b[0], a[1] - b[1]) / len < .42)) paint(ring);
    }
    ring = [];
  };
  for (const s of segs) { if (s.t === 'M') close(); else ring.push(...sample(s)); }
  close();
  if (extra) paint(extra);
}
function silhouette(segs, reach, all, extra) {
  if (all === '!') return { d: '', inside: () => false };
  const ink = new Uint8Array(N * N);
  for (const s of segs) for (const [x, y] of sample(s)) { const i = Math.round((y + PAD) * K) * N + Math.round((x + PAD) * K); if (i >= 0 && i < N * N) ink[i] = 1; }
  fillChains(segs, ink, all, extra);
  const near = edt(ink), free = mapMask(near, d => d > (reach * K) ** 2);
  flood(free, 0, 1, 2);
  const out = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) out[i] = free[i] === 2 ? 1 : 0;
  const core = mapMask(edt(out), d => d > ((reach + .35) * K) ** 2), body = mapMask(edt(core), d => d < (.35 * K) ** 2);
  /* fuera las motas que no llegan a formar una cara */
  for (let i = 0; i < N * N; i++) if (body[i] === 1) { const n = flood(body, i, 1, 3); if (n < 3 * K * K) flood(body, i, 3, 0); }
  for (let i = 0; i < N * N; i++) body[i] = body[i] ? 1 : 0;
  let area = 0; for (let i = 0; i < N * N; i++) area += body[i];
  if (area < 14 * K * K) return { d: '', inside: () => false };
  const depth = edt(mapMask(body, v => !v));
  const polys = contours(body).map(p => {
    const u = p.map(([x, y]) => [(x - .5) / K - PAD, (y - .5) / K - PAD]), h = u.length >> 1;
    return simplify(u.slice(0, h + 1), .13).slice(0, -1).concat(simplify(u.slice(h).concat([u[0]]), .13).slice(0, -1));
  }).filter(p => p.length > 2);
  let d = '';
  for (const p of polys) {
    const q = p.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
    d += 'M' + join(q[0]); let [x, y] = q[0], prev = '';
    for (const [X, Y] of q.slice(1)) { const t = join([X - x, Y - y]); d += (prev && (t[0] === '-' || (t[0] === '.' && /\.\d*$/.test(d))) ? '' : prev ? ' ' : 'l') + t; prev = 'l'; x = X; y = Y; }
    d += 'z';
  }
  const inside = (x, y) => { const i = Math.round((y + PAD) * K) * N + Math.round((x + PAD) * K); return depth[i] > (.95 * K) ** 2; };
  return { d, inside };
}

/* ---------- catálogo ---------- */
export const slug = s => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/* parte un segmento por donde entra o sale de la figura, para que cada trozo vaya con los suyos */
const sub = (s, a, b) => {
  const p = sample(s), n = p.length - 1, [x0, y0] = p[Math.round(a * n)], [x, y] = p[Math.round(b * n)];
  if (s.t === 'L') return { t: 'L', x0, y0, x, y };
  if (s.t === 'A') return { ...s, x0, y0, x, y, big: 0 };
  const at = (u, v, w) => { const f = (c0, c1, c2, c3) => (1 - u) * (1 - v) * (1 - w) * c0 + ((1 - u) * (1 - v) * w + (1 - u) * v * (1 - w) + u * (1 - v) * (1 - w)) * c1 + ((1 - u) * v * w + u * (1 - v) * w + u * v * (1 - w)) * c2 + u * v * w * c3; return [f(s.x0, s.x1, s.x2, s.x), f(s.y0, s.y1, s.y2, s.y)]; };
  const [x1, y1] = at(a, a, b), [x2, y2] = at(a, b, b);
  return { t: 'C', x0, y0, x1, y1, x2, y2, x, y };
};
function divide(s, inside) {
  const p = sample(s), n = p.length - 1, runs = [];
  p.forEach((q, i) => { const v = inside(...q), last = runs[runs.length - 1]; if (last && last.in === v) last.b = i; else runs.push({ in: v, a: last ? last.b : 0, b: i }); });
  /* un trozo de menos de 1,5 unidades no merece corte: se queda con la mayoría */
  if (runs.length < 2 || runs.length > 5 || runs.some(r => (r.b - r.a) * .05 < 1.5) || (s.t === 'A' && s.big)) return [{ in: p.filter(q => inside(...q)).length > p.length / 2, s }];
  return runs.map(r => ({ in: r.in, s: sub(s, r.a / n, r.b / n) }));
}
async function draw(src) {
  const [, name, all, reach, poly] = /^(\w+?)([+!-]?)(?:@([\d.]+))?(?:\[([\d.,;]+)\])?$/.exec(src), segs = await source(name);
  const body = silhouette(segs, +reach || 1.3, all, poly && poly.split(';').map(p => p.split(',').map(Number)));
  const outer = [], inner = [];
  for (const s of segs) { if (s.t === 'M' || s.t === 'Z') { outer.push(s); inner.push(s); continue; } for (const part of divide(s, body.inside)) (part.in ? inner : outer).push(part.s); }
  return [write(outer), write(inner), body.d].join('|');
}

const kinds = [...(/const ICON = \{([\s\S]*?)\n  \};/.exec(fs.readFileSync(path.join(ROOT, 'graphx.js'), 'utf8'))[1]).matchAll(/^    (\w+): '/gm)].map(m => m[1]);
globalThis.window = undefined; delete globalThis.window;
await import(pathToFileURL(path.join(ROOT, 'graphx-shapes.js')));
const facets = Object.values(globalThis.GraphX.shapes.iconSets).flat();
const taken = new Map(), areas = [], names = new Set();
for (const [id, es, en, text] of AREAS) {
  const icons = [];
  for (const line of text.trim().split('\n')) {
    const m = /^\s*([a-z0-9-]+)\s+(\S+)\s+(.+?) \/ (.+)$/.exec(line);
    if (!m) { problems.push('línea sin formato: ' + line); continue; }
    if (names.has(m[1]) || facets.includes(m[1]) || kinds.includes(m[1])) problems.push('nombre repetido: ' + m[1]);
    names.add(m[1]);
    icons.push([m[1], await draw(m[2]), m[3].split(/\s*,\s*/), m[4].split(/\s*,\s*/)]);
  }
  areas.push([id, es, en, icons]);
}
const native = [];
for (const line of NATIVE.trim().split('\n')) {
  const [name, src] = line.trim().split(/\s+/);
  if (!facets.includes(name) && !kinds.includes(name)) problems.push('no es un nombre de GraphX: ' + name);
  native.push([name, await draw(src)]);
}
/* un sinónimo no puede apuntar a dos dibujos ni tapar un nombre */
for (const [, , , icons] of areas) for (const [name, , es, en] of icons) for (const list of [es, en]) for (const a of list) {
  const k = slug(a); if (k === name) continue;
  if (names.has(k) || native.some(n => n[0] === k) || (taken.has(k) && taken.get(k) !== name)) problems.push(`sinónimo repetido: ${a} (${name} y ${taken.get(k) || k})`);
  taken.set(k, name);
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }

const q = s => "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
const total = areas.reduce((n, a) => n + a[3].length, 0);
const data = `  const AREAS = [\n${areas.map(([id, es, en, icons]) => `    [${q(id)}, ${q(es)}, ${q(en)}, {\n${icons.map(([n, d, a, b]) => `      ${q(n)}: ${q([d, a.join(','), b.join(',')].join('|'))}`).join(',\n')}\n    }]`).join(',\n')}\n  ];\n  const NATIVE = {\n${native.map(([n, d]) => `    ${n}: ${q(d)}`).join(',\n')}\n  };`;
const src = fs.readFileSync(path.join(ROOT, 'tools/icons.tpl.js'), 'utf8').replace('/*DATA*/', () => data);
if (process.argv.includes('--check')) {
  const same = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === src;
  console.log(same ? `✓ graphx-icons.js corresponde al catálogo (${total} iconos)` : '✗ graphx-icons.js no corresponde al catálogo: ejecuta npm run icons');
  process.exit(same ? 0 : 1);
}
fs.writeFileSync(OUT, src);
console.log(`✓ graphx-icons.js · ${total} iconos en ${areas.length} áreas y ${native.length} versiones de los propios · ${Math.round(src.length / 1024)} KB`);
