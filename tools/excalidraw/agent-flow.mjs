/* Agent Flow se dibuja con HTML y CSS, así que aquí no hay un SVG que convertir. La geometría, el reparto, los textos, los
   iconos y las marcas salen de agent-flow/*.ts y los colores de agent-flow.css; las posiciones dentro de la tarjeta siguen sus medidas. */
import fs from 'fs';
import { fileURLToPath } from 'url';
import { build } from 'esbuild';
import { cascade } from './css.mjs';
import { convert, parsePath } from './convert.mjs';
import { arrow, assemble } from './elements.mjs';
import { baseline, textWidth } from './text.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
/* los iconos y las marcas son componentes: con este JSX devuelven su árbol, sin React */
const jsx = { name: 'arbol', setup(b) {
  b.onResolve({ filter: /^react(\/jsx-runtime)?$/ }, a => ({ path: a.path, namespace: 'arbol' }));
  b.onLoad({ filter: /.*/, namespace: 'arbol' }, () => ({ contents: 'export const jsx=(type,props)=>({type,props:props||{}}),jsxs=jsx,Fragment="g";export const memo=x=>x' }));
} };
export async function agentFlow(engine) {
  const entry = "export * from './layout';export * from './routes';export * from './signals';export * from './strings';export { actorAt, readSession } from './record';";
  const js = (await build({ stdin: { contents: entry, resolveDir: root + 'agent-flow', loader: 'ts' }, bundle: true, write: false, format: 'esm', jsx: 'automatic', plugins: [jsx], logLevel: 'warning' })).outputFiles[0].text;
  const F = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
  const doc = engine.window.document.implementation.createHTMLDocument(''), style = doc.createElement('style');
  style.textContent = fs.readFileSync(root + 'agent-flow/agent-flow.css', 'utf8'); doc.head.appendChild(style);
  return new AgentFlow(F, doc, cascade(doc));
}

const TONES = { active: 'trabajando', waiting: 'en-espera', complete: 'terminado', error: 'fallido', idle: 'inactivo' };
const NS = 'http://www.w3.org/2000/svg';

class AgentFlow {
  constructor(F, doc, css) { Object.assign(this, { F, doc, css, hosts: new Map(), t: F.strings('es') }); }
  /* un punto del árbol con el color de la rama y el estado puestos, para resolver ahí cualquier color de la hoja */
  host(accent, tone) {
    const k = accent + '|' + tone; if (this.hosts.has(k)) return this.hosts.get(k);
    const a = this.doc.createElement('div'), b = this.doc.createElement('div'), c = this.doc.createElement('div'); a.className = 'gx-agent-flow'; b.className = 'agent-flow'; c.setAttribute('data-tone', tone || 'idle'); c.setAttribute('style', '--flow-accent:' + (accent || 'var(--flow-default)'));
    const svg = this.doc.createElementNS(NS, 'svg'); a.append(b); b.append(c); c.append(svg); this.doc.body.append(a); this.hosts.set(k, svg); return svg;
  }
  color(expr, accent, tone) { const p = this.doc.createElementNS(NS, 'path'); p.setAttribute('fill', expr); this.host(accent, tone).append(p); const c = this.css.color(p, 'fill'); p.remove(); return c; }
  pen(accent, tone) { return new Pen(this, accent, tone); }
  get bg() { return this.color('var(--flow-bg)'); }

  wrap(text, size, width, max) {
    const out = []; let line = '';
    for (const w of String(text).split(/\s+/)) { const next = line ? line + ' ' + w : w; if (textWidth(next, size) <= width || !line) line = next; else { out.push(line); line = w; } }
    out.push(line); if (out.length <= max) return out.map(l => this.cut(l, size, width));
    return [...out.slice(0, max - 1), this.cut(out.slice(max - 1).join(' '), size, width)];
  }
  cut(text, size, width) { if (textWidth(text, size) <= width) return text; let t = text; while (t && textWidth(t + '…', size) > width) t = t.slice(0, -1); return t.trimEnd() + '…'; }

  /* tarjeta de agente: 300 de ancho y hasta 152 de alto, o 228×96 de lejos */
  card({ actor, task, marker, accent, level = 'expanded', elapsed, attempt }) {
    const { F, t } = this, tone = actor.tone, compact = level === 'compact', { width: W, height: H } = F.levelGeometry('down', level), p = this.pen(accent, tone), process = task && task.process, kind = process ? 'process' : task ? 'subagent' : 'agent', live = ['active', 'waiting', 'error'].includes(tone);
    const g = compact ? 44 : 34, px = compact ? 14 : 12, icon = process ? { monitor: 'monitor', loop: 'loop', background: 'terminal' }[process.kind] : marker ? (marker === 'shell' ? 'terminal' : 'flow') : 'agent';
    const border = live ? 'color-mix(in oklab, var(--flow-status) 58%, var(--flow-line))' : 'var(--flow-line)';
    const frame = p.rect(0, 0, W, H, { r: 12, fill: 'var(--flow-panel)', stroke: border, sw: compact ? 1.5 : 1, dash: process ? 'dashed' : 'solid', cls: 'card' });
    const top = compact ? (H - g) / 2 : 11, head = nameTop => { p.group++; const f = 'color-mix(in oklab, var(--flow-accent) 17%, var(--flow-panel))'; if (kind === 'subagent') p.ellipse(px, nameTop, g, g, { fill: f, cls: 'glyph-bg' }); else p.rect(px, nameTop, g, g, { r: compact ? 14 : 10, fill: f, cls: 'glyph-bg' }); const s = compact ? 26 : 19; p.icon(icon, px + (g - s) / 2, nameTop + (g - s) / 2, s, 'color-mix(in oklab, var(--flow-accent) 62%, var(--foreground))'); const m = compact ? 24 : 17; p.rect(px + g + 6 - m - 2, nameTop + g + 5 - m - 2, m + 4, m + 4, { r: 9, fill: 'var(--flow-panel)', cls: 'estado-fondo' }); p.mark(tone, px + g + 6 - m, nameTop + g + 5 - m, m); p.group = 0; };
    head(top);
    const tx = px + g + (compact ? 12 : 10);
    if (compact) {
      const lines = this.wrap(actor.name, 21, W - tx - 14, 2), state = this.wrap(actor.label, 18, W - tx - 14, lines.length > 1 ? 1 : 2), h = lines.length * 24.2 + state.length * 21.6, y = (H - h) / 2;
      p.text(lines, tx, y, 21, 'var(--foreground)', { lh: 1.15, cls: 't' }); p.text(state, tx, y + lines.length * 24.2, 18, 'var(--flow-status)', { lh: 1.2, cls: 'st' });
      return p.prims;
    }
    const aside = elapsed ? textWidth(elapsed, 12) + 10 : 0;
    p.text([this.cut(actor.name, 14, W - tx - 12 - aside)], tx, top - .2, 14, 'var(--foreground)', { lh: 1.3, cls: 't' }); p.text([this.cut(actor.label, 12, W - tx - 12 - (attempt ? 40 : 0))], tx, top + 18, 12, 'var(--flow-status)', { lh: 1.35, cls: 'st' });
    if (elapsed) p.text([elapsed], W - 12, top, 12, 'var(--flow-dim)', { lh: 1.35, anchor: 'right', cls: 'tiempo' });
    if (attempt) { p.group++; const w = 26 + textWidth(attempt, 11); p.rect(W - 12 - w, top + 18, w, 15, { r: 6, fill: 'color-mix(in oklab, var(--flow-warn) 15%, var(--flow-panel))', cls: 'intento' }); p.icon('loop', W - 12 - w + 6, top + 20, 11, 'var(--flow-warn)'); p.text([attempt], W - 18, top + 18, 11, 'var(--flow-warn)', { lh: 1.35, anchor: 'right' }); p.group = 0; }
    let y = top + 34.4 + 8; const IW = W - 24, body = 'color-mix(in oklab, var(--foreground) 88%, var(--flow-dim))', trouble = tone === 'error' ? actor.error : tone === 'waiting' ? actor.waitingFor : null;
    if (trouble) { const l = this.wrap(trouble, 12, IW - 10, 2), h = l.length * 16.2 + 8; p.rect(9, y, W - 18, h, { r: 7, fill: 'color-mix(in oklab, var(--flow-status) 11%, var(--flow-panel))', cls: 'motivo' }); p.text(l, 17, y + 4, 12, 'var(--foreground)', { lh: 1.35 }); y += h; } else if (process) { p.text([process.cadence || actor.label], 12, y, 12.5, body, { lh: 1.4 }); y += 17.5; if (elapsed) { p.text([`${t.started} hace ${elapsed}`], 12, y, 11.5, 'var(--flow-dim)', { lh: 1.35 }); y += 15.5; } } else { const said = (actor.speech && actor.speech.text) || (actor.activity && (actor.activity.text || actor.activity.label)), l = this.wrap(said || (task ? t.subagent : t.self), 12.5, IW, 2); p.text(l, 12, y, 12.5, said ? body : 'var(--flow-dim)', { lh: 1.4 }); y += l.length * 17.5; }
    if (actor.tools && actor.tools.length && !trouble) {
      y += 8; const list = actor.tools.slice(0, 2), names = list.map(e => (e.file ? e.file.split(/[\\/]/).pop() : e.text || e.label)), each = (IW - 6 * (list.length - 1)) / list.length; let x = 12, spare = 0;
      list.forEach((e, i) => { const room = each + spare - 30, n = this.cut(names[i], 11.5, room), w = 30 + textWidth(n, 11.5), [ic, tn] = F.toolIcon(e.label); spare = Math.max(0, each + spare - w); p.group++; p.rect(x, y, w, 22, { r: 6, fill: 'color-mix(in oklab, var(--foreground) 6%, var(--flow-panel))', cls: 'herramienta' }); p.icon(ic, x + 5, y + 4.5, 13, { write: 'var(--flow-write)', search: 'var(--flow-search)', run: 'var(--flow-warn)' }[tn] || 'var(--flow-tool)'); p.text([n], x + 23, y + 3.2, 11.5, tone === 'active' && !i ? 'var(--foreground)' : 'var(--flow-dim)', { lh: 1.35 }); x += w + 6; }); p.group = 0; y += 22;
    }
    if (actor.usage) { y += 8; this.foot(p, actor.usage, 12, y, IW); y += 15.5; }
    frame.h = Math.min(H, Math.round(y + 11)); return p.prims;
  }
  foot(p, usage, x, y, w) {
    const c = usage.context; let at = x;
    if (c) { const n = this.F.contextPercent(c), tone = n >= 90 ? 'var(--flow-bad)' : n >= 75 ? 'var(--flow-warn)' : null; p.group++; p.rect(at, y + 5.2, 58, 5, { r: 1.2, fill: 'color-mix(in oklab, var(--foreground) 13%, var(--flow-panel))', cls: 'contexto-fondo' }); p.rect(at, y + 5.2, Math.max(1, 58 * n / 100), 5, { r: 1.2, fill: tone || 'var(--flow-tool)', cls: 'contexto' }); p.text([n + '%'], at + 64, y, 11.5, tone || 'var(--flow-dim)', { lh: 1.35 }); at += 74 + textWidth(n + '%', 11.5); p.group = 0; }
    p.text([`${this.F.formatCount(usage.tokens)} ${this.t.tokens}`], at, y, 11.5, 'var(--flow-dim)', { lh: 1.35 }); if (usage.cost !== undefined) p.text([this.F.formatCost(usage.cost)], x + w, y, 11.5, 'var(--foreground)', { lh: 1.35, anchor: 'right' });
  }
  /* de lejos, una tarjeta por rama: 620×344 */
  summary({ title, actor, tasks = [], accent, elapsed, tokens, cost }) {
    const { width: W, height: H } = this.F.levelGeometry('down', 'overview'), tone = actor.tone, p = this.pen(accent, tone), hot = tone === 'error' || tone === 'waiting';
    p.rect(0, 0, W, H, { r: 40, sw: 4, fill: hot ? 'color-mix(in oklab, var(--flow-status) 8%, var(--flow-panel))' : 'var(--flow-panel)', stroke: hot ? 'var(--flow-status)' : `color-mix(in oklab, var(--flow-accent) ${tone === 'active' ? 62 : 30}%, var(--flow-line))`, cls: 'card' });
    const x = 36, IW = W - 72, lines = this.wrap(title, 50, IW - 78, 2), th = Math.max(58, lines.length * 55); p.mark(tone, x, 28 + (th - 58) / 2, 58); p.text(lines, x + 78, 28 + (th - lines.length * 55) / 2, 50, 'var(--foreground)', { lh: 1.1, cls: 't' });
    let y = 28 + th + 6; p.text([this.cut(actor.label, 42, IW)], x, y, 42, 'var(--flow-status)', { lh: 1.2, cls: 'st' }); y += 56.4; const foot = H - 34 - 50.4, my = y + (foot - 6 - y - 38) / 2;
    p.group++; tasks.slice(0, 11).forEach((s, i) => { const q = this.pen(accent, s); q.group = p.group; q.mark(s, x + i * 49, my, 38); p.prims.push(...q.prims); }); if (tasks.length > 11) p.text(['+' + (tasks.length - 11)], x + 11 * 49, my, 32, 'var(--flow-dim)', { lh: 1.2 }); p.group = 0;
    let at = x; for (const s of [elapsed, tokens && this.F.formatCount(tokens)]) if (s) { p.text([s], at, foot, 42, 'var(--flow-dim)', { lh: 1.2 }); at += textWidth(s, 42) + 24; } if (cost !== undefined) p.text([this.F.formatCost(cost)], W - x, foot, 42, 'var(--foreground)', { lh: 1.2, anchor: 'right' });
    const c = actor.usage && actor.usage.context; if (c) { const n = this.F.contextPercent(c); p.rect(x, H - 26, IW, 8, { r: 2, fill: 'color-mix(in oklab, var(--foreground) 13%, var(--flow-panel))', cls: 'contexto-fondo' }); p.rect(x, H - 26, IW * n / 100, 8, { r: 2, fill: 'var(--flow-tool)', cls: 'contexto' }); }
    return p.prims;
  }
  coordinator({ title, actor, width, height, level = 'expanded' }) {
    const p = this.pen(null, actor.tone), k = { expanded: [40, 22, 16, 12, 12, 11, 17], compact: [58, 34, 27, 19, 12, 11, 17], overview: [112, 62, 52, 42, 30, 26, 46] }[level], [m, ic, fs1, fs2, gap, r, st] = k, wide = level === 'expanded' && width >= 560;
    p.rect(0, 0, width, height, { r: 16, fill: 'color-mix(in oklab, var(--flow-branch) 9%, var(--flow-panel))', stroke: 'color-mix(in oklab, var(--flow-branch) 42%, var(--flow-line))', cls: 'card' });
    const nw = Math.max(textWidth(title, fs1), textWidth(actor.label, fs2)), said = wide && actor.speech ? this.wrap(actor.speech.text, 12.5, 323, 2) : null, sw = said ? 12 + 6 + 16 + Math.max(...said.map(l => textWidth(l, 12.5))) : 0, u = wide && actor.usage, uw = u ? 12 + 95 : 0, total = 10 + m + gap + nw + sw + uw + 16;
    let x = (width - total) / 2 + 10; const cy = height / 2; p.group++; p.rect(x, cy - m / 2, m, m, { r, fill: 'var(--flow-branch)', cls: 'glyph-bg' }); p.icon('flow', x + (m - ic) / 2, cy - ic / 2, ic, 'var(--flow-panel)'); p.rect(x + m + 4 - st, cy + m / 2 + 3 - st, st + 4, st + 4, { r: 9, fill: 'var(--flow-panel)', cls: 'estado-fondo' }); p.mark(actor.tone, x + m + 6 - st, cy + m / 2 + 5 - st, st); p.group = 0; x += m + gap;
    const h1 = fs1 * 1.25, h2 = fs2 * 1.35, y = cy - (h1 + h2) / 2; p.text([title], x, y, fs1, 'var(--foreground)', { lh: 1.25, cls: 't' }); p.text([actor.label], x, y + h1, fs2, 'var(--flow-branch)', { lh: 1.35, cls: 'st' }); x += nw;
    if (said) { x += 18; p.line([[x, cy - 17], [x, cy + 17]], 'color-mix(in oklab, var(--flow-branch) 35%, var(--flow-line))'); p.text(said, x + 16, cy - said.length * 8.4, 12.5, 'var(--foreground)', { lh: 1.35 }); x += sw - 18; }
    if (u) { x += 12; const c = u.context, n = c ? this.F.contextPercent(c) : 0; if (c) { p.rect(x, cy - 11.5, 58, 5, { r: 1.2, fill: 'color-mix(in oklab, var(--foreground) 13%, var(--flow-panel))', cls: 'contexto-fondo' }); p.rect(x, cy - 11.5, 58 * n / 100, 5, { r: 1.2, fill: 'var(--flow-tool)', cls: 'contexto' }); p.text([n + '%'], x + 64, cy - 17, 11.5, 'var(--flow-dim)', { lh: 1.35 }); } p.text([this.F.formatCost(u.cost)], x, cy + 1, 11.5, 'var(--flow-dim)', { lh: 1.35 }); }
    return p.prims;
  }
  /* la caja de una rama, con sus cuentas por estado */
  cluster({ title, accent, width, height, tones = [], operating, marker }) {
    const p = this.pen(accent, 'idle');
    p.rect(0, 0, width, height, { r: 18, fill: 'color-mix(in oklab, var(--flow-accent) 5%, color-mix(in oklab, var(--flow-panel) 52%, var(--flow-bg)))', stroke: `color-mix(in oklab, var(--flow-accent) ${operating ? 62 : 30}%, var(--flow-line))`, dash: marker ? 'dashed' : 'solid', cls: 'card' });
    p.rect(17, 17.5, 9, 9, { r: 2.5, fill: 'var(--flow-accent)', cls: 'color' }); let x = width - 14;
    const counts = ['error', 'waiting', 'active', 'complete', 'idle'].map(s => [s, tones.filter(q => q === s).length]).filter(q => q[1]).reverse(); if (tones.length > 1) counts.forEach(([s, n]) => { const q = this.pen(accent, s), w = textWidth(n, 12); q.group = ++p.group; q.text([String(n)], x - w, 14, 12, 'var(--flow-status)', { lh: 1.35 }); q.mark(s, x - w - 17, 15.5, 13); p.prims.push(...q.prims); x -= w + 26; }); p.group = 0;
    p.text([this.cut(title, 13, x - 42)], 34, 13.2, 13, 'var(--foreground)', { lh: 1.35, cls: 't' }); return p.prims;
  }
  put(prims, id, piece, x = 0, y = 0) {
    for (const p of prims) { if (p.kind === 'line') p.pts = p.pts.map(q => [q[0] + x, q[1] + y]); else if (p.kind === 'text') { p.x += x; p.base += y; } else { p.x += x; p.y += y; } }
    return assemble(prims, { id, piece, bg: this.bg, bind: false });
  }
  /* trazo de layout.ts o routes.ts → sus vértices, sin el redondeo de las esquinas */
  static points(d) { const s = parsePath(d)[0], out = [s.from]; s.segs.forEach((q, i) => { if (q.t === 'Q') out.push(q.q); else if (i === s.segs.length - 1) out.push(q.p); }); return out; }
  link(id, pts, { from, to, returned, tone, accent, groups }) {
    const c = this.rgb(tone === 'error' ? 'var(--flow-bad)' : returned ? 'color-mix(in oklab, var(--flow-accent) 38%, var(--flow-dim))' : 'color-mix(in oklab, var(--flow-accent) 72%, var(--flow-line))', accent);
    return arrow(id, pts, { from, to, startHead: returned ? 'arrow' : null, endHead: returned ? null : 'arrow', stroke: c, sw: 1.75, dash: returned ? 'dotted' : 'solid', piece: returned ? 'agente/vuelta' : 'agente/encargo', groups });
  }
  relation(id, pts, { from, to, kind, coordinator, label, at }) {
    const c = this.rgb(coordinator ? 'color-mix(in oklab, var(--flow-branch) 46%, var(--flow-bg))' : kind === 'file' ? 'var(--flow-warn)' : 'var(--flow-tool)');
    /* en un hueco corto la etiqueta taparía el trazo: va encima, en su pastilla, como en el lienzo. La del coordinador es solo su icono */
    const w = label ? textWidth(label, 11) : 0, short = label && !coordinator && Math.max(...pts.map(q => Math.abs(q[0] - at[0]))) * 2 < w + 60, chip = at && (coordinator || short), out = arrow(id, pts, { from, to, endHead: kind === 'relay' ? 'arrow' : null, stroke: c, sw: 1.75, dash: kind === 'file' ? 'dashed' : 'solid', piece: coordinator ? 'agente/reparto' : kind === 'file' ? 'agente/fichero' : 'agente/relevo', ...(label && !coordinator && !short ? { label: { lines: [label], size: 11.5, color: c, at } } : {}) });
    if (!chip) return out;
    const p = this.pen(null, 'idle'), W = coordinator ? 22 : w + 30, H = 22, x = at[0] - W / 2, y = (coordinator ? at[1] : Math.min(...pts.map(q => q[1])) - 17) - H / 2, ink = coordinator ? 'var(--flow-branch)' : kind === 'file' ? 'var(--flow-warn)' : 'var(--flow-tool)';
    p.group = 1; p[coordinator ? 'ellipse' : 'rect'](x, y, W, H, { r: 11, fill: 'var(--flow-panel)', stroke: `color-mix(in oklab, ${ink} 48%, var(--flow-line))`, cls: 'pastilla' }); p.icon(kind === 'file' ? 'file' : coordinator ? 'message' : 'relay', coordinator ? at[0] - 6.5 : x + 6, y + 4.5, 13, ink); if (!coordinator) p.text([label], x + 23, y + 3.6, 11, ink, { lh: 1.35 });
    return [...out, ...assemble(p.prims, { id: id + '.marcas', bg: this.bg, base: () => false, bind: false }).els];
  }
  rgb(expr, accent, tone) { const c = this.color(expr, accent, tone); return '#' + [0, 1, 2].map(i => Math.round(c[i]).toString(16).padStart(2, '0')).join(''); }

  /* un documento de Agent Flow entero, con las tarjetas completas */
  scene(source, prefix) {
    const { F } = this, { branches, relations = [], arrangement = 'fit' } = source.agentFlow, els = [], boxes = new Map(), session = F.readSession(source), S = F.makeScene(branches, 'down', arrangement, false, {});
    const seen = (from, to) => { const ms = (to ?? session.end) - from; return ms >= 1000 ? F.formatDuration(ms) : null; }, later = [];
    for (const { branch, box, nodes } of S.clusters) {
      const { run } = branch, id = `${prefix}.${run.key}`, main = F.actorAt(branch, undefined, null, this.t);
      if (run.marker === 'coordinator') { const r = this.put(this.coordinator({ title: run.tabTitle, actor: main, width: box.width, height: box.height }), id, 'agente/coordinador', box.x, box.y); els.push(...r.els); boxes.set(run.key, r.anchor); continue; }
      const states = [run.marker ? null : main.tone, ...branch.tasks.map(k => F.actorAt(branch, k, null, this.t).tone)].filter(Boolean), c = this.put(this.cluster({ title: run.tabTitle, accent: run.color, width: box.width, height: box.height, tones: states, operating: states.includes('active'), marker: run.marker }), id + '.rama', 'agente/rama', box.x, box.y);
      els.push(...c.els); boxes.set(run.key, c.anchor); const cards = new Map();
      nodes.forEach(({ task, at }) => { const actor = F.actorAt(branch, task, null, this.t), end = task ? task.returnedAt : branch.end; const show = end !== undefined || ['active', 'waiting'].includes(actor.tone); const r = this.put(this.card({ actor, task, marker: task ? null : run.marker, accent: run.color, elapsed: show ? seen(task ? task.at : branch.start, end) : null, attempt: task && task.attempt }), `${id}.${task ? task.id : 'principal'}`, 'agente/tarjeta-' + TONES[actor.tone], box.x + at.x, box.y + at.y); cards.set(`${at.x},${at.y}`, r); later.push(...r.els); });
      nodes.forEach(({ task, at, parent }) => { if (!parent || !task) return; const returned = task.returnedAt !== undefined, from = cards.get(`${parent.x},${parent.y}`).anchor, to = cards.get(`${at.x},${at.y}`).anchor, pts = AgentFlow.points(F.edgeGeometry(parent, at, 'down', returned, box.height).d).map(q => [q[0] + box.x, q[1] + box.y]); pts[0][1] = from.y + from.height; els.push(...this.link(`${id}.${task.id}.encargo`, pts, { from, to, returned, tone: F.actorAt(branch, task, null, this.t).tone, accent: run.color })); });
    }
    const rel = F.routeRelations(S, relations, 'down').flatMap(({ relation: q, d, label }) => this.relation(`${prefix}.${q.key}`, AgentFlow.points(d), { from: F.fromCoordinator(q) ? [...boxes.entries()].find(([k]) => (branches.find(b => b.run.key === k) || { run: {} }).run.marker === 'coordinator')[1] : boxes.get(q.from), to: boxes.get(q.to), kind: q.kind, coordinator: F.fromCoordinator(q), label: q.label, at: [label.x, label.y] }));
    return { els: [...els, ...rel, ...later], bg: this.rgb('var(--flow-bg)') };
  }

  /* las piezas de la biblioteca */
  pieces(add) {
    const { t } = this, usage = { tokens: 84200, cost: .91, context: { input: 96000, window: 200000 } }, tools = [{ label: 'Edit', file: 'src/pedido.test.ts' }, { label: 'Read', file: 'src/pedido.ts' }], A = '#397ea6';
    const says = { active: { speech: { text: 'La revisión encontró un caso límite. Añado la prueba que falta.' }, tools }, waiting: { waitingFor: 'Permiso para publicar la versión en preproducción.' }, complete: { speech: { text: 'Aprobado, con una nota: falta cubrir los turnos que cruzan la medianoche.' }, tools: [{ label: 'Grep', text: 'toLocaleDate' }] }, error: { error: 'La prueba de integración agotó su plazo tras 10 minutos.' }, idle: {} };
    const put = (id, name, prims, piece = id) => add(id, name, this.put(prims, 'gx.' + id.replace('/', '-'), piece).els, 'agent-flow');
    for (const [tone, es] of Object.entries(TONES)) put('agente/tarjeta-' + es, `Agent Flow · Agente ${t.tones[tone].toLowerCase()} (300×152)`, this.card({ actor: { name: 'Agente principal', label: t.tones[tone], tone, usage: tone === 'idle' ? undefined : usage, ...says[tone] }, accent: A, elapsed: tone === 'idle' ? null : '12m 40s' }));
    put('agente/subagente', 'Agent Flow · Subagente que ha vuelto, segundo intento', this.card({ actor: { name: 'Revisor', label: t.returned, tone: 'complete', usage: { tokens: 18400, cost: .12, context: { input: 160000, window: 200000 } }, ...says.complete }, task: {}, accent: A, elapsed: '4m 30s', attempt: 2 }));
    for (const [kind, cadence] of [['monitor', 'Vigila la compilación cada minuto'], ['loop', 'Repite las pruebas cada 10 minutos'], ['background', 'Servidor de desarrollo']]) put('agente/proceso-' + kind, `Agent Flow · Proceso: ${t[kind].toLowerCase()} (${kind})`, this.card({ actor: { name: t[kind], label: t.tones.active, tone: 'active' }, task: { process: { kind, cadence } }, accent: A, elapsed: '8m 05s' }));
    for (const [tone, es] of Object.entries(TONES)) put('agente/ficha-' + es, `Agent Flow · Ficha ${t.tones[tone].toLowerCase()} (228×96)`, this.card({ actor: { name: tone === 'complete' ? 'Pruebas de extremo a extremo' : 'Revisor', label: t.tones[tone], tone }, task: tone === 'active' ? null : {}, accent: A, level: 'compact' }));
    for (const [tone, es] of Object.entries(TONES)) put('agente/resumen-' + es, `Agent Flow · Resumen de rama ${t.tones[tone].toLowerCase()} (620×344)`, this.summary({ title: 'Aplicación web', actor: { tone, label: t.tones[tone], usage }, tasks: tone === 'idle' ? [] : tone === 'complete' ? Array(5).fill(tone) : ['complete', 'complete', tone, 'active', 'idle'], accent: A, elapsed: '38m 20s', tokens: 212000, cost: 2.35 }));
    const boss = { label: t.tones.active, tone: 'active', speech: { text: 'Dos ramas abiertas. El cambio sale cuando la revisión y las pruebas coincidan.' }, usage };
    put('agente/coordinador', 'Agent Flow · Coordinador con mensaje', this.coordinator({ title: t.coordinator, actor: boss, width: 680, height: 82 }));
    for (const [level, w, h, name] of [['expanded', 236, 82, 'tarjeta'], ['compact', 300, 96, 'ficha'], ['overview', 480, 176, 'resumen']]) put('agente/coordinador-' + name, `Agent Flow · Coordinador (${w}×${h})`, this.coordinator({ title: t.coordinator, actor: { ...boss, speech: null }, width: w, height: h, level }));
    put('agente/rama', 'Agent Flow · Caja de rama', this.cluster({ title: 'Aplicación', accent: A, width: 656, height: 412, tones: ['active', 'complete', 'complete', 'waiting'], operating: true }));
    for (const [tone, es] of Object.entries(TONES)) { const p = this.pen(null, tone); p.group = 0; p.mark(tone, 0, 0, 24); put('agente/estado-' + es, `Agent Flow · Marca de estado: ${t.tones[tone].toLowerCase()}`, p.prims); }
    const line = [[0, 0], [170, 0]]; for (const [id, name, els] of [['encargo', 'Encargo a un subagente', this.link('gx.agente-encargo', line, { accent: A })], ['vuelta', 'Encargo que ha vuelto', this.link('gx.agente-vuelta', line, { accent: A, returned: true })], ['relevo', 'Relevo entre ramas', this.relation('gx.agente-relevo', line, { kind: 'relay', label: 'contrato de la API', at: [85, 0] })], ['fichero', 'Fichero compartido', this.relation('gx.agente-fichero', line, { kind: 'file', label: 'openapi.yaml', at: [85, 0] })], ['reparto', 'Reparto del coordinador', this.relation('gx.agente-reparto', line, { kind: 'relay', coordinator: true, at: [85, 0] })]]) add('agente/' + id, 'Agent Flow · ' + name, els, 'agent-flow');
  }
}

/* trazos con la misma forma que los de convert.mjs, medidos en píxeles de la hoja */
class Pen {
  constructor(af, accent, tone) { Object.assign(this, { af, accent, tone, prims: [], group: 0 }); }
  c(expr) { return expr ? this.af.color(expr, this.accent, this.tone) : null; }
  add(p) { const q = { opacity: 1, group: this.group, fill: null, stroke: null, sw: 1, dash: 'solid', ...p }; q.cls = ['gx-' + (p.cls || 'trazo')]; this.prims.push(q); return q; }
  rect(x, y, w, h, o) { return this.add({ kind: 'rectangle', x, y, w, h, r: o.r || 0, ...o, fill: this.c(o.fill), stroke: this.c(o.stroke) }); }
  ellipse(x, y, w, h, o) { return this.add({ kind: 'ellipse', x, y, w, h, ...o, fill: this.c(o.fill), stroke: this.c(o.stroke) }); }
  line(pts, stroke) { return this.add({ kind: 'line', pts, closed: false, stroke: this.c(stroke) }); }
  text(lines, x, top, size, color, { lh = 1.35, anchor = 'left', cls = 'texto' } = {}) { return this.add({ kind: 'text', lines, x, base: top + baseline(size, lh), size, mono: false, color: this.c(color), anchor, gap: lh * size, angle: 0, cls }); }
  /* un icono o una marca: su árbol de JSX, colocado y pasado por el conversor */
  tree(node, x, y, size, color) {
    const host = this.af.host(this.accent, this.tone), doc = this.af.doc, k = size / 16, make = n => { const e = doc.createElementNS(NS, n.type); for (const [a, v] of Object.entries(n.props)) if (a !== 'children' && a !== 'viewBox' && v != null) e.setAttribute(a === 'className' ? 'class' : a === 'pathLength' ? a : a.replace(/[A-Z]/g, c => '-' + c.toLowerCase()), v); for (const c of [n.props.children].flat(3)) if (c && c.type) e.append(make(c)); return e; };
    const svg = make(node); if (color) svg.setAttribute('style', 'color:' + color); host.append(svg);
    const own = this.group || ++this.af.seq; for (const p of convert(svg, this.af.css, { matrix: [k, 0, 0, k, x, y] })) this.prims.push({ ...p, el: null, group: own, cls: ['gx-' + (color ? 'icono' : 'estado')] }); svg.remove();
  }
  icon(name, x, y, size, color) { this.tree(this.af.F.Icon({ name, size }), x, y, size, color); }
  mark(tone, x, y, size) { this.tree(this.af.F.StateMark({ tone, size }), x, y, size); }
}
AgentFlow.prototype.seq = 100;
