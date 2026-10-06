(function () {
  'use strict';
  const scenarios = JSON.parse(document.getElementById('demo-data').textContent);
  const $ = id => document.getElementById(id), text = (id, value) => { $(id).textContent = value; };
  const format = n => n.toLocaleString('es-ES', { maximumFractionDigits: 2 });
  const NS = 'http://www.w3.org/2000/svg';
  let current = scenarios[0];
  const el = (tag, attrs, parent, value) => { const e = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); if (value != null) e.textContent = value; parent.appendChild(e); return e; };
  const button = (label, action, parent) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', action); parent.appendChild(b); return b; };
  const notes = { network: 'Selecciona un servicio para seguir sus conexiones. Aleja la vista para simplificar el detalle.', flow: 'El grosor de cada cinta representa solicitudes por segundo. El mismo valor ocupa el mismo grosor en todas las etapas.', trace: 'Una petición de checkout: spans anidados y dependencias. Arrastra el tiempo o reproduce su recorrido ampliado a 12 segundos.' };
  const gx = GraphX.visuals.mount($('canvas'), current.spec, {
    unit: 'req/s', label: 'Arquitectura de checkout, flujo proporcional y ejecución temporal',
    onSelect: renderInspector,
    onView: view => { document.querySelectorAll('.views button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view))); text('view-note', notes[view]); },
    onProgress: p => { $('progress').value = Math.round(p.fraction * 1000); text('time', Math.round(p.time) + ' / ' + p.duration + ' ms'); },
    onZoom: value => text('zoom-level', Math.round(value * 100) + '%'),
    onPlay: playing => text('play', playing ? 'Ⅱ Pausar petición' : gx.state.progress >= 1 ? '↻ Repetir petición' : '▶ Seguir petición'),
    onMotion: value => { text('motion', value ? '◌ Movimiento activo' : '◌ Movimiento pausado'); $('motion').setAttribute('aria-pressed', String(value)); $('play').disabled = !value; }
  });
  // Exposed only to make the example easy to inspect and embed from the console.
  window.signalDemo = { instance: gx, scenarios, setScenario };

  function renderInspector(n) {
    const total = current.traffic.reduce((a, b) => a + b, 0);
    text('inspect-type', n ? 'SERVICIO / ' + n.subtitle : 'EL SISTEMA COMPLETO');
    text('inspect-title', n ? n.label : 'Todo está conectado.');
    $('inspect-title').style.color = n ? n.color : '';
    text('inspect-description', n ? n.description : 'Cada línea es una relación. Cada color, una señal que puedes seguir. Selecciona una pieza para descubrir su historia.');
    text('inspect-value', format(n ? n.value : total)); text('inspect-latency', n ? n.latency : current.duration);
    text('inspect-latency-label', n ? 'ms · latencia' : 'ms · petición');
    const list = $('relations'); list.replaceChildren();
    const related = n ? gx.model.edges.filter(e => e.from === n.id || e.to === n.id) : gx.model.edges.filter(e => e.to === 'gateway');
    related.forEach(e => {
      const other = gx.model.byId.get(e.from === (n && n.id) ? e.to : e.from);
      const b = button((n && e.from === n.id ? '→ ' : '← ') + other.label, () => gx.select(other.id), list); b.className = 'relation';
      const count = document.createElement('span'); count.textContent = format(e.value); b.appendChild(count);
    });
    document.querySelectorAll('[data-linked-node]').forEach(e => { e.style.opacity = n && e.dataset.linkedNode !== n.id ? '.55' : '1'; });
    if (n) text('announcement', n.label + ': ' + format(n.value) + ' solicitudes por segundo, latencia ' + n.latency + ' milisegundos.');
  }
  function ring() {
    const svg = $('ring'), legend = $('ring-legend'), total = current.traffic.reduce((a, b) => a + b, 0);
    svg.replaceChildren(); legend.replaceChildren();
    el('circle', { cx: 90, cy: 90, r: 70, fill: 'none', stroke: '#23333d', 'stroke-width': 20 }, svg);
    let angle = -Math.PI / 2;
    current.traffic.forEach((value, i) => {
      const n = current.spec.nodes[i], end = angle + value / total * Math.PI * 2;
      const p = el('path', { d: GraphX.visuals.ringPath(90, 90, 81, 61, angle + .025, end - .025), fill: n.color, class: 'ring-sector', tabindex: 0, role: 'button', 'aria-label': n.label + ': ' + format(value / total * 100) + ' por ciento', 'data-linked-node': n.id }, svg);
      p.addEventListener('click', () => gx.select(n.id)); p.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); gx.select(n.id); } });
      angle = end;
      const b = button('', () => gx.select(n.id), legend); b.dataset.linkedNode = n.id;
      const name = document.createElement('b'); name.style.fontWeight = '400'; const dot = document.createElement('i'); dot.style.background = n.color; name.append(dot, n.label); b.appendChild(name);
      const percent = document.createElement('span'); percent.textContent = Math.round(value / total * 100) + '%'; b.appendChild(percent);
    });
    el('text', { x: 90, y: 88, fill: '#e4efef', 'font-size': 24, 'text-anchor': 'middle', 'font-family': 'monospace', 'letter-spacing': -1 }, svg, format(total));
    el('text', { x: 90, y: 107, fill: '#849ba5', 'font-size': 10, 'text-anchor': 'middle' }, svg, 'solicitudes / s');
  }
  function trend() {
    const svg = $('trend'), values = current.trend, max = 500, x = i => 8 + i / 23 * 444, y = v => 91 - v / max * 75;
    svg.replaceChildren();
    const defs = el('defs', {}, svg), gradient = el('linearGradient', { id: 'trend-fill', x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
    el('stop', { offset: '0%', 'stop-color': '#b9f279', 'stop-opacity': .2 }, gradient); el('stop', { offset: '100%', 'stop-color': '#b9f279', 'stop-opacity': 0 }, gradient);
    [200, 400].forEach(v => { el('line', { x1: 0, x2: 460, y1: y(v), y2: y(v), stroke: '#263740', 'stroke-dasharray': '2 5' }, svg); el('text', { x: 455, y: y(v) - 5, fill: '#77909b', 'text-anchor': 'end', 'font-size': 8, 'font-family': 'monospace' }, svg, v); });
    const path = values.map((v, i) => (i ? 'L' : 'M') + x(i) + ',' + y(v)).join('');
    el('path', { d: path + 'L452,96L8,96Z', fill: 'url(#trend-fill)' }, svg);
    el('path', { d: path, fill: 'none', stroke: '#b9f279', 'stroke-width': 2, 'stroke-linejoin': 'round' }, svg);
    const cursor = el('circle', { cx: x(23), cy: y(values[23]), r: 3.5, fill: '#d6ffab', stroke: '#13241a', 'stroke-width': 3 }, svg);
    values.forEach((v, i) => {
      const target = el('rect', { x: x(i) - 9, y: 0, width: 19, height: 97, fill: 'transparent', tabindex: 0, role: 'button', 'aria-label': (23 - i) + ' minutos antes, ' + v + ' milisegundos' }, svg);
      const show = () => { cursor.setAttribute('cx', x(i)); cursor.setAttribute('cy', y(v)); text('trend-value', v + ' ms'); text('trend-label', i === 23 ? 'latencia p95 · ahora' : 'latencia p95 · hace ' + (23 - i) + ' min'); };
      target.addEventListener('mouseenter', show); target.addEventListener('focus', show); target.addEventListener('click', show);
    });
    el('text', { x: 8, y: 111, fill: '#78909a', 'font-size': 8, 'font-family': 'monospace' }, svg, '−23 MIN');
    el('text', { x: 452, y: 111, fill: '#78909a', 'text-anchor': 'end', 'font-size': 8, 'font-family': 'monospace' }, svg, 'AHORA');
    text('trend-value', values[23] + ' ms'); text('trend-label', 'latencia p95 · datos simulados');
  }
  function critical() {
    const container = $('critical'); container.replaceChildren();
    ['checkout', 'payments', 'ledger'].forEach(id => {
      const s = current.spec.spans.find(s => s.node === id), n = gx.model.byId.get(id), row = document.createElement('div'); row.className = 'critical-row'; container.appendChild(row);
      button(n.label, () => { gx.setView('trace'); gx.select(id); }, row).dataset.linkedNode = id;
      const bar = document.createElement('div'); bar.className = 'bar'; const fill = document.createElement('i'); fill.style.width = s.duration / current.duration * 100 + '%'; fill.style.background = n.color; bar.appendChild(fill); row.appendChild(bar);
      const value = document.createElement('output'); value.textContent = s.duration + ' ms'; row.appendChild(value);
    });
  }
  function renderScenario() {
    const total = current.traffic.reduce((a, b) => a + b, 0);
    text('traffic', format(total)); text('duration', current.duration); text('success', format(100 - current.errors));
    text('traffic-foot', current.id === 'normal' ? 'ESCENARIO BASE' : '+' + Math.round((total / 1000 - 1) * 100) + '% FRENTE AL INICIO');
    text('success-foot', current.tag); $('success-foot').style.color = current.id === 'peak' ? '#ffbc7c' : '';
    text('insight-title', current.insight); text('insight-detail', current.detail); text('scenario-note', current.note);
    text('time', Math.round(gx.state.progress * current.duration) + ' / ' + current.duration + ' ms');
    document.querySelectorAll('[data-scenario]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.scenario === current.id)));
    ring(); trend(); critical(); renderInspector(gx.model.byId.get(gx.state.selected));
  }
  function setScenario(id) {
    const next = scenarios.find(s => s.id === id); if (!next) throw new Error('Escenario desconocido');
    current = next; gx.pause(); gx.update(current.spec); gx.setProgress(0); renderScenario();
    text('announcement', current.label + '. ' + current.insight);
  }
  document.querySelectorAll('[data-scenario]').forEach(b => b.addEventListener('click', () => setScenario(b.dataset.scenario)));
  document.querySelectorAll('.views [data-view]').forEach(b => b.addEventListener('click', () => gx.setView(b.dataset.view)));
  $('zoom-in').addEventListener('click', () => gx.setZoom(gx.state.zoom + .18)); $('zoom-out').addEventListener('click', () => gx.setZoom(gx.state.zoom - .18));
  $('reset').addEventListener('click', () => gx.reset()); $('clear-selection').addEventListener('click', () => gx.select(null));
  $('show-trace').addEventListener('click', () => gx.setView('trace'));
  $('bottleneck').addEventListener('click', () => { gx.setView('trace'); gx.select('payments'); const span = current.spec.spans.find(s => s.node === 'payments'); gx.setProgress((span.start + span.duration / 2) / current.duration); });
  $('play').addEventListener('click', () => { if (gx.state.playing) gx.pause(); else { gx.select(null); gx.play(); } });
  $('progress').addEventListener('input', e => gx.setProgress(e.target.value / 1000));
  $('motion').addEventListener('click', () => gx.setMotion(!gx.state.motion));
  $('export-svg').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([gx.exportSVG()], { type: 'image/svg+xml;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'graphx-' + current.id + '-' + gx.state.view + '.svg'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  gx.setMotion(gx.state.motion); renderScenario();
  window.addEventListener('pagehide', () => gx.setMotion(false));
})();
