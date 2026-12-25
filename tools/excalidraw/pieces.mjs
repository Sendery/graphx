/* El catálogo de la biblioteca. Cada función pide al motor un diagrama de muestra y se queda con sus piezas. */
import fs from 'fs';
import * as C from './catalog.mjs';
import { agentFlow } from './agent-flow.mjs';
import { sceneOf, sequenceOf } from './scene.mjs';
import { pathShapes } from './convert.mjs';
import { element, lineElement, textElement } from './elements.mjs';
import { cascade, hex, over, parseColor } from './css.mjs';

const r2 = v => Math.round(v * 100) / 100;
/* el motor manda: lo que tenga y aquí no tenga nombre es un error, no un hueco */
export function covered(what, engine, known, ignore = []) {
  const miss = engine.filter(n => !known.includes(n) && !ignore.includes(n)), extra = known.filter(n => !engine.includes(n));
  if (miss.length || extra.length) throw new Error(`Biblioteca de Excalidraw: ${what} ${miss.length ? 'sin pieza en tools/excalidraw/catalog.mjs: ' + miss.join(', ') : 'que GraphX ya no tiene: ' + extra.join(', ')}`);
}
const bounds = els => { const b = els.map(e => { if (!e.points) return [e.x, e.y, e.x + e.width, e.y + e.height]; const xs = e.points.map(p => p[0] + e.x), ys = e.points.map(p => p[1] + e.y); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }); return [Math.min(...b.map(q => q[0])), Math.min(...b.map(q => q[1])), Math.max(...b.map(q => q[2])), Math.max(...b.map(q => q[3]))]; };
/* cada pieza empieza en (0, 0) y no guarda vínculos con nada de fuera */
function item(id, name, els, file) {
  const ids = new Set(els.map(e => e.id)), [x, y] = bounds(els);
  els.forEach(e => {
    e.x = r2(e.x - x); e.y = r2(e.y - y); e.boundElements = e.boundElements.filter(b => ids.has(b.id));
    if (e.startBinding && !ids.has(e.startBinding.elementId)) e.startBinding = null; if (e.endBinding && !ids.has(e.endBinding.elementId)) e.endBinding = null;
  });
  return { id, name, els, file };
}
const slugOf = s => s.replace(/\//g, '-');
const only = (scene, id) => scene.pieces.get(id).els;

export async function pieces(engine) {
  const { GraphX } = engine, out = [], add = (...a) => out.push(item(...a));
  const draw = async (spec, opt = {}, take = sceneOf) => { const m = await engine.mount({ lang: 'es', fx: { particles: false, critical: false, ...(spec.fx || {}) }, ...spec }, opt); try { return take(m, GraphX, { prefix: opt.prefix || 'gx', edgeName: opt.edgeName }); } finally { m.remove(); } };
  const nodes = (list, extra = {}, opt = {}) => draw({ layout: { mode: 'muestrario' }, nodes: list.map(([id, d]) => ({ summary: ' ', ...d, id })), ...extra }, opt);

  /* ---------- tarjetas ---------- */
  covered('tipos de tarjeta', Object.keys(GraphX.icons), Object.keys(C.KINDS), C.KIND_ICONS_ONLY);
  covered('acabados', GraphX.shapes.finishes, Object.keys(C.FINISHES)); covered('estilos de icono', GraphX.shapes.iconStyles, Object.keys(C.ICON_STYLES));
  let s = await nodes(Object.entries(C.CARDS).map(([k, [, d]]) => ['tarjeta-' + k, d]), { fx: { freshness: { max: '1h' }, heat: true }, owners: { pagos: { label: 'Equipo Pagos', short: 'PG', color: '#8250df' } } });
  for (const [k, [name]] of Object.entries(C.CARDS)) add('tarjeta/' + k, `Tarjeta · ${name}`, only(s, 'tarjeta-' + k), 'principal');
  s = await draw({ layout: { mode: 'muestrario' }, nodes: [{ id: 'tarjeta-plegada', label: 'Cobros', kind: 'service', subtitle: '3 piezas' }, ...['a', 'b', 'c'].map(i => ({ id: i, label: i, parent: 'tarjeta-plegada' }))], initialDepth: 0 });
  add('tarjeta/plegada', 'Tarjeta · Grupo plegado', only(s, 'tarjeta-plegada'), 'principal');
  s = await nodes(Object.entries(C.KINDS).map(([k, name]) => ['tipo-' + k, { label: name, subtitle: k, kind: k }]));
  for (const [k, name] of Object.entries(C.KINDS)) add('tarjeta/' + k, `Tarjeta · ${name} (${k})`, only(s, 'tipo-' + k), 'tarjetas');
  s = await nodes([...Object.entries(C.FINISHES).map(([k, name]) => ['acabado-' + k, { label: name, subtitle: 'finish: ' + k, kind: 'service', finish: k }]), ...Object.entries(C.ICON_STYLES).map(([k, name]) => ['icono-' + k, { label: name, subtitle: 'iconStyle: ' + k, kind: 'service', icon: 'database', iconStyle: k }])]);
  for (const [k, name] of Object.entries(C.FINISHES)) add('acabado/' + k, `Acabado · ${name} (${k})`, only(s, 'acabado-' + k), 'tarjetas');
  for (const [k, name] of Object.entries(C.ICON_STYLES)) add('estilo-icono/' + k, `Estilo de icono · ${name} (${k})`, only(s, 'icono-' + k), 'tarjetas');

  /* ---------- formas ---------- */
  const panels = GraphX.panels.names, shapes = GraphX.shapes.names.filter(n => !panels.includes(n));
  covered('formas', shapes, Object.keys(C.SHAPES)); covered('paneles', panels, Object.keys(C.PANELS));
  s = await nodes(shapes.map(n => ['forma-' + n, { kind: 'other', ...C.SHAPES[n][2], shape: n }]));
  const order = [...new Set(Object.values(C.SHAPES).map(d => d[0]))];
  for (const n of shapes.sort((a, b) => order.indexOf(C.SHAPES[a][0]) - order.indexOf(C.SHAPES[b][0]))) add('forma/' + n, `${C.SHAPES[n][0]} · ${C.SHAPES[n][1]} (${n})`, only(s, 'forma-' + n), 'principal');

  /* ---------- paneles ---------- */
  /* cada uno en su fila: en la misma, el más alto estiraría a los demás */
  const list = [...panels.map(n => [n, n, C.PANELS[n][1], C.PANELS[n][2]]), ...Object.entries(C.STATS).map(([k, [, d]]) => ['stat-' + k, 'stat', 3, d])];
  s = await draw({ layout: { mode: 'dashboard', width: 1120 }, nodes: list.map(([k, shape, span, d], r) => ({ id: 'panel-' + k, shape, summary: ' ', grid: { r, c: 0, span }, ...d })) });
  for (const [k, shape] of list) add('panel/' + k, `Panel · ${C.PANELS[shape][0]}${k === shape ? '' : ' ' + C.STATS[k.slice(5)][0]} (${shape})`, only(s, 'panel-' + k), 'principal');

  /* ---------- conexiones ---------- */
  covered('relaciones de UML', GraphX.uml.rels, Object.keys(C.RELS)); covered('puntas', Object.keys(GraphX.shapes.markers), Object.keys(C.MARKERS));
  const links = async (list, prefix, title, file, extra = {}) => {
    const sc = await draw({ layout: { mode: 'muestrario' }, fx: {}, nodes: list.flatMap(([k, , d]) => [{ id: k + '-a', par: k, hueco: d.label && d.label.length > 14 ? 230 : 180 }, { id: k + '-b', par: k }].map(n => ({ label: 'x', shape: 'rect', ...n }))), edges: list.map(([k, , d]) => ({ id: k, from: k + '-a', to: k + '-b', ...d })), ...extra }, { edgeName: e => `${slugOf(prefix)}-${e.id}` });
    for (const [k, name] of list) add(prefix.includes('/') ? `${prefix}-${k}` : `${prefix}/${k}`, `${title} · ${name}`, sc.edges.get(k), file);
  };
  await links(Object.entries(C.EDGES).map(([k, [name, label]]) => [k, `${name} (${k})`, { kind: k, label }]), 'conexion', 'Conexión', 'principal');
  await links(Object.entries(C.EDGE_STYLES).map(([k, [name, d]]) => [k, name, d]), 'conexion', 'Conexión', 'principal');
  s = await draw({ direction: 'down', nodes: [{ id: 'a', label: 'Pagos', kind: 'service' }, { id: 'b', label: 'Facturas', kind: 'service' }], edges: [{ id: 'e', from: 'a', to: 'b', label: C.LONG_LABEL }] }, { edgeName: () => 'conexion-varias-lineas' });
  add('conexion/varias-lineas', 'Conexión · Etiqueta de varias líneas', s.edges.get('e'), 'principal');
  s = await draw({ direction: 'right', fx: { critical: { by: 'duration' } }, nodes: [{ id: 'a', label: 'Diseño', kind: 'job', duration: 3 }, { id: 'b', label: 'Desarrollo', kind: 'job', duration: 5 }], edges: [{ id: 'e', from: 'a', to: 'b', label: 'entrega' }] }, { edgeName: () => 'conexion-critica' });
  add('conexion/critica', 'Conexión · Camino crítico', s.edges.get('e'), 'principal');
  await links(Object.entries(C.EDGE_SIGNALS).map(([k, [name, d]]) => [k, name, d]), 'conexion', 'Conexión', 'principal');
  await links(Object.entries(C.RELS).map(([k, name]) => [k, `${name} (${k})`, { rel: k }]), 'relacion', 'UML', 'principal');
  for (const [k, name] of Object.entries(C.MARKERS)) add('punta/' + k, `Punta · ${name} (${k})`, marker(GraphX.shapes.markers[k], 'gx.punta-' + k, 'punta/' + k), 'principal');

  /* ---------- packs de dominio ---------- */
  /* el de software es el vocabulario de siempre: sus tipos ya están en las tarjetas y las conexiones */
  covered('packs', GraphX.packs.names, Object.keys(C.PACKS), ['software']);
  for (const [p, title] of Object.entries(C.PACKS)) {
    const def = GraphX.packs.resolve(p), es = d => { const t = d.label.es || d.label; return t[0].toUpperCase() + t.slice(1); };
    s = await nodes(Object.entries(def.nodeKinds).map(([k, d]) => [`pack-${p}-${k}`, { label: es(d), subtitle: k, kind: k }]), { pack: p });
    for (const [k, d] of Object.entries(def.nodeKinds)) add(`pack/${p}-${k}`, `${title} · ${es(d)} (${k})`, only(s, `pack-${p}-${k}`), 'packs');
    await links(Object.entries(def.edgeKinds).map(([k, d]) => [k, `Conexión: ${d.label.es || d.label} (${k})`, { kind: k, label: d.label.es || d.label }]), `pack/${p}-conexion`, title, 'packs', { pack: p });
  }

  /* ---------- contenedores ---------- */
  const inside = id => [{ id: id + '-1', label: 'Pieza', kind: 'service', parent: id }, { id: id + '-2', label: 'Pieza', kind: 'service', parent: id }];
  s = await draw({ layout: { mode: 'grid', columns: 1, gap: 40 }, initialDepth: 9, nodes: Object.entries(C.FRAMES).flatMap(([k, name]) => [{ id: 'marco-' + k, label: name, subtitle: k === 'grupo' ? 'contenedor' : 'frame: ' + k, kind: 'module', gridCols: 2, ...(k === 'grupo' ? {} : { frame: k }) }, ...inside('marco-' + k)]) });
  for (const [k, name] of Object.entries(C.FRAMES)) add('marco/' + k, `Contenedor · ${name}`, only(s, 'marco-' + k), 'principal');
  for (const [dir, name] of [['right', 'vertical'], ['down', 'horizontal']]) {
    s = await draw({ direction: dir, layout: { frames: true }, lanes: [{ id: 'carril-' + name, label: 'Carril', subtitle: 'subtítulo' }, { id: 'otro', label: 'Otro' }], nodes: ['a', 'b', 'c'].map((i, k) => ({ id: i, label: 'Pieza', kind: 'service', summary: ' ', lane: k ? 'otro' : 'carril-' + name })), edges: [{ id: 'e', from: 'a', to: 'b' }] });
    const id = [...s.pieces.keys()].find(k => /carril-/.test(k)); add('marco/carril-' + name, `Contenedor · Carril ${name}`, only(s, id), 'principal');
  }
  /* ---------- secuencia ---------- */
  const flow = f => (m, G, o) => { m.inst.showView('flow:' + f); return sequenceOf(m, o); };
  s = await draw(C.SEQUENCE, { prefix: 'gx.secuencia' }, flow('f'));
  const part = (sc, piece, id) => { const q = sc.parts.find(x => x.piece === piece && (!id || x.id === id)); if (!q) throw new Error('Falta en la secuencia: ' + piece); return q.els; };
  for (const [k, name] of Object.entries(C.SEQ_MESSAGES)) add('secuencia/mensaje-' + k, `Secuencia · ${name}`, part(s, 'secuencia/mensaje-' + k).map(e => ({ ...e, groupIds: e.groupIds.slice(0, 1) })), 'principal');
  add('secuencia/nota', 'Secuencia · Nota', part(s, 'secuencia/nota'), 'principal'); add('secuencia/fase', 'Secuencia · Fase', part(s, 'secuencia/fase'), 'principal');
  /* los participantes, con una línea de vida corta: se estira al usarla */
  s = await draw({ ...C.SEQUENCE, flows: [{ ...C.SEQUENCE.flows[0], messages: C.SEQUENCE.flows[0].messages.slice(1, 5) }] }, { prefix: 'gx.secuencia' }, flow('f'));
  add('secuencia/participante', 'Secuencia · Participante con su línea de vida', part(s, 'secuencia/participante', 'web'), 'principal');
  add('secuencia/participante-forma', 'Secuencia · Actor con su línea de vida', part(s, 'secuencia/participante-forma', 'ana'), 'principal');
  add('secuencia/participante-base', 'Secuencia · Base de datos con su línea de vida', part(s, 'secuencia/participante-forma', 'bd'), 'principal');
  add('secuencia/caja', 'Secuencia · Grupo de participantes', part(s, 'secuencia/caja'), 'principal');
  s = await draw({ nodes: C.SEQUENCE.nodes.slice(1, 3).map(n => ({ ...n, lane: undefined })), flows: [{ id: 'f', title: 'f', participants: ['web', 'api'], messages: Object.entries(C.SEQ_BLOCKS).flatMap(([block, [title, label, other]]) => { const m = { from: 'web', to: 'api', label: 'mensaje', kind: 'sync' }; return [{ kind: 'block', block, title: block === 'rect' ? undefined : block, label, color: block === 'rect' ? '#ddf4ff' : undefined }, m, ...(other ? [{ kind: 'else', label: other }, m] : []), { kind: 'end' }]; }) }] }, { prefix: 'gx.secuencia' }, flow('f'));
  for (const [k, [name]] of Object.entries(C.SEQ_BLOCKS)) add('secuencia/marco-' + k, `Secuencia · ${name} (${k})`, part(s, 'secuencia/marco-' + k), 'principal');

  /* ---------- plantillas ---------- */
  const whole = async (id, name, spec, file, take, extra) => { const sc = await draw(spec, { prefix: 'gx.plantilla-' + id, ...extra }, take); add('plantilla/' + id, 'Plantilla · ' + name, sc.els, file); };
  await whole('conexion', 'Dos piezas conectadas', { direction: 'right', nodes: [{ id: 'a', label: 'Web', kind: 'ui', subtitle: 'React' }, { id: 'b', label: 'API', kind: 'service', subtitle: 'Node.js' }], edges: [{ id: 'e', from: 'a', to: 'b', kind: 'http', label: 'crea el pedido' }] }, 'principal');
  await whole('secuencia', 'Secuencia', C.SEQUENCE, 'principal', flow('f'));
  await whole('tablero', 'Tablero de 12 columnas', { layout: { mode: 'dashboard', width: 1200 }, nodes: [['stat', 3], ['stat-bien', 3], ['stat-critica', 3], ['stat-texto', 3], ['timeseries', 8], ['bargauge', 4], ['trace', 6], ['logs', 6]].map(([k, span]) => ({ id: k, shape: k.split('-')[0], summary: ' ', grid: { span }, ...(C.PANELS[k] ? C.PANELS[k][2] : C.STATS[k.slice(5)][1]) })) }, 'principal');
  add('plantilla/rejilla', 'Plantilla · Rejilla de 12 columnas', await columns(draw), 'principal');
  for (const [k, [name, from, opt]] of Object.entries(C.TEMPLATES)) await whole(k, name, readSpec(GraphX, from), 'plantillas', undefined, opt);
  add('leyenda/tipos', 'Leyenda · Trazos y cambios', legend(out), 'principal');

  /* ---------- iconos ---------- */
  covered('áreas de iconos', GraphX.iconLib.areas.map(a => a.id), Object.keys(C.ICONS));
  for (const a of GraphX.iconLib.areas) for (const n of C.ICONS[a.id]) {
    if (!a.names.includes(n)) throw new Error(`Biblioteca de Excalidraw: el icono «${n}» no está en el área ${a.id}`);
    add('icono/' + n, `${a.es} · ${label(GraphX.iconLib.info(n), n)} (${n})`, icon(GraphX.iconLib.get(n), 'gx.icono-' + n, 'icono/' + n), 'iconos');
  }
  const emblems = Object.values(GraphX.shapes.iconSets).flat();
  s = await nodes(emblems.map(n => ['emblema-' + n, { label: n, shape: 'emblem', icon: n, kind: 'other' }]));
  for (const n of emblems) add('emblema/' + n, `Emblema · ${n}`, only(s, 'emblema-' + n), 'iconos');

  /* ---------- colores ---------- */
  covered('temas', GraphX.themes.names, Object.keys(C.THEMES));
  for (const mode of ['light', 'dark']) {
    const m = await engine.mount({ nodes: [{ id: 'a', label: 'a' }] }, { theme: mode }), css = cascade(m.host.ownerDocument), raw = Object.fromEntries(C.TOKENS.map(([k]) => [k, css.variable(m.host, '--gx-' + k)])); m.remove();
    for (const [k, v] of Object.entries(raw)) if (!v) throw new Error(`Biblioteca de Excalidraw: GraphX ya no define --gx-${k}`);
    add('tema/base-' + SHADE[mode], `Paleta · GraphX, ${mode === 'light' ? 'claro' : 'oscuro'}`, swatches('GraphX', mode, raw, 'gx.tema-base-' + SHADE[mode], 'tema/base-' + SHADE[mode]), 'principal');
  }
  engine.window.document.documentElement.setAttribute('data-theme', 'light');
  for (const [n, name] of Object.entries(C.THEMES)) for (const mode of ['light', 'dark']) add(`tema/${n}-${SHADE[mode]}`, `Tema · ${name}, ${mode === 'light' ? 'claro' : 'oscuro'} (${n})`, swatches(name, mode, GraphX.themes.tokens(n, mode), `gx.tema-${n}-${SHADE[mode]}`, `tema/${n}-${SHADE[mode]}`), 'temas');

  /* ---------- Agent Flow ---------- */
  const af = await agentFlow(engine); af.pieces(add);
  return { out, draw, af };
}

/* una punta que Excalidraw no tiene se compone con sus trazos, agrupados con la línea */
function marker(def, id, piece) {
  const w = 120, k = .75 * 1.4, m = [k, 0, 0, k, w - 19.5 * k, 20 - 10 * k], g = [id], ink = '#59636e', els = [];
  const shapes = pathShapes(def.d, m), solid = def.fill === 'solid', hollow = def.fill === 'hollow', left = Math.min(...shapes.flatMap(q => (q.pts ? q.pts.map(p => p[0]) : [q.x])));
  const line = lineElement(id + '.linea', [[0, 20], [solid || hollow ? left + (solid ? 2 : 0) : w - 1, 20]], { stroke: ink, sw: 1.5, groups: g }); line.customData = { graphx: piece }; els.push(line);
  shapes.forEach((q, i) => {
    const closed = q.kind !== 'line' || q.closed, style = { stroke: ink, sw: 1.5, fill: solid ? ink : closed ? '#ffffff' : null, groups: g };
    els.push(q.kind === 'line' ? lineElement(`${id}.punta${i || ''}`, q.pts, style, q.closed) : element(q.kind, `${id}.punta${i || ''}`, q, style, { roundness: null }));
  });
  return els;
}
const label = (info, n) => { const t = String((info && info.es) || n).split(',')[0].trim(); return t[0].toUpperCase() + t.slice(1); };
const SHADE = { light: 'claro', dark: 'oscuro' };
export function readSpec(GraphX, name) { const t = fs.readFileSync(new URL('../../examples/' + name, import.meta.url), 'utf8'); return name.endsWith('.json') ? JSON.parse(t) : GraphX.fromMermaid(t).spec; }

/* doce columnas con el hueco del layout de tablero, para colocar paneles encima */
async function columns(draw) {
  const s = await draw({ layout: { mode: 'dashboard', width: 1200 }, nodes: Array.from({ length: 12 }, (_, i) => ({ id: 'c' + i, label: 'x', shape: 'stat', value: 1, grid: { span: 1 } })) });
  const xs = [...s.anchors.values()].sort((a, b) => a.x - b.x), g = ['gx.plantilla-rejilla'], els = [];
  xs.forEach((a, i) => { const r = element('rectangle', `gx.plantilla-rejilla.columna${i + 1}`, { x: a.x, y: 0, w: a.width, h: 720 }, { fill: '#0969da', opacity: 8, groups: g }), t = textElement(`gx.plantilla-rejilla.numero${i + 1}`, { lines: [String(i + 1)], x: a.x + a.width / 2, base: -8, size: 12, color: '#656d76', anchor: 'center', groups: g }); r.customData = { graphx: 'plantilla/rejilla' }; els.push(r, t); });
  return els;
}
/* los trazos se copian de las piezas de conexión ya hechas: la leyenda no puede decir otra cosa */
function legend(out) {
  const id = 'gx.leyenda-tipos', g = [id], els = [], rows = [['call', 'Llamada'], ['event', 'Evento'], ['principal', 'Principal'], ['atenuada', 'Atenuada'], ['anadida', 'Añadido'], ['eliminada', 'Eliminado'], ['error', 'Con error']];
  const box = element('rectangle', id + '.base', { x: 0, y: 0, w: 196, h: 40 + rows.length * 24 }, { fill: '#ffffff', stroke: '#d0d7de', groups: g }, { roundness: { type: 3, value: 10 } }); box.customData = { graphx: 'leyenda/tipos' };
  els.push(box, textElement(id + '.titulo', { lines: ['Leyenda'], x: 14, base: 24, size: 13, color: '#1f2328', groups: g }));
  rows.forEach(([k, name], i) => { const a = out.find(q => q.id === 'conexion/' + k).els.find(e => e.type === 'arrow'), y = 46 + i * 24; els.push(lineElement(`${id}.trazo${i + 1}`, [[14, y], [58, y]], { stroke: a.strokeColor, sw: a.strokeWidth, dash: a.strokeStyle, opacity: a.opacity, groups: g }), textElement(`${id}.texto${i + 1}`, { lines: [name], x: 70, base: y + 4.5, size: 12, color: '#59636e', groups: g })); });
  return els;
}
function icon(def, id, piece) {
  const k = 2, m = [k, 0, 0, k, 0, 0], ink = '#1f2328', els = [];
  for (const d of [def.o, def.i]) for (const q of pathShapes(d || '', m, .2)) { const n = els.length, st = { stroke: ink, sw: 2.6, groups: [id] }, eid = `${id}.trazo${n || ''}`; els.push(q.kind === 'line' ? lineElement(eid, q.pts, st, q.closed) : element(q.kind, eid, q, st, { roundness: q.r > .5 ? { type: 3, value: r2(q.r) } : null })); }
  const box = element('rectangle', id + '.ancla', { x: 0, y: 0, w: 48, h: 48 }, { groups: [id] }); box.customData = { graphx: piece }; return [box, ...els];
}
/* muestra de un tema: una tarjeta con sus colores y una casilla por token, con su valor escrito para poder copiarlo */
function swatches(name, mode, t, id, piece) {
  const g = [id], canvas = parseColor(t.canvas), col = (k, bg = canvas) => hex(over(parseColor(t[k]), bg)), card = over(parseColor(t.card), canvas), els = [];
  const box = element('rectangle', id + '.lienzo', { x: 0, y: 0, w: 520, h: 358 }, { fill: hex(canvas), stroke: col('line'), groups: g }, { roundness: { type: 3, value: 12 } }); box.customData = { graphx: piece };
  const text = (k, s, x, base, size, c, mono) => textElement(`${id}.${k}`, { lines: [s], x, base, size, mono, color: c, groups: g });
  els.push(box, element('rectangle', id + '.tarjeta', { x: 18, y: 18, w: 484, h: 58 }, { fill: hex(card), stroke: col('line', card), groups: g }, { roundness: { type: 3, value: 10 } }), element('rectangle', id + '.barra', { x: 28, y: 28, w: 4, h: 38 }, { fill: col('accent', card), groups: g }),
    text('titulo', name, 44, 43, 15, col('ink', card)), text('subtitulo', mode === 'light' ? 'modo claro' : 'modo oscuro', 44, 62, 12, col('muted', card)));
  C.TOKENS.forEach(([k, es], i) => { const x = 18 + (i % 4) * 122, y = 92 + Math.floor(i / 4) * 43; els.push(element('rectangle', `${id}.${k}`, { x, y, w: 28, h: 28 }, { fill: col(k), stroke: col('line'), groups: g }, { roundness: { type: 3, value: 6 } }), text(k + '-nombre', es, x + 36, y + 11, 11, col('ink')), text(k + '-valor', col(k), x + 36, y + 25, 10.5, col('muted'), true)); });
  return els;
}
