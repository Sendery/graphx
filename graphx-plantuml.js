/* GraphX · conversor de PlantUML.
 *
 * GraphX.fromPlantUML(texto, { lang, title, fx }) → { spec, type, warnings }
 *   Traduce un diagrama de PlantUML al JSON de GraphX. No depende de PlantUML ni de Java: lleva su
 *   propio analizador, así que funciona igual en el navegador, en un artifact sin red y en Node.
 * GraphX.mountPlantUML(host, texto, opts) → instancia de GraphX.mount
 * GraphX.replacePlantUML(raíz, opts) → sustituye `pre.plantuml`, `div.plantuml`, `code.language-plantuml`
 *   y `code.language-puml` por diagramas de GraphX (lo que no se puede convertir se queda como estaba)
 * GraphX.plantuml = { types, detect(texto) }
 *
 * Tipos: class · object · component · deployment · usecase (un solo analizador de «elementos y
 * relaciones»: en PlantUML se mezclan) · state · activity (la sintaxis nueva, `:acción;`) · sequence.
 *
 * Qué se conserva: elementos con su forma UML, estereotipos, miembros (visibilidad, estáticos,
 * abstractos), paquetes y nodos anidados (niveles plegables), relaciones con su tipo UML (`rel`),
 * multiplicidades, etiquetas y colores, notas, y la secuencia de mensajes con sus marcos, notas,
 * activaciones y separadores. Lo que es solo estilo (skinparam, hide, scale…) se ignora en silencio;
 * lo demás que no tiene equivalente se ignora con un aviso en `warnings`, nunca en silencio.        */
(function (global) {
  'use strict';

  /* ---------- textos generados ---------- */
  const STR = {
    es: {
      untitled: 'Diagrama', converted: t => `Convertido desde PlantUML (${t}).`,
      from: 'Llega desde', to: 'Sale hacia', more: n => `y ${n} más`, contains: n => `Contiene ${n} ${n === 1 ? 'pieza' : 'piezas'}`,
      level: n => `Nivel ${n}`, sends: n => `envía ${n} ${n === 1 ? 'mensaje' : 'mensajes'}`, receives: n => `recibe ${n}`,
      titles: { class: 'Diagrama de clases', object: 'Diagrama de objetos', component: 'Diagrama de componentes', deployment: 'Diagrama de despliegue', usecase: 'Casos de uso', state: 'Máquina de estados', activity: 'Diagrama de actividad', sequence: 'Secuencia' },
      blocks: { alt: 'Alternativa', else: 'Si no', opt: 'Opcional', loop: 'Bucle', par: 'En paralelo', break: 'Interrupción', critical: 'Región crítica', group: 'Grupo', ref: 'Ref' },
      nAttrs: n => `${n} ${n === 1 ? 'atributo' : 'atributos'}`, nMethods: n => `${n} ${n === 1 ? 'método' : 'métodos'}`, nValues: n => `${n} ${n === 1 ? 'valor' : 'valores'}`,
      nSlots: n => `${n} ${n === 1 ? 'campo' : 'campos'}`, with: 'con', and: 'y', abstract: 'abstracta',
      relFrom: { generalization: 'Hereda de', realization: 'Implementa', composition: 'Se compone de', aggregation: 'Agrega', containment: 'Contiene', association: 'Se asocia con', navigable: 'Se asocia con', dependency: 'Depende de', usage: 'Usa', include: 'Incluye', extend: 'Extiende', import: 'Importa', provides: 'Ofrece', requires: 'Necesita' },
      relTo: { generalization: 'Especializaciones', realization: 'Implementaciones', composition: 'Forma parte de', aggregation: 'Agregado en', containment: 'Dentro de', association: 'Se asocia con', navigable: 'Lo referencian', dependency: 'Dependen de él', usage: 'Lo usan', include: 'Incluido en', extend: 'Extendido por', import: 'Importado por', provides: 'Ofrecida por', requires: 'Necesitada por' },
      relSentence: {
        generalization: (a, b) => `${a} hereda de ${b}.`, realization: (a, b) => `${a} implementa ${b}.`,
        composition: (a, b) => `${a} se compone de ${b}: la parte no existe sin el todo.`, aggregation: (a, b) => `${a} agrega ${b}: la parte puede existir sola.`,
        containment: (a, b) => `${a} contiene ${b}.`, association: (a, b) => `${a} y ${b} están asociados.`, navigable: (a, b) => `${a} conoce a ${b} (asociación navegable).`,
        dependency: (a, b) => `${a} depende de ${b}.`, usage: (a, b) => `${a} usa ${b}.`, include: (a, b) => `${a} incluye siempre ${b}.`, extend: (a, b) => `${a} extiende ${b} en algunos casos.`,
        import: (a, b) => `${a} importa ${b}.`, provides: (a, b) => `${a} ofrece la interfaz ${b}.`, requires: (a, b) => `${a} necesita la interfaz ${b}.`
      },
      flow: (a, b) => `De ${a} a ${b}.`, subject: 'Sistema',
      noteLink: 'nota', note: 'Nota', noteOf: t => `Nota: ${t}`, card: (a, ca, cb, b) => `Multiplicidad: ${a} ${ca} — ${cb} ${b}.`,
      event: 'Evento', guard: 'Condición', action: 'Acción', transition: 'Transición',
      found: 'Mensaje que llega desde fuera del diagrama.', lost: 'Mensaje que sale fuera del diagrama.', lostX: 'Mensaje perdido (✕).', bidir: 'En los dos sentidos.', async: 'Asíncrono (punta abierta).',
      region: n => `Región ${n}`, yes: 'sí', no: 'no',
      ignored: s => `se ignora «${s}»`, include: s => `se ignora «${s}»: el contenido incluido no está en el texto`, unknown: 'no se reconoce el tipo de diagrama de PlantUML',
      empty: 'el texto de PlantUML está vacío', unsupported: k => `@start${k}: este conversor solo lee diagramas UML (@startuml)`,
      oldActivity: 'la sintaxis antigua de actividad ((*) --> …) no se lee: escríbela con la nueva (start, :acción;, stop)',
      noReturn: 'return sin una activación abierta', noHead: 'repeat while sin ninguna acción dentro del bucle', regions: 'regiones concurrentes',
      kinds: {
        class: 'Clase', interface: 'Interfaz', enum: 'Enumeración', object: 'Objeto', component: 'Componente', node: 'Nodo', artifact: 'Artefacto',
        datastore: 'Base de datos', queue: 'Cola', cloud: 'Nube', package: 'Paquete', folder: 'Carpeta', file: 'Fichero', card: 'Tarjeta', actor: 'Actor',
        usecase: 'Caso de uso', boundary: 'Frontera', control: 'Control', entity: 'Entidad', note: 'Nota', state: 'Estado', start: 'Inicio', end: 'Fin',
        final: 'Fin de flujo', choice: 'Elección', fork: 'Bifurcación o unión', history: 'Historia', action: 'Acción', decision: 'Decisión', signal: 'Señal',
        participant: 'Participante', service: 'Agente', other: 'Elemento', user: 'Persona', frame: 'Marco'
      },
      sub: { annotation: 'Anotación', struct: 'Estructura', exception: 'Excepción', entity: 'Entidad', protocol: 'Protocolo', metaclass: 'Metaclase', map: 'Mapa', abstract: 'Clase abstracta' }
    },
    en: {
      untitled: 'Diagram', converted: t => `Converted from PlantUML (${t}).`,
      from: 'Comes from', to: 'Goes to', more: n => `and ${n} more`, contains: n => `Contains ${n} ${n === 1 ? 'part' : 'parts'}`,
      level: n => `Level ${n}`, sends: n => `sends ${n} ${n === 1 ? 'message' : 'messages'}`, receives: n => `receives ${n}`,
      titles: { class: 'Class diagram', object: 'Object diagram', component: 'Component diagram', deployment: 'Deployment diagram', usecase: 'Use cases', state: 'State machine', activity: 'Activity diagram', sequence: 'Sequence' },
      blocks: { alt: 'Alternative', else: 'Else', opt: 'Optional', loop: 'Loop', par: 'Parallel', break: 'Break', critical: 'Critical region', group: 'Group', ref: 'Ref' },
      nAttrs: n => `${n} ${n === 1 ? 'attribute' : 'attributes'}`, nMethods: n => `${n} ${n === 1 ? 'method' : 'methods'}`, nValues: n => `${n} ${n === 1 ? 'value' : 'values'}`,
      nSlots: n => `${n} ${n === 1 ? 'slot' : 'slots'}`, with: 'with', and: 'and', abstract: '(abstract)',
      relFrom: { generalization: 'Inherits from', realization: 'Implements', composition: 'Composed of', aggregation: 'Aggregates', containment: 'Contains', association: 'Associated with', navigable: 'Associated with', dependency: 'Depends on', usage: 'Uses', include: 'Includes', extend: 'Extends', import: 'Imports', provides: 'Provides', requires: 'Requires' },
      relTo: { generalization: 'Specialized by', realization: 'Implemented by', composition: 'Part of', aggregation: 'Aggregated by', containment: 'Inside', association: 'Associated with', navigable: 'Referenced by', dependency: 'Depended on by', usage: 'Used by', include: 'Included by', extend: 'Extended by', import: 'Imported by', provides: 'Provided by', requires: 'Required by' },
      relSentence: {
        generalization: (a, b) => `${a} inherits from ${b}.`, realization: (a, b) => `${a} implements ${b}.`,
        composition: (a, b) => `${a} is composed of ${b}: the part does not exist without the whole.`, aggregation: (a, b) => `${a} aggregates ${b}: the part can exist on its own.`,
        containment: (a, b) => `${a} contains ${b}.`, association: (a, b) => `${a} and ${b} are associated.`, navigable: (a, b) => `${a} knows ${b} (navigable association).`,
        dependency: (a, b) => `${a} depends on ${b}.`, usage: (a, b) => `${a} uses ${b}.`, include: (a, b) => `${a} always includes ${b}.`, extend: (a, b) => `${a} extends ${b} in some cases.`,
        import: (a, b) => `${a} imports ${b}.`, provides: (a, b) => `${a} provides the interface ${b}.`, requires: (a, b) => `${a} requires the interface ${b}.`
      },
      flow: (a, b) => `From ${a} to ${b}.`, subject: 'System',
      noteLink: 'note', note: 'Note', noteOf: t => `Note: ${t}`, card: (a, ca, cb, b) => `Multiplicity: ${a} ${ca} — ${cb} ${b}.`,
      event: 'Event', guard: 'Guard', action: 'Action', transition: 'Transition',
      found: 'Message arriving from outside the diagram.', lost: 'Message leaving the diagram.', lostX: 'Lost message (✕).', bidir: 'Both directions.', async: 'Asynchronous (open head).',
      region: n => `Region ${n}`, yes: 'yes', no: 'no',
      ignored: s => `ignoring “${s}”`, include: s => `ignoring “${s}”: the included content is not in the text`, unknown: 'unrecognised PlantUML diagram type',
      empty: 'the PlantUML text is empty', unsupported: k => `@start${k}: this converter only reads UML diagrams (@startuml)`,
      oldActivity: 'the old activity syntax ((*) --> …) is not read: write it with the new one (start, :action;, stop)',
      noReturn: 'return without an open activation', noHead: 'repeat while with no action inside the loop', regions: 'concurrent regions',
      kinds: {
        class: 'Class', interface: 'Interface', enum: 'Enumeration', object: 'Object', component: 'Component', node: 'Node', artifact: 'Artifact',
        datastore: 'Database', queue: 'Queue', cloud: 'Cloud', package: 'Package', folder: 'Folder', file: 'File', card: 'Card', actor: 'Actor',
        usecase: 'Use case', boundary: 'Boundary', control: 'Control', entity: 'Entity', note: 'Note', state: 'State', start: 'Start', end: 'End',
        final: 'Flow final', choice: 'Choice', fork: 'Fork or join', history: 'History', action: 'Action', decision: 'Decision', signal: 'Signal',
        participant: 'Participant', service: 'Agent', other: 'Element', user: 'Person', frame: 'Frame'
      },
      sub: { annotation: 'Annotation', struct: 'Struct', exception: 'Exception', entity: 'Entity', protocol: 'Protocol', metaclass: 'Metaclass', map: 'Map', abstract: 'Abstract class' }
    }
  };

  /* Iconos de 16×16 para los tipos que el motor no trae (los de UML que sí trae —class, interface,
     component, node, artifact, actor…— se usan tal cual). Solo comandos de path y números. */
  const ICONS = {
    note: 'M3 2.5h7.5L13 5v8.5H3zM10.5 2.5V5H13M5.5 8h5M5.5 10.5h3.5',
    start: { path: 'M8 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', fill: true },
    end: 'M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
    final: 'M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM5.2 5.2l5.6 5.6M10.8 5.2l-5.6 5.6',
    choice: 'M8 3l5 5-5 5-5-5z',
    decision: 'M8 2l6 6-6 6-6-6z',
    fork: { path: 'M2 6.8h12v2.4H2z', fill: true },
    history: 'M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM6 5.5v5M10 5.5v5M6 8h4',
    action: 'M5 4.5h6a2.5 2.5 0 0 1 2.5 2.5v2A2.5 2.5 0 0 1 11 11.5H5A2.5 2.5 0 0 1 2.5 9V7A2.5 2.5 0 0 1 5 4.5z',
    signal: 'M2.5 4.5h8l3 3.5-3 3.5h-8z',
    object: 'M2.5 3.5h11v9h-11zM2.5 6.5h11M5 9.5h6',
    participant: 'M3 2.5h10v4H3zM8 6.5v7',
    boundary: 'M9.5 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM2.5 3v10M2.5 8h2',
    control: 'M8 4a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM8 4l2.5-2M8 4l2.5 2',
    entity: 'M8 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM3 13.5h10',
    frame: 'M2.5 3.5h11v9h-11zM2.5 6.5h5l1-3'
  };
  /* los mismos valores por defecto que el motor pone a cada `rel` (para no repetirlos en la arista) */
  const REL_DEF = {
    generalization: { head: 'triangle' }, realization: { head: 'triangle', line: 'dashed' }, association: { head: 'none' }, navigable: { head: 'open' },
    aggregation: { head: 'none', tail: 'odiamond' }, composition: { head: 'none', tail: 'diamond' }, dependency: { head: 'open', line: 'dashed' },
    usage: { head: 'open', line: 'dashed' }, include: { head: 'open', line: 'dashed' }, extend: { head: 'open', line: 'dashed' }, import: { head: 'open', line: 'dashed' },
    provides: { head: 'lollipop' }, requires: { head: 'socket' }, containment: { head: 'none', tail: 'contain' }
  };
  const TYPES = ['class', 'object', 'component', 'deployment', 'usecase', 'state', 'activity', 'sequence'];

  class PlantUMLError extends Error { constructor(msg, line) { super(line ? `línea ${line}: ${msg}` : msg); this.line = line || null; this.name = 'PlantUMLError'; } }

  /* ---------- utilidades ---------- */
  const unq = s => { s = String(s == null ? '' : s).trim(); return s.length > 1 && s[0] === '"' && s.endsWith('"') ? s.slice(1, -1) : s; };
  /* texto visible: sin comillas ni marcas de creole (**negrita**, //cursiva//, ""mono"", <b>, <color:…>, <&icono>) */
  function clean(s) {
    s = unq(s)
      .replace(/\\n|%n\(\)|%newline\(\)/g, '\n').replace(/<br\s*\/?>/gi, '\n')
      .replace(/<&[\w-]+>/g, '').replace(/<\/?(b|i|u|s|w|color|size|font|back|plain|strike|sub|sup|img|code)\b[^>]*>/g, '')
      .replace(/\*\*(.+?)\*\*/g, '$1').replace(/(^|[^:])\/\/(.+?)\/\//g, '$1$2').replace(/""(.+?)""/g, '$1').replace(/__(.+?)__/g, '$1').replace(/~~(.+?)~~/g, '$1')
      .replace(/\\t/g, ' ');
    return s.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  }
  const oneLine = s => String(s || '').replace(/\n/g, ' ');
  const COLOR_RE = /^(#[0-9a-f]{3,8}|[a-z]{3,20})$/i;
  const safeColor = v => typeof v === 'string' && COLOR_RE.test(v.trim()) && !/^(none|transparent|inherit|initial|unset|currentcolor)$/i.test(v.trim()) ? v.trim() : null;
  const NAMED = { aqua: '#00ffff', cyan: '#00ffff', lightblue: '#add8e6', lightgreen: '#90ee90', lightyellow: '#ffffe0', lightgray: '#d3d3d3', lightgrey: '#d3d3d3',
    lightpink: '#ffb6c1', lavender: '#e6e6fa', beige: '#f5f5dc', ivory: '#fffff0', white: '#ffffff', black: '#000000', red: '#ff0000', green: '#008000',
    blue: '#0000ff', yellow: '#ffff00', orange: '#ffa500', purple: '#800080', pink: '#ffc0cb', gray: '#808080', grey: '#808080', teal: '#008080',
    navy: '#000080', olive: '#808000', maroon: '#800000', silver: '#c0c0c0', lime: '#00ff00', fuchsia: '#ff00ff', magenta: '#ff00ff', gold: '#ffd700',
    coral: '#ff7f50', salmon: '#fa8072', tomato: '#ff6347', khaki: '#f0e68c', violet: '#ee82ee', indigo: '#4b0082', brown: '#a52a2a', crimson: '#dc143c',
    lightcoral: '#f08080', lightsalmon: '#ffa07a', lightcyan: '#e0ffff', lightsteelblue: '#b0c4de', palegreen: '#98fb98', paleturquoise: '#afeeee', wheat: '#f5deb3',
    honeydew: '#f0fff0', mintcream: '#f5fffa', aliceblue: '#f0f8ff', mistyrose: '#ffe4e1', lemonchiffon: '#fffacd', antiquewhite: '#faebd7', darkgreen: '#006400',
    darkblue: '#00008b', darkred: '#8b0000', darkorange: '#ff8c00', steelblue: '#4682b4', royalblue: '#4169e1', seagreen: '#2e8b57', slategray: '#708090' };
  const hex6 = h => { h = h.replace(/^#/, ''); if (h.length <= 4) h = h.slice(0, 3).split('').map(c => c + c).join(''); return '#' + h.slice(0, 6).toLowerCase(); };
  const toHex = c => /^#[0-9a-f]{3,8}$/i.test(c) ? hex6(c) : NAMED[c.toLowerCase()] || null;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const lum = h => { const [r, g, b] = rgb(h).map(v => v / 255); return .2126 * r + .7152 * g + .0722 * b; };
  const blend = (h, to, t) => { const a = rgb(h), b = rgb(to); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  /* un color vivo de fondo a media pantalla se aclara: el tono se reconoce y el texto se lee */
  const soften = hex => { const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), c = (Math.max(...v) - Math.min(...v)) / 255; return c > .3 ? blend(hex, '#ffffff', Math.min(.82, .4 + c * .45)) : hex; };
  /* Un color de PlantUML (`#AABBCC`, `#LightBlue`, `#back:x;line:y`) → acento y relleno de la pieza.
     El fondo de PlantUML es un relleno: se usa tal cual en claro y, mezclado hacia el lienzo, en oscuro;
     el acento (la barra y el borde) es ese mismo tono, oscurecido si es pastel. */
  function colorSpec(tok) {
    if (!tok) return null;
    let back = null, line = null;
    const s = String(tok).replace(/^#+/, '').replace(/^\[[^\]]*\]/, '');
    s.split(/[;]/).forEach(part => {
      const m = /^(back|line|text)\s*[:.]\s*#?([\w]+)/i.exec(part);
      if (m) { if (/back/i.test(m[1])) back = m[2]; else if (/line/i.test(m[1])) line = m[2]; }
      else if (!back && part) back = part.split(/[\\/|-]/)[0];
    });
    const fix = v => v == null ? null : /^[0-9a-f]{3}$|^[0-9a-f]{6}$/i.test(v) ? '#' + v : safeColor(v) ? v : null;
    return { back: fix(back), line: fix(line) };
  }
  function applyColor(node, tok) {
    const c = colorSpec(tok); if (!c || (!c.back && !c.line)) return;
    const base = c.line || c.back, hx = toHex(base);
    if (!hx) { node.color = base; return; }
    const L = lum(hx);
    node.color = L > .72 ? { light: blend(hx, '#000000', .45), dark: hx } : L < .22 ? { light: hx, dark: blend(hx, '#ffffff', .55) } : hx;
    const bh = c.back && toHex(c.back);
    if (bh) node.fill = { light: bh, dark: blend(bh, '#161b22', lum(bh) > .5 ? .72 : .38) };
    if (bh) { const L2 = lum(bh); if (L2 < .45) node.textColor = { light: '#ffffff', dark: '#e6edf3' }; }
  }
  const edgeColor = tok => { const c = colorSpec(tok); const v = c && (c.line || c.back); if (!v) return null; const hx = toHex(v); if (!hx) return v; const L = lum(hx); return L > .72 ? { light: blend(hx, '#000000', .4), dark: hx } : L < .22 ? { light: hx, dark: blend(hx, '#ffffff', .55) } : hx; };
  const list = (T, arr, max) => arr.length <= (max || 4) ? arr.join(', ') : arr.slice(0, max || 4).join(', ') + ' ' + T.more(arr.length - (max || 4));
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

  /* ---------- líneas: bloque @startuml, comentarios, directivas de estilo ---------- */
  const STYLE_ONLY = /^(skinparam|hide|show|scale|!theme|!pragma|!define|!undef|!\$|!function|!procedure|!return|!endfunction|!endprocedure|!assert|!log|!dump_memory|set\s+namespaceseparator|allowmixing|allow_mixing|mainframe|autonumber|hide\s+footbox|header|footer|caption|sprite|style|page|!option|skin\b|left\s+header|right\s+header|center\s+header|left\s+footer|right\s+footer|center\s+footer)\b/i;
  function prep(text, T) {
    T = T || STR.es;
    const src = String(text == null ? '' : text).replace(/\r\n?/g, '\n').replace(/\t/g, '    ').replace(/^﻿/, '');
    const raw = src.split('\n');
    const meta = { title: null, name: null, direction: null, sketch: false, warns: [] };
    let from = 0, to = raw.length;
    const st = raw.findIndex(l => /^\s*@start\w+/.test(l));
    if (st >= 0) {
      const m = /^\s*@start(\w+)\s*(.*)$/.exec(raw[st]);
      if (!/^uml$/i.test(m[1])) throw new PlantUMLError(T.unsupported(m[1]), st + 1);
      const nm = m[2].replace(/^\(\s*id\s*=\s*([^)]*)\)$/, '$1').trim(); if (nm) meta.name = clean(nm);
      from = st + 1;
      const en = raw.findIndex((l, i) => i > st && /^\s*@end\w+/.test(l)); to = en >= 0 ? en : raw.length;
    }
    const lines = []; let inC = false, skip = null, titleBuf = null;
    for (let i = from; i < to; i++) {
      let t = raw[i], out = '';
      /* comentarios de bloque /' … '/ (pueden ocupar varias líneas o ir en medio de una) */
      for (let k = 0; k < t.length; k++) {
        if (inC) { if (t[k] === "'" && t[k + 1] === '/') { inC = false; k++; } continue; }
        if (t[k] === '/' && t[k + 1] === "'") { inC = true; k++; continue; }
        out += t[k];
      }
      t = out.trim();
      if (!t || t[0] === "'") continue;
      const n = i + 1;
      if (skip) { if (skip.re.test(t)) { if (skip.depth != null) { skip.depth += (t.match(/\{/g) || []).length - (t.match(/\}/g) || []).length; if (skip.depth > 0) continue; } skip = null; } else if (skip.depth != null) { skip.depth += (t.match(/\{/g) || []).length - (t.match(/\}/g) || []).length; if (skip.depth <= 0) skip = null; } continue; }
      if (titleBuf) { if (/^end\s*title$/i.test(t)) { meta.title = clean(titleBuf.join('\n')); titleBuf = null; } else titleBuf.push(t); continue; }
      let m;
      if (/^title$/i.test(t)) { titleBuf = []; continue; }
      if ((m = /^title(?:\s*:\s*|\s+)(.+)$/i.exec(t))) { meta.title = clean(m[1]); continue; }
      if (/^(left\s+to\s+right|top\s+to\s+bottom)\s+direction$/i.test(t)) { meta.direction = /^left/i.test(t) ? 'right' : 'down'; continue; }
      if (/^skinparam\s+handwritten\s+(true|false)$/i.test(t)) { meta.sketch = /true$/i.test(t); continue; }
      /* bloques de estilo de varias líneas: skinparam x { … }, <style> … </style>, legend … endlegend */
      if (/^skinparam\b.*\{$/i.test(t)) { skip = { re: /^\}$/, depth: 1 }; continue; }
      if (/^<style>/i.test(t)) { if (!/<\/style>/i.test(t)) skip = { re: /<\/style>/i }; continue; }
      if (/^legend\b/i.test(t)) { skip = { re: /^end\s*legend$/i }; continue; }
      if (/^(header|footer)$/i.test(t)) { skip = { re: /^end\s*(header|footer)$/i }; continue; }
      if (/^!(include|includeurl|includesub|import|includedef)\b/i.test(t)) { meta.warns.push(['include', t, n]); continue; }
      if (/^!(definelong|startsub)\b/i.test(t)) { skip = { re: /^!(enddefinelong|endsub)\b/i }; continue; }
      if (/^!(if|ifdef|ifndef|else|elseif|endif|while|endwhile|foreach|endfor)\b/i.test(t)) { meta.warns.push(['ignored', t, n]); continue; }
      if (STYLE_ONLY.test(t)) continue;
      lines.push({ n, t });
    }
    if (titleBuf) meta.title = clean(titleBuf.join('\n'));
    return { lines, meta };
  }

  /* ---------- constructor del JSON ---------- */
  function Builder(lang) {
    this.lang = lang; this.T = STR[lang] || STR.es;
    this.map = new Map(); this.used = new Set(); this.alias = new Map(); this.nodes = new Map(); this.lanes = new Map(); this.edges = [];
    this.warnings = []; this.flows = []; this.layout = null; this.legendEdges = null; this.direction = null;
  }
  Builder.prototype = {
    warn(msg, line) { this.warnings.push(line ? `línea ${line}: ${msg}` : msg); },
    /* id de PlantUML → id válido para GraphX (^[A-Za-z0-9][A-Za-z0-9._:/-]*$), estable y único.
       `slug` da la base del id cuando la clave interna no es legible (acciones de actividad, pseudoestados). */
    id(raw, slug) {
      raw = String(raw);
      if (this.map.has(raw)) return this.map.get(raw);
      let base = String(slug != null ? slug : raw).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._:/-]+/g, '-').replace(/^[^A-Za-z0-9]+|-+$/g, '');
      if (!base) base = 'n';
      if (base.length > 40) base = base.slice(0, 40).replace(/-+$/, '');
      let id = base, k = 2; while (this.used.has(id)) id = `${base}-${k++}`;
      this.used.add(id); this.map.set(raw, id); return id;
    },
    fresh(prefix) { let k = this.edges.length + 1, id; do id = `${prefix}${k++}`; while (this.used.has(id)); this.used.add(id); return id; },
    /* un nombre de PlantUML (o el texto que lo muestra, si se declaró con alias) → la pieza */
    find(raw) { raw = String(raw); const id = this.map.get(raw) || this.alias.get(raw); return id ? this.nodes.get(id) : null; },
    node(raw, props, slug) {
      const id = this.id(raw, slug);
      let n = this.nodes.get(id);
      if (!n) { n = { id, label: clean(raw) || id }; this.nodes.set(id, n); }
      for (const k in props || {}) if (props[k] != null && props[k] !== '') n[k] = props[k];
      return n;
    },
    lane(raw, props) {
      const id = this.id(raw, props && props.label);
      let l = this.lanes.get(id);
      if (!l) { l = { id, label: clean(raw) || id }; this.lanes.set(id, l); }
      Object.assign(l, props || {});
      return l;
    },
    setParent(childId, parentId) {
      if (!parentId || childId === parentId) return;
      const n = this.nodes.get(childId); if (!n) return;
      const anc = id => { const out = []; let p = this.nodes.get(id) && this.nodes.get(id).parent; while (p && !out.includes(p)) { out.push(p); p = this.nodes.get(p) && this.nodes.get(p).parent; } return out; };
      if (anc(parentId).includes(childId)) return;
      n.parent = parentId;
    },
    edge(from, to, props) {
      const e = Object.assign({ id: this.fresh('e'), from, to }, props || {});
      for (const k in e) if (e[k] == null || e[k] === '') delete e[k];
      this.edges.push(e); return e;
    },
    /* una nota es una pieza propia, unida a lo que anota por una línea discontinua sin punta */
    note(text, targetId, color) {
      const nd = this.node('\u0000note' + this.nodes.size, { label: clean(text) || ' ', kind: 'note', shape: 'note' }, 'nota');
      if (color) applyColor(nd, color);
      nd._note = true;
      const t = targetId && this.nodes.get(targetId);
      if (t && t.parent) this.setParent(nd.id, t.parent);
      if (t && t.lane && !t.parent) nd.lane = t.lane;
      if (t) this.noteLink(nd.id, t.id);
      return nd;
    },
    noteLink(a, c) { return this.edge(a, c, { kind: 'async', head: 'none', line: 'dashed', emphasis: 'muted', _note: true }); },
    finish(type, meta, opts) {
      const T = this.T;
      const nodes = [...this.nodes.values()], lanes = [...this.lanes.values()];
      for (const n of nodes) {
        if (n.parent && !this.nodes.has(n.parent)) delete n.parent;
        if (n.lane && (n.parent || !this.lanes.has(n.lane))) delete n.lane;
      }
      const ancOf = id => { const out = []; let p = this.nodes.get(id) && this.nodes.get(id).parent; while (p && this.nodes.has(p) && !out.includes(p)) { out.push(p); p = this.nodes.get(p).parent; } return out; };
      for (const e of this.edges) if (ancOf(e.from).includes(e.to) || ancOf(e.to).includes(e.from)) this.warn(`la conexión ${e.from} → ${e.to} une una pieza con su propio contenedor: GraphX no la dibuja`);
      /* resumen por defecto: qué es, qué contiene y cómo se relaciona (con el nombre de la relación UML si la hay) */
      const lab = id => { const n = this.nodes.get(id) || { label: id }; return n.label.trim() ? n.label.replace(/\n/g, ' ') : (T.kinds[n.kind] || T.kinds.other).toLowerCase(); };
      const facts = new Map(), kids = new Map();
      const add = (id, key, txt) => { if (!facts.has(id)) facts.set(id, new Map()); const f = facts.get(id); if (!f.has(key)) f.set(key, []); f.get(key).push(txt); };
      for (const e of this.edges) {
        if (e._note) { const nn = this.nodes.get(e.from); if (nn && nn._note) add(e.to, T.note, nn.label.replace(/\n/g, ' ')); continue; }
        const q = e.label ? ` («${oneLine(e.label)}»)` : '';
        if (e.rel && !e._flow) { add(e.from, T.relFrom[e.rel], lab(e.to) + q); add(e.to, T.relTo[e.rel], lab(e.from) + q); }
        else { add(e.to, T.from, lab(e.from) + q); add(e.from, T.to, lab(e.to) + q); }
      }
      for (const n of nodes) if (n.parent) kids.set(n.parent, (kids.get(n.parent) || 0) + 1);
      for (const n of nodes) {
        if (n.summary) continue;
        const parts = [];
        if (n._note) { n.summary = `${T.note}: ${n.label.replace(/\n/g, ' ')}`; continue; }
        parts.push(n._head || T.kinds[n.kind] || T.kinds.other);
        if (n._desc) parts.push(n._desc);
        if (kids.get(n.id)) parts.push(T.contains(kids.get(n.id)));
        for (const [k, arr] of facts.get(n.id) || []) parts.push(k === T.note ? arr.map(x => `${T.note}: ${x}`).join(' ') : `${k}: ${list(T, arr)}`);
        n.summary = parts.map(p => p.replace(/[.:]\s*$/, '')).join('. ') + '.';
      }
      nodes.forEach(n => Object.keys(n).forEach(k => { if (k[0] === '_') delete n[k]; }));
      const legendRels = [...new Set(this.edges.filter(e => !e._note && e.rel).map(e => e.rel))];
      const noteEdges = this.edges.some(e => e._note);
      this.edges.forEach(e => Object.keys(e).forEach(k => { if (k[0] === '_') delete e[k]; }));
      /* profundidad: todo abierto salvo en diagramas grandes; cada nivel se llama como lo que más hay en él */
      const depth = n => { let d = n.lane ? 1 : 0, p = n.parent; while (p) { d++; p = this.nodes.get(p).parent; } if (n.parent) { let r = n; while (r.parent) r = this.nodes.get(r.parent); if (r.lane) d++; } return d; };
      const maxDepth = Math.max(0, ...nodes.map(depth));
      const spec = { schema: 'graphx/1', title: meta.title || meta.name || T.titles[type] || T.untitled, summary: T.converted(type), lang: this.lang };
      if (this.direction) spec.direction = this.direction;
      spec.initialDepth = nodes.length > 140 ? Math.min(maxDepth, 1) : maxDepth;
      if (maxDepth > 0 && this.graphTab !== false) {
        spec.levels = Array.from({ length: maxDepth + 1 }, (_, d) => {
          const at = nodes.filter(n => depth(n) === d && n.kind !== 'note'), cnt = new Map();
          at.forEach(n => cnt.set(n.kind, (cnt.get(n.kind) || 0) + 1));
          const top = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0];
          return { depth: d, label: d === 0 && lanes.length ? (this.lang === 'en' ? 'Lane' : 'Carril') : top ? (T.kinds[top[0]] || T.level(d + 1)) : T.level(d + 1) };
        });
      }
      const used = new Set(nodes.map(n => n.kind || 'other'));
      const icons = {}; used.forEach(k => { if (ICONS[k]) icons[k] = ICONS[k]; });
      if (Object.keys(icons).length) spec.icons = icons;
      const kinds = {}; used.forEach(k => { if (T.kinds[k]) kinds[k] = T.kinds[k]; });
      let ledges = this.legendEdges;
      if (!ledges && legendRels.length) { ledges = legendRels.map(rel => ({ rel })); if (noteEdges) ledges.push({ label: T.noteLink, line: 'dashed', head: 'none' }); }
      spec.legend = Object.assign({ kinds }, ledges && ledges.length ? { edges: ledges } : {});
      spec.layout = Object.assign({ cycles: 'dfs', backEdges: 'route' }, this.layout || {});
      if (this.freeDir) spec.layout.orient = 'auto';
      if (lanes.length) spec.lanes = lanes.filter(l => nodes.some(n => n.lane === l.id));
      spec.nodes = nodes;
      spec.edges = this.edges;
      if (this.flows.length) spec.flows = this.flows;
      if (this.graphTab === false) spec.graphTab = false;
      return spec;
    }
  };

  /* ---------- piezas sueltas de la sintaxis ---------- */
  /* `X as Y` fuera de comillas, corchetes y paréntesis */
  function splitAs(s) {
    let q = false, d = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '"') { q = !q; continue; }
      if (q) continue;
      if (c === '[' || c === '(') d++; else if (c === ']' || c === ')') d--;
      else if (d === 0 && /\s/.test(c)) { const m = /^\s+as\s+/i.exec(s.slice(i)); if (m) return [s.slice(0, i).trim(), s.slice(i + m[0].length).trim()]; }
    }
    return [s.trim(), null];
  }
  /* una referencia escrita: "texto", [componente], (caso de uso), :actor:, () interfaz o un nombre */
  function decodeRef(x) {
    x = String(x).trim(); let m;
    if ((m = /^"([^"]*)"$/.exec(x))) return { text: m[1], form: '"' };
    if ((m = /^\(\)\s*(.+)$/.exec(x))) return { text: decodeRef(m[1]).text, form: '()' };
    if ((m = /^\[([^\]]*)\]$/.exec(x))) return { text: m[1], form: '[' };
    if ((m = /^\(([^)]*)\)$/.exec(x))) return { text: m[1], form: '(' };
    if ((m = /^:([^:]+):$/.exec(x))) return { text: m[1], form: ':' };
    return { text: x, form: '' };
  }
  /* nombre de una declaración → { code (la clave del código), label, form } */
  function parseName(s) {
    const [a, c] = splitAs(s);
    const A = decodeRef(a);
    let code, label, form;
    if (c == null) { code = A.text; label = A.text; form = A.form; }
    else {
      const C = decodeRef(c);
      if (A.form === '"' && !C.form) { code = C.text; label = A.text; form = '"'; }
      else if (!A.form && C.form) { code = A.text; label = C.text; form = C.form; }
      else { code = C.text; label = A.text; form = A.form || C.form; }
    }
    /* genéricos: `Caja<T>` se llama Caja y se lee Caja<T> */
    const g = !form && /^([^<\s]+)<(.+)>$/.exec(code);
    if (g) { code = g[1]; if (c == null) label = `${g[1]}<${g[2]}>`; }
    return { code, label, form };
  }
  /* lo que acompaña al nombre en una declaración: estereotipos, color, `extends`, `{`, `[`, `: texto` */
  function parseDecl(rest, opts) {
    let s = String(rest || '').trim();
    const out = { st: [], color: null, open: false, empty: false, bracket: false, ext: [], impl: [], desc: null, order: null };
    if (/\{\s*\}$/.test(s)) { out.empty = true; s = s.replace(/\{\s*\}$/, '').trim(); }
    else if (/(^|\s)\{$/.test(s) || /[^\s]\{$/.test(s) && !/\(\)$/.test(s)) { out.open = true; s = s.slice(0, -1).trim(); }
    else if (/(^|\s)\[$/.test(s)) { out.bracket = true; s = s.slice(0, -1).trim(); }
    s = s.replace(/<<\s*(?:\([^)]*\)\s*)?(.*?)\s*>>/g, (_, x) => { if (x && x.trim()) out.st.push(clean(x)); return ' '; });
    s = s.replace(/(^|\s)order\s+(-?\d+)\b/i, (_, a, k) => { out.order = +k; return a; });
    s = s.replace(/(^|\s)(#{1,2}(?:\[[^\]]*\])?[\w:;.#\\/|-]*)/g, (m0, a, tok) => { if (!out.color && tok.replace(/^#+(\[[^\]]*\])?/, '')) out.color = tok; return a; });
    s = s.replace(/\s+(extends|implements)\s+(.+?)(?=\s+(?:extends|implements)\s|$)/gi, (_, k, l) => { l.split(',').map(x => x.trim()).filter(Boolean).forEach(x => out[/^ext/i.test(k) ? 'ext' : 'impl'].push(x)); return ''; });
    if (opts && opts.desc) {
      /* `: descripción` después del nombre (estados) */
      let q = false;
      if (s[0] !== ':') for (let i = 0; i < s.length; i++) { if (s[i] === '"') q = !q; if (!q && s[i] === ':') { out.desc = s.slice(i + 1).trim(); s = s.slice(0, i).trim(); break; } }
    }
    out.name = s.trim();
    return out;
  }

  /* ---------- flechas de relación: <|-- *-- o-- --> ..> -up-> -[#red]-> }o--|| … ---------- */
  const LHEADS = ['<|', '<<', '()', '|o', '||', '}o', '}|', '<', '*', 'o', '+', '#', 'x', '}', '^', '(', ')', '0'];
  const RHEADS = ['|>', '>>', '()', 'o|', '||', 'o{', '|{', '>', '*', 'o', '+', '#', 'x', '{', '^', '(', ')', '0'];
  const DIRS = /^(up|down|left|right|do|le|ri|u|d|l|r)(?=[-.[])/;
  function readArrow(s, i) {
    const start = i; let lh = null, rh = null;
    for (const h of LHEADS) if (s.startsWith(h, i) && /[-.=~]/.test(s[i + h.length] || '')) { lh = h; i += h.length; break; }
    let body = '', style = '', dir = null;
    for (;;) {
      const c = s[i];
      if (c === '-' || c === '.' || c === '=' || c === '~') { body += c; i++; continue; }
      if (c === '[' && body) { const j = s.indexOf(']', i); if (j < 0) return null; style += (style ? ',' : '') + s.slice(i + 1, j); i = j + 1; continue; }
      if (body && /[-.]$/.test(body)) { const m = DIRS.exec(s.slice(i)); if (m) { dir = m[1]; i += m[1].length; continue; } }
      break;
    }
    if (!/[-.]/.test(body)) return null;
    for (const h of RHEADS) {
      if (!s.startsWith(h, i)) continue;
      const nx = s[i + h.length];
      if (/^[ox0]$/.test(h) && nx != null && /[\w"([:]/.test(nx)) continue;
      if ((h === '(' || h === ')') && nx != null && !/\s/.test(nx)) continue;
      rh = h; i += h.length; break;
    }
    return { lh, rh, dotted: /\./.test(body), style, dir, end: i, text: s.slice(start, i) };
  }
  /* una referencia en una relación, desde la posición i */
  const NAME_RE = /^[\w$À-￿]+(?:(?:\.|::)[\w$À-￿]+)*/;
  function readRef(s, i) {
    while (s[i] === ' ') i++;
    const r = s.slice(i); let m;
    if (r[0] === '"') { const j = r.indexOf('"', 1); if (j < 0) return null; return { text: r.slice(1, j), form: '"', end: i + j + 1 }; }
    if (r.startsWith('()')) { const x = readRef(s, i + 2); return x && { text: x.text, form: '()', end: x.end }; }
    if (r[0] === '[') { const j = r.indexOf(']'); if (j < 0) return null; return { text: r.slice(1, j), form: '[', end: i + j + 1 }; }
    if (r[0] === '(') { const j = r.indexOf(')'); if (j < 0) return null; return { text: r.slice(1, j), form: '(', end: i + j + 1 }; }
    if ((m = /^:([^:]+):/.exec(r))) return { text: m[1], form: ':', end: i + m[0].length };
    if ((m = NAME_RE.exec(r))) return { text: m[0], form: '', end: i + m[0].length };
    return null;
  }
  function readCard(s, i) { while (s[i] === ' ') i++; if (s[i] !== '"') return { text: null, end: i }; const j = s.indexOf('"', i + 1); return j < 0 ? { text: null, end: i } : { text: s.slice(i + 1, j), end: j + 1 }; }
  /* A "1" *-- "many" B : etiqueta > */
  function parseRelation(t) {
    const L = readRef(t, 0); if (!L) return null;
    const c1 = readCard(t, L.end);
    let i = c1.end; while (t[i] === ' ') i++;
    const a = readArrow(t, i); if (!a) return null;
    const c2 = readCard(t, a.end);
    const R = readRef(t, c2.end); if (!R) return null;
    let rest = t.slice(R.end).trim(), label = null;
    if (rest) { if (rest[0] !== ':') return null; label = rest.slice(1).trim(); }
    return { L, R, a, cardL: c1.text, cardR: c2.text, label };
  }
  const END = { '<|': 'triangle', '|>': 'triangle', '^': 'triangle', '*': 'diamond', o: 'odiamond', '+': 'contain', '<': 'open', '>': 'open', '<<': 'open', '>>': 'open',
    x: 'cross', 0: 'circle', '()': 'lollipop', '(': 'socket', ')': 'socket', '#': 'square', '}': 'many', '{': 'many',
    '|o': 'zero-one', 'o|': 'zero-one', '||': 'one', '}o': 'zero-many', 'o{': 'zero-many', '}|': 'one-many', '|{': 'one-many' };
  const ER_END = { 'zero-one': 1, one: 1, 'zero-many': 1, 'one-many': 1, many: 1 };
  /* qué relación UML es una flecha, y en qué sentido va (la convención del motor: en herencia `to` es el
     padre; en composición, agregación y contención `from` es el todo) */
  function relOfArrow(a) {
    const L = a.lh ? END[a.lh] : null, R = a.rh ? END[a.rh] : null;
    const at = mk => L === mk ? 'L' : R === mk ? 'R' : null;
    let rel, toSide;
    if (at('triangle')) { rel = a.dotted ? 'realization' : 'generalization'; toSide = at('triangle'); }
    else if (at('diamond') || at('odiamond') || at('contain')) { const mk = at('diamond') ? 'diamond' : at('odiamond') ? 'odiamond' : 'contain'; rel = { diamond: 'composition', odiamond: 'aggregation', contain: 'containment' }[mk]; toSide = at(mk) === 'L' ? 'R' : 'L'; }
    else if (at('lollipop')) { rel = 'provides'; toSide = at('lollipop'); }
    else if (at('socket')) { rel = 'requires'; toSide = at('socket'); }
    else if (L === 'open' && R !== 'open') { rel = a.dotted ? 'dependency' : 'navigable'; toSide = 'L'; }
    else if (R === 'open') { rel = a.dotted ? 'dependency' : 'navigable'; toSide = 'R'; }
    else { rel = 'association'; toSide = R && !L ? 'R' : L && !R ? 'L' : 'R'; }
    const fromSide = toSide === 'R' ? 'L' : 'R';
    return { rel, toSide, fromSide, headMk: toSide === 'R' ? R : L, tailMk: fromSide === 'R' ? R : L };
  }
  function styleOf(a) {
    const o = { hidden: false, color: null, line: null };
    String(a.style || '').split(/[,;]/).map(x => x.trim()).filter(Boolean).forEach(x => {
      if (/^hidden$/i.test(x)) o.hidden = true;
      else if (/^#/.test(x)) o.color = x;
      else if (/^(dashed|dotted)$/i.test(x)) o.line = 'dashed';
      else if (/^plain$/i.test(x)) o.line = 'solid';
    });
    return o;
  }
  /* `: etiqueta >` → sin las marcas de sentido de lectura; `<<include>>` y `include` dan la relación */
  const KEY_REL = { include: 'include', includes: 'include', extend: 'extend', extends: 'extend', use: 'usage', uses: 'usage', import: 'import', imports: 'import' };
  function relLabel(raw) {
    const st = [];
    let lab = String(raw || '').replace(/<<\s*(.*?)\s*>>/g, (_, x) => { st.push(x.trim()); return ''; }).trim();
    lab = lab.replace(/^[<>]\s*|\s*[<>]$/g, '').trim();
    let key = null;
    for (const s0 of st) if (KEY_REL[s0.toLowerCase()]) key = KEY_REL[s0.toLowerCase()];
    if (!key && KEY_REL[lab.toLowerCase()]) { key = KEY_REL[lab.toLowerCase()]; lab = ''; }
    return { label: clean(lab) || null, key, st: st.filter(x => !KEY_REL[x.toLowerCase()]) };
  }

  /* ---------- miembros de una clase ---------- */
  const SEP = /^(--|\.\.|==|__)(.*?(--|\.\.|==|__))?$/;
  function member(txt, kind) {
    txt = String(txt).trim();
    if (!txt || SEP.test(txt)) return null;
    let st = false, ab = false, sec = null;
    txt = txt.replace(/\{(static|classifier)\}/gi, () => { st = true; return ''; }).replace(/\{abstract\}/gi, () => { ab = true; return ''; })
      .replace(/\{field\}/gi, () => { sec = 'attr'; return ''; }).replace(/\{method\}/gi, () => { sec = 'method'; return ''; }).trim();
    if (kind === 'enum' && !/[(:]/.test(txt)) return txt.split(/\s*,\s*/).filter(Boolean).map(x => ({ name: x.replace(/;$/, '') }));
    let vis = null;
    if (/^[+\-#~]/.test(txt)) { vis = txt[0]; txt = txt.slice(1).trim(); }
    const method = sec === 'method' || (sec !== 'attr' && /\(.*\)/.test(txt));
    let name = txt, type = null, m;
    if (method) {
      if ((m = /^(.*?\))\s*:\s*(.+)$/.exec(txt))) { name = m[1]; type = m[2]; }
      else if ((m = /^(\S.*?)\s+([\w$À-￿]+\s*\(.*\))$/.exec(txt))) { name = m[2]; type = m[1]; }
    } else if ((m = /^(.+?)\s*:\s*(.+)$/.exec(txt))) { name = m[1]; type = m[2]; }
    else if ((m = /^([\w$.<>\[\],À-￿]+(?:<[^>]*>)?(?:\[\])?)\s+([\w$À-￿]+)$/.exec(txt))) { name = m[2]; type = m[1]; }
    const r = { name: clean(name) || name, section: method ? 'method' : 'attr' };
    if (type) r.type = clean(type);
    if (vis) r.vis = vis; if (st) r.static = true; if (ab) r.abstract = true;
    return [r];
  }

  /* ================= elementos y relaciones: clases, objetos, componentes, despliegue, casos de uso ================= */
  const CLASSY = /^(abstract\s+class|abstract|class|interface|enum|annotation|struct|exception|protocol|metaclass|entity|object|map)$/i;
  const ELEM_KW = 'abstract\\s+class|abstract|class|interface|enum|annotation|struct|exception|protocol|metaclass|entity|object|map|component|node|artifact|database|queue|cloud|frame|folder|rectangle|package|namespace|storage|file|stack|card|agent|person|actor|usecase|boundary|control|collections|label|hexagon|circle|diamond|port|portin|portout|action|process|together';
  const DECL = new RegExp(`^(${ELEM_KW})\\b\\s*(.*)$`, 'i');
  /* forma, tipo (icono) y marco de cada palabra clave, como pieza suelta o como contenedor */
  const ELEM = {
    component: { shape: 'component', kind: 'component', frame: null }, node: { shape: 'uml-node', kind: 'node', frame: 'node' },
    artifact: { shape: 'artifact', kind: 'artifact', frame: 'solid' }, database: { shape: 'datastore', kind: 'datastore', frame: 'solid' },
    queue: { shape: 'cylinder-h', kind: 'queue', frame: 'solid' }, cloud: { shape: 'cloud', kind: 'cloud', frame: 'dashed' },
    frame: { shape: 'rect', kind: 'frame', frame: 'solid' }, folder: { shape: 'package', kind: 'folder', frame: 'package' },
    rectangle: { shape: 'rect', kind: 'other', frame: 'solid' }, package: { shape: 'package', kind: 'package', frame: 'package' },
    namespace: { shape: 'package', kind: 'package', frame: 'package' }, storage: { shape: 'rounded', kind: 'datastore', frame: 'solid' },
    file: { shape: 'document', kind: 'file', frame: 'solid' }, stack: { shape: 'rect', kind: 'other', frame: 'solid' }, card: { shape: 'card', kind: 'card', frame: 'solid' },
    agent: { shape: 'rect', kind: 'service', frame: 'solid' }, person: { shape: 'actor', kind: 'user', frame: 'solid' }, actor: { shape: 'actor', kind: 'actor', frame: 'solid' },
    usecase: { shape: 'usecase', kind: 'usecase', frame: 'solid' }, boundary: { shape: 'boundary', kind: 'boundary' }, control: { shape: 'control', kind: 'control' },
    collections: { shape: 'collections', kind: 'queue' }, label: { shape: 'text', kind: 'other' }, hexagon: { shape: 'hexagon', kind: 'other', frame: 'solid' },
    circle: { shape: 'circle', kind: 'other' }, diamond: { shape: 'choice', kind: 'choice' }, action: { shape: 'rounded', kind: 'action', frame: 'solid' },
    process: { shape: 'rounded', kind: 'action', frame: 'solid' }, interface: { shape: 'interface', kind: 'interface' }, ball: { shape: 'interface', kind: 'interface' },
    entity: { shape: 'entity', kind: 'entity' },
    port: { shape: 'interface', kind: 'interface' }, portin: { shape: 'interface', kind: 'interface' }, portout: { shape: 'interface', kind: 'interface' }
  };
  /* `package X <<Node>> {`: el estilo del paquete dicho como estereotipo */
  const PKG_STYLE = { node: 'node', folder: 'package', frame: 'solid', cloud: 'dashed', rectangle: 'solid', database: 'solid', package: 'package' };

  function parseElements(P, b, type) {
    const T = b.T;
    b.direction = P.meta.direction || 'down'; b.freeDir = !P.meta.direction;
    b.layout = type === 'class' || type === 'object' ? { cards: 'fit', trunks: false } : { cards: 'fit' };
    const stack = [];   /* contenedores abiertos con `{`; `together` y los cuerpos de clase cuentan como null */
    const scope = () => { for (let i = stack.length - 1; i >= 0; i--) if (stack[i].id) return stack[i].id; return null; };
    let body = null, note = null, desc = null, lastEdge = null;
    const classy = new Map(); /* id → { kind, rows } de las cajas con compartimentos */
    const plainDefault = { class: 'class', object: 'object', component: 'component', deployment: 'rectangle', usecase: 'rectangle' }[type];

    const alias = (n, label) => { if (label && label !== n.id && !b.alias.has(label) && !b.map.has(label)) b.alias.set(label, n.id); };
    /* crea (o completa) una pieza con la forma de su palabra clave */
    function element(kw, nm, d, line) {
      kw = kw.toLowerCase().replace(/\s+/g, ' ');
      if (kw === 'abstract') kw = 'abstract class';
      const cls = CLASSY.test(kw) && !(kw === 'entity' && type !== 'class' && type !== 'object') && !(kw === 'interface' && (type === 'component' || type === 'deployment') && !d.open && !d.empty);
      const n = b.find(nm.code) || b.node(nm.code, {});
      if (nm.label && (nm.label !== nm.code || !n._labelled)) { n.label = clean(nm.label) || n.label; n._labelled = true; }
      alias(n, nm.label);
      if (!n.parent && scope() && scope() !== n.id) b.setParent(n.id, scope());
      if (cls) {
        const k = kw === 'abstract class' ? 'class' : kw;
        const info = classy.get(n.id) || { kind: k, rows: [] };
        info.kind = k; classy.set(n.id, info);
        n.shape = k === 'object' || k === 'map' ? 'object' : 'class';
        n.kind = k === 'interface' ? 'interface' : k === 'enum' ? 'enum' : k === 'object' || k === 'map' ? 'object' : 'class';
        const auto = { interface: 'interface', enum: 'enumeration', annotation: 'annotation', struct: 'struct', exception: 'exception', entity: 'entity', protocol: 'protocol', metaclass: 'metaclass' }[k];
        const st = d.st.slice();
        if (kw === 'abstract class') { n.abstract = true; if (!st.length) st.push('abstract'); }
        if (auto && !st.some(x => x.toLowerCase() === auto)) st.unshift(auto);
        if (st.length) n.stereotype = st.length === 1 ? st[0] : st;
        info.sub = kw === 'abstract class' ? 'abstract' : T.sub[k] ? k : null;
        const self = { text: nm.code, form: '' };
        d.ext.forEach(x => relate(self, { text: x, form: '' }, { lh: null, rh: '|>', dotted: false, style: '' }, null, null, null, line));
        d.impl.forEach(x => relate(self, { text: x, form: '' }, { lh: null, rh: '|>', dotted: true, style: '' }, null, null, null, line));
      } else {
        const E = ELEM[kw] || ELEM.rectangle;
        n.shape = E.shape; n.kind = E.kind;
        const st = d.st.filter(x => !(PKG_STYLE[x.toLowerCase()] && (kw === 'package' || kw === 'namespace')));
        if (st.length) n.stereotype = st.length === 1 ? st[0] : st;
        const ps = d.st.map(x => PKG_STYLE[x.toLowerCase()]).find(Boolean);
        n._frame = (kw === 'package' || kw === 'namespace') && ps ? ps : E.frame || 'solid';
        if ((kw === 'package' || kw === 'namespace') && ps === 'node') { n.kind = 'node'; n.shape = 'uml-node'; }
        if (kw === 'port' || kw === 'portin' || kw === 'portout') n._desc = kw;
        if (kw === 'rectangle' && type === 'usecase') { n.kind = 'frame'; n._head = T.subject; }
      }
      if (d.color) applyColor(n, d.color);
      return n;
    }
    /* una referencia de una relación → su pieza (la crea con la forma que dice la referencia) */
    function ref(r, line) {
      const ex = b.find(r.text);
      if (ex) return ex;
      const kw = r.form === '[' ? 'component' : r.form === '(' ? 'usecase' : r.form === ':' ? 'actor' : r.form === '()' ? 'ball' : plainDefault;
      return element(kw, { code: r.text, label: r.text, form: r.form }, parseDecl(''), line);
    }
    function relate(Lr, Rr, a, cardL, cardR, label, line, implicit) {
      const st = styleOf(a);
      if (st.hidden) return null;
      const A = ref(Lr, line), B = ref(Rr, line);
      const lab = relLabel(label);
      /* con una nota a un lado, es la línea de la nota, no una relación */
      if (A._note || B._note) { lastEdge = b.noteLink(A._note ? A.id : B.id, A._note ? B.id : A.id); return lastEdge; }
      const r = relOfArrow(a);
      let rel = r.rel;
      if (lab.key && /^(dependency|navigable|association)$/.test(rel)) rel = lab.key;
      if (!lab.key && lab.label && /^use$/i.test(lab.label) && rel === 'dependency') rel = 'usage';
      const from = r.fromSide === 'L' ? A : B, to = r.fromSide === 'L' ? B : A;
      const def = REL_DEF[rel], e = { rel };
      const head = r.headMk || 'none', tail = r.tailMk || 'none';
      if (head !== (def.head || 'arrow')) e.head = head;
      if (tail !== (def.tail || 'none')) e.tail = tail;
      const line0 = st.line || (a.dotted ? 'dashed' : 'solid');
      if (line0 !== (def.line || 'solid')) e.line = line0;
      if (lab.label) e.label = lab.label;
      if (lab.st.length) e.stereotype = lab.st.length === 1 ? lab.st[0] : lab.st;
      const cf = r.fromSide === 'L' ? cardL : cardR, ct = r.fromSide === 'L' ? cardR : cardL;
      if (cf) e.tailLabel = cf; if (ct) e.headLabel = ct;
      const col = st.color && edgeColor(st.color); if (col) e.color = col;
      const lf = from.label.replace(/\n/g, ' '), lt = to.label.replace(/\n/g, ' ');
      const flowy = rel === 'navigable' && type !== 'class' && type !== 'object';
      if (flowy) e._flow = true;
      const sum = [flowy ? T.flow(lf, lt) : T.relSentence[rel](lf, lt)];
      if (cf || ct) sum.push(T.card(lf, cf || '·', ct || '·', lt));
      if (ER_END[head] || ER_END[tail]) sum.push(T.card(lf, tail, head, lt));
      e.summary = sum.join(' ');
      lastEdge = b.edge(from.id, to.id, e);
      return lastEdge;
    }
    const notePos = /^(?:note|hnote|rnote)\s+(left|right|top|bottom)\s+of\s+(.+?)(?:\s+(#\S+))?\s*(?::\s*(.*))?$/i;

    for (const { t, n } of P.lines) {
      let m;
      if (note) {
        if (/^end\s*note$/i.test(t)) { finishNote(note); note = null; } else note.txt.push(t);
        continue;
      }
      if (desc) { if (t === ']') { desc.node._desc = clean(desc.txt.join('\n')).replace(/\n/g, ' '); desc = null; } else desc.txt.push(t); continue; }
      if (body) {
        if (t === '}') { body = null; continue; }
        addMember(body, t);
        continue;
      }
      if (t === '}') { if (stack.length) stack.pop(); else b.warn(T.ignored(t), n); continue; }
      if (/^together\s*\{$/i.test(t)) { stack.push({ id: null }); continue; }
      /* notas */
      if ((m = notePos.exec(t))) {
        const target = ref({ text: decodeRef(m[2]).text, form: decodeRef(m[2]).form }, n);
        if (m[4] != null) b.note(m[4], target.id, m[3]); else note = { kind: 'of', target: target.id, color: m[3], txt: [] };
        continue;
      }
      if ((m = /^note\s+on\s+link\s*(#\S+)?\s*(?::\s*(.*))?$/i.exec(t))) {
        if (m[2] != null) linkNote(m[2], n); else note = { kind: 'link', txt: [], n };
        continue;
      }
      if ((m = /^note\s+"([^"]*)"\s+as\s+(\S+)(?:\s+(#\S+))?$/i.exec(t))) { floating(m[2], m[1], m[3]); continue; }
      if ((m = /^note\s+as\s+(\S+)(?:\s+(#\S+))?$/i.exec(t))) { note = { kind: 'as', code: m[1], color: m[2], txt: [] }; continue; }
      if ((m = /^note\s+"([^"]*)"$/i.exec(t))) { floating('\u0000fn' + n, m[1]); continue; }
      /* declaraciones */
      if ((m = DECL.exec(t)) && m[2] && !readArrow(m[2].trim(), 0) && !/^[<|*}]/.test(m[2].trim())) {
        const kw = m[1].toLowerCase().replace(/\s+/g, ' ');
        if (kw === 'together') { b.warn(T.ignored(t), n); continue; }
        const d = parseDecl(m[2], { desc: false });
        if (!d.name) { b.warn(T.ignored(t), n); continue; }
        const nm = parseName(d.name);
        if (!nm.code) { b.warn(T.ignored(t), n); continue; }
        const nd = element(kw, nm, d, n);
        const isBody = classy.has(nd.id) && CLASSY.test(kw) && (d.open);
        if (isBody) { body = nd; continue; }
        if (d.open) { stack.push({ id: nd.id }); continue; }
        if (d.bracket) { desc = { node: nd, txt: [] }; continue; }
        continue;
      }
      /* A : miembro (o descripción) */
      if ((m = /^("[^"]+"|[\w$À-￿.]+)\s*:\s*(.+)$/.exec(t)) && !readArrow(t, (m[1].length + 1))) {
        const nd = b.find(unq(m[1]));
        if (nd && classy.has(nd.id)) { addMember(nd, m[2]); continue; }
        if (nd) { nd._desc = (nd._desc ? nd._desc + ' · ' : '') + clean(m[2]); continue; }
      }
      /* relaciones */
      const rr = parseRelation(t);
      if (rr) { relate(rr.L, rr.R, rr.a, rr.cardL, rr.cardR, rr.label, n); continue; }
      /* piezas sueltas por su forma: [Componente], (Caso de uso), :Actor:, () Interfaz, con alias y estereotipo */
      if (/^(\[|\(|:|\(\))/.test(t)) {
        const d = parseDecl(t);
        const nm = parseName(d.name);
        if (nm.form && nm.code) {
          const kw = nm.form === '[' ? 'component' : nm.form === '(' ? 'usecase' : nm.form === ':' ? 'actor' : 'ball';
          const nd = element(kw, nm, d, n);
          if (d.open) stack.push({ id: nd.id });
          continue;
        }
      }
      b.warn(T.ignored(t.length > 70 ? t.slice(0, 70) + '…' : t), n);
    }
    if (note) finishNote(note);

    function addMember(nd, txt) {
      const info = classy.get(nd.id);
      if (!info) { nd._desc = (nd._desc ? nd._desc + ' · ' : '') + clean(txt); return; }
      if (info.kind === 'object' || info.kind === 'map') {
        txt = txt.trim(); if (!txt || SEP.test(txt)) return;
        const mm = /^(.+?)\s*(=>|=)\s*(.+)$/.exec(txt);
        info.rows.push(mm ? (mm[2] === '=>' ? `${clean(mm[1])} => ${clean(mm[3])}` : { name: clean(mm[1]), type: clean(mm[3]) }) : clean(txt));
        return;
      }
      const r = member(txt, info.kind); if (r) info.rows.push(...r);
    }
    function finishNote(nt) {
      const text = nt.txt.join('\n');
      if (nt.kind === 'of') b.note(text, nt.target, nt.color);
      else if (nt.kind === 'link') linkNote(text, nt.n);
      else floating(nt.code, text, nt.color);
    }
    function floating(code, text, color) {
      const nd = b.node(code, { label: clean(text) || ' ', kind: 'note', shape: 'note' }, /^\u0000/.test(code) ? 'nota' : null);
      nd._note = true; if (color) applyColor(nd, color);
      if (scope()) b.setParent(nd.id, scope());
    }
    function linkNote(text, line) {
      if (!lastEdge) { b.warn(T.ignored('note on link'), line); return; }
      lastEdge.summary = (lastEdge.summary ? lastEdge.summary + ' ' : '') + T.noteOf(clean(text).replace(/\n/g, ' '));
    }

    /* compartimentos y resúmenes de las cajas */
    for (const nd of b.nodes.values()) {
      const info = classy.get(nd.id);
      const kids = [...b.nodes.values()].some(x => x.parent === nd.id);
      if (kids) { nd.frame = nd._frame || 'solid'; if (nd.kind === 'package' || nd.kind === 'folder') nd.frame = 'package'; if (nd.kind === 'node') nd.frame = 'node'; }
      delete nd._frame; delete nd._labelled;
      if (!info) continue;
      nd.rows = info.rows;
      const at = info.rows.filter(r => typeof r === 'object' && r.section === 'attr').length, me = info.rows.filter(r => typeof r === 'object' && r.section === 'method').length;
      const head = info.sub ? (T.sub[info.sub] || T.kinds[nd.kind]) : T.kinds[nd.kind];
      const bits = info.kind === 'enum' ? [T.nValues(info.rows.length)] : info.kind === 'object' || info.kind === 'map' ? (info.rows.length ? [T.nSlots(info.rows.length)] : []) : [at ? T.nAttrs(at) : '', me ? T.nMethods(me) : ''].filter(Boolean);
      const st = [].concat(nd.stereotype || []).filter(x => !/^(interface|enumeration|abstract|annotation|struct|exception|entity|protocol|metaclass)$/i.test(x));
      nd._head = `${head}${st.length ? ' «' + st.join(', ') + '»' : ''}${bits.length ? ` ${T.with} ${bits.join(` ${T.and} `)}` : ''}`;
    }
    for (const nd of b.nodes.values()) if (!classy.has(nd.id) && nd.stereotype && !nd._head) nd._head = `${T.kinds[nd.kind] || T.kinds.other} «${[].concat(nd.stereotype).join(', ')}»`;
  }

  /* ================= estados ================= */
  const STATE_ST = { choice: ['choice', 'choice'], fork: ['fork', 'fork'], join: ['fork', 'fork'], end: ['end', 'end'], start: ['start', 'start'],
    history: ['history', 'history'], 'history*': ['history-deep', 'history'], entrypoint: ['junction', 'start'], exitpoint: ['flow-final', 'final'],
    inputpin: ['junction', 'start'], outputpin: ['junction', 'start'], expansioninput: ['junction', 'start'], expansionoutput: ['junction', 'start'],
    sdlreceive: ['signal-receive', 'signal'] };
  function parseState(P, b) {
    const T = b.T;
    b.direction = P.meta.direction || 'down'; b.freeDir = !P.meta.direction;
    b.layout = { cycles: 'order' };
    const stack = [];  /* { id, regions: [ids], comp } */
    let note = null, lastEdge = null;
    const scope = () => stack.length ? stack[stack.length - 1].id : null;
    const state = (code, props) => {
      const ex = b.find(code);
      const n = ex || b.node(code, props || {});
      if (ex && props) Object.assign(n, props);
      if (!n.kind) { n.kind = 'state'; n.shape = 'state'; }
      if (!ex && scope()) b.setParent(n.id, scope());
      return n;
    };
    const pseudo = (which, sc) => {
      sc = sc === undefined ? scope() : sc;
      const sh = which === 'H' ? 'history' : which === 'H*' ? 'history-deep' : which;
      const k = which === 'H' || which === 'H*' ? 'history' : which;
      const n = b.node(`\u0000${which}@${sc || ''}`, { label: which === 'start' ? T.kinds.start : which === 'end' ? T.kinds.end : T.kinds.history + (which === 'H*' ? ' (H*)' : ' (H)'), kind: k, shape: sh }, k === 'history' ? 'historia' : which);
      if (sc) b.setParent(n.id, sc);
      return n;
    };
    const endpoint = (raw, isTarget) => {
      raw = raw.trim(); let m;
      if (raw === '[*]') return pseudo(isTarget ? 'end' : 'start');
      if ((m = /^\[(H\*?)\]$/.exec(raw))) return pseudo(m[1]);
      if ((m = /^(.+?)\[(H\*?)\]$/.exec(raw))) { const c = state(unq(m[1])); return pseudo(m[2], c.id); }
      return state(unq(raw));
    };
    /* `evento [guarda] / acción` → resumen legible */
    const trSummary = lab => {
      const m = /^([^\[/]*?)\s*(?:\[([^\]]*)\])?\s*(?:\/\s*(.*))?$/.exec(lab || '');
      if (!m) return null;
      const out = [];
      if (m[1]) out.push(`${T.event}: ${m[1]}`); if (m[2]) out.push(`${T.guard}: ${m[2]}`); if (m[3]) out.push(`${T.action}: ${m[3]}`);
      return out.length ? out.join(' · ') + '.' : null;
    };
    const REF = '(\\[\\*\\]|\\[H\\*?\\]|"[^"]+"(?:\\[H\\*?\\])?|[\\w.$\\u00C0-\\uFFFF]+(?:\\[H\\*?\\])?)';
    const REF_RE = new RegExp('^' + REF);
    for (const { t, n } of P.lines) {
      let m;
      if (note) { if (/^end\s*note$/i.test(t)) { finishNote(); } else note.txt.push(t); continue; }
      if (t === '}') {
        const top = stack.pop();
        if (!top) b.warn(T.ignored(t), n);
        else if (top.comp) stack.pop();
        continue;
      }
      /* regiones concurrentes: el compuesto se parte en subcontenedores, cada uno con su [*] */
      if (/^(--+|\|\|+)$/.test(t)) {
        const top = stack[stack.length - 1];
        if (!top) { b.warn(T.ignored(t), n); continue; }
        const comp = top.comp ? stack[stack.length - 2] : top;
        if (!comp.regions) {
          const r1 = b.node(`\u0000region1@${comp.id}`, { label: T.region(1), kind: 'state', frame: 'dashed' }, comp.id + '-r1');
          b.setParent(r1.id, comp.id);
          for (const x of b.nodes.values()) if (x.parent === comp.id && x.id !== r1.id) x.parent = r1.id;
          comp.regions = [r1.id];
        }
        const k = comp.regions.length + 1;
        const r = b.node(`\u0000region${k}@${comp.id}`, { label: T.region(k), kind: 'state', frame: 'dashed' }, comp.id + '-r' + k);
        b.setParent(r.id, comp.id); comp.regions.push(r.id);
        if (top.comp) stack.pop();
        stack.push({ id: r.id, comp: true });
        continue;
      }
      if ((m = /^(?:note|hnote|rnote)\s+(left|right|top|bottom)\s+of\s+(.+?)(?:\s+(#\S+))?\s*(?::\s*(.*))?$/i.exec(t))) {
        const tg = state(unq(m[2]));
        if (m[4] != null) b.note(m[4], tg.id, m[3]); else note = { target: tg.id, color: m[3], txt: [] };
        continue;
      }
      if ((m = /^note\s+on\s+link\s*(?::\s*(.*))?$/i.exec(t))) { if (m[1] != null) linkNote(m[1], n); else note = { link: true, txt: [], n }; continue; }
      if ((m = /^note\s+"([^"]*)"\s+as\s+(\S+)$/i.exec(t))) { const nd = b.node(m[2], { label: clean(m[1]), kind: 'note', shape: 'note' }); nd._note = true; if (scope()) b.setParent(nd.id, scope()); continue; }
      if ((m = /^state\s+(.+)$/i.exec(t))) {
        const d = parseDecl(m[1], { desc: true });
        const nm = parseName(d.name);
        if (!nm.code) { b.warn(T.ignored(t), n); continue; }
        const nd = state(nm.code);
        if (nm.label !== nm.code) { nd.label = clean(nm.label); b.alias.set(nm.label, nd.id); }
        const sk = d.st.map(x => x.toLowerCase().replace(/\s+/g, '')).find(x => STATE_ST[x]);
        if (sk) { nd.shape = STATE_ST[sk][0]; nd.kind = STATE_ST[sk][1]; }
        const rest = d.st.filter(x => !STATE_ST[x.toLowerCase().replace(/\s+/g, '')]);
        if (rest.length) nd.stereotype = rest.length === 1 ? rest[0] : rest;
        if (d.color) applyColor(nd, d.color);
        if (d.desc) (nd._rows = nd._rows || []).push(clean(d.desc));
        if (d.open) stack.push({ id: nd.id });
        continue;
      }
      /* transiciones: A --> B : evento [guarda] / acción (con -up->, -[#red]->, ->, <-…) */
      const L = REF_RE.exec(t);
      if (L) {
        let i = L[0].length; while (t[i] === ' ') i++;
        const a = readArrow(t, i);
        const R = a && REF_RE.exec(t.slice(a.end).trimStart());
        if (a && R) {
          const after = t.slice(a.end).trimStart().slice(R[0].length).trim();
          if (!after || after[0] === ':') {
            const st = styleOf(a);
            if (st.hidden) continue;
            const back = a.lh === '<' && a.rh !== '>';
            const A = endpoint(back ? R[1] : L[1], false), C = endpoint(back ? L[1] : R[1], true);
            const lab = after ? clean(after.slice(1)) : null;
            const e = { kind: 'call', label: lab || null, summary: trSummary(lab) };
            if (st.line || a.dotted) e.line = st.line || 'dashed';
            const col = st.color && edgeColor(st.color); if (col) e.color = col;
            lastEdge = b.edge(A.id, C.id, e);
            continue;
          }
        }
      }
      /* A : actividad interna (entry / x, do / y…) */
      if ((m = /^("[^"]+"|[\w.$À-￿]+)\s*:\s*(.*)$/.exec(t))) { const nd = state(unq(m[1])); if (m[2].trim()) (nd._rows = nd._rows || []).push(clean(m[2])); continue; }
      if ((m = /^([\w.$À-￿]+)$/.exec(t))) { state(m[1]); continue; }
      b.warn(T.ignored(t), n);
    }
    if (note) finishNote();
    function finishNote() { const txt = note.txt.join('\n'); if (note.link) linkNote(txt, note.n); else b.note(txt, note.target, note.color); note = null; }
    function linkNote(text, line) { if (!lastEdge) { b.warn(T.ignored('note on link'), line); return; } lastEdge.summary = (lastEdge.summary ? lastEdge.summary + ' ' : '') + T.noteOf(clean(text).replace(/\n/g, ' ')); }
    for (const nd of b.nodes.values()) {
      const kids = [...b.nodes.values()].some(x => x.parent === nd.id);
      if (nd._rows) { if (kids) nd._desc = nd._rows.join(' · '); else { nd.rows = nd._rows; nd._desc = nd._rows.join(' · '); } delete nd._rows; }
      if (kids && nd.shape === 'state') delete nd.shape;
      /* un estado compuesto es un contenedor con las esquinas redondas de un estado (las regiones ya traen su marco) */
      if (kids && !nd.frame && nd.kind === 'state') nd.frame = 'rounded';
    }
  }

  /* ================= secuencia ================= */
  const PART_KW = /^(participant|actor|boundary|control|entity|database|collections|queue)\s+(.+)$/i;
  const PART = { participant: { kind: 'participant' }, actor: { kind: 'actor', shape: 'actor' }, boundary: { kind: 'boundary', shape: 'boundary' }, control: { kind: 'control', shape: 'control' },
    entity: { kind: 'entity', shape: 'entity' }, database: { kind: 'datastore', shape: 'datastore' }, collections: { kind: 'queue', shape: 'collections' }, queue: { kind: 'queue', shape: 'cylinder-h' } };
  const PNAME = '("[^"]+"|[\\w.$@\\u00C0-\\uFFFF]+|\\[|\\]|\\?)';
  const SEQ_ARROW = /^(o|x)?(<<|<|\/\/|\\\\|\/|\\)?(-(?:\[[^\]]*\])?-?)(>>|>|\/\/|\\\\|\/|\\)?(o|x)?/;
  const MSG_RE = new RegExp(`^&?\\s*${PNAME}\\s*([ox]?(?:<<|<|//|\\\\\\\\|/|\\\\)?-(?:\\[[^\\]]*\\])?-?(?:>>|>|//|\\\\\\\\|/|\\\\)?[ox]?)\\s*${PNAME}\\s*((?:--|\\+\\+|\\*\\*|!!)+)?\\s*(#\\S+)?\\s*(?::\\s*(.*))?$`);
  function parseSequence(P, b) {
    const T = b.T;
    const flow = { id: 'secuencia', title: T.titles.sequence, participants: [], messages: [] };
    const order = new Map(), sent = new Map(), recv = new Map();
    const blocks = []; let box = null, note = null, ref = null, lastMsg = null;
    const act = [];  /* pila de activaciones: { callee, caller } para `return` */
    const part = (raw, props) => {
      raw = unq(raw.trim());
      const n = b.find(raw) || b.node(raw, {});
      for (const k in props || {}) if (props[k] != null) n[k] = props[k];
      if (!n.kind) n.kind = 'participant';
      n.maxWidth = 300;
      if (!flow.participants.includes(n.id)) { flow.participants.push(n.id); if (box && !n.lane) n.lane = box.id; }
      return n;
    };
    let nMsg = 0, nRow = 0;
    const push = m => { m.id = m.from != null ? 'm' + (++nMsg) : 'r' + (++nRow); flow.messages.push(m); return m; };
    const BLK = /^(alt|opt|loop|par2?|break|critical|group)\b\s*(.*)$/i;
    for (const { t, n } of P.lines) {
      let m;
      if (note) { if (/^end\s*(note|hnote|rnote)$/i.test(t)) { push(Object.assign(note.row, { label: clean(note.txt.join('\n')) || ' ' })); note = null; } else note.txt.push(t); continue; }
      if (ref) { if (/^end\s*ref$/i.test(t)) { refRows(ref.over, ref.txt.join('\n')); ref = null; } else ref.txt.push(t); continue; }
      if ((m = /^create\s+(?:(participant|actor|boundary|control|entity|database|collections|queue)\s+)?(.+)$/i.exec(t))) {
        const nd = declare((m[1] || 'participant').toLowerCase(), m[2], n);
        if (nd) push({ kind: 'create', node: nd.id });
        continue;
      }
      if ((m = PART_KW.exec(t)) && !MSG_RE.test(t)) { declare(m[1].toLowerCase(), m[2], n); continue; }
      if ((m = /^box\b\s*(.*)$/i.exec(t))) {
        const d = parseDecl(m[1]);
        box = b.lane('\u0000box' + n, { label: clean(d.name) || ' ' });
        const c = d.color && colorSpec(d.color), hx = c && c.back && toHex(c.back);
        if (hx) box.color = { light: soften(hx), dark: blend(hx, '#0d1117', .72) };
        continue;
      }
      if (/^end\s*box$/i.test(t)) { box = null; continue; }
      if ((m = BLK.exec(t)) && !MSG_RE.test(t)) {
        const type = m[1].toLowerCase().replace(/2$/, '');
        let title = T.blocks[type], label = clean(m[2] || '');
        if (type === 'group' && m[2]) { const g = /^(.*?)\s*(?:\[(.*)\])?$/.exec(m[2]); title = clean(g[1]) || title; label = clean(g[2] || ''); }
        blocks.push(type);
        push({ kind: 'block', block: type, title, label });
        continue;
      }
      if ((m = /^else\b\s*(.*)$/i.exec(t))) { push({ kind: 'else', title: T.blocks.else, label: clean(m[1]) }); continue; }
      if (/^end$/i.test(t)) { if (!blocks.length) { b.warn(T.ignored(t), n); continue; } blocks.pop(); push({ kind: 'end' }); continue; }
      if ((m = /^==+\s*(.*?)\s*==+$/.exec(t))) { push({ kind: 'phase', label: clean(m[1]) || ' ' }); continue; }
      if (/^\.\.\..*\.\.\.$|^\.\.\.$|^\|\|\d*\|\|$|^\|\|\|$/.test(t)) continue;
      if ((m = /^ref\s+over\s+([^:]+?)\s*(?::\s*(.*))?$/i.exec(t))) {
        const over = m[1].split(',').map(x => part(x).id);
        if (m[2] != null) refRows(over, m[2]); else ref = { over, txt: [] };
        continue;
      }
      if ((m = /^(note|hnote|rnote)\s+(left|right|over|across)(?:\s+of)?\s*([^:#]*?)\s*(#\S+)?\s*(?::\s*(.*))?$/i.exec(t))) {
        const side = m[2].toLowerCase();
        let over;
        if (side === 'across') over = ['\u0000across'];
        else if (m[3]) over = m[3].split(',').map(x => part(x).id);
        /* tras un mensaje encontrado o perdido, el extremo que es participante */
        else over = lastMsg ? [(side === 'left' ? [lastMsg.from, lastMsg.to] : [lastMsg.to, lastMsg.from]).find(x => x[0] !== '\u0000')] : (flow.participants.length ? [flow.participants[0]] : null);
        if (!over) { b.warn(T.ignored(t), n); continue; }
        const row = { kind: 'note', side: side === 'across' ? 'over' : side, over };
        if (m[4]) { const c = edgeColor(m[4]); if (c) row.color = c; }
        if (m[5] != null) push(Object.assign(row, { label: clean(m[5]) || ' ' })); else note = { row, txt: [] };
        continue;
      }
      if ((m = /^(activate|deactivate|destroy)\s+("[^"]+"|\S+)(?:\s+#\S+)?$/i.exec(t))) {
        const k = m[1].toLowerCase(), nd = part(m[2]);
        push({ kind: k, node: nd.id });
        if (k === 'activate') act.push({ callee: nd.id, caller: lastMsg && lastMsg.to === nd.id ? lastMsg.from : null });
        if (k === 'deactivate') { for (let i = act.length - 1; i >= 0; i--) if (act[i].callee === nd.id) { act.splice(i, 1); break; } }
        continue;
      }
      if ((m = /^return\b\s*(.*)$/i.exec(t))) {
        const top = act.pop();
        if (!top || !top.caller) { b.warn(T.noReturn, n); continue; }
        const msg = { from: top.callee, to: top.caller, label: clean(m[1]) || '…', kind: top.callee === top.caller ? 'self' : 'return', deactivate: top.callee };
        lastMsg = push(msg);
        continue;
      }
      if (/^(autonumber|hide|show|skinparam|newpage|autoactivate|\|\|)/i.test(t)) { if (/^(newpage|autoactivate)/i.test(t)) b.warn(T.ignored(t), n); continue; }
      if ((m = MSG_RE.exec(t))) {
        const am = SEQ_ARROW.exec(m[2]);
        if (!am || (!am[2] && !am[4] && !am[1] && !am[5])) { b.warn(T.ignored(t), n); continue; }
        const dotted = /--/.test(am[3].replace(/\[[^\]]*\]/, ''));
        const bc = /\[([^\]]*)\]/.exec(am[3]);
        const back = !!am[2] && !am[4];
        const left = m[1], right = m[3];
        const src = back ? right : left, dst = back ? left : right;
        const end = (raw, side) => raw === '[' || raw === ']' || raw === '?' ? '\u0000' + (raw === '?' ? side : raw) : part(raw).id;
        const fromId = end(src, back ? ']' : '['), toId = end(dst, back ? '[' : ']');
        if (fromId[0] === '\u0000' && toId[0] === '\u0000') { b.warn(T.ignored(t), n); continue; }
        const headTok = back ? am[2] : am[4], headX = back ? am[1] : am[5], tailTok = back ? am[4] : am[2], tailX = back ? am[5] : am[1];
        const notes = [];
        /* `-\` y `-/`: media punta, la barba de arriba o la de abajo (escrita al revés, `/-` es la de arriba) */
        const half = (tok, rev) => (tok === '\\' || tok === '\\\\') !== rev ? 'half-top' : 'half-bottom';
        const mk = (tok, x, rev) => x === 'x' ? 'cross' : x === 'o' ? 'circle' : !tok ? 'line' : tok === '>' || tok === '<' ? null : /[\\/]/.test(tok) ? half(tok, rev) : 'open';
        const msg = { from: fromId, to: toId, label: clean(m[6] || '') || '…', kind: dotted ? 'return' : 'sync' };
        const h = mk(headTok, headX, back); if (h) msg.head = h;
        if (headX === 'x') notes.push(T.lostX);
        if (/^(>>|<<)$/.test(headTok || '')) notes.push(T.async);
        if (am[2] && am[4]) { msg.tail = mk(tailTok, tailX, !back) || 'arrow'; notes.push(T.bidir); }
        else if (tailX) msg.tail = tailX === 'x' ? 'cross' : 'circle';
        if (bc) { const c = edgeColor((/#\S+/.exec(bc[1]) || [])[0]); if (c) msg.color = c; }
        if (m[5]) { const c = edgeColor(m[5]); if (c) msg.color = c; }
        if (notes.length) msg.summary = notes.join(' ');
        const sc = m[4] || '';
        if (/\*\*/.test(sc) && toId[0] !== '\u0000') push({ kind: 'create', node: toId });
        if (/!!/.test(sc) && toId[0] !== '\u0000') push({ kind: 'destroy', node: toId });
        if (/--/.test(sc)) { msg.deactivate = fromId; for (let i = act.length - 1; i >= 0; i--) if (act[i].callee === fromId) { act.splice(i, 1); break; } }
        if (/\+\+/.test(sc)) { msg.activate = toId; act.push({ callee: toId, caller: fromId }); }
        lastMsg = push(msg);
        continue;
      }
      b.warn(T.ignored(t), n);
    }
    if (note) push(Object.assign(note.row, { label: clean(note.txt.join('\n')) || ' ' }));
    if (ref) refRows(ref.over, ref.txt.join('\n'));
    while (blocks.length) { blocks.pop(); push({ kind: 'end' }); }
    if (!flow.participants.length) throw new PlantUMLError('secuencia sin participantes');
    /* orden: `order N` manda; el resto, por aparición */
    const pos = new Map(flow.participants.map((id, i) => [id, i]));
    flow.participants.sort((a, c) => ((order.has(a) ? order.get(a) : 1e6 + pos.get(a)) - (order.has(c) ? order.get(c) : 1e6 + pos.get(c))));
    const first = flow.participants[0], last = flow.participants[flow.participants.length - 1];
    for (const msg of flow.messages) {
      /* `[->`, `?->`, `->]`: mensaje encontrado o perdido, desde (o hacia) un punto junto a la línea de vida;
         por defecto el encontrado llega por la izquierda y el perdido sale por la derecha. El círculo de
         `[o->` y `->o]` es ese mismo punto. */
      if (msg.from != null && msg.from[0] === '\u0000') {
        if (msg.from.slice(1) === ']') msg.side = 'right';
        msg.from = null; msg.found = true; if (msg.tail === 'circle') delete msg.tail;
        msg.summary = [T.found, msg.summary].filter(Boolean).join(' ');
      }
      if (msg.to != null && msg.to[0] === '\u0000') {
        if (msg.to.slice(1) === '[') msg.side = 'left';
        msg.to = null; msg.lost = true; if (msg.head === 'circle') delete msg.head;
        msg.summary = [T.lost, msg.summary].filter(Boolean).join(' ');
      }
      if (msg.from != null && msg.from === msg.to) msg.kind = 'self';
      if (msg.kind === 'note' && msg.over[0] === '\u0000across') msg.over = flow.participants.length > 1 ? [first, last] : [first];
      if (msg.activate && msg.activate[0] === '\u0000') delete msg.activate;
      if (msg.deactivate && msg.deactivate[0] === '\u0000') delete msg.deactivate;
    }
    if (!flow.messages.some(x => x.from != null || x.to != null)) throw new PlantUMLError('secuencia sin mensajes');
    for (const msg of flow.messages) { if (msg.from != null) sent.set(msg.from, (sent.get(msg.from) || 0) + 1); if (msg.to != null) recv.set(msg.to, (recv.get(msg.to) || 0) + 1); }
    for (const id of flow.participants) {
      const nd = b.nodes.get(id);
      const st = nd.stereotype ? ` «${[].concat(nd.stereotype).join(', ')}»` : '';
      nd.summary = `${T.kinds[nd.kind] || T.kinds.participant}${st}${nd._desc ? '. ' + nd._desc : ''}. ${cap(T.sends(sent.get(id) || 0))}, ${T.receives(recv.get(id) || 0)}.`;
    }
    if (P.meta.title) flow.title = P.meta.title;
    b.flows.push(flow); b.graphTab = false;

    function declare(kw, rest, line) {
      const d = parseDecl(rest);
      const nm = parseName(d.name);
      if (!nm.code) { b.warn(T.ignored(kw + ' ' + rest), line); return null; }
      const nd = part(nm.code, Object.assign({ kind: PART[kw].kind }, PART[kw].shape ? { shape: PART[kw].shape } : {}));
      if (!PART[kw].shape) delete nd.shape;
      if (nm.label !== nm.code) { nd.label = clean(nm.label); b.alias.set(nm.label, nd.id); }
      if (d.st.length) nd.stereotype = d.st.length === 1 ? d.st[0] : d.st;
      if (d.color) applyColor(nd, d.color);
      if (d.order != null) order.set(nd.id, d.order);
      return nd;
    }
    function refRows(over, text) {
      push({ kind: 'block', block: 'ref', title: T.blocks.ref, label: '' });
      push({ kind: 'note', side: 'over', over, label: clean(text) || ' ' });
      push({ kind: 'end' });
    }
  }

  /* ================= actividad (sintaxis nueva) ================= */
  function parseActivity(P, b) {
    const T = b.T;
    b.direction = 'down';
    b.layout = { cycles: 'order' };
    let frontier = [], pending = null, lane = null, note = null, lastNode = null, k = 0;
    const frames = [], parents = [];
    const awaiting = [];  /* bucles `repeat` que esperan su primera acción */
    const make = (props, slug) => {
      const nd = b.node('\u0000a' + (++k), props, slug || props.label);
      if (parents.length) b.setParent(nd.id, parents[parents.length - 1]);
      else if (lane) nd.lane = lane;
      return nd;
    };
    /* une lo que quedó abierto con la pieza nueva; la etiqueta de rama manda sobre la de `-> texto;` */
    const link = nd => {
      for (const f of frontier) {
        const e = { kind: 'call', label: f.label || (pending && pending.label) || null };
        if (pending && pending.line) e.line = pending.line;
        if (pending && pending.color) e.color = pending.color;
        b.edge(f.node, nd.id, e);
      }
      pending = null;
    };
    const step = (props, slug) => {
      const nd = make(props, slug);
      link(nd);
      frontier = [{ node: nd.id }];
      while (awaiting.length) awaiting.pop().head = nd.id;
      lastNode = nd;
      return nd;
    };
    const ACT_END = { ';': ['rounded', 'action'], '|': ['rect', 'action'], '<': ['signal-receive', 'signal'], '>': ['signal-send', 'signal'], '/': ['io', 'action'], ']': ['rect', 'action'], '}': ['rect', 'action'] };
    let buf = null;
    const action = (text, endc, color, line) => {
      const [shape, kind] = ACT_END[endc] || ACT_END[';'];
      const nd = step({ label: clean(text) || ' ', kind, shape });
      if (color) applyColor(nd, color);
      return nd;
    };
    const lines = P.lines;
    for (let li = 0; li < lines.length; li++) {
      const { t, n } = lines[li];
      let m;
      if (note) { if (/^end\s*note$/i.test(t)) { b.note(note.txt.join('\n'), note.target, note.color); note = null; } else note.txt.push(t); continue; }
      if (buf) {
        const mm = /^(.*)([;|<>\/\]}])$/.exec(t);
        if (mm) { buf.txt.push(mm[1]); action(buf.txt.join('\n'), mm[2], buf.color, buf.n); buf = null; } else buf.txt.push(t);
        continue;
      }
      if ((m = /^(#[^:\s]+)?:(.*)$/.exec(t)) && !/^:[^:;]+:$/.test(t)) {
        const mm = /^(.*)([;|<>\/\]}])$/.exec(m[2]);
        if (mm) action(mm[1], mm[2], m[1], n); else buf = { txt: [m[2]], color: m[1], n };
        continue;
      }
      if (/^start$/i.test(t)) { step({ label: T.kinds.start, kind: 'start', shape: 'start' }, 'inicio'); continue; }
      if (/^stop$/i.test(t)) { const nd = make({ label: T.kinds.end, kind: 'end', shape: 'end' }, 'fin'); link(nd); frontier = []; lastNode = nd; continue; }
      if (/^(end|kill)$/i.test(t)) { const nd = make({ label: T.kinds.final, kind: 'final', shape: 'flow-final' }, 'fin-flujo'); link(nd); frontier = []; lastNode = nd; continue; }
      if (/^detach$/i.test(t)) { frontier = []; pending = null; continue; }
      if ((m = /^-+(?:\[([^\]]*)\])?-*>\s*(.*?)\s*;?$/.exec(t))) {
        const st = styleOf({ style: m[1] || '' });
        pending = { label: clean(m[2]) || null, line: st.line || (/dashed|dotted/i.test(m[1] || '') ? 'dashed' : null), color: st.color ? edgeColor(st.color) : null };
        if (st.hidden) pending.hidden = true;
        continue;
      }
      /* calles: |Nombre| o |#color|Nombre| */
      if ((m = /^\|(?:(#[^|]+)\|)?([^|]+)\|$/.exec(t))) {
        const l = b.lane('\u0000lane:' + m[2].trim(), { label: clean(m[2]) });
        if (m[1]) { const c = colorSpec(m[1]), hx = c && c.back && toHex(c.back); if (hx) l.color = { light: hx, dark: blend(hx, '#0d1117', .72) }; }
        lane = l.id; continue;
      }
      if ((m = /^(?:partition|group|package|rectangle|card)\s+(.+?)\s*\{?$/i.exec(t))) {
        const d = parseDecl(m[1]); const nm = parseName(d.name);
        const g = make({ label: clean(nm.label) || ' ', kind: 'frame', frame: 'dashed' }, nm.code);
        if (d.color) applyColor(g, d.color);
        parents.push(g.id); continue;
      }
      if (t === '}' || /^end\s*(group|partition)$/i.test(t)) { if (parents.length) parents.pop(); else b.warn(T.ignored(t), n); continue; }
      /* if / elseif / else / endif */
      if ((m = /^if\s*\((.*?)\)\s*(?:(?:is|equals)\s*\((.*?)\)\s*)?then\s*(?:\((.*?)\))?$/i.exec(t))) {
        const d = step({ label: clean(m[1]) || '?', kind: 'decision', shape: 'decision' });
        frames.push({ type: 'if', dec: d.id, ends: [], elseSeen: false });
        frontier = [{ node: d.id, label: clean(m[3] || m[2] || '') || null }];
        continue;
      }
      if ((m = /^(?:\((.*?)\)\s*)?else\s*if\s*\((.*?)\)\s*(?:(?:is|equals)\s*\((.*?)\)\s*)?then\s*(?:\((.*?)\))?$/i.exec(t))) {
        const f = top('if', t, n); if (!f) continue;
        f.ends.push(...frontier);
        frontier = [{ node: f.dec, label: clean(m[1] || '') || null }];
        const d = step({ label: clean(m[2]) || '?', kind: 'decision', shape: 'decision' });
        f.dec = d.id;
        frontier = [{ node: d.id, label: clean(m[4] || m[3] || '') || null }];
        continue;
      }
      if ((m = /^else\s*(?:\((.*?)\))?$/i.exec(t))) {
        const f = top('if', t, n); if (!f) continue;
        f.ends.push(...frontier); f.elseSeen = true;
        frontier = [{ node: f.dec, label: clean(m[1] || '') || null }];
        continue;
      }
      if (/^end\s*if$/i.test(t)) {
        const f = top('if', t, n); if (!f) continue;
        frames.pop();
        f.ends.push(...frontier);
        if (!f.elseSeen) f.ends.push({ node: f.dec, label: null });
        frontier = f.ends;
        continue;
      }
      /* switch / case / endswitch */
      if ((m = /^switch\s*\((.*)\)$/i.exec(t))) { const d = step({ label: clean(m[1]) || '?', kind: 'decision', shape: 'decision' }); frames.push({ type: 'switch', dec: d.id, ends: [], started: false }); frontier = []; continue; }
      if ((m = /^case\s*\((.*)\)$/i.exec(t))) { const f = top('switch', t, n); if (!f) continue; if (f.started) f.ends.push(...frontier); f.started = true; frontier = [{ node: f.dec, label: clean(m[1]) || null }]; continue; }
      if (/^end\s*switch$/i.test(t)) { const f = top('switch', t, n); if (!f) continue; frames.pop(); f.ends.push(...frontier); frontier = f.ends; continue; }
      /* while (c) is (sí) … endwhile (no) */
      if ((m = /^while\s*\((.*?)\)\s*(?:is\s*\((.*?)\))?$/i.exec(t))) {
        const d = step({ label: clean(m[1]) || '?', kind: 'decision', shape: 'decision' });
        frames.push({ type: 'while', dec: d.id });
        frontier = [{ node: d.id, label: clean(m[2] || '') || null }];
        continue;
      }
      if ((m = /^end\s*while\s*(?:\((.*?)\))?$/i.exec(t))) {
        const f = top('while', t, n); if (!f) continue;
        frames.pop();
        link({ id: f.dec });
        frontier = [{ node: f.dec, label: clean(m[1] || '') || null }];
        continue;
      }
      /* repeat … repeat while (c) is (sí) not (no) */
      if ((m = /^repeat\s*(?::(.*?)([;|<>\/\]}]))?$/i.exec(t))) {
        const f = { type: 'repeat', head: null }; frames.push(f); awaiting.push(f);
        if (m[1] != null) action(m[1], m[2], null, n);
        continue;
      }
      if ((m = /^repeat\s*while\s*(?:\((.*?)\))?\s*(?:is\s*\((.*?)\))?\s*(?:not\s*\((.*?)\))?$/i.exec(t))) {
        const f = top('repeat', t, n); if (!f) continue;
        frames.pop();
        const ai = awaiting.indexOf(f); if (ai >= 0) awaiting.splice(ai, 1);
        const d = step({ label: clean(m[1] || '') || '?', kind: 'decision', shape: 'decision' });
        if (f.head) b.edge(d.id, f.head, { kind: 'call', label: clean(m[2] || '') || null }); else b.warn(T.noHead, n);
        frontier = [{ node: d.id, label: clean(m[3] || '') || null }];
        continue;
      }
      /* fork / split: una barra abre, otra cierra */
      if (/^(fork|split)$/i.test(t)) { const bar = step({ label: ' ', kind: 'fork', shape: 'fork' }, 'fork'); frames.push({ type: 'fork', bar: bar.id, ends: [] }); continue; }
      if (/^(fork|split)\s+again$/i.test(t)) { const f = top('fork', t, n); if (!f) continue; f.ends.push(...frontier); frontier = [{ node: f.bar }]; continue; }
      if (/^end\s*(fork|split|merge)\b.*$/i.test(t)) {
        const f = top('fork', t, n); if (!f) continue;
        frames.pop(); f.ends.push(...frontier); frontier = f.ends;
        step({ label: ' ', kind: 'fork', shape: 'fork' }, 'join');
        continue;
      }
      if ((m = /^(floating\s+)?note\s+(left|right)\s*(#\S+)?\s*(?::\s*(.*))?$/i.exec(t))) {
        const target = lastNode ? lastNode.id : null;
        if (m[4] != null) b.note(m[4], target, m[3]); else note = { target, color: m[3], txt: [] };
        continue;
      }
      b.warn(T.ignored(t), n);
    }
    if (buf) action(buf.txt.join('\n'), ';', buf.color, buf.n);
    if (note) b.note(note.txt.join('\n'), note.target, note.color);
    function top(type, t, n) { const f = frames[frames.length - 1]; if (!f || f.type !== type) { b.warn(T.ignored(t), n); return null; } return f; }
    if (!b.nodes.size) throw new PlantUMLError('actividad sin acciones');
    /* con calles, cada una es una franja y el flujo sigue bajando; el orden de las calles es el de su aparición */
    if (b.lanes.size) b.layout = Object.assign(b.layout, { lanes: 'strict' });
  }

  /* ---------- tipo de diagrama ---------- */
  const SEQ_ONLY = /^(participant|collections|activate|deactivate|autonumber|return\b|alt\b|loop\b|opt\b|par\b|break\b|critical\b|group\b|ref\s+over|note\s+over|note\s+across|box\b|==.*==$|\.\.\.|\|\|\|)/i;
  function classify(lines) {
    const L = lines.map(l => l.t);
    /* lo que va detrás de `: ` es texto libre (etiquetas): no cuenta para decidir el tipo */
    const H = L.map(t => t.replace(/\s:\s.*$/, ''));
    const count = re => L.filter(t => re.test(t)).length, countH = re => H.filter(t => re.test(t)).length;
    if (L.some(t => /^\(\*\)/.test(t) || /-->\s*\(\*\)/.test(t))) return { old: true };
    const act = count(/^(start|stop)$/i) + count(/^(#\S+)?:[^:]*[;|<>\/\]}]$/) + count(/^if\s*\(.*\)\s*then\b/i) + count(/^while\s*\(/i) + count(/^repeat\b/i) + count(/^(fork|split)( again)?$/i) + count(/^end\s*(if|while|fork)$/i);
    if (act) return { type: 'activity' };
    if (count(/\[\*\]/) || count(/^state\s/i)) return { type: 'state' };
    const msgs = count(MSG_RE), seq = count(SEQ_ONLY);
    const cls = count(/^(abstract\s+class|abstract|class|enum|annotation|struct|exception|protocol|metaclass)\b/i) + countH(/<\|--|--\|>|<\|\.\.|\.\.\|>|\*--|--\*|o--|--o\b|\{\s*$/);
    const obj = count(/^(object|map)\s/i);
    const uc = count(/^usecase\b/i) + countH(/(^|\s)\([^()]+\)(\s|$)/) + countH(/(^|\s):[^:\s][^:]*:(\s|$)/);
    const ifc = count(/^interface\b/i), ent = count(/^entity\b/i);
    const comp = count(/^component\b/i) + countH(/\[[^\]]+\]/) + count(/^\(\)/) + count(/^(port|portin|portout)\b/i) + (cls ? 0 : ifc);
    const dep = count(/^(node|artifact|cloud|storage|file|stack|frame|folder|agent|card)\b/i);
    /* actor, database, queue… también declaran participantes: con mensajes y sin nada propio de otro tipo, es una secuencia */
    if ((seq || msgs) && !cls && !obj && !uc && !comp && !dep) return { type: 'sequence' };
    if (seq > 0 && msgs > 0 && seq + msgs > cls + obj + uc + comp + dep) return { type: 'sequence' };
    const store = count(/^(database|queue)\b/i);
    const scores = [['class', cls + (comp ? 0 : ifc) + (dep || uc ? 0 : ent)], ['object', obj], ['usecase', uc], ['component', comp], ['deployment', dep + (dep ? store : 0)]];
    const best = scores.reduce((a, c) => c[1] > a[1] ? c : a, ['class', 0]);
    if (best[1] === 0) return msgs ? { type: 'sequence' } : { type: count(/^(actor|package|rectangle)\b/i) ? 'usecase' : 'class' };
    if (best[0] === 'component' && dep >= comp) return { type: 'deployment' };
    return { type: best[0] };
  }
  function detect(text) {
    let P; try { P = prep(text); } catch (_) { return null; }
    if (!P.lines.length) return null;
    const c = classify(P.lines);
    return c.old ? null : c.type;
  }

  /* efectos que se encienden por defecto: en una máquina de estados o una actividad, «▶ Flujo» la recorre */
  const FX_BY_TYPE = { state: { play: true }, activity: { play: true } };
  function fromPlantUML(text, opts) {
    opts = opts || {};
    const lang = opts.lang === 'en' ? 'en' : 'es';
    const T = STR[lang];
    const P = prep(text, T);
    if (!P.lines.length) throw new PlantUMLError(T.empty);
    const c = classify(P.lines);
    if (c.old) throw new PlantUMLError(T.oldActivity);
    const type = c.type;
    const b = new Builder(lang);
    P.meta.warns.forEach(([k, t, n]) => b.warn(T[k](t), n));
    if (type === 'sequence') parseSequence(P, b);
    else if (type === 'state') parseState(P, b);
    else if (type === 'activity') parseActivity(P, b);
    else parseElements(P, b, type);
    if (!b.nodes.size) throw new PlantUMLError(`${type}: no hay ninguna pieza que dibujar`);
    const spec = b.finish(type, P.meta);
    if (opts.title) spec.title = opts.title;
    if (opts.fx === false || opts.fx === 'off') spec.fx = false;
    else {
      const fx = Object.assign({}, FX_BY_TYPE[type] || {}, P.meta.sketch ? { sketch: true } : {});
      if (typeof opts.fx === 'string') fx.preset = opts.fx; else if (opts.fx && typeof opts.fx === 'object') Object.assign(fx, opts.fx);
      if (Object.keys(fx).length) spec.fx = fx;
    }
    return { spec, type, warnings: b.warnings };
  }

  function mountPlantUML(host, text, opts) {
    const r = fromPlantUML(text, opts);
    if (r.warnings.length && global.console) console.warn('GraphX · PlantUML:\n  ' + r.warnings.join('\n  '));
    return global.GraphX.mount(host, r.spec, opts || {});
  }

  /* Sustituye los bloques de PlantUML de una página por diagramas de GraphX, como replaceMermaid. Un
     bloque que no se puede convertir se queda como estaba (y el motivo va a la consola). */
  function replacePlantUML(root, opts) {
    opts = opts || {};
    const out = [];
    (root || document).querySelectorAll('pre.plantuml, div.plantuml, code.language-plantuml, code.language-puml').forEach(el => {
      const target = el.tagName === 'CODE' && el.parentElement && el.parentElement.tagName === 'PRE' ? el.parentElement : el;
      if (target._gxPlantUML || !target.parentNode) return;
      const text = el.textContent;
      let r; try { r = fromPlantUML(text, opts); } catch (e) { if (global.console) console.warn('GraphX · PlantUML: ' + e.message); return; }
      if (r.warnings.length && global.console) console.warn('GraphX · PlantUML:\n  ' + r.warnings.join('\n  '));
      const host = document.createElement('div');
      host.className = 'gx-host'; host.setAttribute('data-gx', '');
      target.replaceWith(host); host._gxPlantUML = text;
      host._gx = global.GraphX.mount(host, r.spec, { height: opts.height || null, lang: opts.lang });
      out.push(host._gx);
    });
    return out;
  }

  global.GraphX = Object.assign(global.GraphX || {}, { fromPlantUML, mountPlantUML, replacePlantUML, PlantUMLError, plantuml: { types: TYPES.slice(), detect } });
})(typeof window !== 'undefined' ? window : globalThis);
