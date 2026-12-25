# GraphX · referencia

> La referencia completa del JSON, la API y las herramientas. La presentación del proyecto está en el
> [README](../README.es.md) ([English](../README.md)).

**Un diagrama = un JSON.** GraphX lo convierte en una página interactiva y autocontenida (sin
servidor, sin CDN): layout automático jerárquico con [ELK](https://eclipse.dev/elk/), niveles de
profundidad que se abren en su sitio, conexiones que suben al contenedor visible cuando se pliega,
tooltips, panel de detalle, búsqueda, trazado de dependencias, secuencias animadas y un recorrido
guiado con modo presentación. Funciona igual como artifact de claude.ai, fichero local o bloque
dentro de otra página.

Versión **2.0.0** · nació para revisar PRs, pero el motor no sabe
nada de PRs: todo lo que es de código es opcional. Desde la 1.6 también lee **Mermaid** (§7),
desde la 1.7 dibuja sus formas y tiene componentes de **React** (§7.1), y desde la 1.8 tiene un
módulo de **efectos** con datos en vivo: partículas por caudal, mapa de calor, gráficos como piezas,
ondas, pieles y más, todo configurable con `fx` (§8). La 1.9 añade línea de tiempo desde TSV/CSV, radio
de impacto, equipos, bloques ricos en el panel y formas de Mermaid con los mismos datos (§8.1–8.5).

```
graphx.js           el motor (≈1 500 líneas, sin dependencias salvo ELK)
graphx.css          estilos; todo sale de tokens CSS, tema claro y oscuro
vendor/elk.bundled.js  el layout (ELK 0.12, original); vendor/graphx-elk.js, su envoltorio perezoso
graphx-build.mjs    valida el JSON (o un .mmd/.md de Mermaid), lo enriquece (opcional, con git) y emite la página
graphx-mermaid.js   conversor de Mermaid → JSON de GraphX, sin depender de Mermaid (§7)
graphx-shapes.js    las formas (rombos, tablas, barras de gantt, KPI, gauge, donut…) como funciones puras (§7.1)
graphx-fx.js        los efectos y los datos en vivo (§8): opcional, sin él todo funciona igual
graphx-icons.js     569 iconos por áreas de conocimiento: opcional, el ensamblador incrusta solo los usados (§4.1)
graphx-themes.js    los temas (§4): opcional, sin él `theme` solo admite tokens
graphx-packs.js     los packs de dominio (§2.1), con sus vocabularios en packs/*.json: el ensamblador incrusta solo los tipos usados
graphx-systems.js   el análisis de sistemas (§8.2.2): opcional, sobre los bucles de graphx-fx.js
react/              componentes de React sobre las mismas formas (§7.1)
dist/               versión compacta — ver §1.1 (se regenera con tools/build-dist.mjs)
docs/               catálogo de assets, efectos clasificados, la página de demostración y los ejemplos, con capturas
examples/           pr-review-stack-202.json (73 piezas, 4 niveles)
                    onboarding-proceso.json  (un proceso de RR. HH., vertical y con colores)
                    warehouses-pr-radar.json (seguimiento de PRs entre repos; se genera desde datos)
                    mermaid/*.mmd            (un ejemplo por cada tipo de Mermaid admitido; shapes.mmd, todas las formas)
                    gallery/                 (la galería: Mermaid frente a GraphX y el catálogo de formas en React)
                    fx/                      (los efectos: software, postmortem, pipeline de datos, Kubernetes, CI/CD en
                                              Mermaid, almacén, galería y la página de demostración; ver docs/ejemplos.md)
                    packs/                   (uno por pack de dominio) · systems/ (bucles, trampas y dónde intervenir)
tools/              verify.mjs (jsdom) · verify-mermaid.mjs · verify-shapes.mjs · verify-tree.mjs · verify-fx.mjs · snap-depth.mjs + snapshot-svg.mjs (rasterizar para mirar)
                    timeline.mjs (una tabla TSV/CSV → línea de tiempo) · capture-docs.mjs (capturas de docs/)
                    sources.mjs (la lista de módulos) · build-dist.mjs (compacta) · verify-dist.mjs (paridad y topes de
                    peso) · bench-browser.mjs (medidas en un navegador) · release.mjs (los distribuibles de una versión)
types/              los tipos de cada módulo ESM
```

---

## 1 · Empezar en un minuto

```bash
cd <carpeta de graphx>        # en la skill: assets/graphx
node graphx-build.mjs examples/onboarding-proceso.json --out /tmp/onboarding.html
open /tmp/onboarding.html
```

El ensamblador valida antes de emitir: ids duplicados, padres o extremos inexistentes, ciclos,
pasos que apuntan a piezas que no existen, colores no válidos, enlaces que no son `http(s)`… Un
error aborta; un aviso (piezas sin `summary`, pasos sin foco, demasiadas aristas animadas) no.

| Opción | Qué hace |
|---|---|
| `--out x.html` | página autocontenida (por defecto, junto al JSON) |
| `--title "…"` | `<title>` de la página (si no, el `title` del JSON) |
| `--height 720` | alto del lienzo en px |
| `--check` | solo valida |
| `--strict` | los avisos también fallan |
| `--fragment` | solo el bloque `[data-gx]`, para incrustarlo en una página que ya carga el motor |
| `--json-out f` | guarda el JSON enriquecido (con Mermaid, el JSON convertido) |
| `--block N` | con un `.md`, qué bloque ` ```mermaid ` convertir (el primero por defecto) |
| `--lang es \| en` | con Mermaid, idioma de los textos que genera el conversor |
| `--mode full \| lite \| bundle \| dev` | `full` (defecto): solo los módulos que usa este diagrama, minificados y sin red · `lite`: igual, con ELK desde jsDelivr si hace falta (≈424 KB la página) · `bundle`: el bundle completo · `dev`: fuentes sin minificar |
| `--with mermaid,tree` | añade módulos que el diagrama no necesita, para llamar a su API desde la página |
| `--compress` | estilos, datos y código en gzip dentro de la página (§1.1) |
| `--git <repo> --base <ref> [--head <ref>]` | rellena `additions`/`deletions` de cada fichero con `git diff --numstat` y, con `links.repo` + `links.pr`, el enlace a su diff |

Para publicarlo en claude.ai: la tool `Artifact` con el `.html` generado (mismo fichero = misma URL).

Un JSON con un objeto `agentFlow` en la raíz no es un grafo: es un mapa de agentes y el ensamblador lo valida y lo
emite con su propio visor, sin ELK ni este motor ([agent-flow.md](agent-flow.md)). La entrada también puede ser
Mermaid (§7) o PlantUML (§7.5).

### 1.1 · Versión compacta para artifacts y otras webs

`npm run dist` genera (tamaños en KB de 1 024 bytes):

| Fichero | Peso (gzip) | Uso |
|---|---|---|
| `dist/graphx.bundle.min.js` | 2 040 (656) | **un solo `<script>`**: ELK, motor, módulos y estilos (se inyectan solos); monta todos los `[data-gx]` al cargar. Funciona sin red. |
| `dist/graphx.lite.min.js` | 798 (284) | lo mismo **sin ELK**: lo carga de jsDelivr la primera vez (admitido por la CSP de los artifacts de claude.ai). Cambia el origen con `GraphX.elkURL = '…'` antes de cargar. |
| `dist/graphx.core.min.js` | 412 (141) | motor, formas y layouts propios, sin efectos, conversores ni árboles; ELK como en `lite` |
| `dist/graphx.min.js` + `dist/graphx.min.css` | 200 (75) + 92 (18) | el motor suelto, si la página ya trae lo demás |
| `dist/graphx-<módulo>.min.js` | icons 403 (147) · fx 124 (42) · panels 83 (34) · mermaid 77 (29) · shapes 66 (26) · plantuml 58 (21) · layouts 54 (22) · themes 35 (14) · visuals 18 (7) · tree 11 (5) · systems 18 (8) · packs 32 (11) | cada módulo; se engancha a `window.GraphX` |
| `dist/graphx-elk.min.js` | 1 242 (372) | ELK suelto. Define `window.ELK` y no evalúa nada hasta que un diagrama lo pide |
| `dist/esm/*.mjs` | los mismos | un módulo ES por capacidad: `graphx/core`, `/shapes`, `/layouts`, `/panels`, `/tree`, `/fx`, `/mermaid`, `/plantuml`, `/themes`, `/icons`, `/visuals`, `/packs`, `/systems`, `/elk` |
| `dist/manifest.json` | | versión, huella de las fuentes, módulos de cada bundle y tamaño, gzip y sha256 de cada fichero |

Con cualquiera de los bundles, una página solo necesita:

```html
<script src="graphx.lite.min.js"></script>   <!-- o incrustado en <script>…</script> -->
<div data-gx data-height="640"><script type="application/json" class="gx-spec">{ …el JSON… }</script></div>
```

**La página que genera `graphx-build.mjs`** lleva solo lo que su diagrama necesita: ELK si `layout.mode` no es un layout propio, los
efectos si `fx` enciende alguno, y ni conversores ni árboles, porque el JSON ya viene hecho. Cambiar la orientación, filtrar,
seleccionar o explorar la estructura no necesitan nada más. Con `fx` apagado en el JSON, activarlo más tarde desde un script
de la página pide `--with fx`.

| Página | `full` | `--compress` | bundle completo |
|---|---|---|---|
| onboarding (ELK y efectos) | 1 668 (516) | 691 (520) | 1 812 (567) |
| gantt, secuencia o rejilla | 424 (142) | 194 (145) | 1 809 (565) |

`--compress` no es el modo por defecto. Con el código en el disco o detrás de un servidor con gzip, el tiempo hasta el diagrama listo es el
mismo (±10 ms con la CPU a un cuarto de velocidad); gana en tamaño del fichero y en primer pintado, y pierde en que la página
no se puede leer ni comparar con un diff, y en que `el._gx` tarda en existir. Descomprime con `DecompressionStream` y, si el navegador no la
tiene, con un inflate propio. No hace peticiones: vale en `file://`, en un iframe con `sandbox="allow-scripts"` y con una CSP
que admita scripts en línea. Un servicio que rechace páginas con ficheros comprimidos dentro puede rechazarla: para publicar, usa la normal.

**ELK.** `dist/` lleva elkjs 0.12.0 (EPL-2.0) modificado: `tools/elk-slim.mjs` quita las clases que solo alcanzan los algoritmos
que GraphX no usa (force, stress, mrtree, radial, disco, rectpacking…) y conserva `layered`. Son 191 KB menos (60 KB con gzip). Lo que
queda es `layered` y su base (EMF, colecciones de GWT), que no se puede separar sin riesgo. `verify:dist` lo compara con el
original en grafos al azar. Si tu página pide a ELK otro algoritmo, carga `vendor/elk.bundled.js` antes que GraphX.
Un diagrama de 200 piezas y relaciones o más se coloca en un worker creado desde un `blob:`, para que la página siga
respondiendo; si no se puede crear, se calcula en la página. Antes de montar, `GraphX.elkWorker = true` lo usa siempre y `false`,
nunca. Con `worker-src 'none'` en la CSP conviene `false`: evita el aviso en la consola.

**Compilar.** `npm install` y `npm run dist` (un segundo, sin red). La lista de módulos está en `tools/sources.mjs`: un módulo nuevo es una
línea en `MODULES`, y con ella entra en los bundles, en `dist/`, en las páginas y en el kit. `node tools/build-dist.mjs --profile
docs=shapes,layouts,core,elk` crea además `dist/graphx.docs.min.js` con esos módulos; `--sourcemap` añade los mapas y `--out` cambia la
carpeta. El ensamblador usa `dist/` solo si la huella de las fuentes coincide; si no, compila al vuelo.

**Comprobar y medir.** `npm run verify:dist` falla si un fichero o una página supera su tope de `tools/budgets.json`, si un módulo
ESM no exporta lo que declara o si una página a medida no dibuja lo mismo que el bundle completo. `npm run bench -- --json
antes.json` mide en Chromium la carga, el montaje, desplegar, orientar, la cámara y la memoria con 100, 300 y 1 000 piezas y con los
ejemplos grandes; `--compare antes.json` enseña las diferencias. Los dos usan `PLAYWRIGHT` y `CHROMIUM`, como
`tools/audit-visual.mjs`.

**Incrustarlo en otra página** que ya incluya `vendor/elk.bundled.js`, `graphx.js` y `graphx.css`:

```html
<div data-gx data-height="640"><script type="application/json" class="gx-spec">{ …el JSON… }</script></div>
<script>GraphX.mountAll(document)</script>
```

o, desde JS: `const g = GraphX.mount(elemento, spec, { height: 640, lang: 'es', minimap: false, fx: 'vivid' })`
(`minimap: false` o `data-minimap="false"` abre con el minimapa oculto; `fx` o `data-fx` configura los
efectos, §8; los dos mandan sobre el JSON). La instancia expone `ready`, `expandTo(n)`, `reveal(id)`,
`select(id)`, `goStep(i)`, `startTour(id, paso)`, `setEasy(bool)`, `showView('flow:<id>')`, `setPresent(bool)`, `setExplore(bool)`,
`setDirection('right'|'down')`, `setMinimap(bool)`, `setData(cambios)`, `playFlow()`, `stopFlow()`, `timeline`,
`blast(id)`, `clearBlast()`, `filterOwners(ids)`, `colorOwners(bool)`, `showHelp(bool)`, `refreshTools()` y `destroy()`.

`safeArea()` devuelve `{ w, h, spots }`: el tamaño del lienzo y los rectángulos que tapan los elementos flotantes
(§3.1).

**Eventos.** La página que aloja el diagrama se entera de lo que pasa en él: `gx:select` (`{ id }`, o `null` al
quitar la selección), `gx:edge` (`{ id, from, to, edges }`), `gx:open` (`{ id }`: doble clic o Intro) y `gx:message`
(`{ id, flow }`: un mensaje de una secuencia). Burbujean desde el elemento del diagrama
(`el.addEventListener('gx:open', e => abrir(e.detail.id))`) y también llegan a `mount(el, spec, { on(nombre, detalle) {} })`.
Sirven para enlazar vistas: abrir otro diagrama al entrar en una pieza, o guardar la selección en la URL.

---

## 2 · El JSON, de menos a más

**Mínimo** — piezas y conexiones. Todo lo demás es opcional:

```json
{
  "title": "Mi sistema",
  "nodes": [
    { "id": "web", "label": "Web", "kind": "ui", "summary": "La aplicación que usa el cliente." },
    { "id": "api", "label": "API", "kind": "service", "summary": "Recibe las peticiones de la web." },
    { "id": "db",  "label": "Base de datos", "kind": "datastore", "summary": "Guarda los pedidos." }
  ],
  "edges": [
    { "id": "e1", "from": "web", "to": "api", "kind": "http", "label": "POST /pedidos" },
    { "id": "e2", "from": "api", "to": "db", "kind": "data", "label": "INSERT" }
  ]
}
```

**Carriles** (`lanes`): fronteras reales — un equipo, un sistema, un runtime. Una pieza raíz dice
`"lane": "<id>"` y sus hijos lo heredan. Con dos o más carriles aparecen los **marcos de fondo**.

**Jerarquía** (`parent`): define los niveles. Nombra cada nivel en `levels` para el selector:

```json
"levels": [ { "depth": 0, "label": "Área" }, { "depth": 1, "label": "Etapa" }, { "depth": 2, "label": "Tarea" } ],
"nodes": [
  { "id": "alta", "lane": "rrhh", "label": "Alta administrativa", "kind": "service", "summary": "…" },
  { "id": "ficha", "parent": "alta", "label": "Crear la ficha", "kind": "function", "summary": "…" }
]
```

> **La regla que da el poder al motor: escribe las conexiones en el nivel más profundo.** Al
> plegar, cada una sube al contenedor visible más cercano y las que coinciden se agrupan (`×N`),
> con la lista en el tooltip. Un solo juego de aristas sirve para todos los niveles.

### Referencia de campos

| Dónde | Campo | Valores / notas |
|---|---|---|
| raíz | `lang` | `es` · `en` |
| | `direction` | `right` (columnas, cabecera arriba) · `down` (franjas, cabecera lateral) |
| | `initialDepth` | nivel al abrir; por defecto 1 |
| | `initialView` | `"flow:<id>"` — abre en ese flujo en vez de en el grafo |
| | `graphTab` | `false` — solo secuencia: sin vista de grafo; las piezas son solo participantes y pulsarlas ilumina sus mensajes |
| | `layout` | `{ "lanes": "strict" \| "flow", "frames": true \| false, "cycles": "dfs" \| "order", "backEdges": "route", "cards": "fit", "trunks": false, "adapt": false, "orient": "auto", "fit": "all" }` — orden de carriles fijo o libre; marcos de fondo (con marcos, las piezas de un carril abierto se colocan sueltas y el carril se dibuja alrededor: las aristas lo cruzan sin quiebros); cómo se rompen los ciclos (`dfs` u `order`: el motor recorre en profundidad desde lo escrito primero y solo vuelven atrás las aristas de retorno, como en dagre/Mermaid); `route`: ELK traza también las aristas que vuelven atrás (esquivan piezas) en vez de arcos. Por defecto todas las tarjetas miden lo que la más ancha del diagrama (`cards: "fit"`: cada una a su texto), las aristas con el mismo destino, tipo y etiqueta llegan juntas por un tronco con una sola etiqueta (`trunks: false` las separa) y lo que solo tiene aristas de salida empieza en la primera columna. `adapt`, `orient` y `fit` deciden cómo se ajusta al lienzo (§3.1) |
| | `collapsed` | ids que arrancan plegados aunque su nivel diga lo contrario |
| | `hints` | `false` — sin la explicación de la primera visita |
| | `minimap` | `false` — abre con el minimapa oculto (se abre desde el borde o con la tecla `m`) |
| | `themePicker` | `false` — quita «Aspecto» del menú «Vista». Solo sale en las páginas que llevan el módulo de temas |
| | `fx` | efectos: un preset (`"vivid"`, `"neon"`…), un objeto o `false` — ver §8 |
| | `statuses` | estados propios `{ "<clave>": { "label", "color" } }` — ver §4.1 |
| | `legend` | `{ "edges": [{ "label", "style", "color", "rel", "head", "tail", "line" }], "kinds": { "<kind>": "etiqueta" }, "delta": false }` — ver §4.1 |
| | `pack` | el vocabulario de un dominio: `software process systems business concept tree`, un `.json` propio o un objeto con `extends` — ver §2.1 |
| | `loops` · `aggregates` · `systems` | bucles con nombre y meta (§8.2.1), acumulados y análisis de sistemas (§8.2.2) |
| | `icons` | iconos propios `{ "<kind>": "<path 16×16>" }` o `{ "path", "fill": true }` — ver §4.1 |
| | `theme` | colores del tema — ver §4 |
| | `links` | `repo`, `sha`, `pr`, `jira` (base), `related[]` — ver §5 |
| carril | `id` `label` `subtitle` `color` `links` | |
| pieza | `id` `label` `summary` | `summary` es lo que se lee al pasar y en el panel: escríbelo siempre |
| | `kind` | `service app module function method class file route job queue datastore cache external ui config test package other`, desde la 1.9 `user mobile cloud lock key shield card cart search mail bell cpu bug branch chart gauge` y, para UML, `component interface state usecase artifact node enum actor` (solo cambia el icono) |
| | `stereotype` | el estereotipo de UML: `"interface"` o `["entity", "root"]` → «entity, root» encima del nombre (clases, formas de flujo y de UML) o al principio del subtítulo (tarjetas y cabeceras de contenedor). Sin comillas angulares: las pone el motor |
| | `delta` | `added modified removed unchanged` — si no es un diff, déjalo sin poner |
| | `parent` · `lane` · `subtitle` · `tags` | `tags` entran en la búsqueda |
| | `status` | una clave de `statuses`: etiqueta en el tooltip y el panel, color de la pieza si no trae `color` |
| | `details_html` | HTML extra en el panel |
| | `notes` | `[{ "tone": "warn" \| "info" \| "good", "text": "…" }]` — un punto en la tarjeta |
| | `metrics` | `[{ "label": "TTL", "value": "900 s" }]` — cifras en el panel |
| | `files` | `[{ "path", "lines", "additions", "deletions", "url", "diff_url" }]` |
| | `color` · `links` | §4 · §5 |
| | `shape` | una forma de §7.1 en vez de la tarjeta (`decision`, `table`, `bar`…) |
| | `rows` · `span` · `score` · `value` · `badge` · `avatar` · `head` | los datos que usa su forma (§7.1) |
| | `maxRows` | en una tabla o una clase: cuántas filas se dibujan antes del «+N» (14 por defecto) |
| | `frame` | en un contenedor: `dashed` · `dotted` — marco discontinuo (fronteras de C4, grupos de arquitectura) · `package` — la pestaña de un paquete de UML · `node` — el canto de un nodo de despliegue · `rounded` — esquinas muy redondeadas (un estado compuesto) |
| | `sources` · `confidence` | de dónde sale (una lista de textos o `{ quote, ref }`) y cuánto te fías, de 0 a 1; se ven en el panel. También en las aristas |
| | `category` | qué clase de cosa es si no encaja en un tipo del pack (§2.1). También en las aristas |
| | `leverage` · `buffer` · `purpose` · `statedPurpose` · `observedPurpose` | análisis de sistemas (§8.2.2) |
| | `heat` · `spark` · `unit` · `progress` · `alert` | datos que dibujan los efectos (§8): un valor para el mapa de calor, una serie, su unidad, el avance (0–1) y una alerta (`crit` `warn` `info` `ok`) |
| | `change` · `good` · `min` · `max` · `target` · `thresholds` · `decimals` · `parts` | datos de `kpi`, `gauge`, `donut`, `bullet`, `dial` y `diverging` (§7.1) |
| | `fill` · `textColor` | relleno y color de texto propios (como `color`, un color o `{ light, dark }`); el de un `classDef` de Mermaid |
| arista | `id` `from` `to` | |
| | `kind` | `call http rpc event queue data dependency render async other` (`event`/`queue`/`async` van discontinuas) |
| | `label` `summary` `data` `trigger` | qué viaja y qué lo dispara aparecen en el tooltip y el panel |
| | `animated` | flecha que fluye — solo las que cuentan la historia |
| | `emphasis` | `hero` (una o dos, como mucho) · `normal` · `muted` |
| | `delta` `color` `links` | |
| | `rel` | una relación de UML, que pone las puntas y el trazo (§7.4): `generalization realization association navigable aggregation composition dependency usage include extend import provides requires containment` |
| | `line` | el trazo: `solid` · `dashed` · `dotted` (por defecto, el de su `kind` o el de su `rel`). `style` es otro nombre para lo mismo |
| | `polarity` · `delay` | signo y retraso de una relación causal (§8.2.1) |
| | `stereotype` | «include», «use», «HTTPS»… delante de la etiqueta |
| | `head` · `tail` | la punta de cada extremo: `arrow` (defecto en `head`), `none`, `triangle`, `diamond`, `odiamond`, `circle`, `cross`, `open`, `lollipop`, `socket`, `contain`, `square`, `one`, `zero-one`, `one-many`, `zero-many`, `many`, `half-top`, `half-bottom` |
| | `headLabel` · `tailLabel` | texto junto a cada extremo (cardinalidades: `1`, `0..*`) |
| | `weight` | un número: el grosor de la arista crece con él (sankey) |
| | `width` | el grosor de la línea en px (0,5–12), sin el aspecto de caudal de `weight`: cuánto pesa una relación |
| | `curve` | `true`: una curva suave en vez de la ruta ortogonal (las ramas de un mindmap) |
| | `rate` · `speed` | el caudal (partículas más densas y rápidas, §8) y la velocidad de la animación: `fast`, `slow` o un factor |
| flujo | `id` `title` `summary` `participants[]` `messages[]` | una secuencia, en su propia pestaña con «Reproducir» |
| mensaje | `id` `from` `to` `label` `kind` | `sync async return self` (`self` exige `from === to`) · `phase`: una banda con `label` que agrupa lo que sigue, sin `from`/`to` ni número |
| | `head` · `tail` · `activate` · `deactivate` | punta (`line` sin punta, `open`, `cross`, `half-top`, `half-bottom`: media punta), doble sentido, y el participante que se activa o se desactiva |
| | `found` · `lost` · `side` | un mensaje encontrado (`from: null, found: true`) llega desde un punto junto a la línea de vida; uno perdido (`to: null, lost: true`) acaba en un punto. `side`: `left` · `right` (por defecto, el encontrado viene de la izquierda y el perdido sale a la derecha) |
| fila de secuencia | `kind`: `block` `else` `end` | un marco (`block`: `block` = `loop`/`alt`/`par`…, `title`, `label`) partido por `else` y cerrado por `end` |
| | `kind`: `note` | `over: [ids]`, `side`: `over` · `left` · `right`, `label` — una nota como caja |
| | `kind`: `activate` · `deactivate` | `node` — abre o cierra una barra de activación |
| | `kind`: `create` · `destroy` | `node` — la cabecera nace en esa fila; la línea de vida acaba, con un aspa, en el siguiente mensaje |
| | `summary` `data` | salen en el tooltip del mensaje |
| | `note` `repeat` `animated` `color` | |
| recorrido | `tour.title` `tour.question` `tour.summary` `tour.steps[]` | uno solo |
| recorridos | `tours[]`: `id` `title` `question` `summary` `steps[]` | varios, para elegir por su pregunta (§3.2). Con `tour` y `tours`, manda `tours` |
| | `filter` | solo en `tours`: el `label` (o el índice) de un filtro de `filters`; `false`, el mapa entero; sin él, el más pequeño que cubra lo que señalan los pasos |
| | `simple` | `{ "question": "…" }`: la pregunta en la versión fácil |
| paso | `title` `body` `body_html` | di **qué pasa, qué viaja y qué lo dispara** |
| | `simple` | `{ "title", "body", "body_html" }`: el mismo paso sin tecnicismos, con el botón «Fácil» |
| | `focus` | `{ "nodes": [], "edges": [] }` o `{ "messages": [] }` con `view` de flujo |
| | `view` `depth` `expand` `collapse` `select` | todo opcional: el motor abre solo lo necesario para ver el foco |

### 2.1 · Packs de dominio

Un pack es el vocabulario de un dominio: qué tipos de pieza y de conexión hay, cómo se llaman, qué icono y qué trazo
llevan y hacia dónde se propaga un fallo. También trae las reglas que un mapa de ese dominio tiene que cumplir.
`pack` en la raíz lo elige; sin él rige el vocabulario de siempre y no se aplica ninguna regla.

| `pack` | Para | Piezas | Conexiones |
|---|---|---|---|
| `software` | arquitectura, dependencias, PRs | las de siempre | las de siempre |
| `process` | quién hace qué y en qué orden | `stage step decision event wait touchpoint artifact tool role` | `next handoff triggers produces uses`, y RACI: `responsible accountable consulted informed` |
| `systems` | existencias, flujos y bucles (§8.2.2) | `stock flow variable cloud goal paradigm rule actor` | `inflow` (+) `outflow` (−) `pipe` `link` (+) `targets` (+) |
| `business` | a quién sirve un negocio y qué lo mueve | `segment offer channel capability partner competitor metric rate lever goal cost revenue` | `offers reaches enables pays gives competes`, y con signo `drives` (+) `fills` (+) `drains` (−) `targets` (+) |
| `concept` | mapas conceptuales y argumentos | `concept claim evidence question example` | `relates is-a part-of causes supports attacks example-of` |
| `tree` | árbol de oportunidades, OKR, mapa de impacto | `outcome opportunity solution experiment objective key-result initiative goal actor impact deliverable` | `supports blocks` |

El tipo se ve con su nombre, en el idioma del diagrama, en la tarjeta, el tooltip, el panel y la leyenda. El signo de
una conexión sale de su tipo y `polarity` lo cambia (`null` lo quita). Lo que no encaja en ningún tipo lleva por
`kind` una categoría (`actor unit resource activity artifact concept event state`) o `unmapped` con `category`.

Para añadir tipos propios se parte de un pack con `extends`. Los tipos se mezclan por nombre y las reglas se suman:

```json
{ "pack": { "extends": "software",
    "nodeKinds": { "sensor": { "category": "resource", "icon": "gauge", "label": { "es": "sensor", "en": "sensor" } } },
    "edgeKinds": { "measures": { "style": "dotted", "blast": "forward", "label": { "es": "mide", "en": "measures" }, "from": ["sensor"] } } } }
```

| Campo del pack | Qué es |
|---|---|
| `nodeKinds.<tipo>` | `category` (obligatoria), `label`, `icon` (del motor, de la biblioteca o de `icons`), `describe` (qué cuenta como tal; sale al pasar por el tipo en el panel), `role` (qué papel tiene en un mapa de sistemas) |
| `edgeKinds.<tipo>` | `label`, `style` (`solid dashed dotted`), `blast` (`back`, hacia quien depende; `forward`, hacia quien recibe; `both`), `polarity`, `delay`, `info`, `from` y `to` (tipos o categorías que une), `requireLabel` |
| `icons` | dibujos propios, paths de 16×16 |
| `nesting` | `{ "<tipo>": [tipos o categorías que admite dentro] }` |
| `cardinality` | `[{ "edge", "side": "to" \| "from", "kinds", "min", "max" }]`: un solo `accountable` por paso, por ejemplo |
| `trace` | `[{ "from", "to", "via" }]`: cada pieza de `from` tiene que llevar a una de `to`, por sus conexiones (solo las de `via`, si está) o por sus padres |
| `bannedLabels` | etiquetas demasiado genéricas para aceptarlas |
| `requireSources` | `true`: todo lleva `sources` |
| `budget` | `{ "view": n }`: cuántas piezas caben en la vista inicial y en cada filtro |

`pack` también admite la ruta de un `.json` propio, relativa al diagrama. Un pack mal escrito es un error y nombra el
campo; un mapa que incumple una regla, un aviso que empieza por la pieza o la conexión.

**Sin el ensamblador.** `graphx-build.mjs` resuelve el pack y mete en la página solo los tipos que usa el diagrama. En una
página que monta por su cuenta hay dos formas: cargar `graphx-packs.min.js` después de GraphX (o `import 'graphx/packs'`),
que trae los seis y admite nombre y `extends`, o pasar en `pack` el objeto ya resuelto, que no necesita el módulo
(`GraphX.packs.resolve('process')`). Si solo llega el nombre y el módulo no está, el diagrama se dibuja sin pack y lo dice
en la consola. `GraphX.packs.define({ name, … })` registra uno propio y `GraphX.packs.check(spec, pack)` pasa las reglas.

Ejemplos: `examples/packs/` (en inglés, `examples/en/packs/`). Para pasar de un texto a un mapa, `skills/graphx/references/paquetes.md`.

---

## 3 · Lo que hace el motor por ti

Los controles, los atajos y el modo estrecho se explican en [interfaz.md](interfaz.md).

- **Layout** jerárquico con ELK: carriles en orden, contenedores anidados, aristas ortogonales;
  las que van hacia atrás salen como arcos para no abrir canales vacíos.
- **Niveles**: selector de profundidad, «Expandir todo» y «Plegar todo» en el menú «Vista», `+N` en la tarjeta o `−` en la cabecera para abrir o plegar en su sitio.
- **Doble clic** en una pieza: la selecciona, abre su panel y la centra y acerca en el hueco que deja el panel.
- **Tooltip** al pasar (resumen, estado, entradas y salidas) con la vecindad iluminada.
- **Panel** al pulsar: migas de pan, acciones (Centrar · Depende de · Dependientes),
  enlaces como chips con el estado en color, ficheros, notas, métricas, los pasos del recorrido que
  la explican como números (título en el tooltip), y la vecindad como un mini-grafo (entradas · pieza ·
  salidas, cada una navegable) con la lista completa plegada en una línea.
  La rueda sobre el panel desplaza el panel, no el lienzo.
- **Tarjetas** estrechas: un título largo se reparte en hasta cuatro líneas antes que ensanchar la caja o recortarse, y
  llevan el icono de cada tipo de enlace que hay en su detalle (GitHub, Jira, Notion, Claude…).
- **Búsqueda** (tecla `/`), sin tildes; **trazado** de «de qué depende» / «qué depende de esto».
- **Marcos** por carril con cabecera que queda fija al borde al acercarse; la orientación se cambia en «Vista».
- **Minimapa** plegable con la chincheta o la tecla `m`. No sale si el diagrama se ve entero, y se recoge en su pestaña si al abrir taparía piezas; `minimap: true` lo deja siempre. Se abre con un toque y admite arrastre y flechas al recibir el foco. `minimap: false` lo abre plegado.
- **Leyenda**, «Solo cambios» (solo si el JSON trae algún `delta`), zoom con ⌘/Ctrl + rueda o con los botones del lienzo, y arrastre.
- **Secuencias** por flujo con reproducción animada.
- **Presentación**: pantalla completa, `← → espacio`, `Esc`. El recorrido también funciona en línea.
  **Salir** (o `Esc`) termina el recorrido y devuelve el diagrama al estado con el que se abrió; con `tours`, a la vista
  que había antes de empezar.
- **Móvil**: un dedo de arriba abajo desplaza la página y de lado mueve el diagrama; dos dedos lo mueven y amplían.
  **Ampliar** lo pone a pantalla completa. Botones de 44 px.
- **Se adapta al lienzo** (§3.1): cada diagrama abre a un tamaño que se lee.
- **Tema claro/oscuro** en los tres estados (marcado claro, marcado oscuro, sin marcar); hereda
  los tokens de la página anfitriona si los define (`--ink`, `--muted`, `--hairline`, `--accent-ink`…).

### 3.1 · Ajuste al lienzo

Un diagrama abre con el texto a tamaño de lectura (unos 11 px, 12 en un móvil), sin piezas tapadas:

- **Si cabe, se ve entero.** Antes de encoger el texto, el motor prueba a apretar las separaciones, a partir una cadena
  larga en filas, a poner los carriles en columnas de una tarjeta y, si el autor no fijó la dirección, a girarlo. Se
  queda con lo primero que se lee.
- **Si no cabe, abre por el principio** a tamaño de lectura. En cada borde por el que sigue, una pastilla dice cuántas
  piezas quedan («7 más →») y lleva hasta ellas. ◎ alterna entre ese encuadre y el diagrama entero.
- **En un lienzo de menos de 560 px**, el diagrama pasa a una columna que sigue el flujo y el lienzo crece con ella: se
  recorre con la página. Lo mismo hacen gantt, git, timeline, journey, sankey, treemap, las rejillas y los ejes.
- **Una secuencia** ajusta sus columnas al ancho y parte los mensajes en líneas. Al bajar, los participantes se quedan arriba.
- **Al cambiar el tamaño** (girar el móvil, pantalla completa) se repite el encuadre; si alguien había movido el diagrama,
  se conserva la pieza que estaba mirando. Al abrir el panel, el lienzo se corre lo justo para que no la tape.

| Campo | Efecto |
|---|---|
| `direction` | la dirección que se respeta en un lienzo ancho; en un móvil también pasa a una columna |
| `layout.adapt: false` | el dibujo sale igual en cualquier tamaño |
| `layout.orient: "auto"` | el motor elige la dirección que mejor encaja, aunque haya `direction`. Lo ponen los conversores de Mermaid y PlantUML en los tipos sin dirección propia (clases, estados, ER, C4, requisitos…) |
| `layout.fit: "all"` | abre siempre entero, aunque el texto quede pequeño |
| `layout.stackBelow` | en una rejilla, el ancho por debajo del cual se apila (sin él, 560 px) |

El botón de orientación y `setDirection()` mandan sobre todo lo anterior. Con `height` al montar, el lienzo no crece.

**Elementos flotantes.** El encuadre descuenta el panel, la leyenda, el minimapa, la clave de calor, el recorrido y los controles de
la secuencia. Uno nuevo cuenta en cuanto lleva `data-gx-float` dentro del elemento del diagrama; con `data-gx-float="ignore"`, no.

---

### 3.2 · Varios recorridos

Un mapa grande contesta más de una pregunta. Con `tours`, la caja enseña la lista de preguntas; al elegir una empieza su
recorrido, y desde la pregunta (o con `T`) se cambia a otro sin salir.

```json
"filters": [{ "label": "Envíos", "nodes": ["reservas", "rutas", "furgoneta"] }],
"tours": [
  { "id": "partes", "title": "El mapa", "question": "¿Qué partes hay?", "filter": false, "steps": [ … ] },
  { "id": "viaje", "title": "El viaje de un libro", "question": "¿Qué pasa cuando reservo un libro?",
    "simple": { "question": "¿Cómo llega el libro hasta mí?" },
    "steps": [
      { "title": "La reserva entra en la cola", "body": "…", "focus": { "nodes": ["reservas"] },
        "simple": { "title": "Pides la vez", "body": "Es como coger número en la panadería." } }
    ] }
]
```

- **Filtro.** Cada recorrido se ve dentro de uno de los `filters`: el que nombra o, si no nombra ninguno, el más pequeño
  que cubre todas las piezas y aristas de sus pasos. Si ninguno las cubre, el mapa entero. Un paso que señale algo de
  fuera lo enseña igualmente. Al salir vuelven el filtro, la búsqueda, los niveles y la pestaña que había.
- **Versión fácil.** El botón «Fácil» (*ELI5* en inglés) solo sale si el recorrido trae `simple`. La elección se guarda en
  el navegador; lo que no lo trae se lee como siempre.
- **El activo manda**: `goStep`, las flechas, la presentación y los pasos de la ficha de una pieza son los suyos.
  `startTour(id | índice, paso)` empieza uno o cambia a él, y `setEasy(bool)` pone la versión fácil.
- **Avisos** de `graphx-build.mjs`: `tour` y `tours` a la vez, un recorrido sin título o sin pasos, pasos sin `simple`
  cuando otros lo llevan y `simple` sin pregunta. Son errores un `id` repetido, un `filter` que no está en `filters` y un
  paso que señala algo que no existe.

Cómo escribirlos, en la [guía de recorridos](../skills/graphx/references/recorridos.md). Un ejemplo completo:
[`examples/biblioteca.json`](../examples/biblioteca.json).

## 4 · Colores (todo opcional)

**Tema con nombre** — el aspecto entero, en claro y oscuro: `"theme": "menta"`. O un objeto: `name` o `brand` (de dos
a cuatro colores) con `base`, y encima `mode`, `font`, `radius`, `stroke`, `edgeWidth`, `tint`, `canvas`, `head`, `edges`,
`labels`, `colors: "keep"`, `light` y `dark`. Lista, capturas y API en [efectos, §5](efectos.md#5-temas). `graphx-build.mjs
--theme <nombre>` lo pone al generar la página; en Mermaid, `theme: atardecer` en el frontmatter; en React, la prop `theme`.

**Tema global** — sobreescribe tokens por modo:

```json
"theme": {
  "light": { "accent": "#0b6e8c", "add": "#1a7f37" },
  "dark":  { "accent": "#4fb3d1" }
}
```

o `"theme": { "accent": "#0b6e8c" }` para los dos modos a la vez. Tokens:
`bg canvas ink muted faint line card card-line glyph-bg lane lane-line group group-line accent
accent-soft add add-soft mod mod-soft del del-soft neu warn band-a band-b band-head frame band-div`.

**Por elemento** — `"color"` en un carril (tiñe su banda, pone una franja de acento y colorea su
número), una pieza (barra lateral, icono y borde), una arista o un mensaje (línea y punta de flecha):

```json
{ "id": "it", "label": "IT", "color": "#bc4c00" }
{ "id": "it", "label": "IT", "color": { "light": "#bc4c00", "dark": "#f0883e" } }
```

`"layout": { "inheritLaneColor": true }` hace que cada pieza tome el color de su carril.
Solo se aceptan valores de color CSS (hex, `rgb()`, `hsl()`, `oklch()`, nombre): el valor va
dentro de una hoja de estilos, así que cualquier otra cosa se rechaza al validar y se ignora al pintar.

### 4.1 · Símbolos, estados y leyenda

El campo `icon` escoge el dibujo independientemente de `kind`. Por ejemplo, `{"id":"api","label":"Pedidos","kind":"service","icon":"server","iconSize":24}` dibuja el servidor dentro de la tarjeta. `iconSize` se expresa en píxeles de diseño y se puede definir para todo el diagrama o en una pieza. Cada forma limita el tamaño al espacio disponible. El rango en tarjetas es 12–44 (predeterminado 28) y en emblemas 24–120 (predeterminado 64). Admite `setData` con `icon`, `iconSize`, `iconColor`, `iconEffect`, `iconStyle` y `finish`. También se admiten iconos en formas de flujo, cabeceras de grupos, tablas, `tile`, `kpi` y `callout`.

El tinte de `iconColor` se aplica al icono y su efecto. Acepta un color o una pareja `{light, dark}`. Pasa `null` para volver al acento del nodo. `iconEffect` admite `orbit`, `spark`, `pulse`, `sonar`, `comet`, `prism`, `signal` o `none`. En el visor con efectos, el movimiento se pausa fuera de pantalla y respeta la preferencia de movimiento reducido. La exportación PNG es estática.

`iconStyle`, en la raíz o en una pieza, admite `relief`, `line`, `duotone`, `solid` y `badge`. Sin él, los emblemas propios y los iconos de `kind` se ven como siempre y los de la biblioteca salen en `relief`.

`graphx-icons.js` es una biblioteca opcional de iconos por áreas (`GraphX.iconLib`). `graphx-build.mjs` escribe en `iconData` los trazos de los que usa el JSON, así que la página no la necesita. Al montar un JSON por tu cuenta, cárgala en la página o monta `GraphX.iconLib.embed(spec)`.

| `GraphX.iconLib` | Devuelve |
|---|---|
| `pick(spec, extra?)` | `{ nombre: trazos }` de los iconos que usa el JSON y no dibuja ya el núcleo. `extra` es una lista de nombres que añadir |
| `embed(spec, extra?)` | una copia del JSON con esos trazos en `iconData`, o el mismo objeto si no hace falta ninguno |
| `search(texto, { area, limit })` · `suggest(nombre, max)` | nombres que coinciden · los parecidos a uno que no existe |
| `resolve(nombre)` · `has(nombre)` · `get(nombre)` · `info(nombre)` | el nombre estable de un sinónimo · si existe · sus trazos · área y sinónimos |
| `areas` · `names` · `license` | las áreas con sus nombres · todos los nombres · el aviso de licencia de los trazos |

Son funciones puras y no tocan el DOM. El catálogo está en `tools/icon-catalog.mjs`. Tras editarlo, `npm run icons` regenera el módulo y `npm run verify:icons` lo comprueba.

Para tarjetas y cajas `text`, `rect`, `rounded`, `note`, `quote` y `callout`, selecciona el acabado con `finish` entre `flat`, `3d`, `sunken`, `handwritten`, `wireframe`, `glass` y `circuit`. Para un contenedor de red usa `frame: "network"` en el nodo padre. Los catálogos están disponibles en `GraphX.shapes.iconEffects` y `GraphX.shapes.finishes`.

`GraphX.shapes.iconSets` agrupa los símbolos facetados. El [catálogo de iconos](../skills/graphx/references/iconos.md) enumera los nombres. El [ejemplo de arquitectura](ux-graficos.md) permite probarlos. En `layout.mode: "grid"`, `layout.gap` fija la separación en píxeles (0–120, predeterminado 14).


Cuando el diagrama no es un diff, «nuevo / modificado / eliminado» no significa nada. Tres campos
de la raíz lo sustituyen:

```json
"statuses": {
  "merged":  { "label": "Mergeada",             "color": { "light": "#1f7a45", "dark": "#5fd08e" } },
  "pending": { "label": "Pendiente de aprobar", "color": "#b07004" }
},
"legend": {
  "edges": [
    { "label": "stack: parte de la rama de otra PR", "style": "solid" },
    { "label": "funcional: necesita lo que trae otra", "style": "dashed" },
    { "label": "aún bloquea", "style": "flow" },
    { "label": "ya no bloquea", "style": "muted" },
    { "label": "la dependencia que más frena", "style": "hero" }
  ],
  "kinds": { "module": "bloque funcional", "package": "PR de la librería" }
},
"icons": { "service": "M4 2.5h8A1.5 1.5 0 0 1 13.5 4v8…" }
```

- Una pieza con `"status": "merged"` toma la etiqueta en su píldora y el color del estado si no trae `color`.
- La leyenda recoge los equipos, módulos, carriles, colores, estados, cambios y tipos presentes en el diagrama. Cada fila muestra su recuento y permite resaltar las piezas. Los equipos y módulos cuentan las hojas, incluso si están plegadas. `owner` se hereda de contenedores y carriles. `module` acepta un nombre de subsistema. Si se omite, el motor usa el grupo más próximo fuera de la vista de árbol.
- `"legend": { "colors": { "#50debd": "Mensajería" } }` da nombre a un color usado por las piezas. Sin etiqueta se muestran nombres de ejemplo. `legend.delta: false` oculta los cambios. `legend.delta: true` incluye también categorías sin piezas.
- `legend.edges` reemplaza las filas de conexiones (`style`: `solid dashed dotted flow muted hero`, `color` opcional).
  Una fila puede llevar las puntas de su línea: `rel` (las de esa relación de UML, y su nombre si no trae `label`)
  o `head`, `tail` y `line` a mano. Sin `legend.edges`, un diagrama con `rel` lista solo las relaciones que usa;
  `legend.kinds` pone nombre legible a cada tipo de icono.
- `icons` añade tipos nuevos (o redefine uno existente) con un path de 16×16 en trazo; `{ "path", "fill": true }`
  para uno relleno. Solo se admiten comandos de path y números: el validador rechaza cualquier otra cosa.
- `package` y `module` ya no comparten dibujo: `module` es un cubo y `package` una caja abierta.

---

## 5 · Enlaces (todo opcional)

En piezas, carriles, aristas, o para el diagrama entero en `links.related`:

```json
"links": [
  { "kind": "jira", "key": "PRJ-123", "note": "El ticket de origen" },
  { "kind": "pr", "number": 109905, "repo": "org/otro-repo", "status": "draft" },
  { "kind": "notion", "url": "https://www.notion.so/…", "label": "Especificación" },
  { "kind": "artifact", "url": "https://claude.ai/…", "label": "La revisión" },
  { "kind": "doc", "url": "https://…" },
  { "kind": "url", "url": "https://…", "label": "Dashboard" },
  { "kind": "node", "target": "otra-pieza", "note": "Por qué están relacionadas" }
]
```

`status` (`open`, `merged`, `draft`, `closed`, `done`, `in progress`… en inglés o español) pinta
un punto de color en el chip. `jira` con solo `key` usa `links.jira` como base (por defecto `https://example.atlassian.net/browse/`);
`pr` con solo `number` usa `links.repo`. `node` relaciona dos piezas del propio diagrama y navega.
Solo `http(s)`. Todos los enlaces del diagrama se listan juntos en el botón **Ficheros**.

**Ficheros y diff** (para código): con `links.repo`, `links.sha` y `links.pr`, cada fichero cambiado
enlaza a su diff dentro de la PR (`…/pull/N/files#diff-<sha256(ruta)>`). Lo calcula `--git`; si no,
el propio navegador. En la tarjeta, `± N` abre el diff (un fichero) o la lista (varios).

---

## 6 · Más allá de las PRs

Todo lo específico de código —`delta`, `files`, `links.pr`, `--git`— es opcional. Sin ellos, GraphX
es un mapa jerárquico navegable con narrativa. Formas de aprovecharlo:

| Uso | Carriles | Niveles | Flujos | Recorrido |
|---|---|---|---|---|
| **Arquitectura de un sistema** (C4) | sistemas o runtimes | sistema → contenedor → componente | una petición de punta a punta | la visita guiada para quien llega |
| **Procesos de negocio** (ver `examples/onboarding-proceso.json`) | departamentos | área → etapa → tarea | un día concreto del proceso | «cómo funciona» para el equipo |
| **Onboarding técnico** de un módulo | capas del módulo | módulo → clase → método | los flujos que más se tocan | el orden en que conviene leer el código |
| **Postmortems** | sistemas afectados | servicio → pieza | la cronología del incidente, mensaje a mensaje | causa → efecto → arreglo; `notes` con los hallazgos |
| **Especificaciones y RFC** | partes del cambio propuesto | propuesta → pieza | el flujo nuevo | la propuesta paso a paso; `delta: added` para lo nuevo |
| **Seguimiento de PRs de un proyecto** (ver `examples/warehouses-pr-radar.json` y §6.1) | temas del proyecto | bloque funcional → PR | la cadena de merges que desbloquea algo | «qué pide atención hoy» |
| **Dependencias entre equipos o proyectos** | equipos | equipo → iniciativa → entregable | — | el camino crítico; «de qué depende» hace el resto |
| **Mapas de datos** | orígenes y destinos | dominio → tabla → campo | un pipeline ETL | de dónde sale cada cifra |
| **Organigramas** o estructuras | direcciones | dirección → equipo → rol | — | — |
| **Material formativo** | módulos del curso | módulo → lección → concepto | una práctica guiada | la clase entera en modo presentación |

Consejos generales:

- **Un carril = una frontera** que el lector reconoce, no una carpeta.
- **Pocos niveles, bien nombrados** (3–4). El selector de nivel es la forma más rápida de entender algo.
- **`summary` en todo**: es lo que convierte un dibujo en una explicación.
- **El recorrido cuenta la historia**; el grafo permite perderse con criterio. Usa los dos.
- Sin `delta`, no pongas `"Solo cambios"` en tu explicación: todas las piezas cuentan como «sin cambios».
- Para diagramas grandes, `initialDepth: 1` y deja que el lector baje.

### 6.1 · Ejemplo: radar de PRs generado desde datos

`examples/warehouses-pr-radar.json` es el mapa de las PRs abiertas y mergeadas de un proyecto
ficticio (Warehouses, en `acme/platform` y `acme/ui-kit`). No está escrito a mano: sale de una
lista de PRs con un generador, y ese es el patrón que merece la pena copiar cuando el diagrama
describe un estado que cambia cada día.

```
examples/warehouses-pr-radar/data.js       los datos: bloques, PRs, catálogo de tickets, épicas, artefactos
examples/warehouses-pr-radar/gen-graph.mjs data.js → ../warehouses-pr-radar.json
```

```bash
node examples/warehouses-pr-radar/gen-graph.mjs
node graphx-build.mjs examples/warehouses-pr-radar.json --strict
```

Qué decisiones toma y por qué:

- **Solo las PRs son piezas.** Los tickets de Jira y los artefactos no se dibujan: van como `links`
  en el panel de cada PR, con `status` (el punto de color del chip) y una `note` con título,
  estado y asignado. Las épicas y el material de contexto van en `links.related` (botón **Ficheros**).
  Dibujarlos como piezas duplica el diagrama y llena el lienzo de aristas «implementa».
- **El estado de la PR es su `color`** (mergeada, pendiente, draft, cambios pedidos), en claro y oscuro.
- **Dos niveles**: bloque funcional → PR, dentro de tres carriles temáticos. Los bloques que solo
  tienen historia (mergeadas) arrancan en `collapsed`.
- **Las aristas son dependencias entre PRs**: `dependency` si una PR parte de la rama de otra (stack),
  `async` (discontinua) si solo necesita lo que trae. `animated` solo cuando la de origen sigue
  abierta, es decir, cuando todavía bloquea; `muted` cuando ya está mergeada.
- **Los desajustes van como `notes`** (`warn`) en la PR afectada: un ticket en *Blocked* con la PR
  aprobada, o en *In Code Review* con la PR mergeada.
- **Dos PRs que compiten** por lo mismo se enlazan con `{ "kind": "node", "target": … }` en vez
  de con una arista, porque no dependen una de otra.
- **`flows`** cuentan cadenas de merge (el camino a una funcionalidad) y el **`tour`** es la
  lista de lo que pide atención, con `focus` sobre las PRs y `select` sobre la que manda.

Para rehacerlo con datos nuevos basta con actualizar `data.js` (estados de `gh pr view` y de Jira)
y regenerar.

---

## 7 · Desde Mermaid

Cualquier diagrama de Mermaid que sea un grafo de piezas y conexiones se convierte al JSON de
GraphX y gana lo que da el motor: niveles plegables, panel, búsqueda, trazado, tema claro/oscuro.
El conversor (`graphx-mermaid.js`) no depende de Mermaid: lleva un analizador propio por tipo y
funciona igual en Node, en el navegador y en un artifact sin red.

```bash
node graphx-build.mjs examples/mermaid/flowchart.mmd --out /tmp/flujo.html
node graphx-build.mjs docs/arquitectura.md --block 2 --json-out /tmp/arq.json   # segundo bloque ```mermaid de un .md
```

En una página que ya carga GraphX (los dos bundles de `dist/` llevan el conversor dentro):

```html
<div data-gx><script type="text/plain" class="gx-mermaid">
flowchart LR
  A[Pedido] --> B{¿Stock?} -->|sí| C[(Almacén)]
</script></div>
<script>GraphX.mountAll(document)</script>
```

o desde JS: `GraphX.fromMermaid(texto, { lang, nest }) → { spec, type, warnings }`,
`GraphX.mountMermaid(host, texto, opts)` y `GraphX.replaceMermaid(document)`, que sustituye los
`pre.mermaid`, `div.mermaid` y `code.language-mermaid` de una página (el markdown renderizado) por
diagramas de GraphX; el bloque que no se puede convertir se queda como estaba.

| Mermaid | En GraphX |
|---|---|
| `flowchart` / `graph` | cada forma es un icono (rombo = decisión, cilindro = base de datos, `@{ shape }`…); `subgraph` = contenedor plegable; `-.->` discontinua, `==>` énfasis (`hero`), `-->|texto|`, `A & B`; `classDef`/`style`/`linkStyle` = colores; `click` con URL = enlace; `e1@{ animate: true }` = arista animada |
| `sequenceDiagram` | un flujo (vista de secuencia, sin pestaña de grafo); `-->>` retorno, `-)` asíncrono, automensajes; `loop`/`alt`/`else`/`opt`/`par`/`critical`/`break` = fases; `Note` = nota del mensaje; `box` = carril; `link`/`links` = enlaces |
| `classDiagram` | clases con atributos y métodos en el panel, `<<anotación>>`, genéricos; `namespace` = contenedor; herencia, composición, agregación, dependencia… con su frase y su leyenda |
| `stateDiagram` | `[*]` = inicio / fin (uno por ámbito); estados compuestos = contenedores; `<<choice>>`, `<<fork>>`; notas |
| `erDiagram` | entidades con sus atributos (PK/FK) en el panel y en la búsqueda; la cardinalidad, en palabras en el tooltip |
| `mindmap` | un árbol; con `{ nest: true }`, ramas como contenedores plegables |
| `gantt` | secciones = contenedores; `after` = dependencias; fechas calculadas (AAAA-MM-DD); `done`/`active`/`crit` = estados; hitos |
| `journey` · `timeline` | secciones → tareas o periodos → eventos, encadenados; la puntuación es el estado |
| `gitGraph` | una rama por carril, commits en orden, `merge`, `cherry-pick`, `tag` |
| C4 (`C4Context` … `C4Deployment`) | Person/System/Container/Component (`_Ext`, `Db`, `Queue`); boundaries y nodos de despliegue = contenedores; `Rel*` = aristas; `C4Dynamic` añade el flujo numerado |
| `architecture-beta` · `block-beta` | grupos y servicios, `junction`, `{group}`; bloques anidados |
| `requirementDiagram` · `sankey-beta` · `kanban` · `treemap-beta` | requisitos con riesgo como estado; flujos con su valor; columnas como carriles (`ticketBaseUrl`); jerarquía con totales |
| `pie` | una pieza `donut` con sus partes (desde la quinta, en «Otros») y el ranking completo en el panel |

**Tema, look y efectos.** El tema de la cabecera (`%%{init: { "theme": "forest" }}%%` o el frontmatter
`config: theme / themeVariables`) se traduce a tokens de GraphX en claro y en oscuro (`forest`, `neutral`,
`dark`; con `base`, sus variables: `primaryColor`, `lineColor`…). `look: handDrawn` dibuja con trazo a mano y
`e1@{ animation: fast }` anima la arista a esa velocidad. Los `flowchart` y `stateDiagram` convertidos traen
«▶ Flujo»; `fromMermaid(texto, { fx: false })` quita todos los efectos y `{ fx: 'vivid' }` pone un preset.

Lo que no tiene equivalente (posiciones de `block-beta`, flechas de `architecture` por lado,
`activate`, `autonumber`…) se ignora; una línea que no se entiende se salta con un aviso con su
número de línea, nunca en silencio. Un `pie` se convierte en una pieza `donut` con el ranking completo en
su panel; el resto de gráficos de datos (`xychart`, `quadrantChart`, `radar`, `packet`) no son grafos: se
rechazan con un error que lo explica. Los ciclos se rompen
como en Mermaid (`layout.cycles: "dfs"`), así que un diagrama se lee en el orden en que se escribió.

`node tools/verify-mermaid.mjs [--mount]` comprueba la conversión de cada ejemplo de `examples/mermaid/`.

### 7.1 · Formas y componentes de React

Una pieza con `shape` se dibuja con esa forma en vez de con la tarjeta. Las formas viven en
`graphx-shapes.js`: cada una es una función pura que, dado el nodo y su tamaño, devuelve un árbol
SVG (`{ tag, attrs, children, text }`). El motor lo convierte en nodos SVG y `react/` en elementos
de React, así que se escriben una vez y se ven igual en los dos sitios. El contorno de todas lleva
la clase `gx-card`: hover, iluminado, selección, color de pieza y deltas funcionan como en una tarjeta.

| Familia | Formas | Datos |
|---|---|---|
| flujo (texto dentro) | `rect rounded terminal subroutine datastore cylinder-h circle dcircle hexagon decision io io-l trapezoid trapezoid-t flag chevron envelope document cloud bang triangle triangle-down hourglass delay card text arrow-right arrow-left arrow-up arrow-down` | `label`, `subtitle` |
| marcas | `start end junction choice fork commit commit-merge commit-highlight commit-reverse` | `badge` (tag de un commit), `head: true` (late) |
| notas | `note` | `label` (hasta 6 líneas) |
| texto | `callout`, `quote` | `label` como título o autor, `summary` como cuerpo. `maxWidth` de 168 a 360 px (244 por defecto) y `maxRows` de 1 a 8 (4 por defecto). Sin `summary`, la cita usa `label` como texto. |
| tablas | `table` (entidad de ER), `class` (UML), `requirement` | `rows: [{ name, type, keys, vis, section, static, abstract, badge }]`, `stereotype`, `maxRows`; `badge` es una cifra del miembro a la derecha de su fila: `"cc 3"` o `{ text, tone: warn \| crit \| good \| info \| muted }` |
| UML | `component package uml-node artifact state object usecase interface boundary control entity collections signal-send signal-receive flow-final history history-deep` | `stereotype`; `rows` en `state` (`"entry / abrir"`) y `object` (`{ name, type }` → `nombre = valor`) — ver §7.4 |
| símbolos | `emblem` | `icon` o `kind` eligen el símbolo, `iconSize` ajusta su escala y `color` fija el acento |
| iconos | `tile` (servicio de arquitectura), `actor` | el icono sale de `kind`; el `actor` dibuja su `stereotype` sobre el nombre |
| C4 | `person c4 c4-db c4-queue` | `subtitle` ([tipo]), `summary` (descripción dentro), `color` (relleno) |
| tarjetas con datos | `bar` (gantt), `score` (journey), `ticket` (kanban), `flowbar` (sankey), `block` (treemap) | `span: { start, end, milestone, live }`, `score` 1–5, `badge` + `avatar`, `value` |
| gráficos | `kpi` (cifra, variación y serie), `gauge` (indicador sobre un rango), `donut` (reparto) | `value`, `unit`, `decimals`, `change` (%) + `good: "down"`, `spark`; `min`, `max`, `thresholds: [aviso, crítico]` + `good: "high"`; `parts: [{ label, value, color }]` |
| paneles de datos | `timeseries stat bargauge states heatmap histogram datatable logs trace funnel scatter slo calendar` (en `graphx-panels.js`) | ver §8.6 |
| objetivo | `bullet` (barra), `dial` (esfera graduada) | `value`, `target` opcional y rango `min`–`max` (0–100 por defecto). La cifra conserva su valor aunque la barra o marca llegue a un extremo. |
| variaciones | `diverging` | `parts: [{ label, value, color? }]`. Las primeras cinco filas comparten escala según el mayor valor absoluto visible. El panel del nodo pagina toda la serie cuando se carga `graphx-fx`. |

Las aristas acaban en el contorno de la forma (el vértice del rombo, el borde del círculo, el punto
del commit), no en su caja. Las barras de gantt comparten una pista de fechas (el rango del diagrama entero), con la tarea en
curso rayada en movimiento y el día de hoy marcado; el HEAD de cada rama de git late; las filas de
una tabla se iluminan al pasar. Todo respeta `prefers-reduced-motion`.

En React (`react/index.mjs` con un bundler, o `react/graphx-react.js` tras cargar React con un `<script>`):

```js
import { GraphX, GraphXShape, GraphXScope, Shapes } from 'graphx/react';
<GraphX mermaid={texto} height={640} onError={e => …} />          // monta el motor
<GraphX plantuml={texto} on={(nombre, detalle) => …} />            // PlantUML, y los eventos del diagrama
<GraphXScope>                                                      // tokens de color, claro y oscuro
  <Shapes.Decision node={{ label: '¿Stock?' }} state="lit" color="#cf222e" />
  <GraphXShape node={{ label: 'CLIENTE', shape: 'table', rows: [{ name: 'id', keys: 'PK' }] }} />
</GraphXScope>
```

`GraphX` necesita además `graphx.js` (y `graphx-mermaid.js` para `mermaid`, `graphx-plantuml.js` para `plantuml`); las formas sueltas, solo
`graphx-shapes.js`. Los tipos están en `react/index.d.ts`. La galería (`node examples/gallery/build.mjs
<salida.html>`) enseña cada tipo de Mermaid lado a lado con GraphX y el catálogo de formas en React.

### 7.2 · Layouts propios por tipo

Un gantt no es un grafo de flechas: es una fila por tarea sobre un eje de fechas. Con `layout.mode`,
el motor coloca las piezas con un layout propio (`graphx-layouts.js`, funciones puras) en vez de con
ELK, y dibuja detrás una capa con ejes y marcas; tooltip, panel, selección, plegar y animación siguen
igual. El conversor de Mermaid lo pone solo:

| `layout.mode` | Qué hace | Lo usa |
|---|---|---|
| `gantt` | una fila por tarea sobre un eje de fechas común (marcas, fines de semana con `layout.weekends`, hoy); secciones como bandas que al plegarse son una barra resumen; dependencias en escuadra | gantt |
| `git` | un carril por rama y una columna por commit, en orden cronológico; ramas y merges en curva, sin flechas | gitGraph |
| `sankey` | columnas por profundidad, barras con altura según el valor y cintas apiladas del color de su origen | sankey-beta |
| `treemap` | teselado *squarified*: el área de cada hoja es proporcional a su `value` | treemap-beta |
| `timeline` | periodos sobre un eje con sus eventos debajo; `section: true` marca las secciones | timeline |
| `journey` | las tareas en fila y, debajo, la curva de emoción con una cara según su `score` | journey |
| `grid` | la rejilla de block-beta: `grid: { r, c, span }` en cada pieza, `gridCols` en un contenedor y `layout.columns` en la raíz. En rejillas sin coordenadas explícitas en la raíz, `layout.stackBelow` fija el ancho del contenedor en píxeles por debajo del cual se apilan en una columna | block-beta |
| `dashboard` | doce columnas que llenan el ancho del visor: `grid: { span, rows }` en cada pieza, grupos como secciones y una sola columna por debajo de `layout.stackBelow` (lo registra `graphx-panels.js`, §8.6) | — |
| `axes` | la posición significa algo: bandas con nombre o números en cada eje (service blueprint, mapa de Wardley, matriz de interesados). Se elige solo si el JSON tiene `axes` (ver abajo) | — |

**Ejes.** `axes: { preset, x, y }`. Un eje es de **bandas** (`bands: [{ id, label }]`, con `lines: [{ after, label }]`
para las líneas con nombre entre bandas; `bands: "lanes"` usa los carriles del diagrama) o **numérico**
(`range: [mín, máx]`, por defecto `[0, 1]`, con `ranges: [{ from, to, label }]` rotulados y `ends: [bajo, alto]`).
Cada pieza dice dónde cae con `at: { x, y }`: el id de una banda o un número. Los presets traen los ejes hechos y se
pueden retocar campo a campo: `blueprint` (y: acciones del cliente, lo que ve, lo que no ve y soporte, con las tres
líneas), `wardley` (x: génesis → commodity; y: visibilidad) y `stakeholders` (interés × poder). Lo que no tiene
posición en un eje se pinta aparte, rotulado «sin posición», y el builder lo avisa. Dos números que caen en el mismo
punto se separan lo mínimo. El panel del terminal del mod conserva la posición y los ejes.
Ejemplos: `examples/axes/` (`blueprint`, `wardley`, `interesados`; en inglés, `examples/en/axes/`).

`node tools/verify-shapes.mjs` comprueba las formas, los layouts, su uso en el motor y que React dibuja lo mismo.

### 7.3 · Árboles de ficheros

Un repo, una búsqueda o un diff dibujados como el comando `tree`, pero con tarjetas que se navegan
como carpetas. `graphx-tree.js` construye el JSON y el layout `tree` lo coloca:

```js
GraphX.tree.fromPaths(['src/app.ts', 'src/ui/Boton.tsx', 'README.md'], { root: 'mi-app' });
GraphX.tree.fromTreeText(salidaDeTree);                       // también `tree -h`
GraphX.tree.fromGit({ files, numstat, nameStatus });          // ls-files + git diff
```

```bash
node tools/tree-spec.mjs <dir> --base origin/main --html arbol.html   # el árbol de un repo con su diff
```

- **Dos tarjetas por carpeta.** Plegada, *agrupa*: pila detrás, cuántos ficheros y subcarpetas, + y −
  de lo que lleva dentro y una barra con el reparto por extensión. Abierta, es una cabecera fina
  (`openShape: "folder-open"`) de la que cuelgan sus hijos. El fichero lleva su extensión en color,
  tamaño y líneas, + y −, y la letra de git (A, M, D, R).
- **Detalle que se abre y se cierra.** Clic en un fichero, o ⌄ en una carpeta: la tarjeta se
  despliega como una persiana con la ruta, las métricas, el reparto por extensión, los ficheros
  cambiados y el resumen. Doble clic o Intro abren el panel lateral.
- **Filtro por rutas.** `filter(ids | fn)` (o `focus` en el JSON, o buscar, o «Solo cambios») deja
  abiertas solo las ramas que llevan a lo referenciado; el resto de cada carpeta se recoge en
  «··· N más», que al pulsarlo lo enseña. Una carpeta plegada cuenta las coincidencias que lleva
  dentro. `filters` añade botones con nombre: `{ label, query | paths | delta | kinds | nodes }`.
- **Líneas vivas.** Las del árbol se redibujan en cada fotograma: crecen con los hijos que nacen
  (que entran en cascada), cada tramo de tronco toma el color del cambio más fuerte que queda por
  debajo y, al pasar por una tarjeta, se ilumina su camino desde la raíz.
- **Teclado.** ↑ ↓ mueven el cursor, → abre (o entra), ← pliega (o sube), espacio abre el detalle.
- **Dos orientaciones.** En vertical, sangrado como `tree`; en horizontal, en columnas, cada carpeta centrada en sus hijos.
- **Árboles grandes.** Con `layout.density: "auto"` (lo pone el constructor), por encima de 140 ficheros
  a la vista cada fichero pasa a una línea; `"compact"` lo fuerza. Buscar pide dos letras y mira la
  ruta solo si la consulta lleva `/`.

`node tools/verify-tree.mjs` comprueba el constructor, las interacciones y que React dibuja lo mismo.

### 7.4 · UML

Los diagramas de UML son piezas con forma y aristas con relación: nada más que el JSON de siempre. El motor
pone la notación.

| Diagrama | Piezas | Aristas |
|---|---|---|
| **Clases** | `shape: "class"` con `rows` (atributos y métodos, `vis`: `+ - # ~`, `static`, `abstract`), `stereotype` («interface», «enumeration»…), `abstract: true`; paquetes como contenedores con `frame: "package"` | `generalization`, `realization`, `association`, `navigable`, `aggregation`, `composition`, `dependency`, `usage`; `headLabel`/`tailLabel` para las multiplicidades |
| **Objetos** | `shape: "object"` (nombre subrayado, `rows` con sus valores) | `association` |
| **Componentes** | `shape: "component"`, `interface` (la bola), subsistemas como contenedores | `provides` (interfaz ofrecida), `requires` (el enchufe), `dependency`, `usage` |
| **Despliegue** | `shape: "uml-node"` o un contenedor con `frame: "node"`, `artifact`, `datastore`, `cloud` | `association` con `stereotype` («HTTPS»), `dependency` («manifest», «deploy») |
| **Casos de uso** | `actor`, `usecase` (elipse), la frontera del sistema como contenedor (`frame: "dashed"`) | `association`, `include`, `extend`, `generalization` |
| **Estados** | `state` (con `rows`: `"entry / reservar"`), `start`, `end`, `choice`, `fork`, `history`, `history-deep`, `flow-final`; estados compuestos como contenedores con `frame: "rounded"` | aristas normales con `label` (`evento [guarda] / acción`) |
| **Actividad** | `rounded` (acción), `decision`, `fork`, `start`, `end`, `flow-final`, `signal-send`, `signal-receive`, `hourglass` (evento de tiempo); carriles con `lanes` | aristas normales |
| **Secuencia** | `flows` (§2): participantes con forma (`actor`, `boundary`, `control`, `entity`, `datastore`, `collections`), marcos `alt`/`loop`/`opt`/`par`/`critical`/`ref`, notas, activaciones, `create`/`destroy` | mensajes `sync`, `async`, `return`, `self`; encontrados y perdidos (`found`, `lost`); medias puntas |
| **Robustez** | `boundary`, `control`, `entity`, `actor` | `association` |

**Relaciones.** `rel` pone las puntas y el trazo; lo que la arista declare a mano (`head`, `tail`, `line`) manda.
En una herencia o una realización, `from` es quien hereda o implementa y el triángulo va en `to`. En una
agregación, una composición o una contención, `from` es el todo y el rombo (o el aspa) va en su extremo.

| `rel` | Punta | Trazo | Alias |
|---|---|---|---|
| `generalization` | triángulo hueco en `to` | continuo | `inherits`, `extends` |
| `realization` | triángulo hueco en `to` | discontinuo | `implements`, `realizes` |
| `association` · `navigable` | sin punta · flecha abierta | continuo | `associates` · `directed` |
| `aggregation` · `composition` | rombo hueco · relleno, en `from` | continuo | `aggregates` · `composes` |
| `dependency` · `usage` · `include` · `extend` · `import` | flecha abierta | discontinuo; las cuatro últimas llevan su estereotipo («use», «include»…) | `depends`, `uses`, `includes`, `imports` |
| `provides` · `requires` | la bola · el enchufe (si el destino ya es una pieza `interface`, `provides` no repite la bola) | continuo | `provided`, `required` |
| `containment` | aspa en un círculo, en `from` | continuo | `contains` |

Dos relaciones distintas entre las mismas dos piezas (hereda y además depende) se dibujan como dos líneas, cada
una con sus puntas; al plegar un contenedor, lo que sube a él se agrupa como siempre (`×N`). La leyenda lista las
relaciones que usa el diagrama, con su punta. `GraphX.uml.rels` las enumera y `GraphX.uml.ends(rel)` da sus puntas.

**Estereotipos.** `stereotype` en una pieza o en una arista; el motor pone las comillas angulares. En una clase o
una forma va encima del nombre; en una tarjeta, al principio del subtítulo; en un contenedor, junto a su nombre.

**Métricas por miembro.** `badge` en una fila de una clase pone una cifra a la derecha con su tono: la
complejidad de un método, su cobertura, sus llamadas.

Ejemplos: `examples/uml/` (`clases`, `componentes`, `despliegue`, `estados`, `casos-de-uso`).
`node tools/verify-uml.mjs` comprueba las formas, las relaciones, los marcos, la leyenda y los eventos.

Lo que no tiene equivalente: los carriles de un diagrama de actividad son bandas que cruzan el flujo (no columnas
con el flujo hacia abajo, como en PlantUML).

### 7.5 · Desde PlantUML

UML no tiene un formato de texto oficial (el estándar de intercambio, XMI, es XML pensado para herramientas),
pero PlantUML es el que se escribe a mano en casi todas partes. `graphx-plantuml.js` lo convierte al JSON de
GraphX igual que el conversor de Mermaid: un analizador propio, sin depender de PlantUML ni de Java, que funciona
en Node, en el navegador y en un artifact sin red.

```bash
node graphx-build.mjs examples/plantuml/class.puml --out /tmp/clases.html
node graphx-build.mjs docs/diseno.md --block 2 --json-out /tmp/d.json   # un bloque ```plantuml de un .md
```

```html
<div data-gx><script type="text/plain" class="gx-plantuml">
@startuml
class Pedido { +confirmar() }
Pedido *-- "1..*" LineaPedido : líneas
@enduml
</script></div>
<script>GraphX.mountAll(document)</script>
```

Desde JS: `GraphX.fromPlantUML(texto, { lang, title }) → { spec, type, warnings }`,
`GraphX.mountPlantUML(host, texto, opts)`, `GraphX.plantuml.detect(texto)` y `GraphX.replacePlantUML(document)`, que
sustituye los `pre.plantuml`, `div.plantuml`, `code.language-plantuml` y `code.language-puml` de una página (el que no
se puede convertir se queda como estaba). El builder acepta `.puml`,
`.plantuml`, `.pu` e `.iuml`, y los dos bundles de `dist/` llevan el conversor dentro.

| PlantUML | En GraphX |
|---|---|
| **Clases y objetos** (`class`, `abstract`, `interface`, `enum`, `object`, `package`/`namespace`) | clases con sus miembros (visibilidad, `{static}`, `{abstract}`), genéricos, estereotipos `<<…>>`; paquetes como contenedores con pestaña; `<\|--`, `..\|>`, `*--`, `o--`, `-->`, `..>`, `+--`, `#--` (cuadrado), `}--` (pata de gallo) con sus multiplicidades y su texto; notas |
| **Componentes y despliegue** (`[Componente]`, `component`, `interface`, `()`, `node`, `artifact`, `database`, `queue`, `cloud`, `folder`, `frame`…) | componentes, la bola de la interfaz, el enchufe (`-(`), nodos con su canto, artefactos y bases de datos, anidados |
| **Casos de uso** (`actor`, `:Actor:`, `(Caso)`, `usecase`, `rectangle`) | actores, elipses, la frontera del sistema, «include» y «extend» |
| **Estados** (`[*]`, `state`, `<<choice>>`, `<<fork>>`, `[H]`, `A : entry / x`) | inicio y fin por ámbito, estados compuestos como contenedores, actividades internas, elección, bifurcación, historia |
| **Actividad** (sintaxis nueva: `start`, `:acción;`, `if`/`else`, `while`, `repeat`, `fork`, `\|Carril\|`) | acciones, rombos con sus ramas rotuladas, barras de bifurcación, carriles, señales (`:x<`, `:x>`) |
| **Secuencia** (`participant`, `actor`, `boundary`, `control`, `entity`, `database`, `->`, `-->`, `activate`, `alt`/`loop`/`opt`/`par`/`group`, `ref`, `note`, `== sección ==`, `box`) | una secuencia con sus participantes con forma (`collections` es una pila), marcos, notas, activaciones, creación y destrucción, mensajes encontrados y perdidos (`[->`, `->]`), medias puntas (`-\\`, `-/`) y «Reproducir» |

`title`, `left to right direction`, los comentarios (`'` y `/' … '/`) y los colores `#RRGGBB` se respetan;
`skinparam`, `hide`, `show` y el resto de directivas de estilo se ignoran sin ruido. Una línea que no se entiende
se salta con un aviso con su número de línea, nunca en silencio. No se convierten los diagramas que no son UML
(gantt, mindmap, JSON, salt…): para esos, Mermaid (§7).

Ejemplos: `examples/plantuml/` (uno por tipo). `node tools/verify-plantuml.mjs [--mount]` comprueba la conversión.

## 8 · Efectos y datos en vivo (graphx-fx.js)

Un módulo opcional: si está cargado (los dos bundles de `dist/` lo llevan), el motor lo engancha; si no,
nada cambia. Sin requisitos especiales de navegador (SVG, CSS y SMIL) y 104 KB minificado (35 KB con gzip).
Todo se configura con `fx`, en la raíz del JSON o en las opciones de montaje (`mount(el, spec, { fx })`,
`data-fx` en la página), que mandan sobre el JSON:

```json
"fx": false                                   // nada: el diagrama exactamente como antes
"fx": "vivid"                                 // un preset
"fx": { "preset": "neon", "glow": false, "heat": { "label": "Latencia p95", "unit": "ms", "domain": [0, 600] } }
```

| Clave | Por defecto | Qué hace |
|---|---|---|
| `particles` | `"data"` | partículas que viajan por la arista; su densidad y su velocidad crecen con `rate`. `"data"`: solo las aristas con `rate`; `true`: también las `animated` y las `hero`; `"all"`: todas. `{ speed, density, max }` las ajusta |
| `heat` | si hay datos | colorea cada pieza por `heat` (o por una métrica: `{ metric }`) y le pone su cifra; `{ label, unit, domain, scheme, invert, rollup, key }`. Escalas: `traffic` (verde → rojo), `heat`, `cool`, `viridis`, `magma` o una lista de colores. Un contenedor plegado toma el máximo de lo que lleva dentro; la escala sale en el lienzo, en la leyenda y en el minimapa |
| `spark` | si hay datos | la serie de `spark` como sparkline en la tarjeta, con su último valor y `unit` |
| `progress` | si hay datos | un anillo alrededor del icono (`progress` de 0 a 1, o de 0 a 100) |
| `alerts` | si hay datos | un halo que late: `alert: "crit" \| "warn" \| "info" \| "ok"`, o un estado de `statuses` con `pulse: true` |
| `waves` | sí | ondas que recorren el grafo salto a salto al seleccionar (un salto), al trazar dependencias (todos, a favor o a contracorriente) y en cada paso del recorrido |
| `hoverFlow` | sí | al pasar por una pieza, sus conexiones iluminadas marchan en su sentido |
| `grid` | sí | la retícula del fondo se mueve y se escala con la cámara |
| `lod` | sí | zoom semántico: por debajo de `{ k: 0.4 }`, los nombres de los contenedores abiertos crecen y las etiquetas de arista se ocultan |
| `play` | no | el botón «▶ Flujo»: una onda sale de los orígenes y recorre el grafo; lo no alcanzado espera apagado. `{ hop, loop, from }` |
| `spotlight` | no | un foco sobre la pieza seleccionada o sobre lo que enseña cada paso del recorrido |
| `entrance` | no | `"cascade"`: al abrir, las piezas entran en orden de lectura y las aristas detrás |
| `glow` | no | brillo en las aristas principales e iluminadas y en la pieza seleccionada |
| `gradient` | no | cada arista, un degradado del color de su origen al de su destino |
| `autoColor` | con un tema | colores de la paleta donde no los hay: `"lanes"`, `"groups"`, `"kinds"`, `"owners"`, `"depth"`, `"nodes"` o `"auto"` (no en un diff) |
| `skin` | — | una piel completa: `neon`, `orbital`, `blueprint` (oscuras, con su propio fondo) o `glass` (clara y oscura) |
| `owners` | si hay datos | equipos: iniciales en la tarjeta, botón «Equipos» para filtrar y colorear (§8.3) |
| `blast` | sí | «✺ Impacto» en el panel: el radio de impacto de la pieza (§8.2) |
| `blocks` | si hay datos | bloques ricos en el panel (§8.4) |
| `timeline` | si hay datos | la línea de tiempo bajo el lienzo (§8.1) |
| `attach` | sí | la serie y el progreso en las formas de Mermaid, en una franja con su sitio (§8.5) |
| `signals` | si hay datos | `progress`, `latency`, `retry`, `error` y `queue` en una conexión; `queue` en una pieza ([efectos](efectos.md#señales)) |
| `freshness` | si hay datos | la antigüedad del dato (`age`, `updatedAt`); `{ max: "1h", now }` marca lo que ha caducado |
| `protocol` | si hay datos | un trazo por protocolo (`protocol` en la conexión); un objeto cambia los trazos |
| `compare` | si hay datos | el conmutador «Antes · Después» cuando algo trae `before`; `{ control: false }` lo esconde |
| `changes` | no | anilla lo que cambia en cada `setData`; `{ hold: 8000 }` |
| `critical` | no | el camino crítico: `true` o `{ by: "duration" \| "latency", unit }` |
| `sketch` | no | trazo a mano (lo enciende `look: handDrawn` de Mermaid) |

El preset `orbital` activa una escena oscura con fondo estrellado, entrada en cascada y recorrido del flujo. El botón **Órbitas** desactiva el movimiento ambiental de los emblemas. La preferencia de movimiento reducido del sistema deja los símbolos estáticos. Las cajas `callout` admiten `kind: "test"` o `"ui"` para añadir un matraz o una pantalla.

Presets: `vivid` (partículas, cascada, foco, brillo, degradado, colores automáticos y «▶ Flujo»), `neon`,
`blueprint` y `glass` (lo mismo con su piel), `present` (foco, cascada, partículas y brillo), `calm` (lo de
por defecto) y `off`. Todo respeta `prefers-reduced-motion` y las partículas se paran fuera de pantalla.

**Datos en vivo.** `g.setData({ nodes: { id: { heat, spark, progress, alert, value, target, change, parts, … } },
edges: { id: { rate, weight, speed } } })` cambia los datos sin recolocar: cada pieza se rehace en su
sitio y se anima de un dibujo al siguiente (las cifras cuentan, las series y los arcos se deslizan, el
color de calor transita). Los paneles de datos admiten además `append` (§8.6). Si el cambio mueve el layout (una etiqueta, una serie nueva), recoloca.
`g.playFlow({ from, hop, loop })` y `g.stopFlow()` controlan «▶ Flujo» desde fuera. `g.setData(datos, { highlight: true })`
señala lo que ha cambiado; `g.critical(…)`, `g.criticalPath()` y `g.compare("before" \| "after")` manejan lo demás.

```bash
node examples/fx/build.mjs /tmp/fx.html --standalone   # la demostración, en pestañas: software, galería, en vivo, Mermaid, referencia
node tools/verify-fx.mjs                               # comprueba configuración, efectos, datos en vivo, tiempo, impacto, equipos y Mermaid
```

> **Documentación visual**: [docs/catalogo.md](catalogo.md) (qué se puede dibujar) y
> [docs/efectos.md](efectos.md) (los efectos por función, con capturas y recetas).

### 8.1 · Línea de tiempo desde una tabla

`timeline` en la raíz pone bajo el lienzo una banda con la actividad a lo largo del tiempo: la suma de los
caudales como área, una tira de calor por pieza, los eventos marcados y un cursor que se arrastra. Reproducir
avanza fila a fila (1×, 2×, 4×) y aplica cada fila con `setData`: el diagrama entero se mueve con el día.

```json
"timeline": {
  "label": "Martes 6 de octubre",
  "data": "time\tpagos.heat\tantifraude.heat\te-co-pay\tk-pedidos.value\tevent\n09:00\t180\t140\t120\t610\tDespliegue 4.2\n…",
  "events": [{ "time": "13:00", "label": "Antifraude supera los 700 ms", "tone": "crit", "nodes": ["antifraude"] }],
  "window": 12, "step": 900, "start": "end"
}
```

Con `timeline.compare: ["conversion", "entrega"]` se superponen dos series de `value` con la misma unidad. El rango vertical abarca el mínimo y el máximo de ambas. La línea continua y la discontinua diferencian las series sin depender del color. Las flechas del teclado mueven el cursor una muestra y las teclas Inicio y Fin saltan a los extremos. Si faltan valores numéricos o las unidades difieren, se conserva la vista habitual.

- **Formato ancho** (una fila por instante): una columna de tiempo y una por serie, `<id>.<campo>`. Campos:
  `heat`, `rate`, `value`, `target`, `progress`, `change`, `spark`, `weight`, `alert`. Un id sin campo es `heat` en una
  pieza y `rate` en una arista. Una columna `event` pone un evento en esa fila.
- **Formato largo**: columnas `time · id · field · value`, una fila por dato (lo que devuelve una consulta).
- `data` puede ser TSV o CSV (el separador se detecta; coma decimal admitida) o `rows: [{…}]` o `columns` + `values`.
  `GraphX.fx.parseTable(texto)` lee la tabla por su cuenta. `spark` toma la ventana de las últimas `window` filas.
- `node tools/timeline.mjs <spec.json> <datos.tsv|.csv> [--events eventos.tsv]` la lleva a un diagrama y avisa
  de las series que no apuntan a ninguna pieza (ver `examples/fx/pipeline-datos.json`).
- La fila de partida (`start: "end" | "start"`) se aplica antes del primer layout: el diagrama nace con sus datos.
- Desde JS: `g.timeline.seek(i | "13:00")`, `play()`, `pause()`, `index`, `length`, `labels`.
  `examples/fx/software/gen.mjs` genera la tabla de un día como saldría de una consulta.

### 8.2 · Radio de impacto

«✺ Impacto» en el panel (o `g.blast(id)`) dibuja qué deja de funcionar si esa pieza falla: anillos por salto
con su recuento, las piezas teñidas por distancia (rojo, naranja, ámbar), pulsos en el sentido del fallo y, en
el panel, cuántas piezas, cuántos saltos y qué equipos toca. En una llamada (`call`, `http`, `rpc`, `data`…) el
fallo sube hacia quien llama; en un `event`, `queue` o `async` baja hacia quien consume; con un pack, lo dice el `blast` de cada tipo. `fx.blast.mode`:
`auto` (eso), `callers`, `downstream` o `both`. Seleccionar otra pieza lo quita; `g.clearBlast()` también.

### 8.2.1 · Bucles de realimentación

Para un diagrama de bucles causales (pensamiento sistémico): `polarity: "+"` en una arista dice que las dos
piezas se mueven en el mismo sentido y `"-"`, en el contrario; `delay: true` (o el texto de cuánto: `"6 semanas"`,
o `{ duration }`) marca que tarda en notarse. El signo va junto a la punta y el retraso con dos rayas en medio de
la línea; los dos se ven también sin el módulo de efectos y en el panel del terminal del mod.

Con el módulo, el motor busca los bucles que forman esas aristas (en el modelo entero, así que plegar no inventa ni
esconde ninguno): un número par de «−» **refuerza** (R, en naranja) y uno impar **equilibra** (B, en azul); uno que
equilibra con algún retraso puede **oscilar** («!»). Cada bucle lleva una insignia en el hueco más cercano a su
centro (pasar por encima lo ilumina; un clic lo deja fijo), una línea en la leyenda y, en el panel de cada pieza,
los bucles en los que está. `loops: [{ edges: [ids], label, goal }]` en la raíz les pone nombre y meta.
`graphx-build.mjs --check` los enumera y avisa de los que pueden oscilar y de los nombrados que no cierran.
`fx.loops: false` lo apaga. Ejemplo: `examples/systems/tienda.json` (en inglés, `examples/en/systems/`).

### 8.2.2 · Análisis de sistemas

`graphx-systems.js` lee esos bucles como los lee Donella Meadows en *Thinking in Systems*. Es opcional y va dentro de los
bundles; el ensamblador lo incluye cuando el JSON lo pide con `systems: true`, con `aggregates`, con un campo de los de
abajo o con un pack que dé papel a las piezas (`systems` y `business`). `systems: false` lo apaga y
`systems: { "traps": false, "leverage": false }` esconde una de las dos listas.

- **Posibles trampas**, en la leyenda y en el panel de sus piezas, con su salida. Se reconocen por la forma del mapa, así que
  son sospechas: si el sistema cae en ellas lo juzga quien lee. Al pulsar una se iluminan sus piezas.

  | Trampa | Qué forma busca |
  |---|---|
  | resistencia a las políticas | varios B sobre la misma existencia con metas distintas (`goal` en `loops`, o una pieza `goal` que entra en el bucle) |
  | desplazar la carga | dos B con el mismo síntoma, y uno debilita al otro |
  | éxito para el exitoso | dos R sin piezas en común que se restan el uno al otro |
  | deriva hacia el bajo rendimiento | una meta dentro del bucle que gobierna |
  | escalada | un R que pasa por existencias de dueños distintos (`owner`) |
  | tragedia de los comunes | varios dueños gastan una existencia y sus R no pasan por ella |
  | esquivar las reglas | una regla empuja algo en un sentido y la respuesta de un actor, en el contrario |
  | perseguir la meta equivocada | una meta con `statedPurpose` distinto de `observedPurpose` |

- **Dónde intervenir**: los puntos de apalancamiento que hay en el mapa, del 2 (paradigmas) al 12 (parámetros), del más
  eficaz al menos. El nivel sale del tipo de cada pieza; `leverage` en la pieza o la conexión lo cambia y `buffer: true`
  marca una existencia que está para absorber golpes.
- **Propósito**: `statedPurpose` y `observedPurpose` salen juntos en el panel.
- **Ver como**, en el panel de un actor: ilumina con qué decide y sobre qué actúa, y cuenta lo que queda fuera de su vista.
- **Acumulado**: `aggregates: [{ "field": "dias", "label": "Plazo", "unit": "días" }]` suma un campo numérico de piezas y
  conexiones por el camino más largo, con el cálculo del camino crítico. El total va en la leyenda y lo que se lleva, en cada panel.
- **Impacto con signo**: el radio de impacto dice si cada pieza sube (▲), baja (▼) o depende del camino (±) cuando sube la de
  origen, y cuántos retrasos hay por medio (⧗).

`--check` enumera trampas, puntos y acumulados sin convertirlos en avisos. Desde JS: `g.systems` (`traps`, `leverage`, `aggregates`,
`show('trap:…')`) y `g.seeAs(id | null)`; sin montar nada, `GraphX.systems.analyze(spec)`. En una app con bundler,
`import 'graphx/fx'` y `import 'graphx/systems'`.

Ejemplos: `examples/systems/poblacion.json`, `inventario.json` y `bahia.json` (en inglés, `examples/en/systems/`).

### 8.3 · Equipos

`owners: { "pagos": { "label": "Equipo Pagos", "short": "PG", "color": "#8250df", "contact": "#pagos", "url": "https://…" } }`
en la raíz y `owner` en una pieza o un carril (lo heredan sus hijos). Cada tarjeta lleva las iniciales del
equipo sobre el icono; el panel, el equipo con su contacto; el tooltip, su nombre. «Equipos» en la barra filtra
por uno o varios (lo de otros equipos se apaga y las dependencias entre equipos quedan a media luz), incluye
«Sin equipo» para encontrar lo huérfano y colorea por equipo. Desde JS: `g.filterOwners(['pagos'])`, `g.colorOwners(true)`.

### 8.4 · Bloques ricos en el panel

`blocks: [ … ]` en una pieza añade al panel, debajo del resumen:

| `type` | Qué dibuja |
|---|---|
| `text` (`style`: `lead`, `muted`, `small`) · `heading` · `divider` | párrafos con **negrita**, *cursiva*, `código` y [enlaces](https://…) |
| `callout` (`tone`: `info`, `warn`, `good`, `crit`) · `quote` (`by`) | avisos y citas |
| `code` (`lang`) | código con resaltado ligero (JS, TS, SQL, Python, shell…) |
| `kv` · `list` (`ordered`) · `checklist` · `steps` (`done`, `active`, `todo`) · `badges` | pares, listas, tareas con su avance, pasos de un proceso, insignias |
| `table` (`columns`, `rows`; celdas `{ v, tone }`) | tabla con números alineados y estados en color |
| `stats` (`items`: `label`, `value`, `unit`, `change`, `good`, `spark`) · `spark` | cifras con su variación y su serie |
| `chart` (`kind`: `line`, `area`, `bar`, `stack`; `series`, `labels`, `unit`) | gráfico con rejilla, ejes, leyenda y tooltip por punto; se dibuja al abrir |
| `bars` · `progress` | un ranking y el avance por partes |
| `gauge` · `donut` · `kpi` · `dial` · `bullet` · `diverging` | las formas de gráfico (§7.1), dentro del panel |
| `timeseries` · `stat` · `bargauge` · `states` · `heatmap` · `histogram` · `datatable` · `logs` · `trace` · `funnel` · `scatter` · `slo` · `calendar` | los paneles de datos (§8.6), con cursor y tabla |
| `timeline` (`items`: `time`, `label`, `tone`) · `heatstrip` (`rows`, `labels`, `scheme`) | una línea de eventos y una tira de actividad |
| `image` (`src`: `data:image/…` o `https://`) | una imagen con pie |

Todo el texto se escapa y los colores y las URLs solo pasan si son válidos. Fuera de un diagrama:
`GraphX.fx.renderBlocks(blocks, { lang })` devuelve el HTML (dentro de un elemento con la clase `gx` para los tokens).

### 8.5 · Formas de Mermaid igual de ricas

Las formas (rombos, cilindros, hexágonos, círculos, baldosas, C4, tablas, notas) aceptan los mismos datos que
una tarjeta: `heat` (tiñe y pone la cifra), `owner` (sus iniciales), `alert` (el halo) y, en una franja debajo
con su sitio en el layout, `spark` y `progress`. Desde Mermaid, sin dejar de ser Mermaid válido:

```
api@{ shape: hex, label: "API", heat: 85, spark: "40 52 61 58", owner: busqueda, progress: 0.5 }
e1@{ rate: 900, speed: fast }
%% @gx { "owners": { "busqueda": { "label": "Equipo Búsqueda" } }, "fx": { "particles": true } }
%% @gx api { "blocks": [ { "type": "callout", "tone": "warn", "text": "Reindexado en curso" } ] }
```

Las claves de `@{…}` que Mermaid no conoce pasan a la pieza o a la arista; un comentario `%% @gx [id] {json}`
lleva JSON a la raíz (`fx`, `owners`, `timeline`, `statuses`, `tour`…) o a una pieza (`blocks`, `metrics`,
`links`…). Ver `examples/fx/arquitectura.mmd`.

### 8.6 · Paneles de datos

`graphx-panels.js` añade 13 formas y el layout `dashboard`. Los bundles lo llevan. Con los ficheros sueltos, cárgalo
después de `graphx-shapes.js` y `graphx-layouts.js` y antes de `graphx.js`; sin él, el resto funciona igual. Cada
forma vale también como `type` de un bloque de `blocks`, con los mismos campos.

**Comunes.** `unit`, `decimals`, `min`, `max`, `thresholds: [aviso, crítico]` (con `good: "high"` si lo bueno es lo
alto) y `target`. Las cifras se abrevian según la unidad y el idioma: `1850` con `unit: "ms"` es «1,85 s»; `3600000`,
«3,6M»; `bytes` pasa a KB, MB o GB; las monedas van donde toca. `tone` admite `ok`, `warn`, `crit`, `info` y `none`.
Un hueco en una serie es `null`: la línea se corta. Sin datos, el panel lo dice.

**Tiempo.** `from` (fecha) y `step` (`30s`, `5m`, `1h`, `1d` o milisegundos), o `times` con una fecha por muestra. Las
fechas sin zona se leen como están escritas. Sin tiempo, `labels` nombra cada muestra. Los paneles con el mismo tipo
de eje comparten el cursor.

| Forma | Campos propios |
|---|---|
| `timeseries` | `series: [{ label, values, color? }]` o `values`; `plot`: `line`, `area`, `stack`, `bars` o `step`; `stack: true` apila las barras; `annotations: [{ at, label, tone }]` marca un instante y `bands: [{ from, to, label, tone }]`, un intervalo. Cinco colores; de la sexta serie en adelante, gris |
| `stat` | `value` o `text` (con `tone`), `change` (%), `changeLabel`, `spark`, `subtitle` |
| `bargauge` | `items: [{ label, value, thresholds?, good? }]` |
| `states` | `tracks: [{ label, values: [estado…] }]` o `spans: [{ from, to, state }]`; `states: { clave: { label, tone \| color } }`; `plot: "status"` dibuja una casilla por muestra |
| `heatmap` | `cells: [[…]]` (la primera fila, arriba), `rowLabels`, `labels` o el eje de tiempo |
| `histogram` | `values` (con `bins`) o `buckets: [{ from?, to, count }]` (también `le`, como en Prometheus); `percentiles: [50, 95, 99]` |
| `datatable` | `columns: [{ key, label, type, unit, thresholds, good }]` con `type`: `text`, `number`, `bar`, `spark`, `status`, `color` o `delta`; `data`: objetos o listas. Si no caben todas las columnas, las que faltan se cuentan y siguen en la tabla del panel |
| `logs` | `lines: [{ time, level, source, text }]` o líneas de texto, de las que saca la hora y el nivel |
| `trace` | `spans: [{ id, parent, label, start, duration, service, error }]` en ms; `plot`: `waterfall` o `flame` |
| `funnel` | `items: [{ label, value }]`: señala la etapa donde más se pierde |
| `scatter` | `points: [{ x, y, label, group, size }]` o `[x, y]`; `xUnit`, `xLabel`, `yLabel`, `sizeUnit`, `sizeLabel` |
| `slo` | `value` y `target` en %, `window` (`30d`), `values` (% de presupuesto que queda en cada momento), `burn` (ritmo de consumo) |
| `calendar` | `days: { "AAAA-MM-DD": n }`, o `from` y `values` |

**Tablero.** `layout: { mode: "dashboard", gap, stackBelow }` coloca las piezas en doce columnas y llena el ancho del
visor, con alto automático. Cada pieza pide las suyas con `grid: { span, rows }` (o una posición con `c` y `r`); un grupo
es una sección con título. Por debajo de `stackBelow` (640 px) se apilan en una columna, con las cifras de dos en dos.
Las tarjetas y sus aristas conviven con los paneles.

```json
{ "layout": { "mode": "dashboard" },
  "nodes": [
    { "id": "lat", "label": "Latencia", "shape": "timeseries", "unit": "ms", "from": "2026-03-12", "step": "15m",
      "thresholds": [800, 1200], "grid": { "span": 8 }, "series": [{ "label": "p95", "values": [240, 260, 910, 380] }],
      "annotations": [{ "at": "2026-03-12T00:30", "label": "v183" }] },
    { "id": "uso", "label": "CPU", "shape": "stat", "value": 64, "unit": "%", "thresholds": [70, 90], "grid": { "span": 4 } }
  ] }
```

**En vivo.** `setData` admite `append`, que añade muestras y suelta las antiguas sin recolocar nada:

```js
g.setData({ nodes: { lat: { append: { values: { p95: 412 } } },        // una muestra por serie, por nombre o en orden
                     uso: { append: { value: 71 } },
                     reg: { append: { line: '14:52:03 error plazo agotado' } } } });
```

`window` fija cuántas muestras se conservan (por defecto, las que hubiera, 30 como mínimo; en un registro, 500 líneas).
Los cambios que llegan en el mismo fotograma se pintan una vez. En la línea de tiempo, una columna `id.serie` mueve el
valor de esa serie.

**Sin navegador.** `GraphX.panels.text(pieza, { lang, w })` devuelve el panel en líneas de texto (es lo que pinta el
terminal del mod) y `GraphX.panels.table(pieza, { lang })`, sus datos en tabla. Desde Mermaid, un panel se escribe en
`%% @gx id { "shape": "timeseries", … }`. `graphx-build.mjs` valida los campos y dice cuál falla y qué esperaba.
`node tools/verify-panels.mjs` lo comprueba todo. Ejemplos: `examples/panels/`.

## 9 · Verificar sin navegador

Para comprobar un diagrama sin abrirlo:

```bash
npm i                                       # instala jsdom (solo para verificar)
node tools/verify.mjs examples/pr-review-stack-202.html      # 67 comprobaciones
node tools/verify-fx.mjs                                     # los efectos (§8)
node tools/verify-tours.mjs                                  # los recorridos (§3.2)
node tools/verify-panels.mjs                                 # los paneles de datos (§8.6)
node tools/verify-packs.mjs                                  # los packs de dominio y sus reglas (§2.1)
node tools/verify-systems.mjs                                # trampas, dónde intervenir y acumulados (§8.2.2)
node tools/verify-layout.mjs                                 # el layout del grafo, los ejes y el ajuste al lienzo
node tools/snap-depth.mjs <página.html> 1 /tmp/d.svg [down]  # vuelca el SVG de un nivel (o la secuencia, si no hay grafo)
node tools/snapshot-svg.mjs /tmp/d.svg /tmp/d.png light|dark # lo rasteriza con rsvg-convert
```

Con Playwright, `node tools/audit-visual.mjs --views desktop,embed,mobile --sheet --out <dir>` abre cada ejemplo en un navegador de
verdad, mide el texto, lo que queda tapado, cortado o fuera, y guarda las capturas; `--baseline <json>` lo compara con otra pasada.

`verify.mjs` está cableado al ejemplo de la PR (ids y conteos): cópialo y adapta ids y cifras para
otro diagrama. El raster usa Helvetica y un estimador de ancho de texto; en el navegador se mide
con canvas, así que la tipografía real queda algo más compacta.

## 10 · Límites conocidos

- Una página con un grafo de ELK pesa ≈1,6 MB; con un layout propio, ≈0,4 MB (§1.1). Sin red funciona igual: todo va dentro.
- Por encima de ~300 piezas visibles a la vez el relayout deja de ser instantáneo; plega por nivel.
- Las aristas que cruzan muchos contenedores pueden dar rodeos: son decisiones de ELK.
- No hay edición visual: el JSON es la fuente de verdad.

## Procedencia

Construido en septiembre de 2026. Licencia de ELK: EPL-2.0 (https://eclipse.dev/elk).
