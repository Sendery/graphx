/* Mermaid de ida y vuelta.
 *
 *   annotations(text)      lo que un Mermaid lleva de GraphX: las claves ricas de `id@{ … }` (las que Mermaid no
 *                          conoce: heat, spark, owner, rate…) y los comentarios `%% @gx [id] {json}`, por pieza,
 *                          arista y raíz. Es lo que el conversor recoge y Mermaid ignora.
 *   toMermaid(spec, opts)  un JSON de GraphX expresado como Mermaid válido que el conversor vuelve a leer igual:
 *                          un `flowchart` (subgraph por carril y por contenedor, la forma con `@{ shape }`, el
 *                          trazo de cada arista) o un `sequenceDiagram` (un flujo), con los datos de GraphX en
 *                          `@{ … }` (los escalares) y en `%% @gx` (lo que es JSON: bloques, métricas, enlaces, la
 *                          raíz con fx, equipos, línea de tiempo, estados y recorrido). Un diagrama de clases de
 *                          UML (la mayoría de sus piezas, `class` u `object`) sale como `classDiagram`: miembros,
 *                          estereotipos `<<…>>`, paquetes como `namespace` y cada `rel` con su flecha (<|-- <|..
 *                          *-- o-- --> ..> --()). En un flowchart, las formas y relaciones de UML toman la forma y la
 *                          flecha de Mermaid más parecidas, y lo que no tiene equivalente se dice en `lossy`.
 *   overlay(text, extra)   un Mermaid de partida con datos añadidos después (parches, datos en vivo) como `%% @gx`. */

const MERMAID_SHAPE = {
  rect: 'rect', rounded: 'rounded', terminal: 'stadium', subroutine: 'subproc', datastore: 'cyl', 'cylinder-h': 'h-cyl',
  circle: 'circle', dcircle: 'dbl-circ', hexagon: 'hex', decision: 'diam', io: 'lean-r', 'io-l': 'lean-l', trapezoid: 'trap-b',
  'trapezoid-t': 'trap-t', flag: 'flag', document: 'doc', cloud: 'cloud', bang: 'bang', triangle: 'tri', 'triangle-down': 'flip-tri',
  hourglass: 'hourglass', delay: 'delay', card: 'notch-rect', text: 'text', start: 'sm-circ', end: 'fr-circ', junction: 'f-circ',
  fork: 'fork', 'arrow-right': 'flag', note: 'doc'
};
/* las formas de UML: la de Mermaid más parecida (la de GraphX viaja en `%% @gx`, así la ida y vuelta la conserva) */
const UML_SHAPE = {
  state: 'rounded', usecase: 'stadium', component: 'rect', package: 'rect', 'uml-node': 'rect', artifact: 'doc', object: 'rect', interface: 'circle',
  boundary: 'circle', control: 'circle', entity: 'circle', 'signal-send': 'flag', 'signal-receive': 'lean-l', 'flow-final': 'cross-circ', history: 'circle',
  'history-deep': 'dbl-circ', collections: 'st-rect'
};
/* las relaciones de UML (las mismas que el motor, GraphX.uml): sus puntas, su trazo y su estereotipo */
const UML_REL = {
  generalization: { head: 'triangle' }, realization: { head: 'triangle', line: 'dashed' },
  association: { head: 'none' }, navigable: { head: 'open' },
  aggregation: { head: 'none', tail: 'odiamond' }, composition: { head: 'none', tail: 'diamond' },
  dependency: { head: 'open', line: 'dashed' }, usage: { head: 'open', line: 'dashed', stereotype: 'use' },
  include: { head: 'open', line: 'dashed', stereotype: 'include' }, extend: { head: 'open', line: 'dashed', stereotype: 'extend' },
  import: { head: 'open', line: 'dashed', stereotype: 'import' },
  provides: { head: 'lollipop' }, requires: { head: 'socket' }, containment: { head: 'none', tail: 'contain' }
};
const REL_ALIAS = { inherits: 'generalization', inheritance: 'generalization', extends: 'generalization', implements: 'realization', realizes: 'realization', realises: 'realization',
  associates: 'association', directed: 'navigable', aggregates: 'aggregation', composes: 'composition', depends: 'dependency', uses: 'usage', use: 'usage',
  includes: 'include', imports: 'import', provided: 'provides', required: 'requires', contains: 'containment' };
const relOf = e => { const r = e && e.rel != null ? String(e.rel).toLowerCase() : ''; const k = REL_ALIAS[r] || r; return UML_REL[k] ? k : null; };
/* "interface" o ["entity", "root"] → "entity, root" (sin comillas angulares) */
const stereoOf = o => [].concat(o && o.stereotype != null ? o.stereotype : []).map(x => String(x).replace(/^[«<\s]+|[»>\s]+$/g, '')).filter(Boolean).join(', ');
/* el estereotipo de una arista (el suyo o el de su relación) delante de su etiqueta */
const edgeLabel = e => { const k = relOf(e), st = stereoOf(e) || (k && UML_REL[k].stereotype) || ''; return [st ? `«${st}»` : '', e.label || ''].filter(Boolean).join(' '); };
/* las claves de una pieza que viajan en `@{ … }` (escalares) y las que van en `%% @gx id {json}` */
const NODE_SCALAR = ['heat', 'unit', 'progress', 'alert', 'owner', 'value', 'change', 'good', 'min', 'max', 'target', 'decimals', 'status', 'kind', 'delta', 'subtitle', 'age', 'updatedAt', 'duration', 'latency'];
const NODE_LIST = ['spark', 'thresholds', 'tags'];
const NODE_JSON = ['icon', 'iconSize', 'iconColor', 'iconEffect', 'iconStyle', 'finish', 'module', 'blocks', 'metrics', 'links', 'notes', 'files', 'parts', 'maxWidth', 'maxRows', 'rows', 'span', 'score', 'badge', 'avatar', 'color', 'fill', 'textColor', 'summary', 'frame', 'details_html', 'abstract', 'queue', 'before'];
/* los paneles de datos (graphx-panels.js) llevan los suyos, siempre en el comentario */
const PANEL_JSON = ['plot', 'stack', 'series', 'values', 'times', 'labels', 'from', 'to', 'step', 'annotations', 'bands', 'items', 'tracks', 'states', 'cells', 'rowLabels', 'bins', 'buckets', 'percentiles', 'columns', 'data', 'lines', 'spans', 'points', 'xUnit', 'xLabel', 'yLabel', 'xMin', 'xMax', 'xDecimals', 'sizeUnit', 'sizeLabel', 'days', 'window', 'burn', 'text', 'tone', 'changeLabel'];
const PANELS = new Set(['timeseries', 'stat', 'bargauge', 'states', 'heatmap', 'histogram', 'datatable', 'logs', 'trace', 'funnel', 'scatter', 'slo', 'calendar']);
const EDGE_SCALAR = ['rate', 'speed', 'weight', 'emphasis', 'kind', 'delta', 'progress', 'latency', 'retry', 'error', 'protocol', 'duration'];
const EDGE_JSON = ['summary', 'data', 'trigger', 'color', 'head', 'tail', 'headLabel', 'tailLabel', 'links', 'line', 'width', 'queue', 'before'];
const ROOT_JSON = ['iconSize', 'iconStyle', 'fx', 'owners', 'timeline', 'statuses', 'tour', 'tours', 'filters', 'legend', 'summary', 'initialDepth', 'focus', 'levels', 'theme', 'links', 'icons', 'collapsed', 'pack', 'systems', 'aggregates'];
const RICH = new Set(['icon', 'iconSize', 'iconColor', 'iconEffect', 'iconStyle', 'finish', 'module', 'heat', 'spark', 'unit', 'progress', 'alert', 'owner', 'value', 'change', 'good', 'min', 'max', 'target', 'thresholds', 'decimals', 'parts', 'summary', 'subtitle', 'metrics', 'blocks', 'links', 'notes', 'status', 'color', 'tags', 'kind', 'files', 'delta', 'rate', 'speed', 'weight', 'emphasis', 'data', 'trigger', 'animated', 'queue', 'updatedAt', 'age', 'duration', 'latency', 'before', 'retry', 'error', 'protocol']);

/* ---------- recoger ---------- */
export function annotations(text, lang) {
  const tr = (es, en) => (lang === 'es' ? es : en);
  const out = { nodes: {}, edges: {}, root: [], comments: 0, inline: 0, lines: [] };
  const lines = String(text || '').split(/\r?\n/);
  lines.forEach((line, i) => {
    const gx = /^\s*%%\s*@gx(?:\s+([^\s{]+))?\s*(\{.*\})\s*$/.exec(line);
    if (gx) {
      out.comments++;
      let keys = [];
      try { keys = Object.keys(JSON.parse(gx[2])); } catch (_) { keys = [tr('(JSON no válido)', '(invalid JSON)')]; }
      if (gx[1]) { (out.nodes[gx[1]] = out.nodes[gx[1]] || new Set()); keys.forEach(k => out.nodes[gx[1]].add(k)); }
      else keys.forEach(k => out.root.push(k));
      out.lines.push({ line: i + 1, target: gx[1] || tr('(raíz)', '(root)'), keys });
      return;
    }
    if (/^\s*%%/.test(line)) return;
    for (const m of line.matchAll(/([A-Za-z0-9_\-.]+)@\{([^}]*)\}/g)) {
      const keys = [...m[2].matchAll(/([A-Za-z_][\w-]*)\s*:/g)].map(x => x[1]).filter(k => RICH.has(k));
      if (!keys.length) continue;
      out.inline++;
      /* `e1@-->` declara una arista; `e1@{ … }` en su propia línea la anota: si el id es de una arista, va a aristas */
      const isEdge = new RegExp(`(^|\\s)${m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}@(-|=|\\.|~)`).test(text);
      const bag = isEdge ? out.edges : out.nodes;
      (bag[m[1]] = bag[m[1]] || new Set()); keys.forEach(k => bag[m[1]].add(k));
      out.lines.push({ line: i + 1, target: m[1], keys, inline: true });
    }
  });
  const flat = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [...v]]));
  return { nodes: flat(out.nodes), edges: flat(out.edges), root: [...new Set(out.root)], comments: out.comments, inline: out.inline, lines: out.lines };
}

/* ---------- expresar ---------- */
const safeId = (id, used) => {
  let s = String(id).replace(/[^A-Za-z0-9_]/g, '_');
  if (!/^[A-Za-z_]/.test(s)) s = 'n_' + s;
  if (/^(end|subgraph|graph|flowchart|style|class|classDef|click|linkStyle|direction|default)$/i.test(s)) s += '_';
  let k = s, i = 2;
  while (used.has(k) && used.get(k) !== id) k = `${s}_${i++}`;
  used.set(k, id);
  return k;
};
const q = s => '"' + String(s == null ? '' : s).replace(/"/g, '#quot;').replace(/\n/g, '<br>') + '"';
const yamlVal = v => (typeof v === 'number' || typeof v === 'boolean' ? String(v) : q(v));
const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] != null && o[k] !== '').map(k => [k, o[k]]));

function flowchart(spec, opts) {
  const used = new Map();
  const id = x => safeId(x, used);
  const dir = spec.direction === 'down' ? 'TD' : 'LR';
  const out = [];
  if (spec.title) out.push('---', `title: ${String(spec.title).replace(/\n/g, ' ')}`, '---');
  out.push(`flowchart ${dir}`);
  const nodes = spec.nodes || [];
  const byParent = new Map();
  for (const n of nodes) { const p = n.parent || (n.lane ? '§' + n.lane : null); if (!byParent.has(p)) byParent.set(p, []); byParent.get(p).push(n); }
  const hasKids = new Set(nodes.filter(n => byParent.has(n.id)).map(n => n.id));
  const gxLines = [];
  const decl = (n, ind) => {
    const nid = id(n.id);
    const attrs = [];
    const shp = MERMAID_SHAPE[n.shape] || UML_SHAPE[n.shape] || null;
    if (shp) attrs.push(`shape: ${shp}`);
    /* el estereotipo de UML, encima del nombre como en UML */
    const st = stereoOf(n);
    attrs.push(`label: ${q(st ? `«${st}»\n${n.label || n.id}` : n.label || n.id)}`);
    for (const [k, v] of Object.entries(pick(n, NODE_SCALAR))) attrs.push(`${k}: ${yamlVal(v)}`);
    for (const [k, v] of Object.entries(pick(n, NODE_LIST))) if (Array.isArray(v) && v.length) attrs.push(`${k}: ${q(v.join(' '))}`);
    out.push(`${ind}${nid}@{ ${attrs.join(', ')} }`);
    const rich = pick(n, PANELS.has(n.shape) ? NODE_JSON.concat(PANEL_JSON) : NODE_JSON);
    if (n.shape && !MERMAID_SHAPE[n.shape]) rich.shape = n.shape;
    if (n.id !== nid) rich.id = n.id;
    if (Object.keys(rich).length) gxLines.push(`%% @gx ${nid} ${JSON.stringify(rich)}`);
  };
  const block = (pid, ind) => {
    for (const n of byParent.get(pid) || []) {
      if (hasKids.has(n.id)) {
        out.push(`${ind}subgraph ${id(n.id)} [${q(n.label || n.id)}]`);
        block(n.id, ind + '  ');
        out.push(`${ind}end`);
        const rich = pick(n, NODE_JSON.concat(NODE_SCALAR));
        if (Object.keys(rich).length) gxLines.push(`%% @gx ${id(n.id)} ${JSON.stringify(rich)}`);
      } else decl(n, ind);
    }
  };
  for (const l of spec.lanes || []) {
    if (!byParent.has('§' + l.id)) continue;
    out.push(`  subgraph ${id('lane_' + l.id)} [${q(l.label || l.id)}]`);
    block('§' + l.id, '    ');
    out.push('  end');
  }
  block(null, '  ');
  for (const e of spec.edges || []) {
    if (!used.has(id(e.from)) && !nodes.some(n => n.id === e.from)) continue;
    /* una relación de UML: su trazo y su punta (lo que la arista declare manda); la flecha de flowchart más parecida */
    const k = relOf(e), d = k ? UML_REL[k] : {};
    /* como en el motor: una interfaz ofrecida que ya es una pieza (la bola) no repite la bola en la punta */
    const ball = k === 'provides' && nodes.some(n => n.id === e.to && n.shape === 'interface');
    const head = e.head != null ? e.head : ball ? 'none' : d.head, line = e.line || d.line;
    const dashed = e.kind === 'event' || e.kind === 'queue' || e.kind === 'async' || e.dashed || line === 'dashed' || line === 'dotted';
    const arrow = e.emphasis === 'hero' ? '==>' : k && head === 'lollipop' ? '--o' : dashed ? (k && head === 'none' ? '-.-' : '-.->') : (head === 'none' ? '---' : '-->');
    const eid = e.id ? id(e.id) : null;
    const text = k || e.stereotype != null ? edgeLabel(e) : e.label;
    const lab = text ? `|${q(text)}|` : '';
    out.push(`  ${id(e.from)} ${eid ? eid + '@' : ''}${arrow}${lab} ${id(e.to)}`);
    const sc = pick(e, EDGE_SCALAR);
    if (e.animated) sc.animate = true;
    if (eid && Object.keys(sc).length) out.push(`  ${eid}@{ ${Object.entries(sc).map(([k, v]) => `${k}: ${yamlVal(v)}`).join(', ')} }`);
    const rich = pick(e, EDGE_JSON);
    /* la relación de UML viaja como sus puntas: el conversor de Mermaid las lee de `%% @gx` */
    if (k) { if (rich.head == null && head && head !== 'none') rich.head = head; if (rich.tail == null && d.tail) rich.tail = d.tail; }
    if (eid && Object.keys(rich).length) gxLines.push(`%% @gx ${eid} ${JSON.stringify(rich)}`);
  }
  /* colores: classDef por color de pieza, así Mermaid también los pinta */
  const colors = new Map();
  for (const n of nodes) { const c = typeof n.color === 'string' ? n.color : n.color && n.color.light; if (c && /^#[0-9a-f]{3,8}$/i.test(c)) { if (!colors.has(c)) colors.set(c, []); colors.get(c).push(id(n.id)); } }
  let ci = 0;
  for (const [c, ids] of colors) { out.push(`  classDef c${ci} stroke:${c},stroke-width:2px`); out.push(`  class ${ids.join(',')} c${ci}`); ci++; }
  const root = pick(spec, ROOT_JSON);
  if (opts && opts.fx !== undefined) root.fx = opts.fx;
  /* el conversor enciende «▶ Flujo» en los flowchart: si el original no lo tenía, se dice */
  if (root.fx === undefined) root.fx = { play: false };
  else if (root.fx && typeof root.fx === 'object' && root.fx.play === undefined) root.fx = Object.assign({}, root.fx, { play: false });
  else if (typeof root.fx === 'string' && !/^(vivid|neon|blueprint|glass)$/.test(root.fx)) root.fx = { preset: root.fx, play: false };
  /* los flujos de secuencia viajan en la raíz, con los ids de Mermaid */
  if (Array.isArray(spec.flows) && spec.flows.length) {
    const mid = x => (used.has(id(x)) ? id(x) : x);
    root.flows = spec.flows.map(f => Object.assign({}, f, {
      participants: (f.participants || []).map(mid),
      messages: (f.messages || []).map(m => Object.assign({}, m, m.from != null ? { from: mid(m.from) } : {}, m.to != null ? { to: mid(m.to) } : {}, m.over ? { over: m.over.map(mid) } : {}, m.node ? { node: mid(m.node) } : {}))
    }));
  }
  if (Object.keys(root).length) out.push(`%% @gx ${JSON.stringify(root)}`);
  return out.concat(gxLines).join('\n') + '\n';
}

function sequence(spec, flow) {
  const used = new Map();
  const id = x => safeId(x, used);
  const out = ['sequenceDiagram'];
  if (flow.title) out.push(`  title ${flow.title}`);
  const byLane = new Map();
  const nodes = new Map((spec.nodes || []).map(n => [n.id, n]));
  for (const p of flow.participants || []) { const n = nodes.get(p) || { id: p }; const k = n.lane || ''; if (!byLane.has(k)) byLane.set(k, []); byLane.get(k).push(n); }
  for (const [lane, ps] of byLane) {
    const l = (spec.lanes || []).find(x => x.id === lane);
    if (l) out.push(`  box ${l.label || l.id}`);
    for (const n of ps) out.push(`  ${n.shape === 'actor' || n.kind === 'actor' ? 'actor' : 'participant'} ${id(n.id)} as ${String(n.label || n.id).replace(/\n/g, ' ')}`);
    if (l) out.push('  end');
  }
  const ARROW = { sync: '->>', async: '-)', return: '-->>', self: '->>' };
  for (const m of flow.messages || []) {
    if (m.kind === 'block') out.push(`  ${m.block === 'alt' ? 'alt' : m.block || 'loop'} ${m.label || ''}`.trimEnd());
    else if (m.kind === 'else') out.push(`  else ${m.label || ''}`.trimEnd());
    else if (m.kind === 'end') out.push('  end');
    else if (m.kind === 'note') out.push(`  Note ${m.side === 'left' ? 'left of' : m.side === 'right' ? 'right of' : 'over'} ${(m.over || []).map(id).join(',')}: ${m.label || ''}`);
    else if (m.phase) out.push(`  rect rgba(127,127,127,.08)\n  Note over ${(flow.participants || []).slice(0, 1).map(id).join(',')}: ${m.label || ''}\n  end`);
    else if (m.from != null && m.to != null) {
      let arrow = ARROW[m.kind] || '->>';
      if (m.head === 'cross') arrow = m.kind === 'return' ? '--x' : '-x';
      if (m.head === 'open') arrow = m.kind === 'return' ? '-->' : '->';
      out.push(`  ${id(m.from)}${arrow}${m.activate ? '+' : m.deactivate ? '-' : ''}${id(m.to)}: ${m.label || ''}`);
    }
  }
  const rich = {};
  for (const p of flow.participants || []) {
    const n = nodes.get(p); if (!n) continue;
    const r = pick(n, NODE_JSON.concat(NODE_SCALAR)); delete r.summary;
    if (n.shape && n.shape !== 'actor' && n.shape !== 'rect') { r.shape = n.shape; if (n.kind) r.kind = n.kind; }
    if (Object.keys(r).length) rich[id(p)] = r;
  }
  const lines = out;
  for (const [k, v] of Object.entries(rich)) lines.push(`%% @gx ${k} ${JSON.stringify(v)}`);
  return lines.join('\n') + '\n';
}

/* ---------- un diagrama de clases de UML ---------- */
const CLASSY = new Set(['class', 'object']);
/* ¿se lee mejor como classDiagram? sin secuencias ni layout propio, y la mayoría de sus piezas son clases u objetos */
function isClassy(spec) {
  if ((spec.flows || []).length || (spec.layout && spec.layout.mode && spec.layout.mode !== 'graph')) return false;
  const nodes = spec.nodes || [], parents = new Set(nodes.map(n => n.parent).filter(Boolean));
  const leaves = nodes.filter(n => !parents.has(n.id));
  const k = leaves.filter(n => CLASSY.has(n.shape)).length;
  return k > 0 && k * 3 >= leaves.length * 2;
}
/* `from` y `to` de GraphX → `A flecha B` de Mermaid (la herencia se escribe del padre al hijo, como en Mermaid) */
const CLASS_ARROW = {
  generalization: ['<|--', true], realization: ['<|..', true], composition: ['*--'], aggregation: ['o--'], containment: ['--'],
  association: ['--'], navigable: ['-->'], dependency: ['..>'], usage: ['..>'], include: ['..>'], extend: ['..>'], import: ['..>'], provides: ['--()'], requires: ['..>']
};
function classDiagram(spec, lossy, tr) {
  const used = new Map();
  const id = x => safeId(x, used);
  const out = [];
  if (spec.title) out.push('---', `title: ${String(spec.title).replace(/\n/g, ' ')}`, '---');
  out.push('classDiagram');
  if (spec.direction === 'right') out.push('  direction LR');
  const nodes = spec.nodes || [];
  const kids = new Map();
  for (const n of nodes) { const p = n.parent || null; if (!kids.has(p)) kids.set(p, []); kids.get(p).push(n); }
  const isGroup = n => kids.has(n.id);
  const gxLines = [], notClass = [], badges = [];
  let nested = 0;
  const member = (r, obj) => {
    if (r == null || typeof r !== 'object') return String(r == null ? '' : r);
    const name = String(r.name || ''), method = r.section === 'method' || /\(/.test(name);
    const cl = (r.static ? '$' : '') + (r.abstract ? '*' : '');
    if (obj) return `${name}${r.type != null ? ' = ' + r.type : ''}`;
    if (method) return `${r.vis || ''}${name}${cl}${r.type ? ' ' + r.type : ''}`;
    return `${r.vis || ''}${name}${r.type ? ': ' + r.type : ''}${cl}`;
  };
  const decl = (n, ind) => {
    const cid = id(n.id);
    const st = stereoOf(n) || (n.abstract && n.shape === 'class' ? 'abstract' : '') || (CLASSY.has(n.shape) ? '' : n.shape || n.kind || '');
    if (!CLASSY.has(n.shape)) notClass.push(n.id);
    const rows = Array.isArray(n.rows) ? n.rows : [];
    const label = n.label && n.label !== cid ? `["${String(n.label).replace(/"/g, "'").replace(/\n/g, ' ')}"]` : '';
    const body = [st ? `<<${st}>>` : '', ...rows.map(r => member(r, n.shape === 'object'))].filter(Boolean);
    out.push(body.length ? `${ind}class ${cid}${label} {` : `${ind}class ${cid}${label}`);
    if (body.length) { for (const b of body) out.push(`${ind}  ${b}`); out.push(`${ind}}`); }
    /* lo que el classDiagram no dice: los datos de GraphX, la forma que no es una clase y las cifras de los miembros */
    const rich = pick(n, NODE_JSON.concat(NODE_SCALAR)); delete rich.rows; delete rich.kind; delete rich.abstract;
    if (!CLASSY.has(n.shape) && n.shape) rich.shape = n.shape;
    if (rows.some(r => r && typeof r === 'object' && r.badge != null)) { rich.rows = rows; badges.push(n.id); }
    if (Object.keys(rich).length) gxLines.push(`%% @gx ${cid} ${JSON.stringify(rich)}`);
  };
  /* Mermaid no anida espacios de nombres: cada contenedor es el suyo, con sus clases directas, uno detrás de otro */
  for (const n of kids.get(null) || []) if (!isGroup(n)) decl(n, '  ');
  for (const g of nodes.filter(isGroup)) {
    const leaves = (kids.get(g.id) || []).filter(n => !isGroup(n));
    if (g.parent) nested++;
    if (!leaves.length) continue;
    const name = /^[\w.$-]+$/.test(String(g.label || '')) ? String(g.label) : id(g.id);
    out.push(`  namespace ${name} {`);
    for (const n of leaves) decl(n, '    ');
    out.push('  }');
  }
  const card = s => (s ? ` "${String(s).replace(/"/g, "'")}"` : '');
  let edgeData = 0;
  for (const e of spec.edges || []) {
    if (!used.has(id(e.from)) && !nodes.some(n => n.id === e.from)) continue;
    const k = relOf(e);
    const line = e.line || (k && UML_REL[k].line), head = e.head != null ? e.head : k ? UML_REL[k].head : 'arrow';
    const ball = k === 'provides' && nodes.some(n => n.id === e.to && n.shape === 'interface');
    const [arrow, reverse] = ball ? ['--'] : k ? CLASS_ARROW[k] : [line === 'dashed' || line === 'dotted' ? (head === 'none' ? '..' : '..>') : (head === 'none' ? '--' : '-->')];
    const [a, b, ca, cb] = reverse ? [e.to, e.from, e.headLabel, e.tailLabel] : [e.from, e.to, e.tailLabel, e.headLabel];
    const lab = edgeLabel(e).replace(/\n/g, ' ');
    out.push(`  ${id(a)}${card(ca)} ${arrow}${card(cb)} ${id(b)}${lab ? ' : ' + lab : ''}`);
    if (Object.keys(pick(e, EDGE_SCALAR.concat(EDGE_JSON).filter(x => !['head', 'tail', 'headLabel', 'tailLabel', 'line', 'kind', 'summary'].includes(x)))).length) edgeData++;
  }
  const root = pick(spec, ROOT_JSON);
  if (Object.keys(root).length) out.push(`%% @gx ${JSON.stringify(root)}`);
  if (notClass.length) lossy.push(tr(`${notClass.length} pieza(s) que no son clases (${notClass.slice(0, 6).join(', ')}) van como clase con su forma en <<…>> y en %% @gx`, `${notClass.length} node(s) that are not classes (${notClass.slice(0, 6).join(', ')}) are written as classes with their shape in <<…>> and in %% @gx`));
  if (nested) lossy.push(tr(`${nested} paquete(s) anidado(s): Mermaid no anida namespace, van uno detrás de otro`, `${nested} nested package(s): Mermaid does not nest namespaces, they are written one after another`));
  if (badges.length) lossy.push(tr(`las cifras por miembro (badge) de ${badges.join(', ')} viajan en %% @gx (Mermaid no las pinta)`, `the per-member figures (badge) of ${badges.join(', ')} travel in %% @gx (Mermaid does not draw them)`));
  if ((spec.edges || []).some(e => relOf(e) === 'requires' || relOf(e) === 'containment')) lossy.push(tr('requires y containment no tienen flecha en classDiagram: van como ..> y --', 'requires and containment have no classDiagram arrow: written as ..> and --'));
  if ((spec.edges || []).some(e => e.line === 'dotted' || typeof e.width === 'number')) lossy.push(tr('el trazo punteado y el grosor (width) de las aristas se pierden', 'dotted lines and edge width are lost'));
  if (edgeData) lossy.push(tr(`${edgeData} arista(s) con datos de GraphX: classDiagram no tiene ids de arista para %% @gx`, `${edgeData} edge(s) with GraphX data: classDiagram has no edge ids for %% @gx`));
  return out.concat(gxLines).join('\n') + '\n';
}

export function toMermaid(spec, opts = {}) {
  const flows = spec.flows || [];
  if (opts.flow || (spec.graphTab === false && flows.length)) {
    const f = flows.find(x => x.id === opts.flow) || flows[0];
    if (f) return { text: sequence(spec, f), type: 'sequenceDiagram', lossy: [] };
  }
  const lossy = [];
  const lang = opts.lang || spec.lang, tr = (es, en) => (lang === 'es' ? es : en);
  if (isClassy(spec)) { const text = classDiagram(spec, lossy, tr); return { text, type: 'classDiagram', lossy }; }
  const mode = spec.layout && spec.layout.mode;
  if (mode && mode !== 'graph' && mode !== 'tree') lossy.push(tr(`layout.mode «${mode}» (se expresa como flowchart; el layout propio va en %% @gx)`, `layout.mode «${mode}» (written as a flowchart; the custom layout goes in %% @gx)`));
  if (flows.length) lossy.push(tr(`${flows.length} flujo(s) de secuencia: pide cada uno con flow: <id>`, `${flows.length} sequence flow(s): request each one with flow: <id>`));
  /* UML en un flowchart: la forma y la flecha más parecidas; lo exacto viaja en %% @gx */
  const umlShapes = [...new Set((spec.nodes || []).map(n => n.shape).filter(x => UML_SHAPE[x]))];
  if (umlShapes.length) lossy.push(tr(`formas de UML (${umlShapes.join(', ')}) con la forma de Mermaid más parecida; la de GraphX va en %% @gx`, `UML shapes (${umlShapes.join(', ')}) drawn with the closest Mermaid shape; the GraphX one travels in %% @gx`));
  const rels = [...new Set((spec.edges || []).map(relOf).filter(Boolean))];
  if (rels.length) lossy.push(tr(`relaciones de UML (${rels.join(', ')}) con la flecha de flowchart más parecida; sus puntas van en %% @gx y su estereotipo en la etiqueta`, `UML relationships (${rels.join(', ')}) drawn with the closest flowchart arrow; their ends travel in %% @gx and their stereotype in the label`));
  if ((spec.nodes || []).some(n => stereoOf(n))) lossy.push(tr('los estereotipos de las piezas van en su etiqueta («…»)', 'node stereotypes go in their label («…»)'));
  if ((spec.edges || []).some(e => e.line === 'dotted' || typeof e.width === 'number')) lossy.push(tr('el trazo punteado sale discontinuo y el grosor (width) solo viaja en %% @gx', 'dotted lines come out dashed and edge width only travels in %% @gx'));
  if ((spec.nodes || []).some(n => ['package', 'node', 'rounded', 'network'].includes(n.frame))) lossy.push(tr('los marcos package, node, network y rounded de los contenedores van en %% @gx', 'container frames package, node, network and rounded travel in %% @gx'));
  const text = flowchart(spec, opts);
  const extra = mode && mode !== 'graph' ? `%% @gx ${JSON.stringify({ layout: spec.layout })}\n` : '';
  return { text: text + extra, type: 'flowchart', lossy };
}

/* un Mermaid de partida con lo que se le ha añadido después (parches de Claude, datos en vivo), como `%% @gx` */
export function overlay(text, extra) {
  const lines = [];
  for (const [nid, data] of Object.entries(extra.nodes || {})) if (data && Object.keys(data).length) lines.push(`%% @gx ${nid} ${JSON.stringify(data)}`);
  if (extra.root && Object.keys(extra.root).length) lines.push(`%% @gx ${JSON.stringify(extra.root)}`);
  return String(text).replace(/\s*$/, '\n') + (lines.length ? lines.join('\n') + '\n' : '');
}
