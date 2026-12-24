# Efectos y datos en vivo

`graphx-fx.js` es un módulo opcional: si está cargado (los dos bundles de `dist/` lo llevan), el motor lo
engancha; si no, nada cambia. Este documento los clasifica por lo que hacen, dice qué pide cada uno y cómo
se configura. Lo que se puede dibujar está en [catalogo.md](catalogo.md).

- [Cómo se configura](#cómo-se-configura)
- [1. Lo dibujan los datos](#1-lo-dibujan-los-datos): partículas, calor, series y progreso, alertas, equipos, bloques, línea de tiempo, formas con datos, señales, camino crítico, antes y después
- [2. Responde al lector](#2-responde-al-lector): ondas, impacto, ▶ Flujo, marcha al pasar, foco
- [3. Ayuda a leer](#3-ayuda-a-leer): zoom semántico, retícula viva, vecindad, minimapa plegable
- [4. Estilo y presentación](#4-estilo-y-presentación): cascada, brillo, degradado, colores automáticos, pieles, trazo a mano
- [5. Temas](#5-temas): doce temas completos, el de tu marca, selector y contraste
- [Datos en vivo desde JS](#datos-en-vivo-desde-js) · [Recetas](#recetas) · [Coste y accesibilidad](#coste-y-accesibilidad)

## Cómo se configura

`fx` va en la raíz del JSON, en las opciones de montaje o en el atributo `data-fx` de la página. Las capas
se aplican en ese orden y la última manda: quien monta el diagrama puede apagar lo que pide el JSON.

```json
"fx": false                                    // nada: el diagrama exactamente como sin el módulo
"fx": "vivid"                                  // un preset
"fx": { "preset": "neon", "glow": false, "heat": { "label": "Latencia p95", "unit": "ms" } }
```

```js
GraphX.mount(el, spec, { fx: 'off' });         // la página manda sobre el JSON
```

| Preset | Qué enciende |
|---|---|
| *(sin `fx`)* · `calm` | las mejoras discretas (ondas, marcha al pasar, retícula, zoom semántico, impacto, minimapa plegable) y lo que piden los datos |
| `vivid` | además partículas en lo animado y lo principal, cascada, foco, brillo, degradado, colores automáticos y «▶ Flujo» |
| `neon` · `blueprint` · `glass` | `vivid` con su piel |
| `present` | foco, cascada, partículas y brillo, para presentar |
| `off` · `false` | nada |

Cada efecto también se enciende o se apaga por su clave (`{ "glow": false }`). La tabla completa de claves y
valores por defecto está en el [referencia, §8](referencia.md#8--efectos-y-datos-en-vivo-graphx-fxjs).

---

## 1. Lo dibujan los datos

Se encienden solos cuando el JSON trae el dato y no se ven si no lo trae. Son la parte útil para
representar información: el mismo diagrama pasa de mapa a cuadro de mando.

### Partículas

| Clave | Pide | Por defecto |
|---|---|---|
| `particles` | `rate` en la arista (y, con `true`, también las `animated` y las `hero`) | solo las aristas con `rate` |

Viajan por la arista en su sentido; su densidad y su velocidad crecen con el caudal relativo. `speed`
(`fast`, `slow` o un factor) las acelera o las frena. Hay un presupuesto (`{ max: 260 }`): primero las
aristas que cuentan la historia. Se paran fuera de pantalla.

![Partículas por caudal, en oscuro](img/fx-particulas.webp)

### Mapa de calor

| Clave | Pide | Por defecto |
|---|---|---|
| `heat` | `heat` en la pieza, o una métrica: `{ metric: "p95" }` lee `metrics` | si hay datos |

Tiñe cada pieza con una escala continua y pone su cifra en una pastilla sobre el borde. `{ label, unit,
domain: [min, max], scheme, invert, rollup }`: escalas `traffic` (salud: verde → rojo), `heat`, `cool`,
`viridis`, `magma` o una lista de colores. Un contenedor plegado toma el máximo de lo que lleva dentro
(`rollup: "max" | "avg" | "sum" | false`). La escala aparece en el lienzo, en la leyenda y en el minimapa.

### Serie y progreso

| Clave | Pide | Por defecto |
|---|---|---|
| `spark` · `progress` | `spark: [números]` + `unit`; `progress` de 0 a 1 (o 0–100) | si hay datos |

La serie, como sparkline con su último valor bajo el subtítulo (la tarjeta crece lo justo). El progreso,
como un anillo alrededor del icono, verde al completarse.

### Alertas

| Clave | Pide | Por defecto |
|---|---|---|
| `alerts` | `alert: "crit" \| "warn" \| "info" \| "ok"`, o un estado de `statuses` con `pulse: true` | si hay datos |

Un halo que late alrededor de la pieza, del color de su gravedad.

![Calor, serie, progreso, alerta y equipo en las tarjetas](img/fx-calor-tarjetas.webp)

### Equipos

| Clave | Pide | Por defecto |
|---|---|---|
| `owners` | `owners: { id: { label, short, color, contact, url } }` en la raíz y `owner` en piezas o carriles (lo heredan sus hijos) | si hay datos |

Las iniciales del equipo sobre el icono, su nombre en el tooltip y su contacto en el panel. «Equipos» en
la barra filtra por uno o varios (lo de otros equipos se apaga; las dependencias entre equipos quedan a media
luz), encuentra lo que no tiene dueño («Sin equipo») y colorea por equipo.

![Filtrar por un equipo](img/demo-equipos.webp)

### Bloques

| Clave | Pide | Por defecto |
|---|---|---|
| `blocks` | `blocks: [{ type, … }]` en la pieza | si hay datos |

24 tipos de contenido para el panel: texto con formato, avisos, código resaltado, tablas, cifras con su
variación, gráficos de líneas, áreas y barras, rankings, gauge, donut, checklists, pasos, eventos y
actividad. Ver el [catálogo](catalogo.md#7-bloques-del-panel).

![Un panel con bloques](img/demo-panel.webp)

### Línea de tiempo

| Clave | Pide | Por defecto |
|---|---|---|
| `timeline` | `timeline: { data: "TSV o CSV", events, label, step, window, start }` en la raíz | si hay datos |

Una banda bajo el lienzo: la actividad total (la suma de los caudales), una tira de calor por pieza, los
eventos marcados y un cursor que se arrastra. Reproducir (1×, 2×, 4×) aplica cada fila con `setData`: el
diagrama entero se mueve con el día. Cruzar un evento lo anuncia y hace latir sus piezas.

![La línea de tiempo en el incidente de las 13:00](img/demo-tiempo.webp)

**De una consulta al diagrama.** La tabla puede venir en formato ancho (una columna por serie,
`<id>.<campo>`) o largo (`time · id · field · value`, lo que devuelve un `GROUP BY`):

```csv
time,id,field,value
02:00,limpieza,heat,6.2
02:00,ing-clean,rate,840
02:10,limpieza,heat,6.9
```

```bash
node tools/timeline.mjs examples/fx/pipeline-datos.json datos.csv --events eventos.tsv
```

`tools/timeline.mjs` comprueba que cada serie apunte a una pieza o arista y escribe la tabla en `timeline`.
Campos: `heat`, `rate`, `value`, `progress`, `change`, `spark` (ventana de las últimas `window` filas),
`weight`, `alert`. La fila de partida (`start: "end" | "start"`) se aplica antes del primer layout.

### Formas de Mermaid con datos

| Clave | Pide | Por defecto |
|---|---|---|
| `attach` | `spark` o `progress` en una forma de flujo, baldosa, C4, tabla o nota | sí |

Las formas reciben los mismos datos que una tarjeta: calor, equipo y alerta sobre el contorno; la serie y
el progreso en una franja debajo, con su sitio en el layout. Desde Mermaid, sin dejar de ser Mermaid válido:

```
api@{ shape: hex, label: "API", heat: 85, spark: "40 52 61 58", owner: busqueda, progress: 0.5 }
e1@{ rate: 900, speed: fast }
%% @gx { "owners": { "busqueda": { "label": "Equipo Búsqueda" } }, "fx": { "particles": true } }
%% @gx api { "blocks": [ { "type": "callout", "tone": "warn", "text": "Reindexado en curso" } ] }
```

![Formas de Mermaid con sus datos](img/fx-formas-mermaid.webp)

### Señales

Marcas que salen de un campo de la pieza o de la conexión. Cada una lleva su texto en una pastilla, su
explicación al pasar por encima y su frase para el lector de pantalla. Se apagan juntas con `signals: false`.

| Dato | Dónde | Qué se ve |
|---|---|---|
| `progress` (0 a 1, o 0 a 100) | conexión | la línea se llena hasta ese punto; al 100 % se cierra con ✓ |
| `latency` (ms) | conexión | un paquete que tarda en cruzar lo que le toca: la más lenta del diagrama, 6 s; las demás, en proporción |
| `retry` (n) | conexión | el paquete rebota antes de llegar, `↻ n` |
| `error` (`true`, un número o `"503"`) | conexión | línea roja y `✕ 503`; el paquete no llega |
| `queue` (n, o `{ value, max }`) | pieza o conexión | cinco celdas que se llenan; ámbar desde el 70 %, rojo desde el 90 % |
| `age` (`"15m"`, o segundos) · `updatedAt` (fecha) | pieza | cuánto hace del último dato; pasado `freshness.max`, la tarjeta se apaga y su borde se parte |
| `protocol` | conexión | un trazo por protocolo, con su entrada en la leyenda; `fx.protocol: { "grpc": "8 3" }` lo cambia |

![Las señales, cada una con su campo](img/fx-senales.webp)

```json
"fx": { "freshness": { "max": "1h" } },
"nodes": [ { "id": "cola", "label": "Envíos", "queue": { "value": 930, "max": 1000 }, "age": "2m" } ],
"edges": [ { "from": "api", "to": "correo", "protocol": "smtp", "error": "421" } ]
```

`freshness.now` fija la hora de referencia, para un documento que no debe envejecer. En Mermaid:
`cola@{ shape: das, label: "Envíos", queue: "930/1000", age: "2m" }`.

### Camino crítico

`critical` (no por defecto): `true`, o `{ "by": "duration" | "latency", "unit": "ms" }`. Marca la cadena de
piezas y conexiones que más suma, y escribe el total al final. `g.critical(false)` lo quita y
`g.criticalPath()` devuelve `{ by, nodes, edges, total, text }` sin pintar nada. Una conexión que cierra un ciclo no cuenta.

### Antes y después, y lo recién cambiado

- `before: { "queue": 80 }` en una pieza o una conexión guarda su valor anterior. Con alguno presente sale el
  conmutador «Antes · Después» sobre el lienzo, y cada pieza cambiada lleva su diferencia (▲ 200 %).
  `compare: { control: false }` deja solo `g.compare('before')`.
- `g.setData(datos, { highlight: true })` rodea lo que acaba de cambiar, con su diferencia, durante ocho
  segundos (`hold`, en ms). `changes: true` lo hace en todas las actualizaciones.

Ejemplo con todas: [señales](../examples/fx/senales.json).

---

## 2. Responde al lector

Efectos que aparecen cuando el lector hace algo. Dan sentido a la interacción: dicen qué está conectado
con qué, en qué sentido y hasta dónde llega.

### Ondas

`waves` (sí por defecto). Una onda que recorre el grafo salto a salto: un salto al seleccionar, todos al
trazar «de qué depende» (a favor de las aristas) o «qué depende de esto» (a contracorriente), y las aristas
de cada paso del recorrido.

![Trazar las dependencias de la pasarela](img/fx-ondas.webp)

### Impacto

`blast` (sí por defecto). «✺ Impacto» en el panel, o `g.blast(id)`: qué deja de funcionar si esa pieza
falla. Anillos por salto con su recuento, piezas teñidas por distancia (rojo, naranja, ámbar) y, en el
panel, cuántas piezas, cuántos saltos y qué equipos toca. En una llamada (`call`, `http`, `rpc`, `data`…)
el fallo sube hacia quien llama; en un `event`, `queue` o `async` baja hacia quien consume.
`{ mode: "auto" | "callers" | "downstream" | "both" }` lo cambia.

![El impacto de Antifraude](img/demo-impacto.webp)

### ▶ Flujo

`play` (no por defecto; sí en los flowchart y los diagramas de estados convertidos de Mermaid). Un botón
que lanza una onda desde los orígenes del grafo: lo que aún no ha alcanzado espera apagado.
`{ hop, loop, from }`; `g.playFlow()` desde JS.

![▶ Flujo a mitad de recorrido](img/fx-flujo.webp)

### Marcha al pasar y foco

- `hoverFlow` (sí): al pasar por una pieza, sus conexiones iluminadas marchan en su sentido.
- `spotlight` (no): atenúa lo que rodea a la pieza seleccionada o a lo que enseña el paso del recorrido.

![El foco sobre Checkout](img/fx-foco.webp)

---

## 3. Ayuda a leer

Mejoras discretas para cualquier diagrama, encendidas por defecto.

| Efecto | Clave | Qué hace |
|---|---|---|
| Zoom semántico | `lod` (`{ k: 0.4 }`) | por debajo de ese zoom, los nombres de los contenedores abiertos crecen hasta leerse y las etiquetas pequeñas se ocultan |
| Retícula viva | `grid` | el fondo de puntos se mueve y se escala con la cámara |
| Vecindad | (motor) | entradas y salidas en el panel como mini-grafo, la lista plegada |
| Minimapa plegable | (motor) | cerrado, una pestaña en el borde; al pasar se despliega y la chincheta lo fija |

![Zoom semántico en una PR de 73 piezas](img/fx-zoom-semantico.webp)

![El minimapa desplegado desde su pestaña](img/fx-minimapa.webp)

---

## 4. Estilo y presentación

Apagados por defecto: cambian el aspecto, así que se piden (o vienen en un preset).

| Efecto | Clave | Qué hace |
|---|---|---|
| Cascada | `entrance: "cascade"` | al abrir, las piezas entran en orden de lectura y las aristas detrás |
| Brillo | `glow` | halo en las aristas principales e iluminadas y en la selección |
| Degradado | `gradient` | cada arista va del color de su origen al de su destino |
| Colores automáticos | `autoColor: "auto" \| "lanes" \| "groups" \| "kinds" \| "owners" \| "depth" \| "nodes"` | la paleta donde no hay color (no en un diff): por carril, grupo, tipo, equipo, nivel o pieza. Sin decir nada, `auto` si hay un tema de la casa puesto y el JSON no trae colores |
| Pieles | `skin: "neon" \| "blueprint" \| "glass"` | el diagrama entero con otra identidad |
| Trazo a mano | `sketch` | el contorno tiembla; lo enciende `look: handDrawn` de Mermaid |

| neon | blueprint | glass |
|---|---|---|
| ![neon](img/fx-piel-neon.webp) | ![blueprint](img/fx-piel-blueprint.webp) | ![glass](img/fx-piel-glass.webp) |

![Trazo a mano con el tema forest de Mermaid](img/fx-trazo-mano.webp)

---

## 5. Temas

Un tema cambia el diagrama entero: fondo del lienzo, tipografía (de sistema), radios, grosor, sombra, paleta,
cabeceras de grupo, conexiones y etiquetas. Todos tienen versión clara y oscura y siguen a la página.

```json
"theme": "atardecer"
"theme": { "name": "menta", "radius": 6, "canvas": "plain", "mode": "dark" }
"theme": { "brand": ["#6b2fd6", "#ff7a00"], "base": "nordico" }
```

| Tema (en inglés) | Carácter |
|---|---|
| `editorial` | papel cálido, serifa y filetes finos |
| `milimetrado` (`graph-paper`) | cuadrícula de delineante, rotulación técnica y lápiz rojo |
| `atardecer` (`sunset`) | coral, magenta y violeta en degradado |
| `menta` (`mint`) | fresco y redondeado, con rellenos suaves |
| `pizarra` (`chalkboard`) | rotulador sobre pizarra blanca; tiza en la verde |
| `terminal` | monoespaciada y vídeo inverso |
| `pop` | contornos negros, sombra dura y color a manchas |
| `metro` (`subway`) | líneas gruesas del color de su origen |
| `nordico` (`nordic`) | sin contornos: planos de color apagado |
| `contraste` (`high-contrast`) | texto a 7:1 y trazo grueso |
| `daltonismo` (`colorblind`) | paleta que se distingue con protanopia, deuteranopia y tritanopia |
| `impresion` (`print`) | blanco y tinta, también en una impresora en blanco y negro |

![Los doce temas en claro](img/temas-claro.webp)

![Los doce temas en oscuro](img/temas-oscuro.webp)

`neon`, `blueprint`, `glass` y `orbital` también valen como `theme`, y `fx.skin` sigue igual. Un `theme` con
solo tokens (`{ "accent": "#0b6e8c" }`) hace lo de siempre.

**A medida.** Sobre cualquiera: `font`, `radius`, `stroke`, `edgeWidth`, `tint` (0 a 0,6), `canvas` (`dots`,
`plain`, `mm`, `glow`, `smudge`, `scan`, `halftone`), `head` (`band`, `solid`, `rule`, `none`), `edges` (`plain`,
`source`, `gradient`), `labels` (`pill`, `box`, `plain`), `mode`, `colors: "keep"` (respeta los colores del JSON tal
cual) y `light`/`dark` con los tokens de siempre.

**Con tu marca.** De dos a cuatro colores en `brand`; `base` presta la forma de otro tema. Los fondos, el texto y el
resto de la paleta se calculan. Si un color no llega al contraste, se ajusta su claridad y se conserva el tono.

**Contraste.** El texto llega a 4,5:1 sobre su fondo (7:1 en `contraste`) y las líneas y los colores a 3:1,
calculado al resolver el tema. Los colores que trae el JSON también se ajustan, salvo con `colors: "keep"`.
`GraphX.themes.check(tema)` devuelve lo que no cumple, y `npm run verify:themes` lo comprueba en los doce y en
marcas difíciles.

**En vivo.**

```js
await g.setTheme('pizarra');            // o un objeto, o null para volver al de siempre
g.theme;                                // "pizarra"; al cambiar, el evento gx:theme
g.mountThemePicker(document.querySelector('#temas'), { names: ['graphx', 'menta', 'pop'] });
GraphX.themes.define('acme', { brand: ['#0a5', '#fc0'], label: 'Acme' });
GraphX.themes.list('es');               // nombre, etiqueta, descripción, colores y tipografía de cada uno
```

Las páginas que llevan el módulo de temas muestran ese mismo selector en «Vista» → «Aspecto»; `themePicker: false`
(en el JSON o en las opciones de `mount`) lo quita. Para añadir el módulo a una página sin tema: `--with themes`.

El estudio, con los seis tipos de diagrama, el tema de tu marca y el contraste medido, es una página
autocontenida: `node examples/temas/build.mjs estudio.html` (`--lang en` para inglés).

**Lo que se dejó fuera** por no decir nada del diagrama: confeti al entregar, tarjetas que respiran, fondos en
movimiento, brillos que recorren los bordes y conexiones que vibran por latencia.

---

## Datos en vivo desde JS

```js
const g = GraphX.mount(el, spec, { fx: 'vivid' });
g.setData({ nodes: { pagos: { heat: 180, progress: .9 } }, edges: { 'e-co-pay': { rate: 240 } } });
g.timeline.seek('13:00'); g.timeline.play(); g.timeline.pause();
g.blast('antifraude'); g.clearBlast();
g.filterOwners(['pagos']); g.colorOwners(true);
g.playFlow({ from: 'web' }); g.stopFlow();
```

`setData` rehace cada pieza en su sitio y la anima de un dibujo al siguiente: las cifras cuentan, las
series y los arcos se deslizan y el color de calor transita. Si el cambio mueve el layout (una etiqueta,
una serie nueva), recoloca.

## Recetas

| Quiero… | Cómo |
|---|---|
| un mapa de servicios que se lea como un cuadro de mando | `heat` con `scheme: "traffic"`, `rate` en las aristas, `spark` en las piezas clave y tres piezas `kpi`/`gauge`/`donut` en un carril «Indicadores» ([software](../examples/fx/software.json)) |
| reproducir un día o un incidente | una tabla TSV/CSV en `timeline` con `events` ([postmortem](../examples/fx/postmortem.json), [pipeline](../examples/fx/pipeline-datos.json)) |
| saber qué se cae si algo falla | nada: «✺ Impacto» está en el panel; tipa bien las aristas (`event` frente a `call`) |
| repartir responsabilidades | `owners` + `owner` en carriles o piezas; «Equipos» filtra y colorea |
| explicar una pieza en profundidad | `blocks` con su runbook, sus SLO, su código y sus gráficas |
| enriquecer un Mermaid existente | `@{ heat, spark, owner, progress }` y `%% @gx` ([CI/CD](../examples/fx/ci-cd.mmd)) |
| presentar | `fx: "present"` y un `tour` |
| ver qué está fallando ahora mismo | `error`, `retry` y `queue` en su sitio y `freshness.max` ([señales](../examples/fx/senales.json)) |
| saber qué acorta el plazo | `duration` en las piezas y `fx: { "critical": true }` |
| el diagrama con los colores de la casa | `theme: { "brand": ["#…", "#…"] }` |
| que no se mueva nada | `fx: false`, o el sistema con `prefers-reduced-motion` |

## Coste y accesibilidad

- `graphx-fx.min.js` pesa 124 KB (42 KB con gzip) y `graphx-themes.min.js`, 35 KB (14 KB). Traen sus estilos. Sin ellos, el motor es el de siempre.
- Las partículas y los paquetes de las señales usan SMIL (`animateMotion`), se paran fuera de pantalla y comparten un presupuesto.
- Los temas no usan filtros SVG: la sombra es una segunda forma y el fondo, un degradado CSS del lienzo.
- Con `prefers-reduced-motion` no hay partículas, paquetes, ondas, cascada ni latidos; los datos se siguen viendo, con su pastilla.
- El color nunca es el único canal: el calor lleva su cifra, la alerta su texto en el tooltip y el impacto su recuento.
