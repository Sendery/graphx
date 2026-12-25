---
name: graphx
description: Crea, explica y actualiza diagramas de GraphX en Claude Code y Terax. Úsala para arquitectura cloud, iconos y estilos de nodos, flujos, Mermaid, PlantUML, mapas de equipos, impacto de una PR, tableros con datos o una pizarra editable. Draw and explore diagrams, dashboards and architecture maps in Terax or Claude Code.
argument-hint: "[help | capacidades | terax | formas | iconos | efectos | acabados | lo que quieres dibujar · what to draw]"
---

# Diagramas con GraphX

Responde en el idioma de la persona y pasa `lang: "es"` o `"en"` al motor. Conserva el destino solicitado.

- **Terax** admite documentos GraphX, Mermaid, pizarras Excalidraw, vistas web y archivos. Para abrir, convertir, acoplar o actualizar un dibujo allí, lee [vistas de Terax](references/terax.md). Comprueba qué herramientas están conectadas. El acceso a Terax puede estar disponible aunque falte el mod.
- **Claude Code** usa `mcp__graphx-mod__*` para el panel del terminal, la app de escritorio y el visor web. En el terminal consulta `capabilities` para saber qué puede reproducir la sesión.
- Para **iconos, arquitectura, redes, efectos, acabados, equipos, módulos y leyendas**, lee [símbolos y lectura de una arquitectura](references/iconos.md). Incluye un JSON que se puede dibujar directamente.

## Argumentos

Con **`help`**, `ayuda` o `?` responde solo con la ayuda de abajo, en el idioma de la persona.

Cuando el argumento sea únicamente un tema, muestra el catálogo pedido sin abrir un lienzo. Acepta también el equivalente inglés. Con un encargo concreto, aplica la selección al diagrama. Por ejemplo, «efectos para esta red» pide trabajar sobre la red.

| Tema | Qué listar |
|---|---|
| `capacidades` | Usa [el catálogo](references/capacidades.md) y, si está conectada, la herramienta `capabilities`. Agrupa por diagramas, formas, símbolos, efectos, acabados, datos, navegación y exportación. Incluye las siete colecciones, los nombres de los efectos y acabados, los marcos de red, la leyenda y el minimapa. Indica qué admite la vista actual y cómo abrir las demás. |
| `terax` | Consulta [las vistas](references/terax.md). Incluye documentos, conversión, edición, exportación y vista web con el estudio de iconos. Si está conectado, consulta `sketch_library` y distingue sus tipos, formas y conexiones de los que proporciona el motor web. |
| `formas` | Lista las 85 formas por familia según [el catálogo](references/capacidades.md). Separa la forma de una pieza, su icono y el marco de un grupo. |
| `iconos` | Lista los 56 nombres agrupados por las siete colecciones de [iconos](references/iconos.md) y las 18 áreas de la biblioteca opcional, con sus cinco estilos. Incluye rangos, herencia de color y un ejemplo dentro de una tarjeta. |
| `efectos` | Consulta [iconos](references/iconos.md) y [datos y efectos](references/capacidades.md#datos-y-efectos). Lista los siete movimientos y cómo desactivarlos. Distingue `iconEffect` de `fx`, de las partículas en aristas y de las alertas. |
| `acabados` | Lista los seis [acabados](references/iconos.md), las cajas compatibles y cómo restaurar `flat`. Muestra un ejemplo de `callout` y uno de grupo `network`. |

- **Cualquier otro texto** → es lo que quiere dibujar o entender.
- **Nada** → ofrece en pocas líneas qué podrías dibujar de lo que tiene delante (y qué lo haría más útil: datos,
  equipos, un recorrido) y pregunta.
- **Un subcomando del mod** (`open`, `present`, `last`, `demo`, `caps`, `fx`, `export`, `clear`, `stop`, `image`, `raster`,
  `cells`) → es `/graphx-mod <subcomando>`; dilo y, si se puede con las herramientas, hazlo (`open` → la URL que da
  `view` con `image: false`; `present` → `guide` con `present: true`; `export` → `export`).
- **Una pregunta desde el lienzo**: el prompt empieza por «Sobre «X» (`id`) en el diagrama de GraphX…» o «About “X”
  (`id`) in the GraphX diagram…». Responde y señala en el lienzo: `guide` con `select`/`focus` en ese id, y `signs` si
  hay algo que dejar escrito.

### La ayuda (`/graphx help`)

```
GraphX · la skill (graphx): pídele a Claude diagramas en lenguaje normal
  /graphx <lo que quieres>   «la arquitectura de este repo», «explícame el login paso a paso»,
                              «el árbol del último commit», «el incidente de ayer, hora a hora»
  /graphx terax              vistas, pizarra, código fuente y actualización de documentos
  /graphx formas             85 formas por familia, desde UML hasta indicadores y notas
  /graphx iconos             56 símbolos en 7 colecciones, tamaño y color independientes
  /graphx efectos            órbita, destellos, pulso, radar, cometa, prisma y ondas
  /graphx acabados           3D, bajorrelieve, manuscrito, boceto, cristal y circuito
  /graphx capacidades        catálogo de piezas, conexiones, datos, interacción y exportación
  /graphx help               esta ayuda
En Terax puedes pedir un mapa navegable de equipos y módulos, un Mermaid editable,
una pizarra con flechas vinculadas, una comparación de commits o una vista web de Orbital.
Prueba «abre el estudio de iconos en Terax» o «dibuja el despliegue desde CI hasta una red
plegable con firewall y router, muestra equipos y módulos en la leyenda y pliega el minimapa».
Para paneles de datos puedes combinar diales con meta, cambios con signo, citas y dos series temporales.
Qué sabe hacer: grafos con carriles y niveles plegables, 18 tipos de Mermaid, UML y PlantUML, árboles de ficheros y diffs,
recorridos guiados y presentación, carteles, datos en vivo (calor, series, alertas, caudal, indicadores),
línea de tiempo, radio de impacto, equipos y efectos para presentar. Y Mermaid enriquecido que sigue siendo Mermaid.
El lienzo es del mod graphx-mod: /graphx-mod abre el panel, /graphx-mod open el navegador,
/graphx-mod help sus comandos y teclas.
/graphx-mod image abre la imagen nativa en un terminal compatible, /graphx-mod raster usa medios bloques
y /graphx-mod cells vuelve al lienzo interactivo.
```

```
GraphX · the skill (graphx): ask Claude for diagrams in plain language
  /graphx <what you want>    "this repo's architecture", "walk me through the login step by step",
                              "the tree of the last commit", "yesterday's incident, hour by hour"
  /graphx terax              views, whiteboard, source and document updates
  /graphx formas             85 shapes by family, from UML to charts and notes
  /graphx iconos             56 symbols in 7 sets with adjustable size and color
  /graphx efectos            orbit, spark, pulse, sonar, comet, prism and signal
  /graphx acabados           3D, sunken, handwritten, wireframe, glass and circuit
  /graphx capacidades        shapes, links, data, interaction and export options
  /graphx help               this help
In Terax you can request a team and module map, editable Mermaid, a whiteboard with connected
shapes, a commit comparison or an Orbital web preview. Try “open the icon studio in Terax” or
“map CI to a collapsible network with a firewall and router, show teams and modules in the legend
and tuck away the minimap”. Dashboards support target dials, signed changes and two time series.
What it can do: graphs with lanes and collapsible levels, 18 Mermaid types, UML and PlantUML, file trees and diffs,
guided tours and presentations, signs, live data (heat, series, alerts, flow rate, indicators),
a timeline, blast radius, teams and presentation effects. And enriched Mermaid that is still Mermaid.
The canvas belongs to the graphx-mod mod: /graphx-mod opens the panel, /graphx-mod open the browser,
/graphx-mod help lists its commands and keys.
/graphx-mod image opens the native image in a compatible terminal, /graphx-mod raster uses half blocks,
and /graphx-mod cells returns to the interactive canvas.
```

Adapta la ayuda a las herramientas conectadas. Si falta el mod en esta sesión, indica qué vistas siguen disponibles. Distingue la ausencia de herramientas de una instalación ausente.

## Cómo trabajar

Para Terax aplica la guía de vistas. Los nombres de herramienta de los pasos siguientes corresponden al mod de Claude.

1. **Entiende la pregunta antes que el dibujo.** ¿Qué tiene que poder contestar quien lo mire? (cómo está hecho, en
   qué orden pasa, qué falla, quién es dueño, qué cambió). Eso elige el tipo y lo que merece enriquecerse; lo demás
   sobra. Si la persona ya pidió una forma concreta, esa manda.
2. **Elige la forma.** Grafo de GraphX para arquitectura y dependencias (carriles, niveles plegables, datos);
   `sequenceDiagram` o `flows` para «quién llama a quién y en qué orden»; `stateDiagram` para ciclos de vida; **UML** (clases, componentes, despliegue, casos de uso: `shape` + `rel`, o un `.puml`
   convertido) para diseño; `gantt`
   para planes; `paths` para un repo o un diff; el resto de Mermaid para lo suyo. `capabilities` lo resume con lo que
   sabe pintar este terminal. Para ideas: [patrones](references/patrones.md) (recetas, no obligatorias).
3. **Dibuja** con `show` (`spec`, `mermaid`, `paths`, `tree_text` o `file`). Etiquetas de ≤ 24 caracteres y un
   `summary` en cada pieza: en el terminal cada caja mide lo que su texto. Si parte de un Mermaid de la persona,
   **respeta su Mermaid** y enriquécelo según [las reglas de Mermaid](references/mermaid.md).
4. **Constrúyelo al hablar** con `patch` (`add`, `update`, `remove`, `set`) en vez de rehacerlo con `show`: la vista,
   los carteles y el recorrido se conservan.
5. **Guía**: `guide` con un recorrido de 3–6 pasos (cada `body`: qué pasa, qué viaja, qué lo dispara), `focus`,
   `trace`, `blast`, `flow`, `owners`, `timeline`; `present: true` para presentarlo. `signs`: pocos carteles (riesgos,
   decisiones, preguntas). Si el mapa contesta varias preguntas, `tours` en el JSON y `guide` con `tour: <id>`. Antes de
   escribir un recorrido, lee [recorridos](references/recorridos.md).
6. **Datos**: `data` cambia calor, series, progreso, alertas, valores y caudal en vivo sin recolocar. Qué hay y en qué
   formato: [capacidades](references/capacidades.md).
7. **Comprueba** con `view` (`text: true`: el panel del terminal tal como lo ve la persona; la imagen: el motor).
8. **Cierra** con una línea: `/graphx-mod` reabre el panel (le da el teclado; `Esc` lo devuelve) y
   `/graphx-mod open` lo abre en el navegador. Si dejaste algo que la persona hace mejor con el teclado (reproducir la
   línea de tiempo `y`, «▶ Flujo» `f`, equipos `e`), díselo.

**Enriquecer sin forzar.** Los datos, los efectos y los patrones son un menú: úsalos cuando contesten la pregunta
de la persona o cuando los pida. Un diagrama claro sin efectos es mejor que uno recargado. Cuando enriquezcas, sé
honesto con los datos: no inventes cifras; si son ilustrativas, dilo en el `summary` o en un cartel.

## Sin el mod

Si Terax está conectado, utiliza su vista más apropiada siguiendo [vistas de Terax](references/terax.md). Si tampoco está disponible, elige el formato que conserve mejor la intención.

- **Un bloque ```` ```mermaid ````** enriquecido según [las reglas](references/mermaid.md): es Mermaid válido en
  cualquier sitio y, con el mod, se dibuja con GraphX en el transcript.
- **Una página navegable** si el repositorio de GraphX está en disco (`graphx-build.mjs`): escribe el spec (o el
  `.mmd`) y `node graphx-build.mjs <fichero> --out <página>.html` da una página autocontenida (publicable como
  Artifact).

Explica cómo abrir el resultado en el destino elegido.

## Referencias

- [references/iconos.md](references/iconos.md) — los siete juegos, color, tamaño, animación, acabados, redes y leyendas.
- [references/terax.md](references/terax.md) — vistas, estudio de iconos, edición y exportación.

- [references/mermaid.md](references/mermaid.md) — **cómo enriquecer un Mermaid**: qué va en `id@{…}`, qué en
  `%% @gx`, en qué tipos funciona cada cosa y los errores típicos. Léela antes de escribir Mermaid enriquecido.
- [references/capacidades.md](references/capacidades.md) — el catálogo: tipos, formas, aristas, bloques del panel,
  datos y efectos, navegación, con sus campos.
- [references/paquetes.md](references/paquetes.md) — los packs de dominio (proceso, sistemas, negocio, árbol, conceptos) y cómo
  pasar de un texto a un mapa. Léela cuando el tema no sea software o la fuente sea una entrevista, un memo o un ensayo.
- [references/patrones.md](references/patrones.md) — recetas de diseño (mapa de servicios, postmortem, pipeline,
  clúster, CI/CD, proceso, revisión de PR…), un catálogo de perspectivas para documentar un sistema y el **atlas**
  (varias perspectivas del mismo sistema en una página). Inspiración para proponer, nunca un molde.
- [references/recorridos.md](references/recorridos.md) — cómo escribir un recorrido que se entienda: qué preguntas
  contestar, cómo es un paso, la versión fácil y los errores típicos.
- `reference` (herramienta del mod) — la chuleta del formato JSON.
