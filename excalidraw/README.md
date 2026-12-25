# Biblioteca de Excalidraw

Las piezas de GraphX como elementos nativos de Excalidraw: textos que se editan, colores que se cambian, tarjetas que se
estiran y flechas que se enganchan. Sirve para bocetar un diagrama a mano con el mismo aspecto que tendrá en GraphX. Los
ficheros los genera `npm run excalidraw` a partir del motor, así que no se editan a mano.

## Importar

1. Abre Excalidraw y pulsa **Biblioteca**.
2. En el menú `⋮` del panel, elige **Abrir** y selecciona `graphx.excalidrawlib`.
3. Repite con los ficheros complementarios que necesites. Se añaden a lo que ya haya.

Una escena de `examples/` se abre con **Menú → Abrir**. Con el modo oscuro de Excalidraw no hace falta otra biblioteca: el
propio editor oscurece las piezas. `examples/arquitectura.excalidraw` ya es oscura: mírala con el modo claro.

## Ficheros

| Fichero | Piezas | Peso (gzip) | Qué lleva |
|---|---|---|---|
| `graphx.excalidrawlib` | 220 | 1,1 MB (86 KB) | tarjetas con sus estados, las 85 formas, los 13 paneles, conexiones, relaciones de UML, puntas, contenedores, carriles, secuencia, cuatro plantillas, leyenda y paleta |
| `graphx-tarjetas.excalidrawlib` | 55 | 0,3 MB (21 KB) | una tarjeta por cada tipo (`kind`), los acabados y los estilos de icono |
| `graphx-plantillas.excalidrawlib` | 15 | 0,6 MB (47 KB) | diagramas enteros: ER, C4, estados, Git, Gantt, cronología, viaje, kanban, Sankey, treemap, bucles, blueprint, Wardley e interesados |
| `graphx-iconos.excalidrawlib` | 200 | 1,3 MB (104 KB) | 144 iconos elegidos de las 18 áreas y los 56 emblemas |
| `graphx-temas.excalidrawlib` | 24 | 1 MB (65 KB) | los 12 temas, en claro y oscuro, con cada color escrito |
| `graphx-packs.excalidrawlib` | 78 | 0,3 MB (19 KB) | los tipos de los packs de dominio de proceso, negocio, sistemas, argumento y árbol de metas: una tarjeta por pieza y una flecha por conexión, con su trazo y su signo |
| `graphx-agent-flow.excalidrawlib` | 34 | 0,2 MB (17 KB) | tarjetas, fichas, resúmenes, coordinador, rama, relaciones y marcas de estado de Agent Flow |

Todo junto son 626 piezas. El panel de Excalidraw 0.18 las enseña en miniatura y sin su nombre, de modo que una lista tan larga
cuesta de recorrer. Por eso el fichero principal lleva lo que hace falta para componer cualquier diagrama y el resto va aparte: lo que
repite una pieza cambiando solo el icono o el color, los diagramas ya montados y lo que usa un solo producto.

La biblioteca no forma parte de `dist/` ni la carga ninguna página: no añade peso a GraphX.

## Usar las piezas

- **Tarjetas, formas y paneles** son un grupo: un clic los mueve enteros y un doble clic entra a editar un texto o un color.
- **Conexiones** van sueltas para poder arrastrar sus extremos hasta una pieza; al soltarlos, quedan enganchados. Las marcas
  (latencia, cardinalidad, signo…) son otro grupo, que se coloca al lado.
- **Participantes de secuencia**: su línea de vida es parte del grupo; un doble clic entra en él para alargarla. En las escenas y
  en la plantilla, cada mensaje se engancha a un punto invisible de esa línea y sigue horizontal al mover al participante. Uno
  que añadas a mano se engancha a la línea entera y puede inclinarse.
- **Tablero**: `Plantilla · Rejilla de 12 columnas` marca dónde empieza y acaba cada columna. Bórrala al terminar.

## Correspondencia

Cuando una pieza tiene clave en GraphX, su nombre termina con ella entre paréntesis. El identificador, estable entre
regeneraciones, está en el campo `id` de la pieza; `customData.graphx` dice de qué pieza es cada grupo de una escena.

| En GraphX | Piezas | Identificador |
|---|---|---|
| nodo sin `shape` | Tarjeta · … | `tarjeta/<kind>` |
| `delta`, `alert`, `heat`, `spark`, `progress`, `owner`, `queue`, `age`, `links`, `notes`, `files` | Tarjeta · Añadida, Alerta crítica, Con avance… | `tarjeta/<estado>` |
| `finish` · `iconStyle` | Acabado · … · Estilo de icono · … | `acabado/<finish>` · `estilo-icono/<iconStyle>` |
| `shape` | Flujo, Texto, Marcas, Git, Datos, UML, C4, Nube, Planificación y Ficheros · … | `forma/<shape>` |
| `shape` de un panel de datos | Panel · … | `panel/<shape>`, y `panel/stat-bien`, `-critica` y `-texto` |
| arista: `kind` | Conexión · Llamada, HTTP, Evento… | `conexion/<kind>` |
| arista: `emphasis`, `line`, `delta`, `tail`, `latency`, `retry`, `error`, `progress`, `queue`, `polarity`, `delay`, `headLabel` | Conexión · Principal, Con latencia, Camino crítico… | `conexion/<estado>` |
| arista: `rel` | UML · Herencia, Composición… | `relacion/<rel>` |
| arista: `head` y `tail` | Punta · … | `punta/<marcador>` |
| contenedor · `frame` | Contenedor · Grupo, Paquete, Red… | `marco/grupo` · `marco/<frame>` |
| `lanes` | Contenedor · Carril vertical y horizontal | `marco/carril-vertical` · `marco/carril-horizontal` |
| `flows`: participantes | Secuencia · Participante, Actor, Base de datos | `secuencia/participante…` |
| `flows`: mensajes, notas, fases y cajas | Secuencia · Mensaje síncrono, Nota… | `secuencia/mensaje-<kind>`, `/nota`, `/fase`, `/caja` |
| `flows`: `block` | Secuencia · Bucle, Alternativa… | `secuencia/marco-<block>` |
| `layout.mode: "dashboard"` | Plantilla · Tablero y Rejilla de 12 columnas | `plantilla/tablero` · `plantilla/rejilla` |
| `GraphX.iconLib` · emblemas | área · nombre (clave) · Emblema · … | `icono/<nombre>` · `emblema/<nombre>` |
| `GraphX.themes` | Tema · …, claro u oscuro | `tema/<tema>-claro` · `tema/<tema>-oscuro` |
| `pack`: tipos de pieza y de conexión | Proceso, Negocio, Sistemas, Argumento y Árbol de metas · … | `pack/<pack>-<kind>` · `pack/<pack>-conexion-<kind>` |
| Agent Flow | Agente (300×152), Ficha (228×96), Resumen de rama (620×344), Coordinador, Marca de estado… | `agente/…` |

## Ejemplos

Las escenas de `examples/` usan solo piezas de la biblioteca y reproducen un ejemplo de GraphX:

| Escena | Sale de |
|---|---|
| `arquitectura.excalidraw` | `examples/fx/arquitectura.json` |
| `clases.excalidraw` | `examples/uml/clases.json` |
| `secuencia.excalidraw` | `examples/mermaid/sequence.mmd` |
| `tablero.excalidraw` | `examples/panels/servicio.json` |
| `senales.excalidraw` | `examples/fx/senales.json` |
| `sistemas.excalidraw` | `examples/systems/poblacion.json` |
| `agent-flow.excalidraw` | `examples/agent-flow.json` |

## Diferencias conocidas

**Texto.** Excalidraw no tiene negrita, cursiva ni espaciado entre letras: la jerarquía la dan el tamaño y el color. Las letras
son Nunito y Cascadia, no las del sistema.

**Color.** Los degradados pasan a un color liso y no hay sombras ni brillos. El fondo punteado del lienzo tampoco se copia. Una
esquina redondeada llega como mucho a la cuarta parte del lado, así que las pastillas quedan algo menos redondas.

**Conexiones.**
- Las puntas son mayores que en GraphX y encogen si el último tramo es corto. En los codos muy cerrados se corre un poco el
  trazo para hacerles sitio.
- La etiqueta va sobre la línea, no al lado.
- `zero-one`, `zero-many`, `cross`, `lollipop`, `socket`, `contain`, `square` y las medias puntas no existen en Excalidraw. Una
  conexión usa la más parecida; el dibujo exacto está en `Punta · …`, para ponerlo encima.
- Al mover una pieza, Excalidraw vuelve a trazar las flechas acodadas a su manera. Las marcas, las cardinalidades, el tramo de
  avance, el texto de un mensaje y su número no se mueven con la flecha.
- Las cintas de un Sankey son áreas de color, sin enganchar.
- El borde de un polígono, un cilindro o una nube no admite flechas: se enganchan a una zona invisible del mismo tamaño.

**Interacción.** Los efectos con movimiento se dibujan en su estado de reposo, como con `prefers-reduced-motion`. Plegar, buscar,
el panel lateral, los tooltips, el recorrido y el minimapa no tienen pieza; un grupo plegado y uno abierto, sí.

**Packs.** El pack `software` no tiene fichero propio: sus tipos son las tarjetas y conexiones de siempre. Las trampas, los puntos de
apalancamiento y «Ver como» son análisis del panel y la leyenda, y no tienen pieza.

**Agent Flow.** Los nombres largos se cortan por el final. La flecha de un encargo que ha vuelto apunta al agente que lo pidió.
Faltan la hora de la última actividad y el número de comandos de una rama, que dependen de la sesión.

## Regenerar

```bash
npm run excalidraw          # reescribe las bibliotecas y las escenas
npm run verify:excalidraw   # las comprueba
```

El generador (`tools/build-excalidraw.mjs`) monta el motor sin navegador, le pide un diagrama con cada pieza y convierte su SVG.
Los nombres y los datos de muestra están en `tools/excalidraw/catalog.mjs`. Agent Flow, que no es SVG, se compone en
`tools/excalidraw/agent-flow.mjs` con su geometría, sus iconos y su hoja de estilos.

Si GraphX añade una forma, un panel, un tipo de tarjeta, un pack, una relación, una punta, un acabado, un tema o un área de iconos, el
generador y `verify:excalidraw` fallan hasta que se le ponga nombre en el catálogo. Los tipos de conexión y los marcos de
contenedor se comparan con `docs/referencia.md`, porque el motor no publica esas listas. `verify:excalidraw` también comprueba el
esquema, los identificadores, los grupos, los vínculos en los dos sentidos y que los ficheros estén al día.

El aspecto no lo cubre ninguna prueba: después de un cambio visual, importa la biblioteca en una escena vacía, abre los ejemplos y
compáralos con GraphX, moviendo y estirando alguna pieza.
