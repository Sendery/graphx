# Símbolos y lectura de una arquitectura

Usa `kind` para el papel en el modelo, `icon` para el símbolo y `shape` para la geometría. Una tarjeta admite un icono en su interior. Para un hito aislado usa `shape: "emblem"`. Elige el tamaño en píxeles de diseño con `iconSize` en la raíz o por nodo. El valor local tiene prioridad. Las tarjetas admiten 12–44 px (28 de inicio) y los emblemas 24–120 px (64 de inicio). El zoom escala el conjunto. Una misma pieza mantiene su significado al cambiar de dibujo.

## Emblemas propios

Cincuenta y seis dibujos con volumen que van en el núcleo.

| Colección | Nombres de `icon` |
|---|---|
| Red y nube | `firewall router switch balancer subnet vpc vpn dns cdn bucket cluster region` |
| Actores y casos de uso | `actor customer operator developer robot partner usecase approval` |
| Fábrica de software | `factory pipeline repository build testbench deploy release rollback` |
| Arquitectura | `gateway api server database cache queue container cloud network layers` |
| Operaciones y acceso | `terminal monitor shield lock key browser` |
| Cotidianos | `team calendar clock pin chat folder document chart` |
| Comercio | `cart card mail gem` |

## Biblioteca por áreas

`graphx-icons.js` añade 569 iconos en 18 áreas. Es opcional y no engorda el núcleo. `graphx-build.mjs` incrusta en la página solo los que usa el JSON. El nombre es estable, en inglés y con guiones. También valen los sinónimos en español e inglés, con o sin acentos (`"icon": "juzgado"` dibuja `court`).

| Área | `id` | Algunos nombres |
|---|---|---|
| Nube e infraestructura | `cloud` | `server-rack cloud-sync api-gateway memory webhook satellite wifi` |
| Datos y analítica | `data` | `data-warehouse database-sync table line-chart funnel trend-up` |
| IA y agentes | `ai` | `agent neural-network prompt ai-search tool-server translate` |
| Seguridad | `security` | `shield-check fingerprint two-factor passkey cctv warning` |
| Desarrollo | `development` | `code flowchart git-merge debug plugin wrench` |
| Interfaz y dispositivos | `interface` | `laptop printer qr-code toggle bookmark trash` |
| Negocio y finanzas | `business` | `bank invoice payment store contract handshake target` |
| Producto y personas | `people` | `user-add customer-support roadmap kanban feedback trophy` |
| Ciencia y laboratorio | `science` | `microscope flask atom dna telescope planet magnet` |
| Salud | `health` | `hospital doctor stethoscope pill vaccine lungs ambulance` |
| Educación | `education` | `school teacher graduation diploma whiteboard exam` |
| Logística e industria | `industry` | `warehouse truck cargo-ship crane conveyor gears hard-hat` |
| Energía y clima | `energy` | `solar-panel wind-turbine power-tower battery recycle rain` |
| Legal y administración | `legal` | `scales gavel court signature passport government ballot` |
| Medios y creación | `media` | `camera clapperboard podcast music palette news` |
| Comunicación | `communication` | `phone megaphone notification satellite-dish at-sign` |
| Viajes y lugares | `travel` | `plane train bicycle hotel map compass bridge` |
| Deporte y ocio | `leisure` | `football running yoga guitar pizza party` |

El mod de Claude Code trae la biblioteca entera: en `show.spec` y `patch` basta el nombre o un sinónimo en español o inglés (`"icon": "barco"`).

Para encontrar uno, abre el explorador (`node examples/icons/explorador.mjs` crea `examples/iconos.html`). Busca por texto y área, cambia el estilo y copia el nombre, el JSON o la línea de Mermaid. Desde código usa `GraphX.iconLib.search("puerto", {"area":"industry"})`. Un nombre que no existe se rechaza al validar, con los más parecidos.

## Estilo del dibujo

`iconStyle`, en la raíz o por pieza, se combina con `iconColor`, `iconSize` e `iconEffect`.

| Valor | Cuándo |
|---|---|
| `relief` | con volumen, como los emblemas. Es el de inicio en la biblioteca |
| `line` | trazo limpio, para diagramas densos o sobrios |
| `duotone` | trazo con relleno suave. Se lee bien desde 20 px |
| `solid` | silueta llena, para tamaños pequeños |
| `badge` | placa de color con el trazo encima, para dar la misma presencia a todos |

Usa un solo estilo por diagrama. Los emblemas propios y los iconos de `kind` se ven como siempre si no hay `iconStyle`, y con él toman su versión en trazo. Los trazados de `icons` también lo admiten. Los iconos de la biblioteca sirven en tarjetas, grupos, `callout`, tablas y `shape: "emblem"`.

## Cargar la biblioteca o incrustar lo que se usa

- **Con el ensamblador** no hay que hacer nada.
- **En una página propia**, carga `graphx-icons.js` (o `dist/graphx-icons.min.js`) junto al motor y valen todos los nombres. En React, `import 'graphx/icons'`.
- **Sin cargarla**, monta `GraphX.iconLib.embed(spec)`. Devuelve el mismo JSON con `iconData`, que lleva solo los trazos usados (unos 0,6 KB por icono). `GraphX.iconLib.pick(spec)` da ese objeto suelto. Si después vas a cambiar iconos con `setData`, añade sus nombres en el segundo argumento, `embed(spec, ["truck"])`.

Los trazos proceden de [Hugeicons](https://hugeicons.com) con licencia MIT. El aviso va en `GraphX.iconLib.license` y en `vendor/hugeicons.LICENSE.md`. No hay logotipos de marcas.

## Tamaño y Mermaid

Para diagramas densos prueba 18–24 px, reserva el emblema para pocas etapas y escribe siempre una etiqueta legible. En celdas se usa un glifo compacto. Los gráficos vectoriales se ven en el visor web y en sus exportaciones. En Mermaid enriquecido usa una línea como `%% @gx api {"icon":"server","iconSize":24,"module":"Pedidos"}` después de declarar la pieza. `iconStyle` también se admite ahí. En `architecture-beta`, `service almacen(warehouse)[Almacén]` usa el icono con ese nombre. Los cinco de Mermaid (`cloud`, `database`, `disk`, `internet`, `server`) se dibujan como antes. De un nombre con prefijo, como `fa:truck`, se toma el equivalente si lo hay.

## Elegir un efecto y una superficie

- `color` identifica el módulo. `iconColor` tiñe el símbolo y su efecto. Acepta un color o un par `{"light":"#005974","dark":"#65e6cf"}`. Omítelo para heredar el acento. En una actualización usa `iconColor: null` para volver a heredarlo.
- Elige un movimiento que signifique algo en el proceso. Prueba `spark` al aprobar, `pulse` para una señal de vida, `sonar` al observar, `comet` durante una entrega, `prism` para el clúster, `signal` al emitir y `orbit` para un hito. Ponlo en `iconEffect`. Con `none` se oculta incluso la órbita habitual del emblema. Usa `fx: "orbital"` en el visor web y limita el movimiento a los puntos que importan. El PNG conserva una versión estática.
- Usa `finish` en tarjetas, `rect`, `rounded`, `text`, `callout`, `quote` y `note`. Para destacar una decisión elige `3d`, para un dato almacenado `sunken`, para una hipótesis `handwritten`, para una pantalla en diseño `wireframe`, para una capa superpuesta `glass` y para una pieza de infraestructura `circuit`. Restaura la cara original con `flat`.
- En un grupo con hijos, `frame: "network"` dibuja el perímetro de red con puertos laterales. Elige `icon: "vpc"` o `"subnet"` según el alcance. Conecta las aristas con sus servicios para conservar el recorrido tras plegar. Usa `shape: "actor"` o `"usecase"` para la notación UML y `icon` para representar esos conceptos dentro de tarjetas.

```json
{
  "title": "Entrada de la red",
  "lang": "es",
  "fx": "orbital",
  "initialDepth": 2,
  "nodes": [
    {"id":"net","label":"Red privada","summary":"Agrupa la entrada y el enrutamiento del servicio.","frame":"network","icon":"vpc","color":"#52dfbf"},
    {"id":"fw","parent":"net","label":"Firewall","summary":"Delimita el acceso a la red privada.","icon":"firewall","iconColor":"#ff8673","iconSize":26,"color":"#52dfbf","finish":"circuit"},
    {"id":"r","parent":"net","label":"Router","summary":"Dirige las solicitudes a su destino.","icon":"router","iconEffect":"signal","iconSize":32,"color":"#52dfbf"}
  ],
  "edges": [{"id":"route","from":"fw","to":"r","kind":"http"}]
}
```

## Cambiar una pieza existente

Si el usuario quiere cambiar el estilo de una caja sin perder el contexto, conserva su `id`. Para el router del modelo anterior puedes usar estas opciones.

- Mod de Claude, herramienta `patch` con `{"update":[{"id":"r","iconColor":"#ffbd82","iconEffect":"sonar","finish":"glass"}]}`.
- API web con efectos activos, `await gx.setData({nodes:{r:{iconColor:"#ffbd82",iconEffect:"sonar",finish:"glass"}}})`.
- Para restablecerlo usa `{"iconColor":null,"iconEffect":"signal","finish":"flat"}`. En una pieza sin movimiento usa `"none"`.

Para comparar notas, conserva `label` y `summary` al cambiar el acabado de `{"shape":"callout","label":"Antes de publicar","summary":"Comprueba que se puede volver a la versión anterior.","icon":"rollback","finish":"handwritten"}`. Para explorar las combinaciones en directo, abre el [estudio de iconos](terax.md#estudio-de-iconos-en-la-vista-web).

## Ejemplo ilustrativo para el visor web

```json
{
  "title": "Alta de un pedido",
  "lang": "es",
  "fx": "orbital",
  "iconSize": 24,
  "minimap": false,
  "owners": {
    "app": { "label": "Canales", "short": "CA", "color": "#ffbc76" },
    "infra": { "label": "Plataforma", "short": "PL", "color": "#72bfff" }
  },
  "legend": {
    "kinds": { "service": "Servicio", "queue": "Cola" },
    "colors": { "#b59aff": "Petición", "#50debd": "Mensajería" }
  },
  "nodes": [
    { "id": "api", "label": "Pedidos", "kind": "service", "icon": "api", "module": "Venta", "owner": "app", "color": "#b59aff", "summary": "Acepta el pedido y publica el evento." },
    { "id": "bus", "label": "Eventos", "kind": "queue", "icon": "queue", "module": "Distribución", "owner": "infra", "color": "#50debd", "summary": "Entrega los eventos pendientes." }
  ],
  "edges": [{ "id": "publicar", "from": "api", "to": "bus", "kind": "event", "label": "Pedido creado" }]
}
```

- Deriva responsables, módulos y relaciones de las fuentes disponibles. No inventes equipos reales. Declara `owner` en la pieza, grupo o carril para heredarlo. `module` agrupa piezas que pertenecen a un subsistema sin exigir otro nivel de cajas. Con `parent` se pueden plegar además.
- Etiqueta el significado de los colores con `legend.colors`. La leyenda web cuenta las piezas y permite resaltarlas por fila. Conserva el trazo discontinuo para eventos cuando ayude a leer el flujo sin color. Define `legend.edges` solo si hay una convención específica que explicar.
- Para un tablero usa `layout: {"mode":"grid","columns":3,"gap":24,"stackBelow":740}` con colocación automática. Para comparar métricas usa `dial` con `value`, `unit` y `target`, o `bullet` en una franja. `diverging` muestra cambios positivos y negativos con `parts`. Comparte unidad entre los dos IDs de `timeline.compare`. `callout` sirve para una acción y `quote` para una cita con su fuente.
- El minimapa web se abre desde la pestaña del borde o con `m`. La chincheta lo pliega o fija. Las flechas desplazan la vista cuando el minimapa tiene el foco.
