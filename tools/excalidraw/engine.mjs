/* Monta specs de GraphX en jsdom con las fuentes del repositorio, sin dist/ ni navegador.
   La biblioteca de Excalidraw sale de lo que dibuja el motor: si una forma cambia, cambia su pieza. */
import { JSDOM } from 'jsdom';
import fs from 'fs';
import { MODULES, read, ELK, CSS } from '../sources.mjs';
import { parsePath, flatten } from './convert.mjs';
import { textWidth } from './text.mjs';

const EPOCH = Date.UTC(2026, 0, 15, 9, 0, 0);

export function createEngine() {
  const dom = new JSDOM('<!doctype html><html data-theme="light"><head></head><body></body></html>', { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
  const w = dom.window;
  w.matchMedia = q => ({ matches: /prefers-reduced-motion/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  w.Element.prototype.setPointerCapture = function () {};
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!w.PointerEvent) w.PointerEvent = class extends w.MouseEvent {};
  /* medir con la tabla de la fuente que usará Excalidraw: el resultado no depende de la máquina */
  w.HTMLCanvasElement.prototype.getContext = () => ({
    font: '13px sans-serif',
    measureText(t) {
      const m = /(?:(\d{3}|bold|normal)\s+)?([\d.]+)px\s*(.*)$/.exec(this.font) || [];
      return { width: textWidth(t, +m[2] || 13, { mono: /mono|menlo|consol|courier/i.test(m[3] || ''), weight: m[1] === 'bold' ? 700 : +m[1] || 400 }) };
    },
    setTransform() {}, clearRect() {}, fillRect() {}, beginPath() {}, arc() {}, fill() {}, stroke() {}, scale() {}, save() {}, restore() {}, moveTo() {}, lineTo() {}, closePath() {}, translate() {}, setLineDash() {}, rect() {}, clip() {}, bezierCurveTo() {}, quadraticCurveTo() {}, fillText() {}, createLinearGradient: () => ({ addColorStop() {} })
  });
  /* jsdom no mide caminos y las señales de las aristas se reparten a lo largo de su trazo */
  const walk = el => { const pts = parsePath(el.getAttribute('d') || '').flatMap(s => flatten(s, [1, 0, 0, 1, 0, 0])), at = [0]; for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, at }; };
  w.SVGElement.prototype.getTotalLength = function () { return walk(this).at.pop() || 0; };
  w.SVGElement.prototype.getPointAtLength = function (l) {
    const { pts, at } = walk(this); if (!pts.length) return { x: 0, y: 0 }; const i = at.findIndex(a => a >= l); if (i <= 0) { const p = i ? pts[pts.length - 1] : pts[0]; return { x: p[0], y: p[1] }; }
    const t = (l - at[i - 1]) / (at[i] - at[i - 1] || 1); return { x: pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, y: pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t };
  };
  /* azar y reloj fijos: dos ejecuciones dan el mismo dibujo */
  w.eval(`(()=>{let s=1;Math.random=()=>{s=(s*16807)%2147483647;return s/2147483647};const D=Date;const t=${EPOCH};window.Date=class extends D{constructor(...a){a.length?super(...a):super(t)}static now(){return t}};})()`);
  const style = w.document.createElement('style'); style.textContent = read(CSS); w.document.head.appendChild(style);
  w.eval(read(ELK.file));
  for (const m of MODULES.filter(m => m.id !== 'visuals')) w.eval(read(m.file));
  const GraphX = w.GraphX, packs = new URL('../../packs/', import.meta.url);
  /* los packs de dominio de la casa, por su nombre */
  for (const f of fs.readdirSync(packs).filter(f => f.endsWith('.json')).sort()) GraphX.packs.define(w.JSON.parse(fs.readFileSync(new URL(f, packs), 'utf8')));
  /* layout para sacar muestras: cada pieza a su tamaño natural; las que comparten `par` quedan enfrentadas */
  const L = GraphX.layouts, has = L.has; L.muestrario = sampler; L.has = m => m === 'muestrario' || has(m);
  return {
    window: w, GraphX, close: () => w.close(),
    async mount(spec, { width = 1440, height = 900, theme = 'light', depth, tab } = {}) {
      w.document.documentElement.setAttribute('data-theme', theme);
      const host = w.document.createElement('div'); host.className = 'gx'; w.document.body.appendChild(host);
      for (const [k, v] of [['clientWidth', width], ['clientHeight', height], ['offsetWidth', width], ['offsetHeight', height]]) Object.defineProperty(w.HTMLElement.prototype, k, { configurable: true, get: () => v });
      w.Element.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, width, height, right: width, bottom: height });
      const copy = JSON.parse(JSON.stringify(spec));
      const inst = GraphX.mount(host, copy, { hints: false });
      await inst.ready;
      await new Promise(r => w.setTimeout(r, 60));
      return { host, inst, spec: copy, remove() { try { inst.destroy && inst.destroy(); } catch { /* sin desmontar */ } host.remove(); } };
    }
  };
}
function sampler({ M, roots, vis, vedges, size }) {
  const rects = new Map(), paths = new Map(), rows = new Map(); let y = 0;
  for (const id of roots.filter(r => vis.has(r))) { const k = M.get(id).par ?? id; if (!rows.has(k)) rows.set(k, []); rows.get(k).push(id); }
  for (const ids of rows.values()) {
    const z = ids.map(id => size(id)), h = Math.max(...z.map(q => q.h)); let x = 0;
    ids.forEach((id, i) => { rects.set(id, { x, y: y + (h - z[i].h) / 2, w: z[i].w, h: z[i].h }); x += z[i].w + (M.get(id).hueco || 180); }); y += h + 90;
  }
  for (const v of vedges) { const a = rects.get(v.from), b = rects.get(v.to), my = a.y + a.h / 2, p = { x: a.x + a.w, y: my }, q = { x: b.x, y: my }, w = v.label ? 100 : 0; paths.set(v.id, { pts: [p, q], label: w ? { x: (p.x + q.x - w) / 2, y: my - 10, w, h: 20 } : null }); }
  return { rects, paths, bbox: { x: 0, y: 0, w: 1200, h: y }, deco: [] };
}
