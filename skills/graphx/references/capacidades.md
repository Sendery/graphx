# Lo que GraphX sabe hacer

Un catálogo para elegir, no una lista que cumplir. Cada fila dice el campo del spec JSON (lo que va en `show.spec`,
`patch` o `%% @gx`) y cómo llegar desde el mod. La chuleta completa del formato está en la herramienta `reference`;
la documentación larga, en `docs/referencia.md` del repositorio.

Para abrir una vista dentro de Terax consulta [Terax](terax.md). Para el catálogo de 56 iconos, tamaños y leyendas consulta [Iconos](iconos.md).

## Formas de diagrama

| Qué | Campos | Notas |
|---|---|---|
| Grafo jerárquico (ELK) | `nodes`, `edges`, `lanes`, `parent`, `levels: [{depth, label}]`, `initialDepth`, `collapsed` | **Escribe las aristas en el nivel más profundo**: al plegar suben al contenedor visible y se agrupan (`×N`) |
| Carriles | `lanes: [{id, label, subtitle, color, owner}]`, `lane` en la pieza raíz (los hijos lo heredan) | fronteras reales: equipo, sistema, runtime. Con 2+ aparecen marcos de fondo |
| Dirección | `direction: right \| down` | también `show.direction`, `guide.direction` |
| Secuencias | `flows: [{id, title, participants, messages}]`; mensajes `sync async return self`, `phase`, filas `block/else/end`, `note` (`over`, `side`), `activate`, `create`, `destroy`; mensaje encontrado (`from: null, found: true`) o perdido (`to: null, lost: true`), `side` | `guide.flow` abre una; `initialView: "flow:<id>"` arranca en ella; `graphTab: false` solo secuencia |
| Mermaid | 18 tipos: flowchart, sequence, class, state, er, mindmap, gantt, journey, timeline, gitGraph, C4, architecture, block, requirement, sankey, kanban, treemap, pie | cada uno con su forma y su layout; datos: [reglas](mermaid.md) |
| PlantUML | 8 tipos de UML: class, object, component, deployment, usecase, state, activity, sequence (`GraphX.fromPlantUML`, `.puml` con `graphx-build.mjs`, `<script class="gx-plantuml">`) | si ya hay un `.puml`, conviértelo en vez de reescribirlo; avisa línea a línea de lo que no entiende |
| Layouts propios | `layout.mode: gantt git sankey treemap timeline journey grid tree axes`; `layout.lanes: strict \| flow`, `frames`, `cycles`, `backEdges`, `cards: fit` (cada tarjeta a su texto), `trunks: false` (sin troncos compartidos) | `grid` + `gridCols` para tableros de indicadores |
| Ejes | `axes: {preset: blueprint \| wardley \| stakeholders, x, y}` (bandas `bands`/`lines` o números `range`/`ranges`/`ends`; `bands: "lanes"`), `at: {x, y}` en cada pieza | solo cuando la posición significa algo; ejemplos en `examples/axes/` |
| Agent Flow | un JSON con `agentFlow: {direction, arrangement: fit \| lanes, time, branches: [{run, start, actor, tasks}], relations}` | otro visor (sin grafo ni ELK) para mapas de agentes, delegaciones y procesos; `graphx-build.mjs` lo reconoce y emite su página; `docs/agent-flow.md` |
| Árbol de ficheros | `show.paths` (`"src/a.ts"` o `{path, additions, deletions, status, size, lines}`), `show.tree_text` (salida de `tree`) | `tree_options: {root, compact, focus: "changes", direction}` |

## Piezas

| Qué | Campos |
|---|---|
| Símbolos | `icon` elige entre [56 símbolos](iconos.md) de red y nube, actores y casos de uso, fábrica de software, arquitectura, operaciones, cotidianos y comercio, y entre los 569 de la [biblioteca por áreas](iconos.md#biblioteca-por-áreas) (ciencia, salud, industria, legal, viajes…). `iconStyle` cambia el dibujo entre `relief`, `line`, `duotone`, `solid` y `badge`. `iconSize` en la raíz o por nodo. `iconColor` independiente de `color`. `shape: "emblem"` para un icono exento. |
| Acabados | `finish` en tarjetas, `text`, `rect`, `rounded`, `note`, `quote` y `callout`. Valores `3d`, `sunken`, `handwritten`, `wireframe`, `glass`, `circuit` y `flat` para restaurar. |
| Equipos y módulos | `owner` identifica al responsable y `module` agrupa el subsistema. Etiqueta los colores con `legend.colors`. En web se puede resaltar cada conjunto desde la leyenda. |
| Indicadores con meta | `dial` muestra la aguja y `bullet` la barra. Usa `value`, `target`, `min`, `max` y `unit`. Para comparar cambios positivos y negativos usa `diverging` con `parts: [{label, value}]`. El panel web permite recorrer las filas restantes. |
| Texto | `callout` usa `label` como título y `summary` como cuerpo. En `quote` el cuerpo es la cita y `label` su fuente. `maxWidth` limita el ancho. |
| Tarjeta | `label` (≤ 24), `summary` (siempre), `subtitle`, `kind` (icono: `service app module function class file route job queue datastore cache external ui config test package user mobile cloud lock key shield card cart search mail bell cpu bug branch chart gauge other`), `tags` (búsqueda) |
| En la tarjeta y el panel | `notes: [{tone: warn\|info\|good, text}]` (un punto), `metrics: [{label, value}]`, `files: [{path, lines, additions, deletions, url}]`, `links: [{kind: jira (key) \| pr (number, repo) \| notion \| artifact \| doc \| url (url, label) \| node (target), status, note}]` (raíz: `links: {repo, jira, related}`), `delta: added\|modified\|removed` |
| UML | `shape`: `class` (`rows: [{name, type, vis: + - # ~, section: attr\|method, static, abstract, badge: "cc 3" \| {text, tone}}]`, `abstract`, `maxRows`), `object`, `component`, `interface` (la bola), `package`, `uml-node`, `artifact`, `state` (`rows: ["entry / abrir"]`), `usecase`, `actor`, `boundary`/`control`/`entity`, `collections` (una pila), `signal-send`/`signal-receive`, `flow-final`, `history`/`history-deep`; `stereotype: "interface" \| ["entity", "root"]` en cualquier pieza (el motor pone «…»); `kind`: `component interface state usecase artifact node enum actor` |
| Indicadores como pieza | `shape: kpi` (`value`, `unit`, `decimals`, `change` %, `good: "down"`, `spark`) · `gauge` (`value`, `min`, `max`, `thresholds: [aviso, crítico]`, `good: "high"`) · `donut` (`parts: [{label, value, color}]`) — un carril «panel» con 3–4 indicadores resume el sistema |
| Paneles de datos | `shape` (o bloque): `timeseries` (`series: [{label, values}]`, `from`, `step`, `unit`, `thresholds`, `annotations: [{at, label}]`, `bands`, `plot: line\|area\|stack\|bars\|step`) · `stat` (`value`, `change`, `spark`, `thresholds`) · `bargauge` y `funnel` (`items: [{label, value}]`) · `states` (`tracks: [{label, values}]`, `states`) · `heatmap` (`cells`, `rowLabels`) · `histogram` (`values` o `buckets`) · `datatable` (`columns: [{key, label, type}]`, `data`) · `logs` (`lines`) · `trace` (`spans: [{id, parent, label, start, duration}]`) · `scatter` (`points: [{x, y, label}]`) · `slo` (`value`, `target`, `window`) · `calendar` (`days`). Tablero: `layout: {mode: "dashboard"}` y `grid: {span: 1–12, rows}` en cada pieza |
| Color | `color`, `fill`, `textColor` (CSS o `{light, dark}`); `fx.autoColor: lanes \| groups \| kinds`; `theme` (tokens) |
| Estados propios | raíz `statuses: {clave: {label, color, pulse, alert}}` + `status` en la pieza; `legend: {kinds, edges: [{label, style, color, rel \| head, tail, line}]}`; `icons: {kind: path}` |
| Marco | `frame: "network"` para redes plegables con puertos laterales y nodos hijo con `parent` · `frame: dashed \| dotted` en un contenedor (fronteras C4, grupos) · `package` (la pestaña de un paquete UML) · `node` (el canto de un nodo de despliegue) · `rounded` (estado compuesto) |

### Las 85 formas del motor

Estos son los valores de `shape`. Las barras de Gantt y Sankey y las piezas de árbol se usan con su layout correspondiente. La [biblioteca de pizarra de Terax](terax.md) se consulta por separado.

| Familia | Nombres |
|---|---|
| Flujo | `chevron envelope rect rounded terminal subroutine datastore cylinder-h circle dcircle hexagon decision io io-l trapezoid trapezoid-t flag document cloud bang triangle triangle-down hourglass delay card text arrow-right arrow-left arrow-up arrow-down` |
| Anotaciones | `callout quote note` |
| Hitos y estados | `start end junction choice fork commit commit-merge commit-highlight commit-reverse flow-final history history-deep` |
| Tablas | `table class requirement` |
| Símbolos | `tile actor emblem` |
| C4 | `person c4 c4-db c4-queue` |
| UML | `component package uml-node artifact state object usecase collections signal-send signal-receive` |
| Interfaces y robustez | `interface boundary control entity` |
| Tarjetas | `bar score ticket flowbar block` |
| Barras de layout | `gbar sbar` |
| Árbol | `file folder folder-open` |
| Indicadores | `dial bullet diverging kpi gauge donut` |
| Paneles de datos (13 más, módulo `graphx-panels.js`) | `timeseries stat bargauge states heatmap histogram datatable logs trace funnel scatter slo calendar` |

## Aristas

| Qué | Campos |
|---|---|
| Tipo | `kind: call http rpc event queue data dependency render async other` — `event`/`queue`/`async` son discontinuas y deciden el sentido del radio de impacto (el fallo baja hacia quien consume; en las demás sube hacia quien llama) |
| Texto | `label` (corto), `summary`, `data` (qué viaja), `trigger` (qué la dispara) |
| Énfasis y movimiento | `emphasis: hero` (una o dos) · `muted`; `animated` (solo las que cuentan la historia); `rate` (caudal → partículas), `speed`, `weight` (grosor) |
| Relación de UML | `rel: generalization realization association navigable aggregation composition dependency usage include extend import provides requires containment` → pone puntas y trazo solo. Herencia/realización: `from` hereda, triángulo en `to`. Agregación/composición: `from` es el todo. Dos `rel` distintas entre las mismas piezas son dos líneas; la leyenda lista las que se usan |
| Trazo y grosor | `line: solid \| dashed \| dotted`, `width` (px), `stereotype` («include» delante de la etiqueta) |
| Extremos | `head`/`tail` (`arrow none triangle diamond odiamond circle cross open lollipop socket contain square one zero-one one-many zero-many many half-top half-bottom`), `headLabel`/`tailLabel` (multiplicidades), `curve: true` |

## El panel de una pieza: `blocks`

`text` (`style: lead|muted|small`) · `heading` · `divider` · `callout` (`tone: info|warn|good|crit`, `title`, `text`)
· `quote` (`by`) · `code` (`lang`) · `kv` · `list` (`ordered`) · `checklist` · `steps` (`done|active|todo`) · `badges`
· `table` (`columns`, `rows`; celda `{v, tone}`) · `stats` (`items: [{label, value, unit, change, good, spark}]`) ·
`spark` · `chart` (`kind: line|area|bar|stack`, `labels`, `series: [{label, values}]`, `unit`) · `bars` · `progress` ·
`gauge` · `donut` · `kpi` · `timeline` (`items: [{time, label, tone}]`) · `heatstrip` (`rows`, `labels`, `scheme`) ·
`image` (`src`) y los 13 paneles de datos. El texto admite **negrita**, *cursiva*, `código` y enlaces.

## Datos y efectos

| Qué | Campos | Desde el mod |
|---|---|---|
| Movimiento de iconos | `iconEffect` admite `orbit`, `spark`, `pulse`, `sonar`, `comet`, `prism`, `signal` y `none`. [Ejemplos](iconos.md) | `show.spec` o `patch.update`. En web, pausa con «Efectos». El PNG es estático y las celdas usan glifos. |
| Ajuste al lienzo | De serie: texto legible en cualquier tamaño, una columna en el móvil. `layout: {"adapt":false}` lo desactiva, `{"orient":"auto"}` deja elegir la dirección y `{"fit":"all"}` abre siempre entero | `show.spec` |
| Tablero adaptable | `layout: {"mode":"grid","columns":3,"gap":24,"stackBelow":740}` distribuye las tarjetas en columnas y las apila en pantallas estrechas | `show.spec` |
| Comparación temporal | `timeline.compare` recibe los IDs de dos indicadores de la misma unidad. Incluye ambas columnas `id.value` y los instantes en `timeline.values` | Visor web, con selección de instante |
| Calor | `heat` en la pieza; `fx.heat: {label, unit, domain, scheme: traffic\|heat\|cool\|viridis\|magma\|[colores], invert, rollup: max\|avg\|sum}` — un contenedor plegado toma el `rollup` de lo que lleva | `data`, `fx` |
| Series, avance, alertas | `spark` + `unit`, `progress`, `alert: crit\|warn\|info\|ok` (o un estado con `pulse`) | `data` |
| Caudal | `rate` en la arista; `fx.particles: data \| true \| all \| {speed, density, max}` | `data` |
| Línea de tiempo | raíz `timeline: {label, data (TSV/CSV ancho: columna de tiempo + `<id>.<campo>` + `event`; o largo: `time,id,field,value`), events: [{time, label, tone, nodes}], window, step, start}` | `show.spec`/`patch.set`; `guide.timeline` salta a un instante; reproducir es la tecla `y` |
| Equipos | raíz `owners: {id: {label, short, color, contact, url}}`; `owner` en pieza o carril (se hereda) | `guide.owners` filtra; colorear es la tecla `e` |
| Bucles causales | `polarity: "+" \| "-"` y `delay: true \| "6 semanas"` en la arista; `loops: [{edges, label, goal}]` en la raíz | el motor encuentra los bucles R/B y avisa si pueden oscilar; `fx.loops: false` lo apaga |
| Análisis de sistemas | con `pack: "systems"` o `systems: true`: trampas de Meadows, dónde intervenir, `statedPurpose`/`observedPurpose`, `leverage`, `buffer`; `aggregates: [{field, label, unit}]` suma por el camino más largo | leyenda y panel del visor web y el escritorio; «Ver como» en un actor |
| Packs de dominio | raíz `pack: "software" \| "process" \| "systems" \| "business" \| "concept" \| "tree"` o `{extends, nodeKinds, edgeKinds}`; `sources`, `confidence` y `category` en piezas y aristas | [paquetes](paquetes.md) |
| Radio de impacto | — (sale del grafo y del `kind` de las aristas); `fx.blast.mode: auto\|callers\|downstream\|both` | `guide.blast` |
| Temas | raíz `theme: "editorial" \| "milimetrado" \| "atardecer" \| "menta" \| "pizarra" \| "terminal" \| "pop" \| "metro" \| "nordico" \| "contraste" \| "daltonismo" \| "impresion"`; de marca, `theme: {brand: ["#…", "#…"], base}`; claro y oscuro, contraste calculado. Con un tema no hace falta poner colores | `show.theme`, `/graphx-mod look` |
| Señales | arista: `progress`, `latency` (ms), `retry`, `error`, `queue`, `protocol`; pieza: `queue: {value, max}`, `age: "15m"` o `updatedAt`; `fx.freshness: {max: "1h"}` | en el terminal, en el subtítulo o la etiqueta |
| Camino crítico, antes y después | `duration` o `latency` + `fx.critical: true`; `before: {campo: valor}` | `fx` |
| Presets | `fx: calm \| vivid \| neon \| blueprint \| glass \| orbital \| present \| false` | `show.fx`, `/graphx-mod fx` |
| Efectos sueltos | `fx: {particles, heat, spark, progress, alerts, waves, hoverFlow, grid, lod, play, spotlight, entrance: "cascade", glow, gradient, autoColor, skin, sketch}` | `fx` |

## Leer y navegar

| Qué | Cómo |
|---|---|
| Recorrido / presentación | spec `tour.steps: [{title, body_html, focus: {nodes, edges} \| {messages}, view, depth, expand, collapse, select}]`; en el mod, `guide.steps` (`title`, `body`, `nodes`, `edges`, `expand`, `depth`, `select`, `view: "flow:<id>"`, `signs`) y `present: true` |
| Varios recorridos | raíz `tours: [{id, title, question, summary, filter, simple: {question}, steps}]`, a elegir por su pregunta; `filter`: el `label` de un filtro o `false`; `simple: {title, body}` en cada paso es la versión fácil. En el mod, `guide.tour: <id>`. Cómo escribirlos: [recorridos](recorridos.md) |
| Carteles | `signs`: anclados a una pieza, sueltos o de un paso del recorrido; `banner` arriba. Tonos `info tip ok warn danger note` |
| Foco y trazado | `guide.focus` (+ `prune`), `select`, `trace: {id, dir: up\|down}` (de qué depende / qué depende de ella), `depth`, `reset` |
| Filtros con nombre | raíz `filters: [{label, query \| paths \| delta \| kinds \| nodes, prune}]`, `focus` inicial |
| Leyenda web | Muestra los equipos, módulos, colores, estados, tipos de pieza y conexiones presentes. Pulsa una fila de equipo, módulo o color para ver sus miembros. |
| Minimapa web | `minimap: false` lo pliega al borde. Usa la pestaña o `m` para abrirlo, la chincheta para fijarlo y arrastra el rectángulo para desplazarte. Con el foco en el mapa, usa las flechas y `+` o `-`. |
| Lo que el motor hace solo | buscar (`/`, incluye `tags`), selector de niveles, vecindad en el panel, zoom semántico, «solo cambios» si hay `delta`, «▶ Flujo» (`fx.play`) |
| Atlas (varias perspectivas) | un JSON de `entities` + `perspectives`, cada una un spec; `examples/fx/build-atlas.mjs` hace la página y `GraphXAtlas.mount` lo monta: fichas con «aparece en», interiores con zoom, búsqueda y enlaces (ver [patrones](patrones.md#atlas-de-un-sistema)) |
| Preguntar desde el lienzo | la persona pulsa `q` (o clic derecho / Alt+clic en el navegador) y el prompt se rellena con la pieza: contesta y señálala |

## En el terminal

El mod redibuja todo en celdas: tarjetas, fichas, compacto, vista general o esquema según el tamaño; 16/256/truecolor
o sin color; unicode, básico o ASCII; imagen del motor en kitty/Ghostty/WezTerm. `view` con `text: true` enseña lo que
ve la persona: compruébalo cuando el diagrama sea grande o el terminal estrecho.
