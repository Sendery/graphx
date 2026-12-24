# Catálogo de assets

Todo lo que GraphX sabe dibujar, ordenado por familias. Cada familia dice qué es, para qué sirve, qué
campos del JSON la activan y dónde verla. Los efectos (cómo se comporta lo dibujado) están en
[efectos.md](efectos.md); la referencia campo a campo, en el [referencia](referencia.md#2--el-json-de-menos-a-más).

| Familia | Qué es | Se activa con |
|---|---|---|
| [1. Tarjetas](#1-tarjetas) | la pieza por defecto | nada: es lo que sale si no se dice otra cosa |
| [2. Formas](#2-formas) | 85 formas de Mermaid y GraphX, tablas, UML, C4, marcas, tarjetas con datos y ficheros | `shape` |
| [3. Gráficos como piezas](#3-gráficos-como-piezas) | Indicadores, repartos, objetivos y variaciones | `kpi gauge donut bullet dial diverging` |
| [3.1. Paneles de datos](#31-paneles-de-datos) | 13 gráficos de operación y negocio, con cursor sincronizado | `timeseries stat bargauge states heatmap histogram datatable logs trace funnel scatter slo calendar` |
| [4. Contenedores](#4-contenedores-carriles-grupos-y-niveles) | carriles, grupos plegables y niveles | `lanes`, `parent`, `levels` |
| [5. Aristas](#5-aristas) | conexiones con tipo, énfasis, caudal y puntas | `edges` |
| [6. Iconos](#6-iconos) | 35 tipos de pieza | `kind`, `icons` |
| [7. Bloques del panel](#7-bloques-del-panel) | 24 maneras de explicar una pieza, más los 13 paneles de datos | `blocks` |
| [8. Vistas y layouts](#8-vistas-y-layouts) | grafo, secuencia y 8 layouts propios | `flows`, `layout.mode` |
| [9. Color y temas](#9-color-y-temas) | tokens, estados, escalas y pieles | `theme`, `color`, `statuses`, `fx.skin` |

---

## 1. Tarjetas

La pieza de siempre: icono según `kind`, título (parte en dos líneas antes que ensancharse), subtítulo,
barra de acento, chip de cambio (`delta`), iconos de enlace, punto de nota, `± N` con sus ficheros y `+N`
si tiene hijos plegados (con su pila detrás). Con los datos de [graphx-fx](efectos.md) gana cinco extras
que no cambian su forma: la cifra de calor en una pastilla, una sparkline, un anillo de progreso alrededor
del icono, las iniciales de su equipo y un halo de alerta.

![Tarjetas con datos: calor, serie, progreso, alerta, equipo, diff y enlaces](img/fx-calor-tarjetas.webp)

| Campo | Qué añade |
|---|---|
| `label` · `subtitle` · `kind` | título, subtítulo e icono |
| `delta` · `files` | el chip NUEVO/MOD/ELIM y la pastilla `± N` con el diff |
| `links` · `notes` | iconos de GitHub, Jira, Notion… y el punto de nota |
| `heat` · `spark` + `unit` · `progress` · `alert` · `owner` | los extras de graphx-fx |

## 2. Formas

Una pieza con `shape` se dibuja con esa forma en vez de con la tarjeta. Las aristas acaban en su contorno
(el vértice del rombo, el borde del círculo), no en su caja. Son funciones puras de `graphx-shapes.js`:
se ven igual en el motor y en React.

![Las formas de un flowchart de Mermaid](img/cat-formas-flujo.webp)

| Grupo | Formas | Para qué |
|---|---|---|
| Flujo | `rect rounded terminal subroutine datastore cylinder-h circle dcircle hexagon decision io io-l trapezoid trapezoid-t flag chevron envelope document cloud bang triangle triangle-down hourglass delay card text arrow-right arrow-left arrow-up arrow-down` | procesos y diagramas de flujo |
| Marcas | `start end junction choice fork commit commit-merge commit-highlight commit-reverse` | estados, uniones, ramas de git |
| Símbolos | `emblem` | [56 símbolos](../skills/graphx/references/iconos.md) en siete colecciones. `icon`, `iconSize`, `iconColor` e `iconEffect` también se pueden usar dentro de tarjetas |
| Notas | `note`, `callout`, `quote` | aclaraciones, avisos y citas con autor |
| Tablas | `table` (entidad de ER), `class` (UML), `requirement` | modelos de datos y de dominio |
| UML | `component package uml-node artifact state object usecase interface boundary control entity collections signal-send signal-receive flow-final history history-deep` | componentes, despliegue, estados, casos de uso, actividad, robustez ([referencia §7.4](referencia.md#74--uml)) |
| Iconos | `tile` (servicio de arquitectura), `actor` | arquitectura y casos de uso |
| C4 | `person c4 c4-db c4-queue` | contexto, contenedores y componentes |
| Tarjetas con datos | `bar` (gantt), `score` (journey), `ticket` (kanban), `flowbar` (sankey), `block` (treemap) | planes, tableros, flujos con valor |
| Barras | `gbar` (gantt), `sbar` (sankey): las ponen sus layouts, a su tamaño | el eje de fechas y las cintas de valor |
| Árbol de ficheros | `file`, `folder`, `folder-open` | repositorios y diffs |

**Formas con datos.** Desde la 1.9, las formas de flujo, las baldosas, C4, tablas y notas aceptan los mismos
datos que una tarjeta: `heat`, `owner` y `alert` sobre el contorno, y `spark` y `progress` en una franja
debajo que tiene su sitio en el layout. Desde Mermaid se escriben en `@{…}` o en comentarios `%% @gx`
([efectos.md](efectos.md#formas-de-mermaid-con-datos)).

![Formas con serie, progreso, calor y equipo](img/cat-formas-datos.webp)

| Tablas de clases y de ER | |
|---|---|
| ![Diagrama de clases](img/cat-clases.webp) | ![Diagrama de entidad-relación](img/cat-er.webp) |

| UML: clases con estereotipos, relaciones y métricas por método | UML: estados con actividades internas, historia y elección |
|---|---|
| ![Diagrama de clases de UML](img/uml-clases.webp) | ![Máquina de estados de UML](img/uml-estados.webp) |

## 3. Gráficos como piezas

Piezas que son un dato. Viven en el diagrama como cualquier otra (se conectan, se seleccionan, tienen panel)
y con datos en vivo (`setData` o la línea de tiempo) se animan de un valor al siguiente.

![KPI, gauge y donut](img/cat-graficos.webp)

| Forma | Datos | Cuándo usarla |
|---|---|---|
| `kpi` | `value`, `unit`, `decimals`, `change` (%) con `good: "down"` si bajar es bueno, `spark` | una cifra con su tendencia: pedidos por minuto, altas del día |
| `gauge` | `value`, `min`, `max`, `unit`, `thresholds: [aviso, crítico]` con `good: "high"` si lo alto es bueno | un valor contra un límite: CPU, SLO, presupuesto de error |
| `donut` | `parts: [{ label, value, color }]`, `unit` | un reparto: tráfico por canal, coste por equipo; un `pie` de Mermaid se convierte en un donut |
| `bullet` y `dial` | `value`, `target`, `min`, `max`, `unit` | comprobar si se alcanza una meta |
| `diverging` | `parts: [{ label, value, color }]`, `unit` | comparar subidas y bajadas desde un cero común |

[Del carrito al recibo](ux-graficos.md) muestra el tema Orbital y las piezas nuevas, con un ejemplo interactivo y mediciones.

![Flujo de compra con dos metas, una comparación por canales, avisos y una cita](img/compra.png)

### 3.1. Paneles de datos

Trece gráficos más, en `graphx-panels.js`. Se leen sin interacción: los valores van escritos, los umbrales
llevan línea y nombre, y cada estado tiene una marca además del color (✓ ▲ ◆). Al pasar el cursor o con las flechas
del teclado aparece el valor de ese instante, a la vez en todos los paneles que comparten el eje de tiempo. En
la leyenda se resalta una serie. El panel lateral amplía el gráfico y ofrece los mismos datos en una tabla.

![Tablero de un servicio](img/cat-paneles.webp)

| Forma | Datos | Cuándo usarla |
|---|---|---|
| `timeseries` | `series: [{ label, values }]`, `from` + `step`, `plot` | una o varias medidas en el tiempo, con umbrales, metas, despliegues e intervalos |
| `stat` | `value` o `text`, `thresholds`, `change`, `spark` | una cifra que se lee de lejos, con fondo según su umbral |
| `bargauge` | `items: [{ label, value }]`, `max`, `thresholds` | comparar varios valores con el mismo límite: uso por recurso |
| `states` | `tracks: [{ label, values }]`, `states` | cuándo ha estado cada cosa en cada estado, o el resultado de cada ejecución |
| `heatmap` | `cells`, `rowLabels`, `labels` | la distribución de una medida a lo largo del tiempo |
| `histogram` | `values` o `buckets`, `percentiles` | cómo se reparte una medida y dónde caen p50, p95 y p99 |
| `datatable` | `columns`, `data` | filas con barras, series, variaciones, estados y umbrales en las celdas |
| `logs` | `lines: [{ time, level, source, text }]` | las últimas líneas de un registro, por gravedad |
| `trace` | `spans: [{ id, parent, label, start, duration }]`, `plot` | en qué se va el tiempo de una petición, en cascada o en llama |
| `funnel` | `items: [{ label, value }]` | cuánto se pierde en cada etapa |
| `scatter` | `points: [{ x, y, label, group, size }]` | la relación entre dos medidas |
| `slo` | `value`, `target`, `window`, `values`, `burn` | el presupuesto de error que queda y a qué ritmo se gasta |
| `calendar` | `days: { "2026-03-12": 40 }` | la actividad de cada día del año |

Los campos, uno a uno, en la [referencia](referencia.md#86--paneles-de-datos). Con `layout.mode: "dashboard"` se
colocan en una rejilla de doce columnas y se pueden conectar con tarjetas:

![Casa solar: equipos conectados y paneles](img/ej-casa-solar.webp)

## 4. Contenedores: carriles, grupos y niveles

- **Carriles** (`lanes`): fronteras que el lector reconoce (un equipo, un sistema, una capa). Con dos o más,
  aparecen los marcos de fondo con cabecera, recuento y una cabecera fija al borde al acercarse.
- **Grupos** (`parent`): una pieza con hijos se pliega y se despliega en su sitio. `frame: "dashed" | "dotted"`
  dibuja su marco discontinuo (fronteras de C4, grupos de arquitectura); `frame: "package"` le pone la pestaña de
  un paquete de UML, `frame: "node"`, el canto de un nodo de despliegue, y `frame: "rounded"`, las esquinas de un estado compuesto. `gridCols` ordena sus hijos en rejilla.
- **Niveles** (`levels`): el selector de profundidad (Capa · Servicio · Clase · Método). Las conexiones se
  escriben al nivel más profundo y suben solas al contenedor visible (`×N` si se agrupan).

![Un clúster: namespaces, deployments y pods](img/ej-kubernetes.webp)

## 5. Aristas

| Rasgo | Campos | Qué se ve |
|---|---|---|
| Tipo | `kind`: `call http rpc event queue data dependency render async other` | `event`, `queue` y `async` van discontinuas; el tipo decide también cómo se propaga un fallo en el [impacto](efectos.md#impacto) |
| Énfasis | `emphasis: "hero" \| "muted"` | la conexión que importa, gruesa y con halo; o la de fondo, apagada |
| Movimiento | `animated`, `speed: "fast" \| "slow"`, `rate` | una línea que fluye; con `rate`, partículas más densas y rápidas según el caudal |
| Valor | `weight`, `curve` | grosor proporcional (sankey); una curva suave (mindmap) |
| Relación de UML | `rel`: `generalization realization association navigable aggregation composition dependency usage include extend import provides requires containment` | las puntas y el trazo de esa relación, su nombre en el tooltip y su fila en la leyenda |
| Trazo y grosor | `line: "solid" \| "dashed" \| "dotted"`, `width` (px) | una línea discontinua o punteada sin cambiar su tipo; una relación que pesa más |
| Extremos | `head`, `tail`: `arrow none triangle diamond odiamond circle cross open lollipop socket contain square one zero-one one-many zero-many many half-top half-bottom`; `headLabel`, `tailLabel`; `stereotype` | herencia, composición, interfaces, patas de gallo de ER, cardinalidades, «include» |
| Texto | `label`, `summary`, `data`, `trigger` | la etiqueta y lo que sale en el tooltip y el panel |

## 6. Iconos

El `kind` de una pieza elige su icono (16 × 16, en trazo). Desde la 1.9 hay 16 tipos más para mapas de
software. `icons` en el JSON añade los tuyos o redefine uno (solo comandos de path).

![Los iconos de tipo](img/demo-iconos.webp)

| Grupo | Tipos |
|---|---|
| Código y sistemas | `service app module function method class file folder route job queue datastore cache external ui config test package` |
| UML | `component interface state usecase artifact node enum actor` |
| Software (1.9) | `user mobile cloud lock key shield card cart search mail bell cpu bug branch chart gauge` |
| Genérico | `other` (y `lane` para los carriles) |

`icon` elige el dibujo sin cambiar el tipo. Admite los 56 emblemas propios y, con la biblioteca opcional
`graphx-icons.js`, 569 iconos más en 18 áreas: nube, datos, IA, seguridad, desarrollo, interfaz, negocio,
personas, ciencia, salud, educación, industria, energía, legal, medios, comunicación, viajes y ocio.

| Rasgo | Campos | Valores |
|---|---|---|
| Dibujo | `icon` | un nombre (`gavel`), un sinónimo en español o inglés (`mazo`) o uno de `icons` |
| Estilo | `iconStyle`, en la raíz o por pieza | `relief` · `line` · `duotone` · `solid` · `badge` |
| Color y tamaño | `iconColor`, `iconSize` | un color o `{ light, dark }`; 12–44 px en tarjetas y 24–120 en emblemas |
| Movimiento | `iconEffect` | `orbit spark pulse sonar comet prism signal none` |

El ensamblador incrusta solo los iconos que usa cada JSON. Hay un explorador con búsqueda
(`node examples/icons/explorador.mjs`) y siete ejemplos de urgencias, un puerto, una microrred, un juicio, un
laboratorio, una escuela y un reparto en [examples/icons](../examples/icons). La
[guía de iconos](../skills/graphx/references/iconos.md) explica las áreas, los estilos y cómo cargarla.

## 7. Bloques del panel

`blocks` en una pieza añade al panel de detalle otras maneras de explicarla. Todo el texto se escapa y los
colores y las URLs solo pasan si son válidos. Fuera de un diagrama, `GraphX.fx.renderBlocks(blocks)`.

![Los bloques del panel](img/demo-bloques.webp)

| Grupo | `type` | Para qué |
|---|---|---|
| Texto | `text` (`style`: `lead`, `muted`, `small`), `heading`, `divider`, `quote` | explicar con formato: **negrita**, *cursiva*, `código`, enlaces |
| Avisos | `callout` (`tone`: `info`, `warn`, `good`, `crit`), `badges` | lo que hay que saber antes de tocar |
| Datos | `kv`, `table` (celdas `{ v, tone }`), `stats` (con `change` y `spark`) | ficha técnica, estados, cifras con su variación |
| Gráficos | `chart` (`kind`: `line`, `area`, `bar`, `stack`), `spark`, `bars`, `progress`, `gauge`, `donut`, `kpi`, `bullet`, `dial`, `diverging`, `heatstrip` | tendencias, rankings, avance, repartos y actividad por día y hora |
| Paneles de datos | los 13 de [§3.1](#31-paneles-de-datos), con los mismos campos | series con umbrales, trazas, registros y tablas, con cursor y «Ver datos» |
| Procesos | `checklist`, `steps` (`done`, `active`, `todo`), `timeline` | runbooks, rollouts, cronologías |
| Código y medios | `code` (`lang`), `image` (`data:image/…` o `https://`) | comandos, configuración, consultas, capturas |

El panel resume además la **vecindad** de la pieza como un mini-grafo (entradas · pieza · salidas, cada una
navegable), con la lista completa plegada en una línea:

![La vecindad en el panel](img/fx-vecindad.webp)

## 8. Vistas y layouts

| Vista o layout | Se activa con | Para qué |
|---|---|---|
| Grafo jerárquico (ELK) | por defecto | arquitecturas, dependencias, procesos |
| Secuencia | `flows` (una pestaña por flujo) | una petición mensaje a mensaje, con «Reproducir» |
| `gantt` | `layout.mode` | tareas sobre un eje de fechas |
| `git` | `layout.mode` | ramas y commits en orden |
| `sankey` | `layout.mode` | flujos con su valor |
| `treemap` | `layout.mode` | jerarquías por tamaño |
| `timeline` · `journey` | `layout.mode` | periodos con eventos; tareas con su emoción |
| `grid` | `layout.mode` | rejillas (block-beta, la galería de piezas) |
| `dashboard` | `layout.mode` | tableros de paneles, con o sin conexiones |
| `tree` | `GraphX.tree.from…` | árboles de ficheros con su diff |
| Agent Flow | un JSON con `agentFlow` (otro visor, sin el motor de grafos) | mapas de agentes, delegaciones y procesos, en vivo o grabados ([agent-flow.md](agent-flow.md)) |

El conversor de Mermaid elige la vista sola.

| | |
|---|---|
| ![Secuencia](img/cat-secuencia.webp) | ![Gantt](img/cat-gantt.webp) |
| ![Sankey](img/cat-sankey.webp) | ![Treemap](img/cat-treemap.webp) |
| ![gitGraph](img/cat-git.webp) | |

## 9. Color y temas

- **Temas** completos (`theme: "nombre"`), en claro y oscuro: `editorial`, `milimetrado`, `atardecer`, `menta`, `pizarra`, `terminal`, `pop`, `metro`, `nordico`, `contraste`, `daltonismo` e `impresion`. Uno propio sale de dos a cuatro colores de marca (`theme: { brand: […] }`) y se cambian en vivo con `g.setTheme()` ([efectos, §5](efectos.md#5-temas)).
- **Fondos del lienzo**: puntos, liso, milimetrado, degradado, tiza, líneas de terminal y trama.
- **Cabeceras de grupo** (banda, sólida, filete), **conexiones** (del color de su origen o en degradado) y **etiquetas** (pastilla, caja o texto suelto), según el tema o por separado.
- **Color automático** por carril, grupo, tipo, equipo, nivel o pieza (`fx.autoColor`).
- **Señales** sobre piezas y conexiones: avance, latencia, reintentos, error, cola, antigüedad, protocolo, camino crítico y diferencia con lo anterior ([efectos, §1](efectos.md#señales)).
- **Tokens** de claro y oscuro (`theme`), heredados de la página si los define (`--ink`, `--bg`…).
- **Color por pieza**, carril, arista o mensaje (`color`, `fill`, `textColor`), como un color CSS o `{ light, dark }`.
- **Estados propios** (`statuses`) con su etiqueta, su color y, con `pulse: true`, un halo.
- **Paleta categórica** `--gx-p0…p7` (donuts, colores automáticos, equipos).
- **Escalas de calor**: `traffic` (verde → rojo, la de salud), `heat`, `cool`, `viridis`, `magma` o una lista propia.
- **Pieles** (`fx.skin`): `neon` y `blueprint` (oscuras, con su propio fondo) y `glass` (clara y oscura).
- **Tema de Mermaid**: `forest`, `neutral`, `dark` y las `themeVariables` de `base` se traducen a tokens.

![Los doce temas en claro](img/temas-claro.webp)

| neon | blueprint | glass |
|---|---|---|
| ![Piel neon](img/fx-piel-neon.webp) | ![Piel blueprint](img/fx-piel-blueprint.webp) | ![Piel glass](img/fx-piel-glass.webp) |
