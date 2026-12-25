/* GraphX — motor de diagramas navegables para artifacts.
 *
 * Entrada: un único JSON (ver schema.md). Salida: un diagrama con jerarquía plegable
 * por niveles, conexiones que suben al contenedor visible cuando sus extremos están
 * plegados, tooltips, panel de detalle, búsqueda, trazado de dependencias, vista de
 * secuencia por flujo y recorrido guiado con modo presentación.
 *
 * Depende de ELK (window.ELK, elk.bundled.js) para el layout. Todo lo demás es propio.
 * API: GraphX.mount(host, spec, opts) → instancia.                                   */
(function (global) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const DUR = 460;
  const DELTA_RANK = { added: 3, removed: 3, modified: 2, unchanged: 0 };
  const DASHED_KINDS = { event: 1, queue: 1, async: 1 };
  /* Relaciones de UML. `rel` en una arista pone las puntas y el trazo de esa relación; lo que la arista
     declare a mano (`head`, `tail`, `line`) manda. En una agregación, una composición o una contención,
     `from` es el todo: el rombo (o el aspa) va en su extremo. */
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
  /* el trazo de una arista: el que declara (`line`) o el de su tipo */
  const lineOf = e => (e.line === 'dashed' || e.line === 'dotted' || e.line === 'solid' ? e.line : DASHED_KINDS[e.kind] ? 'dashed' : 'solid');
  /* Packs de dominio: `pack` trae los tipos de pieza y de arista de un dominio (un proceso, un sistema con
     existencias y flujos…). Es un objeto o, si está cargado graphx-packs.js, un nombre. `withPack` devuelve el
     mismo spec si no hay pack y, si lo hay, una copia con el pack resuelto y con lo que el tipo de cada arista
     da por defecto (trazo, signo, retraso). Aplicarlo dos veces da lo mismo. */
  const CATS = { actor: ['user', 'actor', 'actor'], unit: ['folder', 'unidad', 'unit'], resource: ['datastore', 'recurso', 'resource'], activity: ['function', 'actividad', 'activity'],
    artifact: ['doc', 'documento', 'artifact'], concept: ['other', 'concepto', 'concept'], event: ['bell', 'evento', 'event'], state: ['gauge', 'estado', 'state'] };
  const catOf = k => (Object.prototype.hasOwnProperty.call(CATS, k) ? CATS[k] : null);
  const say = (v, lang) => (v && typeof v === 'object' ? v[lang] || v.en || v.es || '' : v || '');
  function withPack(spec) {
    let p = spec && spec.pack; if (!p) return spec;
    const LIB = global.GraphX && global.GraphX.packs;
    if (LIB && (typeof p === 'string' ? LIB.has(p) : p.extends)) try { p = LIB.resolve(p); } catch (err) { if (global.console) console.warn('[GraphX] ' + err.message); }
    if (typeof p !== 'object') return spec;
    const def = p.edgeKinds || {};
    return Object.assign({}, spec, { pack: p, icons: p.icons ? Object.assign({}, p.icons, spec.icons) : spec.icons, edges: (spec.edges || []).map(e => {
      const d = def[e.kind]; if (!d) return e;
      const o = Object.assign({}, e);
      if (o.line == null) o.line = o.style || (o.rel == null ? d.style : null);
      if (o.polarity === undefined) o.polarity = d.polarity;
      if (o.delay === undefined) o.delay = d.delay;
      return o;
    }) });
  }
  /* estereotipo de UML entre comillas angulares: "interface" o ["entity", "root"] → «entity, root» */
  const guil = o => { const a = [].concat(o && o.stereotype != null ? o.stereotype : []).map(x => String(x).replace(/^[«<\s]+|[»>\s]+$/g, '')).filter(Boolean); return a.length ? '«' + a.join(', ') + '»' : ''; };
  /* filas de una secuencia que no son mensajes: marcos, notas, activaciones y fases */
  const SEQ_META = { phase: 1, block: 1, else: 1, end: 1, note: 1, activate: 1, deactivate: 1, create: 1, destroy: 1 };

  const STR = {
    es: {
      graph: 'Grafo', depth: 'Profundidad', level: 'Nivel', expandAll: 'Expandir todo', collapseAll: 'Plegar todo',
      search: 'Buscar pieza…', onlyChanges: 'Solo cambios', legend: 'Leyenda', minimap: 'Minimapa', fit: 'Ajustar', present: 'Presentar',
      miniPin: 'Dejar el minimapa fijo', miniUnpin: 'Plegar el minimapa al borde', egoList: 'Ver la lista', inputs: 'entradas', outputs: 'salidas',
      exitPresent: 'Salir', tour: 'Recorrido guiado', step: 'Paso', of: 'de', prev: 'Anterior', next: 'Siguiente',
      close: 'Cerrar', expand: 'Expandir', collapse: 'Plegar', center: 'Centrar', upstream: 'De qué depende',
      downstream: 'Qué depende de esto', clearTrace: 'Quitar trazado', outgoing: 'Salidas', incoming: 'Entradas',
      children: 'Contiene', files: 'Ficheros', stepsHere: 'Pasos que lo explican', notes: 'A tener en cuenta',
      data: 'Qué viaja', sources: 'Fuentes', confidence: 'Confianza', trigger: 'Qué lo dispara', from: 'Desde', to: 'Hacia', connections: 'conexiones',
      viaChildren: 'a través de piezas plegadas', clickHint: 'Clic para el detalle', dblHint: 'doble clic para centrar', expHint: '+N para abrir',
      more: { up: '↑ {n} más', down: '↓ {n} más', left: '← {n} más', right: '{n} más →' }, moreAria: { up: 'Ver {n} piezas más arriba', down: 'Ver {n} piezas más abajo', left: 'Ver {n} piezas más a la izquierda', right: 'Ver {n} piezas más a la derecha' },
      zoomHint: 'Pulsa en el diagrama o usa ⌘/Ctrl + rueda para hacer zoom', play: 'Reproducir', pause: 'Pausa',
      stop: 'Detener', upShort: 'Depende de', downShort: 'Dependientes', inTour: 'En el recorrido', inTourOf: 'En «{t}»', tours: 'Recorridos guiados', pickTour: 'Elige una pregunta', switchTour: 'Cambiar de recorrido', easy: 'Fácil', easyLong: 'Explicado fácil, sin tecnicismos',
      seeInGraph: 'Ver en el grafo', layouting: 'Recolocando…', noMatch: 'Sin resultados', items: 'piezas', item: 'pieza',
      delta: { added: 'nuevo', modified: 'modificado', removed: 'eliminado', unchanged: 'sin cambios' },
      deltaShort: { added: 'NUEVO', modified: 'MOD', removed: 'ELIM', unchanged: '' },
      edgeKinds: { sync: 'llamada', async: 'asíncrono / evento', hero: 'la conexión que importa', animated: 'flujo principal', agg: 'conexiones agrupadas' },
      rel: { generalization: 'herencia', realization: 'realización (implementa)', association: 'asociación', navigable: 'asociación dirigida', aggregation: 'agregación', composition: 'composición',
        dependency: 'dependencia', usage: 'uso', include: 'incluye', extend: 'extiende', import: 'importa', provides: 'interfaz ofrecida', requires: 'interfaz requerida', containment: 'contención' },
      kbd: '← → pasos · Esc salir · + − zoom · 0 ajustar · m minimapa', lane: 'Carril', diffOpen: 'Ver diff', frames: 'Marcos',
      bandAdd: 'nuevas', bandMod: 'modificadas', orient: 'Orientación', explore: 'Explorar', exitExplore: 'Cerrar',
      touchHint: 'Dos dedos para mover y ampliar el diagrama', changedFiles: 'Ficheros cambiados', allChanges: 'Todos los cambios en GitHub',
      links: 'Enlaces', related: 'Relacionado en este diagrama', linkKinds: { jira: 'Jira', pr: 'PR', notion: 'Notion', artifact: 'Artefacto', doc: 'Documento', url: 'Enlace', node: 'Pieza' },
      filesBtn: 'Ficheros', inNodes: 'en', unchangedFiles: 'Ficheros de contexto (sin cambios)', filesOf: 'ficheros', fileOf: 'fichero', openDiff: 'Abrir diff',
      treeHint: 'Clic para abrir o plegar · doble clic para el panel', leafHint: 'Clic para ver el detalle · doble clic para el panel',
      showDetail: 'Ver el detalle', hideDetail: 'Ocultar el detalle', filter: 'Filtro', clearFilter: 'Quitar el filtro', matches: 'coincidencias',
      treeOrient: 'Árbol: sangrado o columnas', treeKbd: '↑ ↓ moverse · → abrir · ← plegar · espacio detalle · intro panel',
      tools: 'Herramientas del diagrama', view: 'Vista', find: 'Buscar', detail: 'Nivel de detalle', show: 'Mostrar', arrange: 'Disposición', look: 'Aspecto', analyze: 'Analizar',
      full: 'Pantalla completa', exitFull: 'Salir de pantalla completa', enlarge: 'Ampliar', shrink: 'Reducir', exitTour: 'Salir', start: 'Empezar', finish: 'Terminar',
      zoom: 'Zoom', zoomIn: 'Acercar', zoomOut: 'Alejar', zoom100: 'Ver al 100 %', fitAll: 'Ver el diagrama entero', horizontal: 'Horizontal', vertical: 'Vertical',
      d_flow: 'Sigue las conexiones desde el origen', d_teams: 'Filtra o colorea por responsable', d_files: 'Lo que cambia, con su diff', d_matrix: 'Quién se conecta con quién, en una tabla', d_insight: 'Alcance, rutas y ciclos desde una pieza',
      help: 'Atajos y gestos', diagram: 'diagrama', sheet: 'Cambiar el alto del panel', panel: 'Detalle', error: 'No se ha podido dibujar el diagrama', retry: 'Reintentar', empty: 'Este diagrama no tiene piezas',
      coach: 'Arrastra para mover, {mod} + rueda para acercar y clic en una pieza para ver su detalle', gotIt: 'Entendido', steps: 'pasos', stepOne: 'paso', message: 'Mensaje',
      found: n => `${n} ${n === 1 ? 'resultado' : 'resultados'}`,
      keys: [['/', 'Buscar una pieza'], ['Tab', 'Entrar en el diagrama'], ['← ↑ ↓ →', 'Ir a la pieza de al lado, o mover el lienzo'], ['Intro', 'Abrir el detalle de la pieza'], ['E', 'Abrir o plegar la pieza'], ['+ −', 'Acercar y alejar'], ['0', 'Ver el diagrama entero'], ['1', 'Ver al 100 %'], ['L', 'Leyenda'], ['M', 'Minimapa'], ['V', 'Menú Vista'], ['F', 'Pantalla completa'], ['P', 'Presentar el recorrido'], ['T', 'Elegir o cambiar de recorrido'], ['← →', 'Paso anterior y siguiente, en el recorrido'], ['Esc', 'Cerrar o salir'], ['?', 'Esta ayuda']],
      mouse: [['Arrastrar', 'Mover el diagrama'], ['{mod} + rueda', 'Acercar y alejar'], ['Clic', 'Ver el detalle'], ['Doble clic', 'Centrar la pieza']],
      touch: [['Un dedo', 'De lado, mover el diagrama; arriba y abajo, la página'], ['Dos dedos', 'Mover y ampliar'], ['Toque', 'Ver el detalle'], ['Ampliar', 'El diagrama a pantalla completa']],
      hKeys: 'Teclado', hMouse: 'Ratón', hTouch: 'Pantalla táctil'
    },
    en: {
      graph: 'Graph', depth: 'Depth', level: 'Level', expandAll: 'Expand all', collapseAll: 'Collapse all',
      search: 'Search…', onlyChanges: 'Changes only', legend: 'Legend', minimap: 'Minimap', fit: 'Fit', present: 'Present',
      miniPin: 'Pin the minimap', miniUnpin: 'Fold the minimap to the edge', egoList: 'Show the list', inputs: 'inputs', outputs: 'outputs',
      exitPresent: 'Exit', tour: 'Guided tour', step: 'Step', of: 'of', prev: 'Previous', next: 'Next',
      close: 'Close', expand: 'Expand', collapse: 'Collapse', center: 'Center', upstream: 'What it depends on',
      downstream: 'What depends on it', clearTrace: 'Clear trace', outgoing: 'Outgoing', incoming: 'Incoming',
      children: 'Contains', files: 'Files', stepsHere: 'Steps that explain it', notes: 'Worth knowing',
      data: 'Data', sources: 'Sources', confidence: 'Confidence', trigger: 'Triggered by', from: 'From', to: 'To', connections: 'connections',
      viaChildren: 'through collapsed parts', clickHint: 'Click for details', dblHint: 'double-click to center', expHint: '+N to open',
      more: { up: '↑ {n} more', down: '↓ {n} more', left: '← {n} more', right: '{n} more →' }, moreAria: { up: 'Show {n} more elements above', down: 'Show {n} more elements below', left: 'Show {n} more elements to the left', right: 'Show {n} more elements to the right' },
      zoomHint: 'Click the diagram or use ⌘/Ctrl + wheel to zoom', play: 'Play', pause: 'Pause',
      stop: 'Stop', upShort: 'Depends on', downShort: 'Dependents', inTour: 'In the tour', inTourOf: 'In “{t}”', tours: 'Guided tours', pickTour: 'Pick a question', switchTour: 'Change tour', easy: 'ELI5', easyLong: 'Explained simply, without jargon',
      seeInGraph: 'Show in graph', layouting: 'Laying out…', noMatch: 'No matches', items: 'parts', item: 'part',
      delta: { added: 'new', modified: 'modified', removed: 'removed', unchanged: 'unchanged' },
      deltaShort: { added: 'NEW', modified: 'MOD', removed: 'DEL', unchanged: '' },
      edgeKinds: { sync: 'call', async: 'async / event', hero: 'the connection that matters', animated: 'main flow', agg: 'grouped connections' },
      rel: { generalization: 'generalization (inherits)', realization: 'realization (implements)', association: 'association', navigable: 'directed association', aggregation: 'aggregation', composition: 'composition',
        dependency: 'dependency', usage: 'usage', include: 'include', extend: 'extend', import: 'import', provides: 'provided interface', requires: 'required interface', containment: 'containment' },
      kbd: '← → steps · Esc exit · + − zoom · 0 fit · m minimap', lane: 'Lane', diffOpen: 'Open diff', frames: 'Frames',
      bandAdd: 'new', bandMod: 'modified', orient: 'Orientation', explore: 'Explore', exitExplore: 'Close',
      touchHint: 'Two fingers to move and zoom the diagram', changedFiles: 'Changed files', allChanges: 'All changes on GitHub',
      links: 'Links', related: 'Related in this diagram', linkKinds: { jira: 'Jira', pr: 'PR', notion: 'Notion', artifact: 'Artifact', doc: 'Doc', url: 'Link', node: 'Part' },
      filesBtn: 'Files', inNodes: 'in', unchangedFiles: 'Context files (unchanged)', filesOf: 'files', fileOf: 'file', openDiff: 'Open diff',
      treeHint: 'Click to open or fold · double-click for the panel', leafHint: 'Click for details · double-click for the panel',
      showDetail: 'Show details', hideDetail: 'Hide details', filter: 'Filter', clearFilter: 'Clear filter', matches: 'matches',
      treeOrient: 'Tree: indented or columns', treeKbd: '↑ ↓ move · → open · ← fold · space details · enter panel',
      tools: 'Diagram tools', view: 'View', find: 'Search', detail: 'Level of detail', show: 'Show', arrange: 'Layout', look: 'Look', analyze: 'Analyze',
      full: 'Full screen', exitFull: 'Exit full screen', enlarge: 'Enlarge', shrink: 'Reduce', exitTour: 'Exit', start: 'Start', finish: 'Finish',
      zoom: 'Zoom', zoomIn: 'Zoom in', zoomOut: 'Zoom out', zoom100: 'Show at 100%', fitAll: 'Show the whole diagram', horizontal: 'Horizontal', vertical: 'Vertical',
      d_flow: 'Follows the connections from the source', d_teams: 'Filter or color by owner', d_files: 'What changes, with its diff', d_matrix: 'Who connects to whom, as a table', d_insight: 'Reach, paths and cycles from one part',
      help: 'Shortcuts and gestures', diagram: 'diagram', sheet: 'Resize the panel', panel: 'Details', error: 'The diagram could not be drawn', retry: 'Try again', empty: 'This diagram has no parts',
      coach: 'Drag to move, {mod} + wheel to zoom and click a part to see its details', gotIt: 'Got it', steps: 'steps', stepOne: 'step', message: 'Message',
      found: n => `${n} ${n === 1 ? 'result' : 'results'}`,
      keys: [['/', 'Search for a part'], ['Tab', 'Enter the diagram'], ['← ↑ ↓ →', 'Go to the next part, or move the canvas'], ['Enter', 'Open the details of the part'], ['E', 'Open or fold the part'], ['+ −', 'Zoom in and out'], ['0', 'Show the whole diagram'], ['1', 'Show at 100%'], ['L', 'Legend'], ['M', 'Minimap'], ['V', 'View menu'], ['F', 'Full screen'], ['P', 'Present the tour'], ['T', 'Pick or change the tour'], ['← →', 'Previous and next step, in the tour'], ['Esc', 'Close or exit'], ['?', 'This help']],
      mouse: [['Drag', 'Move the diagram'], ['{mod} + wheel', 'Zoom in and out'], ['Click', 'See the details'], ['Double-click', 'Center the part']],
      touch: [['One finger', 'Sideways moves the diagram; up and down, the page'], ['Two fingers', 'Move and zoom'], ['Tap', 'See the details'], ['Enlarge', 'The diagram in full screen']],
      hKeys: 'Keyboard', hMouse: 'Mouse', hTouch: 'Touch screen'
    }
  };

  /* Iconos de 16×16, trazo. Uno por `kind`; los desconocidos caen en `other`. */
  const ICON = {
    service: 'M3 3h10v4H3zM3 9h10v4H3zM5.5 5h.01M5.5 11h.01',
    app: 'M2.5 3.5h11v9h-11zM2.5 6h11',
    module: 'M8 2l5.5 3v6L8 14l-5.5-3V5zM8 8l5.5-3M8 8v6M8 8L2.5 5',
    function: 'M10.5 2.5c-2 0-2.5 1-2.5 3v5c0 2-.5 3-2.5 3M5 7h5',
    route: 'M2.5 8h8M8 4.5L11.5 8 8 11.5M13.5 3v10',
    job: 'M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM8 5v3l2 1.5',
    queue: 'M2.5 4.5h11M2.5 8h11M2.5 11.5h11M11 2.5l2.5 2-2.5 2',
    datastore: 'M3 4c0-1.1 2.2-2 5-2s5 .9 5 2-2.2 2-5 2-5-.9-5-2zM3 4v8c0 1.1 2.2 2 5 2s5-.9 5-2V4M3 8c0 1.1 2.2 2 5 2s5-.9 5-2',
    cache: 'M9 2L4 9h4l-1 5 5-7H8z',
    external: 'M6 3H3v10h10v-3M9 2.5h4.5V7M13.5 2.5L7 9',
    ui: 'M2.5 3h11v8h-11zM6 14h4M8 11v3',
    config: 'M3 4.5h6M11 4.5h2M3 11.5h2M7 11.5h6M9 3v3M5 10v3',
    test: 'M6 2.5v4L2.8 12a1 1 0 0 0 .9 1.5h8.6a1 1 0 0 0 .9-1.5L10 6.5v-4M5 2.5h6',
    package: 'M2.5 6.5h11v7h-11zM2.5 6.5L4 3h8l1.5 3.5M8 3v3.5M6.5 9h3',
    lane: 'M2.5 4h11M2.5 8h11M2.5 12h11',
    method: 'M5 4L2 8l3 4M11 4l3 4-3 4',
    class: 'M3 3h10v10H3zM3 6.5h10M6 3v10',
    /* UML: componente, interfaz, estado, caso de uso, artefacto, nodo de despliegue, enumeración, actor */
    component: 'M5 2.5h8.5v11H5zM2.5 5h5v2h-5zM2.5 9h5v2h-5z',
    interface: 'M8 3a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM8 10v3.5',
    state: 'M5 3.5h6A2.5 2.5 0 0 1 13.5 6v4A2.5 2.5 0 0 1 11 12.5H5A2.5 2.5 0 0 1 2.5 10V6A2.5 2.5 0 0 1 5 3.5zM2.5 7h11',
    usecase: 'M8 4c3.3 0 6 1.8 6 4s-2.7 4-6 4-6-1.8-6-4 2.7-4 6-4z',
    artifact: 'M4 2.5h5.5L12.5 5.5v8H4zM9.5 2.5v3h3M6 8.5h4.5M6 11h4.5',
    node: 'M2.5 5.5h8.5v8H2.5zM2.5 5.5l2.5-3h8.5l-2.5 3M13.5 2.5v8l-2.5 3',
    enum: 'M3 3h10v10H3zM3 6.5h10M5.5 9h.01M5.5 11h.01M7.5 9h3.5M7.5 11h3.5',
    actor: 'M8 2.2a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8zM8 6v4.5M4.5 7.5h7M8 10.5l-2.8 3.3M8 10.5l2.8 3.3',
    file: 'M4 2h5l3 3v9H4zM9 2v3h3',
    folder: 'M2 4.5a1 1 0 0 1 1-1h3.2l1.5 1.5H13a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1zM2 7h12',
    other: 'M8 3a5 5 0 1 0 0 10A5 5 0 0 0 8 3z',
    /* tipos habituales en un mapa de software (1.9) */
    user: 'M8 2.5a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5zM3 13.5c.6-2.6 2.6-4 5-4s4.4 1.4 5 4',
    mobile: 'M5 1.5h6a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1zM7 12.2h2',
    cloud: 'M4.6 12.5a3 3 0 0 1-.4-6 4 4 0 0 1 7.6-.9 3.2 3.2 0 0 1 .6 6.9z',
    lock: 'M4 7.5h8v6H4zM5.5 7.5V5.5a2.5 2.5 0 0 1 5 0v2M8 10v1.5',
    key: 'M5 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM7.2 8.2l6.3 6.3M11 12l1.5-1.5M12.8 13.8L14 12.6',
    shield: 'M8 1.8l5 1.9v4c0 3.1-2.1 5.4-5 6.5-2.9-1.1-5-3.4-5-6.5v-4zM5.8 8l1.6 1.6 3.1-3.1',
    card: 'M2 4h12v8H2zM2 6.5h12M4 10h3',
    cart: 'M1.5 2.5h2l1.6 7.5h7l1.4-5.5H4.3M6 13a.8.8 0 1 0 0 .01M11.5 13a.8.8 0 1 0 0 .01',
    search: 'M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM10.3 10.3L14 14',
    mail: 'M2 3.5h12v9H2zM2 4l6 5 6-5',
    bell: 'M4 11V7.5a4 4 0 0 1 8 0V11l1 1.5H3zM6.5 14h3',
    cpu: 'M4.5 4.5h7v7h-7zM6.5 6.5h3v3h-3zM6 2v2.5M10 2v2.5M6 11.5V14M10 11.5V14M2 6h2.5M2 10h2.5M11.5 6H14M11.5 10H14',
    bug: 'M5.5 6a2.5 2.5 0 0 1 5 0v4.5a2.5 2.5 0 0 1-5 0zM5.5 8.5h-3M13.5 8.5h-3M3 5l2.5 1.5M13 5l-2.5 1.5M3 12.5l2.5-1.5M13 12.5l-2.5-1.5M6.5 3.6L5.5 2M9.5 3.6l1-1.6',
    branch: 'M5 4v8M5 13.5a1.5 1.5 0 1 0 0-.01M5 2.5a1.5 1.5 0 1 0 0 .01M11 5.5a1.5 1.5 0 1 0 0-.01M11 7c0 2.6-6 2.2-6 4.5',
    chart: 'M2.5 13.5h11M4 11V8.5M7 11V5.5M10 11V7.5M13 11V3.5',
    gauge: 'M2.5 11a5.5 5.5 0 1 1 11 0M8 11l2.6-3.4M8 11a.6.6 0 1 0 0 .01',
    link: 'M6.5 9.5l3-3M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1',
    jira: 'M8 2l6 6-6 6-6-6zM8 5.5L10.5 8 8 10.5 5.5 8z',
    pr: 'M4.5 3.5v9M4.5 3.5a1.5 1.5 0 1 0 0-.01M11.5 12.5a1.5 1.5 0 1 0 0 .01M11.5 11V6.5c0-1-.5-1.5-1.5-1.5H7.5M9 3.5L7.5 5 9 6.5',
    notion: 'M3.5 3h7l2 2v8h-9zM6 6v5M6 6l4 5M10 6v5',
    doc: 'M4 2h5l3 3v9H4zM6 8h4M6 10.5h4',
    url: 'M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM2.5 8h11M8 2.5c1.6 1.6 2.3 3.5 2.3 5.5S9.6 11.9 8 13.5M8 2.5C6.4 4.1 5.7 6 5.7 8s.7 3.9 2.3 5.5',
    /* el enlace a otra pieza del diagrama (`node` y `artifact` son tipos de pieza de UML) */
    linknode: 'M3 5h4v6H3zM9 5h4v6H9zM7 8h2',
    claude: 'M8 1.8v12.4M1.8 8h12.4M3.6 3.6l8.8 8.8M12.4 3.6l-8.8 8.8'
  };
  /* marca de GitHub (octicon mark-github, MIT): va rellena, no en trazo */
  const GH = 'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z';
  /* Iconos de la interfaz: 16×16, trazo de 1.5 (los de `UI_FILL`, rellenos) */
  const UI = {
    search: 'M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM10.4 10.4l3.1 3.1', legend: 'M2.5 4h1.5M2.5 8h1.5M2.5 12h1.5M7 4h6.5M7 8h6.5M7 12h6.5',
    view: 'M2.5 4.5h5M11 4.5h2.5M2.5 11.5H5M8.5 11.5h5M9.2 2.7a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zM6.8 9.7a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z',
    present: 'M2 3h12v7.5H2zM8 10.5v3M5.5 13.5h5M6.9 5v3.5l3-1.75z', full: 'M6 2.5H2.5V6M10 2.5h3.5V6M6 13.5H2.5V10M10 13.5h3.5V10', unfull: 'M2.5 6H6V2.5M13.5 6H10V2.5M2.5 10H6v3.5M13.5 10H10v3.5',
    plus: 'M8 3.5v9M3.5 8h9', minus: 'M3.5 8h9', fit: 'M5 2.5H2.5V5M11 2.5h2.5V5M5 13.5H2.5V11M11 13.5h2.5V11M5.5 6h5v4h-5z',
    play: 'M5 3v10l8-5z', pause: 'M4.5 3.5h2.2v9H4.5zM9.3 3.5h2.2v9H9.3z', stop: 'M4 4h8v8H4z', prev: 'M10 3.5L5.5 8l4.5 4.5', next: 'M6 3.5L10.5 8 6 12.5', close: 'M4 4l8 8M12 4l-8 8', down: 'M4 6l4 4 4-4',
    open: 'M4.5 6L8 2.5 11.5 6M4.5 10L8 13.5l3.5-3.5', fold: 'M4.5 2.5L8 6l3.5-3.5M4.5 13.5L8 10l3.5 3.5', frames: 'M2.5 3h11v10h-11zM2.5 6h11M8 6v7',
    dir: 'M2.5 5h8M8 2.5L10.5 5 8 7.5M13 6v7M10.5 10.5L13 13l1.5-1.5', map: 'M2 4l4-1.5 4 1.5 4-1.5v9.5l-4 1.5-4-1.5-4 1.5zM6 2.5v9.5M10 4v9.5', keys: 'M1.5 4h13v8h-13zM4 6.5h.01M6.7 6.5h.01M9.3 6.5h.01M12 6.5h.01M5 9.5h6',
    teams: 'M6 3a2.2 2.2 0 1 0 0 4.4A2.2 2.2 0 0 0 6 3zM2 13c.3-2.4 1.8-3.6 4-3.6s3.7 1.2 4 3.6M10.5 3.3a2 2 0 0 1 0 3.8M11.8 9.7c1.3.5 2 1.6 2.2 3.3',
    flow: 'M3.5 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM5.5 8h7.5M10.5 5.5L13 8l-2.5 2.5', matrix: 'M2.5 2.5h11v11h-11zM2.5 6.2h11M2.5 9.8h11M6.2 2.5v11M9.8 2.5v11',
    insight: 'M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15',
    impact: 'M8 7a1 1 0 1 0 0 2 1 1 0 0 0 0-2zM4.8 11.2a4.5 4.5 0 0 1 0-6.4M11.2 4.8a4.5 4.5 0 0 1 0 6.4M2.7 13.3a7.5 7.5 0 0 1 0-10.6M13.3 2.7a7.5 7.5 0 0 1 0 10.6',
    effects: 'M8 2l1.3 4.7L14 8l-4.7 1.3L8 14l-1.3-4.7L2 8l4.7-1.3z', changes: 'M8 2.5v6M5 5.5h6M5 12.5h6', file: ICON.file,
    center: 'M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM8 1.5V5M8 11v3.5M1.5 8H5M11 8h3.5', needs: 'M13.5 8H3M6.5 4.5L3 8l3.5 3.5', needed: 'M2.5 8H13M9.5 4.5L13 8l-3.5 3.5', route: 'M4 11a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 2a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM5.5 12.5H10a2.2 2.2 0 0 0 0-4.5H6a2.2 2.2 0 0 1 0-4.5h4.5', seq: 'M2.5 5h10M10 2.5L12.5 5 10 7.5M13.5 11h-10M6 8.5L3.5 11 6 13.5', graph: 'M5.5 2.5h5v3.5h-5zM2 10h5v3.5H2zM9 10h5v3.5H9zM8 6v2M4.5 10V8h7v2', warn: 'M8 2.5l6 11H2zM8 6.5v3.5M8 11.8h.01'
  };
  const UI_FILL = { play: 1, pause: 1, stop: 1 };
  const uiIcon = k => `<svg class="gx-ui${UI_FILL[k] ? ' fill' : ''}" viewBox="0 0 16 16" aria-hidden="true"><path d="${UI[k]}"/></svg>`;
  /* icono de enlace por tipo; artifact y claude comparten la marca de Claude */
  const LINK_ICON = { pr: 'gh', jira: 'jira', notion: 'notion', artifact: 'claude', doc: 'doc', url: 'url', node: 'linknode' };
  const STATUS_CLASS = s => {
    s = String(s || '').toLowerCase();
    if (/merged|fusionad/.test(s)) return 'merged';
    if (/draft|borrador/.test(s)) return 'draft';
    if (/closed|cerrad|cancel|rechaz|won't|wont/.test(s)) return 'closed';
    if (/done|hecho|resuel|complet|terminad/.test(s)) return 'done';
    if (/progress|curso|review|revisi/.test(s)) return 'progress';
    if (/open|abiert|todo|pendiente|to do/.test(s)) return 'open';
    return s ? 'other' : '';
  };
  /* Colores opcionales. Solo se aceptan valores de color CSS (hex, rgb/hsl/oklch, nombre), nunca
     texto libre: el valor acaba dentro de una hoja de estilos. */
  const COLOR_RE = /^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla|oklch|oklab|lab|lch)\([0-9.,%\s/+-]+(deg|turn|rad)?[0-9.,%\s/+-]*\)|[a-z]{3,20})$/i;
  const safeColor = v => typeof v === 'string' && COLOR_RE.test(v.trim()) ? v.trim() : null;
  /* un color puede ser "#hex" (vale para los dos temas) o { light, dark } */
  const colorPair = v => {
    if (v == null) return null;
    if (typeof v === 'string') { const c = safeColor(v); return c ? { light: c, dark: c } : null; }
    if (typeof v === 'object') { const l = safeColor(v.light), d = safeColor(v.dark); return l || d ? { light: l || d, dark: d || l } : null; }
    return null;
  };
  /* tokens del tema que se pueden sobreescribir desde el JSON (`theme.light` / `theme.dark`) */
  const THEME_KEYS = ['bg', 'canvas', 'ink', 'muted', 'faint', 'line', 'card', 'card-line', 'glyph-bg', 'lane', 'lane-line', 'group', 'group-line',
    'accent', 'accent-soft', 'add', 'add-soft', 'mod', 'mod-soft', 'del', 'del-soft', 'neu', 'warn', 'band-a', 'band-b', 'band-head', 'frame', 'band-div', 'note', 'note-line'];

  /* Enlaces relacionados: se admiten solo http(s); cualquier otro esquema se descarta. */
  function resolveLink(l, spec) {
    if (!l || typeof l !== 'object') return null;
    const L = spec.links || {};
    const kind = l.kind || 'url';
    let url = l.url || null, label = l.label || null;
    if (kind === 'jira' && !url && l.key) { url = (L.jira || 'https://example.atlassian.net/browse/').replace(/\/?$/, '/') + encodeURIComponent(l.key); label = label || l.key; }
    if (kind === 'pr' && !url && l.number) { const repo = l.repo || L.repo; if (repo) url = `https://github.com/${repo}/pull/${l.number}`; label = label || `#${l.number}${l.repo && l.repo !== L.repo ? ' · ' + l.repo : ''}`; }
    if (kind === 'node') return l.target ? { kind, target: l.target, label: label || l.target, note: l.note || '' } : null;
    if (!url || !/^https?:\/\//i.test(String(url))) return null;
    return { kind, url: String(url), label: label || String(url).replace(/^https?:\/\/(www\.)?/, '').slice(0, 48), note: l.note || '', status: l.status || '' };
  }

  /* ---------- utilidades ---------- */
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function s(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function h(tag, cls, html, parent) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  }
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerpRect = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) });
  const raf = global.requestAnimationFrame ? global.requestAnimationFrame.bind(global) : (f => setTimeout(() => f(Date.now()), 16));
  /* huella de un texto en 53 bits */
  function hash(t) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return 4294967296 * (2097151 & b) + (a >>> 0);
  }
  const now = () => (global.performance && performance.now) ? performance.now() : Date.now();
  const measureText = textW, trimText = fitText;
  let uid = 0;

  let ctx2d = null;
  const FAM_MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace', FAM_SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  /* `fam`: la familia del tema de la instancia, si la cambia */
  function textW(text, size, weight, mono, fam) {
    if (ctx2d === null) {
      try { ctx2d = document.createElement('canvas').getContext('2d') || false; } catch (_) { ctx2d = false; }
    }
    if (ctx2d) {
      ctx2d.font = `${weight || 400} ${size}px ${fam || (mono ? FAM_MONO : FAM_SANS)}`;
      return ctx2d.measureText(String(text)).width;
    }
    if (mono || (fam && /^ui-monospace/.test(fam))) return String(text).length * size * .62;
    let w = 0; for (const ch of String(text)) w += /[A-ZÁÉÍÓÚÑ#@MW]/.test(ch) ? .7 : /[\s.,:;'|il]/.test(ch) ? .3 : /[0-9]/.test(ch) ? .56 : .54;
    return w * size * (weight >= 600 ? 1.05 : 1);
  }
  function fitText(text, max, size, weight, mono, fam) {
    text = String(text || '');
    if (textW(text, size, weight, mono, fam) <= max) return text;
    let lo = 0, hi = text.length;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (textW(text.slice(0, m) + '…', size, weight, mono, fam) <= max) lo = m; else hi = m - 1; }
    return text.slice(0, lo) + '…';
  }
  /* una curva suave del primer al último punto, saliendo y llegando en el sentido de la ruta (mindmap) */
  function smoothPath(pts) {
    if (pts.length < 2) return '';
    const a = pts[0], b = pts[pts.length - 1], a1 = pts[1], b1 = pts[pts.length - 2];
    const L = Math.hypot(b.x - a.x, b.y - a.y) * .45;
    const u = (p, q) => { const d = Math.hypot(q.x - p.x, q.y - p.y) || 1; return { x: (q.x - p.x) / d, y: (q.y - p.y) / d }; };
    const da = u(a, a1), db = u(b1, b);
    return `M${a.x},${a.y} C${a.x + da.x * L},${a.y + da.y * L} ${b.x - db.x * L},${b.y - db.y * L} ${b.x},${b.y}`;
  }
  function roundedPath(pts, r) {
    if (pts.length < 2) return '';
    let d = `M${pts[0].x},${pts[0].y}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i - 1], c = pts[i], n = pts[i + 1];
      const d1 = Math.hypot(c.x - p.x, c.y - p.y), d2 = Math.hypot(n.x - c.x, n.y - c.y);
      const rr = Math.min(r, d1 / 2, d2 / 2);
      const a = { x: c.x + (p.x - c.x) * rr / (d1 || 1), y: c.y + (p.y - c.y) * rr / (d1 || 1) };
      const b = { x: c.x + (n.x - c.x) * rr / (d2 || 1), y: c.y + (n.y - c.y) * rr / (d2 || 1) };
      d += ` L${a.x},${a.y} Q${c.x},${c.y} ${b.x},${b.y}`;
    }
    const last = pts[pts.length - 1];
    return d + ` L${last.x},${last.y}`;
  }

  /* ---------- modelo ---------- */
  function buildModel(spec) {
    const M = new Map(), roots = [], warn = [];
    spec = withPack(spec);
    const pack = spec.pack && typeof spec.pack === 'object' ? spec.pack : null;
    if (spec.pack && !pack) warn.push(`pack «${spec.pack}»: aquí solo llega el nombre. Carga graphx-packs.js o pasa el pack como objeto; se dibuja sin él`);
    (spec.lanes || []).forEach((l, i) => M.set(l.id, Object.assign({}, l, { kind: 'lane', isLane: true, parent: null, order: i, children: [] })));
    (spec.nodes || []).forEach((n, i) => {
      if (M.has(n.id)) { warn.push('id duplicado: ' + n.id); return; }
      const o = Object.assign({ kind: 'other', delta: 'unchanged', iconSize: spec.iconSize, iconStyle: spec.iconStyle }, n, { order: 1000 + i, children: [] });
      /* el estereotipo lo dibuja la forma si sabe (clases, formas de flujo y de UML); si no, encabeza el subtítulo */
      const st = guil(o), SH = global.GraphX && global.GraphX.shapes;
      if (o.kind === 'unmapped' && catOf(o.category)) o.kind = o.category;
      if (st) { o.st = st; if (o.shape && SH && SH.stereoNative && SH.stereoNative(o.shape)) o.stNative = true; else o.subtitle = o.subtitle ? st + ' · ' + o.subtitle : st; }
      M.set(n.id, o);
    });
    for (const n of M.values()) {
      if (n.isLane) continue;
      let p = n.parent != null ? n.parent : (n.lane != null ? n.lane : null);
      if (p != null && !M.has(p)) { warn.push(`padre desconocido en ${n.id}: ${p}`); p = null; }
      n.parent = p;
    }
    for (const n of M.values()) {
      let seen = new Set([n.id]), p = n.parent;
      while (p != null) { if (seen.has(p)) { warn.push('ciclo en ' + n.id); n.parent = null; break; } seen.add(p); p = M.get(p).parent; }
    }
    for (const n of M.values()) (n.parent == null ? roots : M.get(n.parent).children).push(n.id);
    const byOrder = (a, b) => M.get(a).order - M.get(b).order;
    roots.sort(byOrder); for (const n of M.values()) n.children.sort(byOrder);
    const depthOf = id => { let d = 0, p = M.get(id).parent; while (p != null) { d++; p = M.get(p).parent; } return d; };
    let maxDepth = 0;
    for (const n of M.values()) { n.depth = depthOf(n.id); maxDepth = Math.max(maxDepth, n.depth); }
    for (const n of M.values()) {
      let p = n.id; while (p != null && !M.get(p).isLane) p = M.get(p).parent;
      n.laneId = p;
    }
    /* delta y stats de un contenedor: si no los declara, se derivan de lo que contiene */
    const declared = new Set((spec.nodes || []).filter(x => x && x.delta).map(x => x.id));
    const post = id => {
      const n = M.get(id); let add = 0, del = 0, files = new Map(), rank = 0, count = 0;
      (n.files || []).forEach(f => files.set(f.path, f));
      for (const c of n.children) {
        const r = post(c); count += 1 + r.count; rank = Math.max(rank, r.rank);
        r.files.forEach((f, k) => files.set(k, f));
      }
      files.forEach(f => { add += f.additions || 0; del += f.deletions || 0; });
      if (!n.isLane && n.delta === 'unchanged' && !declared.has(id)) {
        if (rank > 0) n.delta = 'modified';
      }
      n.stat = { additions: add, deletions: del, files: files.size };
      n.descendants = count;
      return { rank: Math.max(rank, n.isLane ? 0 : (DELTA_RANK[n.delta] || 0)), files, count };
    };
    roots.forEach(post);

    const edges = (spec.edges || []).map((e, i) => {
      const o = Object.assign({ id: 'e' + i, kind: 'call', delta: 'unchanged' }, e), k = relOf(o);
      if (o.line == null && o.style) o.line = o.style;
      if (k) {
        const d = UML_REL[k]; o.rel = k;
        if (e.kind == null) o.kind = 'dependency';
        /* una interfaz ofrecida que ya es una pieza (la bola) no repite la bola en la punta */
        if (o.head == null) o.head = k === 'provides' && M.has(o.to) && M.get(o.to).shape === 'interface' ? 'none' : d.head;
        if (o.tail == null && d.tail) o.tail = d.tail;
        if (o.line == null && d.line) o.line = d.line;
        if (o.stereotype == null && d.stereotype) o.stereotype = d.stereotype;
      } else delete o.rel;
      const st = guil(o); if (st) o.label = o.label ? st + ' ' + o.label : st;
      return o;
    })
      .filter(e => { const ok = M.has(e.from) && M.has(e.to); if (!ok) warn.push(`arista ${e.id}: extremo desconocido`); return ok; });
    const flows = (spec.flows || []).map(f => Object.assign({}, f, {
      participants: (f.participants || []).map(p => typeof p === 'string' ? { node: p } : p),
      messages: (f.messages || []).map((m, i) => Object.assign({ id: f.id + '-m' + i, kind: 'sync' }, m))
    }));
    /* `tours` es la lista de recorridos; `tour`, el único de siempre. Uno sin pasos no cuenta */
    const tours = (Array.isArray(spec.tours) && spec.tours.length ? spec.tours : [spec.tour]).filter(t => t && (t.steps || []).length);
    const levels = spec.levels && spec.levels.length ? spec.levels : Array.from({ length: maxDepth + 1 }, (_, d) => ({ depth: d, label: String(d + 1) }));
    return Object.assign({ M, roots, edges, flows, tours, levels, maxDepth, warn, pack }, stepsOf(M, tours[0]));
  }
  /* los pasos de un recorrido y qué piezas y aristas nombra cada uno */
  function stepsOf(M, tour) {
    const steps = ((tour && tour.steps) || []).map((st, i) => Object.assign({ id: 's' + i, focus: {} }, st));
    const nodeSteps = new Map(), edgeSteps = new Map();
    steps.forEach((st, i) => {
      (st.focus.nodes || []).forEach(id => { let p = id; while (p != null && M.has(p)) { if (!nodeSteps.has(p)) nodeSteps.set(p, []); if (!nodeSteps.get(p).includes(i)) nodeSteps.get(p).push(i); p = M.get(p).parent; } });
      (st.focus.edges || []).forEach(id => { if (!edgeSteps.has(id)) edgeSteps.set(id, []); edgeSteps.get(id).push(i); });
    });
    return { steps, nodeSteps, edgeSteps };
  }
  const ancestors = (M, id) => { const out = []; let p = M.get(id) && M.get(id).parent; while (p != null) { out.push(p); p = M.get(p).parent; } return out; };
  const isAncestor = (M, a, b) => ancestors(M, b).includes(a);

  /* ---------- montaje ---------- */
  function mount(host, spec, opts) {
    opts = opts || {};
    const lang = STR[opts.lang || spec.lang] ? (opts.lang || spec.lang) : 'es';
    const T = STR[lang];
    spec = withPack(spec);
    const G = buildModel(spec), PK = G.pack;
    const nItems = k => `${k} ${k === 1 ? T.item : T.items}`;
    /* nombre legible de un tipo: el de `legend.kinds` si lo trae, si no el propio `kind` */
    const packDef = (what, k) => (PK && PK[what] && PK[what][k]) || null;
    const kindName = k => (spec.legend && spec.legend.kinds && spec.legend.kinds[k]) || say((packDef('nodeKinds', k) || {}).label, lang) || (PK && !packDef('nodeKinds', k) && catOf(k) ? catOf(k)[lang === 'en' ? 2 : 1] : k);
    const edgeName = k => say((packDef('edgeKinds', k) || {}).label, lang) || k;
    const M = G.M;
    const I = 'gx' + (++uid);
    /* el host es de la página y sobrevive al diagrama: lo que se escucha en él se suelta en `destroy()` */
    const hostEvents = [], onHost = (k, fn) => { host.addEventListener(k, fn); hostEvents.push([k, fn]); };
    const reduce = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const dur = reduce ? 0 : DUR;
    if (G.warn.length && global.console) console.warn('[GraphX]', G.warn.join('\n'));

    host.classList.add('gx');
    const ownId = !host.id;
    if (ownId) host.id = I;
    /* paleta: tokens del tema + un color por carril/pieza/arista/mensaje que lo declare */
    const palette = new Map();
    /* tema (graphx-themes.js, opcional): tokens, fondo, tipografía y cabeceras. Sin el módulo, los tokens de siempre */
    const THM = global.GraphX && global.GraphX.themes;
    let TX = null, themeNow = opts.theme !== undefined && opts.theme !== null ? opts.theme : spec.theme;
    const textW = (t, size, w, mono) => measureText(t, size, w, mono, TX && TX.font(mono));
    const fitText = (t, max, size, w, mono) => trimText(t, max, size, w, mono, TX && TX.font(mono));
    /* iconos propios del JSON (`icons`): trazos de 16×16; solo comandos de path, nada de marcado */
    const IC = Object.assign(Object.create(null), ICON);
    const ICFILL = new Set();
    Object.entries(spec.icons || {}).forEach(([k, v]) => {
      const d = typeof v === 'string' ? v : v && v.path;
      if (typeof d === 'string' && d.length < 6000 && /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/.test(d)) { IC[k] = d; if (v && v.fill) ICFILL.add(k); }
    });
    /* un tipo del pack lleva el icono que diga el pack y uno que el motor no conoce, el de su categoría */
    if (PK || (spec.nodes || []).some(n => n.category)) for (const n of M.values()) {
      if (n.isLane || (spec.icons && spec.icons[n.kind])) continue;
      const d = packDef('nodeKinds', n.kind) || {}, c = catOf(n.category || d.category || (PK ? n.kind : null));
      if (d.icon && IC[d.icon]) { IC[n.kind] = IC[d.icon]; if ((n.iconStyle || n.iconEffect) && !n.icon) n.icon = d.icon; }
      else { if (d.icon && !n.icon) n.icon = d.icon; if (!IC[n.kind] && c) IC[n.kind] = IC[c[0]]; }
    }
    /* los iconos de biblioteca que trae el JSON y, si aun así falta alguno, un aviso que diga qué hacer */
    if (global.GraphX.shapes) {
      const SH = global.GraphX.shapes, LIB = global.GraphX.iconLib; SH.addIcons(spec.iconData);
      const lost = [...M.values()].filter(n => typeof n.icon === 'string' && !IC[n.icon] && !SH.hasIcon(n.icon));
      if (lost.length && global.console) console.warn('[GraphX] ' + lost.map(n => { const near = LIB ? LIB.suggest(n.icon) : []; return `icono desconocido «${n.icon}» en ${n.id}${near.length ? ' (¿' + near.join(', ') + '?)' : ''}`; }).join('\n') + (LIB ? '' : '\nSi es de la biblioteca de iconos, carga graphx-icons.js o monta GraphX.iconLib.embed(spec).'));
    }
    /* un icono propio (`icons`) manda sobre el de la biblioteca y también admite iconStyle */
    const drawable = n => {
      const k = n.icon || n.kind;
      if (!spec.icons || !Object.prototype.hasOwnProperty.call(spec.icons, k)) return n;
      return Object.assign({}, n, { iconOwn: true, iconDef: n.iconStyle && !ICFILL.has(k) && IC[k] ? { o: IC[k], i: '', s: '', box: 16 } : null });
    };
    /* estados propios (`statuses`): cada pieza con `status` toma su etiqueta y, si no trae color, el suyo */
    const STATUSES = spec.statuses && typeof spec.statuses === 'object' ? spec.statuses : {};
    const HAS_DELTA = (spec.nodes || []).some(n => n.delta) || (spec.edges || []).some(e => e.delta);
    /* algo cambiado de verdad (un árbol de ficheros marca todo con delta, aunque sea "unchanged") */
    const HAS_CHANGES = (spec.nodes || []).some(n => n.delta && n.delta !== 'unchanged');
    const ROOTS = ' gx-roots';
    /* `slot`: un color automático, que en un tema es el n.º `slot` de su paleta; `raw`: un relleno del autor, que el tema no toca */
    const colorVar = (v, o) => {
      const c = colorPair(v); if (!c) return null;
      const slot = o && o.slot != null ? o.slot : null, raw = !!(o && o.raw), key = c.light + '|' + c.dark + (slot != null ? '|s' + slot : raw ? '|r' : '');
      if (!palette.has(key)) palette.set(key, { i: palette.size, c, slot, raw });
      return `var(--gx-u${palette.get(key).i})`;
    };
    const themeCSS = () => {
      const sel = '#' + host.id;
      if (TX) return TX.css(sel, palette, THEME_KEYS, safeColor);
      const th = (typeof themeNow === 'object' && themeNow) || {};
      const decl = (set, mode) => {
        const out = [];
        THEME_KEYS.forEach(k => { const c = safeColor(set && set[k]); if (c) out.push(`--gx-${k}:${c}`); });
        palette.forEach(({ i, c }) => out.push(`--gx-u${i}:${c[mode]}`));
        return out.join(';');
      };
      const L = decl(th.light || th, 'light'), D = decl(th.dark || th, 'dark');
      return `${sel}.gx{${L}}@media (prefers-color-scheme: dark){:root:not([data-theme="light"]) ${sel}.gx{${D}}}:root[data-theme="dark"] ${sel}.gx{${D}}`;
    };
    host.innerHTML = '';
    host.setAttribute('tabindex', '0');
    if (opts.height) host.style.setProperty('--gx-h', typeof opts.height === 'number' ? opts.height + 'px' : opts.height);

    /* --- chrome --- */
    /* A la vista queda lo que se usa siempre (buscar, nivel, leyenda, presentar, pantalla completa) y lo propio de este
       diagrama (cambios, filtros, ficheros, equipos, flujo) mientras quepa; lo demás vive en el menú «Vista», con su
       nombre entero. `placeTools` reparte los mismos botones entre la barra, el menú y, en un contenedor estrecho, la
       barra de debajo del lienzo. */
    const bar = h('div', 'gx-bar', null, host);
    const tabs = h('div', 'gx-tabs', null, bar);
    tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', T.view);
    const tools = h('div', 'gx-tools', null, bar);
    tools.setAttribute('role', 'toolbar'); tools.setAttribute('aria-label', T.tools);
    /* la cara de un botón: icono, texto y, si es un interruptor del menú, su marca */
    const SW = '<i class="gx-sw"></i>';
    const face = (b, icon, text, more) => { b.innerHTML = (icon ? uiIcon(icon) : '') + (text ? `<span>${text}</span>` : '') + (more || ''); return b; };
    /* ayuda propia (nombre y atajo) en lugar del `title` del navegador */
    const tipFor = (b, text, key) => { b.removeAttribute('title'); b.dataset.tt = text; if (key) { b.dataset.kb = key; b.setAttribute('aria-keyshortcuts', key); } return b; };
    const searchWrap = h('div', 'gx-search gx-graphonly', uiIcon('search'), tools);
    const searchIn = h('input', null, null, searchWrap);
    searchIn.type = 'search'; searchIn.placeholder = T.search; searchIn.setAttribute('aria-label', T.search); searchIn.setAttribute('aria-keyshortcuts', '/');
    h('kbd', null, '/', searchWrap);
    const searchList = h('div', 'gx-search-list', null, searchWrap);
    searchList.id = I + '-results'; searchList.setAttribute('role', 'listbox'); searchList.setAttribute('aria-label', T.search);
    searchIn.setAttribute('role', 'combobox'); searchIn.setAttribute('aria-autocomplete', 'list');
    searchIn.setAttribute('aria-controls', searchList.id); searchIn.setAttribute('aria-expanded', 'false');
    const bFindX = h('button', 'gx-find-x', uiIcon('close'), searchWrap);
    bFindX.type = 'button'; bFindX.setAttribute('aria-label', T.close);
    const depthSeg = h('div', 'gx-seg gx-graphonly', null, tools);
    depthSeg.setAttribute('role', 'group'); depthSeg.setAttribute('aria-label', T.detail);
    const bOnly = face(btn(tools, '', T.onlyChanges, 'gx-toggle gx-graphonly'), 'changes', esc(T.onlyChanges), SW);
    bOnly.setAttribute('aria-pressed', 'false');
    /* sin ningún `delta` en el JSON no hay cambios que filtrar */
    if (!HAS_DELTA) bOnly.style.display = 'none';
    const filterSeg = h('div', 'gx-seg gx-filters gx-graphonly', null, tools);
    filterSeg.setAttribute('role', 'group'); filterSeg.setAttribute('aria-label', T.filter);
    const filterPill = h('div', 'gx-filter gx-graphonly', null, tools);
    const bFiles = btn(tools, '', T.changedFiles, 'gx-graphonly gx-files-b'); bFiles.dataset.desc = T.d_files;
    /* graphx-fx.js mete aquí sus botones; `placeTools` los coloca */
    const fxSlot = h('span', 'gx-slot', null, tools), gap = h('span', 'gx-gap', null, tools);
    const bFind = tipFor(face(btn(tools, '', T.find, 'gx-graphonly gx-find-b'), 'search', esc(T.find)), T.find, '/');
    const bLegend = tipFor(face(btn(tools, '', T.legend, 'gx-toggle gx-legend-b'), 'legend', esc(T.legend)), T.legend, 'L');
    const bView = tipFor(face(btn(tools, '', T.view, 'gx-view-b'), 'view', esc(T.view), uiIcon('down').replace('gx-ui', 'gx-ui gx-car')), T.view, 'V');
    const bPresent = tipFor(face(btn(tools, '', T.present, 'gx-present-b'), 'present', esc(T.present)), T.present, 'P');
    const bExplore = btn(tools, '', T.full, 'gx-explore-b');
    const menu = h('div', 'gx-menu', null, tools);
    menu.id = I + '-menu'; menu.setAttribute('role', 'group'); menu.setAttribute('aria-label', T.view);
    bView.setAttribute('aria-controls', menu.id); bView.setAttribute('aria-expanded', 'false');
    const menuSec = (title, cls) => h('div', 'gx-msec' + (cls ? ' ' + cls : ''), title ? `<h4>${esc(title)}</h4>` : '', menu);
    const SEC = { detail: menuSec(T.detail, 'gx-graphonly'), show: menuSec(T.show, 'gx-graphonly'), arrange: menuSec(T.arrange, 'gx-graphonly'), analyze: menuSec(T.analyze), look: menuSec(T.look, 'gx-look'), help: menuSec('') };
    const bExpand = face(btn(SEC.detail, '', T.expandAll), 'open', esc(T.expandAll)), bCollapse = face(btn(SEC.detail, '', T.collapseAll), 'fold', esc(T.collapseAll));
    const bFrames = face(btn(SEC.show, '', T.frames, 'gx-toggle'), 'frames', esc(T.frames), SW);
    const bMini = face(btn(SEC.show, '', T.minimap, 'gx-toggle'), 'map', esc(T.minimap), '<kbd>M</kbd>' + SW);
    const bDir = btn(SEC.arrange, '', T.orient);
    const bHelp = face(btn(SEC.help, '', T.help), 'keys', esc(T.help), '<kbd>?</kbd>');

    const stage = h('div', 'gx-stage', null, host);
    const svg = s('svg', { class: 'gx-svg', role: 'group', 'aria-roledescription': T.diagram, 'aria-label': spec.title || 'Diagrama' }, stage);
    const defs = s('defs', null, svg);
    ['added', 'modified', 'removed', 'unchanged', 'lit'].forEach(d => {
      const m = s('marker', { id: `${I}-mk-${d}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs);
      s('path', { d: 'M0,1 L10,5 L0,9 z', class: 'gx-mk gx-mk-' + d }, m);
    });
    const world = s('g', { class: 'gx-world' }, svg);
    const clip = s('clipPath', { id: `${I}-clip` }, defs);
    const clipR = s('rect', { rx: 18 }, clip);
    const gBands = s('g', { class: 'gx-bands', 'clip-path': `url(#${I}-clip)` }, world);
    const frameR = s('rect', { class: 'gx-frame', rx: 18 }, world);
    const gGroups = s('g', { class: 'gx-groups' }, world);
    const gDeco = s('g', { class: 'gx-deco' }, world);
    /* líneas del árbol (layouts planos): se redibujan en cada fotograma con las tarjetas */
    const gWires = s('g', { class: 'gx-wires' }, world);
    const gEdges = s('g', { class: 'gx-edges' }, world);
    const gNodes = s('g', { class: 'gx-nodes' }, world);
    const gLabels = s('g', { class: 'gx-elabels' }, world);

    const seqSvg = s('svg', { class: 'gx-svg gx-seq', role: 'group', 'aria-roledescription': T.diagram }, stage);
    seqSvg.innerHTML = defs.outerHTML.replace(new RegExp(I + '-', 'g'), I + 's-');
    const seqWorld = s('g', { class: 'gx-world' }, seqSvg);

    /* Lo que flota sobre el lienzo dice de qué lado quita sitio (`data-gx-float`) */
    const floats = (el, side) => { el.setAttribute('data-gx-float', side); return el; };
    const legend = floats(h('div', 'gx-legend', null, stage), 'left');
    legend.setAttribute('role', 'region'); legend.setAttribute('aria-label', T.legend);
    const tip = h('div', 'gx-tip', null, stage);
    const panel = h('aside', 'gx-panel', null, stage);
    panel.setAttribute('aria-label', T.panel); panel.tabIndex = -1;
    const mini = floats(h('div', 'gx-mini', null, stage), 'bottom');
    const miniSvg = s('svg', { class: 'gx-mini-svg' }, mini);
    /* plegado, el minimapa es una pestaña en el borde: al pasar se despliega y la chincheta lo deja fijo */
    const miniTab = h('button', 'gx-mini-tab', '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4l4-1.5 4 1.5 4-1.5v9.5l-4 1.5-4-1.5-4 1.5zM6 2.5v9.5M10 4v9.5"/></svg>', mini);
    const miniPin = h('button', 'gx-mini-pin', '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 2.5l4 4-2 1-2.5 2.5.5 2.5-1 1-3-3-3.5 3.5M7.5 7.5l-3-3 1-1 2.5.5L10.5 1.5"/></svg>', mini);
    miniPin.type = 'button';
    const hint = h('div', 'gx-hint', esc(T.zoomHint), stage);
    const busy = h('div', 'gx-busy', `<i></i>${esc(T.layouting)}`, stage);
    const progress = h('div', 'gx-progress', '<i></i>', stage);
    const seqCtl = floats(h('div', 'gx-seqctl', null, stage), 'bottom');
    const sticky = floats(h('div', 'gx-sticky', null, stage), 'ignore');
    const moreNav = h('div', 'gx-more-nav', null, stage);
    const zoomBox = floats(h('div', 'gx-zoom', null, stage), 'bottom');
    zoomBox.setAttribute('role', 'group'); zoomBox.setAttribute('aria-label', T.zoom);
    const bOut = tipFor(face(btn(zoomBox, '', T.zoomOut), 'minus'), T.zoomOut, '-'), bPct = tipFor(btn(zoomBox, '100 %', T.zoom100, 'gx-pct'), T.zoom100, '1'), bIn = tipFor(face(btn(zoomBox, '', T.zoomIn), 'plus'), T.zoomIn, '+');
    const bFit = tipFor(face(btn(zoomBox, '', T.fit, 'gx-fit-b'), 'fit'), T.fitAll, '0');

    const tourBox = h('section', 'gx-tour', null, host);
    tourBox.setAttribute('aria-label', (G.tours[0] && G.tours[0].title) || T.tour);
    const tt = h('div', 'gx-tt', null, host); tt.setAttribute('aria-hidden', 'true');
    /* avisos para quien no ve el lienzo: paso, vista, filtro */
    const live = h('div', 'gx-live', null, host); live.setAttribute('aria-live', 'polite');
    const announce = text => { live.textContent = text; };
    const themeEl = h('style', null, null, host);
    for (const n of M.values()) {
      n.status = !n.isLane && n.status && STATUSES[n.status] ? n.status : null;
      n.cvar = colorVar(n.color || (n.status ? STATUSES[n.status].color : null));
      n.ivar = colorVar(n.iconColor); n.fvar = colorVar(n.fill, { raw: 1 }); n.tvar = colorVar(n.textColor, { raw: 1 });
    }
    const statusCvar = k => colorVar(STATUSES[k] && STATUSES[k].color);
    G.edges.forEach(e => { e.cvar = colorVar(e.color); });
    G.flows.forEach(f => f.messages.forEach(m => { m.cvar = colorVar(m.color); }));
    if (THM && THM.create) { TX = THM.create({ host, defs, s, M }); TX.set(themeNow); }
    themeEl.textContent = themeCSS();
    /* un marcador de flecha por color declarado: el marcador no hereda el color de la línea */
    const colorMarker = (cvar, prefix) => {
      const id = `${prefix}-mkc-${cvar.replace(/\D/g, '')}`;
      const root = prefix === I ? defs : seqSvg.querySelector('defs');
      if (!root.querySelector('#' + id)) {
        const m = s('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, root);
        const pth = s('path', { d: 'M0,1 L10,5 L0,9 z' }, m); pth.style.fill = cvar;
        if (TX) TX.marker(m);
      }
      return `url(#${id})`;
    };
    const paint = (el, cvar) => { if (cvar) { el.classList.add('has-c'); el.style.setProperty('--gx-c', cvar); if (TX && TX.on) el.style.setProperty('--gx-co', cvar.replace(')', '-on)')); } };
    /* relleno y color de texto propios (fill / textColor, p. ej. de un classDef de Mermaid) */
    const paintIcon = (el, n) => {
      if (n.ivar) { el.classList.add('has-ic'); el.style.setProperty('--gx-ic', n.ivar); }
    };
    const paintFill = (el, n) => {
      paintIcon(el, n);
      if (SHP?.finishOf(n)) el.classList.add('gx-finish-' + n.finish);
      if (n.fvar) { el.classList.add('has-f'); el.style.setProperty('--gx-f', n.fvar); }
      if (n.tvar) { el.classList.add('has-t'); el.style.setProperty('--gx-tc', n.tvar); }
    };

    function btn(parent, label, title, cls) {
      const b = h('button', 'gx-btn' + (cls ? ' ' + cls : ''), esc(label), parent);
      b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); return b;
    }

    /* --- estado --- */
    const S = {
      expanded: new Set(), visible: new Set(), rects: new Map(), vedges: [], els: new Map(), edgeEls: [],
      cam: { x: 0, y: 0, k: 1 }, seqCam: { x: 0, y: 0, k: 1 }, view: 'graph', selected: null, trace: null,
      tourTok: 0, onlyChanges: false, dir: spec.direction === 'down' ? 'down' : 'right', flow: spec.direction === 'down' ? 'down' : 'right', form: '', plan: null, aim: null, seqAim: null, expanded2: false, frames: !(spec.layout && spec.layout.frames === false), bands: [], bandEls: new Map(), tour: -1, present: false, engaged: false, seq: null, seqPlay: null, layoutId: 0, bbox: null,
      /* árbol: tarjetas con el detalle abierto, filtro por rutas (`focus`), carpetas que el filtro deja ver enteras, líneas */
      detail: new Set(), focus: null, unpruned: new Set(), wires: new Map(), order: null,
      /* recorrido activo, lo que había antes de entrar en él y si se cuenta en su versión fácil */
      tourIx: 0, tourBack: null, easy: false
    };
    const EASY = 'graphx:easy';
    try { S.easy = localStorage.getItem(EASY) === '1'; } catch (_) { }
    /* efectos (graphx-fx.js, opcional): se crea al final del montaje; hasta entonces los ganchos no hacen nada */
    let FX = null, PN = null, SYS = null;
    /* Capas de explicación: opt-in, sin modificar formas, trazados ni layout. */
    let fxBase = opts.effects !== undefined ? opts.effects : spec.effects;
    let fxLayer = null, fxFrame = 0, fxDots = [], fxRoute = null, fxTimer = 0, fxRail = null;
    let fxMatrix = null, fxMatrixButton = null, fxVisible = true, fxFocus = null;
    const fxMedia = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const fxConfig = () => {
      const step = G.steps[S.tour];
      const override = step && step.effects;
      if (fxBase === false || override === false) return {};
      return Object.assign({}, fxBase || {}, override || {});
    };
    const fxNumber = (v, fallback, lo, hi) => Number.isFinite(+v) ? clamp(+v, lo, hi) : fallback;
    const fxMoving = () => !S.dead && !fxMatrix && !insight && fxVisible && !document.hidden && !(fxMedia && fxMedia.matches);
    function clearEffects() {
      if (fxFrame) cancelAnimationFrame(fxFrame);
      fxFrame = 0; fxDots = [];
      if (fxLayer) fxLayer.remove(); fxLayer = null;
    }
    function effectFrame(t) {
      fxFrame = 0;
      if (!fxMoving()) return;
      const speed = fxNumber(fxConfig().speed, 90, 10, 500);
      fxDots.forEach(o => {
        const p = o.path.getPointAtLength(((t * speed / 1000 + o.offset) % o.length));
        o.dot.setAttribute('cx', p.x); o.dot.setAttribute('cy', p.y);
      });
      if (fxDots.length) fxFrame = requestAnimationFrame(effectFrame);
    }
    function refreshEffects() {
      clearEffects();
      if (S.dead) return;
      const c = fxConfig();
      if (fxMatrix || insight) return;
      const seq = S.view !== 'graph';
      if (!c.flow && !c.halo && !c.numbers && !c.trail) return;
      const parent = seq ? seqWorld : world;
      fxLayer = s('g', { class: 'gx-ex', 'aria-hidden': 'true', 'pointer-events': 'none' }, parent);
      [['haloWidth', 10, 1, 30], ['haloOpacity', .18, 0, 1], ['trailWidth', 6, 1, 24], ['trailOpacity', .2, 0, 1]].forEach(([key, def, lo, hi]) => fxLayer.style.setProperty('--gx-ex-' + key, fxNumber(c[key], def, lo, hi)));
      const focus = fxFocus || (G.steps[S.tour] || {}).focus || {};
      const ids = seq ? (focus.messages || []) : (focus.edges || []);
      const all = c.scope === 'all';
      const cap = Math.floor(fxNumber(c.maxParticles, 36, 0, 120));
      const paths = seq ? (S.seq ? S.seq.msgEls.map(g => ({ path: g._line, ids: [g._m.id] })) : [])
        : S.edgeEls.map(e => ({ path: e.g._line, ids: e.g._v.list.map(x => x.id), from: e.g._v.from, to: e.g._v.to })).concat(
          [...S.wires.values()].filter(o => !o.w.more).map(o => ({ path: o.el, ids: [o.w.to] })));
      paths.forEach(o => {
        const active = all || o.ids.some(id => ids.includes(id) || (focus.nodes || []).includes(id)) || (!ids.length && (focus.nodes || []).includes(o.from) && (focus.nodes || []).includes(o.to));
        if (!active) return;
        if (c.trail) s('path', { class: 'gx-ex-trail', d: o.path.getAttribute('d') }, fxLayer);
        if (seq && c.halo) s('path', { class: 'gx-ex-halo', d: o.path.getAttribute('d') }, fxLayer);
        if (fxRoute && !all && !o.ids.includes(fxRoute.edges[fxRoute.index].id)) return;
        if (!c.flow || fxDots.length >= cap || typeof o.path.getTotalLength !== 'function') return;
        let length; try { length = o.path.getTotalLength(); } catch (_) { return; }
        if (!(length > 0)) return;
        const count = Math.min(3, Math.ceil(length / 150), cap - fxDots.length);
        for (let j = 0; j < count; j++) {
          const offset = length * (j + .5) / count, p = o.path.getPointAtLength(offset);
          const dot = s('circle', { class: 'gx-ex-packet', r: fxNumber(c.particleSize, 3.5, 1, 10), cx: p.x, cy: p.y }, fxLayer);
          fxDots.push({ dot, path: o.path, length, offset });
        }
      });
      const nodes = focus.nodes || [];
      const seen = new Set();
      nodes.forEach((id, i) => {
        if (seq) return; // los mensajes ya tienen numeración nativa
        const rep = repOf(id), r = S.rects.get(rep);
        if (!r || seen.has(rep)) return; seen.add(rep);
        if (c.halo) {
          const el = S.els.get(rep), contour = el && el.querySelector('.gx-card');
          if (contour) {
            const g = s('g', { transform: `translate(${r.x},${r.y})` }, fxLayer);
            const attrs = { class: 'gx-ex-halo' };
            ['d', 'x', 'y', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r', 'points', 'transform'].forEach(k => { if (contour.hasAttribute(k)) attrs[k] = contour.getAttribute(k); });
            s(contour.tagName, attrs, g);
          } else s('rect', { class: 'gx-ex-halo', x: r.x, y: r.y, width: r.w, height: r.h, rx: 10 }, fxLayer);
        }
        if (c.numbers) {
          const g = s('g', { transform: `translate(${r.x + 8},${r.y - 7})` }, fxLayer);
          s('circle', { class: 'gx-ex-badge', r: 11 }, g);
          const t = s('text', { class: 'gx-ex-number', y: 4 }, g); t.textContent = i + 1;
        }
      });
      if (fxDots.length && fxMoving()) fxFrame = requestAnimationFrame(effectFrame);
    }
    function setEffects(value) {
      if (S.dead) return;
      fxBase = value;
      const c = fxConfig();
      if (c.matrix && !fxMatrixButton) {
        fxMatrixButton = btn(tools, '', lang === 'es' ? 'Matriz de relaciones' : 'Relationship matrix', 'gx-ex-matrix-toggle');
        face(fxMatrixButton, 'matrix', esc(fxMatrixButton.title)); fxMatrixButton.dataset.desc = T.d_matrix; placeTools();
        fxMatrixButton.onclick = () => showMatrix();
      }
      if (!c.matrix && fxMatrixButton) { fxMatrixButton.remove(); fxMatrixButton = null; }
      if (!c.matrix) closeMatrix();
      if (fxRoute) seekRoute(fxRoute.index); else refreshEffects();
    }
    function routeEdges() {
      return S.view === 'graph' ? G.edges : (S.seq ? S.seq.f.messages.filter(m => m.from && m.to) : []);
    }
    function pauseRoute() { clearTimeout(fxTimer); fxTimer = 0; if (fxRoute) fxRoute.playing = false; renderRoute(); }
    function scheduleRoute() {
      clearTimeout(fxTimer); fxTimer = 0;
      if (!fxRoute || !fxRoute.playing || !fxMoving()) return;
      fxTimer = setTimeout(() => {
        fxTimer = 0;
        if (!fxRoute || !fxRoute.playing) return;
        if (fxRoute.index + 1 >= fxRoute.edges.length) { pauseRoute(); return; }
        seekRoute(fxRoute.index + 1);
      }, fxRoute.interval);
    }
    function renderRoute() {
      if (!fxRoute) { if (fxRail) fxRail.remove(); fxRail = null; return; }
      if (!fxRail) fxRail = h('div', 'gx-ex-route', null, host);
      const e = fxRoute.edges[fxRoute.index];
      const active = [...fxRail.querySelectorAll('button')].indexOf(document.activeElement);
      fxRail.innerHTML = '';
      const prev = face(btn(fxRail, '', lang === 'es' ? 'Relación anterior' : 'Previous relationship'), 'prev');
      prev.disabled = !fxRoute.index; prev.onclick = () => { pauseRoute(); seekRoute(fxRoute.index - 1); };
      const play = face(btn(fxRail, '', lang === 'es' ? 'Reproducir / pausar ruta' : 'Play / pause route'), fxRoute.playing ? 'pause' : 'play');
      play.disabled = !!(fxMedia && fxMedia.matches);
      if (play.disabled) play.title = lang === 'es' ? 'Movimiento reducido: usa anterior y siguiente' : 'Reduced motion: use previous and next';
      play.onclick = () => { if (fxRoute.playing) pauseRoute(); else { fxRoute.playing = true; if (fxRoute.index === fxRoute.edges.length - 1) seekRoute(0); renderRoute(); scheduleRoute(); } };
      const next = face(btn(fxRail, '', lang === 'es' ? 'Relación siguiente' : 'Next relationship'), 'next');
      next.disabled = fxRoute.index === fxRoute.edges.length - 1; next.onclick = () => { pauseRoute(); seekRoute(fxRoute.index + 1); };
      const label = h('span', 'gx-ex-caption', null, fxRail); label.setAttribute('aria-live', 'polite');
      label.textContent = `${fxRoute.index + 1} / ${fxRoute.edges.length} · ${M.get(e.from).label} → ${M.get(e.to).label}${e.label ? ' · ' + e.label : ''}`;
      face(btn(fxRail, '', lang === 'es' ? 'Cerrar ruta' : 'Close route'), 'close').onclick = stopRoute;
      if (active >= 0) { const b = fxRail.querySelectorAll('button')[active]; (b && !b.disabled ? b : play).focus(); }
    }
    function seekRoute(index) {
      if (!fxRoute || S.dead) return;
      fxRoute.index = Math.floor(fxNumber(index, 0, 0, fxRoute.edges.length - 1));
      const e = fxRoute.edges[fxRoute.index];
      const shown = fxConfig().trail ? fxRoute.edges.slice(0, fxRoute.index + 1) : [e];
      fxFocus = { nodes: [...new Set(shown.flatMap(x => [x.from, x.to]))], edges: shown.map(x => x.id), messages: shown.map(x => x.id) };
      if (S.view === 'graph') setFocusSet(fxFocus.nodes, fxFocus.edges); else litSeq(fxFocus.messages);
      refreshEffects(); renderRoute(); scheduleRoute();
      host.dispatchEvent(new CustomEvent('gx:route', { detail: { index: fxRoute.index, edge: e.id, total: fxRoute.edges.length } }));
    }
    function playRoute(ids, options) {
      if (S.dead || !Array.isArray(ids)) return false;
      const byId = new Map(routeEdges().map(e => [e.id, e]));
      // La lista es explícita: no inventa causalidad, tiempos ni una ruta entre ramas.
      const edges = ids.map(id => byId.get(id));
      if (!edges.length || edges.some(e => !e || !M.has(e.from) || !M.has(e.to))) return false;
      closeInsights(); stopRoute();
      fxRoute = { edges, index: 0, playing: !(options && options.autoplay === false) && !(fxMedia && fxMedia.matches), interval: fxNumber(options && options.interval, 1800, 400, 30000) };
      seekRoute(0); return true;
    }
    function stopRoute() {
      clearTimeout(fxTimer); fxTimer = 0; fxRoute = null; fxFocus = null;
      if (!S.dead) {
        const f = (G.steps[S.tour] || {}).focus;
        if (S.view === 'graph') { if (f) setFocusSet(f.nodes, f.edges); else { stepSet = null; applyHighlight(); } }
        else litSeq(f && f.messages);
      }
      renderRoute(); refreshEffects();
    }
    function closeMatrix() {
      if (!fxMatrix) return;
      fxMatrix.remove(); fxMatrix = null;
      if (fxMatrixButton) fxMatrixButton.focus();
      refreshEffects(); scheduleRoute();
    }
    function showMatrix() {
      if (S.dead || !fxConfig().matrix || fxMatrix) return false;
      closeInsights();
      clearEffects(); clearTimeout(fxTimer); fxTimer = 0;
      fxMatrix = h('section', 'gx-ex-matrix', null, stage);
      fxMatrix.setAttribute('aria-label', lang === 'es' ? 'Matriz de relaciones' : 'Relationship matrix');
      const head = h('div', 'gx-ex-matrix-head', null, fxMatrix);
      const title = h('strong', null, null, head); title.textContent = lang === 'es' ? 'Relaciones · origen ↓ destino →' : 'Relationships · source ↓ target →';
      const close = face(btn(head, '', lang === 'es' ? 'Cerrar matriz' : 'Close matrix'), 'close'); close.onclick = closeMatrix;
      const search = h('input', 'gx-ex-search', null, fxMatrix); search.type = 'search'; search.placeholder = lang === 'es' ? 'Filtrar nodos…' : 'Filter nodes…'; search.setAttribute('aria-label', search.placeholder);
      const nav = h('div', 'gx-ex-matrix-head', null, fxMatrix), body = h('div', 'gx-ex-matrix-body', null, fxMatrix);
      const edges = routeEdges(), pairs = new Map(), connected = new Set();
      edges.forEach(e => { connected.add(e.from); connected.add(e.to); const k = JSON.stringify([e.from, e.to]); if (!pairs.has(k)) pairs.set(k, []); pairs.get(k).push(e); });
      const nodes = [...M.values()].filter(n => connected.has(n.id) || (!n.isLane && !n.children.length && n.id !== ROOTS));
      let offset = 0, column = 0;
      function draw() {
        const q = search.value.toLocaleLowerCase(), filtered = nodes.filter(n => `${n.label} ${n.id}`.toLocaleLowerCase().includes(q));
        const page = filtered.slice(offset, offset + 24), columns = filtered.slice(column, column + 24);
        nav.innerHTML = ''; body.innerHTML = '';
        const prev = btn(nav, '↑', lang === 'es' ? 'Página anterior' : 'Previous page'); prev.disabled = offset === 0; prev.onclick = () => { offset -= 24; draw(); };
        const count = h('span', null, null, nav); count.textContent = `${lang === 'es' ? 'Filas' : 'Rows'} ${filtered.length ? offset + 1 : 0}–${Math.min(offset + 24, filtered.length)} / ${filtered.length}`;
        const next = btn(nav, '↓', lang === 'es' ? 'Página siguiente' : 'Next page'); next.disabled = offset + 24 >= filtered.length; next.onclick = () => { offset += 24; draw(); };
        const left = btn(nav, '←', lang === 'es' ? 'Columnas anteriores' : 'Previous columns'); left.disabled = !column; left.onclick = () => { column -= 24; draw(); };
        const cols = h('span', null, null, nav); cols.textContent = `${lang === 'es' ? 'Columnas' : 'Columns'} ${filtered.length ? column + 1 : 0}–${Math.min(column + 24, filtered.length)} / ${filtered.length}`;
        const right = btn(nav, '→', lang === 'es' ? 'Columnas siguientes' : 'Next columns'); right.disabled = column + 24 >= filtered.length; right.onclick = () => { column += 24; draw(); };
        const table = h('table', null, null, body), caption = h('caption', null, null, table);
        caption.textContent = lang === 'es' ? 'Filas y columnas paginadas independientemente. Cada celda cuenta relaciones explícitas, no volumen.' : 'Rows and columns paged independently. Each cell counts explicit relationships, not volume.';
        const tr = h('tr', null, null, h('thead', null, null, table)); h('th', null, null, tr);
        columns.forEach(n => { const th = h('th', null, null, tr); th.scope = 'col'; th.textContent = n.label; });
        const tbody = h('tbody', null, null, table);
        page.forEach(a => {
          const row = h('tr', null, null, tbody), th = h('th', null, null, row); th.scope = 'row'; th.textContent = a.label;
          columns.forEach(b => {
            const cell = h('td', null, null, row), list = pairs.get(JSON.stringify([a.id, b.id]));
            if (!list) { cell.textContent = '·'; return; }
            const label = `${a.label} → ${b.label}: ${list.map(e => e.label || e.id).join(', ')}`;
            const button = btn(cell, String(list.length), label, 'gx-ex-cell'); button.setAttribute('aria-label', label);
            button.onclick = () => { closeMatrix(); playRoute(list.map(e => e.id), { autoplay: false }); };
          });
        });
      }
      search.oninput = () => { offset = 0; column = 0; draw(); };
      fxMatrix.onkeydown = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); closeMatrix(); } };
      draw(); close.focus(); return true;
    }
    function effectVisibility() {
      if (S.dead) return;
      if (document.hidden || !fxVisible || fxMedia && fxMedia.matches) stopInsightMotion(true);
      if (fxMedia && fxMedia.matches) pauseRoute();
      if (!fxMoving()) { if (fxFrame) cancelAnimationFrame(fxFrame); fxFrame = 0; clearTimeout(fxTimer); fxTimer = 0; }
      else { refreshEffects(); scheduleRoute(); }
    }
    const fxObserver = global.IntersectionObserver ? new IntersectionObserver(entries => { fxVisible = entries[0].isIntersecting; effectVisibility(); }) : null;
    if (fxObserver) fxObserver.observe(host);
    document.addEventListener('visibilitychange', effectVisibility);
    if (fxMedia && fxMedia.addEventListener) fxMedia.addEventListener('change', effectVisibility);

    const initial = spec.initialDepth != null ? spec.initialDepth : Math.min(1, G.maxDepth);
    setDepthSet(initial);
    /* las cuentas de una carpeta (ficheros y subcarpetas), si el JSON no las trae */
    for (const n of M.values()) if (n.children.length && !n.isLane && n.tree == null && n.shape && /^folder/.test(n.shape)) {
      let files = 0, dirs = 0; const w = id => M.get(id).children.forEach(c => { if (M.get(c).children.length) { dirs++; w(c); } else files++; }); w(n.id);
      n.tree = { files, dirs };
    }

    /* --- pestañas de vista --- */
    const tabBtns = [];
    const mkTab = (id, label) => { const b = face(btn(tabs, '', label, 'gx-tab'), id === 'graph' ? 'graph' : 'seq', esc(label)); b.dataset.view = id; b.onclick = () => showView(id); tabBtns.push(b); };
    /* Solo secuencia: `graphTab: false` quita la vista de grafo (las piezas son
       solo participantes) y `initialView` elige el flujo con el que se abre. */
    const graphTab = spec.graphTab !== false || !G.flows.length;
    const homeView = (spec.initialView && G.flows.some(f => 'flow:' + f.id === spec.initialView)) ? spec.initialView
      : (graphTab ? 'graph' : 'flow:' + G.flows[0].id);
    if (graphTab) mkTab('graph', T.graph);
    G.flows.forEach(f => mkTab('flow:' + f.id, f.title || f.id));
    if (tabBtns.length < 2) tabs.style.display = 'none';
    if (!graphTab) host.classList.add('gx-seqonly');
    if (spec.title) {
      const t = h('div', 'gx-title', esc(spec.title)), norm = x => fold(x).replace(/\s+/g, ' ').trim(); bar.insertBefore(t, tabs);
      /* si la página ya lo lleva de titular, aquí sobra (a pantalla completa vuelve) */
      if ([...document.querySelectorAll('h1,h2')].some(e => norm(e.textContent) === norm(spec.title))) host.classList.add('gx-titled');
    }

    /* --- profundidad --- */
    G.levels.forEach((lv, i) => {
      /* sin nombres propios, un «1 · 2 · 3» suelto no dice qué es: el primero lleva la palabra */
      const own = spec.levels && spec.levels.length;
      const b = btn(depthSeg, own || i ? lv.label : `${T.level} ${lv.label}`, own ? `${T.depth}: ${lv.label}` : `${T.level} ${lv.label}`, 'gx-seg-b');
      b.dataset.depth = lv.depth != null ? lv.depth : i;
      b.onclick = () => { dropFocus(); setDepthSet(+b.dataset.depth); relayout({ fit: true }); };
    });
    if (G.levels.length < 2) depthSeg.style.display = 'none';
    function setDepthSet(d) {
      S.expanded = new Set();
      for (const n of M.values()) if (n.children.length && n.depth < d) S.expanded.add(n.id);
      if (spec.collapsed) spec.collapsed.forEach(id => S.expanded.delete(id));
    }
    function currentDepth() {
      for (let d = 0; d <= G.maxDepth; d++) {
        let ok = true;
        for (const n of M.values()) if (n.children.length && (n.depth < d) !== S.expanded.has(n.id)) { ok = false; break; }
        if (ok) return d;
      }
      return -1;
    }
    function syncDepthUI() {
      const d = currentDepth();
      depthSeg.querySelectorAll('.gx-seg-b').forEach(b => { const on = +b.dataset.depth === d; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    }
    if (![...M.values()].some(n => n.children.length && !n.isLane)) bExpand.style.display = bCollapse.style.display = 'none';
    bExpand.onclick = () => { dropFocus(); setDepthSet(G.maxDepth + 1); relayout({ fit: true }); };
    bCollapse.onclick = () => { dropFocus(); setDepthSet(0); relayout({ fit: true }); };

    /* --- grafo visible: arista elevada al contenedor visible más cercano --- */
    function computeVisible() {
      const vis = new Set(), hidden = new Map(), pruned = new Set();
      /* Con un filtro que poda (`focus.prune`), de cada pieza abierta solo se ven los hijos que están
         en una ruta referenciada; el resto se cuenta en `hidden` y el layout pone «··· N más» en su lugar.
         Una pieza referenciada, una que el usuario ha pedido ver entera o una ajena al filtro se ve entera. */
      const F = S.focus && S.focus.prune ? S.focus : null;
      const walk = id => {
        vis.add(id); const n = M.get(id);
        if (!n.children.length || !S.expanded.has(id)) return;
        const all = !F || F.ids.has(id) || S.unpruned.has(id) || !F.keep.has(id);
        n.children.forEach(c => { if (all || F.keep.has(c)) walk(c); else { pruned.add(c); hidden.set(id, (hidden.get(id) || 0) + 1); } });
      };
      /* las raíces que no llevan a nada referenciado se cuentan en una pastilla propia (clave ROOTS) */
      G.roots.forEach(r => { if (!F || F.keep.has(r) || !F.keep.size || S.unpruned.has(ROOTS)) walk(r); else hidden.set(ROOTS, (hidden.get(ROOTS) || 0) + 1); });
      /* Una arista sube al antepasado visible: una pieza plegada sigue representando lo que lleva dentro.
         Lo que el filtro poda no lo representa nadie (lo cuenta «··· N más»): si su arista subiera al
         padre, el filtro dibujaría líneas hacia lo que acaba de esconder. Tampoco se dibuja si el filtro
         ha ocultado su raíz entera. */
      const rep = id => { let x = id; while (x != null && !vis.has(x)) { if (pruned.has(x)) return null; x = M.get(x).parent; } return x; };
      const agg = new Map();
      for (const e of G.edges) {
        const a = rep(e.from), b = rep(e.to);
        if (a == null || b == null) continue;
        if (a === b || isAncestor(M, a, b) || isAncestor(M, b, a)) continue;
        /* dos relaciones de UML distintas entre las mismas piezas (hereda y además se asocia) son dos líneas,
           cada una con sus puntas; al plegar, lo que sube a un contenedor se agrupa como siempre */
        const sig = e.rel && e.from === a && e.to === b ? e.rel : '';
        const k = a + '\u0000' + b + '\u0000' + sig;
        if (!agg.has(k)) agg.set(k, { id: 'v:' + a + '>' + b + (sig ? '~' + sig : ''), from: a, to: b, list: [] });
        agg.get(k).list.push(e);
      }
      const vedges = [...agg.values()].map(v => {
        const rank = Math.max(...v.list.map(e => DELTA_RANK[e.delta] || 0));
        const lead = v.list.slice().sort((x, y) => ((y.emphasis === 'hero') - (x.emphasis === 'hero')) || ((DELTA_RANK[y.delta] || 0) - (DELTA_RANK[x.delta] || 0)))[0];
        return Object.assign(v, {
          delta: lead.delta && DELTA_RANK[lead.delta] === rank ? lead.delta : (rank === 3 ? 'added' : rank === 2 ? 'modified' : 'unchanged'),
          kind: lead.kind, animated: v.list.some(e => e.animated), hero: v.list.some(e => e.emphasis === 'hero'),
          muted: v.list.every(e => e.emphasis === 'muted'),
          lifted: v.list.some(e => e.from !== v.from || e.to !== v.to),
          line: (ls => (ls.size === 1 ? [...ls][0] : 'solid'))(new Set(v.list.map(lineOf))),
          rel: (rs => (rs.size === 1 ? [...rs][0] : null))(new Set(v.list.map(e => e.rel || null))),
          label: v.list.length > 1 ? (lead.label ? `${lead.label} +${v.list.length - 1}` : `×${v.list.length}`) : (lead.label || '')
        });
      });
      return { vis, vedges, rep, hidden };
    }

    /* Vistas estructurales: otro encuadre del modelo, con las mismas formas y colores. */
    let insight = null, insightFrame = 0, insightDone = null, insightFinish = null, insightButton = null;
    let insightOptions = opts.insights !== undefined ? opts.insights : spec.insights;
    const insightCache = new Map();
    function stopInsightMotion(finish) {
      if (finish && insightFinish) insightFinish(); insightFinish = null;
      if (insightFrame) cancelAnimationFrame(insightFrame); insightFrame = 0;
      if (insightDone) { const done = insightDone; insightDone = null; done(); }
    }
    function closeInsights() {
      stopInsightMotion();
      if (!insight) return;
      insight.root.remove(); insight = null; host.classList.remove('gx-inspecting');
      refreshEffects(); if (insightButton) insightButton.focus();
    }
    function setInsights(config) {
      if (S.dead) return;
      insightOptions = config;
      if (!config || !config.motion) stopInsightMotion(true);
      if (insight) insight.controls.style.display = config && config.controls === false ? 'none' : '';
      if (config && !insightButton && LAYOUTS && LAYOUTS.relations) {
        insightButton = btn(tools, '', lang === 'es' ? 'Explorar estructura' : 'Explore structure', 'gx-insight-toggle');
        face(insightButton, 'insight', esc(insightButton.title)); insightButton.dataset.desc = T.d_insight; placeTools();
        insightButton.onclick = () => explore({ source: insightModel().nodes.some(n => n.id === S.selected) ? S.selected : undefined });
      }
      if (!config && insightButton) { insightButton.remove(); insightButton = null; }
      if (config === false) closeInsights();
    }
    function insightModel() {
      const key = S.view, cached = insightCache.get(key); if (cached) return cached;
      const edges = (S.view === 'graph' ? G.edges : S.seq ? S.seq.f.messages.filter(e => e.from && e.to) : []).slice();
      const endpoints = new Set(edges.flatMap(e => [e.from, e.to]));
      const participants = new Set(S.seq ? (S.seq.f.participants || []).map(p => p.node) : []);
      const nodes = [...M.values()].filter(n => endpoints.has(n.id) || (S.view === 'graph' ? !n.isLane && !n.children.length : participants.has(n.id)));
      const data = { nodes, edges, index: LAYOUTS.relations(nodes, edges) }; insightCache.set(key, data); return data;
    }
    function insightControls(data, options, result) {
      const bar = insight.controls;
      const key = JSON.stringify([options.view, options.source, options.target, options.direction, options.exclude, options.onlyCycles, result.maxDepth]);
      if (insight.controlKey === key) { const input = bar.querySelector('input[type=range]'); if (input) input.value = result.hops; return; }
      insight.controlKey = key; bar.innerHTML = '';
      const es = lang === 'es';
      [['impact', es ? 'Ondas de alcance' : 'Reachability waves'], ['corridor', es ? 'Rutas mínimas' : 'Shortest paths'], ['cycles', es ? 'Grupos de ciclos' : 'Cycle groups']].forEach(([view, label]) => {
        const b = btn(bar, label, label, 'gx-tab' + (options.view === view ? ' on' : ''));
        b.setAttribute('aria-pressed', String(options.view === view)); b.onclick = () => explore(Object.assign({}, options, { view }));
      });
      function selectControl(key, title, blank) {
        const label = h('label', null, null, bar); label.appendChild(document.createTextNode(title + ' '));
        const select = h('select', null, null, label); select.setAttribute('aria-label', title);
        if (blank) { const option = h('option', null, null, select); option.value = ''; option.textContent = blank; }
        data.nodes.forEach(n => { const option = h('option', null, null, select); option.value = n.id; option.textContent = n.label; });
        select.value = key === 'exclude' ? (options.exclude || [])[0] || '' : options[key];
        select.onchange = () => { const value = key === 'exclude' ? (select.value ? [select.value] : []) : select.value; explore(Object.assign({}, options, { [key]: value })); };
      }
      if (options.view === 'cycles') {
        const all = btn(bar, result.onlyCycles ? (es ? 'Mostrar acíclicos' : 'Show acyclic') : (es ? 'Solo ciclos' : 'Cycles only'), es ? 'Cambiar alcance de ciclos' : 'Change cycle scope');
        all.onclick = () => explore(Object.assign({}, options, { onlyCycles: !result.onlyCycles }));
      }
      if (options.view !== 'cycles') selectControl('source', es ? 'Origen' : 'Source');
      if (options.view === 'corridor') selectControl('target', es ? 'Destino' : 'Target');
      selectControl('exclude', es ? 'Retirar del modelo' : 'Exclude from model', es ? 'Ninguno' : 'None');
      if (options.view === 'impact') {
        const label = h('label', null, null, bar); label.appendChild(document.createTextNode(es ? 'Saltos ' : 'Hops '));
        const input = h('input', null, null, label); input.type = 'range'; input.min = 0; input.max = result.maxDepth; input.value = result.hops; input.setAttribute('aria-label', es ? 'Saltos visibles' : 'Visible hops');
        input.oninput = () => explore(Object.assign({}, options, { hops: +input.value }));
        const reverse = btn(bar, options.direction === 'incoming' ? '←' : '→', es ? 'Invertir dirección de consulta' : 'Reverse query direction');
        reverse.onclick = () => explore(Object.assign({}, options, { direction: options.direction === 'incoming' ? 'outgoing' : 'incoming', hops: undefined }));
      }
      face(btn(bar, '', es ? 'Acercar' : 'Zoom in'), 'plus').onclick = () => zoomInsights(1.4);
      face(btn(bar, '', es ? 'Alejar' : 'Zoom out'), 'minus').onclick = () => zoomInsights(1 / 1.4);
      face(btn(bar, '', T.fit), 'fit').onclick = fitInsights;
      face(btn(bar, '', es ? 'Volver al diagrama original' : 'Back to original diagram'), 'close').onclick = closeInsights;
    }
    const insightBox = b => `${b.x} ${b.y} ${Math.max(1, b.w)} ${Math.max(1, b.h)}`;
    function fitInsights() {
      if (!insight) return;
      stopInsightMotion(true); insight.camera = Object.assign({}, insight.layout.bbox); insight.svg.setAttribute('viewBox', insightBox(insight.camera));
    }
    function zoomInsights(factor) {
      if (!insight) return;
      stopInsightMotion(true);
      const b = insight.camera, width = clamp(b.w / fxNumber(factor, 1, .25, 4), 80, 30000), ratio = width / b.w;
      insight.camera = { x: b.x + b.w * (1 - ratio) / 2, y: b.y + b.h * (1 - ratio) / 2, w: width, h: b.h * ratio };
      insight.svg.setAttribute('viewBox', insightBox(insight.camera));
    }
    function insightSummary(q) {
      const es = lang === 'es', cut = q.blocked.size ? (es ? ` · ${q.blocked.size} retirado(s) · ${q.lost.size} pierden conexión con el origen` : ` · ${q.blocked.size} excluded · ${q.lost.size} lose connection from source`) : '';
      if (q.view === 'cycles') return es ? `${q.cycleCount} grupos cíclicos · ${q.groups.length} componentes · ${q.nodes.size} elementos. Un ciclo estructural no implica un error.` : `${q.cycleCount} cyclic groups · ${q.groups.length} components · ${q.nodes.size} elements. Structural cycles do not imply errors.`;
      if (q.view === 'corridor') return (es ? `${q.distance == null ? 'Sin ruta' : `${q.distance} saltos · ${q.capped ? '≥' : ''}${q.paths} rutas mínimas`} · antes: ${q.baselineDistance == null ? 'sin ruta' : q.baselineDistance + ' saltos'}` : `${q.distance == null ? 'No path' : `${q.distance} hops · ${q.capped ? '≥' : ''}${q.paths} shortest paths`} · before: ${q.baselineDistance == null ? 'no path' : q.baselineDistance + ' hops'}`) + cut;
      return (es ? `${q.nodes.size} visibles · alcance ${q.reachable} de ${Math.max(0, q.total - 1)} · hasta ${q.hops} saltos · antes: ${q.reachableBefore}` : `${q.nodes.size} visible · reach ${q.reachable} of ${Math.max(0, q.total - 1)} · up to ${q.hops} hops · before: ${q.reachableBefore}`) + cut;
    }
    async function explore(options) {
      if (S.dead || insightOptions === false || !LAYOUTS || !LAYOUTS.relations) return null;
      const data = insightModel(); if (!data.nodes.length) return null;
      const o = Object.assign({ view: 'impact', source: data.nodes[0].id, target: data.nodes[data.nodes.length - 1].id, direction: 'outgoing' }, options || {});
      if (!o.source) o.source = data.nodes[0].id;
      const result = data.index.query(o); // valida antes de modificar la vista existente
      const layout = LAYOUTS.structural({ result, size: id => leafSize(M.get(id)), lang });
      stopInsightMotion(); stopRoute(); closeMatrix(); clearEffects();
      if (!insight) {
        const root = h('section', 'gx-insight', null, stage), controls = h('div', 'gx-insight-controls', null, root);
        const summary = h('div', 'gx-insight-summary', null, root); summary.setAttribute('role', 'status');
        const canvas = s('svg', { class: 'gx-insight-svg', role: 'group', 'aria-roledescription': T.diagram, tabindex: 0 }, root);
        const world = s('g', { class: 'gx-insight-world' }, canvas), decor = s('g', { 'aria-hidden': 'true' }, world), lines = s('g', null, world), cards = s('g', null, world), labels = s('g', null, world);
        const empty = h('p', 'gx-insight-empty', null, root);
        insight = { root, controls, summary, svg: canvas, world, decor, lines, cards, labels, empty, elements: new Map(), positions: new Map(), camera: layout.bbox, layout, result, options: o };
        const help = h('small', 'gx-insight-help', null, root); help.textContent = lang === 'es' ? 'Selecciona una pieza para investigar desde ella · Mayús + clic fija el destino · arrastra para mover · Ctrl/⌘ + rueda para zoom. Alcance estructural, no probabilidad ni tiempo de ejecución.' : 'Select an element to explore from it · Shift + click sets the target · drag to pan · Ctrl/⌘ + wheel to zoom. Structural reachability, not probability or execution time.';
        let drag = null;
        canvas.addEventListener('pointerdown', ev => { if (ev.button !== 0 || ev.target.closest('.gx-node')) return; stopInsightMotion(true); drag = { x: ev.clientX, y: ev.clientY, camera: Object.assign({}, insight.camera) }; canvas.setPointerCapture && canvas.setPointerCapture(ev.pointerId); });
        canvas.addEventListener('pointermove', ev => { if (!drag || !insight) return; const r = canvas.getBoundingClientRect(); const scale = Math.max(drag.camera.w / (r.width || 900), drag.camera.h / (r.height || 500)); insight.camera = Object.assign({}, drag.camera, { x: drag.camera.x - (ev.clientX - drag.x) * scale, y: drag.camera.y - (ev.clientY - drag.y) * scale }); canvas.setAttribute('viewBox', insightBox(insight.camera)); });
        ['pointerup', 'pointercancel'].forEach(type => canvas.addEventListener(type, () => { drag = null; }));
        canvas.addEventListener('wheel', ev => {
          if (!(ev.ctrlKey || ev.metaKey) || !insight) return; ev.preventDefault(); stopInsightMotion(true);
          zoomInsights(clamp(Math.exp(-ev.deltaY * .002), .8, 1.25));
        }, { passive: false });
        canvas.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.stopPropagation(); closeInsights(); } else if (ev.key === '+' || ev.key === '=') zoomInsights(1.4); else if (ev.key === '-') zoomInsights(1 / 1.4); else if (ev.key === '0') fitInsights(); });
        host.classList.add('gx-inspecting');
      }
      const current = insight, config = typeof insightOptions === 'object' && insightOptions || {}, previous = new Map(current.positions), oldCamera = Object.assign({}, current.camera);
      current.result = result; current.options = o; current.layout = layout;
      insightControls(data, o, result); current.controls.style.display = config.controls === false ? 'none' : '';
      current.summary.textContent = insightSummary(result); current.svg.setAttribute('aria-label', current.summary.textContent);
      current.empty.textContent = result.nodes.size ? '' : result.view === 'cycles' ? (lang === 'es' ? 'No se detectan ciclos dirigidos en este modelo.' : 'No directed cycles detected in this model.') : lang === 'es' ? 'No hay elementos en esta consulta. Cambia los extremos o restablece el elemento retirado.' : 'No elements match this query. Change endpoints or restore the excluded element.';
      current.empty.hidden = !!result.nodes.size;
      current.decor.innerHTML = ''; layout.deco.forEach(t => toSVG(t, current.decor)); current.lines.innerHTML = ''; current.labels.innerHTML = '';
      for (const [id, el] of current.elements) if (!result.nodes.has(id)) { el.remove(); current.elements.delete(id); }
      for (const id of result.nodes) {
        let el = current.elements.get(id);
        if (!el) {
          const n = M.get(id); el = makeLeaf(n, layout.rects.get(id)); current.cards.appendChild(el); current.elements.set(id, el);
          // La consulta no cambia los controles de expansión/detalle del diagrama original.
          el.querySelectorAll('.gx-exp,.gx-det,.gx-fpill').forEach(part => part.remove());
          const choose = ev => { ev.stopPropagation(); const next = Object.assign({}, current.options, ev.shiftKey ? { view: 'corridor', target: id, hops: undefined } : { view: 'impact', source: id, hops: undefined }); explore(next); };
          el.addEventListener('click', choose); el.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); choose(ev); } });
          const title = s('title', null, el); title.textContent = String(n.summary || n.label);
        }
        el.classList.toggle('sel', id === o.source); el.classList.toggle('lit', result.view === 'corridor' && id === o.target);
      }
      const lines = result.edges.map((e, i) => {
        const v = Object.assign({}, e, { list: [e], lifted: false, hero: false, muted: false, label: '' });
        const rendered = makeEdge(v, { d: 'M0,0L0,0' }); rendered.g.classList.add('gx-insight-edge');
        rendered.g.querySelectorAll('.gx-eflow').forEach(el => el.remove());
        const title = s('title', null, rendered.g); title.textContent = `${M.get(e.from).label} → ${M.get(e.to).label}${e.label ? ': ' + e.label : ''}`;
        current.lines.appendChild(rendered.g);
        return { e, el: rendered.g, index: i };
      });
      const edgePath = (e, positions, index) => {
        const a = positions.get(e.from), b = positions.get(e.to); if (!a || !b) return '';
        const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 }, bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
        if (e.from === e.to) return `M${ac.x},${a.y} C${ac.x - a.w},${a.y - 90} ${ac.x + a.w},${a.y - 90} ${ac.x + 8},${a.y}`;
        const dx = bc.x - ac.x, dy = bc.y - ac.y, length = Math.max(1, Math.hypot(dx, dy));
        const bend = result.view === 'corridor' ? 0 : 28 + index % 3 * 10;
        const mid = { x: (ac.x + bc.x) / 2 - dy / length * bend, y: (ac.y + bc.y) / 2 + dx / length * bend };
        const clip = (id, r, center) => {
          const n = M.get(id), hull = SHP && hasShape(n) && SHP.hull(n, r.w, r.h);
          const shape = hull || { poly: [[0, 0], [r.w, 0], [r.w, r.h], [0, r.h]] };
          const p = SHP && SHP.hit(shape, { x: mid.x - r.x, y: mid.y - r.y }, { x: center.x - r.x, y: center.y - r.y });
          return p ? { x: p.x + r.x, y: p.y + r.y } : center;
        };
        const start = clip(e.from, a, ac), end = clip(e.to, b, bc);
        return `M${start.x},${start.y} Q${mid.x},${mid.y} ${end.x},${end.y}`;
      };
      function frame(t) {
        const positions = new Map();
        for (const [id, r] of layout.rects) {
          const from = previous.get(id) || previous.get(o.source) || { x: r.x, y: r.y, w: r.w, h: r.h };
          const at = lerpRect(from, r, t); positions.set(id, at); placeLeaf(current.elements.get(id), at, M.get(id));
        }
        current.positions = positions;
        lines.forEach(({ e, el, index }) => { const d = edgePath(e, positions, index); el.querySelectorAll('path').forEach(p => p.setAttribute('d', d)); });
        current.camera = lerpRect(oldCamera, layout.bbox, t); current.svg.setAttribute('viewBox', insightBox(current.camera));
      }
      const duration = config.motion && !(fxMedia && fxMedia.matches) && !document.hidden && fxVisible && result.nodes.size + result.edges.length <= fxNumber(config.maxAnimated, 180, 0, 2000) ? fxNumber(config.duration, 650, 100, 2000) : 0;
      await new Promise(resolve => {
        if (!duration || !previous.size) { frame(1); resolve(); return; }
        let start = null; insightDone = resolve; insightFinish = () => frame(1);
        const tick = time => { if (insight !== current || S.dead) { stopInsightMotion(); return; } if (start == null) start = time; const t = Math.min(1, (time - start) / duration); frame(t * t * (3 - 2 * t)); if (t < 1) insightFrame = requestAnimationFrame(tick); else { insightFrame = 0; insightDone = null; insightFinish = null; resolve(); } };
        insightFrame = requestAnimationFrame(tick);
      });
      if (insight === current && current.result === result) host.dispatchEvent(new CustomEvent('gx:insight', { detail: result }));
      return result;
    }

    /* --- tamaños --- */
    /* en un layout plano (el árbol) una pieza abierta sigue siendo una tarjeta: no envuelve a sus hijos */
    const isGroup = id => { if (FLAT) return false; const n = M.get(id); return n.children.length > 0 && S.expanded.has(id) && S.visible.has(id); };
    /* Tarjetas más estrechas y más altas: el título parte en dos líneas antes que ensanchar
       la caja, así cuatro piezas enlazadas caben en pantalla sin bajar el zoom. */
    const CARD_MIN = 140, CARD_MAX = 212;
    const cardIcon = n => SHP ? SHP.iconSize(n, 28, 44) : 28;
    /* Reparte un texto en líneas de como mucho `max` px sin perder nada: corta en espacios y separadores
       (rutas, `Clase#método`) y parte una palabra solo si no cabe entera. `max1` es el ancho de la primera
       línea (al lado va la etiqueta del cambio). Pasado `cap`, la última línea se recorta con … */
    function splitText(text, max, size, weight, mono, cap, max1) {
      const toks = String(text == null ? '' : text).split(/(?<=[\s#:_./-])/), out = [];
      const room = () => (out.length || max1 == null ? max : max1), W = t => textW(t.trimEnd(), size, weight, mono);
      let cur = '', broken = 0;
      const push = () => { if (cur.trim()) out.push(cur.trim()); cur = ''; };
      for (let t of toks) {
        if (W(cur + t) <= room()) { cur += t; continue; }
        push(); t = t.trimStart();
        while (W(t) > room()) {
          let lo = 1, hi = t.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (W(t.slice(0, m)) <= room()) lo = m; else hi = m - 1; }
          cur = t.slice(0, lo); t = t.slice(lo); push(); broken++;
        }
        cur = t;
      }
      push();
      if (!out.length) out.push('');
      if (out.length > cap) { const rest = out.splice(cap - 1).join(' '); out.push(fitText(rest, room(), size, weight, mono).replace(/…?$/, '…')); }
      out.broken = broken;
      return out;
    }
    const TITLE_LINES = 4, SUB_LINES = 3;
    /* La línea de debajo del título: el subtítulo o, si no hay, lo que la sitúa (cuántas piezas lleva, de qué forma parte) */
    function subOf(n) {
      if (n.subtitle) return n.subtitle;
      const par = n.parent != null ? M.get(n.parent) : null;
      return n.children.length ? nItems(n.children.length) : (par && !par.isLane ? par.label : n.kind === 'other' ? '' : kindName(n.kind));
    }
    /* El texto de una tarjeta (sin forma) de ancho `w`: título y subtítulo completos, en las líneas que hagan falta */
    function cardText(n, w) {
      const room = w - 38 - cardIcon(n), chip = n.delta && n.delta !== 'unchanged' ? textW(T.deltaShort[n.delta], 9.5, 700) + 16 : 0;
      const lines = splitText(n.label, room, 13, 600, false, TITLE_LINES, room - chip);
      const sub = n.subtitle ? splitText(n.subtitle, room, 11, 400, true, SUB_LINES) : [fitText(subOf(n), room, 11, 400, true)];
      /* la pastilla «+N» y los iconos de enlace van abajo a la derecha: si el subtítulo llega hasta ellos, una franja más */
      const foot = (n.children.length ? textW('+' + n.descendants, 10.5, 700) + 18 : 0) + Math.min((n.links || []).length, 3) * 15;
      const under = foot && !(n.stat && (n.stat.additions || n.stat.deletions)) && textW(sub[sub.length - 1], 11, 400, true) > room - foot ? 12 : 0;
      return { lines, sub, base: 64 + (lines.length - 1) * 16 + (sub.length - 1) * 14 + under };
    }
    /* Lo que ocupa cada tarjeta a su texto: el nombre en una línea si cabe en el ancho máximo; si no, repartido */
    function cardFit(n) {
      const PADX = 38 + cardIcon(n), chipW = n.delta && n.delta !== 'unchanged' ? textW(T.deltaShort[n.delta], 9.5, 700) + 16 : 0;
      const full = textW(n.label, 13, 600) + chipW + 6, sub = n.subtitle ? textW(n.subtitle, 11, 400, true) + 2 : 0;
      return clamp(Math.max(Math.min(full, CARD_MAX - PADX), Math.min(sub, CARD_MAX - PADX)) + PADX, CARD_MIN, CARD_MAX);
    }
    /* Todas las tarjetas miden lo mismo: una columna se lee alineada y no al largo de cada nombre. El ancho
       es el menor con el que los textos caben bien repartidos (los títulos en dos líneas, alguno en tres):
       una tarjeta más alta y estrecha deja que entren más piezas a un tamaño que se lea. Se calcula una vez
       con todas las piezas (no solo las visibles), para que abrir o plegar no cambie el ancho de las que ya
       están. `layout.cards: "fit"`: cada una a su texto. */
    let cardW = null;
    const evenCards = !(spec.layout && spec.layout.cards === 'fit');
    const evenWidth = () => {
      const cards = [...M.values()].filter(m => !m.isLane && !hasShape(m)), need = cards.map(cardFit), top = Math.max(CARD_MIN, ...need);
      for (const w of [148, 162, 176, 190]) {
        if (w >= top) break;
        let tall = 0;
        const ok = cards.every((m, i) => {
          if (need[i] <= w) return true;
          const t = cardText(m, w);
          if (t.lines.broken || t.sub.broken || t.lines.length > 3 || t.sub.length > 2 || /…$/.test(t.sub[t.sub.length - 1]) && m.subtitle && !/…$/.test(m.subtitle)) return false;
          if (t.lines.length + t.sub.length > 3) tall++;
          return true;
        });
        if (ok && tall <= cards.length * .25) return w;
      }
      return top;
    };
    function cardLayout(n) {
      if (hasShape(n)) return shapeLayout(n);
      if (n._card) return n._card;
      let w = cardFit(n);
      if (evenCards) {
        if (cardW == null) cardW = evenWidth();
        /* un nombre que cambia en vivo (graphx-fx) se reparte en más líneas en el siguiente layout */
        w = cardW;
      }
      const t = cardText(n, w), xh = FX ? FX.cardExtra(n) : 0;
      return (n._card = { w, h: t.base + xh, base: t.base, lines: t.lines, sub: t.sub, iconSize: cardIcon(n) });
    }
    /* La misma tarjeta con otro ancho (una celda de rejilla, la columna de un móvil): el texto se reparte de nuevo */
    function cardAt(n, w) {
      const cl = cardLayout(n); if (hasShape(n) || Math.abs(cl.w - w) < 1) return cl;
      const at = cl.at || (cl.at = new Map()), key = Math.round(w);
      if (!at.has(key)) { const t = cardText(n, w); at.set(key, Object.assign({}, cl, { w, h: t.base + cl.h - cl.base, base: t.base, lines: t.lines, sub: t.sub, at: null })); }
      return at.get(key);
    }
    /* `head`: el alto de la cabecera de la tarjeta, sin el detalle abierto (ahí se anclan las líneas del árbol) */
    function leafSize(n) { const c = cardLayout(n); return { w: c.w, h: c.h, head: c.lay ? SHP.headOf(n, c.lay) : c.h }; }

    /* --- formas (graphx-shapes.js): rombos, círculos, tablas, barras… --- */
    /* El módulo es opcional: sin él, toda pieza es una tarjeta. El contexto lleva lo que una forma
       necesita saber del diagrama entero (rango de fechas de un gantt, valor máximo de un sankey). */
    const SHP = global.GraphX && global.GraphX.shapes ? global.GraphX.shapes : null;
    const hasShape = n => !!(SHP && n.shape && SHP.has(n.shape) && !n.isLane);
    const shapeCtx = (() => {
      const toMs = v => { const t = typeof v === 'number' ? v : Date.parse(String(v).length === 10 ? v + 'T00:00:00Z' : String(v).replace(' ', 'T') + (/Z|[+-]\d\d:?\d\d$/.test(v) ? '' : 'Z')); return isNaN(t) ? null : t; };
      let lo = Infinity, hi = -Infinity, maxV = 0;
      for (const n of M.values()) {
        if (n.span) [n.span.start, n.span.end].forEach(v => { const t = v == null ? null : toMs(v); if (t != null) { lo = Math.min(lo, t); hi = Math.max(hi, t); } });
        if (typeof n.value === 'number') maxV = Math.max(maxV, n.value);
      }
      return { textW, dir: S.flow, span: lo < hi ? { min: lo, max: hi } : null, maxValue: maxV || 1, now: Date.now(), lang };
    })();
    /* La forma que toca ahora: una carpeta abierta en el árbol cambia a su `openShape`. Lo que cambia el
       dibujo (forma, detalle abierto, coincidencias del filtro) va en la firma: si cambia, se rehace. */
    const effShape = n => (FLAT && SHP && n.openShape && n.children.length && S.expanded.has(n.id) && SHP.has(n.openShape) ? n.openShape : n.shape);
    const shapeNode = n => { const sh = effShape(n); n = drawable(n); return sh === n.shape ? n : Object.assign({}, n, { shape: sh }); };
    const sigOf = n => `${S.flow}|${effShape(n)}|${FLAT && n.children.length && S.expanded.has(n.id) ? 'o' : ''}|${n._open ? 1 : 0}|${n._hits || 0}|${n._dense ? 1 : 0}|${n.labelSide || ''}`;
    function shapeLayout(n) {
      shapeCtx.dir = S.flow;
      const key = sigOf(n);
      if (n._card && n._card.key === key) return n._card;
      const lay = SHP.measure(shapeNode(n), shapeCtx);
      /* los extras de graphx-fx (sparkline, barra de progreso) van en una franja debajo de la forma */
      const xh = FX ? FX.shapeExtra(n, lay) : 0;
      return (n._card = { w: lay.w, h: lay.h + xh, xh, lines: [n.label], lay, dir: S.flow, key });
    }

    /* --- layout con ELK --- */
    let elk = null;
    /* ELK se lleva casi todo el tiempo de un layout, y el mismo grafo da siempre el mismo dibujo: se guardan los
       últimos (hasta unos 4 MB de texto). Volver a desplegar, girar y deshacer, o plegar y abrir salen de aquí. */
    const placed = new Map(), placing = new Map(); let placedSize = 0;
    async function place(graph) {
      const key = hash(JSON.stringify(graph)), hit = placed.get(key);
      if (hit) { placed.delete(key); placed.set(key, hit); return { res: JSON.parse(hit), key }; }
      /* encargado ya por adelantado (`ahead`) */
      if (placing.has(key)) return { res: await placing.get(key), key };
      const job = elk.layout(graph); placing.set(key, job);
      let res; try { res = await job; } finally { placing.delete(key); }
      const text = JSON.stringify(res);
      if (text.length < 4e6 && !placed.has(key)) {
        placed.set(key, text); placedSize += text.length;
        for (const [k, t] of placed) { if (placedSize <= 4e6) break; placed.delete(k); placedSize -= t.length; }
      }
      return { res, key };
    }
    const strictLanes = (spec.layout && spec.layout.lanes) !== 'flow' && (spec.lanes || []).length > 1;
    /* `layout.cycles`: cómo se rompen los ciclos. "dfs" invierte solo las aristas de retorno de un
       recorrido en profundidad que empieza por las piezas escritas primero (como dagre, el layout de
       Mermaid); "order" invierte toda arista que apunte a una pieza anterior. Por defecto, la heurística de ELK. */
    const CYCLES = { dfs: 'DEPTH_FIRST', order: 'MODEL_ORDER', greedy: 'GREEDY' };
    const cycleStrategy = CYCLES[spec.layout && spec.layout.cycles] || null;
    const framed = () => S.frames && strictLanes && S.form !== 'column';
    if (!strictLanes) bFrames.style.display = 'none';
    bFrames.classList.toggle('on', S.frames);
    host.classList.toggle('gx-framed', framed());
    /* ELK (o un layout propio) lleva cada arista hasta la caja de la pieza, o de centro a centro;
       aquí se recorta hasta su contorno (el rombo, el círculo, el punto del commit) o, sin forma,
       hasta el borde de la caja, para que no se quede en el aire ni se meta dentro */
    function clipPaths(rects, paths, vedges, vis, exp) {
      if (!SHP) return;
      const clipEnd = (pts, i, j, id) => {
        const n = M.get(id), r = rects.get(id);
        if (!r) return;
        const open = exp.has(id) && n.children.some(c => vis.has(c));
        const xh = (n._card && n._card.xh) || 0;
        const hl = (!open && hasShape(n) && SHP.hull(n, r.w, r.h - xh)) || { poly: [[0, 0], [r.w, 0], [r.w, r.h - xh], [0, r.h - xh]] };
        const q = SHP.hit(hl, { x: pts[j].x - r.x, y: pts[j].y - r.y }, { x: pts[i].x - r.x, y: pts[i].y - r.y });
        if (q) pts[i] = { x: q.x + r.x, y: q.y + r.y };
      };
      for (const v of vedges) {
        const p = paths.get(v.id); if (!p || !p.pts || p.pts.length < 2) continue;
        /* de centro a centro, el punto de dentro no sirve de referencia: se recorta desde el otro extremo */
        clipEnd(p.pts, 0, 1, v.from); clipEnd(p.pts, p.pts.length - 1, p.pts.length - 2, v.to);
      }
    }
    /* layouts propios por tipo de diagrama (graphx-layouts.js), elegidos con `layout.mode` */
    const LAYOUTS = global.GraphX && global.GraphX.layouts ? global.GraphX.layouts : null;
    /* un JSON con `axes` y sin `layout.mode` se coloca sobre sus ejes */
    const wantMode = (spec.layout && spec.layout.mode) || (spec.axes ? 'axes' : null);
    const MODE = wantMode && LAYOUTS && LAYOUTS.has && LAYOUTS.has(wantMode) ? wantMode : null;
    /* Las rejillas automáticas pueden pasar a una columna en contenedores estrechos.
       Las coordenadas explícitas se respetan incluso si cambia el ancho. */
    const DASH = MODE === 'dashboard';
    /* un tablero (graphx-panels.js) ya se hace a la medida del ancho: ni columna ni encuadre de lectura */
    const adaptive = !DASH && !!(LAYOUTS && LAYOUTS.frame) && !(spec.layout && spec.layout.adapt === false);
    const stackBelow = DASH ? spec.layout.stackBelow ?? 640 : MODE === 'grid' && !G.roots.some(id => M.get(id).grid) && (spec.layout.stackBelow || (adaptive && 560));
    let stacked = false;
    const FLAT = !!(MODE && LAYOUTS.flat && LAYOUTS.flat(MODE));
    /* en el árbol, el botón de orientación cambia entre sangrado (↓, como `tree`) y columnas (→) */
    /* un layout propio no tiene marcos de carril: los carriles, si los hay, los coloca él */
    if (MODE) { host.classList.add('gx-mode-' + MODE); if (!FLAT) bDir.style.display = 'none'; S.frames = false; bFrames.style.display = 'none'; host.classList.remove('gx-framed'); }
    if (FLAT) { host.classList.add('gx-flat'); if (spec.direction !== 'right') S.dir = S.flow = 'down'; }
    /* De qué depende el layout además de los datos: si cambia con el tamaño del lienzo, se recoloca */
    const flowDown = () => S.flow === 'down';
    function formKey() {
      const v = viewSize();
      if (!sized()) return '';
      if (FLAT) return '';
      if (DASH) return `d${Math.round(v.w / 32)}`;
      if (stackBelow && !(adaptive && v.w < stackBelow)) return v.w < stackBelow ? 'stack' : 'grid';
      return !adaptive ? '' : isNarrow(v) ? `n${Math.round(v.w / 24)}` : `${Math.round(v.w / 90)}x${Math.round(v.h / 90)}`;
    }
    /* La etiqueta de una arista en varias líneas: a lo largo, abriría un hueco de su ancho entre dos columnas */
    const labelBox = text => {
      const w = textW(text, 11, 500), lines = w <= 128 ? [String(text)] : splitText(text, Math.max(104, Math.min(150, w / Math.min(3, Math.ceil(w / 140)) * 1.12)), 11, 500, false, 4);
      return { lines, w: Math.ceil(Math.max(...lines.map(l => textW(l, 11, 500)))) + 16, h: 20 + (lines.length - 1) * 13 };
    };
    async function layout(vis, vedges, hidden, keep) {
      S.formKey = formKey();
      /* foto del estado: la segunda pasada de ELK ocurre tras un await, y para entonces otra
         acción (Detener, un paso nuevo) puede haber cambiado lo que está abierto */
      const exp = new Set(S.expanded);
      if (MODE) {
        stacked = !!stackBelow && viewSize().w < stackBelow;
        const v = viewSize(), gap = isNarrow(v) ? 8 : 26, k = readK(v), sizeAt = (id, w) => { const n = M.get(id), z = leafSize(n); if (!w || hasShape(n) || w <= z.w) return z; const c = cardAt(n, w); return { w: c.w, h: c.h, fill: true }; };
        const view = DASH ? v : adaptive && sized() ? { w: (v.w - 2 * gap) / k, h: (v.h - 2 * gap) / k, narrow: isNarrow(v) } : null;
        const out = LAYOUTS[MODE]({ stacked, view, M, roots: G.roots, vis, exp, vedges, size: sizeAt, textW, spec, now: Date.now(), cvar: id => (M.get(id) || {}).cvar || null, lang, dir: S.flow, hidden: hidden || new Map(), rootsKey: ROOTS });
        vedges.forEach(v => { v.back = false; });
        clipPaths(out.rects, out.paths, vedges, vis, exp);
        return { rects: out.rects, paths: out.paths, bbox: out.bbox, deco: out.deco || [], wires: out.wires || [], heads: out.heads || null, order: out.order || null, pos: out.pos || null, grow: !!(out.grow && view && view.narrow) };
      }
      return fitLayout(vis, vedges, exp, keep);
    }
    /* Un grafo se puede colocar de varias maneras; aquí se elige la que mejor se lee en el lienzo que hay.
       La primera es la de siempre: si el diagrama entero se lee así, no se prueba ninguna más. Si no, se va
       de lo que menos lo cambia a lo que más: huecos ajustados, el recorrido partido en varias filas (o
       columnas) en la misma dirección y, solo si quien lo escribió no fijó la orientación, la otra
       orientación. Una alternativa tiene que ganar con holgura a la anterior. `layout.adapt: false` lo apaga. */
    const freeDir = !spec.direction || !!(spec.layout && spec.layout.orient === 'auto');
    const picks = new Map();
    async function fitLayout(vis, vedges, exp, keep) {
      const my = S.layoutId, v = viewSize(), dir0 = S.dir, t0 = now();
      const run = async (o, back) => {
        S.flow = o.dir; S.form = o.form || '';
        const L = o.form ? inColumns(vis, vedges, exp, o.form, v) : await elkLayout(vis, vedges, exp, o, back);
        L.dir = o.dir; L.form = o.form || ''; L.plan = o; return L;
      };
      /* al abrir o plegar una pieza se conserva la forma que ya tenía el diagrama */
      if (keep && S.plan) return run(S.plan);
      /* en un móvil el diagrama se lee bajando, como la página: una columna en el orden del recorrido */
      const phone = adaptive && sized() && isNarrow(v) && LAYOUTS.columns && !(S.dirPinned && dir0 === 'right');
      if (phone && [...vis].filter(id => !isOpen(id, vis, exp)).length > 4) return run(S.plan = { dir: 'down', form: 'column' });
      S.plan = { dir: dir0 };
      const k = readK(v), pad = isNarrow(v) ? 10 : 26, W = v.w - 2 * pad, H = v.h - 2 * pad, aspect = Math.max(.5, W / H);
      const other = dir0 === 'down' ? 'right' : 'down', plans = [[{ dir: dir0, tight: 1 }, 1]];
      /* carriles: cada uno, del ancho de una tarjeta, con su recorrido hacia abajo */
      if (strictLanes && dir0 === 'right' && LAYOUTS.columns) plans.push([{ dir: 'right', form: 'lanes' }, 1]);
      if (!strictLanes) plans.push([{ dir: dir0, tight: 1, wrap: aspect }, .86]);
      if (freeDir && !S.dirPinned) { plans.push([{ dir: other, tight: 1 }, .84]); if (!strictLanes) plans.push([{ dir: other, tight: 1, wrap: aspect }, .74]); }
      /* uno grande no va a caber entero: si hay workers para ello, las dos primeras alternativas se calculan a la vez */
      const wide = adaptive && sized() && !phone && elk && elk.wide && elk.wide() > 2 && vis.size >= 100;
      const first = run(S.plan);
      if (wide) { plans.filter(([o]) => !o.form).slice(0, 2).forEach(([o]) => elkLayout(vis, vedges, exp, o, 'ahead')); S.flow = dir0; S.form = ''; }
      const base = await first;
      if (!adaptive || !sized()) return base;
      if (phone && Math.min(W / base.bbox.w, H / base.bbox.h) < k * READ_OK) return run(S.plan = { dir: 'down', form: 'column' });
      const zoom = L => { S.flow = L.dir; S.form = L.form; const b = boundsOf(L); return Math.min(W / b.w, H / b.h) / k; };
      const area = L => { S.flow = L.dir; S.form = L.form; const b = boundsOf(L); return Math.min(1, W / (b.w * k)) * Math.min(1, H / (b.h * k)); };
      /* ya se eligió para este mismo dibujo y este lienzo: la misma, sin probar las demás */
      const pickKey = [base.key, Math.round(W), Math.round(H), S.dirPinned].join(), was = picks.get(pickKey);
      if (was) return was.plan ? run(S.plan = was.plan, was.back) : base;
      let best = base, z = zoom(base), score = Math.min(z, 1.05) + area(base);
      /* un grafo grande cuesta más de colocar: se prueba mientras no se note la espera */
      const budget = Math.max(260, (now() - t0) * 2.5);
      for (const [o, bias] of plans) {
        if (z >= .98 || my !== S.layoutId || now() - t0 > budget) break;
        let L; try { L = await run(o, o === plans[0][0] ? base.back : null); } catch (_) { continue; }
        const zl = zoom(L), sc = (Math.min(zl, 1.05) + area(L)) * bias;
        if (sc > score * 1.03) { best = L; z = zl; score = sc; }
      }
      S.flow = best.dir; S.form = best.form; S.plan = best.plan;
      vedges.forEach(e => { e.back = best.back.has(e.id); });
      if (my === S.layoutId) picks.set(pickKey, { plan: best === base ? null : best.plan, back: best.back });
      return best;
    }
    const isOpen = (id, vis, exp) => exp.has(id) && M.get(id).children.some(c => vis.has(c));
    /* Columnas de tarjetas (graphx-layouts): «column», una sola para todo; «lanes», una por carril */
    function inColumns(vis, vedges, exp, form, v) {
      const one = form === 'column', room = one && FX && FX.hasLoops && FX.hasLoops() ? 40 : 0;
      const L = LAYOUTS.columns({
        M, roots: G.roots, vis, exp, vedges, lanes: !one, framed: framed(), width: Math.min((v.w - 20) / readK(v) - 12, 420) - room,
        size: (id, w) => { const n = M.get(id), z = leafSize(n); if (!w || hasShape(n)) return z; const c = cardAt(n, Math.max(w, z.w)); return { w: c.w, h: c.h, fill: true }; },
        /* una pieza plegada con otras dentro asoma 8 px por debajo y por la derecha: la línea acaba ahí */
        over: id => (M.get(id).children.length && !hasShape(M.get(id)) && !isOpen(id, vis, exp) ? 8 : 0),
        label: text => { const b = labelBox(text); return { w: b.w, h: b.h }; }
      });
      clipPaths(L.rects, L.paths, vedges, vis, exp);
      /* el texto de un retraso («2 meses») va al lado de su línea: en el margen, la caja le hace sitio */
      vedges.forEach(v => {
        const e = v.list.length === 1 && v.list[0], txt = e && e.delay && (typeof e.delay === 'string' ? e.delay : e.delay.duration), q = txt && L.paths.get(v.id);
        if (!q || !q.pts) return;
        const half = textW(String(txt), 11, 500) + 20, xs = q.pts.map(p => p.x), x0 = Math.min(L.bbox.x, Math.min(...xs) - half), x1 = Math.max(L.bbox.x + L.bbox.w, Math.max(...xs) + half);
        L.bbox = Object.assign({}, L.bbox, { x: x0, w: x1 - x0 });
      });
      /* las insignias de los bucles, a la derecha */
      if (room) L.bbox = Object.assign({}, L.bbox, { w: L.bbox.w + room });
      return L;
    }
    /* la caja del dibujo con sus marcos de carril, que se añaden después de colocar */
    function boundsOf(L) {
      const B = computeBands(L); if (!B.length) return L.bbox;
      const x0 = Math.min(...B.map(b => b.x)), x1 = Math.max(...B.map(b => b.x + b.w)), y0 = Math.min(...B.map(b => b.y)), y1 = Math.max(...B.map(b => b.y + b.h));
      return { x: x0 - 12, y: y0 - 12, w: x1 - x0 + 24, h: y1 - y0 + 24 };
    }
    /* ¿un extremo de una arista llega a su pieza? */
    const touches = (p, r) => !p || !r || (p.x > r.x - 24 && p.x < r.x + r.w + 24 && p.y > r.y - 24 && p.y < r.y + r.h + 24);
    /* `known`: las aristas que vuelven atrás, si ya se saben de otra colocación en la misma dirección. No dependen
       de los huecos, así que se ahorra la pasada que las busca. */
    async function elkLayout(vis, vedges, exp, how, known) {
      const tight = !!how.tight, dirNow = how.dir;
      const make = id => {
        const n = M.get(id);
        const kids = n.children.filter(c => vis.has(c));
        if (kids.length && exp.has(id)) {
          const top = n.isLane && framed() ? 18 : 46;
          const hw = textW(n.label, n.isLane ? 11 : 12.5, 700) * (n.isLane ? 1.25 : 1) + textW(n.subtitle || (n.isLane ? '' : nItems(kids.length)), 11, 400, !n.isLane) + 120;
          return {
            id, children: kids.map(make),
            layoutOptions: { 'elk.padding': `[top=${top},left=18,bottom=18,right=18]`, 'elk.nodeSize.constraints': 'MINIMUM_SIZE', 'elk.nodeSize.minimum': `(${Math.round(hw)},60)` }
          };
        }
        const z = leafSize(n), el = { id, width: z.w, height: z.h };
        /* Un origen (sale algo de él y no le llega nada) empieza en la primera columna de su contenedor,
           donde se lee el recorrido; ELK lo pegaría a su destino. En un carril estricto manda la
           partición, y lo que no tiene aristas se queda donde ELK lo ponga. */
        if (src.has(id) && !(strictLanes && (n.parent == null || M.get(n.parent).isLane))) el.layoutOptions = { 'elk.layered.layering.layerConstraint': 'FIRST' };
        return el;
      };
      /* Lo que entra y sale de cada pieza en la pasada actual (con las aristas giradas por `layout.cycles`) */
      let src = new Set();
      const ends = list => {
        const to = new Set(list.map(v => (rev.has(v.id) ? v.from : v.to)));
        src = new Set(list.map(v => (rev.has(v.id) ? v.to : v.from)).filter(id => !to.has(id)));
      };
      /* Con marcos, un carril abierto no llega a ELK como contenedor: sus piezas van sueltas con la
         partición del carril, que las mantiene en su columna, y el carril se reconstruye alrededor
         después (`laneRects`). Como contenedor, cada arista que lo cruza pasa por un puerto en su borde,
         y cada puerto es un quiebro. Un carril del que sale o al que llega una arista sigue entero. */
      let loose = new Set();
      const looseLanes = list => {
        const touched = new Set(list.flatMap(v => [v.from, v.to]));
        loose = new Set(framed() ? G.roots.filter(r => vis.has(r) && M.get(r).isLane && exp.has(r) && !touched.has(r) && M.get(r).children.some(c => vis.has(c))) : []);
      };
      /* Troncos: las líneas intercambiables (mismo destino, mismo tipo, misma etiqueta) llegan por un
         puerto común y el router ortogonal las junta en un tronco. La etiqueta va solo en la primera:
         repetida, saldría varias veces sobre la misma línea. Una etiqueta distinta separa las líneas. */
      let port = new Map(), quiet = new Set();
      const trunks = list => {
        port = new Map(); quiet = new Set();
        if (spec.layout && spec.layout.trunks === false) return new Map();
        const groups = new Map();
        list.forEach(v => { const t = rev.has(v.id) ? v.from : v.to, k = [t, v.kind || '', v.label || ''].join('\u0000'); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(v); });
        const byNode = new Map();
        [...groups.values()].filter(g => g.length > 1).forEach(g => {
          const t = rev.has(g[0].id) ? g[0].from : g[0].to, pid = `${t}\u0000trunk${port.size}`;
          if (!byNode.has(t)) byNode.set(t, []);
          byNode.get(t).push({ id: pid, width: 1, height: 1 });
          g.forEach((v, i) => { port.set(v.id, pid); if (i) quiet.add(v.id); });
        });
        return byNode;
      };
      const buildGraph = list => {
        S.flow = dirNow; S.form = '';
        ends(list); looseLanes(list);
        const ports = trunks(list);
        const part = id => ({ 'elk.partitioning.partition': String(M.get(id).order) });
        const g = {
          id: ' gx-root',
          layoutOptions: {
            'elk.algorithm': 'layered', 'elk.direction': dirNow === 'down' ? 'DOWN' : 'RIGHT',
            'elk.hierarchyHandling': 'INCLUDE_CHILDREN', 'elk.edgeRouting': 'ORTHOGONAL',
            'elk.json.edgeCoords': 'ROOT', 'elk.json.shapeCoords': 'ROOT',
            'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
            /* una etiqueta ocupa su propia capa: con hueco a los dos lados, el ajustado deja 26 + 26 */
            'elk.layered.spacing.nodeNodeBetweenLayers': tight ? (list.some(v => v.label) ? '24' : '40') : '54', 'elk.spacing.nodeNode': tight ? '18' : '22',
            'elk.layered.spacing.edgeNodeBetweenLayers': tight ? '14' : '22', 'elk.spacing.edgeNode': tight ? '14' : '18', 'elk.spacing.edgeEdge': tight ? '10' : '12',
            ...(how.wrap ? { 'elk.layered.wrapping.strategy': 'MULTI_EDGE', 'elk.aspectRatio': String(Math.round(how.wrap * 100) / 100), 'elk.layered.wrapping.additionalEdgeSpacing': '14', ...(how.cuts === false ? { 'elk.layered.wrapping.multiEdge.improveCuts': 'false' } : {}) } : {}),
            'elk.spacing.edgeLabel': '4', 'elk.edgeLabels.inline': 'false', 'elk.padding': '[top=24,left=24,bottom=24,right=24]',
            'elk.partitioning.activate': strictLanes ? 'true' : 'false',
            /* con los carriles sueltos, cada pieza tan a la izquierda de su carril como le dejen sus
               aristas: si no, ELK las arrastra hacia el carril siguiente y deja la columna medio vacía */
            ...(loose.size ? { 'elk.layered.layering.strategy': 'LONGEST_PATH_SOURCE' } : {}),
            ...(cycleStrategy ? { 'elk.layered.cycleBreaking.strategy': cycleStrategy } : {})
          },
          children: G.roots.filter(r => vis.has(r)).flatMap(r => {
            if (loose.has(r)) return M.get(r).children.filter(c => vis.has(c)).map(c => { const el = make(c); el.layoutOptions = Object.assign(el.layoutOptions || {}, part(r)); return el; });
            const el = make(r);
            if (strictLanes && M.get(r).isLane) el.layoutOptions = Object.assign(el.layoutOptions || {}, part(r));
            return el;
          }),
          edges: list.map(v => ({
            id: v.id, sources: [rev.has(v.id) ? v.to : v.from], targets: [port.get(v.id) || (rev.has(v.id) ? v.from : v.to)],
            labels: v.label && !quiet.has(v.id) ? [(b => ({ text: v.label, width: b.w, height: b.h }))(labelBox(v.label))] : []
          }))
        };
        const put = n => { if (ports.has(n.id)) n.ports = ports.get(n.id); (n.children || []).forEach(put); };
        put(g);
        return g;
      };
      /* Con `layout.cycles`, los ciclos se rompen aquí y no en ELK, como hace dagre: un recorrido en
         profundidad que empieza por las piezas escritas primero marca las aristas que vuelven atrás;
         a ELK le llegan invertidas (el grafo que ve no tiene ciclos) y después se giran otra vez. */
      const rev = new Set();
      if (cycleStrategy) {
        const out = new Map(), indeg = new Map(), ord = id => M.get(id).order;
        vedges.forEach(v => { if (!out.has(v.from)) out.set(v.from, []); out.get(v.from).push(v); indeg.set(v.to, (indeg.get(v.to) || 0) + 1); });
        const ids = [...new Set(vedges.flatMap(v => [v.from, v.to]))].sort((a, b) => ord(a) - ord(b));
        const st = new Map();
        const dfs = id => { st.set(id, 1); (out.get(id) || []).forEach(v => { const k = st.get(v.to); if (k === 1) rev.add(v.id); else if (!k) dfs(v.to); }); st.set(id, 2); };
        ids.filter(id => !indeg.get(id)).concat(ids).forEach(id => { if (!st.get(id)) dfs(id); });
      }
      if (!elk) elk = new (await loadELK(M.size + G.edges.length >= 200))();
      const rectsOf = res => {
        const r = new Map(); const walk = n => { if (n.id !== ' gx-root') r.set(n.id, { x: n.x, y: n.y, w: n.width, h: n.height }); (n.children || []).forEach(walk); }; walk(res);
        /* el carril que fue suelto (`looseLanes`) vuelve a ser la caja de sus piezas */
        loose.forEach(id => {
          const b = M.get(id).children.map(c => r.get(c)).filter(Boolean); if (!b.length) return;
          const x0 = Math.min(...b.map(q => q.x)), y0 = Math.min(...b.map(q => q.y));
          r.set(id, { x: x0 - 18, y: y0 - 18, w: Math.max(...b.map(q => q.x + q.w)) - x0 + 36, h: Math.max(...b.map(q => q.y + q.h)) - y0 + 36 });
        });
        return r;
      };
      /* Un marco tiene que caber su cabecera. Como contenedor, ELK le daba ese ancho mínimo; suelto, se
         abre hueco después: todo lo que queda a la derecha del carril se corre (piezas, puntos de las
         aristas y etiquetas). Un tramo horizontal que cruza el hueco se alarga; uno vertical se mueve
         entero, así que las líneas siguen siendo ortogonales. Solo en horizontal: en vertical la
         cabecera va a un lado, con su ancho fijo. */
      function roomForHeads(rects, paths, bb) {
        if (!loose.size || S.flow === 'down') return;
        const lanes = G.roots.filter(id => M.get(id).isLane && rects.has(id)).sort((a, b) => rects.get(a).x - rects.get(b).x);
        const headW = id => { const n = M.get(id); return textW(n.label, 11, 700) * 1.25 + textW(n.subtitle || '', 11, 400) + 120; };
        lanes.forEach((id, i) => {
          const r = rects.get(id), next = lanes[i + 1] && rects.get(lanes[i + 1]);
          const prev = lanes[i - 1] && rects.get(lanes[i - 1]);
          const a = prev ? (prev.x + prev.w + r.x) / 2 : r.x - 26, b = next ? (r.x + r.w + next.x) / 2 : r.x + r.w + 26;
          const d = headW(id) - (b - a); if (d <= 0) return;
          if (!next) { r.w += d; bb.w += d; return; }
          const X = (r.x + r.w + next.x) / 2, s = 2 * d;
          rects.forEach(q => { if (q.x >= X) q.x += s; });
          paths.forEach(p => { (p.pts || []).forEach(q => { if (q.x >= X) q.x += s; }); if (p.label && p.label.x >= X) p.label.x += s; });
          bb.w += s;
        });
      }
      /* Una arista que acaba «antes» que su origen obliga a ELK a rodear contenedores enteros
         y a reservar canales vacíos para ello. Se detecta en una primera pasada, se saca del
         layout y se dibuja como arco sobre las posiciones de la segunda. */
      if (known === 'ahead') { place(buildGraph(vedges)).catch(() => { }); return null; }
      let { res, key } = known ? {} : await place(buildGraph(vedges));
      const down = dirNow === 'down';
      const c1 = res && rectsOf(res), ctr = (m, id) => { const r = m.get(id); return down ? r.y + r.h / 2 : r.x + r.w / 2; };
      const laneIx = id => { const l = M.get(id).laneId; return l != null ? M.get(l).order : -1; };
      /* `layout.backEdges: "route"`: ELK traza también las que vuelven atrás, esquivando piezas y notas */
      /* con el recorrido partido, ir hacia atrás es lo normal al cambiar de fila: las traza todas ELK */
      const routeBack = how.wrap || (spec.layout && spec.layout.backEdges === 'route');
      const back = known || new Set(routeBack ? [] : vedges.filter(v => c1.has(v.from) && c1.has(v.to) && (
        (strictLanes && laneIx(v.to) >= 0 && laneIx(v.from) >= 0 ? laneIx(v.to) < laneIx(v.from) : false) ||
        ((!strictLanes || laneIx(v.to) === laneIx(v.from)) && ctr(c1, v.to) < ctr(c1, v.from) - 12))).map(v => v.id));
      if (back.size || known) ({ res, key } = await place(buildGraph(vedges.filter(v => !back.has(v.id)))));
      vedges.forEach(v => { v.back = back.has(v.id); });
      const rects = rectsOf(res);
      const paths = new Map();
      (res.edges || []).forEach(e => {
        /* una arista que cruza contenedores llega partida en varias secciones encadenadas */
        const secs = e.sections || []; if (!secs.length) return;
        const byId = new Map(secs.map(x => [x.id, x]));
        let cur = secs.find(x => !(x.incomingSections || []).length) || secs[0];
        const pts = [], seen = new Set();
        while (cur && !seen.has(cur.id)) {
          seen.add(cur.id);
          const seg = [cur.startPoint].concat(cur.bendPoints || [], [cur.endPoint]);
          const last = pts[pts.length - 1];
          seg.forEach((q, i) => { if (!(i === 0 && last && Math.abs(last.x - q.x) < .5 && Math.abs(last.y - q.y) < .5)) pts.push(q); });
          cur = byId.get((cur.outgoingSections || [])[0]);
        }
        secs.forEach(x => { if (!seen.has(x.id)) pts.push(x.startPoint, ...(x.bendPoints || []), x.endPoint); });
        const lab = (e.labels || [])[0];
        if (rev.has(e.id)) pts.reverse();
        paths.set(e.id, { pts, label: lab ? { x: lab.x, y: lab.y, w: lab.width, h: lab.height } : null });
      });
      /* Al partir el recorrido en filas, ELK pierde a veces el último tramo de una arista larga y la deja
         apuntando al vacío. Un dibujo así miente: se descarta y se parte por los cortes sin retocar (`improveCuts`);
         si aun así queda una suelta, no se parte. */
      if (how.wrap && vedges.some(v => { const p = paths.get(v.id); return p && p.pts && !(touches(p.pts[0], rects.get(v.from)) && touches(p.pts[p.pts.length - 1], rects.get(v.to))); }))
        return elkLayout(vis, vedges, exp, Object.assign({}, how, how.cuts === false ? { wrap: 0 } : { cuts: false }), null);
      clipPaths(rects, paths, vedges, vis, exp);
      let bb = { x: 0, y: 0, w: res.width, h: res.height };
      roomForHeads(rects, paths, bb);
      for (const v of vedges) {
        if (!v.back) continue;
        const a = rects.get(v.from), b = rects.get(v.to); if (!a || !b) continue;
        let d, lx, ly;
        if (down) {
          const sx = a.x + a.w, sy = a.y + a.h / 2, tx = b.x + b.w, ty = b.y + b.h / 2, k = clamp(40 + Math.abs(sy - ty) * .18, 50, 220), cx = Math.max(sx, tx) + k;
          d = `M${sx},${sy} C${cx},${sy} ${cx},${ty} ${tx + 6},${ty}`; lx = .125 * sx + .75 * cx + .125 * tx; ly = (sy + ty) / 2;
          bb.w = Math.max(bb.w, cx - 10);
        } else {
          const sx = a.x + a.w / 2, sy = a.y, tx = b.x + b.w / 2, ty = b.y, k = clamp(40 + Math.abs(sx - tx) * .16, 50, 200), cy = Math.min(sy, ty) - k;
          d = `M${sx},${sy} C${sx},${cy} ${tx},${cy} ${tx},${ty - 6}`; lx = (sx + tx) / 2; ly = .125 * sy + .75 * cy + .125 * ty;
          bb.y = Math.min(bb.y, cy + 20); 
        }
        const lb = v.label ? labelBox(v.label) : null;
        paths.set(v.id, { d, label: lb ? { x: lx - lb.w / 2, y: ly - lb.h / 2, w: lb.w, h: lb.h } : null });
      }
      if (bb.y < 0) { bb.h -= bb.y; }
      return { rects, paths, bbox: bb, back, key };
    }

    /* --- elementos de nodo --- */
    function glyph(parent, kind, x, y, size) {
      const g = s('g', { class: 'gx-glyph', transform: `translate(${x},${y})` }, parent);
      s('rect', { width: size, height: size, rx: size * .28, class: 'gx-glyph-bg' }, g);
      const inset = Math.min(5, size * .18), sc = (size - 2 * inset) / 16;
      s('path', { d: IC[kind] || IC.other, transform: `translate(${inset},${inset}) scale(${sc})`, class: 'gx-glyph-ic' + (ICFILL.has(kind) ? ' fill' : '') }, g);
      return g;
    }
    function nodeIcon(g, n, cx, cy, size) {
      n = drawable(n);
      if (SHP && (n.icon || n.iconEffect || n.iconStyle) && (n.iconDef || !Object.prototype.hasOwnProperty.call(spec.icons || {}, n.icon))) toSVG(SHP.iconAt(n, cx, cy, size), g);
      else glyph(g, n.icon || n.kind, cx - size / 2, cy - size / 2, size);
    }
    /* árbol de graphx-shapes → nodos SVG */
    function toSVG(node, parent) {
      const a = node.attrs;
      if (node.tag === 'glyph') {
        if (a.bare) s('path', { d: IC[a.kind] || IC.other, transform: `translate(${a.x},${a.y}) scale(${a.size / 16})`, class: 'gx-glyph-ic gx-bigic' + (ICFILL.has(a.kind) ? ' fill' : '') }, parent);
        else glyph(parent, a.kind, a.x, a.y, a.size);
        return;
      }
      const e = s(node.tag, a, parent);
      if (node.text != null) e.textContent = node.text;
      node.children.forEach(c => toSVG(c, e));
    }
    /* Una pieza con forma se construye una vez, con su tamaño final; al animar (nacer de su
       contenedor, plegarse) se escala el grupo entero en vez de rehacer el dibujo en cada fotograma. */
    function makeShapeLeaf(n, size) {
      const cl = shapeLayout(n), W = size ? size.w : cl.w, H = size ? size.h : cl.h, sh = effShape(n), xh = cl.xh || 0;
      const open = FLAT && n.children.length > 0 && S.expanded.has(n.id);
      const tree = SHP.render(shapeNode(n), W, H - xh, shapeCtx, cl.lay);
      const g = s('g', { class: `gx-node gx-leaf gx-shape fam-${tree.family} sh-${sh} d-${n.delta}${n._open ? ' det' : ''}`, 'data-id': n.id, tabindex: 0, role: 'button', 'aria-label': `${tree.ariaLabel || n.label}${n.delta !== 'unchanged' ? ' — ' + (T.delta[n.delta] || '') : ''}`, 'aria-expanded': n.children.length && FLAT ? String(open) : null });
      paint(g, n.cvar || (n.laneId && !n.isLane && M.get(n.laneId).cvar && spec.layout && spec.layout.inheritLaneColor ? M.get(n.laneId).cvar : null));
      if (n.status) g.classList.add('st-' + String(n.status).replace(/[^\w-]/g, ''));
      paintFill(g, n);
      /* plegada con hijos: dos copias del contorno detrás, como la pila de una tarjeta */
      const od = n.children.length && !open ? SHP.outlineOf(tree) : null;
      if (od) [8, 4].forEach(k => s('path', { class: 'gx-stack', d: od, transform: `translate(${k},${k})` }, g));
      tree.children.forEach(c => toSVG(c, g));
      const parts = {}, ch = tree.chrome;
      if (ch) {
        let x = ch.x;
        if (n.notes && n.notes.length) { s('circle', { class: 'gx-note-dot ' + (n.notes[0].tone || 'warn'), r: 4, cx: x - 4, cy: ch.y }, g); x -= 14; }
        const kinds = [...new Set((n.links || []).map(l => resolveLink(l, spec)).filter(Boolean).map(l => LINK_ICON[l.kind] || 'url'))].slice(0, 3);
        if (kinds.length) {
          const lk = s('g', { class: 'gx-lk', transform: `translate(${x - kinds.length * 15},${ch.y - 6})` }, g);
          kinds.forEach((k, i) => { const ig = s('g', { class: 'gx-lki k-' + k, transform: `translate(${i * 15},0)` }, lk); if (k === 'gh') s('path', { d: GH, transform: 'scale(.75)', class: 'fill' }, ig); else s('path', { d: IC[k] || IC.url, transform: 'scale(.75)' }, ig); });
          x -= kinds.length * 15 + 6;
        }
        if (n.children.length) {
          /* en el árbol, una carpeta abierta cambia su +N por un − que la pliega */
          parts.exp = s('g', { class: 'gx-exp' + (open ? ' open' : ''), role: 'button', 'aria-label': open ? T.collapse : T.expand }, g);
          /* en el árbol, +N son los hijos que aparecen al abrirla (no todo lo que lleva dentro) */
          const txt = open ? '−' : '+' + (FLAT ? n.children.length : n.descendants), ew = Math.max(textW(txt, 10.5, 700) + 14, 24);
          s('rect', { rx: 8, height: 17, width: ew }, parts.exp);
          const t = s('text', { y: 12.5, x: ew / 2 }, parts.exp); t.textContent = txt;
          parts.exp.setAttribute('transform', `translate(${x - ew},${ch.y - 8.5})`);
          parts.exp.addEventListener('click', ev => { ev.stopPropagation(); toggle(n.id); });
        }
        /* el botón de la tarjeta de detalle (las formas que la tienen dicen dónde va) */
        if (ch.det) {
          parts.det = s('g', { class: 'gx-det' + (n._open ? ' on' : ''), role: 'button', 'aria-label': n._open ? T.hideDetail : T.showDetail, 'aria-pressed': String(!!n._open), transform: `translate(${ch.det.x - 9},${ch.det.y - 9})` }, g);
          s('rect', { width: 18, height: 18, rx: 5 }, parts.det);
          /* «i» de información: el detalle no es desplegar la carpeta (eso es el clic y el +N) */
          s('path', { class: 'gx-det-ring', d: 'M9,2.8a6.2,6.2 0 1 1 0,12.4a6.2,6.2 0 1 1 0,-12.4z' }, parts.det);
          s('path', { d: 'M9,8.3v4.2M9,5.7v.1' }, parts.det);
          parts.det.addEventListener('click', ev => { ev.stopPropagation(); toggleDetail(n.id); });
        }
      }
      g._parts = parts; g._kind = 'leaf'; g._shape = true; g._sz = { w: W, h: H }; g._side = n.labelSide;
      g._sig = sigOf(n); g._sh = sh; g._head = cl.lay ? SHP.headOf(n, cl.lay) : H;
      if (TX) TX.leaf(g, n, null);
      if (FX) FX.leaf(g, n, null, { w: W, h: H, xh });
      return g;
    }
    function makeLeaf(n, size) {
      if (hasShape(n)) return makeShapeLeaf(n, size);
      const g = s('g', { class: `gx-node gx-leaf d-${n.delta}`, 'data-id': n.id, tabindex: 0, role: 'button', 'aria-label': `${n.label} — ${T.delta[n.delta] || ''}` });
      paint(g, n.cvar || (n.laneId && !n.isLane && M.get(n.laneId).cvar && spec.layout && spec.layout.inheritLaneColor ? M.get(n.laneId).cvar : null));
      paintFill(g, n);
      const hasKids = n.children.length > 0;
      const parts = {};
      if (hasKids) { parts.stack2 = s('rect', { class: 'gx-stack', rx: 10 }, g); parts.stack1 = s('rect', { class: 'gx-stack', rx: 10 }, g); }
      const finish = SHP?.finishOf(n);
      if (finish) g._finishSize = size || cardLayout(n);
      const layers = finish && SHP.finishLayers(finish, g._finishSize.w, g._finishSize.h);
      if (layers) layers.back.forEach(c => toSVG(c, g));
      parts.box = s('rect', { class: finish ? 'gx-card gx-surface' : 'gx-card', rx: ['wireframe','handwritten'].includes(finish) ? 2 : 10 }, g);
      if (layers) layers.front.forEach(c => toSVG(c, g));
      parts.accent = s('rect', { class: 'gx-accent', x: 7, y: 12, width: 3, rx: 1.5 }, g);
      const sizeIcon = cardIcon(n), x = 27 + sizeIcon;
      nodeIcon(g, n, 17 + sizeIcon / 2, 31, sizeIcon);
      const cl = size && size.w > cardLayout(n).w ? cardAt(n, size.w) : cardLayout(n);
      parts.text = s('g', { class: 'gx-ctext' }, g); parts.textX = x;
      if (n.delta && n.delta !== 'unchanged') { parts.chip = s('g', { class: 'gx-chip' }, g); parts.chipR = s('rect', { rx: 4, height: 15, y: 9 }, parts.chip); parts.chipT = s('text', { y: 20 }, parts.chip); parts.chipT.textContent = T.deltaShort[n.delta]; }
      if (n.stat && (n.stat.additions || n.stat.deletions)) {
        parts.dbar = s('g', { class: 'gx-dbar' }, g);
        const tot = n.stat.additions + n.stat.deletions, w = 36, wa = Math.max(tot ? w * n.stat.additions / tot : 0, n.stat.additions ? 2 : 0);
        s('rect', { class: 'gx-dbar-a', width: wa, height: 3, rx: 1.5 }, parts.dbar);
        if (n.stat.deletions) s('rect', { class: 'gx-dbar-d', x: wa + 1, width: Math.max(w - wa - 1, 2), height: 3, rx: 1.5 }, parts.dbar);
      }
      const own = n.children.length ? filesUnder(n.id).map(x => x.f) : (n.files || []);
      /* sin stats (no se ensambló con --git) cuenta como cambiado si la pieza lo está */
      const changed = own.filter(f => churn(f) || (f.additions == null && n.delta !== 'unchanged'));
      if (changed.length) {
        /* un fichero: la pastilla es un enlace a su diff; varios: abre el panel en la lista */
        parts.fp = s('a', { class: 'gx-fpill', target: '_blank', rel: 'noopener' }, g);
        parts.fpR = s('rect', { rx: 4, height: 13 }, parts.fp);
        parts.fpT = s('text', { y: 9.7 }, parts.fp);
        parts.fpT.textContent = `± ${changed.length}`;
        const sync = () => { const u = changed.length === 1 && changed[0].diff_url; if (u) { parts.fp.setAttribute('href', u); } };
        sync(); g._syncPill = sync;
        parts.fp.setAttribute('aria-label', changed.length === 1 ? `${T.openDiff}: ${changed[0].path}` : `${changed.length} ${T.filesOf}`);
        parts.fp.addEventListener('click', ev => {
          ev.stopPropagation();
          if (changed.length === 1 && changed[0].diff_url) return;
          ev.preventDefault(); S.scrollFiles = true; select(n.id);
        });
        parts.fp.addEventListener('pointerenter', ev => { ev.stopPropagation(); showTip(`<div class="gx-tip-h"><b>${changed.length === 1 ? esc(T.openDiff) : esc(T.changedFiles)}</b></div><ul>${changed.slice(0, 6).map(f => `<li><code>${esc(f.path.split('/').pop())}</code> <span class="gx-add">+${f.additions || 0}</span> <span class="gx-del">−${f.deletions || 0}</span></li>`).join('')}</ul>`, ev); });
      }
      /* un icono por tipo de enlace (GitHub, Jira, Notion, Claude…): se ve de lejos qué hay en el detalle */
      const kinds = [...new Set((n.links || []).map(l => resolveLink(l, spec)).filter(Boolean).map(l => LINK_ICON[l.kind] || 'url'))];
      if (kinds.length) {
        parts.lk = s('g', { class: 'gx-lk' }, g);
        kinds.slice(0, 3).forEach((k, i) => {
          const ig = s('g', { class: 'gx-lki k-' + k, transform: `translate(${i * 15},0)` }, parts.lk);
          s('title', null, ig).textContent = T.linkKinds[Object.keys(LINK_ICON).find(x => LINK_ICON[x] === k)] || k;
          if (k === 'gh') s('path', { d: GH, transform: 'scale(.75)', class: 'fill' }, ig);
          else s('path', { d: IC[k] || IC.url, transform: 'scale(.75)' }, ig);
        });
        if (kinds.length > 3) { const t = s('text', { x: 46, y: 10, class: 'gx-lkmore' }, parts.lk); t.textContent = '+' + (kinds.length - 3); }
        parts.lkW = Math.min(kinds.length, 3) * 15 + (kinds.length > 3 ? 14 : 0);
      }
      if (n.notes && n.notes.length) parts.note = s('circle', { class: 'gx-note-dot ' + (n.notes[0].tone || 'warn'), r: 4 }, g);
      if (hasKids) {
        parts.exp = s('g', { class: 'gx-exp', role: 'button', 'aria-label': T.expand }, g);
        parts.expR = s('rect', { rx: 8, height: 17 }, parts.exp);
        parts.expT = s('text', { y: 12.5 }, parts.exp);
        parts.expT.textContent = '+' + n.descendants;
        parts.exp.addEventListener('click', ev => { ev.stopPropagation(); toggle(n.id); });
      }
      g._parts = parts; g._kind = 'leaf';
      if (TX) TX.leaf(g, n, parts.box);
      if (FX) FX.leaf(g, n, parts, cl);
      return g;
    }
    function placeLeaf(g, r, n) {
      if (g._shape) {
        const kx = r.w / g._sz.w, ky = r.h / g._sz.h;
        g.setAttribute('transform', `translate(${r.x},${r.y})` + (Math.abs(kx - 1) > .002 || Math.abs(ky - 1) > .002 ? ` scale(${kx},${ky})` : ''));
        return;
      }
      const p = g._parts;
      g.setAttribute('transform', `translate(${r.x},${r.y})`);
      p.box.setAttribute('width', r.w); p.box.setAttribute('height', r.h);
      if (TX) TX.place(g, r);
      if (p.stack1) {
        p.stack1.setAttribute('x', 4); p.stack1.setAttribute('y', 4); p.stack1.setAttribute('width', r.w); p.stack1.setAttribute('height', r.h);
        p.stack2.setAttribute('x', 8); p.stack2.setAttribute('y', 8); p.stack2.setAttribute('width', r.w); p.stack2.setAttribute('height', r.h);
      }
      p.accent.setAttribute('height', Math.max(r.h - 24, 4));
      const chipW = p.chip ? textW(T.deltaShort[n.delta], 9.5, 700) + 10 : 0;
      if (g._w !== Math.round(r.w)) {
        g._w = Math.round(r.w);
        /* una celda más ancha que la tarjeta (rejilla) reparte el texto en su ancho de verdad */
        const t = r.w > cardLayout(n).w ? cardAt(n, r.w) : cardLayout(n);
        p.text.innerHTML = '';
        /* sin subtítulo, el nombre va a la altura del icono */
        const bare = !t.sub.some(Boolean), y0 = bare && !p.chip && !p.dbar ? 36 : 26;
        t.lines.forEach((l, i) => { s('text', { class: 'gx-t', x: p.textX, y: y0 + i * 16 }, p.text).textContent = l; });
        if (!bare) t.sub.forEach((l, i) => { s('text', { class: 'gx-st', x: p.textX, y: 26 + t.lines.length * 16 + i * 14 }, p.text).textContent = l; });
      }
      if (p.chip) { p.chipR.setAttribute('x', r.w - chipW - 9); p.chipR.setAttribute('width', chipW); p.chipT.setAttribute('x', r.w - chipW / 2 - 9); }
      if (p.dbar) p.dbar.setAttribute('transform', `translate(55,${r.h - 12})`);
      if (p.fp) { const fw = textW(p.fpT.textContent, 10, 700) + 12; p.fp.setAttribute('transform', `translate(${p.dbar ? 97 : 55},${r.h - 17})`); p.fpR.setAttribute('width', fw); p.fpT.setAttribute('x', fw / 2); }
      if (p.note) { p.note.setAttribute('cx', r.w - 10); p.note.setAttribute('cy', r.h - 10); }
      if (p.lk) p.lk.setAttribute('transform', `translate(${r.w - (p.note ? 20 : 8) - p.lkW},${r.h - 17})`);
      if (p.exp) {
        const ew = textW(p.expT.textContent, 10.5, 700) + 14;
        p.exp.setAttribute('transform', `translate(${r.w - ew - (p.note ? 20 : 9) - (p.lk ? p.lkW + 4 : 0)},${r.h - 24})`);
        p.expR.setAttribute('width', ew); p.expT.setAttribute('x', ew / 2);
      }
    }
    function makeGroup(n) {
      const g = s('g', { class: `gx-group ${n.isLane ? 'gx-lane' : ''} d-${n.delta} depth-${Math.min(n.depth, 4)}${n.frame ? ' fr-' + String(n.frame).replace(/[^\w-]/g, '') : ''}`, 'data-id': n.id });
      paint(g, n.cvar); paintIcon(g, n);
      const parts = {};
      /* marcos de UML: `package` lleva la pestaña del paquete; `node`, el canto de un nodo de despliegue */
      const uml = !n.isLane && (n.frame === 'package' || n.frame === 'node');
      if (uml) parts.deco = s('path', { class: 'gx-gdeco' }, g);
      /* `rounded`: las esquinas muy redondas de un estado compuesto */
      parts.box = s('rect', { class: 'gx-gbox', rx: n.isLane ? 16 : uml ? 4 : n.frame === 'rounded' ? 28 : 13 }, g);
      if (TX) TX.group(g, n, parts.box);
      if (n.frame === 'network') parts.ports = s('path', { class: 'gx-net-ports' }, g);
      parts.head = s('g', { class: 'gx-ghead', tabindex: -1, role: 'button', 'aria-label': n.label }, g);
      parts.hit = s('rect', { class: 'gx-ghit', height: 40, rx: 12 }, parts.head);
      if (n.isLane) {
        parts.title = s('text', { class: 'gx-lt', x: 18, y: 26 }, parts.head);
        parts.sub = s('text', { class: 'gx-lst', y: 26 }, parts.head);
      } else {
        nodeIcon(parts.head, n, 25, 21, Math.min(26, n.iconSize ? cardIcon(n) : 22));
        parts.title = s('text', { class: 'gx-gt', x: 44, y: 26 }, parts.head);
        parts.sub = s('text', { class: 'gx-gst', y: 26 }, parts.head);
        if (n.delta && n.delta !== 'unchanged') { parts.chip = s('g', { class: 'gx-chip' }, parts.head); parts.chipR = s('rect', { rx: 4, height: 15, y: 13 }, parts.chip); parts.chipT = s('text', { y: 24 }, parts.chip); parts.chipT.textContent = T.deltaShort[n.delta]; }
      }
      parts.col = s('g', { class: 'gx-col', role: 'button', 'aria-label': T.collapse }, parts.head);
      s('rect', { width: 22, height: 22, rx: 6, y: 9 }, parts.col);
      s('path', { d: 'M6,20 h10', transform: 'translate(0,0)' }, parts.col);
      parts.col.addEventListener('click', ev => { ev.stopPropagation(); toggle(n.id); });
      g._parts = parts; g._kind = 'group';
      return g;
    }
    function placeGroup(g, r, n) {
      const p = g._parts;
      g.setAttribute('transform', `translate(${r.x},${r.y})`);
      p.box.setAttribute('width', r.w); p.box.setAttribute('height', r.h);
      p.hit.setAttribute('width', r.w);
      if (TX) TX.place(g, r);
      if (p.ports) p.ports.setAttribute('d', `M0 40H${r.w}M0 14V6L6 0H19M${r.w-19} ${r.h}h13l6 -6v-8M-3 ${r.h/2-3}h6v6h-6ZM${r.w-3} ${r.h/2-3}h6v6h-6Z`);
      if (p.deco) {
        const tab = Math.round(clamp(r.w * .3, 64, 150));
        p.deco.setAttribute('d', n.frame === 'package' ? `M0,1V-9a5,5 0 0 1 5,-5H${tab - 5}a5,5 0 0 1 5,5V1Z` : `M0,0l10,-10H${r.w + 10}V${r.h - 10}l-10,10V0ZM${r.w},0l10,-10`);
      }
      if (g._w !== Math.round(r.w)) {
        g._w = Math.round(r.w);
        const label = n.isLane ? String(n.label).toUpperCase() : n.label;
        const tx = n.isLane ? 18 : 44;
        const chipW = p.chip ? textW(T.deltaShort[n.delta], 9.5, 700) + 10 : 0;
        const room = r.w - tx - 42 - (chipW ? chipW + 8 : 0);
        /* un carril estrecho (las ramas de un historial en un móvil): el nombre va debajo del botón, en dos líneas */
        const slim = n.isLane && r.w < 150 && !!MODE;
        p.title.setAttribute('y', slim ? 42 : 26);
        if (slim) {
          p.title.textContent = ''; p.sub.textContent = '';
          splitText(String(label).replace(/([/_-])/g, '$1 '), (r.w - tx - 4) / 1.14, 11, 700, false, 2).forEach((l, i) => { s('tspan', { x: tx, dy: i ? 13 : 0 }, p.title).textContent = l.replace(/([/_-]) /g, '$1'); });
          p.col.setAttribute('transform', `translate(${r.w - 32},0)`); return;
        }
        p.title.textContent = fitText(label, room - (n.isLane ? label.length * 1.32 : 0), n.isLane ? 11 : 12.5, 700);
        const tw = textW(p.title.textContent, n.isLane ? 11 : 12.5, 700) + (n.isLane ? p.title.textContent.length * 11 * .12 : 0);
        const sub = n.isLane ? (n.subtitle || '') : ((n.stNative ? [n.st, n.subtitle].filter(Boolean).join(' · ') : n.subtitle) || nItems(n.children.length));
        const subRoom = room - tw - 12;
        p.sub.textContent = subRoom > 40 ? fitText(sub, subRoom, 11, 400, !n.isLane) : '';
        p.sub.setAttribute('x', tx + tw + 10);
        if (p.chip) { const cx = tx + tw + 10 + (p.sub.textContent ? textW(p.sub.textContent, 11, 400, !n.isLane) + 10 : 0); p.chipR.setAttribute('x', cx); p.chipR.setAttribute('width', chipW); p.chipT.setAttribute('x', cx + chipW / 2); }
      }
      p.col.setAttribute('transform', `translate(${r.w - 32},0)`);
    }

    /* --- aristas --- */
    /* Puntas de arista (graphx-shapes.markers): una definición por tipo y color, creada al usarse.
       La flecha por defecto sigue siendo la de siempre. */
    const MK_COLOR = { unchanged: 'var(--gx-neu)', added: 'var(--gx-add)', modified: 'var(--gx-mod)', removed: 'var(--gx-del)', lit: 'var(--gx-accent)' };
    function markerRef(type, key, prefix, fixed) {
      prefix = prefix || I;
      if (!type || type === 'none' || type === 'line') return null;
      /* la flecha de siempre crece con el grosor de la línea; en una arista gruesa (weight) va la de tamaño fijo */
      if ((type === 'arrow' && !fixed) || !SHP || !SHP.markers[type]) return MK_COLOR[key] ? `url(#${prefix}-mk-${key})` : colorMarker(key, prefix);
      const root = prefix === I ? defs : seqSvg.querySelector('defs');
      const def = SHP.markers[type], id = `${prefix}-m-${type}-${String(key).replace(/\W/g, '_')}`;
      if (!root.querySelector('#' + id)) {
        const m = s('marker', { id, viewBox: '0 0 20 20', refX: 19.5, refY: 10, markerWidth: 15, markerHeight: 15, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse' }, root);
        const col = key === 'unchanged' && def.fill !== 'solid' ? 'var(--gx-muted)' : (MK_COLOR[key] || key), pth = s('path', { d: def.d, class: 'gx-mkx' }, m);
        pth.style.stroke = def.fill === 'solid' ? 'none' : col;
        pth.style.fill = def.fill === 'solid' ? col : def.fill === 'line' ? 'none' : 'var(--gx-canvas)';
        pth.style.strokeWidth = '1.8';
      }
      return `url(#${id})`;
    }
    /* una arista agrupada (×N) lleva las puntas de sus aristas si todas coinciden; si no, la flecha */
    const edgeEnds = v => {
      const same = k => { const vals = [...new Set(v.list.map(e => e[k] || null))]; return vals.length === 1 ? vals[0] : undefined; };
      const head = same('head'), tail = same('tail');
      return { head: head === undefined ? 'arrow' : (head || 'arrow'), tail: tail || null };
    };
    function markEdge(line, v, lit) {
      const key = lit && !v.hero ? 'lit' : (v.cvar || (MK_COLOR[v.delta] ? v.delta : 'unchanged'));
      const { head, tail } = edgeEnds(v);
      const me = markerRef(head, key, I, v._weighted), ms = markerRef(tail, key, I, v._weighted);
      if (me) line.setAttribute('marker-end', me); else line.removeAttribute('marker-end');
      if (ms) line.setAttribute('marker-start', ms); else line.removeAttribute('marker-start');
    }
    const maxWeight = Math.max(0, ...(spec.edges || []).map(e => typeof e.weight === 'number' ? e.weight : 0));
    /* el signo de una arista causal: «+» o «-» (también «−», «same», «opposite») */
    const polOf = e => { const p = e && e.polarity; return p === '+' || p === 'same' ? '+' : p === '-' || p === '−' || p === 'opposite' ? '-' : null; };
    /* Un punto de la arista a una fracción de su largo, con la dirección en ese punto: de una polilínea
       (ELK) o de la curva de una arista que vuelve atrás (`d` con M…C…). */
    function edgeGeom(path) {
      if (path.pts && path.pts.length > 1) {
        const P = path.pts, seg = P.slice(1).map((q, i) => Math.hypot(q.x - P[i].x, q.y - P[i].y)), L = seg.reduce((a, b) => a + b, 0) || 1;
        return { at(t) {
          let d = t * L, i = 0; while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
          const a = P[i], b = P[i + 1], l = seg[i] || 1, k = Math.min(1, d / l);
          return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, ux: (b.x - a.x) / l, uy: (b.y - a.y) / l };
        } };
      }
      const n = String(path.d || '').match(/-?\d+(?:\.\d+)?/g);
      if (!n || n.length < 8) return null;
      const [x0, y0, x1, y1, x2, y2, x3, y3] = n.slice(0, 8).map(Number);
      return { at(t) {
        const u = 1 - t, x = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, y = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
        const dx = 3 * u * u * (x1 - x0) + 6 * u * t * (x2 - x1) + 3 * t * t * (x3 - x2), dy = 3 * u * u * (y1 - y0) + 6 * u * t * (y2 - y1) + 3 * t * t * (y3 - y2), l = Math.hypot(dx, dy) || 1;
        return { x, y, ux: dx / l, uy: dy / l };
      } };
    }
    function makeEdge(v, path) {
      const g = s('g', { class: `gx-edge d-${v.delta} k-${v.kind}${v.back ? ' back' : ''}${v.hero ? ' hero' : ''}${v.muted ? ' muted' : ''}${v.lifted ? ' lifted' : ''}${(ln => (ln === 'solid' ? '' : ' ' + ln))(v.line || lineOf(v))}`, 'data-id': v.id });
      const curve = v.list.every(e => e.curve);
      const d = path.d || (curve ? smoothPath(path.pts) : roundedPath(path.pts, path.radius || 9));
      if (curve) g.classList.add('curved');
      s('path', { class: 'gx-ehit', d }, g);
      /* halo en vez de filtro: un filtro sobre una línea recta tiene caja de altura 0 y no se pinta */
      if (v.hero) s('path', { class: 'gx-ehalo', d }, g);
      v.cvar = (FX && FX.config.signals && v.list.some(e => e.error) ? 'var(--gx-del)' : null) || (v.list.find(e => e.cvar) || {}).cvar || (TX && TX.edgeColor(v)) || null;
      paint(g, v.cvar);
      const line = s('path', { class: 'gx-eline', d }, g);
      /* grosor por valor (sankey): la arista se lee como un caudal */
      const wsum = v.list.reduce((a, e) => a + (typeof e.weight === 'number' ? e.weight : 0), 0);
      v._weighted = !!(maxWeight && wsum) || path.width != null;
      if (v._weighted) { g.classList.add('weighted'); line.style.strokeWidth = (path.width != null ? path.width : 1.6 + 13 * Math.min(wsum / maxWeight, 1)).toFixed(1) + 'px'; }
      /* grosor propio (`width`, en px): cuánto pesa una relación, sin el aspecto de caudal de `weight` */
      const ownW = Math.max(0, ...v.list.map(e => (typeof e.width === 'number' ? e.width : 0)));
      if (ownW && !v._weighted) { g.classList.add('sized'); line.style.strokeWidth = clamp(ownW, .5, 12).toFixed(1) + 'px'; }
      markEdge(line, v, false);
      if (v.animated) s('path', { class: 'gx-eflow', d }, g);
      /* cardinalidades en los extremos (1, 0..*, …) */
      const one = v.list.length === 1 ? v.list[0] : null;
      if (one && path.pts && path.pts.length > 1 && (one.headLabel || one.tailLabel)) {
        const endLab = (a, b, text) => {
          const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
          const t = s('text', { class: 'gx-eend gx-halo', x: a.x + ux * 20 - uy * 13, y: a.y + uy * 20 + ux * 13 + 4 }, g); t.textContent = text;
        };
        const P0 = path.pts;
        if (one.tailLabel) endLab(P0[0], P0[1], one.tailLabel);
        if (one.headLabel) endLab(P0[P0.length - 1], P0[P0.length - 2], one.headLabel);
      }
      /* Causal: `polarity` es el signo de la influencia (+ los dos se mueven igual, − al revés) y va junto a
         la punta; `delay` es un retraso (true, o el texto de cuánto: «2 meses») y se marca con dos rayas en
         medio de la línea, como en los diagramas de bucles causales. Son significado, no adorno: se pintan
         sin el módulo de efectos. */
      const pol = one ? polOf(one) : null, late = v.list.find(e => e.delay);
      const G0 = (pol || late) && edgeGeom(path);
      if (G0 && pol) {
        const a = G0.at(1), t = s('text', { class: `gx-epol gx-halo ${pol === '+' ? 'pos' : 'neg'}`, x: a.x - a.ux * 17 - a.uy * 12, y: a.y - a.uy * 17 + a.ux * 12 + 5 }, g);
        t.textContent = pol === '+' ? '+' : '−';
      }
      if (G0 && late) {
        const m = G0.at(.5);
        [-3.5, 3.5].forEach(k => s('path', { class: 'gx-edelay', d: `M${(m.x + m.ux * k - m.uy * 8).toFixed(1)},${(m.y + m.uy * k + m.ux * 8).toFixed(1)}L${(m.x + m.ux * k + m.uy * 8).toFixed(1)},${(m.y + m.uy * k - m.ux * 8).toFixed(1)}` }, g));
        const txt = typeof late.delay === 'string' ? late.delay : late.delay && typeof late.delay === 'object' && late.delay.duration ? String(late.delay.duration) : '';
        if (txt && one) { const t = s('text', { class: 'gx-edelayt gx-halo', x: m.x + m.uy * 14, y: m.y - m.ux * 14 + 4, style: Math.abs(m.uy) > .7 ? `text-anchor:${m.uy > 0 ? 'start' : 'end'}` : null }, g); t.textContent = txt; }
      }
      g._line = line; g._v = v; g._d = d; g._pts = path.pts || null;
      if (FX) FX.edge(g, v, path);
      const lab = path.label && v.label ? s('g', { class: `gx-elabel d-${v.delta}`, 'data-id': v.id, transform: `translate(${path.label.x},${path.label.y})` }) : null;
      if (lab) {
        s('rect', { width: path.label.w, height: path.label.h, rx: 6 }, lab);
        const lines = path.label.h > 22 ? labelBox(v.label).lines : [v.label], t = s('text', { x: path.label.w / 2, y: 14 }, lab);
        if (lines.length < 2) t.textContent = v.label;
        else lines.forEach((l, i) => { s('tspan', { x: path.label.w / 2, dy: i ? 13 : 0 }, t).textContent = l + (i < lines.length - 1 ? ' ' : ''); });
        if (v.list.length > 1) lab.classList.add('agg');
      }
      return { g, lab };
    }

    /* --- marcos: una columna por carril, de arriba abajo, con cabecera común --- */
    /* Horizontal (el diagrama va a la derecha): columnas con la cabecera arriba.
       Vertical (va hacia abajo): franjas con la cabecera a la izquierda. */
    const BAND_HEAD = 70, BAND_SIDE = 172;
    function computeBands(L) {
      if (!framed()) return [];
      const down = S.flow === 'down';
      const lanes = G.roots.filter(id => M.get(id).isLane && L.rects.has(id)).map(id => ({ id, r: L.rects.get(id) }))
        .sort((a, b) => down ? a.r.y - b.r.y : a.r.x - b.r.x);
      if (!lanes.length) return [];
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const r of L.rects.values()) { x0 = Math.min(x0, r.x); x1 = Math.max(x1, r.x + r.w); y0 = Math.min(y0, r.y); y1 = Math.max(y1, r.y + r.h); }
      x0 = Math.min(x0, L.bbox.x); y0 = Math.min(y0, L.bbox.y); x1 = Math.max(x1, L.bbox.x + L.bbox.w);
      if (down) {
        const bx0 = x0 - BAND_SIDE - 20, bx1 = x1 + 26;
        return lanes.map((l, i) => {
          const prev = lanes[i - 1], next = lanes[i + 1];
          const a = prev ? (prev.r.y + prev.r.h + l.r.y) / 2 : l.r.y - 26;
          const b = next ? (l.r.y + l.r.h + next.r.y) / 2 : l.r.y + l.r.h + 26;
          return { id: l.id, i, x: bx0, y: a, w: bx1 - bx0, h: b - a, down: true };
        });
      }
      const by0 = y0 - BAND_HEAD - 16, by1 = y1 + 26, edge = L.form === 'lanes' ? 10 : 26;
      return lanes.map((l, i) => {
        const prev = lanes[i - 1], next = lanes[i + 1];
        const a = prev ? (prev.r.x + prev.r.w + l.r.x) / 2 : l.r.x - edge;
        const b = next ? (l.r.x + l.r.w + next.r.x) / 2 : l.r.x + l.r.w + edge;
        return { id: l.id, i, x: a, y: by0, w: b - a, h: by1 - by0, down: false };
      });
    }
    function laneCounts(id) {
      const ds = descendantsOf(id).map(x => M.get(x)).filter(n => !n.children.length);
      return { n: ds.length, a: ds.filter(n => n.delta === 'added').length, m: ds.filter(n => n.delta === 'modified').length };
    }
    function makeBand(n) {
      const g = s('g', { class: 'gx-band', 'data-id': n.id });
      paint(g, n.cvar);
      const p = {};
      p.bg = s('rect', { class: 'gx-bandbg' }, g);
      p.acc = s('rect', { class: 'gx-bandacc' }, g);
      p.div = s('line', { class: 'gx-banddiv' }, g);
      p.head = s('g', { class: 'gx-bandhead', tabindex: -1, role: 'button', 'aria-label': n.label }, g);
      p.hbg = s('rect', { class: 'gx-bandhbg' }, p.head);
      p.hline = s('line', { class: 'gx-bandhline' }, p.head);
      p.idx = s('text', { class: 'gx-bandidx', x: 20, y: 29 }, p.head);
      p.title = s('text', { class: 'gx-bandt', y: 29 }, p.head);
      p.sub = s('text', { class: 'gx-bandst', x: 20, y: 47 }, p.head);
      p.sub2 = s('text', { class: 'gx-bandst', x: 16 }, p.head);
      p.stat = s('g', { class: 'gx-bandstat', transform: 'translate(20,60)' }, p.head);
      p.col = s('g', { class: 'gx-col', role: 'button', 'aria-label': T.collapse }, p.head);
      s('rect', { width: 22, height: 22, rx: 6, y: 13 }, p.col);
      p.colP = s('path', { d: 'M6,24 h10' }, p.col);
      p.col.addEventListener('click', ev => { ev.stopPropagation(); toggle(n.id); });
      g.appendChild(p.acc);
      p.head.addEventListener('click', ev => { ev.stopPropagation(); if (ev.detail > 1) return; select(n.id); });
      p.head.addEventListener('dblclick', ev => { ev.stopPropagation(); focusNode(n.id); });
      p.head.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); select(n.id); if (panel.classList.contains('on')) panel.focus({ preventScroll: true }); } });
      p.head.addEventListener('pointerenter', ev => showTip(nodeTip(n), ev));
      p.head.addEventListener('pointermove', moveTip);
      p.head.addEventListener('pointerleave', hideTip);
      g._p = p; return g;
    }
    function placeBand(g, b, n) {
      const p = g._p;
      g.setAttribute('transform', `translate(${b.x},${b.y})`);
      g.classList.toggle('alt', b.i % 2 === 1);
      p.bg.setAttribute('width', b.w); p.bg.setAttribute('height', b.h);
      const dn = !!b.down;
      g.classList.toggle('v', dn);
      if (dn) { p.div.setAttribute('x1', 0); p.div.setAttribute('x2', b.w); p.div.setAttribute('y1', 0); p.div.setAttribute('y2', 0); }
      else { p.div.setAttribute('y1', 0); p.div.setAttribute('y2', b.h); p.div.setAttribute('x1', 0); p.div.setAttribute('x2', 0); }
      p.div.style.display = b.i === 0 ? 'none' : '';
      p.hbg.setAttribute('width', dn ? BAND_SIDE : b.w); p.hbg.setAttribute('height', dn ? b.h : BAND_HEAD);
      if (dn) { p.acc.setAttribute('x', 0); p.acc.setAttribute('y', 0); p.acc.setAttribute('width', 4); p.acc.setAttribute('height', b.h); }
      else { p.acc.setAttribute('x', 0); p.acc.setAttribute('y', 0); p.acc.setAttribute('width', b.w); p.acc.setAttribute('height', 4); }
      if (dn) { p.hline.setAttribute('x1', BAND_SIDE); p.hline.setAttribute('x2', BAND_SIDE); p.hline.setAttribute('y1', 0); p.hline.setAttribute('y2', b.h); }
      else { p.hline.setAttribute('x1', 0); p.hline.setAttribute('x2', b.w); p.hline.setAttribute('y1', BAND_HEAD); p.hline.setAttribute('y2', BAND_HEAD); }
      p.col.setAttribute('transform', dn ? `translate(${BAND_SIDE - 34},0)` : `translate(${b.w - 34},0)`);
      p.colP.setAttribute('d', S.expanded.has(n.id) ? 'M6,24 h10' : 'M6,24 h10 M11,19 v10');
      const key = Math.round(dn ? b.h : b.w) + ':' + dn + ':' + S.expanded.has(n.id);
      if (g._k !== key) {
        g._k = key;
        const c = laneCounts(n.id); p.stat.innerHTML = '';
        const label = String(n.label).toUpperCase();
        p.idx.textContent = String(b.i + 1).padStart(2, '0');
        if (dn) {
          /* cabecera lateral: el texto va en horizontal, apilado — se lee sin girar la cabeza */
          const W = BAND_SIDE - 30;
          const words = label.split(' '); let l1 = '', l2 = '';
          for (const w0 of words) { if (!l2 && textW((l1 + ' ' + w0).trim(), 11.5, 700) + (l1 + w0).length * 1.4 <= W) l1 = (l1 + ' ' + w0).trim(); else l2 = (l2 + ' ' + w0).trim(); }
          p.idx.setAttribute('x', 16); p.idx.setAttribute('y', 26);
          p.title.setAttribute('x', 16); p.title.setAttribute('y', 46); p.title.textContent = fitText(l1, W - l1.length * 1.4, 11.5, 700);
          p.sub.setAttribute('x', 16); p.sub.setAttribute('y', 62); p.sub.setAttribute('class', 'gx-bandt'); p.sub.textContent = l2 ? fitText(l2, W - l2.length * 1.4, 11.5, 700) : '';
          const yS = l2 ? 80 : 64;
          p.sub2.setAttribute('y', yS); p.sub2.textContent = n.subtitle ? fitText(n.subtitle, W, 11, 400, true) : '';
          p.stat.setAttribute('transform', `translate(16,${yS + 18})`);
          if (b.h > yS + 30) {
            const put = (txt, cls, k) => { const t = s('text', { class: 'gx-bandsx ' + (cls || ''), x: 0, y: k * 16 }, p.stat); t.textContent = txt; };
            put(nItems(c.n), '', 0);
            if (c.a && b.h > yS + 46) put(`● ${c.a} ${T.bandAdd}`, 'a', 1);
            if (c.m && b.h > yS + 62) put(`● ${c.m} ${T.bandMod}`, 'm', 2);
          }
          return;
        }
        p.sub.setAttribute('class', 'gx-bandst'); p.sub2.textContent = '';
        p.idx.setAttribute('x', 20); p.idx.setAttribute('y', 29); p.title.setAttribute('y', 29); p.sub.setAttribute('x', 20); p.sub.setAttribute('y', 47);
        p.stat.setAttribute('transform', 'translate(20,60)');
        const room = b.w - 76;
        p.title.setAttribute('x', 46);
        p.title.textContent = fitText(label, room - label.length * 1.4, 11.5, 700);
        p.sub.textContent = n.subtitle ? fitText(n.subtitle, b.w - 40, 11, 400, true) : '';
        let x = 0;
        const put = (txt, cls) => { const t = s('text', { class: 'gx-bandsx ' + (cls || ''), x }, p.stat); t.textContent = txt; x += textW(txt, 10.5, 600) + 10; };
        if (room > 60) {
          put(nItems(c.n));
          if (c.a && x + 60 < b.w - 40) put(`● ${c.a} ${T.bandAdd}`, 'a');
          if (c.m && x + 60 < b.w - 40) put(`● ${c.m} ${T.bandMod}`, 'm');
        }
      }
    }

    /* --- render con transición --- */
    let busyTimer = null;
    /* `S.busy`: hay un layout en marcha (los datos en vivo de graphx-fx esperan a que acabe) */
    async function relayout(o) { S.busy = (S.busy || 0) + 1; try { return await doRelayout(o); } finally { S.busy--; } }
    async function doRelayout(o) {
      o = o || {};
      /* solo secuencia: no hay grafo que colocar, asi que ni se carga ELK */
      if (!graphTab) { if (o.after) o.after(); return; }
      if (S.dead) return;
      const my = ++S.layoutId;
      clearEffects();
      hoverSet = null; hideTip();
      clearTimeout(busyTimer); busyTimer = setTimeout(() => busy.classList.add('on'), 180);
      const prevRects = S.rects;
      /* si el foco del teclado está en una tarjeta (o en una pastilla «más») que se va a rehacer, se le devuelve después */
      const ae = document.activeElement, focusId = ae && host.contains(ae) && ae.closest ? ((ae.closest('.gx-node') || {}).dataset || {}).id || (ae.closest('[data-more]') && ae.closest('[data-more]').getAttribute('data-more')) : null;
      syncFlags();
      const { vis, vedges, hidden } = computeVisible();
      /* `layout.density`: "compact" siempre; "auto", cuando hay muchos ficheros a la vista a la vez */
      if (FLAT) {
        const dm = spec.layout && spec.layout.density, nLeaves = [...vis].filter(id => !M.get(id).children.length).length;
        const dense = dm === 'compact' || (dm === 'auto' && nLeaves > 140);
        for (const n of M.values()) n._dense = dense && !n.children.length;
      }
      let L;
      try { L = await layout(vis, vedges, hidden, !!o.anchor); } catch (err) { busy.classList.remove('on'); clearTimeout(busyTimer); if (global.console) console.error(err); showState('error', err); return; }
      clearTimeout(busyTimer); busy.classList.remove('on');
      if (my !== S.layoutId) return;
      if (L.dir) { S.flow = L.dir; S.form = L.form || ''; host.classList.toggle('gx-framed', framed()); }
      syncDir();
      const bands = computeBands(L);
      if (bands.length) {
        const x0 = Math.min(...bands.map(b => b.x)), x1 = Math.max(...bands.map(b => b.x + b.w));
        const y0 = Math.min(...bands.map(b => b.y)), y1 = Math.max(...bands.map(b => b.y + b.h));
        const m = L.form === 'lanes' ? 2 : 12; L.bbox = { x: x0 - m, y: y0 - m, w: x1 - x0 + 2 * m, h: y1 - y0 + 2 * m };
      }
      const prevBands = new Map(S.bands.map(b => [b.id, b]));
      S.bands = bands;
      S.visible = vis; S.vedges = vedges; S.rects = L.rects; S.bbox = L.bbox; S.order = L.order || null;
      /* ejes, marcas y curvas de un layout propio: se rehacen con cada layout */
      gDeco.innerHTML = '';
      (L.deco || []).forEach(t => toSVG(t, gDeco));
      if (L.deco && L.deco.length && !reduce) { gDeco.classList.remove('gx-in'); raf(() => gDeco.classList.add('gx-in')); }
      syncDepthUI();

      /* En un móvil, un diagrama en una columna crece con ella y se recorre con la página, sin una segunda zona
         de desplazamiento dentro. Con una altura pedida al montar, o muy largo, no crece más y avisa de que sigue. */
      if (stackBelow || adaptive) {
        const col = !!(S.form === 'column' || L.grow) && !opts.height, own = stackBelow && spec.layout.stackBelow, room = Math.min(1.25, (viewSize().w - 20) / L.bbox.w);
        S.stackH = DASH ? 0 : stackBelow ? (stacked && (own || !opts.height) ? Math.min(STACK_MAX, Math.ceil(L.bbox.h * (own ? Math.max(1, room) : room)) + 52) : 0) : col ? clamp(Math.ceil(L.bbox.h * room) + 20, 240, STACK_MAX) : 0;
        const key = S.stackH && stage.querySelector('.gx-heatkey'); if (key) S.stackH += key.offsetHeight + 16;
        if (S.stackH) S.stackH += zoomBox.offsetHeight + 12;
        syncStage();
      }
      /* cámara: la pieza que se abre o se cierra se queda donde estaba en pantalla */
      let camTo = null;
      if (o.anchor && prevRects.has(o.anchor) && L.rects.has(o.anchor)) {
        const a = prevRects.get(o.anchor), b = L.rects.get(o.anchor);
        camTo = { k: S.cam.k, x: S.cam.x - (b.x - a.x) * S.cam.k, y: S.cam.y - (b.y - a.y) * S.cam.k };
        S.aim = null;
      } else if (o.hold && L.rects.has(o.hold.id) && !S.whole) {
        const r = L.rects.get(o.hold.id), v = viewSize(), k = Math.max(S.cam.k, readK(v) * READ_OK);
        camTo = { k, x: clamp(v.w * o.hold.fx, r.w * k / 2, v.w - r.w * k / 2) - (r.x + r.w / 2) * k, y: clamp(v.h * o.hold.fy, r.h * k / 2, v.h - r.h * k / 2) - (r.y + r.h / 2) * k };
        S.aim = null;
      } else if (o.focus) camTo = (S.aim = () => camFor(bboxOf(o.focus.nodes, o.focus.edges) || S.bbox, o.pad))();
      else if (o.fit || prevRects.size === 0) camTo = (S.aim = () => fitCam(S.bbox))();
      const camTurn = camTo ? ++camEpoch : 0;

      const items = [];
      const next = new Map(), handled = new Set();
      const order = [...vis].sort((a, b) => M.get(a).depth - M.get(b).depth);
      for (const id of order) {
        const n = M.get(id), r = L.rects.get(id); if (!r) continue;
        const kind = isGroup(id) ? 'group' : 'leaf';
        let el = S.els.get(id);
        if (el && el._kind !== kind) { fadeOut(el); el = null; }
        /* una forma se dibuja a su tamaño: si cambia (al girar el diagrama, la bifurcación se tumba),
           se rehace y se anima desde el rectángulo que ocupaba */
        let reshaped = null, morph = null;
        if (el && el._shape && kind === 'leaf') {
          const off = Math.abs(r.w - el._sz.w) > .5 || Math.abs(r.h - el._sz.h) > .5;
          /* En el árbol no se escala: el detalle se despliega como una persiana y una carpeta que se abre
             funde su tarjeta de grupo con la de carpeta abierta, cada una dibujada a su tamaño */
          if (FLAT && (off || el._sig !== sigOf(n))) { morph = { old: el, from: el._r || r, same: el._sh === effShape(n) }; handled.add(el); el = null; }
          else if (!FLAT && (off || el._side !== n.labelSide)) { reshaped = el._r; el.remove(); el = null; }
        }
        /* datos nuevos que cambian el dibujo de una tarjeta (una serie de graphx-fx): se rehace y se anima desde donde estaba */
        if (el && el._finishSize && (Math.abs(el._finishSize.w - r.w) > .5 || Math.abs(el._finishSize.h - r.h) > .5)) n._stale = true;
        if (el && n._stale && (kind === 'leaf' || n.children.length)) { reshaped = el._r; el.remove(); el = null; }
        n._stale = false;
        const fresh = !el;
        if (fresh) {
          el = kind === 'group' ? makeGroup(n) : makeLeaf(n, r);
          (kind === 'group' ? gGroups : gNodes).appendChild(el);
          bindNode(el, n.id);
        } else if (kind === 'group') gGroups.appendChild(el);
        next.set(id, el);
        let from = fresh ? null : el._r;
        if (fresh) {
          /* lo nuevo nace de su antepasado anterior: se lee como «se abre en su sitio» */
          const anc = [n.parent].concat(ancestors(M, id)).find(a => a != null && prevRects.has(a));
          const pr = prevRects.get(id) || (anc ? prevRects.get(anc) : null);
          from = pr ? { x: pr.x + pr.w / 2 - r.w * .3, y: pr.y + pr.h / 2 - r.h * .3, w: r.w * .6, h: r.h * .6 } : { x: r.x + r.w * .2, y: r.y + r.h * .2, w: r.w * .6, h: r.h * .6 };
          if (reshaped) from = reshaped; else if (!morph) el.style.opacity = 0;
        }
        if (morph) {
          const o = morph.old, a = morph.from, oz = o._sz, at = { x: a.x, y: a.y }, clip = { w0: oz.w, h0: oz.h, w1: r.w, h1: r.h };
          const nf = Object.assign({}, at, { w: r.w, h: r.h }), of = Object.assign({}, at, { w: oz.w, h: oz.h }), ot = { x: r.x, y: r.y, w: oz.w, h: oz.h };
          if (morph.same && r.w >= oz.w - .5 && r.h >= oz.h - .5) { o.remove(); items.push({ el, n, from: nf, to: r, kind, clip }); }
          else if (morph.same) { el.style.opacity = 0; items.push({ el, n, from: nf, to: r, kind }, { el: o, n, from: of, to: ot, kind, dying: true, clip }); }
          else { el.style.opacity = 0; items.push({ el, n, from: nf, to: r, kind, fade: 1 }, { el: o, n, from: of, to: ot, kind, dying: true, fade: -1 }); }
          continue;
        }
        items.push({ el, n, from, to: r, fresh: fresh && !reshaped, kind });
      }
      for (const [id, el] of S.els) {
        if (next.has(id) && next.get(id) === el) continue;
        if (handled.has(el)) continue;
        if (!el.isConnected) continue;
        let p = M.get(id).parent; while (p != null && !L.rects.has(p)) p = M.get(p).parent;
        const target = p != null && isGroup(p) ? null : (p != null ? L.rects.get(p) : null);
        const from = el._r;
        if (target && from) items.push({ el, n: M.get(id), from, to: { x: target.x + target.w * .3, y: target.y + target.h * .3, w: from.w * .5, h: from.h * .5 }, dying: true, kind: el._kind });
        else fadeOut(el);
      }
      S.els = next;
      S.edgeEls.forEach(x => { x.g.classList.add('gx-out'); if (x.lab) x.lab.classList.add('gx-out'); setTimeout(() => { x.g.remove(); x.lab && x.lab.remove(); }, 180); });
      S.edgeEls = [];

      const bandItems = [];
      const nextBands = new Map();
      for (const b of bands) {
        let el = S.bandEls.get(b.id); const fresh = !el;
        if (fresh) { el = makeBand(M.get(b.id)); gBands.appendChild(el); el.style.opacity = 0; }
        nextBands.set(b.id, el);
        bandItems.push({ el, n: M.get(b.id), from: prevBands.get(b.id) || null, to: b, fresh });
      }
      for (const [id, el] of S.bandEls) if (!nextBands.has(id)) fadeOut(el);
      S.bandEls = nextBands;
      const fb = bands.length ? (() => { const L0 = bands[0], L1 = bands[bands.length - 1];
        return L0.down ? { x: L0.x, y: L0.y, w: L0.w, h: L1.y + L1.h - L0.y } : { x: L0.x, y: L0.y, w: L1.x + L1.w - L0.x, h: L0.h }; })() : null;
      const pf = S.frameBox || fb;
      S.frameBox = fb;
      frameR.style.display = fb ? '' : 'none';
      /* líneas del árbol: las que siguen se reutilizan, las nuevas aparecen y las que sobran se apagan */
      const wireNext = new Map();
      (L.wires || []).forEach(w => {
        const key = `${w.kind}:${w.from}>${w.to != null ? w.to : '+'}`;
        let o = S.wires.get(key);
        /* las de «··· N más» van debajo: su tramo de tronco no tapa el de las tarjetas */
        if (!o) { o = { el: s('path', { class: 'gx-wire' }), fresh: true }; o.el.style.opacity = 0; if (w.more) gWires.insertBefore(o.el, gWires.firstChild); else gWires.appendChild(o.el); } else o.fresh = false;
        const tone = w.tone || (w.to != null ? M.get(w.to).delta : null);
        o.w = w; o.el.setAttribute('class', `gx-wire k-${w.kind}${w.more ? ' more' : ''}${tone ? ' d-' + tone : ''}`);
        wireNext.set(key, o);
      });
      const wireOut = [...S.wires.entries()].filter(([k]) => !wireNext.has(k)).map(([, o]) => o);
      S.wires = wireNext; S.treePos = L.pos || null;
      const headNow = (id, el) => (L.heads && L.heads.get(id)) || (el && el._head) || null;
      /* en el árbol, los hijos que aparecen al abrir una carpeta entran en cascada, uno tras otro */
      if (FLAT && !reduce) {
        const k = new Map();
        items.filter(it => it.fresh).forEach(it => { const p = it.n.parent; const i = k.get(p) || 0; k.set(p, i + 1); it.delay = Math.min(i * .045, .4); });
      }
      const camFrom = Object.assign({}, S.cam);
      /* graphx-fx puede escalonar la entrada (cascada por rango) y alargar la transición */
      const D = FX ? FX.beforeTween(items, prevRects.size === 0, dur) : dur;
      await tween(t0 => {
        const t = t0;
        if (camTo && camTurn === camEpoch && !eyeT) box = look();
        for (const it of bandItems) {
          const r = it.from ? lerpRect(it.from, it.to, t) : it.to;
          placeBand(it.el, Object.assign({}, it.to, r), it.n);
          if (it.fresh) it.el.style.opacity = t;
        }
        if (fb) {
          const f = pf ? lerpRect(pf, fb, t) : fb;
          [clipR, frameR].forEach(r => { r.setAttribute('x', f.x); r.setAttribute('y', f.y); r.setAttribute('width', f.w); r.setAttribute('height', f.h); });
        }
        const cur = new Map();
        for (const it of items) {
          const t = it.delay ? clamp((t0 - it.delay) / (1 - it.delay), 0, 1) : t0;
          const r = lerpRect(it.from || it.to, it.to, it.from ? t : 1);
          (it.kind === 'group' ? placeGroup : placeLeaf)(it.el, r, it.n);
          it.el._r = it.dying ? it.from : it.to;
          if (it.fresh) it.el.style.opacity = t;
          if (it.dying && !it.clip) it.el.style.opacity = 1 - t;
          if (it.fade > 0) it.el.style.opacity = t;
          /* persiana: lo que se ve de la tarjeta va del tamaño de antes al de después */
          if (it.clip) {
            const c = it.clip, z = it.el._sz, cw = lerp(c.w0, c.w1, t), ch = lerp(c.h0, c.h1, t);
            it.el.style.clipPath = t < 1 ? `inset(-12px ${Math.max(0, z.w - cw).toFixed(1)}px ${Math.max(0, z.h - ch).toFixed(1)}px -12px round 10px)` : '';
          }
          /* las líneas del árbol siguen a la tarjeta tal como se ve (con la persiana a medio abrir) */
          const vr = it.clip ? { x: r.x, y: r.y, w: lerp(it.clip.w0, it.clip.w1, t), h: lerp(it.clip.h0, it.clip.h1, t) } : r;
          if (!it.dying || !cur.has(it.n.id)) cur.set(it.n.id, { r: vr, el: it.el });
        }
        const drawWire = (o, op) => {
          const w = o.w, a = cur.get(w.from), b = w.toBox ? { r: w.toBox } : w.to != null ? cur.get(w.to) : a, p = w.prev != null ? cur.get(w.prev) : null;
          if (a && b && (w.prev == null || p)) o.el.setAttribute('d', LAYOUTS.wire(w.kind, a.r, b.r, headNow(w.from, a.el) || a.r.h, w.toBox ? w.toBox.h : headNow(w.to, b.el) || b.r.h, p && p.r, p && (headNow(w.prev, p.el) || p.r.h)));
          if (op != null) o.el.style.opacity = op;
        };
        wireNext.forEach(o => drawWire(o, o.fresh ? t0 : null));
        wireOut.forEach(o => drawWire(o, 1 - t0));
        if (camTo && camTurn === camEpoch) setCam(lerpCam(camFrom, camTo, t0));
      }, (items.length ? D : 0));
      items.forEach(it => { if (it.dying) it.el.remove(); else { it.el.style.opacity = ''; it.el._r = it.to; } it.el.style.clipPath = ''; });
      wireOut.forEach(o => o.el.remove());
      wireNext.forEach(o => { o.el.style.opacity = ''; o.fresh = false; });
      bandItems.forEach(it => { it.el.style.opacity = ''; });
      if (my !== S.layoutId) return;

      for (const v of vedges) {
        const p = L.paths.get(v.id); if (!p) continue;
        const e = makeEdge(v, p);
        gEdges.appendChild(e.g); if (e.lab) gLabels.appendChild(e.lab);
        bindEdge(e.g, v); if (e.lab) bindEdge(e.lab, v);
        if (!reduce) {
          e.g.classList.add('gx-in'); if (e.lab) { e.lab.classList.add('gx-in'); if (e.g._inDelay) e.lab.style.animationDelay = e.g._inDelay + 'ms'; }
          /* pathLength normaliza la longitud: el trazo se dibuja entero sea cual sea su tamaño */
          e.g._line.setAttribute('pathLength', '1');
          setTimeout(() => { e.g.classList.remove('gx-in'); e.g._line.removeAttribute('pathLength'); if (e.lab) e.lab.classList.remove('gx-in'); }, 700 + (e.g._inDelay || 0));
        }
        S.edgeEls.push(e);
      }
      applyHighlight();
      drawMini(); syncRove(); showState(M.size ? null : 'empty');
      const agg = S.vedges.find(e => e.list.length > 1);
      legend.querySelector('.gx-lg-bundle')?.remove();
      if (agg) h('div', 'gx-lg-bundle', `<span class="gx-lg-agg">+${agg.list.length - 1}</span> ${esc(T.edgeKinds.agg)}`, legend);
      if (FX) FX.afterLayout();
      if (SYS) SYS.afterLayout();
      if (focusId && (!document.activeElement || !host.contains(document.activeElement) || document.activeElement === host)) {
        const el = S.els.get(focusId) || (M.has(focusId) ? S.els.get(repOf(focusId)) : null);
        if (el && el.focus) try { el.focus({ preventScroll: true }); } catch (_) { }
      }
      if (o.after) o.after();
      if (fxRoute && fxFocus) setFocusSet(fxFocus.nodes, fxFocus.edges);
      refreshEffects();
    }
    /* lo que una forma necesita saber del estado: si su detalle está abierto y cuántas coincidencias del filtro tiene dentro */
    function syncFlags() {
      for (const n of M.values()) { n._open = S.detail.has(n.id); n._hits = S.focus ? (S.focus.hits.get(n.id) || 0) : 0; }
    }
    function fadeOut(el) { el.style.transition = 'opacity .18s'; el.style.opacity = 0; setTimeout(() => el.remove(), 200); }
    function tween(fn, ms) {
      return new Promise(res => {
        if (!ms) { fn(1); return res(); }
        const t0 = now();
        const step = () => { const t = clamp((now() - t0) / ms, 0, 1); fn(ease(t)); if (t < 1) raf(step); else res(); };
        raf(step);
      });
    }

    /* --- cámara --- */
    /* Lo que sigue a la cámara (minimapa, cabecera fija, avisos, efectos) se dibuja con ella. Un gesto (rueda, arrastre,
       pellizco) puede moverla varias veces por fotograma: la primera se dibuja al momento y las demás, juntas en el
       siguiente. El tamaño del lienzo se lee antes de escribir nada: leerlo entre escrituras obliga al navegador a
       recolocar todo el diagrama otra vez. */
    let eyeT = 0, box = null, drawn = false, eyeDue = false;
    const look = () => ({ stage: stage.getBoundingClientRect(), svg: svg.getBoundingClientRect() });
    /* lo llama cada gesto: las medidas valen hasta el fotograma siguiente */
    function eye() { if (!eyeT) { eyeT = raf(eyeFrame); box = null; } return box || (box = look()); }
    const eyeSize = el => { const r = (box || look())[el || 'stage']; return { w: r.width || 900, h: r.height || 560 }; };
    function eyeFrame() {
      eyeT = 0; if (!eyeDue || S.dead) { box = null; drawn = false; return; }
      eyeDue = false; eyeT = raf(eyeFrame); if (!box) box = look();
      if (S.view === 'graph') { placeMore(); drawMiniView(); drawSticky(); if (FX) FX.cam(S.cam); } else { pinHeads(); placeMore(); syncZoom(); }
      box = null;
    }
    /* escribe la cámara y dibuja lo que la sigue, ahora o en el próximo fotograma del gesto */
    function follow(write, draw) {
      if (!box) box = look();
      write();
      if (eyeT && drawn) { eyeDue = true; return; }
      drawn = !!eyeT; draw(); if (!eyeT) box = null;
    }
    function setCam(c) {
      S.cam = c;
      follow(() => world.setAttribute('transform', `translate(${c.x},${c.y}) scale(${c.k})`), () => { drawMiniView(); drawSticky(); drawMore(); if (FX) FX.cam(c); });
    }
    /* Cuando la cabecera real sale de la vista (zoom o desplazamiento), su nombre queda
       fijado al borde del lienzo, en el tramo de pantalla que ocupa su carril. */
    function drawSticky() {
      if (!S.bands.length || S.view !== 'graph') { if (sticky.className !== 'gx-sticky') sticky.className = 'gx-sticky'; return; }
      const v = eyeSize(), c = S.cam, dn = S.bands[0].down;
      const headOut = dn ? (S.bands[0].x + BAND_SIDE) * c.k + c.x < 6 : (S.bands[0].y + BAND_HEAD) * c.k + c.y < 6;
      sticky.className = 'gx-sticky' + (headOut ? ' on' : '') + (dn ? ' v' : '');
      if (!headOut) return;
      if (sticky._n !== S.bands.length || sticky._dn !== dn) {
        sticky.innerHTML = S.bands.map(b => `<button type="button" data-id="${esc(b.id)}"><b>${String(b.i + 1).padStart(2, '0')}</b><span>${esc(M.get(b.id).label)}</span></button>`).join('');
        sticky.querySelectorAll('button').forEach(el => el.onclick = ev => { ev.stopPropagation(); select(el.dataset.id); });
        sticky._n = S.bands.length; sticky._dn = dn;
      }
      [...sticky.children].forEach((el, i) => {
        const b = S.bands[i]; if (!b) return;
        const a = dn ? b.y * c.k + c.y : b.x * c.k + c.x, len = (dn ? b.h : b.w) * c.k;
        const lo = Math.max(a, 0), hi = Math.min(a + len, dn ? v.h : v.w);
        el.style.display = hi - lo > 26 ? '' : 'none';
        if (dn) { el.style.top = lo + 'px'; el.style.height = (hi - lo) + 'px'; el.style.left = ''; el.style.width = ''; }
        else { el.style.left = lo + 'px'; el.style.width = (hi - lo) + 'px'; el.style.top = ''; el.style.height = ''; }
        el.classList.toggle('lit', !!S.bandEls.get(b.id) && S.bandEls.get(b.id).classList.contains('lit'));
      });
    }
    const lerpCam = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), k: lerp(a.k, b.k, t) });
    function viewSize(el) { const r = (el || stage).getBoundingClientRect(); return { w: r.width || 900, h: r.height || 560 }; }
    /* --- márgenes seguros: una sola función dice qué parte del lienzo está tapada --- */
    /* Todo lo que flota sobre el lienzo quita sitio al encuadre. Para que un elemento nuevo cuente basta con
       que lleve `data-gx-float` (y `data-gx-float="ignore"` si no debe contar). Se mide su sitio final, sin
       la transición con la que entra. Devuelve { w, h, spots: [{x, y, w, h}] } en px del lienzo. */
    const FLOATS = '.gx-panel.on,.gx-legend.on,.gx-mini,.gx-seqctl,.gx-heatkey,.gx-tour,[data-gx-float]';
    function safeArea(el, but) {
      const v = viewSize(el), base = stage.getBoundingClientRect(), spots = [], long = longStage();
      if (base.width) host.querySelectorAll(FLOATS).forEach(f => {
        if ((f === legend && !f.classList.contains('on')) || (long && (f === zoomBox || f === seqCtl)) || f === but || (but && but.includes && but.includes(f)) || f.dataset.gxFloat === 'ignore') return;
        const q = f.getBoundingClientRect(); if (!q.width || !q.height) return;
        const own = f.offsetParent === stage;
        const b = own ? { x: f.offsetLeft, y: f.offsetTop, w: f.offsetWidth, h: f.offsetHeight } : { x: q.left - base.left, y: q.top - base.top, w: q.width, h: q.height };
        const x0 = Math.max(b.x, 0), y0 = Math.max(b.y, 0), x1 = Math.min(b.x + b.w, v.w), y1 = Math.min(b.y + b.h, v.h);
        if (x1 - x0 < 4 || y1 - y0 < 4 || (x1 - x0) * (y1 - y0) > v.w * v.h * .85) return;
        spots.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
      });
      return { w: v.w, h: v.h, spots };
    }
    /* lo que no debe quedar tapado ni cortado: tarjetas, cabeceras de grupo y de carril, y etiquetas */
    function frameItems() {
      const out = [];
      S.rects.forEach((r, id) => out.push(isGroup(id) ? { x: r.x, y: r.y, w: Math.min(r.w, 220), h: 40, head: true } : Object.assign({ id }, r)));
      S.bands.forEach(b => out.push(b.down ? { x: b.x, y: b.y, w: BAND_SIDE, h: Math.min(b.h, 90), head: true } : { x: b.x, y: b.y, w: Math.min(b.w, 200), h: BAND_HEAD, head: true }));
      return out;
    }
    /* Escala a la que el texto (11–13 px en el mundo) se lee sin esfuerzo. Por debajo de `READ_OK` de ella,
       en vez de encoger el diagrama entero se abre por el principio y se avisa de que hay más. */
    const READ_OK = .92, STACK_MAX = 3200;
    const isNarrow = v => (v || viewSize()).w < 560;
    const readK = v => (isNarrow(v) ? 1.1 : 1);
    const sized = () => stage.getBoundingClientRect().width > 0;
    /* Encuadra una caja del mundo, sin nada tapado. Con `minK`, si no cabe a esa escala se ve su principio. */
    function camFor(b, pad, el, maxK, minK) {
      pad = pad != null ? pad : 36;
      const graph = !el || el === svg, a = safeArea(el);
      if (!LAYOUTS || !LAYOUTS.frame) {
        const k = clamp(Math.min((a.w - pad * 2) / Math.max(b.w, 1), (a.h - pad * 2) / Math.max(b.h, 1)), .12, maxK || 1.6);
        return { k, x: (a.w - b.w * k) / 2 - b.x * k, y: (a.h - b.h * k) / 2 - b.y * k };
      }
      const inside = r => r.x < b.x + b.w && r.x + r.w > b.x && r.y < b.y + b.h && r.y + r.h > b.y;
      const items = graph ? frameItems().filter(inside) : [];
      const o = { w: a.w, h: a.h, pad: Math.min(pad, a.w * .06), spots: a.spots, items, max: maxK || 1.6 };
      const cam = LAYOUTS.frame(b, o);
      return minK && cam.k < minK && sized() ? LAYOUTS.reading(b, Object.assign(o, { k: minK, pad: 16 })) : cam;
    }
    /* por dónde empieza el diagrama: las piezas a las que no llega nada, en la primera capa */
    function startItems(items) {
      const leaves = items.filter(r => !r.head); if (!leaves.length) return [];
      const down = flowDown(), at = r => (down ? r.y : r.x);
      const first = Math.min(...leaves.map(at)), layer = leaves.filter(r => at(r) < first + 40), into = new Set(S.vedges.filter(v => !v.back).map(v => v.to));
      /* en un dibujo partido en filas la primera capa no dice nada: manda la primera pieza escrita sin entradas */
      if (S.plan && S.plan.wrap && !MODE) { const one = leaves.filter(r => !into.has(r.id)).sort((p, q) => M.get(p.id).order - M.get(q.id).order)[0]; if (one) return [one]; }
      const src = MODE ? [] : layer.filter(r => !into.has(r.id));
      return (src.length ? src : layer).sort((p, q) => (MODE ? p.y - q.y || p.x - q.x : M.get(p.id).order - M.get(q.id).order)).slice(0, 3);
    }
    /* Encuadre con el que se abre: el diagrama entero si se lee; si no, su principio a tamaño de lectura.
       `whole`: entero aunque no se lea (segunda pulsación en ◎). `layout.fit: "all"` lo pide siempre. */
    function fitCam(b, whole) {
      if (!b) return S.cam;
      /* un tablero (graphx-panels.js) está hecho a la medida del ancho: entero si se lee; si no, desde arriba */
      if (DASH) {
        S.whole = true;
        const v = viewSize(), pad = v.w < 640 ? 12 : 24, k = clamp((v.w - pad * 2) / Math.max(b.w, 1), .5, 1.2);
        /* sin un alto pedido, el lienzo crece con el tablero y se recorre con el scroll de la página */
        if (!opts.height) { box = null; host.classList.add('gx-autoh'); stage.style.setProperty('--gx-h', Math.ceil(clamp(b.h * k + pad * 2, 200, 6000)) + 'px'); if (!S.present && !S.expanded2) return { k, x: (v.w - b.w * k) / 2 - b.x * k, y: pad - b.y * k }; }
        const all = camFor(b, pad, null, 1.2);
        return all.k >= Math.min(k, .78) ? all : { k, x: (v.w - b.w * k) / 2 - b.x * k, y: pad - b.y * k };
      }
      const v = viewSize(), narrow = isNarrow(v), pad = narrow ? 10 : 26, a = safeArea();
      if (!LAYOUTS || !LAYOUTS.frame) return camFor(b);
      const items = frameItems(), k = readK(v);
      const o = { w: a.w, h: a.h, pad, spots: a.spots, items, top: stage.classList.contains('gx-stacked'), max: narrow ? 1.25 : FLAT ? 1.1 : 1.5 };
      /* el minimapa y la clave de calor ceden el sitio (`yieldFloats`): solo cuentan si no tienen adónde ir.
         Y si se ve entero no hay minimapa (`placeMore`). */
      const key = stage.querySelector('.gx-heatkey'), soft = [S.miniForced ? null : mini, key].filter(Boolean);
      o.spots = safeArea(null, soft).spots;
      /* si no se ve entero, el minimapa ocupa su esquina: la clave no se corre hasta allí */
      const corner = () => (S.whole || !S.minimap || !mini.offsetWidth ? [] : [{ x: mini.offsetLeft, y: mini.offsetTop, w: mini.offsetWidth, h: mini.offsetHeight }]);
      const keep = (cam, again) => {
        if (!key || slide(key, cam, items, o.spots.concat(corner()))) return cam;
        o.spots = safeArea(null, soft.filter(e => e !== key)).spots; return again();
      };
      S.whole = true;
      const all = keep(LAYOUTS.frame(b, o), () => LAYOUTS.frame(b, o));
      S.whole = whole || !sized() || (spec.layout && spec.layout.fit === 'all') || all.k >= k * READ_OK;
      if (S.whole) return all;
      o.spots = safeArea(null, soft).spots;
      const band = S.bands[0], read = () => LAYOUTS.reading(b, Object.assign(o, { k, pad: narrow ? 8 : 18, start: startItems(items), sticky: band && !band.down ? band.y + BAND_HEAD : null }));
      const cam = keep(read(), read);
      /* si solo asoman por fuera unos píxeles, tan pocos que «N más» no los cuenta, se encoge un poco y se ve entero */
      if (all.k >= k * .76) {
        const out = items.map(r => beyond(r, cam, v)).filter(o => SIDES.some(d => o[d] > 0));
        if (out.length && !out.some(o => SIDES.some(d => o[d] > o.of[d]))) { S.whole = true; return all; }
      }
      /* un minimapa que taparía piezas al abrir se recoge en su pestaña: «N más» ya dice que hay más */
      if (!S.miniForced && (S.minimap || S.tucked)) {
        const m = { x: mini.offsetParent && !S.tucked ? mini.offsetLeft : 12, w: S.tucked ? S.tucked.w : mini.offsetWidth, h: S.tucked ? S.tucked.h : mini.offsetHeight };
        m.y = v.h - m.h - 12;
        const over = m.w > 0 && items.some(r => r.x * cam.k + cam.x < m.x + m.w && (r.x + r.w) * cam.k + cam.x > m.x && r.y * cam.k + cam.y < m.y + m.h && (r.y + r.h) * cam.k + cam.y > m.y);
        if (over !== !!S.tucked) { S.tucked = over ? { w: m.w, h: m.h } : null; setMinimap(!over); }
      }
      return cam;
    }
    /* corre la clave por el borde de abajo hasta un hueco donde no tape nada; si no lo hay, la deja en su esquina */
    function slide(el, cam, items, spots) {
      const v = viewSize(), w = el.offsetWidth, hh = el.offsetHeight, y = v.h - hh - 12;
      el.style.left = el.style.right = '';
      if (!w || !sized()) return true;
      const busy = items.filter(r => !r.head).map(r => ({ x: r.x * cam.k + cam.x, y: r.y * cam.k + cam.y, w: r.w * cam.k, h: r.h * cam.k })).concat(spots).filter(r => r.y < y + hh + 6 && r.y + r.h > y - 6);
      for (let x = v.w - w - 12; x >= 12; x -= 12) if (!busy.some(r => r.x < x + w + 6 && r.x + r.w > x - 6)) {
        if (x < v.w - w - 13) { el.style.left = Math.round(x) + 'px'; el.style.right = 'auto'; }
        return true;
      }
      return false;
    }
    function bboxOf(nodes, edges) {
      const R = [];
      (nodes || []).forEach(id => { const r = S.rects.get(repOf(id)); if (r) R.push(r); });
      (edges || []).forEach(id => { const v = vedgeOf(id); if (v) [v.from, v.to].forEach(x => { const r = S.rects.get(x); if (r) R.push(r); }); });
      if (!R.length) return null;
      const x0 = Math.min(...R.map(r => r.x)), y0 = Math.min(...R.map(r => r.y));
      const x1 = Math.max(...R.map(r => r.x + r.w)), y1 = Math.max(...R.map(r => r.y + r.h));
      const p = 40; return { x: x0 - p, y: y0 - p, w: x1 - x0 + 2 * p, h: y1 - y0 + 2 * p };
    }
    let camEpoch = 0;
    /* Lo que está encuadrado, para repetirlo si cambia el tamaño del lienzo. En cuanto alguien mueve la
       cámara a mano deja de valer: entonces se conserva el punto que está mirando. */
    function aim(fn, which) { if (which === 'seq') S.seqAim = fn; else S.aim = fn; return animateCam(fn(), which); }
    function grab() { camEpoch++; if (S.view === 'graph') S.aim = null; else S.seqAim = null; }
    function animateCam(to, which) {
      const epoch = ++camEpoch;
      const from = Object.assign({}, which === 'seq' ? S.seqCam : S.cam);
      return tween(t => epoch === camEpoch && (which === 'seq' ? setSeqCam : setCam)(lerpCam(from, to, t)), dur);
    }
    /* Al abrirse el panel (o la leyenda) sobre la pieza elegida, el lienzo se corre lo justo para que se vea */
    function uncover(id) {
      const r = S.rects.get(repOf(id)); if (!r || S.view !== 'graph' || !sized() || !LAYOUTS || !LAYOUTS.freeAreas) return;
      const a = safeArea(), c = S.cam, q = { x: r.x * c.k + c.x, y: r.y * c.k + c.y, w: r.w * c.k, h: Math.min(r.h * c.k, 120) };
      if (!a.spots.some(p => q.x < p.x + p.w && q.x + q.w > p.x && q.y < p.y + p.h && q.y + q.h > p.y)) return;
      let best = null;
      LAYOUTS.freeAreas({ x: 12, y: 12, w: a.w - 24, h: a.h - 24 }, a.spots.map(p => ({ x: p.x - 12, y: p.y - 12, w: p.w + 24, h: p.h + 24 }))).forEach(f => {
        const go = (at, len, lo, room) => (len > room ? lo - at : Math.max(lo - at, 0) + Math.min(lo + room - at - len, 0));
        const dx = go(q.x, q.w, f.x, f.w), dy = go(q.y, q.h, f.y, f.h), d = Math.hypot(dx, dy) + (q.w > f.w || q.h > f.h ? 1e4 : 0);
        if (!best || d < best.d) best = { d, dx, dy };
      });
      if (best) { S.nudged = true; animateCam({ k: c.k, x: c.x + best.dx, y: c.y + best.dy }); }
    }
    /* --- «hay más»: en cada borde por el que sigue el diagrama, cuántas piezas quedan y cómo ir --- */
    const SIDES = ['up', 'left', 'right', 'down'];
    const moreB = Object.fromEntries(SIDES.map(d => { const b = h('button', 'gx-moreb ' + d, null, moreNav); b.type = 'button'; b.hidden = true; b.onclick = ev => { ev.stopPropagation(); step(d); }; return [d, b]; }));
    function step(d) {
      const seq = S.view !== 'graph', c = seq ? S.seqCam : S.cam, v = viewSize(), b = seq ? S.seq.bbox : S.bbox, pad = 24;
      grab();
      const to = { k: c.k, x: c.x, y: c.y }, axis = d === 'up' || d === 'down' ? 'y' : 'x', size = axis === 'y' ? v.h : v.w, at = b[axis], len = axis === 'y' ? b.h : b.w;
      const first = pad - at * c.k, last = Math.min(size - pad - (at + len) * c.k, first);
      to[axis] = clamp(c[axis] + (d === 'down' || d === 'right' ? -1 : 1) * size * .78, Math.min(last, c[axis]), Math.max(first, c[axis]));
      animateCam(to, seq ? 'seq' : 'graph');
    }
    /* cuánto sale una pieza por cada borde, y a partir de cuánto cuenta como fuera */
    function beyond(r, c, v, top) {
      const x = r.x * c.k + c.x, y = r.y * c.k + c.y, w = Math.max(r.w * c.k, 1), h = r.h * c.k;
      return { up: (top || 0) - y, down: y + h - v.h, left: -x, right: x + w - v.w, of: { up: h * .34, down: h * .34, left: w * .34, right: w * .34 } };
    }
    let moreT = 0;
    function drawMore() { if (reduce) return placeMore(); if (!moreT) moreT = raf(() => { moreT = 0; if (!S.dead) placeMore(); }); }
    function placeMore() {
      const seq = S.view !== 'graph', c = seq ? S.seqCam : S.cam, n = { up: 0, down: 0, left: 0, right: 0 };
      const quiet = !sized() || !c || S.present || (S.tour >= 0 && !seq) || insight;
      const v = eyeSize(), top = seq && S.seq && S.seq.shift ? (S.seq.pinH + S.seq.shift) * c.k + c.y : 0;
      /* cuenta como «fuera» la que asoma tan poco que no se lee: menos de dos tercios */
      const weigh = r => { const o = beyond(r, c, v, top), d = SIDES.reduce((p, q) => (o[q] - o.of[q] > o[p] - o.of[p] ? q : p)); if (o[d] > o.of[d]) n[d]++; };
      if (!quiet) {
        if (seq) ((S.seq && S.seq.msgEls) || []).forEach(g => weigh({ x: Math.min(g._pts.x1, g._pts.x2), w: Math.abs(g._pts.x1 - g._pts.x2), y: g._pts.y - 8, h: 16 }));
        else S.rects.forEach((r, id) => { if (!isGroup(id)) weigh(r); });
      }
      /* con todo a la vista el minimapa no dice nada y quita sitio: aparece cuando hay algo fuera */
      const all = !SIDES.some(d => n[d]) && sized() && !seq && !S.miniForced && S.bbox && !!adaptive;
      if (S.allSeen !== all) { S.allSeen = all; stage.classList.toggle('gx-allseen', all); markMini(); clearCorner(); }
      const any = SIDES.some(d => n[d]), spots = any ? safeArea().spots : [];
      /* primero los textos, luego las medidas y al final los sitios: medir entre escrituras recoloca el diagrama en cada borde */
      const on = SIDES.filter(d => {
        const b = moreB[d]; if (b.hidden !== !n[d]) b.hidden = !n[d]; if (!n[d]) return false;
        const text = T.more[d].replace('{n}', n[d]);
        if (b.textContent !== text) { b.textContent = text; b.setAttribute('aria-label', T.moreAria[d].replace('{n}', n[d])); b.title = b.getAttribute('aria-label'); }
        return true;
      });
      const sizes = seq ? [] : on.map(d => ({ w: moreB[d].offsetWidth, h: moreB[d].offsetHeight }));
      on.forEach((d, i) => {
        const b = moreB[d], side = d === 'left' || d === 'right', z = sizes[i];
        /* en el tramo libre más largo de su borde: ni debajo del minimapa ni de la leyenda */
        const size = side ? v.h : v.w, cuts = spots.filter(s => (d === 'up' ? s.y < 44 : d === 'down' ? s.y + s.h > v.h - 44 : d === 'left' ? s.x < 100 : s.x + s.w > v.w - 100)).map(s => (side ? [s.y, s.y + s.h] : [s.x, s.x + s.w])).sort((p, q) => p[0] - q[0]);
        let from = 0, best = [0, 0];
        cuts.concat([[size, size]]).forEach(([p, q]) => { if (p - from > best[1] - best[0]) best = [from, p]; from = Math.max(from, q); });
        const mid = Math.round((best[0] + best[1]) / 2), key = side ? 'top' : 'left';
        if (seq) { b.style[key] = mid + 'px'; return; }
        /* y dentro de ese tramo, donde no pise ninguna pieza; si ya está en un hueco, ni se mueve */
        const half = (side ? z.h : z.w) / 2 + 4, deep = (side ? z.w : z.h) + 10;
        const under = []; S.rects.forEach((r, id) => {
          if (isGroup(id)) return;
          const x = r.x * c.k + c.x, y = r.y * c.k + c.y, w = r.w * c.k, h = r.h * c.k;
          if (d === 'up' ? y < deep && y + h > 0 : d === 'down' ? y + h > v.h - deep && y < v.h : d === 'left' ? x < deep && x + w > 0 : x + w > v.w - deep && x < v.w) under.push(side ? [y, y + h] : [x, x + w]);
        });
        const free = p => p - half >= best[0] && p + half <= best[1] && !under.some(([p0, p1]) => p + half > p0 && p - half < p1);
        let at = parseFloat(b.style[key]);
        if (!(at >= 0) || !free(at)) { at = mid; for (let i = 0; i <= (best[1] - best[0]) / 2; i += 6) { if (free(mid - i)) { at = mid - i; break; } if (free(mid + i)) { at = mid + i; break; } } }
        if (b.style[key] !== at + 'px') b.style[key] = at + 'px';
      });
    }
    function zoomAt(f, cx, cy, which) {
      const c = which === 'seq' ? S.seqCam : S.cam;
      /* hacia fuera, hasta ver el diagrama entero con algo de aire; hacia dentro, hasta tres veces */
      const b = which === 'seq' ? S.seq && S.seq.bbox : S.bbox, v = eyeSize();
      const lo = b ? clamp(Math.min(v.w / Math.max(b.w, 1), v.h / Math.max(b.h, 1)) * .7, .05, .6) : .08;
      const k = clamp(c.k * f, Math.min(lo, c.k), 3.2);
      const nc = { k, x: cx - (cx - c.x) * (k / c.k), y: cy - (cy - c.y) * (k / c.k) };
      (which === 'seq' ? setSeqCam : setCam)(nc);
    }

    /* --- interacción: pan, zoom, pinch --- */
    const ptrs = new Map(); let drag = null, pinch = null;
    const activeSvg = () => S.view === 'graph' ? svg : seqSvg;
    const which = () => S.view === 'graph' ? 'graph' : 'seq';
    /* En táctil y dentro de la página, un dedo desplaza la PÁGINA (touch-action: pan-y) y
       dos dedos mueven y amplían el diagrama. En Explorar o Presentar, un dedo ya es del lienzo. */
    const ownsOneFinger = () => S.present || S.expanded2;
    const FLOATING = '.gx-more-nav,.gx-heatkey,.gx-panel,.gx-legend,.gx-mini,.gx-seqctl,.gx-sticky,.gx-zoom,.gx-search,.gx-filter,.gx-coach,.gx-help,.gx-state,.gx-ex-matrix,.gx-insight';
    const capture = ev => { try { stage.setPointerCapture(ev.pointerId); } catch (_) { } stage.classList.add('gx-grab'); };
    let dragEnd = -1e9;
    stage.addEventListener('click', ev => { if (now() - dragEnd < 60) { ev.stopPropagation(); ev.preventDefault(); } dragEnd = -1e9; }, true);
    stage.addEventListener('pointerdown', ev => {
      S.touched = true;
      if (ev.pointerType !== 'touch') { S.engaged = true; host.classList.add('gx-engaged'); }
      if (ev.target.closest(FLOATING)) return;
      endCoach();
      /* un dedo que se soltó sobre una pieza ya rehecha no llega a avisar: el primero de una serie empieza de cero */
      if (ev.isPrimary) { ptrs.clear(); pinch = null; }
      ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; drag = null; return;
      }
      /* sobre una pieza también se arrastra el lienzo: hasta que el puntero no se mueve, sigue siendo un clic suyo */
      const on = !!ev.target.closest('.gx-node,.gx-ghead,.gx-bandhead,.gx-edge,.gx-elabel,.gx-seq-msg,.gx-seq-p,.gx-fpill,.gx-more');
      if (on && ev.button > 0) return;
      /* En línea, el dedo que va arriba y abajo desplaza la página (el navegador se queda el gesto); el que va de lado mueve el diagrama */
      if (ev.pointerType === 'touch' && !ownsOneFinger()) touchHint();
      const c = which() === 'seq' ? S.seqCam : S.cam;
      drag = { x: ev.clientX, y: ev.clientY, cx: c.x, cy: c.y, moved: 0, on, side: ev.pointerType === 'touch' && !ownsOneFinger() };
      if (!on && !drag.side) { camEpoch++; capture(ev); }
    });
    stage.addEventListener('pointermove', ev => {
      if (ptrs.has(ev.pointerId)) ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pinch && ptrs.size === 2) {
        const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const r = eye().stage;
        grab();
        const c = which() === 'seq' ? S.seqCam : S.cam;
        (which() === 'seq' ? setSeqCam : setCam)({ k: c.k, x: c.x + mx - pinch.mx, y: c.y + my - pinch.my });
        zoomAt(d / pinch.d, mx - r.left, my - r.top, which()); pinch.d = d; pinch.mx = mx; pinch.my = my; return;
      }
      if (!drag) return;
      drag.moved = Math.max(drag.moved, Math.abs(ev.clientX - drag.x) + Math.abs(ev.clientY - drag.y));
      if (drag.on || drag.side) {
        if (drag.moved < 6 || (drag.side && Math.abs(ev.clientY - drag.y) > Math.abs(ev.clientX - drag.x))) return;
        drag.on = drag.side = false; hideTip(); capture(ev);
      }
      if (drag.moved >= 4) grab();
      eye();
      const c = which() === 'seq' ? S.seqCam : S.cam;
      (which() === 'seq' ? setSeqCam : setCam)({ k: c.k, x: drag.cx + ev.clientX - drag.x, y: drag.cy + ev.clientY - drag.y });
    });
    /* dos dedos son del diagrama: sin esto, `pan-y` deja que el navegador se los lleve para desplazar la página */
    ['touchstart', 'touchmove'].forEach(k => stage.addEventListener(k, ev => { if (ev.touches && ev.touches.length > 1 && ev.cancelable && !ev.target.closest('.gx-panel,.gx-legend')) ev.preventDefault(); }, { passive: false }));
    const endPtr = ev => {
      ptrs.delete(ev.pointerId); if (ptrs.size < 2) pinch = null;
      if (drag) { if (drag.moved >= 6 && ev.type === 'pointerup') dragEnd = now(); if (ev.type === 'pointerup' && !drag.on && drag.moved < 4 && !ev.target.closest('.gx-node,.gx-ghead,.gx-edge,.gx-elabel,.gx-seq-msg,.gx-seq-p,.gx-panel,.gx-more')) clearSelection(); drag = null; stage.classList.remove('gx-grab'); }
    };
    stage.addEventListener('pointerup', endPtr); stage.addEventListener('pointercancel', endPtr);
    /* si la pieza bajo el puntero se sustituye al relayoutear, el navegador no emite su
       pointerleave y la vecindad se quedaría iluminada: se apaga al salir o al pasar por el fondo */
    stage.addEventListener('pointerleave', () => { if (hoverSet) { hideTip(); hoverLit(null); } });
    stage.addEventListener('pointerover', ev => {
      if (hoverSet && !(ev.target.closest && ev.target.closest('.gx-node,.gx-ghead,.gx-bandhead,.gx-edge,.gx-elabel,.gx-fpill'))) { hideTip(); hoverLit(null); }
    });
    stage.addEventListener('wheel', ev => {
      if (ev.target.closest && ev.target.closest('.gx-panel,.gx-legend,.gx-mini,.gx-search-list,.gx-seqctl,.gx-sticky,.gx-ex-matrix,.gx-insight,.gx-help')) return;
      if (!(S.engaged || S.present || ev.ctrlKey || ev.metaKey)) { hint.classList.add('on'); clearTimeout(hint._t); hint._t = setTimeout(() => hint.classList.remove('on'), 1400); return; }
      ev.preventDefault(); grab();
      endCoach(); eye();
      /* dos dedos en un panel táctil desplazan el lienzo, como en cualquier editor; pellizcar (o la rueda de un ratón) acerca */
      if (!ev.ctrlKey && !ev.metaKey && (ev.shiftKey || (ev.deltaMode === 0 && ev.wheelDeltaY != null && (ev.wheelDeltaY === -3 * ev.deltaY) && (ev.wheelDeltaX || ev.wheelDeltaY)))) {
        const c = which() === 'seq' ? S.seqCam : S.cam, side = ev.shiftKey && !ev.deltaX;
        (which() === 'seq' ? setSeqCam : setCam)({ k: c.k, x: c.x - (side ? ev.deltaY : ev.deltaX), y: c.y - (side ? 0 : ev.deltaY) }); return;
      }
      const r = eye().stage;
      zoomAt(Math.exp(-ev.deltaY * (ev.ctrlKey ? .01 : .0018)), ev.clientX - r.left, ev.clientY - r.top, which());
    }, { passive: false });
    let touchHints = 0;
    function touchHint() {
      if (++touchHints > 3) return;
      hint.textContent = T.touchHint; hint.classList.add('on');
      clearTimeout(hint._t); hint._t = setTimeout(() => { hint.classList.remove('on'); hint.textContent = T.zoomHint; }, 1800);
    }
    const onDocDown = ev => {
      if (!host.contains(ev.target)) { S.engaged = false; host.classList.remove('gx-engaged'); }
      if (!menu.contains(ev.target) && !bView.contains(ev.target)) setMenu(false);
      if (picking() && !tourBox.querySelector('.gx-tour-w').contains(ev.target)) setPick(false);
      if (finding && !searchWrap.contains(ev.target) && !bFind.contains(ev.target)) setFind(false);
    };
    document.addEventListener('pointerdown', onDocDown);

    /* --- hover, tooltip, selección --- */
    let tipTimer = null;
    function showTip(html, ev) {
      clearTimeout(tipTimer);
      /* con el dedo no hay «pasar por encima»: el toque ya abre el detalle */
      if (ev && ev.pointerType === 'touch') return;
      tipTimer = setTimeout(() => { tip.innerHTML = html; tip.classList.add('on'); moveTip(ev); }, 110);
    }
    function moveTip(ev) {
      if (!ev) return;
      const r = stage.getBoundingClientRect(); const tw = tip.offsetWidth || 280, th = tip.offsetHeight || 120;
      let x = ev.clientX - r.left + 16, y = ev.clientY - r.top + 16;
      if (x + tw > r.width - 8) x = ev.clientX - r.left - tw - 16;
      if (y + th > r.height - 8) y = Math.max(8, ev.clientY - r.top - th - 12);
      tip.style.transform = `translate(${Math.max(8, x)}px,${Math.max(8, y)}px)`;
    }
    function hideTip() { clearTimeout(tipTimer); tip.classList.remove('on'); }
    const deltaPill = d => d && d !== 'unchanged' ? `<span class="gx-pill d-${d}">${esc(T.delta[d])}</span>` : HAS_DELTA ? `<span class="gx-pill">${esc(T.delta.unchanged)}</span>` : '';
    const kindTag = n => { const about = say((packDef('nodeKinds', n.kind) || {}).describe, lang); return n.kind === 'other' && SHP.families[n.shape] === 'panel' ? '' : `<span${about ? ` title="${esc(about)}"` : ''}>${esc(kindName(n.kind))}</span>`; };
    const nodePill = n => n.status ? `<span class="gx-pill gx-pst" style="--gx-pc:${statusCvar(n.status) || 'var(--gx-neu)'}">${esc(STATUSES[n.status].label || n.status)}</span>` : deltaPill(n.delta);
    const statTxt = st => st && (st.additions || st.deletions) ? `<span class="gx-add">+${st.additions}</span> <span class="gx-del">−${st.deletions}</span>${st.files ? ` · ${st.files} ${st.files === 1 ? T.fileOf : T.filesOf}` : ''}` : '';
    function nodeTip(n) {
      const deg = degreeOf(n.id);
      const sum = n.summary ? esc(n.summary.length > 220 ? n.summary.slice(0, 217) + '…' : n.summary) : '';
      return `<div class="gx-tip-h">${iconHTML(n.kind)}<b>${esc(n.label)}</b></div>
        <div class="gx-tip-m">${nodePill(n)}${kindTag(n)}${n.laneId && !n.isLane ? `<span>${esc(M.get(n.laneId).label)}</span>` : ''}</div>
        ${sum ? `<p>${sum}</p>` : ''}
        ${(n.links || []).length ? `<div class="gx-tip-f">${(n.links || []).map(l => resolveLink(l, spec)).filter(Boolean).slice(0, 4).map(l => `<span>${iconHTML(IC[LINK_ICON[l.kind]] ? LINK_ICON[l.kind] : IC[l.kind] && !LINK_ICON[l.kind] ? l.kind : 'url')} ${esc(l.kind === 'node' ? (M.get(l.target) || {}).label || l.label : l.label)}</span>`).join('')}</div>` : ''}
        <div class="gx-tip-f">${statTxt(n.stat)}${deg ? [[deg.in, T.inputs], [deg.out, T.outputs]].map(([k, w]) => k ? `<span>${esc(w)} ${k}</span>` : '').join('') : ''}${n.children.length ? `<span>${esc(nItems(n.descendants))}</span>` : ''}</div>
        ${n.path && !n.isLane ? `<code class="gx-tip-p">${esc(n.path)}</code>` : ''}${FX ? FX.tip(n) : ''}
        <div class="gx-tip-k">${FLAT ? esc(n.children.length ? T.treeHint : T.leafHint) : `${esc(T.clickHint)} · ${esc(T.dblHint)}${n.children.length && !S.expanded.has(n.id) ? ' · ' + esc(T.expHint) : ''}${n.stat && n.stat.files ? ' · ± ' + esc(T.openDiff).toLowerCase() : ''}`}</div>`;
    }
    function edgeTip(v) {
      const lines = v.list.slice(0, 5).map(e => `<li><b>${esc(M.get(e.from).label)}</b> → <b>${esc(M.get(e.to).label)}</b>${e.label ? ` · ${esc(e.label)}` : ''}</li>`).join('');
      const e0 = v.list[0];
      return `<div class="gx-tip-h"><b>${esc(M.get(v.from).label)} → ${esc(M.get(v.to).label)}</b></div>
        <div class="gx-tip-m">${deltaPill(v.delta)}<span>${esc(v.rel && T.rel[v.rel] ? T.rel[v.rel] : edgeName(v.kind))}</span>${v.list.length > 1 ? `<span>${v.list.length} ${esc(T.connections)}</span>` : ''}</div>
        ${v.list.length === 1 ? `${e0.summary ? `<p>${esc(e0.summary)}</p>` : ''}${e0.data ? `<p><i>${esc(T.data)}:</i> ${esc(e0.data)}</p>` : ''}${e0.trigger ? `<p><i>${esc(T.trigger)}:</i> <code>${esc(e0.trigger)}</code></p>` : ''}`
          : `<ul>${lines}</ul>${v.list.length > 5 ? `<p>… +${v.list.length - 5}</p>` : ''}`}
        ${v.lifted ? `<div class="gx-tip-k">${esc(T.viaChildren)}</div>` : ''}`;
    }
    const iconHTML = k => `<svg class="gx-ic${ICFILL.has(k) ? ' fill' : ''}" viewBox="0 0 16 16" aria-hidden="true"><path d="${IC[k] || IC.other}"/></svg>`;
    function degreeOf(id) {
      const inside = new Set([id, ...descendantsOf(id)]);
      let out = 0, inn = 0;
      for (const e of G.edges) { const a = inside.has(e.from), b = inside.has(e.to); if (a && !b) out++; if (b && !a) inn++; }
      return out + inn ? { out, in: inn } : null;
    }
    function descendantsOf(id) { const out = []; const w = x => M.get(x).children.forEach(c => { out.push(c); w(c); }); w(id); return out; }

    function bindNode(el, id) {
      const target = el._kind === 'group' ? el._parts.head : el;
      target.addEventListener('pointerenter', ev => { if (S.tour >= 0 && S.present) return; hoverLit(id); showTip(nodeTip(M.get(id)), ev); });
      target.addEventListener('pointermove', moveTip);
      target.addEventListener('pointerleave', () => { hideTip(); hoverLit(null); });
      /* en el árbol, el clic navega como en un explorador: una carpeta se abre o se pliega, un fichero
         abre su detalle; el panel queda en el doble clic (y en Intro) */
      target.addEventListener('click', ev => { ev.stopPropagation(); if (ev.detail > 1) return; if (FLAT) treeClick(id); else select(id); });
      target.addEventListener('dblclick', ev => { ev.stopPropagation(); if (FLAT) select(id); else focusNode(id); });
      target.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' || (ev.key === ' ' && !FLAT)) { ev.preventDefault(); select(id); if (!FLAT && panel.classList.contains('on')) panel.focus({ preventScroll: true }); }
        else if (ev.key === ' ' && FLAT) { ev.preventDefault(); ev.stopPropagation(); mark(id); toggleDetail(id); }
      });
    }
    function bindEdge(el, v) {
      el.addEventListener('pointerenter', ev => { hoverLit(null, v); showTip(edgeTip(v), ev); });
      el.addEventListener('pointermove', moveTip);
      el.addEventListener('pointerleave', () => { hideTip(); hoverLit(null); });
      el.addEventListener('click', ev => { ev.stopPropagation(); selectEdge(v); });
    }

    /* --- iluminación: foco del paso, trazado, vecindad al pasar, filtro de cambios --- */
    let hoverSet = null;
    function hoverLit(id, v) {
      if (S.tour >= 0 || S.trace) { hoverSet = null; applyHighlight(); return; }
      if (!id && !v) { hoverSet = null; applyHighlight(); return; }
      const nodes = new Set(), edges = new Set();
      if (v) { nodes.add(v.from); nodes.add(v.to); edges.add(v.id); }
      else {
        nodes.add(id);
        for (const e of S.vedges) if (e.from === id || e.to === id) { edges.add(e.id); nodes.add(e.from); nodes.add(e.to); }
      }
      /* en el árbol se ilumina el camino desde la raíz y no se apaga lo demás: se sigue leyendo el árbol entero */
      if (FLAT && id) { const chain = new Set([id, ...ancestors(M, id)]); chain.forEach(x => nodes.add(x)); hoverSet = { nodes, edges, chain, soft: !edges.size }; }
      /* en un tablero, pasar por una pieza sin conexiones no apaga las demás */
      else hoverSet = { nodes, edges, soft: DASH && !edges.size };
      applyHighlight();
    }
    let stepSet = null;
    function applyHighlight() {
      const set = hoverSet || S.trace || stepSet;
      world.classList.toggle('gx-dim', !!set && !set.soft);
      const F = S.focus;
      for (const [id, el] of S.els) {
        const lit = set ? (set.nodes.has(id) || (isGroup(id) && [...set.nodes].some(x => isAncestor(M, id, x)))) : false;
        el.classList.toggle('lit', lit);
        el.classList.toggle('sel', S.selected === id);
        el.classList.toggle('faded', S.onlyChanges && M.get(id).delta === 'unchanged' && !isGroup(id));
        /* filtro: lo que coincide se marca; lo que no está en ninguna ruta referenciada se apaga */
        el.classList.toggle('hit', !!(F && F.ids.has(id)));
        el.classList.toggle('off', !!(F && !F.empty && !F.keep.has(id)));
      }
      /* líneas del árbol: el camino iluminado (al pasar), el de la pieza seleccionada y los del filtro */
      if (S.wires.size) {
        /* Un tramo está en el camino hacia una pieza si sale de uno de sus antepasados y llega (el codo) o
           pasa (el tronco, que sigue hacia los hermanos de más allá) hasta el hijo que lleva a ella. */
        const P = S.treePos || new Map();
        const childOf = list => { const m = new Map(); list.forEach(id => { const n = M.get(id); if (n && n.parent != null) m.set(n.parent, id); }); return m; };
        const reach = (w, c) => {
          if (c == null || w.more) return false;
          if (w.kind === 'cstem') return true;
          const q = P.get(c); if (!q) return false;
          return /elbow/.test(w.kind) ? c === w.to : q.side === w.side && q.idx >= w.idx;
        };
        const selIds = S.selected && M.has(S.selected) ? [S.selected, ...ancestors(M, S.selected)] : [];
        const viaSel = childOf(selIds), viaHover = childOf(set && set.chain ? [...set.chain] : []);
        /* con el filtro, el tramo lleva a algo referenciado si alguno de los hijos a los que llega está en sus rutas */
        const kept = new Map();
        if (F) for (const [c, q] of P) { const n = M.get(c); if (n && F.keep.has(c)) { const k = n.parent + '|' + q.side; kept.set(k, Math.max(kept.has(k) ? kept.get(k) : -1, q.idx)); kept.set(n.parent + '|*', 1); } }
        const top = [];
        for (const o of S.wires.values()) {
          const w = o.w, lit = reach(w, viaHover.get(w.from)), sel = reach(w, viaSel.get(w.from));
          const on = !!F && !w.more && (w.kind === 'cstem' ? kept.has(w.from + '|*') : /elbow/.test(w.kind) ? F.keep.has(w.to) : (kept.has(w.from + '|' + w.side) && kept.get(w.from + '|' + w.side) >= w.idx));
          o.el.classList.toggle('lit', lit); o.el.classList.toggle('sel', sel); o.el.classList.toggle('on', on);
          if (lit || sel) top.push(o.el);
        }
        top.forEach(el => gWires.appendChild(el));
      }
      for (const [id, el] of S.bandEls) {
        const lit = set ? [...set.nodes].some(x => x === id || isAncestor(M, id, x)) : false;
        el.classList.toggle('lit', lit); el.classList.toggle('sel', S.selected === id);
      }
      for (const x of S.edgeEls) {
        const v = x.g._v;
        const lit = set ? set.edges.has(v.id) : false;
        x.g.classList.toggle('lit', lit); if (x.lab) x.lab.classList.toggle('lit', lit);
        markEdge(x.g._line, v, lit);
        const faded = S.onlyChanges && v.delta === 'unchanged';
        x.g.classList.toggle('faded', faded); if (x.lab) x.lab.classList.toggle('faded', faded);
        x.g.classList.toggle('sel', S.selected === v.id);
      }
      if (FX) FX.highlight(set, hoverSet ? 'hover' : S.trace ? 'trace' : stepSet ? 'step' : null);
      if (SYS) SYS.highlight();
    }
    const repOf = id => { let x = id; while (x != null && !S.visible.has(x)) x = M.get(x) ? M.get(x).parent : null; return x; };
    function vedgeOf(eid) {
      const e = G.edges.find(x => x.id === eid); if (!e) return null;
      return S.vedges.find(v => v.list.includes(e)) || null;
    }
    function setFocusSet(nodes, edges) {
      if (!nodes && !edges) { stepSet = null; applyHighlight(); return; }
      const N = new Set(), E = new Set();
      (nodes || []).forEach(id => { const r = repOf(id); if (r) N.add(r); });
      (edges || []).forEach(id => { const v = vedgeOf(id); if (v) { E.add(v.id); N.add(v.from); N.add(v.to); } });
      if (!edges || !edges.length) for (const v of S.vedges) if (N.has(v.from) && N.has(v.to)) E.add(v.id);
      stepSet = { nodes: N, edges: E }; applyHighlight();
    }

    /* --- trazado transitivo sobre el grafo completo, mapeado a lo visible --- */
    function trace(id, dir) {
      const inside = new Set([id, ...descendantsOf(id)]);
      const reach = new Set(inside), es = new Set(), q = [...inside];
      while (q.length) {
        const x = q.shift();
        for (const e of G.edges) {
          const [a, b] = dir === 'down' ? [e.to, e.from] : [e.from, e.to];
          if (a === x && !reach.has(b)) { reach.add(b); q.push(b); es.add(e.id); } else if (a === x) es.add(e.id);
        }
      }
      const N = new Set(), E = new Set();
      reach.forEach(x => { const r = repOf(x); if (r) N.add(r); });
      es.forEach(eid => { const v = vedgeOf(eid); if (v) E.add(v.id); });
      S.trace = { nodes: N, edges: E, id, dir }; hoverSet = null; applyHighlight(); renderPanel();
      if (FX) FX.trace(id, dir);
    }

    /* --- panel de detalle --- */
    function select(id) {
      if (S.view !== 'graph') showView('graph');
      S.selected = id; S.trace = null; hideTip(); renderPanel(); applyHighlight();
      if (FX) FX.select(id);
      uncover(id);
      emit('select', { id });
    }
    function selectEdge(v) { S.selected = v.id; S.selEdge = v; S.trace = null; hideTip(); renderPanel(); applyHighlight(); emit('edge', { id: v.id, from: v.from, to: v.to, edges: v.list.map(e => e.id) }); }
    function clearSelection() {
      if (!S.selected && !S.trace) return;
      /* al cerrar el panel desde dentro, el foco vuelve a su pieza */
      const back = panel.contains(document.activeElement) && M.has(S.selected) ? keyTarget(repOf(S.selected)) : null;
      if (back) back.focus({ preventScroll: true });
      S.selected = null; S.selEdge = null; S.trace = null; showPanel(false); applyHighlight(); emit('select', { id: null });
      if (S.nudged) { S.nudged = false; if (S.aim) aim(S.aim); }
    }
    const prFilesURL = spec.links && spec.links.repo && spec.links.pr ? `https://github.com/${spec.links.repo}/pull/${spec.links.pr}/files` : null;
    const churn = f => (f.additions || 0) + (f.deletions || 0);
    function filesUnder(id) {
      const map = new Map();
      const add = nid => (M.get(nid).files || []).forEach(f => { if (!map.has(f.path)) map.set(f.path, { f, owners: [] }); map.get(f.path).owners.push(nid); });
      if (id == null) for (const n of M.values()) add(n.id); else { add(id); descendantsOf(id).forEach(add); }
      return [...map.values()].sort((a, b) => churn(b.f) - churn(a.f) || a.f.path.localeCompare(b.f.path));
    }
    /* El ancla del diff de un fichero en la PR es sha256 de su ruta. Si el JSON no la trae
       (no se ensambló con --git), se calcula aquí con WebCrypto. */
    const allFileObjs = () => [...M.values()].flatMap(n => n.files || []);
    const diffReady = (async () => {
      if (!prFilesURL || !(global.crypto && crypto.subtle && global.TextEncoder)) return;
      const pending = allFileObjs().filter(f => !f.diff_url && (churn(f) || f.additions == null));
      for (const f of pending) {
        try {
          const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(f.path));
          f.diff_url = prFilesURL + '#diff-' + [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
        } catch (_) { return; }
      }
      if (pending.length) { S.els.forEach(el => el._syncPill && el._syncPill()); if (panel.classList.contains('on')) renderPanel(); }
    })();
    const ghURL = f => f.url || (spec.links && spec.links.repo && spec.links.sha ? `https://github.com/${spec.links.repo}/blob/${spec.links.sha}/${f.path}${f.lines ? '#L' + String(f.lines).replace('-', '-L') : ''}` : null);
    function filesHTML(files, opts) {
      opts = opts || {};
      if (!files || !files.length) return '';
      const rowsOf = list => list.map(item => {
        const f = item.f || item, owners = item.owners || [];
        const tot = (f.additions || 0) + (f.deletions || 0), n = 5;
        const ga = tot ? Math.round(n * (f.additions || 0) / tot) : 0;
        const sq = Array.from({ length: n }, (_, i) => `<i class="${i < ga ? 'a' : (tot ? 'd' : '')}"></i>`).join('');
        const u = ghURL(f), du = f.diff_url;
        const own = opts.owners && owners.length ? `<span class="gx-fown">${esc(T.inNodes)} ${owners.slice(0, 3).map(o => `<button type="button" class="gx-link" data-go="${esc(o)}">${esc(M.get(o).label)}</button>`).join(', ')}${owners.length > 3 ? ` +${owners.length - 3}` : ''}</span>` : '';
        const name = `<code title="${esc(f.path)}">${esc(f.path.split('/').slice(-2).join('/'))}${f.lines ? `<small>:${esc(f.lines)}</small>` : ''}</code>`;
        return `<li class="${tot ? 'chg' : ''}">${du ? `<a class="gx-fname" href="${esc(du)}" target="_blank" rel="noopener" title="${esc(T.openDiff)}: ${esc(f.path)}">${name}</a>` : name}
          <span class="gx-fstat">${tot ? `<span class="gx-add">+${f.additions || 0}</span><span class="gx-del">−${f.deletions || 0}</span><span class="gx-sq">${sq}</span>` : ''}</span>
          <span class="gx-flinks">${du ? `<a class="gx-diffb" href="${esc(du)}" target="_blank" rel="noopener">${esc(T.diffOpen)}</a>` : ''}${u ? `<a href="${esc(u)}" target="_blank" rel="noopener" title="blob">↗</a>` : ''}</span>${own}</li>`;
      }).join('');
      const chg = files.filter(x => churn(x.f || x)), ctx = files.filter(x => !churn(x.f || x));
      const tot = chg.reduce((a, x) => [a[0] + ((x.f || x).additions || 0), a[1] + ((x.f || x).deletions || 0)], [0, 0]);
      const head = `<h4 id="${I}-files">${esc(opts.title || T.files)} · ${chg.length}${tot[0] + tot[1] ? ` <span class="gx-add">+${tot[0]}</span> <span class="gx-del">−${tot[1]}</span>` : ''}</h4>`;
      return head + (chg.length ? `<ul class="gx-files">${rowsOf(chg)}</ul>` : '')
        + (ctx.length ? `<details class="gx-ctxfiles"${chg.length ? '' : ' open'}><summary>${esc(T.unchangedFiles)} · ${ctx.length}</summary><ul class="gx-files">${rowsOf(ctx)}</ul></details>` : '')
        + (prFilesURL && opts.prLink ? `<p><a class="gx-btn gx-prlink" href="${esc(prFilesURL)}" target="_blank" rel="noopener">${esc(T.allChanges)} ↗</a></p>` : '');
    }
    function linksHTML(list, withOwners) {
      const items = (list || []).map(x => ({ l: resolveLink(x.l || x, spec), owner: x.owner })).filter(x => x.l);
      if (!items.length) return '';
      const ext = items.filter(x => x.l.kind !== 'node'), rel = items.filter(x => x.l.kind === 'node' && M.has(x.l.target));
      /* enlaces compactos: icono pegado al identificador, el estado como color y la nota en el tooltip */
      const chip = ({ l, owner }) => {
        const k = LINK_ICON[l.kind] || 'url', st = STATUS_CLASS(l.status);
        const tip = [T.linkKinds[l.kind] || l.kind, l.label, l.status, l.note, withOwners && owner ? `${T.inNodes} ${M.get(owner).label}` : ''].filter(Boolean).join(' · ');
        const ic = k === 'gh' ? `<svg class="gx-ic fill" viewBox="0 0 16 16" aria-hidden="true"><path d="${GH}"/></svg>` : iconHTML(IC[k] ? k : 'url');
        return `<a class="gx-lchip k-${esc(k)}${st ? ' s-' + st : ''}" href="${esc(l.url)}" target="_blank" rel="noopener" title="${esc(tip)}">${ic}<span>${esc(l.label)}</span>${st ? '<i></i>' : ''}</a>`;
      };
      const rli = ({ l }) => `<li><button type="button" class="gx-link" data-go="${esc(l.target)}">${iconHTML(M.get(l.target).kind)}${esc(M.get(l.target).label)}</button>${l.note ? `<span>${esc(l.note)}</span>` : ''}</li>`;
      return (ext.length ? `<h4>${esc(T.links)} · ${ext.length}</h4><div class="gx-lchips">${ext.map(chip).join('')}</div>` : '')
        + (rel.length ? `<h4>${esc(T.related)}</h4><ul class="gx-conn">${rel.map(rli).join('')}</ul>` : '');
    }
    function connList(id) {
      const inside = new Set([id, ...descendantsOf(id)]);
      const out = [], inn = [];
      for (const e of G.edges) { const a = inside.has(e.from), b = inside.has(e.to); if (a && !b) out.push(e); else if (b && !a) inn.push(e); }
      if (!out.length && !inn.length) return '';
      const li = (e, other) => `<li><button type="button" class="gx-link" data-go="${esc(other)}">${iconHTML(M.get(other).kind)}${esc(M.get(other).label)}</button>${e.label || packDef('edgeKinds', e.kind) ? `<span>${esc(e.label || edgeName(e.kind))}</span>` : ''}${e.delta !== 'unchanged' ? `<span class="gx-pill d-${e.delta}">${esc(T.delta[e.delta])}</span>` : ''}</li>`;
      /* La vecindad de un vistazo: entradas a la izquierda, la pieza en medio y salidas a la derecha (cinco por
         lado como mucho; el resto, «+N»). La lista con las etiquetas queda plegada debajo, una sola línea. */
      const group = (list, end) => { const m = new Map(); list.forEach(e => { const k = e[end]; if (!m.has(k)) m.set(k, []); m.get(k).push(e); }); return [...m.entries()]; };
      const L = group(inn, 'from'), R = group(out, 'to'), MAX = 5;
      const rows = Math.max(Math.min(L.length, MAX + 1), Math.min(R.length, MAX + 1), 2), RH = 25, H = rows * RH + 22, W = 320, cy = (H - 16) / 2;
      const col = (list, left) => {
        const shown = list.length > MAX + 1 ? list.slice(0, MAX) : list, more = list.length - shown.length, n = shown.length + (more ? 1 : 0), y0 = cy - (n * RH) / 2 + 3;
        const x = left ? 0 : W - 116;
        const chips = shown.map(([oid, es], i) => {
          const o = M.get(oid), y = y0 + i * RH, tip = es.map(e => e.label || edgeName(e.kind)).filter(Boolean).join(' · ');
          const dashed = es.every(e => lineOf(e) !== 'solid'), d = left ? `M${x + 116},${y + 10} C${x + 140},${y + 10} ${W / 2 - 40},${cy} ${W / 2 - 27},${cy}` : `M${W / 2 + 27},${cy} C${W / 2 + 40},${cy} ${x - 24},${y + 10} ${x},${y + 10}`;
          return `<path class="gx-ego-e${dashed ? ' dashed' : ''}${es.some(e => e.delta !== 'unchanged') ? ' d-' + es[0].delta : ''}" d="${d}"/>`
            + `<g class="gx-ego-c" data-go="${esc(oid)}" role="button" tabindex="0" transform="translate(${x},${y})"><title>${esc(o.label)}${tip ? ' — ' + esc(tip) : ''}</title><rect width="116" height="20" rx="6"/>`
            + `<path class="gx-ego-i" transform="translate(5,3) scale(.84)" d="${IC[o.kind] || IC.other}"/><text x="24" y="14">${esc(fitText(o.label, es.length > 1 ? 80 - 6 * String(es.length).length - 6 : 86, 11.5, 500))}</text>${es.length > 1 ? `<text class="gx-ego-n" x="110" y="14">×${es.length}</text>` : ''}</g>`;
        }).join('');
        return chips + (more ? `<text class="gx-ego-more" x="${left ? x + 58 : x + 58}" y="${y0 + shown.length * RH + 14}">+${more}</text>` : '');
      };
      const me = M.get(id);
      const svgE = `<svg class="gx-ego" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(T.connections)}">${col(L, true)}${col(R, false)}`
        + `<g class="gx-ego-me" transform="translate(${W / 2 - 26},${cy - 22})"><rect width="52" height="44" rx="11"/><path class="gx-ego-i" transform="translate(16,12) scale(1.25)" d="${IC[me.kind] || IC.other}"/></g>`
        + `<text class="gx-ego-k" x="2" y="${H - 1}">${inn.length ? '↘ ' + inn.length + ' ' + esc(T.inputs) : ''}</text><text class="gx-ego-k" x="${W - 2}" y="${H - 1}" text-anchor="end">${out.length ? esc(T.outputs) + ' ' + out.length + ' ↗' : ''}</text></svg>`;
      const list = (out.length ? `<h5>${esc(T.outgoing)}</h5><ul class="gx-conn">${out.map(e => li(e, e.to)).join('')}</ul>` : '') + (inn.length ? `<h5>${esc(T.incoming)}</h5><ul class="gx-conn">${inn.map(e => li(e, e.from)).join('')}</ul>` : '');
      return `<div class="gx-egow">${svgE}<details class="gx-fold gx-fold-s"><summary>${esc(T.egoList)} <b>${inn.length} · ${out.length}</b></summary>${list}</details></div>`;
    }
    /* de dónde sale (`sources`: textos o { quote, ref }) y cuánto se fía quien lo escribe (`confidence`, de 0 a 1) */
    function evidenceHTML(x) {
      const src = (Array.isArray(x.sources) ? x.sources : []).filter(Boolean).map(q => (typeof q === 'object' ? q : { quote: q })), c = x.confidence;
      return (typeof c === 'number' ? `<div class="gx-conf"><span>${esc(T.confidence)}</span><i style="--f:${Math.max(0, Math.min(1, c))}"></i><b>${Math.round(c * 100)}${lang === 'en' ? '' : ' '}%</b></div>` : '')
        + (src.length ? `<h4>${esc(T.sources)} · ${src.length}</h4><ul class="gx-srcs">${src.map(q => `<li>${q.quote ? `<q>${esc(q.quote)}</q>` : ''}${q.ref ? (/^https?:\/\//i.test(q.ref) ? `<a href="${esc(q.ref)}" target="_blank" rel="noopener">${esc(q.ref.replace(/^https?:\/\//i, ''))}</a>` : `<cite>${esc(q.ref)}</cite>`) : ''}</li>`).join('')}</ul>` : '');
    }
    /* los pasos que nombran la pieza: solo el número, con el título en el tooltip */
    function stepsHTML(list) {
      if (!list || !list.length) return '';
      return `<div class="gx-steps-r" aria-label="${esc(T.stepsHere)}"><span class="gx-steps-k" title="${esc(T.stepsHere)}">${esc(MANY ? T.inTourOf.replace('{t}', () => tourName(S.tourIx)) : T.inTour)}</span>${list.map(i => { const t = esc(told(G.steps[i]).title || ''); return `<button type="button" class="gx-stepn" data-step="${i}" data-tip="${t}" aria-label="${esc(T.step)} ${i + 1}: ${t}">${i + 1}</button>`; }).join('')}</div>`;
    }
    /* cerrada sigue teniendo caja (sale deslizándose): solo se declara flotante mientras se ve */
    function showPanel(on) { panel.classList.toggle('on', on); if (on) panel.setAttribute('data-gx-float', compact ? 'bottom' : 'right'); else panel.removeAttribute('data-gx-float'); }
    function renderPanel() {
      const id = S.selected;
      if (!id) { showPanel(false); return; }
      let html = '';
      if (id === '__files__') {
        const all = filesUnder(null);
        html = `<header><div class="gx-ph">${iconHTML('file')}${esc(T.changedFiles)}</div>${spec.links && spec.links.pr ? `<div class="gx-tip-m"><span>PR #${esc(spec.links.pr)}</span><span>${esc(spec.links.repo || '')}</span></div>` : ''}</header>`
          + linksHTML((spec.links && spec.links.related || []).map(l => ({ l })))
          + linksHTML([...M.values()].flatMap(n => (n.links || []).filter(l => l.kind !== 'node').map(l => ({ l, owner: n.id }))), true)
          + filesHTML(all, { owners: true, prLink: true, title: T.files });
      } else if (S.selEdge && S.selEdge.id === id) {
        const v = S.selEdge;
        html = `<header><div class="gx-ph">${esc(M.get(v.from).label)} <span>→</span> ${esc(M.get(v.to).label)}</div>${deltaPill(v.delta)}</header>`
          + v.list.map(e => `<section class="gx-pe"><div class="gx-pe-h"><button type="button" class="gx-link" data-go="${esc(e.from)}">${esc(M.get(e.from).label)}</button> → <button type="button" class="gx-link" data-go="${esc(e.to)}">${esc(M.get(e.to).label)}</button></div>
              ${e.label || e.rel || packDef('edgeKinds', e.kind) ? `<div class="gx-pe-l">${e.label ? esc(e.label) + ' · ' : ''}<i>${esc(e.rel && T.rel[e.rel] ? T.rel[e.rel] : edgeName(e.kind))}</i>${e.tailLabel || e.headLabel ? ` · <code>${esc(e.tailLabel || '')} → ${esc(e.headLabel || '')}</code>` : ''}</div>` : ''}
              ${e.summary ? `<p>${esc(e.summary)}</p>` : ''}${e.data ? `<p><b>${esc(T.data)}.</b> ${esc(e.data)}</p>` : ''}${e.trigger ? `<p><b>${esc(T.trigger)}.</b> <code>${esc(e.trigger)}</code></p>` : ''}
              ${FX && FX.edgeBlocks ? FX.edgeBlocks(e) : ''}${e.details_html || ''}${e.metrics && e.metrics.length ? `<dl class="gx-metrics">${e.metrics.map(m => `<div><dt>${esc(m.label)}</dt><dd>${esc(m.value)}</dd></div>`).join('')}</dl>` : ''}
              ${evidenceHTML(e)}${linksHTML(e.links)}${stepsHTML(G.edgeSteps.get(e.id))}</section>`).join('');
      } else {
        const n = M.get(id); if (!n) return;
        const crumbs = ancestors(M, id).reverse().map(a => `<button type="button" class="gx-link" data-go="${esc(a)}">${esc(M.get(a).label)}</button>`).join('<span>›</span>');
        const kids = n.children.length ? `<h4>${esc(T.children)} · ${n.children.length}</h4><ul class="gx-kids">${n.children.map(c => `<li><button type="button" class="gx-link" data-go="${esc(c)}">${iconHTML(M.get(c).kind)}${esc(M.get(c).label)}</button>${M.get(c).delta !== 'unchanged' ? `<span class="gx-pill d-${M.get(c).delta}">${esc(T.delta[M.get(c).delta])}</span>` : ''}</li>`).join('')}</ul>` : '';
        const notes = n.notes && n.notes.length ? `<h4>${esc(T.notes)}</h4>${n.notes.map(x => `<div class="gx-note ${esc(x.tone || 'warn')}">${x.html || esc(x.text || '')}</div>`).join('')}` : '';
        const metrics = n.metrics && n.metrics.length ? `<dl class="gx-metrics">${n.metrics.map(m => `<div><dt>${esc(m.label)}</dt><dd>${esc(m.value)}</dd></div>`).join('')}</dl>` : '';
        const tr = S.trace && S.trace.id === id;
        html = `<header>${crumbs ? `<nav class="gx-crumbs">${crumbs}</nav>` : ''}<div class="gx-ph">${iconHTML(n.kind)}${esc(n.label)}</div>
            <div class="gx-tip-m">${n.isLane ? `<span>${esc(T.lane)}</span>` : nodePill(n) + kindTag(n)}${statTxt(n.stat) ? `<span>${statTxt(n.stat)}</span>` : ''}</div>
            ${n.stNative || n.subtitle ? `<code class="gx-psub">${esc(n.stNative ? [n.st, n.subtitle].filter(Boolean).join(' · ') : n.subtitle)}</code>` : ''}</header>
          <div class="gx-pact">
            ${n.children.length ? `<button type="button" class="gx-btn" data-act="toggle" title="${esc(S.expanded.has(id) ? T.collapse : T.expand)}">${uiIcon(S.expanded.has(id) ? 'fold' : 'open')}<span>${esc(S.expanded.has(id) ? T.collapse : T.expand)}</span></button>` : ''}
            <button type="button" class="gx-btn" data-act="center" title="${esc(T.center)}">${uiIcon('center')}<span>${esc(T.center)}</span></button>
            <button type="button" class="gx-btn${tr && S.trace.dir === 'up' ? ' on' : ''}" data-act="up" title="${esc(T.upstream)}" aria-pressed="${!!(tr && S.trace.dir === 'up')}">${uiIcon('needs')}<span>${esc(T.upShort)}</span></button>
            <button type="button" class="gx-btn${tr && S.trace.dir === 'down' ? ' on' : ''}" data-act="down" title="${esc(T.downstream)}" aria-pressed="${!!(tr && S.trace.dir === 'down')}">${uiIcon('needed')}<span>${esc(T.downShort)}</span></button>
            ${tr ? `<button type="button" class="gx-btn" data-act="untrace" title="${esc(T.clearTrace)}" aria-label="${esc(T.clearTrace)}">${uiIcon('close')}</button>` : ''}${FX ? FX.panelActs(n) : ''}${SYS ? SYS.panelActs(n) : ''}
          </div>
          ${n.summary ? `<p class="gx-psum">${esc(n.summary)}</p>` : ''}${PN ? PN.side(n) : ''}${FX ? FX.panelTop(n) : ''}${SYS ? SYS.panelTop(n) : ''}${n.details_html || ''}${metrics}${notes}${evidenceHTML(n)}
          ${linksHTML(n.links)}${filesHTML(n.children.length ? filesUnder(id) : (n.files || []), { owners: n.children.length > 0, prLink: false })}${stepsHTML(G.nodeSteps.get(id))}${connList(id)}${kids}`;
      }
      const at = document.activeElement, act = panel.contains(at) ? at.dataset.act || '' : null;
      panel.innerHTML = `<button type="button" class="gx-grip" aria-label="${esc(T.sheet)}"></button><button type="button" class="gx-x" aria-label="${esc(T.close)}">${uiIcon('close')}</button><div class="gx-pbody">${html}</div>`;
      showPanel(true);
      if (compact) showLegend(false);
      if (act != null) (panel.querySelector(`[data-act="${act}"]`) || panel).focus({ preventScroll: true });
      panel.querySelector('.gx-x').onclick = clearSelection;
      panel.querySelectorAll('[data-go]').forEach(b => b.onclick = () => reveal(b.dataset.go));
      if (S.scrollFiles) { S.scrollFiles = false; const hf = panel.querySelector(`#${I}-files`); if (hf) setTimeout(() => { if (panel.scrollTo) panel.scrollTo({ top: hf.offsetTop - 12, behavior: reduce ? 'auto' : 'smooth' }); else panel.scrollTop = hf.offsetTop - 12; }, 30); }
      panel.querySelectorAll('[data-step]').forEach(b => b.onclick = () => goStep(+b.dataset.step));
      panel.querySelectorAll('.gx-stepn').forEach(b => {
        b.onpointerenter = ev => showTip(`<div class="gx-tip-h"><b>${esc(T.step)} ${+b.dataset.step + 1}</b></div><p>${esc(b.dataset.tip)}</p>`, ev);
        b.onpointermove = moveTip; b.onpointerleave = hideTip;
      });
      panel.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
        const a = b.dataset.act;
        if (a === 'toggle') toggle(id);
        if (a === 'center') aim(() => camFor(bboxOf([id]) || S.bbox, 60, null, null, FOCUS_K));
        if (a === 'up' || a === 'down') trace(id, a);
        if (a === 'untrace') { S.trace = null; applyHighlight(); renderPanel(); }
        if (FX) FX.panelAct(a, id);
        if (SYS) SYS.panelAct(a, id);
      });
      panel.querySelectorAll('.gx-ego-c').forEach(c => c.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); reveal(c.dataset.go); } }));
      if (FX) FX.panelMount(panel, M.get(id) || null);
    }

    /* --- navegación --- */
    /* Lo que pasa en el diagrama, para la página que lo aloja: `gx:select` ({ id } o null), `gx:edge`
       ({ id, from, to, edges }), `gx:open` ({ id }, el doble clic o Intro) y `gx:message` ({ id, flow },
       un mensaje de una secuencia). Burbujean desde el elemento
       del diagrama; `mount(el, spec, { on(nombre, detalle) {} })` los recibe sin escuchar el DOM. */
    function emit(name, detail) {
      if (typeof opts.on === 'function') { try { opts.on(name, detail); } catch (err) { if (global.console) console.error('[GraphX]', err); } }
      if (typeof global.CustomEvent === 'function') host.dispatchEvent(new global.CustomEvent('gx:' + name, { detail, bubbles: true }));
    }
    /* escala mínima al enfocar algo: un contenedor o un paso enormes se ven desde su principio, no en miniatura */
    const FOCUS_K = .62;
    function focusNode(id) {
      emit('open', { id });
      if (S.selected !== id) select(id);
      const b = bboxOf([id]); if (!b) return;
      const r = S.rects.get(repOf(id));
      /* una tarjeta se acerca hasta leerse cómoda; un contenedor se encuadra entero */
      return aim(() => camFor(bboxOf([id]) || S.bbox, r && r.w > 400 ? 40 : 70, null, r && r.w > 400 ? 1.6 : 1.35, FOCUS_K));
    }
    function toggle(id) {
      const n = M.get(id); if (!n || !n.children.length) return;
      if (S.expanded.has(id)) { S.expanded.delete(id); descendantsOf(id).forEach(d => S.expanded.delete(d)); }
      else S.expanded.add(id);
      hideTip(); hoverSet = null;
      /* el panel se actualiza si ya estaba abierto; plegar o desplegar no lo abre */
      return relayout({ anchor: id, after: () => { if (S.selected === id && panel.classList.contains('on')) renderPanel(); } });
    }
    /* --- árbol: navegar como en un explorador --- */
    /* marca la pieza (cursor del teclado, selección) sin abrir el panel; si ya estaba abierto, lo sigue */
    function mark(id) {
      S.selected = id; S.selEdge = null; S.trace = null;
      if (panel.classList.contains('on')) renderPanel();
      applyHighlight();
    }
    function treeClick(id) {
      const n = M.get(id); if (!n) return;
      mark(id);
      return n.children.length ? toggle(id) : toggleDetail(id);
    }
    /* abre o cierra la tarjeta de detalle de una pieza; la pieza se queda donde estaba en pantalla */
    function toggleDetail(id, on) {
      if (!M.has(id)) return;
      const open = on != null ? !!on : !S.detail.has(id);
      if (open === S.detail.has(id)) return;
      if (open) S.detail.add(id); else S.detail.delete(id);
      hideTip(); hoverSet = null;
      return relayout({ anchor: id });
    }
    /* la pieza entra en pantalla si el cursor la saca de ella */
    function inView(id) {
      const r = S.rects.get(id); if (!r) return;
      const v = viewSize(), c = S.cam, x0 = r.x * c.k + c.x, y0 = r.y * c.k + c.y, x1 = x0 + r.w * c.k, y1 = y0 + r.h * c.k;
      if (x0 >= 16 && y0 >= 16 && x1 <= v.w - 16 && y1 <= v.h - 16) return;
      S.aim = null;
      animateCam({ k: c.k, x: x0 < 16 || x1 > v.w - 16 ? v.w / 2 - (r.x + r.w / 2) * c.k : c.x, y: v.h / 2 - (r.y + r.h / 2) * c.k });
    }
    function treeKey(k) {
      const order = (S.order || []).filter(id => S.visible.has(id));
      if (!order.length) return;
      const cur = S.selected && order.includes(S.selected) ? S.selected : null;
      const go = id => { if (id == null) return; mark(id); inView(id); const el = S.els.get(id); if (el && el.focus) try { el.focus({ preventScroll: true }); } catch (_) { } };
      if (!cur) return go(order[0]);
      const n = M.get(cur), i = order.indexOf(cur);
      if (k === 'ArrowDown') go(order[Math.min(i + 1, order.length - 1)]);
      else if (k === 'ArrowUp') go(order[Math.max(i - 1, 0)]);
      else if (k === 'ArrowRight') { if (n.children.length && !S.expanded.has(cur)) toggle(cur); else go(n.children.find(c => S.visible.has(c))); }
      else if (k === 'ArrowLeft') { if (n.children.length && S.expanded.has(cur)) toggle(cur); else if (n.parent != null && S.visible.has(n.parent)) go(n.parent); }
    }

    /* --- filtro por rutas: deja abiertas solo las ramas que llevan a lo referenciado --- */
    /* `ids`: las piezas referenciadas (una búsqueda, los ficheros de un diff). Se abren sus antepasados y
       se pliega todo lo demás; con `prune` (por defecto) lo que no lleva a nada referenciado ni se ve.
       Al quitar el filtro vuelve lo que estaba abierto antes. */
    function setFocus(ids, o) {
      o = o || {};
      const list = [...new Set([...ids].filter(id => M.has(id) && !M.get(id).isLane))];
      const keep = new Set(), hits = new Map();
      list.forEach(id => { keep.add(id); ancestors(M, id).forEach(a => { keep.add(a); hits.set(a, (hits.get(a) || 0) + 1); }); });
      const prev = S.focus ? S.focus.prev : new Set(S.expanded);
      /* una búsqueda sobre otro filtro (los cambios de un diff) lo recuerda: al vaciarla, vuelve a él */
      const base = o.key === 'search' && S.focus ? (S.focus.key === 'search' ? S.focus.base : { ids: [...S.focus.ids], o: { label: S.focus.label, key: S.focus.key, prune: S.focus.prune } }) : null;
      /* sin coincidencias no se pliega nada: el árbol se queda como estaba y la barra lo avisa */
      const empty = !list.length;
      if (empty && S.focus) S.expanded = new Set(prev);
      S.focus = { ids: new Set(list), keep, hits, prune: !empty && o.prune !== false, label: o.label || '', key: o.key || 'custom', prev, empty, base };
      S.unpruned = new Set();
      if (!empty) { S.expanded = new Set(); list.forEach(id => ancestors(M, id).forEach(a => S.expanded.add(a))); }
      syncFilterUI();
    }
    function filter(sel, o) {
      const ids = typeof sel === 'function' ? [...M.values()].filter(n => !n.isLane && sel(n)).map(n => n.id) : [].concat(sel || []);
      setFocus(ids, o);
      return relayout({ fit: !(o && o.fit === false), after: ping });
    }
    /* al filtrar, lo que coincide hace un pulso: se ve dónde ha caído cada resultado */
    function ping() {
      if (reduce || !S.focus) return;
      const els = [...S.focus.ids].map(id => S.els.get(id)).filter(Boolean).slice(0, 60);
      els.forEach(el => { el.classList.remove('gx-ping'); void el.getBBox; el.classList.add('gx-ping'); });
      setTimeout(() => els.forEach(el => el.classList.remove('gx-ping')), 1300);
    }
    /* sin relayout: lo usan los botones de profundidad, que ya recolocan */
    function dropFocus() { clearTimeout(S.qT); if (!S.focus) return false; S.focus = null; S.unpruned = new Set(); syncFilterUI(); return true; }
    function clearFilter() {
      clearTimeout(S.qT);
      if (!S.focus) return;
      if (searchIn.value) { searchIn.value = ''; hideHits(); }
      const F = S.focus;
      if (F.base) { S.focus = null; setFocus(F.base.ids, Object.assign({}, F.base.o)); S.focus.prev = F.prev; return relayout({ fit: true }); }
      dropFocus(); S.expanded = new Set(F.prev);
      return relayout({ fit: true });
    }
    function syncFilterUI() {
      const F = S.focus;
      filterPill.classList.toggle('on', !!F); filterPill.classList.toggle('warn', !!(F && F.empty));
      /* en una búsqueda, lo que coincide lleva anillo; en los cambios de un diff ya lo dice su color */
      host.classList.toggle('gx-filter-q', !!(F && F.key !== 'changes'));
      filterPill.innerHTML = F ? `<span>${esc(F.empty ? T.noMatch : T.filter)}${F.label ? ' · ' + esc(F.label) : ''}</span><b title="${esc(T.matches)}">${F.ids.size}</b><button type="button" class="gx-x2" aria-label="${esc(T.clearFilter)}" title="${esc(T.clearFilter)}">${uiIcon('close')}</button>` : '';
      if (F) filterPill.querySelector('button').onclick = () => clearFilter();
      setOnly(FLAT ? !!(F && F.key === 'changes') : S.onlyChanges);
      filterSeg.querySelectorAll('button').forEach(b => { const on = !!(F && F.key === b.dataset.key); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
      if (barW >= 0) { placeTools(); announce(F ? `${T.filter}: ${F.label || ''} · ${T.found(F.ids.size)}` : ''); }
    }

    async function reveal(id, noSelect) {
      if (!M.has(id)) return;
      if (S.view !== 'graph') showView('graph');
      let changed = false;
      ancestors(M, id).forEach(a => { if (!S.expanded.has(a)) { S.expanded.add(a); changed = true; } });
      if (S.focus && S.focus.prune && !S.focus.keep.has(id)) {
        ancestors(M, id).forEach(a => { if (!S.unpruned.has(a)) { S.unpruned.add(a); changed = true; } });
        const root = [id].concat(ancestors(M, id)).pop();
        if (!S.focus.keep.has(root) && !S.unpruned.has(ROOTS)) { S.unpruned.add(ROOTS); changed = true; }
      }
      if (changed) await relayout({});
      if (!noSelect) select(id);
      await aim(() => camFor(bboxOf([id]) || S.bbox, 80, null, null, FOCUS_K));
    }

    /* --- búsqueda --- */
    /* Solo se normaliza al buscar. Las métricas en vivo no cambian el índice. */
    let searchIndex;
    function candidates() {
      if (!searchIndex) searchIndex = Array.from(M.values(), n => {
        const label = fold(n.label), id = fold(n.id), path = fold(n.path);
        const summary = n.shape === 'callout' || n.shape === 'quote' ? n.summary : '';
        const tags = (n.tags || []).join(' ');
        return { n, id: n.id, label, key: id, path, summary,
          name: fold([n.label, n.subtitle, tags, summary].join(' ')),
          fields: fold([n.st, n.subtitle, n.path, tags, summary].join(' ')) };
      });
      return searchIndex;
    }
    function matchQ(q) {
      const out = [], byPath = q.includes('/');
      for (const x of candidates()) {
        if (!x.n.isLane && (x.name.includes(q) || (byPath && x.path.includes(q)))) out.push(x.id);
        if (out.length === 400) break;
      }
      return out;
    }
    /* Ocho resultados en orden estable, sin ordenar ni guardar todas las coincidencias. */
    function ranked(q) {
      const groups = [[], [], [], []];
      for (const x of candidates()) {
        const group = x.label === q || x.key === q ? 0 : x.label.startsWith(q) || x.key.startsWith(q) ? 1 :
          x.label.includes(q) || x.key.includes(q) ? 2 : x.fields.includes(q) ? 3 : -1;
        if (group >= 0 && groups[group].length < 8) groups[group].push(x);
        if (groups[0].length === 8) break;
      }
      return groups.flat().slice(0, 8);
    }
    let hits = [], hitI = 0;
    function hideHits() {
      hits = []; searchList.classList.remove('on');
      searchIn.setAttribute('aria-expanded', 'false'); searchIn.removeAttribute('aria-activedescendant');
    }
    function activateHit(i) {
      hitI = i;
      Array.from(searchList.children).forEach((b, j) => {
        b.classList.toggle('on', j === i); b.setAttribute('aria-selected', String(j === i));
      });
      const el = searchList.children[i];
      searchIn.setAttribute('aria-activedescendant', el.id);
      if (i === 0) searchList.scrollTop = 0;
      else if (el.offsetTop < searchList.scrollTop || el.offsetTop + el.offsetHeight > searchList.scrollTop + searchList.clientHeight)
        el.scrollIntoView?.({ block: 'nearest' });
    }
    function showHits() {
      const q = fold(searchIn.value.trim());
      hideHits();
      if (!q) return;
      hits = ranked(q);
      searchList.innerHTML = hits.length ? hits.map((x, i) => {
        const hint = x.summary || ancestors(M, x.id).reverse().map(a => M.get(a).label).join(' › ') || x.n.subtitle || x.id;
        return `<button type="button" role="option" tabindex="-1" id="${I}-hit-${i}" data-go="${esc(x.id)}">${iconHTML(x.n.kind)}<span><b>${esc(x.n.label)}</b><small>${esc(hint)}</small></span></button>`;
      }).join('') : `<div class="gx-nomatch" role="status">${esc(T.noMatch)}</div>`;
      searchList.classList.add('on');
      searchIn.setAttribute('aria-expanded', 'true');
      if (hits.length) activateHit(0);
    }
    searchList.addEventListener('mousedown', ev => ev.preventDefault());
    searchList.addEventListener('click', ev => {
      const row = ev.target.closest('[data-go]');
      if (row && hits.length) pickHit(row.dataset.go);
    });
    searchIn.addEventListener('focus', showHits);
    searchIn.addEventListener('input', () => {
      showHits();
      /* en el árbol, buscar también filtra: quedan abiertas solo las ramas con coincidencias */
      if (FLAT) {
        clearTimeout(S.qT);
        S.qT = setTimeout(() => {
          /* se lee el campo al dispararse: Esc o elegir un resultado lo habrán vaciado */
          const raw = searchIn.value.trim(), q2 = fold(raw);
          if (!q2) { if (S.focus && S.focus.key === 'search') clearFilter(); return; }
          if (q2.length < 2) return;
          filter(matchQ(q2), { label: '“' + raw + '”', key: 'search' });
        }, 260);
      }
    });
    searchIn.addEventListener('keydown', ev => {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault(); if (!hits.length) return;
        activateHit((hitI + (ev.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length);
      } else if (ev.key === 'Enter' && hits[hitI]) { ev.preventDefault(); pickHit(hits[hitI].id); }
      else if (ev.key === 'Escape') {
        /* el primero borra lo escrito; el segundo, ya vacío, devuelve el foco al diagrama */
        const empty = !searchIn.value; clearTimeout(S.qT); searchIn.value = ''; hideHits(); if (S.focus && S.focus.key === 'search') clearFilter();
        if (finding) { setFind(false); bFind.focus(); } else if (empty) host.focus({ preventScroll: true });
      }
      ev.stopPropagation();
    });
    searchIn.addEventListener('blur', hideHits);
    function pickHit(id) { clearTimeout(S.qT); hideHits(); searchIn.value = ''; searchIn.blur(); setFind(false); reveal(id); }

    /* --- filtros, leyenda, ajustar --- */
    const setOnly = on => { bOnly.classList.toggle('on', on); bOnly.setAttribute('aria-pressed', String(on)); };
    function syncDir() { const v = S.flow === 'down' ? T.vertical : T.horizontal; face(bDir, 'dir', esc(T.orient), `<b>${esc(v)}</b>`); bDir.setAttribute('aria-label', `${T.orient}: ${v}`); bDir.removeAttribute('title'); }
    syncDir();
    /* quien pulsa el botón (o llama a `setDirection`) manda: desde ahí el motor ya no elige la orientación */
    const turn = d => { S.dir = S.flow = d; S.dirPinned = true; syncDir(); S.frameBox = null; return relayout({ fit: true }); };
    bDir.onclick = () => turn(S.flow === 'down' ? 'right' : 'down');
    bFiles.onclick = () => { if (S.selected === '__files__') return clearSelection(); S.selected = '__files__'; S.selEdge = null; S.trace = null; renderPanel(); applyHighlight(); };
    const nChanged = filesUnder(null).filter(x => churn(x.f)).length;
    face(bFiles, 'file', `${esc(T.filesBtn)} <b>${nChanged}</b>`);
    if (!filesUnder(null).length) bFiles.style.display = 'none';
    const syncFrames = () => { bFrames.classList.toggle('on', S.frames); bFrames.setAttribute('aria-pressed', String(S.frames)); };
    syncFrames();
    bFrames.onclick = () => {
      S.frames = !S.frames; syncFrames(); host.classList.toggle('gx-framed', framed());
      S.frameBox = null; relayout({ fit: true });
    };
    const changedIds = () => [...M.values()].filter(n => !n.isLane && !n.children.length && n.delta !== 'unchanged').map(n => n.id);
    bOnly.onclick = () => {
      if (FLAT) { if (S.focus && S.focus.key === 'changes') clearFilter(); else filter(changedIds(), { label: T.onlyChanges, key: 'changes' }); return; }
      S.onlyChanges = !S.onlyChanges; setOnly(S.onlyChanges); applyHighlight();
    };
    if (FLAT && !HAS_CHANGES) bOnly.style.display = 'none';
    /* filtros con nombre del JSON (`filters`): ids, rutas, deltas, tipos o una búsqueda */
    const resolveFilter = f => {
      const out = new Set(f.nodes || []);
      const paths = new Set(f.paths || []), deltas = new Set(f.delta ? [].concat(f.delta) : []), kinds = new Set(f.kinds || []);
      for (const n of M.values()) {
        if (n.isLane) continue;
        if (paths.has(n.path) || (deltas.size && deltas.has(n.delta) && !n.children.length) || kinds.has(n.kind)) out.add(n.id);
      }
      if (f.query) matchQ(fold(f.query)).forEach(id => out.add(id));
      return [...out].filter(id => M.has(id));
    };
    (spec.filters || []).forEach((f, i) => {
      if (!f || !f.label) return;
      const b = btn(filterSeg, f.label, f.label, 'gx-seg-b'); b.dataset.key = 'f' + i;
      b.onclick = () => (S.focus && S.focus.key === 'f' + i ? clearFilter() : filter(resolveFilter(f), { label: f.label, key: 'f' + i, prune: f.prune }));
    });
    if (!filterSeg.children.length) filterSeg.style.display = 'none';
    /* la pastilla «··· N más» de una carpeta filtrada enseña lo que el filtro ocultaba */
    const moreOf = ev => ev.target.closest && ev.target.closest('[data-more]');
    const showMore = m => { const id = m.getAttribute('data-more'); S.unpruned.add(id); relayout({ anchor: id }); };
    gDeco.addEventListener('click', ev => { const m = moreOf(ev); if (m) { ev.stopPropagation(); showMore(m); } });
    gDeco.addEventListener('keydown', ev => { const m = moreOf(ev); if (m && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); ev.stopPropagation(); showMore(m); } });
    const LG = spec.legend || {};
    const EST = { solid: '', dashed: ' dashed', dotted: ' dotted', hero: ' hero', flow: ' flow', muted: ' muted' };
    /* una fila de la leyenda: la línea con su trazo y, si las declara (o las trae su `rel`), sus puntas */
    const lgEdge = e => {
      const k = relOf(e), d = k ? UML_REL[k] : {}, cv = colorVar(e.color), MK = SHP && SHP.markers;
      const head = e.head != null ? e.head : d.head, tail = e.tail != null ? e.tail : d.tail, line = e.line || d.line;
      const end = (type, flip) => {
        const m = MK && MK[type]; if (!m) return '';
        return `<path class="gx-lg-m ${m.fill === 'solid' ? 'solid' : m.fill === 'line' ? 'line' : 'hollow'}" transform="${flip ? 'translate(12,0) scale(-.5,.5)' : 'translate(24,0) scale(.5)'}" d="${m.d}"${cv ? ` style="--gx-lgc:${cv}"` : ''}/>`;
      };
      const h = end(head), t = end(tail, true);
      return `<li><svg viewBox="0 0 36 10"><path class="gx-lg-e${EST[e.style] || ''}${EST[line] && e.style !== line && e.style !== 'flow' ? EST[line] : ''}" d="M${t ? 11 : 2} 5H${h ? 25 : 34}"${cv ? ` style="stroke:${cv}"` : ''}/>${t}${h}</svg>${esc(e.label || (k ? T.rel[k] : ''))}</li>`;
    };
    const legendX = h('button', 'gx-x', uiIcon('close'), h('div', 'gx-lg-h', `<b>${esc(T.legend)}</b>`, legend));
    legendX.type = 'button'; legendX.setAttribute('aria-label', T.close);
    legendX.onclick = () => { showLegend(false); bLegend.focus(); };
    const legendBody = h('div', 'gx-lg-body', null, legend);
    const en = lang === 'en';
    const sections = {
      teams: en ? 'Teams' : 'Equipos', modules: en ? 'Modules' : 'Módulos', lanes: en ? 'Lanes' : 'Carriles',
      colors: en ? 'Assigned colors' : 'Colores asignados', status: en ? 'Status' : 'Estados',
      delta: en ? 'Changes' : 'Cambios', kinds: en ? 'Node types' : 'Tipos de nodo'
    };
    const edgeNames = { call: T.edgeKinds.sync, event: en ? 'Event' : 'Evento', async: T.edgeKinds.async, queue: en ? 'Queue' : 'Cola',
      dependency: en ? 'Dependency' : 'Dependencia', http: 'HTTP', rpc: 'RPC', data: en ? 'Data' : 'Datos', render: 'Render' };
    const legendRows = [], legendGroups = [];
    let legendEdges = [];
    function renderLegend() {
      legendGroups.length = legendRows.length = 0;
      const buckets = Object.fromEntries(Object.keys(sections).map(k => [k, new Map()]));
      function add(group, key, label, cv, n, glyph) {
        const map = buckets[group];
        if (!map.has(key)) map.set(key, { label, cv, glyph, ids: [], samples: [] });
        const row = map.get(key);
        if (row.cv !== cv) row.cv = null;
        if (n) {
          row.ids.push(n.id);
          if (group === 'colors' && row.samples.length < 2) row.samples.push(n.label || n.id);
        }
      }
      const colorLabels = new Map();
      for (const [c, label] of Object.entries(LG.colors || {})) {
        const cv = colorVar(c); if (cv) colorLabels.set(cv, label);
      }
      for (const n of M.values()) {
        if (n.isLane) continue;
        const leaf = !n.children.length;
        if (n.status && STATUSES[n.status]) add('status', n.status, STATUSES[n.status].label || n.status, statusCvar(n.status), n);
        if (LG.delta !== false && HAS_DELTA && T.delta[n.delta]) add('delta', n.delta, T.delta[n.delta], null, n);
        if (n.kind && n.kind !== 'other') add('kinds', n.kind, kindName(n.kind), n._auto === 'kinds' ? n.cvar : null, n, n.kind);
        if (LG.kinds && LG.kinds.other && n.kind === 'other') add('kinds', 'other', LG.kinds.other, null, n, 'other');
        const cv = n.cvar || (spec.layout?.inheritLaneColor && M.get(n.laneId)?.cvar);
        /* un color automático por carril, grupo o tipo ya se explica en su propia sección */
        if (cv && (n.color || !n.status) && !/^(lanes|groups|owners|kinds)$/.test(n._auto)) add('colors', cv, colorLabels.get(cv) || n._autoLabel, cv, n);
        if (n.ivar && n.ivar !== cv && n.ivar !== n.fvar) add('colors', n.ivar, colorLabels.get(n.ivar), n.ivar, n);
        if (n.fvar && n.fvar !== cv) add('colors', n.fvar, colorLabels.get(n.fvar), n.fvar, n);
        if (!leaf) continue;
        let team, mod, modColor;
        for (let a = n; a; a = M.get(a.parent)) {
          if (!team) team = a.owner;
          if (!mod && a.module) mod = a.module;
          if (!mod && !a.isLane && (a.kind === 'module' || (!FLAT && a.children.length))) {
            mod = a.label || a.id; modColor = a.cvar;
          }
        }
        if (team) {
          const o = FX?.owners?.get(team) || spec.owners?.[team] || {};
          add('teams', team, o.label || team, o.cvar || colorVar(o.color), n);
        }
        if (mod) add('modules', mod, mod, modColor || n.cvar, n);
        const lane = M.get(n.laneId);
        if (lane) add('lanes', lane.id, lane.label || lane.id, lane.cvar, n);
      }
      if (LG.delta === true) for (const d of Object.keys(T.delta)) add('delta', d, T.delta[d], null);
      const paletteColors = new Map([...palette.values()].map(({i,c}) => ['var(--gx-u' + i + ')', c]));
      const html = [];
      for (const [group, map] of Object.entries(buckets)) {
        if (!map.size) continue;
        const rows = [];
        for (const [key, r] of map) {
          if (group === 'colors' && !r.label) r.label = r.samples.join(' · ') + (r.ids.length > 2 ? ' …' : '');
          const mark = r.glyph ? (r.cv ? iconHTML(r.glyph).replace('<svg', `<svg style="color:${r.cv}"`) : iconHTML(r.glyph)) : group === 'delta' ? '<i class="gx-lg-sw d-' + esc(key) + '"></i>'
            : r.cv ? '<i class="gx-lg-sw on" style="--gx-pc:' + r.cv + '"></i>' : '<i class="gx-lg-sw"></i>';
          const index = legendRows.push(r) - 1;
          rows.push(`<li><button type="button" data-row="${index}" ${r.ids.length ? '' : 'disabled'}>${mark}<span>${esc(r.label)}</span><b>${r.ids.length}</b></button></li>`);
        }
        legendGroups.push({ label: sections[group], rows: [...map.values()].map(r => ({ label: r.label, color: paletteColors.get(r.cv), cvar: r.cv, count: r.ids.length })) });
        html.push(`<h4>${sections[group]}</h4><ul class="gx-lg-${group}">${rows.join('')}</ul>`);
      }
      const unique = new Map();
      for (const e of G.edges) {
        const style = e.animated ? 'flow' : e.emphasis && e.emphasis !== 'normal' ? e.emphasis : lineOf(e);
        const key = JSON.stringify([e.rel || e.kind, style, e.cvar, e.head, e.tail, lineOf(e)]);
        if (!unique.has(key)) {
          const label = e.rel ? T.rel[e.rel] : say((packDef('edgeKinds', e.kind) || {}).label, lang) || edgeNames[e.kind] || e.kind;
          unique.set(key, { label, style, color: e.color, rel: e.rel, line: lineOf(e), head: e.head, tail: e.tail });
        }
      }
      legendEdges = Array.isArray(LG.edges) ? LG.edges : [...unique.values()];
      if (legendEdges.length) html.push(`<h4>${en ? 'Connections' : 'Conexiones'}</h4><ul>${legendEdges.map(lgEdge).join('')}</ul>`);
      legendBody.innerHTML = html.join('');
      themeEl.textContent = themeCSS();
    }
    const showLegend = on => {
      legend.classList.toggle('on', on); bLegend.classList.toggle('on', on);
      bLegend.setAttribute('aria-expanded', String(on));
      if (on) { setMenu(false); if (compact && !S.trace) clearSelection(); }
    };
    bLegend.onclick = () => showLegend(!legend.classList.contains('on'));
    legendBody.addEventListener('click', ev => {
      const row = ev.target.closest('[data-row]');
      if (!row) return;
      const { ids, label } = legendRows[+row.dataset.row];
      if (S.view !== 'graph') showView('graph');
      showLegend(false);
      filter(ids, { label, prune: false });
    });
    legend.classList.remove('on'); bLegend.setAttribute('aria-expanded', 'false');
    /* ◎: al encuadre con el que se abre; si ya se está en él y no enseña el diagrama entero, al entero */
    bFit.onclick = () => {
      if (S.view !== 'graph') return aim(() => fitSeq(S.seqAim === seqHome && !S.seqWhole), 'seq');
      const home = fitCam(S.bbox), here = S.cam, same = !S.whole && Math.abs(home.x - here.x) + Math.abs(home.y - here.y) < 3 && Math.abs(home.k - here.k) < .01;
      return aim(() => fitCam(S.bbox, same));
    };

    /* --- minimapa --- */
    const miniWorld = s('g', null, miniSvg), miniView = s('rect', { class: 'gx-mini-v' }, miniSvg);
    const miniOpt = opts.minimap != null ? opts.minimap : spec.minimap;
    S.minimap = !(miniOpt === false || miniOpt === 'false' || (DASH && miniOpt == null));
    /* pedido a propósito (`minimap: true`, la chincheta): se queda aunque se vea todo */
    S.miniForced = miniOpt === true || miniOpt === 'true';
    miniTab.type = 'button';
    miniTab.title = T.minimap;
    miniTab.setAttribute('aria-label', T.miniPin);
    miniSvg.setAttribute('aria-label', T.minimap);
    let miniDrag = null;
    const markMini = () => { const on = S.minimap && !S.allSeen; bMini.classList.toggle('on', on); bMini.setAttribute('aria-pressed', String(on)); };
    /* al volver el minimapa a su esquina, la clave de calor que se hubiera corrido hasta allí regresa a la suya */
    function clearCorner() {
      const key = S.minimap && !S.allSeen && stage.querySelector('.gx-heatkey');
      if (key && key.style.left && mini.offsetWidth && key.offsetLeft < mini.offsetLeft + mini.offsetWidth + 8) key.style.left = key.style.right = '';
    }
    function setMinimap(on) {
      S.minimap = !!on;
      S.miniPeek = false; miniDrag = null;
      mini.classList.remove('peek');
      host.classList.toggle('gx-nomini', !S.minimap); clearCorner();
      miniPin.classList.toggle('on', S.minimap);
      miniPin.title = S.minimap ? T.miniUnpin : T.miniPin;
      miniPin.setAttribute('aria-label', miniPin.title);
      miniPin.setAttribute('aria-pressed', String(S.minimap));
      miniPin.tabIndex = S.minimap ? 0 : -1;
      miniTab.tabIndex = S.minimap ? -1 : 0;
      miniTab.setAttribute('aria-expanded', String(S.minimap));
      miniSvg.setAttribute('tabindex', S.minimap ? '0' : '-1');
      markMini();
      if (S.minimap) drawMini();
    }
    /* Sin una preferencia (del JSON o de quien mira), el minimapa solo sale cuando hay diagrama fuera de la vista
       (`placeMore`) y en un contenedor estrecho se abre plegado. Elegirlo a mano manda sobre las dos cosas. */
    let miniAuto = miniOpt == null && !DASH;
    const pickMini = on => { miniAuto = false; S.miniForced = !!on; S.tucked = null; setMinimap(on); drawMore(); };
    const flipMini = () => pickMini(S.allSeen || !S.minimap);
    bMini.onclick = flipMini;
    miniTab.onclick = () => { pickMini(true); miniSvg.focus?.({ preventScroll: true }); };
    miniPin.onclick = () => { flipMini(); if (!S.minimap) miniTab.focus({ preventScroll: true }); };
    mini.addEventListener('pointerenter', ev => {
      if (S.minimap || ev.pointerType === 'touch') return;
      S.miniPeek = true; mini.classList.add('peek'); drawMini();
    });
    mini.addEventListener('pointerleave', () => {
      if (!S.miniPeek || miniDrag) return;
      S.miniPeek = false; mini.classList.remove('peek');
    });
    function drawMini() {
      if (!S.bbox || !(S.minimap || S.miniPeek)) return;
      miniWorld.innerHTML = '';
      const b = S.bbox, pad = Math.max(b.w, b.h) * .035;
      miniSvg.setAttribute('viewBox', `${b.x-pad} ${b.y-pad} ${b.w+2*pad} ${b.h+2*pad}`);
      S.bands.forEach(bd => s('rect', { x: bd.x, y: bd.y, width: bd.w, height: bd.h, class: 'gx-mini-band' + (bd.i % 2 ? ' alt' : '') }, miniWorld));
      for (const [id, r] of S.rects) {
        const n = M.get(id);
        const mr = s('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: isGroup(id) ? 14 : 8, class: `gx-mini-n ${isGroup(id) ? 'grp' : ''} d-${n.delta}${n.isLane ? ' lane' : ''}` }, miniWorld);
        paint(mr, n.cvar);
        if (FX) FX.mini(mr, n);
      }
      drawMiniView();
    }
    function drawMiniView() {
      syncZoom();
      if (!S.bbox || !(S.minimap || S.miniPeek)) return;
      const v = eyeSize('svg'), c = S.cam, b = S.bbox;
      const x = clamp(-c.x / c.k, b.x, b.x + b.w), y = clamp(-c.y / c.k, b.y, b.y + b.h);
      miniView.setAttribute('x', x); miniView.setAttribute('y', y);
      miniView.setAttribute('width', clamp((v.w - c.x) / c.k - x, 0, b.w));
      miniView.setAttribute('height', clamp((v.h - c.y) / c.k - y, 0, b.h));
    }
    function miniCenter(x, y) {
      const v = viewSize(svg), b = S.bbox, k = S.cam.k;
      grab();
      setCam({ k, x: v.w / 2 - clamp(x, b.x, b.x + b.w) * k, y: v.h / 2 - clamp(y, b.y, b.y + b.h) * k });
    }
    miniSvg.addEventListener('keydown', ev => {
      const dir = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }[ev.key];
      if (!dir || !S.bbox) return;
      ev.preventDefault(); ev.stopPropagation();
      const v = viewSize(svg), c = S.cam;
      miniCenter((v.w * (.5 + .2 * dir[0]) - c.x) / c.k, (v.h * (.5 + .2 * dir[1]) - c.y) / c.k);
    });
    /* La matriz del SVG incluye tanto el margen de la vista como la escala de la página. */
    const miniPoint = ev => {
      const matrix = miniSvg.getScreenCTM?.();
      if (!matrix) return null;
      const p = miniSvg.createSVGPoint();
      p.x = ev.clientX; p.y = ev.clientY;
      return p.matrixTransform(matrix.inverse());
    };
    miniSvg.addEventListener('pointerdown', ev => {
      if (!S.bbox || miniDrag || ev.button !== 0 || !(S.minimap || S.miniPeek)) return;
      const p = miniPoint(ev); if (!p) return;
      ev.stopPropagation(); miniSvg.setPointerCapture(ev.pointerId);
      const v = viewSize(svg), c = S.cam;
      miniDrag = { id: ev.pointerId, x: (v.w / 2 - c.x) / c.k - p.x, y: (v.h / 2 - c.y) / c.k - p.y, moved: false };
      if (ev.target !== miniView) {
        miniDrag.x = miniDrag.y = 0; miniDrag.moved = true;
        miniCenter(p.x, p.y);
      }
    });
    miniSvg.addEventListener('pointermove', ev => {
      if (miniDrag?.id !== ev.pointerId) return;
      const p = miniPoint(ev); if (!p) return;
      eye(); miniDrag.moved = true; miniCenter(p.x + miniDrag.x, p.y + miniDrag.y);
    });
    const miniEnd = ev => {
      if (miniDrag?.id !== ev.pointerId) return;
      if (!miniDrag.moved && ev.type === 'pointerup') {
        const p = miniPoint(ev); if (p) miniCenter(p.x, p.y);
      }
      miniDrag = null;
      if (S.miniPeek && !mini.matches(':hover')) setMinimap(false);
    };
    for (const evt of ['pointerup', 'pointercancel', 'lostpointercapture']) miniSvg.addEventListener(evt, miniEnd);

    /* --- vista de secuencia --- */
    function setSeqCam(c) {
      S.seqCam = c;
      follow(() => seqWorld.setAttribute('transform', `translate(${c.x},${c.y}) scale(${c.k})`), () => { pinHeads(); syncZoom(); drawMore(); });
    }
    const seqKey = () => { const v = viewSize(seqSvg); return !adaptive || !sized() ? '' : isNarrow(v) ? 'n' + Math.round(v.w / 24) : String(Math.round(v.w / 60)); };
    /* cabeceras a la vista: ni el desplazamiento del lienzo ni el de la página (en un móvil, donde el lienzo
       es tan alto como la secuencia) las esconde */
    function pinHeads() {
      const q = S.seq; if (!q || !q.pin || !S.seqCam) return;
      const page = stage.classList.contains('gx-stacked') && !S.present && !S.expanded2 ? Math.max(0, -(box || look()).stage.top) : 0;
      const c = S.seqCam;
      const dy = Math.min((page - c.y) / c.k - q.skip, q.bbox.h - q.pinH - 60), on = dy > 1;
      q.pin.setAttribute('transform', `translate(0,${on ? dy : 0})`); q.pin.classList.toggle('on', on); q.shift = on ? dy : 0;
    }
    /* Un lienzo más alto que la ventana se recorre con la página: lo que flota abajo sube para seguir a la vista */
    const longStage = () => !S.present && !S.expanded2 && (stage.classList.contains('gx-stacked') || host.classList.contains('gx-autoh'));
    let lift = 0;
    function liftFloats() {
      let up = 0;
      if (longStage()) { const r = stage.getBoundingClientRect(), bar = compact ? tools.offsetHeight : 0; up = Math.round(clamp(r.bottom + bar - (global.innerHeight || r.bottom), 0, Math.max(0, r.height - 140))); }
      if (up !== lift) { lift = up; [zoomBox, seqCtl].forEach(el => el.style.setProperty('--gx-lift', -up + 'px')); }
    }
    const onScroll = () => { if (!longStage()) return; box = null; liftFloats(); if (S.view !== 'graph' && stage.classList.contains('gx-stacked')) pinHeads(); };
    global.addEventListener && global.addEventListener('scroll', onScroll, { passive: true, capture: true });
    const seqHome = () => fitSeq();
    /* La secuencia se lee de arriba abajo: si no cabe entera, a lo ancho y desde el principio */
    function fitSeq(whole) {
      const b = S.seq.bbox;
      if (!adaptive || !sized()) return camFor(b, 30, seqSvg);
      const v = viewSize(seqSvg), k = readK(v), pad = isNarrow(v) ? 6 : 16, top = pad, low = pad + (seqCtl.offsetHeight ? seqCtl.offsetHeight + 12 : 0);
      const kw = (v.w - 2 * pad) / b.w, kh = (v.h - top - low) / b.h, all = Math.min(kw, kh, isNarrow(v) ? 1.25 : 1.4);
      S.seqWhole = whole || all >= k * READ_OK;
      const z = S.seqWhole ? all : kw >= k * (isNarrow(v) ? .78 : .84) ? Math.min(kw, k * 1.1) : k, w = b.w * z;
      return { k: z, x: w <= v.w ? (v.w - w) / 2 - b.x * z : pad - b.x * z, y: S.seqWhole ? top + Math.max(0, (v.h - top - low - b.h * z) / 2) - b.y * z : top - b.y * z };
    }
    /* en un móvil el lienzo crece con la secuencia, como con el diagrama en una columna */
    function growSeq() {
      const v = viewSize(seqSvg), b = S.seq && S.seq.bbox;
      S.seqH = b && adaptive && sized() && isNarrow(v) && !opts.height ? clamp(Math.ceil(b.h * Math.min(1.25, Math.max(readK(v) * .78, (v.w - 12) / b.w))) + 60, 240, STACK_MAX * 1.6) : 0;
      syncStage();
    }
    function syncStage() {
      /* en un recorrido el texto va bajo el lienzo: con su alto normal, las dos cosas caben */
      const px = S.tour >= 0 ? 0 : S.view === 'graph' ? S.stackH : S.seqH;
      if (px) stage.style.setProperty('--gx-stack-h', px + 'px');
      if (stage.classList.contains('gx-stacked') !== !!px) stage.classList.toggle('gx-stacked', !!px);
      box = null; liftFloats();
    }
    /* los mensajes que dibujan algo en la secuencia (no marcos, notas ni activaciones). Uno encontrado
       (`from: null`, `found: true`) llega desde un punto junto a la línea de vida; uno perdido
       (`to: null`, `lost: true`) acaba en él. Siempre con un extremo de verdad. */
    const looseMsg = m => (m.from == null && m.found && m.to != null) || (m.to == null && m.lost && m.from != null);
    const isMsg = m => ((m.from != null && m.to != null) || looseMsg(m)) && !SEQ_META[m.kind];
    function renderFlow(f) {
      seqWorld.innerHTML = '';
      const P = f.participants.filter(p => M.has(p.node));
      const lab = p => p.label || M.get(p.node).label;
      const overOf = m => [].concat(m.over == null ? [] : m.over).filter(id => typeof id === 'string');
      if (!P.length) { S.seq = { f, msgEls: [], frames: [], bbox: { x: 0, y: 0, w: 400, h: 200 }, X: new Map() }; seqCtl.innerHTML = ''; return; }
      const colIx = new Map(f.participants.map((p, i) => [p.node, i]));
      /* ancho de columna: lo que pida el nombre más largo y lo que pida cada mensaje entre sus dos columnas */
      const msgNeed = f.messages.filter(m => m.from != null && m.to != null && m.from !== m.to && colIx.has(m.from) && colIx.has(m.to))
        .map(m => { const k = Math.abs(colIx.get(m.to) - colIx.get(m.from)) || 1; return (Math.max(...String(m.label).split('\n').map(l => textW(l, 12, 550))) + 40) / k - 26; });
      let colW = Math.min(Math.max(170, ...P.map(p => Math.min(textW(lab(p), 13, 600) + 76, 340)), ...msgNeed), 420), CG = 26, X0 = 40;
      /* Las columnas se ajustan al ancho del lienzo antes que obligar a desplazar en horizontal: los mensajes
         largos pasan a varias líneas. Estrechas, la cabecera es solo el nombre. */
      const V = adaptive && sized() ? viewSize(seqSvg) : null, small = V && isNarrow(V);
      const lastId = P[P.length - 1].node, tailW = V ? (f.messages.some(m => (m.kind === 'self' || m.from === m.to) && m.from === lastId) ? (small ? 74 : 170) : f.messages.some(m => looseMsg(m) && (m.from || m.to) === lastId) ? 60 : 8) : 180;
      if (V) {
        if (small) { CG = P.length > 4 ? 4 : 8; X0 = 18; }
        const fit = k => (V.w / k - 2 * (small ? 6 : 16) - X0 - tailW) / P.length - CG, tight = small ? fit(1) : 0;
        /* en un móvil, si apretando algo las columnas caben todas, mejor que tener que desplazar de lado */
        colW = Math.floor(tight >= 54 && tight < 92 ? tight : clamp(fit(readK(V)), Math.min(small ? 92 : 128, colW), colW));
      }
      const compact = colW < 164, minSpan = V ? Math.max(colW + CG - 24, small ? 104 : 120) : 150;
      const X = new Map(); P.forEach((p, i) => X.set(p.node, X0 + colW / 2 + i * (colW + CG)));
      /* el punto de un mensaje encontrado o perdido, a 70 px de la línea de vida (por defecto, el
         encontrado llega por la izquierda y el perdido sale por la derecha; `side` lo cambia) */
      const OUT = 70;
      const xFrom = m => m.from != null ? X.get(m.from) : X.get(m.to) + (m.side === 'right' ? OUT : -OUT);
      const xTo = m => m.to != null ? X.get(m.to) : X.get(m.from) + (m.side === 'left' ? -OUT : OUT);
      /* cabecera: tarjeta o, si el participante tiene forma (actor, base de datos, cola), su forma */
      /* con forma, la cabecera se mide con la etiqueta del participante (puede no ser la de la pieza) */
      const heads = P.map(p => {
        const n0 = M.get(p.node);
        const plain = () => {
          if (!compact) return { n: n0, h: 56 };
          const t = lab(p), fs = clamp(13 * (colW - 8) / Math.max(...String(t).split(/\s+/).map(w => textW(w, 13, 600)), 1), 10, 13), name = splitText(t, colW - 6, fs, 600, false, 3);
          return { n: n0, h: 22 + name.length * 16, name, fs };
        };
        if (!hasShape(n0)) return plain();
        if (!p.label || p.label === n0.label) { const cl = shapeLayout(n0), slim = Math.max(...String(n0.label).split(/\s+/).map(w => textW(w, 13, 600))) <= colW + CG; return compact && cl.w > colW + CG && !(slim && n0.shape === 'actor') ? plain() : { n: n0, h: cl.h, cl }; }
        const n = Object.assign({}, n0, { label: p.label }), lay = SHP.measure(n, shapeCtx);
        return compact && lay.w > colW + CG ? plain() : { n, h: lay.h, cl: { w: lay.w, h: lay.h, lay } };
      });
      const headH = Math.max(compact ? 38 : 56, ...heads.map(x => x.h));
      /* cajas de `box`: participantes seguidos del mismo carril, con su título encima */
      const laneOf = p => { const l = M.get(p.node).laneId; return l != null && M.get(l).isLane ? l : null; };
      const boxPad = P.some(laneOf) ? 28 : 0;
      const rowH = 54, top = headH + 40 + boxPad;
      const W0 = P.length * (colW + CG);
      let y = top; const rows = [];
      const spanOf = m => m.kind === 'self' || m.from === m.to ? (small ? tailW + 40 : 220) : Math.max(Math.abs((xTo(m) || 0) - (xFrom(m) || 0)) - 28, minSpan);
      const noteLines = m => { const ov = overOf(m).filter(id => X.has(id)); return wrapLines(m.label, m.side === 'over' && ov.length > 1 ? Math.max(Math.abs(X.get(ov[ov.length - 1]) - X.get(ov[0])) + 60, 180) : 190, 12); };
      f.messages.forEach(m => {
        if (m.kind === 'phase') { rows.push({ m, y: y + 6 }); y += 40; return; }
        if (m.kind === 'block') {
          /* en columnas estrechas la condición no cabe junto a la pestaña: va debajo, entera */
          const low = compact && !!m.label && textW(String(m.title || m.block).toUpperCase(), 10.5, 700) * 1.2 + textW(m.label, 11.5, 500) + 60 > W0 * .6;
          rows.push({ m, y: y + 4, low }); y += low ? 50 : 34; return;
        }
        if (m.kind === 'else') { rows.push({ m, y: y + 6 }); y += 30; return; }
        if (m.kind === 'end') { rows.push({ m, y: y + 2 }); y += 16; return; }
        if (m.kind === 'activate' || m.kind === 'deactivate' || m.kind === 'destroy') { rows.push({ m, y }); return; }
        if (m.kind === 'create') { const hd = heads[P.findIndex(p => p.node === m.node)]; rows.push({ m, y: y + 6 }); y += (hd ? hd.h : 56) + 18; return; }
        if (m.kind === 'note') { const L = noteLines(m); rows.push({ m, y: y + 6, lines: L }); y += L.length * 15 + 42; return; }
        /* una etiqueta larga se parte en líneas en vez de salirse de su tramo */
        let lines = isMsg(m) ? wrapLines(m.label + (m.repeat ? `  ×${m.repeat}` : ''), spanOf(m), 12) : [m.label];
        const most = V ? 5 : 3;
        if (lines.length > most) lines = lines.slice(0, most - 1).concat(fitText(lines.slice(most - 1).join(' ') + '…', spanOf(m), 12, 400).replace(/…?$/, '…'));
        const hh = rowH + (m.note ? 22 : 0) + (m.kind === 'self' ? 14 : 0) + (lines.length - 1) * 15; rows.push({ m, y: y + 18 + (lines.length - 1) * 15, lines }); y += hh;
      });
      const H = y + 30, W = X0 + P.length * (colW + CG) + tailW;
      const xs = ids => ids.filter(id => X.has(id)).map(id => X.get(id));
      /* marcos: de su fila de inicio a su `end`, tan anchos como los participantes que tocan */
      const frames = [], open = [];
      rows.forEach((r, i) => {
        const m = r.m;
        if (m.kind === 'block') open.push({ m, low: r.low, y0: r.y, depth: open.length, elses: [], xs: [], ids: [] });
        else if (m.kind === 'else' && open.length) open[open.length - 1].elses.push(r);
        else if (m.kind === 'end' && open.length) { const fr = open.pop(); fr.y1 = r.y + 8; frames.push(fr); if (open.length) { open[open.length - 1].xs.push(...fr.xs); } }
        else if (isMsg(m)) open.forEach(fr => { fr.xs.push(xFrom(m), xTo(m)); fr.ids.push(m.id); if (m.kind === 'self' || m.from === m.to) fr.xs.push(X.get(m.from) + (V ? Math.max(70, 62 + Math.max(...(r.lines || ['']).map(l => textW(l, 12, 550))) - colW * .42) : 70)); });
        else if (m.kind === 'note') open.forEach(fr => fr.xs.push(...xs(overOf(m))));
      });
      open.forEach(fr => { fr.y1 = H - 24; frames.push(fr); });
      const gfr = s('g', { class: 'gx-seq-frames' }, seqWorld);
      /* la pestaña y los rótulos de cada marco van en una capa aparte, encima de las barras de
         activación: un marco que empieza en una línea de vida activa no los tapa */
      const gtab = s('g', { class: 'gx-seq-ftabs' }, seqWorld);
      frames.sort((a, b) => a.depth - b.depth).forEach(fr => {
        const vx = fr.xs.filter(v => v != null && !isNaN(v));
        const x0 = (vx.length ? Math.min(...vx) : X.get(P[0].node)) - colW * .42 + fr.depth * 8;
        const x1 = (vx.length ? Math.max(...vx) : X.get(P[P.length - 1].node)) + colW * .42 - fr.depth * 8;
        const g = s('g', { class: 'gx-seq-fr b-' + fr.m.block }, gfr);
        paint(g, fr.m.cvar);
        g._ids = new Set(fr.ids);
        s('rect', { class: fr.m.block === 'rect' ? 'gx-seq-rect' : 'gx-seq-frame', x: x0, y: fr.y0, width: x1 - x0, height: fr.y1 - fr.y0, rx: 6 }, g);
        if (fr.m.block !== 'rect') {
          const gt = s('g', { class: 'gx-seq-frt b-' + fr.m.block }, gtab);
          paint(gt, fr.m.cvar); gt._ids = g._ids;
          const tab = String(fr.m.title || fr.m.block).toUpperCase(), tw0 = textW(tab, 10.5, 700) * 1.1 + tab.length * .9 + 24;
          s('path', { class: 'gx-seq-ftab', d: `M${x0},${fr.y0 + 6}a6,6 0 0 1 6,-6H${x0 + tw0}V${fr.y0 + 13}l-7,7H${x0}Z` }, gt);
          const tt = s('text', { class: 'gx-seq-ftt', x: x0 + 9, y: fr.y0 + 14 }, gt); tt.textContent = tab;
          if (fr.m.label) { const tl = s('text', { class: 'gx-seq-fl', x: fr.low ? x0 + 9 : x0 + tw0 + 10, y: fr.y0 + (fr.low ? 33 : 14) }, gt); tl.textContent = '[' + fitText(fr.m.label, (compact ? Math.max(x1, W - 8) : x1) - x0 - (fr.low ? 18 : tw0 + 24), 11.5, 500) + ']'; }
          fr.elses.forEach(r => {
            s('path', { class: 'gx-seq-else', d: `M${x0},${r.y}H${x1}` }, g);
            const et = s('text', { class: 'gx-seq-fl', x: x0 + 10, y: r.y + 16 }, gt);
            et.textContent = (r.m.title ? r.m.title.toUpperCase() + ' ' : '') + (r.m.label ? '[' + fitText(r.m.label, (compact ? Math.max(x1, W - 8) : x1) - x0 - 90, 11.5, 500) + ']' : '');
          });
        }
      });
      /* las fases van debajo de todo: una banda con su rotulo que agrupa los mensajes que siguen */
      const gph = s('g', { class: 'gx-seq-phases' }, seqWorld);
      /* versalitas con tracking: se mide con margen, y el rotulo se recorta al ancho del diagrama
         (entero en el tooltip) en vez de salirse de su banda */
      rows.filter(r => r.m.kind === 'phase').forEach(r => {
        const bw = V ? W - 18 : W - 204, lab = String(r.m.label || '').toUpperCase();
        const g = s('g', { class: 'gx-seq-ph' }, gph);
        s('rect', { class: 'gx-seq-phase', x: 12, y: r.y - 4, width: bw, height: 28, rx: 7 }, g);
        const t = s('text', { class: 'gx-seq-phase-t', x: 26, y: r.y + 14 }, g);
        t.textContent = fitText(lab, (bw - 30) / 1.22, 11, 700);
        if (t.textContent !== lab) { const tt = s('title', null, g); tt.textContent = r.m.label; }
      });
      /* `create`: la cabecera nace en su fila; `destroy`: la línea acaba en el siguiente mensaje, con un aspa */
      const created = new Map(), destroyed = new Map(), born = new Set(), waiting = new Set();
      rows.forEach((r, i) => {
        if (r.m.kind === 'create') { created.set(r.m.node, r.y); waiting.add(r.m.node); }
        if (isMsg(r.m) && waiting.has(r.m.to)) { born.add(r.m.id); waiting.delete(r.m.to); }
        if (r.m.kind === 'destroy') { const nx = rows.slice(i + 1).find(q => isMsg(q.m) && (q.m.from === r.m.node || q.m.to === r.m.node)); destroyed.set(r.m.node, nx ? nx.y + 14 : H - 26); }
      });
      const gl = s('g', { class: 'gx-seq-life' }, seqWorld);
      P.forEach((p, i) => {
        const cx = X.get(p.node), y0 = created.has(p.node) ? created.get(p.node) + heads[i].h + 4 : headH + 16 + boxPad, y1 = destroyed.has(p.node) ? destroyed.get(p.node) : H - 20;
        s('path', { d: `M${cx},${y0} V${y1}` }, gl);
        if (destroyed.has(p.node)) s('path', { class: 'gx-seq-x', d: `M${cx - 11},${y1 - 11}L${cx + 11},${y1 + 11}M${cx + 11},${y1 - 11}L${cx - 11},${y1 + 11}` }, gl);
      });
      /* barras de activación: se abren con `+`/activate y se cierran con `-`/deactivate; anidables */
      const gact = s('g', { class: 'gx-seq-acts' }, seqWorld);
      const act = new Map(), bars = [];
      const openAct = (id, yy) => { if (!X.has(id)) return; const st = act.get(id) || []; st.push(yy); act.set(id, st); };
      const closeAct = (id, yy) => { const st = act.get(id); if (!st || !st.length) return; const y0 = st.pop(); bars.push({ id, y0, y1: yy, d: st.length }); };
      rows.forEach(r => {
        const m = r.m;
        if (m.kind === 'activate') openAct(m.node, r.y);
        else if (m.kind === 'deactivate') closeAct(m.node, r.y);
        else if (isMsg(m)) { if (m.deactivate) closeAct(m.deactivate, r.y + 4); if (m.activate) openAct(m.activate, r.y - 4); }
      });
      act.forEach((st, id) => { while (st.length) closeAct(id, H - 26); });
      bars.forEach(bb => {
        const g = s('g', { class: 'gx-seq-act', 'data-id': bb.id }, gact); paint(g, M.get(bb.id).cvar);
        s('rect', { x: X.get(bb.id) - 5 + bb.d * 5, y: bb.y0, width: 10, height: Math.max(bb.y1 - bb.y0, 10), rx: 2 }, g);
      });
      seqWorld.appendChild(gtab);
      /* Las cabeceras van en su grupo: al desplazar hacia abajo se quedan arriba, con su fondo, para saber
         siempre de quién es cada línea (las que nacen a mitad de la secuencia, no) */
      const gpin = s('g', { class: 'gx-seq-pin' }, seqWorld), pinBg = s('rect', { class: 'gx-seq-pinbg' }, gpin);
      heads.forEach(({ n, h, cl, name, fs }, i) => {
        const p = P[i], cx = X.get(p.node);
        const w = cl ? cl.w : colW, x = cx - w / 2, yy = created.has(n.id) ? created.get(n.id) : 10 + boxPad + headH - h;
        const g = s('g', { class: `gx-seq-p gx-node gx-leaf${cl ? ` gx-shape fam-${SHP.families[n.shape]} sh-${n.shape}` : ''} d-${n.delta}`, transform: `translate(${x},${yy})`, 'data-id': n.id, tabindex: 0, role: 'button' }, created.has(n.id) ? seqWorld : gpin);
        paint(g, n.cvar);
        if (name) {
          s('rect', { class: 'gx-card', rx: 9, width: colW, height: h }, g);
          name.forEach((l, k) => { s('text', { class: 'gx-t', x: colW / 2, y: 23 + k * 16, 'text-anchor': 'middle', style: fs < 13 ? `font-size:${fs.toFixed(1)}px` : null }, g).textContent = l; });
        } else if (cl) SHP.render(n, cl.w, cl.h, shapeCtx, cl.lay).children.forEach(c => toSVG(c, g));
        else {
          s('rect', { class: 'gx-card', rx: 10, width: colW, height: 56 }, g);
          s('rect', { class: 'gx-accent', x: 7, y: 12, width: 3, height: 32, rx: 1.5 }, g);
          const x = 27 + cardIcon(n);
          nodeIcon(g, n, 17 + cardIcon(n) / 2, 28, cardIcon(n));
          const t = s('text', { class: 'gx-t', x, y: 30 }, g); t.textContent = fitText(lab(p), colW - x - 11, 13, 600);
          const st = s('text', { class: 'gx-st', x, y: 45 }, g); st.textContent = fitText(n.subtitle || (n.kind !== 'other' ? kindName(n.kind) : ''), colW - x - 11, 11, 400, true);
        }
        g.addEventListener('pointerenter', ev => showTip(nodeTip(n), ev)); g.addEventListener('pointermove', moveTip); g.addEventListener('pointerleave', hideTip);
        /* sin vista de grafo no hay a donde saltar: el clic ilumina los mensajes de ese participante */
        g.addEventListener('click', ev => { ev.stopPropagation(); hideTip();
          if (graphTab) { reveal(n.id); return; }
          litSeq(f.messages.filter(m => isMsg(m) && (m.from === n.id || m.to === n.id)).map(m => m.id)); });
      });
      /* notas: una hoja sobre uno o varios participantes, o a un lado */
      const gnote = s('g', { class: 'gx-seq-notes' }, seqWorld);
      let minX = 0, maxX = W;
      rows.filter(r => r.m.kind === 'note').forEach(r => {
        const m = r.m, ox = xs(overOf(m)); if (!ox.length) return;
        const lw = Math.max(...r.lines.map(l => textW(l, 12, 400))) + 28;
        let x0, w;
        if (m.side === 'left') { w = Math.max(lw, 110); x0 = ox[0] - 16 - w; }
        else if (m.side === 'right') { w = Math.max(lw, 110); x0 = ox[0] + 16; }
        else { const a = Math.min(...ox), b = Math.max(...ox); w = Math.max(lw, b - a + 70, 120); x0 = (a + b) / 2 - w / 2; }
        const hh = r.lines.length * 15 + 16;
        minX = Math.min(minX, x0); maxX = Math.max(maxX, x0 + w);
        const g = s('g', { class: 'gx-seq-note-b', transform: `translate(${x0},${r.y})` }, gnote);
        s('path', { class: 'gx-seq-notebox', d: `M0,0H${w - 10}L${w},10V${hh}H0Z` }, g);
        s('path', { class: 'gx-seq-notefold', d: `M${w - 10},0V10H${w}` }, g);
        r.lines.forEach((l, k) => { const t = s('text', { class: 'gx-seq-nt', x: 12, y: 19 + k * 15 }, g); t.textContent = l; });
      });
      const msgEls = [];
      let num = 0;
      rows.forEach(row => {
        const m = row.m; if (!isMsg(m) || (m.from != null && !X.has(m.from)) || (m.to != null && !X.has(m.to))) return;
        const i = num++;
        const x1 = xFrom(m), yy = row.y;
        /* el mensaje que crea a un participante acaba en su cabecera, no en su línea de vida */
        const hIx = P.findIndex(p => p.node === m.to);
        const x2 = born.has(m.id) && m.from !== m.to && heads[hIx] ? X.get(m.to) + (X.get(m.to) > x1 ? -1 : 1) * ((heads[hIx].cl ? heads[hIx].cl.w : colW) / 2 - 6) : xTo(m);
        const g = s('g', { class: `gx-seq-msg k-${m.kind} d-${m.delta || 'unchanged'}${m.animated ? ' anim' : ''}${m.from == null ? ' found' : m.to == null ? ' lost' : ''}`, 'data-id': m.id, tabindex: 0, role: 'button' }, seqWorld);
        const fw = x2 > x1 ? 1 : -1;
        let d;
        if (m.kind === 'self' || m.from === m.to) d = `M${x1},${yy} h46 v20 h-44`;
        /* desde el punto de fuera, la línea sale de su centro; hacia él, la punta acaba en su borde */
        else d = `M${x1 + (m.from == null ? 0 : fw * 6)},${yy} H${x2 - fw * (m.to == null ? 6 : 8)}`;
        s('path', { class: 'gx-ehit', d }, g);
        paint(g, m.cvar);
        const line = s('path', { class: 'gx-eline', d }, g);
        g._line = line; g._m = m; g._left = x2 < x1; markSeq(g, false);
        if (m.animated) s('path', { class: 'gx-eflow', d }, g);
        if (m.from == null || m.to == null) s('circle', { class: 'gx-seq-end', cx: m.from == null ? x1 : x2, cy: yy, r: 5 }, g);
        /* el número va del lado de quien envía */
        const nb = s('g', { class: 'gx-seq-n', transform: `translate(${m.kind === 'self' || x2 >= x1 ? x1 - 30 : x1 + 30},${yy})` }, g);
        s('circle', { r: 10 }, nb); const nt = s('text', { y: 4 }, nb); nt.textContent = i + 1;
        const lx = m.kind === 'self' ? x1 + 54 : (x1 + x2) / 2;
        const L = row.lines || [m.label];
        L.forEach((ln, k) => { const lt = s('text', { class: 'gx-seq-l', x: lx, y: yy - 8 - (L.length - 1 - k) * 15, 'text-anchor': m.kind === 'self' ? 'start' : 'middle' }, g); lt.textContent = ln; });
        if (m.note) { const nn = s('text', { class: 'gx-seq-note', x: m.kind === 'self' ? x1 + 54 : (x1 + x2) / 2, y: yy + 20, 'text-anchor': m.kind === 'self' ? 'start' : 'middle' }, g); nn.textContent = fitText(m.note, Math.max(Math.abs(x2 - x1) + 60, 260), 11, 400); }
        g._pts = { x1, x2, y: yy };
        const who = id => id == null ? '●' : esc(M.get(id).label);
        g.addEventListener('pointerenter', ev => showTip(`<div class="gx-tip-h"><b>${i + 1}. ${esc(m.label)}</b></div><div class="gx-tip-m"><span>${who(m.from)} → ${who(m.to)}</span><span>${esc(m.kind)}</span></div>${m.note ? `<p>${esc(m.note)}</p>` : ''}${m.summary ? `<p>${esc(m.summary)}</p>` : ''}${m.data ? `<p><i>${esc(T.data)}:</i> ${esc(m.data)}</p>` : ''}`, ev));
        g.addEventListener('pointermove', moveTip); g.addEventListener('pointerleave', hideTip);
        g.addEventListener('click', ev => { ev.stopPropagation(); pauseSeq(); S.seqAt = i; litSeq([m.id]); syncSeq(); emit('message', { id: m.id, flow: f.id }); });
        msgEls.push(g);
      });
      if (boxPad) {
        const gb = s('g', { class: 'gx-seq-boxes' }); seqWorld.insertBefore(gb, seqWorld.firstChild);
        let i = 0;
        while (i < P.length) {
          const l = laneOf(P[i]); let j = i; while (j + 1 < P.length && laneOf(P[j + 1]) === l && l) j++;
          if (l) {
            const bp = V ? Math.min(12, CG / 2 - 1) : 12, x0 = X.get(P[i].node) - colW / 2 - bp, x1 = X.get(P[j].node) + colW / 2 + bp, lane = M.get(l);
            const g = s('g', { class: 'gx-seq-box' }, gb); paint(g, lane.cvar);
            s('rect', { x: x0, y: 2, width: x1 - x0, height: H - 10, rx: 12 }, g);
            const t = s('text', { class: 'gx-seq-boxt', x: x0 + (compact ? 8 : 14), y: 22 }, g); t.textContent = fitText(String(lane.label || '').toUpperCase(), x1 - x0 - (compact ? 14 : 28), 11, 700);
            minX = Math.min(minX, x0); maxX = Math.max(maxX, x1);
          }
          i = j + 1;
        }
      }
      seqWorld.appendChild(gpin);
      /* una nota a la izquierda del primer participante (o a la derecha del último) amplía el encuadre */
      const edge = small ? 4 : 20, bx = Math.min(0, minX - edge), bw = Math.max(W, maxX + edge) - bx;
      pinBg.setAttribute('x', bx - 4000); pinBg.setAttribute('width', bw + 8000); pinBg.setAttribute('y', -4000); pinBg.setAttribute('height', 4000 + headH + boxPad + 18);
      S.seq = { f, msgEls, frames: [...gfr.children, ...gtab.children], bbox: { x: bx, y: 0, w: bw, h: H }, X, pin: V && gpin, skip: boxPad + 4, pinH: headH + boxPad + 18, key: seqKey() };
      S.seqAt = -1;
      seqCtl.innerHTML = `<span class="gx-seqb"><button type="button" class="gx-btn" data-sq="prev" aria-label="${esc(T.prev)}">${uiIcon('prev')}</button><button type="button" class="gx-btn gx-primary" data-sq="play"></button><button type="button" class="gx-btn" data-sq="next" aria-label="${esc(T.next)}">${uiIcon('next')}</button><b></b></span><span class="gx-seqt" aria-live="polite"></span>`;
      seqCtl.querySelector('[data-sq=play]').onclick = playSeq;
      seqCtl.querySelector('[data-sq=prev]').onclick = () => { pauseSeq(); seqGo(S.seqAt - 1); };
      seqCtl.querySelector('[data-sq=next]').onclick = () => { pauseSeq(); seqGo(S.seqAt + 1); };
      seqCtl.classList.toggle('none', !msgEls.length);
      if (msgEls.length) msgEls.forEach((g, k) => g.setAttribute('tabindex', k ? -1 : 0));
      syncSeq();
    }
    /* el mando de la secuencia: por qué mensaje va y qué dice; sin empezar, el resumen del flujo */
    function syncSeq() {
      const q = k => seqCtl.querySelector(`[data-sq=${k}]`), n = S.seq.msgEls.length, i = S.seqAt, g = S.seq.msgEls[i], m = g && g._m;
      if (!q('play')) return;
      face(q('play'), S.seqPlay ? 'pause' : 'play', esc(S.seqPlay ? T.pause : T.play));
      q('prev').disabled = i <= 0; q('next').disabled = i >= n - 1;
      seqCtl.querySelector('.gx-seqb b').textContent = i >= 0 ? `${i + 1} / ${n}` : `${n} ${n === 1 ? T.stepOne : T.steps}`;
      const who = id => id == null ? '●' : (M.get(id) || {}).label || id;
      seqCtl.querySelector('.gx-seqt').innerHTML = m ? `<b>${esc(who(m.from))} → ${esc(who(m.to))}</b> ${esc([m.label, m.note, m.summary].filter(Boolean).join(' · '))}` : esc(S.seq.f.summary || '');
    }
    /* un mensaje: se ilumina y, si no está a la vista, el lienzo va hasta él */
    function seqGo(i, focus) {
      const msgs = S.seq ? S.seq.msgEls : []; if (!msgs.length) return;
      S.seqAt = clamp(i, 0, msgs.length - 1);
      const g = msgs[S.seqAt]; litSeq([g._m.id]); pulse(g); syncSeq();
      msgs.forEach(x => x.setAttribute('tabindex', x === g ? 0 : -1));
      if (focus) g.focus({ preventScroll: true });
      const v = viewSize(seqSvg), c = S.seqCam, a = Math.min(g._pts.x1, g._pts.x2) * c.k + c.x, b = Math.max(g._pts.x1, g._pts.x2) * c.k + c.x, y = g._pts.y * c.k + c.y;
      const dx = b - a > v.w - 48 || a < 24 ? 24 - a : b > v.w - 24 ? v.w - 24 - b : 0, dy = y < 60 || y > v.h - 100 ? v.h * .42 - y : 0;
      /* con el lienzo a su alto completo no se mueve la cámara, sino la página */
      if (longStage()) { const at = y + stage.getBoundingClientRect().top, H = global.innerHeight || 0; if (H && (at < 90 || at > H - 170) && global.scrollBy) global.scrollBy({ top: at - H * .42, behavior: reduce ? 'auto' : 'smooth' }); if (dx) animateCam({ k: c.k, x: c.x + dx, y: c.y }, 'seq'); return; }
      if (dx || dy) animateCam({ k: c.k, x: c.x + dx, y: c.y + dy }, 'seq');
    }
    /* puntas de un mensaje: llena (->>), abierta (-)), aspa (-x), ninguna (->) y doble sentido (<<->>) */
    function markSeq(g, lit) {
      const m = g._m, key = lit ? 'lit' : (m.cvar || (MK_COLOR[m.delta] ? m.delta : 'unchanged'));
      /* la media punta de arriba sigue arriba aunque el mensaje vaya hacia la izquierda (el marcador gira) */
      const head = g._left && /^half-/.test(m.head || '') ? (m.head === 'half-top' ? 'half-bottom' : 'half-top') : (m.head || 'arrow');
      const me = markerRef(head, key, I + 's'), mst = m.tail ? markerRef(m.tail, key, I + 's') : null;
      if (me) g._line.setAttribute('marker-end', me); else g._line.removeAttribute('marker-end');
      if (mst) g._line.setAttribute('marker-start', mst); else g._line.removeAttribute('marker-start');
    }
    function wrapLines(text, max, size) {
      const out = [];
      String(text || '').split('\n').forEach(par => {
        let cur = '';
        par.split(/\s+/).filter(Boolean).forEach(w => { const t = cur ? cur + ' ' + w : w; if (!cur || textW(t, size, 400) <= max) cur = t; else { out.push(cur); cur = w; } });
        if (cur) out.push(cur);
      });
      return (out.length ? out : ['']).slice(0, 8).map(l => fitText(l, max, size, 400));
    }
    function litSeq(ids) {
      if (!S.seq) return;
      seqWorld.classList.toggle('gx-dim', !!(ids && ids.length));
      S.seq.msgEls.forEach(g => { const on = !!(ids && ids.includes(g._m.id)); g.classList.toggle('lit', on); markSeq(g, on); });
      (S.seq.frames || []).forEach(fr => fr.classList.toggle('lit', !!(ids && ids.some(id => fr._ids && fr._ids.has(id)))));
      const lit = new Set(); (ids || []).forEach(id => { const m = S.seq.f.messages.find(x => x.id === id); if (m) { lit.add(m.from); lit.add(m.to); } });
      seqWorld.querySelectorAll('.gx-seq-p').forEach(p => p.classList.toggle('lit', lit.has(p.dataset.id)));
    }
    function playSeq() {
      if (S.seqPlay) { pauseSeq(); return; }
      if (!S.seq.msgEls.length) return;
      if (S.seqAt >= S.seq.msgEls.length - 1) S.seqAt = -1;
      const tick = () => {
        if (S.seqAt >= S.seq.msgEls.length - 1) { stopSeq(); return; }
        S.seqPlay = setTimeout(tick, reduce ? 1200 : 1500);
        seqGo(S.seqAt + 1);
      };
      S.seqPlay = setTimeout(tick, 0); syncSeq();
    }
    function pauseSeq() { if (!S.seqPlay) return; clearTimeout(S.seqPlay); S.seqPlay = null; syncSeq(); }
    function stopSeq() { clearTimeout(S.seqPlay); S.seqPlay = null; if (!S.seq) return; S.seqAt = -1; litSeq(null); syncSeq(); }
    function pulse(g) {
      if (reduce) return;
      const { x1, x2, y } = g._pts; const self = g._m.kind === 'self' || x1 === x2;
      const dot = s('circle', { class: 'gx-dot', r: 5, cx: x1, cy: y }, g);
      tween(t => {
        if (self) { const a = t * Math.PI; dot.setAttribute('cx', x1 + Math.sin(a) * 46); dot.setAttribute('cy', y + (1 - Math.cos(a)) * 10); }
        else dot.setAttribute('cx', lerp(x1, x2, t));
      }, 700).then(() => dot.remove());
    }

    function showView(v) {
      closeInsights();
      if (S.view === v && (v === 'graph' || (S.seq && 'flow:' + S.seq.f.id === v))) { syncTabs(); return; }
      stopRoute(); closeMatrix(); stopSeq();
      S.view = v; hideTip();
      host.classList.toggle('gx-flowview', v !== 'graph');
      if (v === 'graph') { syncStage(); if (S.bbox && S.aim) setCam(S.aim()); }
      if (v !== 'graph') {
        const f = G.flows.find(x => 'flow:' + x.id === v); if (!f) return showView('graph');
        renderFlow(f); growSeq(); S.seqAim = seqHome; setSeqCam(fitSeq());
        showPanel(false); showLegend(false);
      }
      setMenu(false); setFind(false);
      syncTabs(); refreshEffects();
    }
    function syncTabs() {
      tabBtns.forEach(b => { const on = b.dataset.view === S.view; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); if (on && tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = b.offsetLeft - tabs.clientWidth / 2 + b.offsetWidth / 2; });
      syncZoom();
    }

    /* --- recorrido y presentación --- */
    /* `tours`: cada recorrido contesta una pregunta y se ve en su filtro. Con `tour`, todo sigue como siempre. */
    const TOURS = Array.isArray(spec.tours) && spec.tours.length > 0, MANY = G.tours.length > 1;
    let tourH = 0, tourSaid = -1;
    /* un recorrido o un paso, en su versión fácil si está puesta y la trae */
    const told = o => { const e = S.easy && o && o.simple; return e ? Object.assign({}, o, e.body && !e.body_html ? { body_html: null } : null, e) : o || {}; };
    const hasEasy = t => !!t && (!!t.simple || t.steps.some(st => st.simple));
    const tourName = k => { const t = told(G.tours[k]); return t.title || t.question || `${T.tour} ${k + 1}`; };
    const count = n => `${n} ${n === 1 ? T.stepOne : T.steps}`;
    /* un recorrido en la lista: la pregunta que contesta y, debajo, su nombre y lo que dura */
    const tourItem = (t, k, now) => { const o = told(t); return `<button type="button" class="gx-btn gx-tour-o${now ? ' on' : ''}" data-tour="${k}"${now ? ' aria-current="true"' : ''}><b>${esc(o.question || tourName(k))}</b>${o.summary ? `<span>${esc(o.summary)}</span>` : ''}<small>${o.question && o.title ? esc(o.title) + ' · ' : ''}${count(t.steps.length)}</small></button>`; };
    function renderTour() {
      if (!G.steps.length) { tourBox.style.display = 'none'; bPresent.style.display = 'none'; return; }
      const i = S.tour, st = G.steps[i] && told(G.steps[i]), n = G.steps.length, last = i === n - 1, TR = told(G.tours[S.tourIx]);
      /* al rehacer la tarjeta, el foco se queda en el mismo botón */
      const at = tourBox.contains(document.activeElement) ? document.activeElement.dataset : null;
      const name = esc(TR.title || T.tour), b = (k, cls, html, label) => `<button type="button" class="gx-btn${cls}" data-t="${k}"${label ? ` aria-label="${esc(label)}"` : ''}>${html}</button>`;
      const active = !!st, list = MANY && !active;
      const easy = (list ? G.tours.some(hasEasy) : hasEasy(G.tours[S.tourIx])) ? `<button type="button" class="gx-btn gx-easy${S.easy ? ' on' : ''}" data-t="easy" data-tt="${esc(T.easyLong)}" aria-pressed="${S.easy}">${esc(T.easy)}</button>` : '';
      const q = !active ? '' : MANY ? `<div class="gx-tour-w"><button type="button" class="gx-btn gx-tour-q" data-t="tours" data-tt="${esc(T.switchTour)}" data-kb="T" aria-expanded="false" aria-controls="${I}-tours" aria-label="${esc(`${TR.question || tourName(S.tourIx)} · ${T.switchTour}`)}">${uiIcon('route')}<span>${esc(TR.question || tourName(S.tourIx))}</span>${uiIcon('down')}</button><div class="gx-tour-list" id="${I}-tours" role="group" aria-label="${esc(T.tours)}">${G.tours.map((t, k) => tourItem(t, k, k === S.tourIx)).join('')}</div></div>`
        : TR.question ? `<div class="gx-tour-q">${esc(TR.question)}</div>` : '';
      tourBox.classList.toggle('on', active); tourBox.classList.toggle('gx-tours', list); host.classList.toggle('gx-touring', active); syncStage();
      tourBox.innerHTML = active
        ? `<div class="gx-tour-h">${easy}<span class="gx-tour-n">${T.step} ${i + 1} ${T.of} ${n}</span><span class="gx-tour-k">${name}</span></div>
          <div class="gx-tour-m">${q}<h3>${esc(st.title || '')}</h3><div class="gx-tour-b">${st.body_html || esc(st.body || '')}</div></div>
          <div class="gx-dots">${G.steps.map((x, k) => `<button type="button" class="gx-dotb${k === i ? ' on' : ''}${k < i ? ' done' : ''}" data-step="${k}"${k === i ? ' aria-current="step"' : ''} aria-label="${esc(T.step)} ${k + 1}: ${esc(told(x).title || '')}"></button>`).join('')}</div>
          <div class="gx-tour-c">${S.present ? b('exit', '', uiIcon('close') + `<span>${esc(T.exitPresent)}</span>`) : b('stop', ' gx-stop', uiIcon('close') + `<span>${esc(T.exitTour)}</span>`)}${b('prev', '', uiIcon('prev') + `<span>${esc(T.prev)}</span>`)}${b('next', ' gx-primary', `<span>${esc(last ? T.finish : T.next)}</span>` + (last ? '' : uiIcon('next')))}</div>`
        : list ? `<div class="gx-tour-h"><span class="gx-tour-i">${uiIcon('route')}</span><b class="gx-tour-k">${esc(T.tours)}</b><span class="gx-tour-n">${esc(T.pickTour)}</span>${easy}</div>
          <div class="gx-tour-list" role="group" aria-label="${esc(T.tours)}">${G.tours.map((t, k) => tourItem(t, k)).join('')}</div>`
        : `<span class="gx-tour-i">${uiIcon('route')}</span><div class="gx-tour-m"><b class="gx-tour-k">${name}</b><span class="gx-tour-n">${count(n)}</span><div class="gx-tour-b">${esc(TR.question || TR.summary || '')}</div></div>
          <div class="gx-tour-c">${easy}${b('next', ' gx-primary', uiIcon('play') + `<span>${esc(T.start)}</span>`, `${T.start}: ${T.tour}`)}</div>`;
      const on = (k, fn) => { const e = tourBox.querySelector(`[data-t=${k}]`); if (e) e.onclick = fn; return e; };
      const pv = on('prev', () => goStep(S.tour - 1)); if (pv) pv.disabled = i <= 0;
      on('next', () => (last ? (S.present ? setPresent(false) : leaveTour()) : goStep(S.tour + 1)));
      on('exit', () => setPresent(false)); on('stop', () => leaveTour());
      on('easy', () => setEasy(!S.easy)); on('tours', ev => setPick(!picking(), ev.detail === 0));
      tourBox.querySelectorAll('[data-step]').forEach(b => b.onclick = () => goStep(+b.dataset.step));
      tourBox.querySelectorAll('[data-tour]').forEach(b => b.onclick = () => { const k = +b.dataset.tour; if (S.tour >= 0 && k === S.tourIx) shutPick(); else startTour(k); });
      if (at) { const e = tourBox.querySelector(at.step != null ? '.gx-dotb.on' : at.tour != null ? '[data-t=tours]' : `[data-t="${at.t}"]:not([disabled])`) || tourBox.querySelector(list ? `[data-tour="${S.tourIx}"]` : '[data-t=next]'); if (e) { e.focus({ preventScroll: true }); hideTT(); } }
      /* dentro de la página, el lienzo cede el alto de la tarjeta del paso: texto y diagrama se ven a la vez, sin taparse.
         Se queda con el mayor de los pasos vistos, para que el lienzo no salte de uno a otro */
      tourH = active ? Math.max(tourH, tourBox.offsetHeight) : 0;
      host.style.setProperty('--gx-tour-h', tourH + 'px');
      if (TOURS) tourBox.setAttribute('aria-label', list ? T.tours : tourName(S.tourIx));
      if (active) { announce(`${MANY && tourSaid !== S.tourIx ? (TR.question || tourName(S.tourIx)) + ' ' : ''}${T.step} ${i + 1} ${T.of} ${n}: ${st.title || ''}`); tourSaid = S.tourIx; } else tourSaid = -1;
      progress.firstChild.style.width = i >= 0 ? ((i + 1) / G.steps.length * 100) + '%' : '0';
    }
    function setEasy(on) {
      S.easy = !!on; try { localStorage.setItem(EASY, on ? '1' : ''); } catch (_) { }
      renderTour(); if (S.selected && panel.classList.contains('on')) renderPanel();
    }
    /* la lista de recorridos, con uno en marcha: se abre desde su pregunta, sobre el lienzo */
    const picking = () => !!tourBox.querySelector('.gx-tour-w.on');
    function setPick(on, focus) {
      const w = tourBox.querySelector('.gx-tour-w'); if (!w || on === picking()) return;
      const b = w.firstChild, r = b.getBoundingClientRect(), room = r.top - 12, down = room < 200;
      w.classList.toggle('on', on); w.classList.toggle('down', down); b.setAttribute('aria-expanded', String(on));
      if (!on) return;
      w.lastChild.style.maxHeight = (down ? 320 : Math.min(420, room)) + 'px';
      hideTT(); setMenu(false); showLegend(false);
      if (focus) w.querySelector('[aria-current]').focus({ preventScroll: true });
    }
    const shutPick = () => { setPick(false); tourBox.querySelector('[data-t=tours]').focus({ preventScroll: true }); };
    /* T: con un recorrido en marcha abre la lista; si no, lleva a ella */
    function pickTour() {
      if (S.tour >= 0) { if (picking()) shutPick(); else setPick(true, true); return; }
      const b = tourBox.querySelector('[data-tour]'); if (b) b.focus();
    }
    tourBox.addEventListener('keydown', ev => {
      const box = ev.target.closest('.gx-tour-list'), step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[ev.key];
      if (!box || !step) return;
      ev.preventDefault(); ev.stopPropagation(); const f = [...box.children]; f[(f.indexOf(ev.target.closest('[data-tour]')) + step + f.length) % f.length].focus();
    });
    tourBox.addEventListener('focusout', ev => { if (ev.relatedTarget && picking() && !ev.relatedTarget.closest('.gx-tour-w')) setPick(false); });

    /* Lo que señala un paso: sus piezas, los extremos de sus aristas y la que selecciona */
    const pointed = st => {
      const f = st.focus || {}, out = [...(f.nodes || [])];
      (f.edges || []).forEach(eid => { const e = G.edges.find(x => x.id === eid); if (e) out.push(e.from, e.to); });
      if (st.select != null) out.push(st.select);
      return out.filter(id => M.has(id));
    };
    const covers = (F, id) => F.keep.has(id) || ancestors(M, id).some(a => F.ids.has(a));
    /* El filtro de un recorrido: el que nombra o, si no nombra ninguno, el que menos piezas enseña de los que cubren
       todo lo que señalan sus pasos. Se ve el contexto entero, no la pieza de cada paso. null: el mapa completo. */
    function tourPreset(t) {
      if (t.filter === false) return null;
      const need = [...new Set(G.steps.flatMap(pointed))]; let best = null;
      (spec.filters || []).forEach((f, i) => {
        if (!f || !f.label || (t.filter != null && t.filter !== true && t.filter !== i && t.filter !== f.label)) return;
        const ids = resolveFilter(f).filter(id => !M.get(id).isLane), F = { ids: new Set(ids), keep: new Set(ids) };
        ids.forEach(id => ancestors(M, id).forEach(a => F.keep.add(a)));
        if (!ids.length || ((t.filter == null || t.filter === true) && !need.every(id => covers(F, id)))) return;
        const size = new Set([...F.keep, ...ids.flatMap(descendantsOf)]).size;
        if (!best || size < best.size) best = { ids, size, o: { label: f.label, key: 'f' + i, prune: f.prune } };
      });
      return best;
    }
    /* entra en un recorrido de `tours`: guarda lo que había (solo la primera vez, no al cambiar de uno a otro) y pone su filtro */
    function enterTour() {
      if (!TOURS) return false;
      const was = S.tourBack || (S.tourBack = { view: S.view, focus: S.focus, unpruned: S.unpruned, expanded: S.expanded, detail: S.detail, onlyChanges: S.onlyChanges, q: searchIn.value });
      clearTimeout(S.qT); searchIn.value = ''; hideHits();
      Object.assign(S, { focus: null, unpruned: new Set(), onlyChanges: false, detail: new Set(was.detail), expanded: new Set(was.focus ? was.focus.prev : was.expanded) });
      const p = tourPreset(G.tours[S.tourIx]);
      if (p) setFocus(p.ids, p.o); else syncFilterUI();
      /* en estrecho la pastilla del filtro va sobre el lienzo: el encuadre de los pasos le deja sitio */
      floats(filterPill, 'top');
      return true;
    }
    function startTour(ref, step) {
      const k = ref == null ? S.tourIx : typeof ref === 'number' ? ref : G.tours.findIndex(t => t.id === ref);
      if (!G.tours[k]) return Promise.resolve();
      if (k !== S.tourIx) { S.tourIx = k; Object.assign(G, stepsOf(M, G.tours[k])); S.tour = -1; tourH = 0; }
      return goStep(clamp(step || 0, 0, G.steps.length - 1));
    }
    async function goStep(i) {
      if (!G.steps.length) return;
      if (i >= G.steps.length) { if (S.present) setPresent(false); return; }
      closeInsights(); stopRoute(); closeMatrix(); showLegend(false); setMenu(false); endCoach();
      if (S.tour < 0 && !S.present && stage.scrollIntoView) stage.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
      const fresh = S.tour < 0 && enterTour();
      S.tour = clamp(i, 0, G.steps.length - 1);
      const tok = ++S.tourTok;
      const st = G.steps[S.tour];
      setEffects(fxBase);
      S.trace = null; hoverSet = null; hideTip();
      renderTour();
      const f = st.focus || {};
      const inFlow = st.view && st.view.startsWith('flow:');
      /* un primer paso que no es del grafo lo deja ya recolocado con el filtro del recorrido */
      if (fresh && (st.insight || inFlow)) { const p = relayout({ fit: true }); if (st.insight) await p; if (tok !== S.tourTok) return; }
      if (st.insight) { await explore(st.insight); return; }
      if (inFlow) {
        showView(st.view);
        litSeq(f.messages || []);
        const rows = (f.messages || []).map(id => S.seq.msgEls.find(g => g._m.id === id)).filter(Boolean);
        if (rows.length) {
          const ys = rows.map(g => g._pts.y), xs = rows.flatMap(g => [g._pts.x1, g._pts.x2]);
          const b = { x: Math.min(...xs) - 140, y: Math.min(...ys) - 110, w: Math.max(...xs) - Math.min(...xs) + 330, h: Math.max(...ys) - Math.min(...ys) + 170 };
          aim(() => camFor(b, 20, seqSvg, 1.3, FOCUS_K), 'seq');
        } else aim(seqHome, 'seq');
        refreshEffects();
        if (st.route) playRoute(st.route);
        return;
      }
      showView('graph');
      if (st.depth != null) setDepthSet(st.depth);
      (st.expand || []).forEach(id => { S.expanded.add(id); ancestors(M, id).forEach(a => S.expanded.add(a)); });
      (st.collapse || []).forEach(id => S.expanded.delete(id));
      (f.nodes || []).forEach(id => ancestors(M, id).forEach(a => S.expanded.add(a)));
      /* con un filtro que poda, lo que señala el paso tiene que verse */
      if (S.focus && S.focus.prune && TOURS) pointed(st).filter(id => !covers(S.focus, id)).forEach(id => { const up = ancestors(M, id); up.forEach(a => S.unpruned.add(a)); if (!S.focus.keep.has(up.length ? up[up.length - 1] : id)) S.unpruned.add(ROOTS); });
      else if (S.focus && S.focus.prune) (f.nodes || []).filter(id => M.has(id) && !S.focus.keep.has(id)).forEach(id => { ancestors(M, id).forEach(a => S.unpruned.add(a)); S.unpruned.add(ROOTS); });
      (f.edges || []).forEach(eid => { const e = G.edges.find(x => x.id === eid); if (e) [e.from, e.to].forEach(x => ancestors(M, x).forEach(a => S.expanded.add(a))); });
      if (st.select) { S.selected = st.select; S.selEdge = null; } else if (!S.present) { S.selected = null; showPanel(false); }
      await relayout({ after: () => { if (tok !== S.tourTok) return; setFocusSet(f.nodes, f.edges); if (st.select) renderPanel(); if (FX) FX.step(st); } });
      if (tok !== S.tourTok) return;
      const b = bboxOf(f.nodes, f.edges);
      await aim(() => (b ? camFor(bboxOf(f.nodes, f.edges) || S.bbox, 50, null, null, FOCUS_K) : fitCam(S.bbox)));
      if (tok !== S.tourTok || S.dead) return;
      refreshEffects(); if (st.route) playRoute(st.route);
    }
    function endTour() { closeInsights(); stopRoute(); closeMatrix(); S.tourTok++; S.tour = -1; stepSet = null; hoverSet = null; applyHighlight(); renderTour(); setEffects(fxBase); }
    /* Salir: con `tours`, de vuelta a lo que había antes de empezar; con `tour`, al estado con el que se abrió el diagrama */
    const leaveTour = () => resetView(S.tourBack);
    function resetView(was) {
      S.tourBack = null; filterPill.removeAttribute('data-gx-float');
      if (S.present) { S.present = false; host.classList.remove('gx-present'); try { document.fullscreenElement === host && document.exitFullscreen(); } catch (_) { } }
      endTour(); stopSeq();
      S.trace = null; S.selected = null; S.selEdge = null; showPanel(false);
      const home = was ? was.view : homeView;
      if (S.view !== home) showView(home);
      else if (S.view !== 'graph' && S.seq) aim(seqHome, 'seq');
      if (was) { const { focus, unpruned, expanded, detail, onlyChanges } = was; Object.assign(S, { focus, unpruned, expanded, detail, onlyChanges }); searchIn.value = was.q; syncFilterUI(); }
      else { dropFocus(); S.detail = new Set(); setDepthSet(initial); applyInitialFocus(); }
      S.frameBox = null;
      return relayout({ fit: true });
    }
    function setPresent(on) {
      S.present = on; host.classList.toggle('gx-present', on); showLegend(false); setMenu(false); tourH = 0; hostRole();
      if (on) { try { host.requestFullscreen && host.requestFullscreen().catch(() => { }); } catch (_) { } host.focus(); if (S.tour < 0) goStep(0); }
      else { try { document.fullscreenElement === host && document.exitFullscreen(); } catch (_) { } if (S.tourBack) { leaveTour(); return; } endTour(); }
      renderTour();
      setTimeout(() => { if (S.view === 'graph' && !S.dead) aim(() => { const st = G.steps[S.tour], b = st && st.focus && bboxOf(st.focus.nodes, st.focus.edges); return b ? camFor(b, 50, null, null, FOCUS_K) : fitCam(S.bbox); }); }, 60);
    }
    bPresent.onclick = () => setPresent(!S.present);
    /* a pantalla completa el diagrama es un diálogo: el foco no sale de él */
    const hostRole = () => { box = null; const full = S.present || S.expanded2; host.setAttribute('role', full ? 'dialog' : 'region'); if (full) host.setAttribute('aria-modal', 'true'); else host.removeAttribute('aria-modal'); };
    function syncExplore() {
      const on = S.expanded2, b = bExplore;
      face(b, on ? 'unfull' : 'full', esc(on ? T.shrink : T.enlarge)); b.setAttribute('aria-label', on ? T.exitFull : T.full); b.setAttribute('aria-pressed', String(on));
      tipFor(b, on ? T.exitFull : T.full, 'F');
    }
    function setExplore(on) {
      S.expanded2 = on; host.classList.toggle('gx-expanded', on); syncExplore(); hostRole(); setMenu(false);
      document.documentElement.classList.toggle('gx-noscroll', on);
      placeTools();
      setTimeout(() => { if (S.dead) return; if (S.view === 'graph') aim(() => fitCam(S.bbox)); else aim(seqHome, 'seq'); }, 60);
    }
    syncExplore();
    bExplore.onclick = () => setExplore(!S.expanded2);
    const onFs = () => { if (!document.fullscreenElement && S.present && host.classList.contains('gx-fs')) setPresent(false); host.classList.toggle('gx-fs', document.fullscreenElement === host); };
    document.addEventListener('fullscreenchange', onFs);

    /* ---------- barra, menú y ayudas ---------- */
    let barW = -1, compact = false, finding = false, lookBox = null;
    /* los temas (graphx-themes.js), si la página los trae y no se ha pedido `themePicker: false`; las muestras se dibujan al abrir el menú */
    const looks = !!(TX && THM.picker) && opts.themePicker !== false && spec.themePicker !== false;
    /* Reparte los controles según el ancho del contenedor (no de la ventana: un diagrama incrustado en una columna
       estrecha se comporta como en un móvil). Ancho: una línea, y lo que no cabe se va al menú, de lo menos a lo más
       usado. Estrecho: las pestañas arriba y los botones, con su nombre, debajo del lienzo, al alcance del pulgar. */
    function placeTools() {
      if (S.dead) return;
      const q = c => tools.querySelector(c), shown = el => !!el && el.style.display !== 'none';
      const ae = document.activeElement, w = host.clientWidth;
      /* un rótulo colocado para el ancho de antes se saldría de la página */
      if (barW >= 0 && w !== barW) { hideTT(); tt.style.transform = ''; }
      barW = w;
      compact = w > 0 && w < 720;
      host.classList.toggle('gx-compact', compact);
      if (panel.classList.contains('on')) showPanel(true); legend.setAttribute('data-gx-float', compact ? 'bottom' : 'left');
      if (!compact && finding) setFind(false);
      const put = (parent, list, ref) => list.filter(Boolean).reverse().forEach(el => { if (el.parentNode !== parent || el.nextSibling !== ref) parent.insertBefore(el, ref); ref = el; });
      const own = q('.gx-fx-own'), play = q('.gx-fx-play'), motion = q('.gx-orbit-toggle');
      const flex = [own, play, bFiles, filterSeg, bOnly, depthSeg].filter(shown);
      const share = k => {
        const away = new Set(flex.slice(0, k)), inBar = el => el && !away.has(el);
        if (!compact) put(tools, [searchWrap, inBar(depthSeg) && depthSeg, inBar(bOnly) && bOnly, inBar(filterSeg) && filterSeg, filterPill, inBar(bFiles) && bFiles, inBar(own) && own, inBar(play) && play, fxSlot], gap);
        put(SEC.detail, [away.has(depthSeg) && depthSeg, bExpand, bCollapse], null);
        put(SEC.show, [away.has(filterSeg) && filterSeg, away.has(bOnly) && bOnly, bFrames, bMini, motion], null);
        put(SEC.analyze, [away.has(play) && play, away.has(own) && own, away.has(bFiles) && bFiles, fxMatrixButton, insightButton], null);
        SEC.look.hidden = !looks;
        Object.values(SEC).forEach(el => { if (el !== SEC.look) el.hidden = ![...el.children].some(c => c.tagName !== 'H4' && shown(c)); });
      };
      put(tools, compact ? [bFind, bLegend, bPresent, bExplore, bView] : [bFind, bLegend, bView, bPresent, bExplore], menu);
      if (compact) {
        if (tools.parentNode !== host || tools.previousSibling !== stage) host.insertBefore(tools, stage.nextSibling);
        put(stage, [searchWrap, filterPill], null); share(flex.length);
      } else {
        if (tools.parentNode !== bar) bar.appendChild(tools);
        const over = () => bExplore.getBoundingClientRect().right > bar.getBoundingClientRect().right + 1;
        let k = 0; host.classList.remove('gx-bar2', 'gx-bar3'); share(0);
        if (w && over() && shown(tabs)) host.classList.add('gx-bar2');
        while (w && over() && k < flex.length) share(++k);
        if (w && over()) host.classList.add('gx-bar3');
      }
      if (ae && ae !== document.activeElement && tools.contains(ae) && ae.focus) ae.focus({ preventScroll: true });
      if (menu.classList.contains('on')) placeMenu();
    }
    function placeMenu() {
      if (compact) { menu.style.right = ''; menu.style.maxHeight = Math.max(200, Math.min(stage.clientHeight, (global.innerHeight || 700) - 90) - 12) + 'px'; return; }
      const a = tools.getBoundingClientRect(), b = bView.getBoundingClientRect(), s0 = stage.getBoundingClientRect();
      menu.style.right = Math.max(0, a.right - b.right) + 'px';
      const z = zoomBox.getClientRects()[0], end = z && z.top > b.bottom + 268 ? z.top : s0.bottom;
      menu.style.maxHeight = Math.max(260, end - b.bottom - 14) + 'px';
    }
    function setMenu(on, focus) {
      if (on === menu.classList.contains('on')) return;
      menu.classList.toggle('on', on); bView.classList.toggle('on', on); bView.setAttribute('aria-expanded', String(on));
      if (!on) return;
      if (looks) { if (lookBox) { lookBox.redraw(); lookBox.sync(); } else lookBox = THM.picker({ host, lang, get theme() { return TX.name; }, setTheme }, SEC.look); }
      hideTT(); showLegend(false); if (compact) clearSelection(); placeMenu();
      if (focus) { const f = focusables(menu)[0]; if (f) f.focus(); }
    }
    bView.onclick = ev => setMenu(!menu.classList.contains('on'), ev.detail === 0);
    /* los interruptores y niveles dejan el menú abierto (se ve el efecto al lado); una acción lo cierra */
    menu.addEventListener('click', ev => { const b = ev.target.closest('button'); if (b && (compact || !(b.closest('.gx-seg,.gx-tp') || b.querySelector('.gx-sw')))) setMenu(false); }, true);
    menu.addEventListener('keydown', ev => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[ev.key];
      if (ev.key === 'Escape') { ev.stopPropagation(); setMenu(false); bView.focus(); }
      else if (step) { ev.preventDefault(); ev.stopPropagation(); const f = focusables(menu), i = f.indexOf(document.activeElement); f[(i + step + f.length) % f.length].focus(); }
    });
    tools.addEventListener('focusout', ev => { if (ev.relatedTarget && !tools.contains(ev.relatedTarget)) setMenu(false); });
    /* estrecho: el buscador se abre sobre el lienzo */
    function setFind(on) {
      if (on === finding) return;
      finding = on; searchWrap.classList.toggle('on', on); bFind.classList.toggle('on', on); bFind.setAttribute('aria-expanded', String(on));
      if (on) { setMenu(false); showLegend(false); searchIn.focus(); }
    }
    const find = () => { if (compact) setFind(true); else searchIn.focus(); };
    bFind.onclick = () => setFind(!finding);
    bFindX.onclick = () => { searchIn.value = ''; hideHits(); if (S.focus && S.focus.key === 'search') clearFilter(); setFind(false); bFind.focus(); };
    /* un globo del módulo de efectos (equipos) sale de su botón o, si está recogido en el menú, de «Vista» */
    function placePop(pop, from) {
      const a = host.getBoundingClientRect(), b = (from.getClientRects().length ? from : bView).getBoundingClientRect(), w = pop.offsetWidth, hh = pop.offsetHeight;
      pop.style.left = clamp(b.left - a.left, 8, Math.max(8, a.width - w - 8)) + 'px';
      pop.style.top = (compact ? b.top - a.top - hh - 8 : b.bottom - a.top + 6) + 'px';
    }

    /* nombre y atajo del botón, al pasar o al llegar con el teclado */
    let ttB = null, ttTimer = null;
    function hideTT() { clearTimeout(ttTimer); ttB = null; tt.classList.remove('on'); }
    function showTT(b, wait) {
      if (b === ttB) return; hideTT(); ttB = b;
      ttTimer = setTimeout(() => {
        if (S.dead || !b.isConnected) return;
        tt.innerHTML = `<span>${esc(b.dataset.tt)}</span>${b.dataset.kb ? `<kbd>${esc(b.dataset.kb === '-' ? '−' : b.dataset.kb)}</kbd>` : ''}`; tt.classList.add('on');
        const a = host.getBoundingClientRect(), r = b.getBoundingClientRect(), up = stage.contains(b) || compact;
        tt.style.transform = `translate(${clamp(r.left + r.width / 2 - a.left - tt.offsetWidth / 2, 4, Math.max(4, a.width - tt.offsetWidth - 4))}px,${up ? r.top - a.top - tt.offsetHeight - 7 : r.bottom - a.top + 7}px)`;
      }, wait);
    }
    const ttOf = ev => { const b = ev.target.closest && ev.target.closest('[data-tt]'); return b && !menu.contains(b) ? b : null; };
    onHost('pointerover', ev => { if (ev.pointerType === 'touch') return; const b = ttOf(ev); if (b) showTT(b, 350); else if (ttB) hideTT(); });
    onHost('pointerleave', hideTT); onHost('pointerdown', hideTT);
    onHost('focusin', ev => { const b = ttOf(ev); let kb = false; try { kb = !!b && b.matches(':focus-visible'); } catch (_) { } if (kb) showTT(b, 0); });
    onHost('focusout', hideTT);

    /* --- zoom --- */
    let pct = '', goal = null;
    function syncZoom() { const t = Math.round((S.view === 'graph' ? S.cam : S.seqCam).k * 100) + (lang === 'es' ? ' %' : '%'); if (t !== pct) bPct.textContent = pct = t; }
    /* desde el centro de la vista; varios clics seguidos suman aunque el anterior no haya acabado */
    function zoomTo(f, k) {
      const w = which(), v = viewSize(activeSvg()), c = goal && goal.epoch === camEpoch && goal.w === w ? goal.c : w === 'seq' ? S.seqCam : S.cam;
      const z = clamp(k || c.k * f, .08, 3.2), cx = v.w / 2, cy = v.h / 2, c2 = { k: z, x: cx - (cx - c.x) * (z / c.k), y: cy - (cy - c.y) * (z / c.k) };
      if (w === 'seq') S.seqAim = null; else S.aim = null;
      animateCam(c2, w); goal = { c: c2, epoch: camEpoch, w };
    }
    bIn.onclick = () => zoomTo(1.25); bOut.onclick = () => zoomTo(1 / 1.25); bPct.onclick = () => zoomTo(0, 1);

    /* --- moverse por las piezas con el teclado --- */
    /* Una sola parada de tabulador en el lienzo; desde ella, las flechas van a la pieza más cercana en esa dirección. */
    function keyTargets() {
      const out = [];
      for (const [id, el] of S.els) {
        const r = S.rects.get(id), g = el._kind === 'group'; if (!r || (g && framed() && M.get(id).isLane)) continue;
        out.push({ id, el: g ? el._parts.head : el, x: r.x + r.w / 2, y: g ? r.y + 16 : r.y + r.h / 2 });
      }
      if (framed()) S.bands.forEach(b => { const e = S.bandEls.get(b.id); if (e && e._p) out.push({ id: b.id, el: e._p.head, x: b.down ? b.x + 16 : b.x + b.w / 2, y: b.down ? b.y + b.h / 2 : b.y + 16 }); });
      return out;
    }
    const keyTarget = id => (keyTargets().find(o => o.id === id) || {}).el || null;
    function syncRove() {
      const L = keyTargets(); if (!L.length) return;
      if (!L.some(o => o.id === S.rove)) S.rove = (L.slice().sort((a, b) => (S.dir === 'down' ? a.y - b.y || a.x - b.x : a.x - b.x || a.y - b.y))[0]).id;
      L.forEach(o => o.el.setAttribute('tabindex', o.id === S.rove ? '0' : '-1'));
    }
    svg.addEventListener('focusin', ev => { const o = keyTargets().find(x => x.el === ev.target); if (o && o.id !== S.rove) { S.rove = o.id; syncRove(); } });
    function stepNode(el, dx, dy) {
      const L = keyTargets(), a = L.find(o => o.el === el); if (!a) return;
      let best = null, min = Infinity;
      for (const o of L) {
        const along = (o.x - a.x) * dx + (o.y - a.y) * dy, off = Math.abs((o.x - a.x) * dy) + Math.abs((o.y - a.y) * dx);
        if (o === a || along < 4 || off > along * 3) continue;
        const d = along + off * 1.8; if (d < min) { min = d; best = o; }
      }
      if (!best) return;
      best.el.focus({ preventScroll: true });
      if (S.rects.has(best.id)) inView(best.id);
    }

    /* --- primera visita, ayuda y estados --- */
    const MOD = /Mac|iP(hone|ad|od)/.test((global.navigator && (navigator.platform || navigator.userAgent)) || '') ? '⌘' : 'Ctrl';
    const mod = x => x.replace('{mod}', MOD);
    let coachEl = null, coached = opts.hints === false || spec.hints === false;
    const SEEN = 'graphx:coach';
    function endCoach(ok) { coached = true; if (!coachEl) return; coachEl.remove(); coachEl = null; if (ok) try { localStorage.setItem(SEEN, '1'); } catch (_) { } }
    /* la primera vez que el ratón entra en un diagrama se cuenta cómo se maneja; se va al usarlo o al cerrarla */
    stage.addEventListener('pointerenter', ev => {
      if (coached || ev.pointerType === 'touch' || S.present || S.selected || stage.clientWidth < 620 || stage.querySelector('.gx-legend.on,.gx-help')) return;
      coached = true;
      try { if (localStorage.getItem(SEEN)) return; localStorage.setItem(SEEN, '1'); } catch (_) { return; }
      coachEl = h('div', 'gx-coach', `<span>${esc(mod(T.coach))}</span>`, stage); coachEl.setAttribute('role', 'status');
      btn(coachEl, T.gotIt, T.gotIt).onclick = () => endCoach(true);
    });
    ['pointerdown', 'keydown'].forEach(k => onHost(k, ev => { if (coachEl && !coachEl.contains(ev.target)) endCoach(); }));
    let help = null, helpBack = null;
    const focusables = root => [...root.querySelectorAll('a[href],button,input,select,summary,[tabindex]')].filter(e => !e.disabled && e.getAttribute('tabindex') !== '-1' && e.getClientRects().length);
    function trapTab(ev, root) {
      const f = focusables(root); if (!f.length) return;
      const a = document.activeElement, i = f.indexOf(a);
      if (ev.shiftKey ? i <= 0 : i === f.length - 1) { ev.preventDefault(); f[ev.shiftKey ? f.length - 1 : 0].focus(); }
    }
    function setHelp(on) {
      if (on === !!help) return;
      if (!on) { help.remove(); help = null; if (helpBack && helpBack.isConnected && helpBack.getClientRects().length) helpBack.focus({ preventScroll: true }); else host.focus({ preventScroll: true }); return; }
      setMenu(false); showLegend(false); hideTT(); helpBack = document.activeElement;
      const rows = (title, list) => `<section><h4>${esc(title)}</h4><dl>${list.map(([k, v]) => `<div><dt>${mod(k).split(' ').map(x => /^(.|Tab|Esc|Intro|Enter|Ctrl)$/.test(x) && x !== '+' || k === '+ −' ? `<kbd>${esc(x)}</kbd>` : esc(x)).join(' ')}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></section>`;
      help = h('div', 'gx-help', `<div class="gx-help-c" role="dialog" aria-modal="true" aria-label="${esc(T.help)}" tabindex="-1"><header><b>${esc(T.help)}</b><button type="button" class="gx-x" aria-label="${esc(T.close)}">${uiIcon('close')}</button></header><div class="gx-help-b">${rows(T.hKeys, MANY ? T.keys : T.keys.filter(([k]) => k !== 'T'))}<div>${rows(T.hMouse, T.mouse)}${rows(T.hTouch, T.touch)}</div></div></div>`, stage);
      help.querySelector('button').onclick = () => setHelp(false);
      help.addEventListener('click', ev => { if (ev.target === help) setHelp(false); });
      help.addEventListener('keydown', ev => { if (ev.key === 'Escape' || ev.key === '?') { ev.preventDefault(); ev.stopPropagation(); setHelp(false); } else if (ev.key === 'Tab') trapTab(ev, help); });
      help.querySelector('button').focus();
    }
    bHelp.onclick = () => setHelp(true);
    let stateEl = null;
    /* lo que se ve cuando no hay diagrama: un fallo al dibujarlo (con reintento) o un documento sin piezas */
    function showState(kind, err) {
      if (stateEl) { stateEl.remove(); stateEl = null; }
      host.classList.toggle('gx-blank', kind === 'empty');
      if (!kind) return;
      stateEl = h('div', 'gx-state', `${uiIcon(kind === 'error' ? 'warn' : 'graph')}<b>${esc(T[kind])}</b>${err ? `<code>${esc(err.message || err)}</code>` : ''}`, stage);
      stateEl.setAttribute('role', kind === 'error' ? 'alert' : 'status');
      if (kind === 'error') btn(stateEl, T.retry, T.retry).onclick = () => { showState(null); relayout({ fit: true }); };
    }

    /* --- estrecho: el panel es una hoja que se arrastra por su asa --- */
    let sheet = null;
    const SHEET = [.56, .96], sheetTo = f => panel.style.setProperty('--gx-sheet', f * 100 + '%');
    panel.addEventListener('pointerdown', ev => {
      if (!compact || !ev.target.closest('.gx-grip')) return;
      sheet = { id: ev.pointerId, y: ev.clientY, h: panel.offsetHeight, moved: 0, H: (getComputedStyle(panel).position === 'fixed' ? global.innerHeight : stage.clientHeight) || 1 };
      try { panel.setPointerCapture(ev.pointerId); } catch (_) { }
      panel.classList.add('gx-drag');
    });
    panel.addEventListener('pointermove', ev => {
      if (!sheet || sheet.id !== ev.pointerId) return;
      const dy = ev.clientY - sheet.y; sheet.moved = Math.max(sheet.moved, Math.abs(dy)); sheet.f = clamp((sheet.h - dy) / sheet.H, .1, SHEET[1]);
      sheetTo(sheet.f);
    });
    const sheetEnd = ev => {
      if (!sheet || sheet.id !== ev.pointerId) return;
      const { f, h: h0, H, moved } = sheet, from = h0 / H; sheet = null; panel.classList.remove('gx-drag');
      if (moved < 6) { sheetTo(from > .76 ? SHEET[0] : SHEET[1]); return; }
      /* basta un tirón corto en la dirección que se quiera */
      if (f < from - .12) { if (from > .76 && f > .34) sheetTo(SHEET[0]); else { clearSelection(); setTimeout(() => sheetTo(SHEET[0]), 300); } }
      else sheetTo(f > from + .08 ? SHEET[1] : from > .76 ? SHEET[1] : SHEET[0]);
    };
    ['pointerup', 'pointercancel'].forEach(k => panel.addEventListener(k, sheetEnd));
    panel.addEventListener('keydown', ev => { if (ev.target.closest('.gx-grip') && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); sheetTo(panel.offsetHeight / (stage.clientHeight || 1) > .76 ? SHEET[0] : SHEET[1]); } });

    /* --- teclado --- */
    onHost('keydown', ev => {
      const el = ev.target, at = c => !!(el.closest && el.closest(c)), k = ev.key;
      if (k === 'Tab' && !help && (S.present || S.expanded2)) trapTab(ev, host);
      if (at('.gx-ex-matrix,.gx-ex-route,.gx-insight,.gx-help')) return;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const pop = host.querySelector('.gx-own-pop.on'), arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
      if (k === 'Escape' && menu.classList.contains('on')) { setMenu(false); bView.focus(); return; }
      if (k === 'Escape' && picking()) { shutPick(); return; }
      if (k === 'Escape' && pop) { pop.classList.remove('on'); const own = host.querySelector('.gx-fx-own'); (own && own.getClientRects().length ? own : bView).focus(); return; }
      if (k === 'Escape' && legend.classList.contains('on')) { showLegend(false); bLegend.focus(); return; }
      if (k === 'Escape' && S.expanded2 && !S.present && S.tour < 0 && panel.classList.contains('on')) { clearSelection(); return; }
      /* árbol: las flechas mueven el cursor por las tarjetas, abren y pliegan (fuera del recorrido) */
      if (FLAT && S.view === 'graph' && S.tour < 0 && !S.present && arrow && !at('.gx-panel,.gx-tools,.gx-tabs')) { ev.preventDefault(); treeKey(k); return; }
      if (FLAT && k === 'Escape' && S.focus && !S.selected && !S.present && !S.expanded2 && S.tour < 0) { clearFilter(); return; }
      if ((k === 'ArrowRight' || k === 'PageDown' || (k === ' ' && S.present && el.tagName !== 'BUTTON')) && (S.tour >= 0 || S.present)) { ev.preventDefault(); goStep(S.tour + 1); }
      else if ((k === 'ArrowLeft' || k === 'PageUp') && S.tour >= 0) { ev.preventDefault(); goStep(Math.max(0, S.tour - 1)); }
      else if (k === 'Escape') { if (S.present) setPresent(false); else if (S.expanded2) setExplore(false); else if (S.tour >= 0) leaveTour(); else clearSelection(); }
      else if (arrow && (el === host || at('.gx-svg'))) {
        ev.preventDefault();
        const node = el.closest('.gx-node,.gx-ghead,.gx-bandhead'), msg = el.closest('.gx-seq-msg');
        if (S.view === 'graph' && node) stepNode(node, arrow[0], arrow[1]);
        else if (msg && arrow[1]) { pauseSeq(); if (S.seqAt < 0) S.seqAt = S.seq.msgEls.indexOf(msg); seqGo(S.seqAt + arrow[1], true); }
        else { const seq = which() === 'seq', c = seq ? S.seqCam : S.cam; grab(); (seq ? setSeqCam : setCam)({ k: c.k, x: c.x - arrow[0] * 60, y: c.y - arrow[1] * 60 }); }
      }
      else if (k === '+' || k === '=') zoomTo(1.25);
      else if (k === '-') zoomTo(1 / 1.25);
      else if (k === '0') bFit.onclick();
      else if (k === '1') zoomTo(0, 1);
      else if (k === '/') { ev.preventDefault(); if (S.view === 'graph') find(); }
      else if (k === '?') setHelp(true);
      else {
        const key = k.toLowerCase(), node = el.closest && el.closest('.gx-node,.gx-ghead,.gx-bandhead'), id = node && (keyTargets().find(o => o.el === node) || {}).id;
        if (key === 'm' && S.view === 'graph') flipMini();
        else if (key === 'l') showLegend(!legend.classList.contains('on'));
        else if (key === 'v') setMenu(!menu.classList.contains('on'), true);
        else if (key === 'f' && !S.present) setExplore(!S.expanded2);
        else if (key === 'p' && G.steps.length) setPresent(!S.present);
        else if (key === 't' && MANY) pickTour();
        else if (key === 'e' && id && M.get(id).children.length) toggle(id);
        else return;
        ev.preventDefault();
      }
    });

    /* --- cambios de tamaño: ventana, giro del móvil, pantalla completa, un panel que empuja la página --- */
    let roT = null, lastW = 0, lastH = 0;
    /* la pieza que está más cerca del centro de lo que se ve, y dónde: para seguir en ella si todo se recoloca */
    function lookingAt(w, h1) {
      const c = S.cam; let best = null;
      S.rects.forEach((r, id) => {
        if (isGroup(id)) return;
        const x = (r.x + r.w / 2) * c.k + c.x, y = (r.y + r.h / 2) * c.k + c.y, d = Math.hypot(x - w / 2, y - h1 / 2);
        if (x > 0 && y > 0 && x < w && y < h1 && (!best || d < best.d)) best = { id, d, fx: x / w, fy: y / h1 };
      });
      return best;
    }
    function resized() {
      box = null;
      const q = stage.getBoundingClientRect(), w = q.width, h0 = q.height;
      if (!w || S.dead || (Math.abs(w - lastW) < 1 && Math.abs(h0 - lastH) < 1)) return;
      const dx = lastW ? (w - lastW) / 2 : 0, dy = lastH ? (h0 - lastH) / 2 : 0;
      lastW = w; lastH = h0;
      if (S.seq) { if (S.view !== 'graph' && S.seq.key !== seqKey()) { stopSeq(); renderFlow(S.seq.f); growSeq(); S.seqAim = seqHome; }
        if (S.seqAim) setSeqCam(S.seqAim()); else setSeqCam({ k: S.seqCam.k, x: S.seqCam.x + dx, y: S.seqCam.y + dy }); }
      if (S.bbox) {
        if (S.formKey !== undefined && S.formKey !== formKey()) { relayout(S.aim ? { fit: true } : { fit: true, hold: lookingAt(w - 2 * dx, h0 - 2 * dy) }); return; }
        camEpoch++;
        if (S.aim) setCam(S.aim()); else setCam({ k: S.cam.k, x: S.cam.x + dx, y: S.cam.y + dy });
      }
      drawMiniView();
    }
    const ro = global.ResizeObserver ? new ResizeObserver(() => { clearTimeout(roT); roT = setTimeout(resized, 80); }) : null;
    if (ro) ro.observe(stage);
    const barRO = global.ResizeObserver ? new ResizeObserver(() => { if (host.clientWidth !== barW) { const was = compact; placeTools(); if (compact !== was) { setMenu(false); if (miniAuto) setMinimap(!compact); } } }) : null;
    if (barRO) barRO.observe(host);

    /* --- efectos (graphx-fx.js) --- */
    /* Rehace una pieza en su sitio, con su tamaño y su estado (datos nuevos que no mueven el layout):
       devuelve la vieja (ya fuera del DOM) y la nueva, para que los efectos animen de una a otra. */
    function rerender(id) {
      const old = S.els.get(id), n = M.get(id), r = S.rects.get(id);
      if (!old || !r || old._kind !== 'leaf' || !old.parentNode) return null;
      if (hasShape(n)) n._card = null;
      const focused = document.activeElement === old;
      const el = makeLeaf(n, r);
      old.parentNode.replaceChild(el, old);
      bindNode(el, id); placeLeaf(el, r, n); el._r = r;
      el.setAttribute('tabindex', old.getAttribute('tabindex'));
      ['lit', 'sel', 'faded', 'hit', 'off'].forEach(c => el.classList.toggle(c, old.classList.contains(c)));
      S.els.set(id, el);
      if (focused && el.focus) try { el.focus({ preventScroll: true }); } catch (_) { }
      return { old, el };
    }
    /* el módulo es opcional: sin él, o con `fx: false`, el diagrama es exactamente el de siempre */
    /* paneles de datos (graphx-panels.js): el cursor, la leyenda y los datos en vivo */
    if (global.GraphX && global.GraphX.panels) PN = global.GraphX.panels.attach(host, { stage, panel, M, S, lang, textW, busy: () => S.tour >= 0 || FLAT });
    const FXM = global.GraphX && global.GraphX.fx;
    if (FXM && FXM.create) {
      FX = FXM.create({
        host, stage, svg, defs, world, gEdges, gNodes, gGroups, gLabels, legend, tools, bFit: fxSlot, face, uiIcon, placePop, placeTools, I, spec, opts, T, lang, reduce, dur,
        S, M, G, s, h, esc, btn, textW, fitText, edgeGeom, colorVar, paint, isGroup, hasShape, repOf, descendantsOf, ancestors: id => ancestors(M, id),
        viewSize, camFor, safeArea, animateCam, relayout, select, applyHighlight, rerender, drawMini, framed, renderPanel, toSVG, reveal, iconHTML,
        clearSelection: () => clearSelection(), panel, mini, panels: PN,
        invalidateSearch: () => { searchIndex = null; if (document.activeElement === searchIn) showHits(); },
        renderLegend, refreshTheme: () => { themeEl.textContent = themeCSS(); }, theme: () => TX
      });
    }
    /* análisis de sistemas (graphx-systems.js): trampas, palancas, acumulados y «ver como» */
    const SYM = global.GraphX && global.GraphX.systems;
    if (SYM && SYM.create) SYS = SYM.create({ spec, S, G, M, h, esc, legend, lang, repOf, applyHighlight, renderPanel, select, showLegend, compact: () => compact,
      hover: set => { hoverSet = set; applyHighlight(); }, toGraph: () => { if (S.view !== 'graph') showView('graph'); } });
    /* Cambia el tema en vivo: un nombre, un objeto como el `theme` del JSON, o null para el aspecto de siempre.
       Si cambia la tipografía, las tarjetas se vuelven a medir; la cámara, la selección y lo abierto se quedan. */
    async function setTheme(t) {
      if (S.dead || !TX) return;
      const f0 = TX.font();
      TX.set(t); if (FX && FX.retheme) FX.retheme();
      themeEl.textContent = themeCSS();
      for (const n of M.values()) { n._stale = true; if (TX.font() !== f0 || hasShape(n)) n._card = null; }
      for (const el of S.bandEls.values()) el._k = null;
      const seq = S.view !== 'graph' && S.seq ? S.seq.f : null;
      if (seq) { stopSeq(); renderFlow(seq); growSeq(); if (S.seqAim) setSeqCam(S.seqAim()); }
      renderLegend();
      emit('theme', { name: TX.name });
      await relayout({ fit: !!S.aim });
    }
    renderLegend(); renderTour(); syncTabs();
    placeTools();
    /* en un contenedor estrecho el minimapa se abre plegado: roba más de lo que ayuda */
    setMinimap(S.minimap && !(compact && miniAuto));
    hostRole();
    if (!host.hasAttribute('aria-label')) { host.setAttribute('aria-label', spec.title || T.diagram); S.ownLabel = true; }
    /* `focus` del JSON: el diagrama se abre ya filtrado (los cambios de un diff, una búsqueda) */
    const applyInitialFocus = () => { if (spec.focus && typeof spec.focus === 'object') setFocus(resolveFilter(spec.focus), { label: spec.focus.label, key: spec.focus.key || 'initial', prune: spec.focus.prune }); };
    applyInitialFocus();
    setEffects(fxBase); setInsights(insightOptions); placeTools();
    const ready = relayout({ fit: true });
    if (homeView !== 'graph') showView(homeView);

    return {
      legendData: () => ({ groups: legendGroups, edges: legendEdges }),
      /* tema: `setTheme("menta")`, `theme` (el nombre del que está puesto) y un selector que se monta donde se quiera */
      host, lang, setTheme, get theme() { return TX ? TX.name : null; },
      mountThemePicker(el, o) { return THM && el ? THM.picker(this, el, o) : null; },
      safeArea, ready, diffReady, model: G, state: S, setExplore, resetView: () => resetView(), focusNode,
      setDirection: d => turn(d === 'down' ? 'down' : 'right'),
      expandTo: d => { dropFocus(); setDepthSet(d); return relayout({ fit: true }); },
      toggle, reveal, select, goStep, startTour, setEasy, showView, setPresent, trace, setMinimap: pickMini,
      /* interfaz: abrir la ayuda de atajos y volver a repartir la barra (tras cambiar a mano sus botones) */
      showHelp: on => setHelp(on !== false), refreshTools: placeTools,
      /* árbol y filtros: `filter(ids | n => bool, { label, prune })`, `clearFilter()`, `toggleDetail(id, on?)` */
      filter, clearFilter, toggleDetail,
      /* efectos y datos en vivo (graphx-fx.js): sin el módulo no hacen nada */
      setData: (p, o) => FX ? FX.setData(p, o) : Promise.resolve(),
      playFlow: o => FX ? FX.play(o) : Promise.resolve(), stopFlow: () => { if (FX) FX.stop(); },
      fx: FX ? FX.config : null,
      /* línea de tiempo, radio de impacto y equipos (graphx-fx) */
      timeline: FX ? FX.timeline : null,
      blast: id => (FX ? FX.blast(id) : null), clearBlast: () => { if (FX) FX.clearBlast(); },
      /* análisis de sistemas: lo que ha encontrado, y `seeAs(id)` para mirar desde un actor (null lo quita) */
      systems: SYS ? SYS.data : null, seeAs: id => (SYS ? SYS.seeAs(id) : false),
      filterOwners: ids => { if (FX) FX.filterOwners(ids); }, colorOwners: on => { if (FX) FX.colorOwners(on); },
      /* camino crítico (`critical(false)` lo quita, `criticalPath()` solo lo calcula) y antes/después */
      critical: o => (FX ? FX.critical(o) : null), criticalPath: o => (FX ? FX.criticalPath(o) : null), compare: to => (FX ? FX.compare(to) : Promise.resolve()),
      explore, closeInsights, setInsights, fitInsights, zoomInsights, getInsight: () => insight && insight.result,
      setEffects, showMatrix, closeMatrix, playRoute, pauseRoute, seekRoute, stopRoute,
      /* deja el host como estaba: sin contenido, sin las clases de estado (una vista solo de secuencia
         ocultaría el grafo del siguiente montaje) y sin el id y los atributos que puso el motor */
      destroy() {
        if (FX) FX.destroy();
        if (SYS) SYS.destroy();
        if (PN) PN.destroy();
        S.dead = true; S.layoutId++; clearTimeout(S.qT);
        S.tourTok++; clearTimeout(roT); if (global.cancelAnimationFrame) [eyeT, moreT].forEach(t => t && cancelAnimationFrame(t)); hostEvents.forEach(([k, fn]) => host.removeEventListener(k, fn)); if (lookBox) lookBox.destroy();
        closeInsights(); insightCache.clear(); clearEffects(); clearTimeout(fxTimer); fxObserver && fxObserver.disconnect();
        document.removeEventListener('visibilitychange', effectVisibility);
        if (fxMedia && fxMedia.removeEventListener) fxMedia.removeEventListener('change', effectVisibility);
        document.removeEventListener('pointerdown', onDocDown); global.removeEventListener && global.removeEventListener('scroll', onScroll, { capture: true }); document.removeEventListener('fullscreenchange', onFs); ro && ro.disconnect(); barRO && barRO.disconnect(); clearTimeout(ttTimer); clearTimeout(S.seqPlay);
        if (S.expanded2) document.documentElement.classList.remove('gx-noscroll');
        host.innerHTML = '';
        [...host.classList].filter(c => c === 'gx' || c.startsWith('gx-') && c !== 'gx-host').forEach(c => host.classList.remove(c));
        if (ownId) host.removeAttribute('id');
        host.removeAttribute('tabindex'); host.removeAttribute('role'); host.removeAttribute('aria-modal'); if (S.ownLabel) host.removeAttribute('aria-label');
        host.style.removeProperty('--gx-h'); host.style.removeProperty('--gx-tour-h');
        if (host._gx) delete host._gx;
      }
    };
  }

  /* ELK puede venir incrustado en la página o cargarse bajo demanda (bundle «lite»). jsDelivr
     está admitido por la CSP de los artifacts de claude.ai. */
  const ELK_URL = 'https://cdn.jsdelivr.net/npm/elkjs@0.12.0/lib/elk.bundled.js';
  let elkLoading = null;
  /* `big`: un diagrama cuyo layout bloquearía la página más de ~50 ms se calcula en un worker, si ELK viene de
     vendor/graphx-elk.js y la página no lo ha desactivado con `GraphX.elkWorker = false` */
  function loadELK(big) {
    if (big && global.GraphX.elkWorker == null) {
      const own = Object.getOwnPropertyDescriptor(global, 'ELK'), W = own && own.get && own.get.worker && own.get.worker();
      if (W) return Promise.resolve(W);
    }
    if (global.ELK) return Promise.resolve(global.ELK);
    if (elkLoading) return elkLoading;
    elkLoading = new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = (global.GraphX && global.GraphX.elkURL) || ELK_URL;
      sc.async = true; sc.crossOrigin = 'anonymous';
      sc.onload = () => global.ELK ? res(global.ELK) : rej(new Error('GraphX: ELK no se registró'));
      sc.onerror = () => { elkLoading = null; rej(new Error('GraphX: no se pudo cargar ELK desde ' + sc.src)); };
      (document.head || document.documentElement).appendChild(sc);
    });
    return elkLoading;
  }

  /* Monta todos los `[data-gx]` de un contenedor: el spec va en un <script type="application/json"> dentro,
     o el código de Mermaid en un <script type="text/plain" class="gx-mermaid"> (necesita graphx-mermaid.js),
     o el de PlantUML en uno con la clase `gx-plantuml` (necesita graphx-plantuml.js). */
  function mountAll(root) {
    const fail = (el, text) => { el.innerHTML = `<div class="gx gx-fail" role="alert">${uiIcon('warn')}<span>${esc(text)}</span></div>`; };
    const out = [];
    (root || document).querySelectorAll('[data-gx]').forEach(el => {
      if (el._gx) return;
      const src = el.querySelector('script.gx-spec'), mmd = src ? null : el.querySelector('script.gx-mermaid'), puml = src || mmd ? null : el.querySelector('script.gx-plantuml');
      if (!src && !mmd && !puml) return;
      let spec;
      if (puml) {
        if (!global.GraphX.fromPlantUML) { fail(el, 'GraphX: falta graphx-plantuml.js para convertir PlantUML'); return; }
        try { const r = global.GraphX.fromPlantUML(puml.textContent, { lang: el.dataset.lang }); spec = r.spec; if (r.warnings.length) console.warn('GraphX · PlantUML:\n  ' + r.warnings.join('\n  ')); }
        catch (e) { fail(el, 'GraphX: PlantUML no válido — ' + e.message); return; }
      } else if (mmd) {
        if (!global.GraphX.fromMermaid) { fail(el, 'GraphX: falta graphx-mermaid.js para convertir Mermaid'); return; }
        try { const r = global.GraphX.fromMermaid(mmd.textContent, { lang: el.dataset.lang }); spec = r.spec; if (r.warnings.length) console.warn('GraphX · Mermaid:\n  ' + r.warnings.join('\n  ')); }
        catch (e) { fail(el, 'GraphX: Mermaid no válido — ' + e.message); return; }
      } else { try { spec = JSON.parse(src.textContent); } catch (e) { fail(el, 'GraphX: JSON inválido — ' + e.message); return; } }
      /* `data-fx`: "off" (o "false") apaga los efectos; un nombre de preset ("vivid") o un JSON los configura */
      const fxa = el.dataset.fx; let fx;
      if (fxa != null) { if (/^(off|false|none)$/i.test(fxa)) fx = false; else if (/^\s*\{/.test(fxa)) { try { fx = JSON.parse(fxa); } catch (_) { } } else fx = fxa; }
      el._gx = mount(el, spec, { height: el.dataset.height ? +el.dataset.height : null, lang: el.dataset.lang, minimap: el.dataset.minimap, fx, theme: el.dataset.gxTheme || undefined });
      out.push(el._gx);
    });
    return out;
  }

  global.GraphX = Object.assign(global.GraphX || {}, { uml: { rels: Object.keys(UML_REL), aliases: Object.assign({}, REL_ALIAS), ends: k => { const r = relOf({ rel: k }); return r ? Object.assign({ rel: r }, UML_REL[r]) : null; } }, mount, mountAll, buildModel, withPack, resolveLink, safeColor, THEME_KEYS, loadELK, ELK_URL, icons: ICON, version: '2.0.0' });
})(typeof window !== 'undefined' ? window : globalThis);
