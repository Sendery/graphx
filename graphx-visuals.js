/* GraphX Visuals · staged flows, proportional ribbons and execution waterfalls.
 * Optional, dependency-free SVG renderer. Coexists with GraphX; does not load ELK.
 * GraphX.visuals.mount(host, { nodes, edges, spans?, stages? }, options)
 * Values are data, never HTML. All clocks and observers belong to the instance.
 */
(function (global) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const COLORS = ['#b8f277', '#6bbaff', '#c49bff', '#ffbc78', '#67dfce'];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const number = (v, fallback) => v == null ? fallback : Number(v);
  const finite = (v, name) => { if (!Number.isFinite(v) || v < 0) throw new Error('GraphX Visuals: invalid ' + name); return v; };
  const mix = (a, b, t) => a + (b - a) * t;
  const fmt = v => Math.round(v * 100) / 100;
  let serial = 0;

  function model(spec) {
    if (!spec || !Array.isArray(spec.nodes) || !spec.nodes.length) throw new Error('GraphX Visuals: nodes are required');
    const nodes = spec.nodes.map((n, i) => {
      if (!n || typeof n.id !== 'string' || !n.id) throw new Error('GraphX Visuals: each node needs an id');
      const color = /^#[0-9a-f]{6}$/i.test(n.color || '') ? n.color : COLORS[i % COLORS.length];
      return Object.assign({}, n, { label: String(n.label || n.id), color, latency: finite(number(n.latency, 0), 'latency'), series: (n.series || []).map(v => finite(Number(v), 'series')) });
    });
    const byId = new Map(nodes.map(n => [n.id, n]));
    if (byId.size !== nodes.length) throw new Error('GraphX Visuals: duplicate node id');
    const incoming = new Map(nodes.map(n => [n.id, []])), outgoing = new Map(nodes.map(n => [n.id, []]));
    const edgeIds = new Set();
    const edges = (spec.edges || []).map((e, i) => {
      const id = e.id == null ? 'edge-' + i : String(e.id);
      if (edgeIds.has(id)) throw new Error('GraphX Visuals: duplicate edge id');
      edgeIds.add(id);
      if (!byId.has(e.from) || !byId.has(e.to)) throw new Error('GraphX Visuals: unknown edge endpoint');
      const edge = Object.assign({}, e, { id, value: finite(number(e.value, number(e.weight, 1)), 'edge value') });
      incoming.get(e.to).push(edge); outgoing.get(e.from).push(edge); return edge;
    });
    const pending = new Map(nodes.map(n => [n.id, incoming.get(n.id).length]));
    const levels = new Map(nodes.map(n => [n.id, 0]));
    const queue = nodes.filter(n => !pending.get(n.id)).map(n => n.id);
    for (let i = 0; i < queue.length; i++) for (const e of outgoing.get(queue[i])) {
      levels.set(e.to, Math.max(levels.get(e.to), levels.get(e.from) + 1));
      pending.set(e.to, pending.get(e.to) - 1); if (!pending.get(e.to)) queue.push(e.to);
    }
    if (queue.length !== nodes.length) throw new Error('GraphX Visuals: staged flows must be acyclic; use the GraphX engine for cycles');
    nodes.forEach(n => {
      n.stage = n.stage == null ? levels.get(n.id) : finite(Number(n.stage), 'stage');
      if (!Number.isInteger(n.stage)) throw new Error('GraphX Visuals: stage must be an integer');
      n.input = finite(incoming.get(n.id).reduce((s, e) => s + e.value, 0), 'total input');
      n.output = finite(outgoing.get(n.id).reduce((s, e) => s + e.value, 0), 'total output');
      n.value = Math.max(n.input, n.output);
    });
    if (edges.some(e => byId.get(e.from).stage >= byId.get(e.to).stage)) throw new Error('GraphX Visuals: edges must advance through stages');
    const spanIds = new Set();
    const spans = (spec.spans || []).map((s, i) => {
      if (!byId.has(s.node)) throw new Error('GraphX Visuals: unknown span node');
      const id = s.id == null ? 'span-' + i : String(s.id);
      if (spanIds.has(id)) throw new Error('GraphX Visuals: duplicate span id');
      spanIds.add(id);
      return Object.assign({}, s, { id, start: finite(Number(s.start), 'span start'), duration: finite(Number(s.duration), 'span duration') });
    }).sort((a, b) => a.start - b.start);
    return { nodes, edges, byId, incoming, outgoing, spans, stages: spec.stages || [], duration: finite(Math.max(1, ...spans.map(s => s.start + s.duration)), 'total duration') };
  }

  function layout(m, view) {
    const stageIds = [...new Set(m.nodes.map(n => n.stage))].sort((a, b) => a - b);
    const cols = stageIds.map(stage => m.nodes.filter(n => n.stage === stage));
    const width = Math.max(1040, cols.length * 240 + 70);
    const height = view === 'trace' ? Math.max(470, m.spans.length * 63 + 135) : Math.max(510, Math.max(...cols.map(c => c.length)) * 112 + 145);
    const nodes = new Map(), edges = new Map();
    const xOf = i => 46 + i * (width - 242) / Math.max(1, cols.length - 1);
    if (view === 'trace') {
      const startX = 218, track = width - startX - 65;
      m.spans.forEach((sp, i) => nodes.set('span:' + sp.id, { id: sp.node, x: startX + sp.start / m.duration * track, y: 88 + i * 63, w: Math.max(3, sp.duration / m.duration * track), h: 30, labelX: 28, labelY: 107 + i * 63, duration: sp.duration, start: sp.start }));
      return { width, height, nodes, edges, cols, stageIds, startX, track };
    }
    const sum = c => c.reduce((s, n) => s + n.value, 0);
    // One scale for every column preserves values, including unbalanced sources/sinks.
    const scale = Math.min(...cols.map(c => (height - 150 - Math.max(0, c.length - 1) * 38) / Math.max(1, sum(c))));
    cols.forEach((col, i) => {
      let y = 78 + (height - 150 - sum(col) * scale - (col.length - 1) * 38) / 2;
      col.forEach((n, j) => {
        if (view === 'flow') {
          const h = n.value * scale;
          nodes.set(n.id, { id: n.id, x: xOf(i) + 68, y, w: 13, h }); y += h + 38;
        } else {
          const center = 78 + (j + .5) * (height - 136) / col.length;
          nodes.set(n.id, { id: n.id, x: xOf(i), y: center - 41, w: 154, h: 82 });
        }
      });
    });
    const inOffset = new Map(), outOffset = new Map();
    m.edges.forEach(e => {
      const a = nodes.get(e.from), b = nodes.get(e.to);
      let y1 = a.y + a.h / 2, y2 = b.y + b.h / 2, h = 2;
      if (view === 'flow') {
        h = e.value * scale;
        y1 = a.y + (outOffset.get(e.from) || 0) + h / 2;
        y2 = b.y + (inOffset.get(e.to) || 0) + h / 2;
        outOffset.set(e.from, (outOffset.get(e.from) || 0) + h);
        inOffset.set(e.to, (inOffset.get(e.to) || 0) + h);
      }
      edges.set(e.id, { x1: a.x + a.w, y1, x2: b.x, y2, h });
    });
    return { width, height, nodes, edges, cols, stageIds };
  }
  function point(e, t) {
    const c = (e.x1 + e.x2) / 2, u = 1 - t;
    return { x: u * u * u * e.x1 + 3 * u * u * t * c + 3 * u * t * t * c + t * t * t * e.x2, y: u * u * u * e.y1 + 3 * u * u * t * e.y1 + 3 * u * t * t * e.y2 + t * t * t * e.y2 };
  }
  const curve = e => `M${e.x1},${e.y1}C${(e.x1 + e.x2) / 2},${e.y1} ${(e.x1 + e.x2) / 2},${e.y2} ${e.x2},${e.y2}`;
  const ribbon = e => { const c = (e.x1 + e.x2) / 2, h = e.h / 2; return `M${e.x1},${e.y1 - h}C${c},${e.y1 - h} ${c},${e.y2 - h} ${e.x2},${e.y2 - h}L${e.x2},${e.y2 + h}C${c},${e.y2 + h} ${c},${e.y1 + h} ${e.x1},${e.y1 + h}Z`; };
  function ringPath(cx, cy, outer, inner, start, end) {
    const p = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    const a = p(outer, start), b = p(outer, end), c = p(inner, end), d = p(inner, start), large = end - start > Math.PI ? 1 : 0;
    return `M${a}A${outer},${outer} 0 ${large} 1 ${b}L${c}A${inner},${inner} 0 ${large} 0 ${d}Z`;
  }

  function mount(host, spec, options) {
    const opts = options || {}, doc = host.ownerDocument, win = doc.defaultView || global;
    let m = model(spec);
    let view = opts.view || 'network';
    const validView = v => ['network', 'flow', 'trace'].includes(v);
    if (!validView(view)) throw new Error('GraphX Visuals: unknown view');
    if (host._gxVisuals) host._gxVisuals.destroy();
    const prefix = 'gxv-' + (++serial) + '-';
    const listeners = [], media = win.matchMedia ? win.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const state = { selected: null, view, motion: opts.motion !== false && !(media && media.matches), playing: false, progress: 0, zoom: 1, x: 0, y: 0, dead: false };
    let scene, transition = null, clock = 0, last = 0, rafId = null, inViewport = true, drag = null, suppressClick = false;
    let nodeEls = new Map(), edgeEls = new Map();
    const svgEl = (tag, attrs, parent, text) => {
      const e = doc.createElementNS(NS, tag);
      Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, String(v)));
      if (text != null) e.textContent = String(text);
      if (parent) parent.appendChild(e); return e;
    };
    const on = (el, event, fn, opt) => { el.addEventListener(event, fn, opt); listeners.push(() => el.removeEventListener(event, fn, opt)); };
    const attrs = (el, values) => Object.entries(values).forEach(([k, v]) => el.setAttribute(k, String(v)));
    host.classList.add('gxv');
    const svg = svgEl('svg', { class: 'gxv-canvas', role: 'group', 'aria-label': opts.label || 'Diagrama interactivo', tabindex: '0' }, host);
    const defs = svgEl('defs', {}, svg);
    const grid = svgEl('pattern', { id: prefix + 'grid', width: 24, height: 24, patternUnits: 'userSpaceOnUse' }, defs);
    svgEl('circle', { cx: 1, cy: 1, r: .7, fill: '#758398', opacity: .18 }, grid);
    const backdrop = svgEl('rect', { width: '100%', height: '100%', fill: 'url(#' + prefix + 'grid)' }, svg);
    const camera = svgEl('g', { class: 'gxv-camera' }, svg);
    const decorations = svgEl('g', { class: 'gxv-decorations', 'aria-hidden': 'true' }, camera);
    const paths = svgEl('g', { class: 'gxv-paths' }, camera);
    const cards = svgEl('g', { class: 'gxv-cards' }, camera);
    const playhead = svgEl('g', { class: 'gxv-playhead', 'aria-hidden': 'true' }, camera);
    const playline = svgEl('line', { stroke: '#d8fbaa', 'stroke-width': 1.5, 'stroke-dasharray': '4 5' }, playhead);
    const playdot = svgEl('circle', { r: 4, fill: '#d8fbaa' }, playhead);
    const playlabel = svgEl('text', { fill: '#d8fbaa', 'font-size': 11, 'font-family': 'monospace' }, playhead);

    function emit(type, value) {
      if (state.dead) return;
      host.dispatchEvent(new win.CustomEvent('gxv:' + type, { detail: value, bubbles: true }));
      const cb = opts['on' + type[0].toUpperCase() + type.slice(1)]; if (cb) cb(value);
    }
    function accessibleSelect(el, id) {
      el.setAttribute('role', 'button'); el.setAttribute('tabindex', '0'); el.dataset.node = id;
    }
    function syncElements() {
      const target = scene;
      for (const [key, el] of nodeEls) if (!target.nodes.has(key)) { el.group.remove(); nodeEls.delete(key); }
      for (const [key, r] of target.nodes) {
        const n = m.byId.get(r.id);
        let el = nodeEls.get(key);
        if (!el) {
          const group = svgEl('g', { class: 'gxv-node' }, cards); accessibleSelect(group, n.id);
          const halo = svgEl('rect', { class: 'gxv-halo', fill: 'none', 'stroke-width': 1, rx: 16 }, group);
          const body = svgEl('rect', { class: 'gxv-body', rx: 11 }, group);
          const dot = svgEl('circle', { r: 3.5, class: 'gxv-status' }, group);
          const label = svgEl('text', { class: 'gxv-label' }, group);
          const sub = svgEl('text', { class: 'gxv-sub' }, group);
          const metric = svgEl('text', { class: 'gxv-metric' }, group);
          const spark = svgEl('path', { class: 'gxv-spark', fill: 'none', 'stroke-width': 1.6 }, group);
          const title = svgEl('title', {}, group);
          el = { group, halo, body, dot, label, sub, metric, spark, title }; nodeEls.set(key, el);
        }
        el.group.dataset.node = n.id;
        el.group.setAttribute('aria-label', n.label + ', ' + (view === 'trace' ? fmt(r.duration) + ' milisegundos' : fmt(n.value) + ' ' + (opts.unit || 'unidades')));
        el.label.textContent = n.label;
        el.sub.textContent = view === 'trace' ? 'inicio ' + fmt(r.start) + ' ms' : (n.subtitle || n.kind || 'servicio');
        el.metric.textContent = view === 'trace' ? fmt(r.duration) + ' ms' : view === 'flow' ? fmt(n.value).toLocaleString('es-ES') + ' ' + (opts.unit || '') : fmt(n.latency) + ' ms';
        el.title.textContent = n.label + ' · ' + n.value + ' ' + (opts.unit || 'unidades') + ' · ' + n.latency + ' ms';
        attrs(el.dot, { fill: n.color }); attrs(el.halo, { stroke: n.color }); attrs(el.spark, { stroke: n.color });
      }
      for (const [id, el] of edgeEls) if (!target.edges.has(id)) { el.group.remove(); el.gradient.remove(); edgeEls.delete(id); }
      for (const e of m.edges) {
        if (!target.edges.has(e.id)) continue;
        let el = edgeEls.get(e.id);
        const a = m.byId.get(e.from), b = m.byId.get(e.to);
        if (!el) {
          const gradientId = prefix + 'edge-' + edgeEls.size + '-' + (++serial);
          const gradient = svgEl('linearGradient', { id: gradientId, gradientUnits: 'userSpaceOnUse' }, defs);
          svgEl('stop', { offset: '0%', 'stop-color': a.color }, gradient);
          svgEl('stop', { offset: '100%', 'stop-color': b.color }, gradient);
          const group = svgEl('g', { class: 'gxv-edge' }, paths);
          const area = svgEl('path', { class: 'gxv-ribbon', fill: 'url(#' + gradientId + ')' }, group);
          const line = svgEl('path', { class: 'gxv-line', fill: 'none', stroke: 'url(#' + gradientId + ')' }, group);
          const hit = svgEl('path', { fill: 'none', stroke: 'transparent', 'stroke-width': 18, class: 'gxv-edge-hit' }, group);
          const dots = Array.from({ length: 3 }, () => svgEl('circle', { r: 2.5, fill: a.color, class: 'gxv-packet', 'pointer-events': 'none' }, group));
          svgEl('title', {}, group, a.label + ' → ' + b.label);
          accessibleSelect(group, e.to); group.dataset.edge = e.id;
          el = { group, area, line, hit, dots, gradient }; edgeEls.set(e.id, el);
        }
        el.gradient.children[0].setAttribute('stop-color', a.color); el.gradient.children[1].setAttribute('stop-color', b.color);
        el.value = e.value;
        el.from = e.from; el.to = e.to;
        el.dots.forEach(d => d.setAttribute('fill', a.color));
        el.group.setAttribute('aria-label', a.label + ' a ' + b.label + ', ' + e.value + ' ' + (opts.unit || 'unidades'));
      }
      decorate(); highlight();
    }
    function decorate() {
      decorations.replaceChildren();
      if (view === 'trace') {
        for (let i = 0; i <= 5; i++) {
          const x = scene.startX + scene.track * i / 5;
          svgEl('line', { x1: x, x2: x, y1: 57, y2: scene.height - 45, stroke: '#27333b', 'stroke-dasharray': i ? '2 6' : '' }, decorations);
          svgEl('text', { x, y: 37, fill: '#7c8b94', 'font-size': 11, 'text-anchor': 'middle', 'font-family': 'monospace' }, decorations, Math.round(m.duration * i / 5) + ' ms');
        }
        if (!m.spans.length) svgEl('text', { x: scene.width / 2, y: 220, fill: '#afbac4', 'text-anchor': 'middle' }, decorations, 'Añade spans para visualizar una ejecución.');
      } else {
        scene.cols.forEach((col, i) => {
          const r = scene.nodes.get(col[0].id), x = r.x + (view === 'flow' ? 6 : 77);
          svgEl('text', { x, y: 30, 'text-anchor': 'middle', fill: '#7c8b94', 'font-size': 10, 'letter-spacing': 2, 'font-family': 'monospace' }, decorations, String(m.stages[scene.stageIds[i]] || 'ETAPA ' + (i + 1)).toUpperCase());
          if (view === 'network' && col.length === 1) [66, 89, 113].forEach((radius, j) => svgEl('circle', { cx: x, cy: r.y + 41, r: radius, fill: 'none', stroke: col[0].color, opacity: .1 - j * .02, 'stroke-dasharray': j === 1 ? '2 7' : '' }, decorations));
        });
      }
    }
    function draw(s) {
      svg.setAttribute('viewBox', `0 0 ${s.width} ${s.height}`);
      host.dataset.view = view;
      host.classList.toggle('gxv-compact', state.zoom < .88 && view === 'network');
      camera.setAttribute('transform', `translate(${s.width / 2 + state.x},${s.height / 2 + state.y}) scale(${state.zoom}) translate(${-s.width / 2},${-s.height / 2})`);
      for (const [key, r] of s.nodes) {
        const el = nodeEls.get(key); if (!el) continue;
        const n = m.byId.get(r.id), compact = state.zoom < .88 && view === 'network';
        el.group.setAttribute('transform', `translate(${fmt(r.x)},${fmt(r.y)})`);
        attrs(el.body, { x: 0, y: compact ? 16 : 0, width: r.w, height: compact ? 50 : r.h, rx: view === 'network' ? 11 : view === 'trace' ? 5 : 3, fill: view === 'network' ? '#142127' : n.color, 'fill-opacity': view === 'trace' ? .22 : 1, stroke: n.color, 'stroke-opacity': view === 'network' ? .36 : .6 });
        attrs(el.halo, { x: -5, y: (compact ? 16 : 0) - 5, width: r.w + 10, height: (compact ? 50 : r.h) + 10 });
        if (view === 'network') {
          attrs(el.dot, { cx: 15, cy: compact ? 42 : 21 });
          attrs(el.label, { x: 27, y: compact ? 46 : 25, 'font-size': compact ? 13 / state.zoom : 13, 'text-anchor': 'start' });
          attrs(el.sub, { x: 14, y: 45 }); attrs(el.metric, { x: 14, y: 66, 'text-anchor': 'start' });
          const values = n.series.length > 1 ? n.series : [1, 1, 1, 1, 1, 1], max = Math.max(1, ...values);
          el.spark.setAttribute('d', values.map((v, i) => (i ? 'L' : 'M') + (86 + i / (values.length - 1) * 52) + ',' + (68 - v / max * 19)).join(''));
        } else if (view === 'flow') {
          const end = n.stage === scene.stageIds[scene.stageIds.length - 1], tx = end ? -12 : r.w + 12;
          attrs(el.label, { x: tx, y: r.h / 2 - 4, 'font-size': 13, 'text-anchor': end ? 'end' : 'start' });
          attrs(el.metric, { x: tx, y: r.h / 2 + 15, 'text-anchor': end ? 'end' : 'start' });
        } else {
          attrs(el.label, { x: 28 - r.x, y: 19, 'font-size': 13, 'text-anchor': 'start' });
          attrs(el.sub, { x: 28 - r.x, y: 38 });
          attrs(el.metric, { x: r.w + 9, y: 19, 'text-anchor': 'start' });
        }
      }
      for (const [id, e] of s.edges) {
        const el = edgeEls.get(id); if (!el) continue;
        attrs(el.gradient, { x1: e.x1, x2: e.x2, y1: e.y1, y2: e.y2 });
        el.area.setAttribute('d', ribbon(e)); el.line.setAttribute('d', curve(e)); el.hit.setAttribute('d', curve(e));
      }
      progress(); particles(s);
    }
    function particles(s) {
      let index = 0;
      const tracing = state.progress > 0 && state.progress < 1;
      const spans = tracing ? new Map(m.spans.map(s => [s.node, s])) : null;
      for (const [id, e] of s.edges) {
        const el = edgeEls.get(id); if (!el) continue;
        const offset = index++ * .11;
        el.dots.forEach((d, i) => {
          let t = (clock * .17 + i / 3 + offset) % 1, visible = state.motion && el.value > 0;
          if (tracing) {
            const a = spans.get(el.from), b = spans.get(el.to);
            visible = visible && i === 0 && a && b && b.start > a.start;
            if (visible) {
              const transit = Math.min(32, b.start - a.start);
              t = (state.progress * m.duration - (b.start - transit)) / transit;
              visible = t >= 0 && t <= 1;
            }
          }
          const p = point(e, clamp(t, 0, 1));
          attrs(d, { cx: fmt(p.x), cy: fmt(p.y), r: tracing ? 3.8 : 2.5, opacity: visible ? Math.sin(clamp(t, 0, 1) * Math.PI) * .95 : 0 });
        });
      }
    }
    function highlight() {
      const linked = new Set(state.selected ? [state.selected] : []);
      m.edges.forEach(e => { if (e.from === state.selected || e.to === state.selected) { linked.add(e.from); linked.add(e.to); } });
      for (const el of nodeEls.values()) {
        const id = el.group.dataset.node;
        el.group.classList.toggle('is-selected', id === state.selected);
        el.group.classList.toggle('is-muted', !!state.selected && !linked.has(id));
        el.group.setAttribute('aria-pressed', String(id === state.selected));
      }
      for (const [id, el] of edgeEls) {
        const e = m.edges.find(e => e.id === id), lit = !state.selected || e.from === state.selected || e.to === state.selected;
        el.group.classList.toggle('is-muted', !lit); el.group.classList.toggle('is-selected', !!state.selected && lit);
      }
    }
    function progress() {
      const time = state.progress * m.duration;
      const tracing = state.progress > 0 && state.progress < 1;
      const participants = new Set(m.spans.map(s => s.node));
      const active = new Set(m.spans.filter(s => time >= s.start && time <= s.start + s.duration).map(s => s.node));
      for (const el of nodeEls.values()) {
        el.group.classList.toggle('is-active', tracing && active.has(el.group.dataset.node));
        el.group.classList.toggle('is-outside-trace', tracing && !participants.has(el.group.dataset.node));
      }
      for (const el of edgeEls.values()) el.group.classList.toggle('is-outside-trace', tracing && !(participants.has(el.from) && participants.has(el.to)));
      playhead.style.display = view === 'trace' && m.spans.length ? '' : 'none';
      if (view === 'trace') {
        const x = scene.startX + state.progress * scene.track;
        attrs(playline, { x1: x, x2: x, y1: 55, y2: scene.height - 43 }); attrs(playdot, { cx: x, cy: 55 }); attrs(playlabel, { x: x + 8, y: scene.height - 23 });
        playlabel.textContent = Math.round(time) + ' ms';
      }
    }
    function interpolate(t) {
      const a = transition.from, b = scene, nodes = new Map(), edges = new Map();
      for (const [key, r] of b.nodes) { const old = a.nodes.get(key) || r, out = Object.assign({}, r); ['x', 'y', 'w', 'h'].forEach(k => out[k] = mix(old[k], r[k], t)); nodes.set(key, out); }
      for (const [key, r] of b.edges) { const old = a.edges.get(key) || r, out = {}; Object.keys(r).forEach(k => out[k] = mix(old[k], r[k], t)); edges.set(key, out); }
      return Object.assign({}, b, { nodes, edges });
    }
    function rebuild(animate) {
      const before = transition ? interpolate(clamp(transition.elapsed / .65, 0, 1)) : scene;
      scene = layout(m, view); syncElements();
      transition = animate && before && state.motion ? { from: before, elapsed: 0 } : null;
      draw(transition ? interpolate(0) : scene); schedule();
    }
    function frame(time) {
      rafId = null; if (state.dead) return;
      const dt = last ? Math.min(.05, (time - last) / 1000) : 0; last = time;
      clock += dt;
      if (transition) {
        transition.elapsed += dt;
        const t = clamp(transition.elapsed / .65, 0, 1), eased = 1 - Math.pow(1 - t, 3);
        draw(interpolate(eased)); if (t >= 1) transition = null;
      } else particles(scene);
      if (state.playing) {
        state.progress = Math.min(1, state.progress + dt / 12); progress();
        emit('progress', { fraction: state.progress, time: state.progress * m.duration, duration: m.duration });
        if (state.progress >= 1) { state.playing = false; emit('play', false); }
      }
      schedule();
    }
    function schedule() {
      if (state.dead || rafId != null || !state.motion || !inViewport || doc.hidden) return;
      rafId = win.requestAnimationFrame(frame);
    }
    function suspend() { if (rafId != null) win.cancelAnimationFrame(rafId); rafId = null; last = 0; }
    function select(id) {
      if (state.dead) return;
      if (id != null && !m.byId.has(id)) throw new Error('GraphX Visuals: unknown selection');
      state.selected = id; highlight(); emit('select', id == null ? null : m.byId.get(id));
    }
    function setProgress(value) {
      if (state.dead) return;
      if (!Number.isFinite(Number(value))) throw new Error('GraphX Visuals: invalid progress');
      state.playing = false; state.progress = clamp(Number(value), 0, 1); progress(); emit('play', false);
      emit('progress', { fraction: state.progress, time: state.progress * m.duration, duration: m.duration });
    }
    function setView(v) {
      if (state.dead) return;
      if (!validView(v)) throw new Error('GraphX Visuals: unknown view');
      if (v === view) return;
      view = v; state.view = v; state.zoom = 1; state.x = state.y = 0;
      rebuild(true); emit('view', v); emit('zoom', state.zoom);
    }
    function setZoom(value) {
      if (state.dead) return;
      if (!Number.isFinite(Number(value))) throw new Error('GraphX Visuals: invalid zoom');
      transition = null; state.zoom = clamp(Number(value), .65, 2); draw(scene); emit('zoom', state.zoom);
    }
    function setMotion(value) {
      if (state.dead) return;
      state.motion = !!value && !(media && media.matches);
      if (!state.motion) { suspend(); state.playing = false; transition = null; draw(scene); emit('play', false); }
      else schedule();
      emit('motion', state.motion);
    }
    on(svg, 'click', e => {
      if (suppressClick) { suppressClick = false; return; }
      const target = e.target.closest('[data-node]'); if (target) select(target.dataset.node); else select(null);
    });
    on(svg, 'keydown', e => {
      const target = e.target.closest('[data-node]');
      if (target && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(target.dataset.node); }
      if (e.key === 'Escape') { e.preventDefault(); select(null); }
      if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom(state.zoom + .15); }
      if (e.key === '-') { e.preventDefault(); setZoom(state.zoom - .15); }
      if (e.key === '0') { state.x = state.y = 0; setZoom(1); }
    });
    on(svg, 'wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom(state.zoom * (e.deltaY < 0 ? 1.08 : .92)); } }, { passive: false });
    on(svg, 'pointerdown', e => {
      if (e.button !== 0 || e.pointerType === 'touch' || e.target.closest('[data-node]')) return;
      drag = { x: e.clientX, y: e.clientY, sx: state.x, sy: state.y, moved: false };
      if (svg.setPointerCapture) svg.setPointerCapture(e.pointerId);
    });
    on(svg, 'pointermove', e => {
      if (!drag) return;
      const rect = svg.getBoundingClientRect(), scale = scene.width / Math.max(1, rect.width);
      if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 4) drag.moved = true;
      state.x = drag.sx + (e.clientX - drag.x) * scale; state.y = drag.sy + (e.clientY - drag.y) * scale; draw(scene);
    });
    on(svg, 'pointerup', () => { suppressClick = !!(drag && drag.moved); drag = null; });
    on(svg, 'pointercancel', () => { drag = null; suppressClick = false; });
    on(doc, 'visibilitychange', () => { suspend(); if (!doc.hidden) schedule(); });
    const mediaChange = () => setMotion(!(media && media.matches) && opts.motion !== false);
    if (media) {
      if (media.addEventListener) { media.addEventListener('change', mediaChange); listeners.push(() => media.removeEventListener('change', mediaChange)); }
      else if (media.addListener) { media.addListener(mediaChange); listeners.push(() => media.removeListener(mediaChange)); }
    }
    const observer = win.IntersectionObserver ? new win.IntersectionObserver(entries => { inViewport = entries[0].isIntersecting; suspend(); if (inViewport) schedule(); }) : null;
    if (observer) observer.observe(host);
    rebuild(false);
    const api = {
      state, select, setView, setZoom, setProgress, setMotion,
      get model() { return m; },
      update(next) {
        if (state.dead) return;
        const nextModel = model(next); m = nextModel;
        if (!m.byId.has(state.selected)) state.selected = null;
        rebuild(true); emit('select', state.selected ? m.byId.get(state.selected) : null);
        emit('progress', { fraction: state.progress, time: state.progress * m.duration, duration: m.duration });
      },
      play() { if (state.dead || !state.motion || !m.spans.length) return; if (state.progress >= 1) state.progress = 0; state.playing = true; emit('play', true); schedule(); },
      pause() { if (state.dead) return; state.playing = false; emit('play', false); },
      reset() { if (state.dead) return; state.x = state.y = 0; setZoom(1); select(null); setProgress(0); },
      exportSVG() {
        if (state.dead) throw new Error('GraphX Visuals: instance destroyed');
        const clone = svg.cloneNode(true), original = svg.querySelectorAll('*'), copied = clone.querySelectorAll('*');
        // Resolve the host stylesheet into presentation styles, so exported SVG is standalone.
        original.forEach((el, i) => {
          const css = win.getComputedStyle(el);
          ['fill', 'stroke', 'stroke-width', 'opacity', 'fill-opacity', 'stroke-opacity', 'font-family', 'font-size', 'font-weight', 'letter-spacing', 'display', 'visibility'].forEach(k => { const v = css.getPropertyValue(k).replace(/url\(["']?[^)]*#([^"')]+)["']?\)/g, 'url(#$1)'); if (v) copied[i].style.setProperty(k, v); });
          copied[i].style.setProperty('animation', 'none'); copied[i].style.setProperty('transition', 'none');
        });
        clone.setAttribute('width', scene.width); clone.setAttribute('height', scene.height); clone.style.background = '#0d171d';
        clone.setAttribute('font-family', win.getComputedStyle(svg).fontFamily || 'Arial, sans-serif');
        // A real background rect also survives renderers that ignore root SVG CSS backgrounds.
        const bg = doc.createElementNS(NS, 'rect'); attrs(bg, { width: scene.width, height: scene.height, fill: '#0d171d' }); clone.insertBefore(bg, clone.firstChild);
        return new win.XMLSerializer().serializeToString(clone);
      },
      destroy() {
        if (state.dead) return;
        state.dead = true; state.playing = false; transition = null; suspend(); listeners.forEach(off => off());
        if (observer) observer.disconnect(); svg.remove(); host.classList.remove('gxv', 'gxv-compact'); delete host.dataset.view;
        nodeEls.clear(); edgeEls.clear(); if (host._gxVisuals === api) delete host._gxVisuals;
      }
    };
    host._gxVisuals = api; return api;
  }
  global.GraphX = Object.assign(global.GraphX || {}, { visuals: { version: '0.1.0', mount, model, layout, point, ringPath } });
})(typeof window !== 'undefined' ? window : globalThis);
