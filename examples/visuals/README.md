# GraphX Visuals

Una demo interactiva y autocontenida de arquitectura, flujo proporcional y ejecución temporal. Abre [index.html](index.html) directamente en un navegador. No requiere servidor, instalación, conexión, fuentes externas, WebGL, workers ni ELK.

El ejemplo usa datos simulados de un checkout y tres escenarios: operación normal, pico de tráfico y recuperación. Cambiar de escenario actualiza el volumen de las cintas, los indicadores, la composición y la ejecución. Seleccionar un servicio conecta las vistas y el panel de detalle.

## Explorar la demo

- **Sistema:** tarjetas con minigráficas, paquetes sobre las conexiones y detalle contextual. Alejar por debajo del 88 % simplifica las tarjetas y conserva el tamaño legible de sus títulos.
- **Flujo:** cintas con una escala de volumen común a todas las etapas y gradiente entre los extremos. Las cantidades de este ejemplo se conservan en cada servicio intermedio.
- **Tiempo:** spans anidados con longitud proporcional a su duración. Reproduce la petición en 12 segundos o arrastra el cursor; el tiempo mostrado siempre corresponde a la petición original en milisegundos.
- **Explorar espera:** selecciona Pagos y sitúa el cursor dentro de su ejecución.
- **Composición y tendencia:** sectores, leyenda y puntos de la serie permiten seleccionar o inspeccionar valores.
- **Descargar SVG:** exporta la vista actual con colores y estilos resueltos, sin necesitar la página original.

La animación ambiental representa circulación ilustrativa, no un paquete por solicitud. Durante el recorrido se destacan solo los servicios de la traza y se muestran los saltos previos a sus spans. Los spans se solapan: su suma no representa la duración total. En móvil se conserva la legibilidad del diagrama mediante desplazamiento horizontal nativo.

Teclado: Tab recorre elementos, Enter/espacio seleccionan, Escape limpia la selección, `+`/`−` cambian el zoom y `0` restablece la cámara. `prefers-reduced-motion` desactiva animaciones y reproducción automática; el cursor temporal manual sigue funcionando. Los embeds fuera de pantalla y las pestañas ocultas suspenden su reloj.

## Módulo reutilizable

El módulo opcional [graphx-visuals.js](../../graphx-visuals.js) se añade al namespace `GraphX.visuals` sin cargar o sustituir el motor original. Usa su propio CSS con prefijo `gxv` y puede montarse varias veces en la misma página. Su renderer ligero está pensado para flujos acíclicos por etapas; el motor GraphX original sigue siendo el adecuado para grafos cíclicos, Mermaid y jerarquías plegables.

```html
<link rel="stylesheet" href="graphx-visuals.css">
<div id="diagram"></div>
<script src="graphx-visuals.js"></script>
<script>
const diagram = GraphX.visuals.mount(document.getElementById('diagram'), {
  stages: ['Entrada', 'Procesamiento'],
  nodes: [
    { id: 'api', label: 'API', stage: 0, color: '#b9f279', latency: 20 },
    { id: 'worker', label: 'Worker', stage: 1, color: '#73baff', latency: 80 }
  ],
  edges: [{ id: 'request', from: 'api', to: 'worker', value: 100 }],
  spans: [
    { id: 'request', node: 'api', start: 0, duration: 120 },
    { id: 'job', node: 'worker', start: 20, duration: 80 }
  ]
}, { unit: 'req/s', onSelect: node => console.log(node) });
</script>
```

Los stages se derivan del DAG cuando se omiten. Los valores de arista aceptan `value` o `weight`, como adaptación al formato GraphX. Para cada nodo se usa el mayor volumen de entrada/salida; no se presupone conservación si los datos reales incluyen pérdidas o fuentes intermedias. Un valor cero ocupa grosor cero y no emite partículas.

| Método | Función |
| --- | --- |
| `setView('network' | 'flow' | 'trace')` | Cambia de representación conservando la selección |
| `update(spec)` | Valida antes de aplicar; conserva selección si sigue existiendo |
| `select(id | null)` | Selecciona un servicio o limpia el foco |
| `setZoom(number)` | Zoom entre 0.65 y 2 |
| `setProgress(number)` | Posición 0–1; pausa reproducción |
| `play()` / `pause()` | Reproduce o pausa el tiempo; requiere movimiento habilitado |
| `setMotion(boolean)` | Activa o detiene movimiento respetando la preferencia del sistema |
| `reset()` | Reinicia cámara, foco y cursor |
| `exportSVG()` | Devuelve XML SVG autocontenido de la vista actual |
| `destroy()` | Cancela RAF, observadores y listeners, y retira su SVG |

Callbacks de opciones: `onSelect(node|null)`, `onView(view)`, `onProgress({fraction,time,duration})`, `onPlay(boolean)`, `onMotion(boolean)` y `onZoom(number)`. También se emiten eventos DOM `gxv:select`, `gxv:view`, etc. con el mismo valor en `detail`. Las etiquetas se insertan como texto; el módulo no recibe HTML.

Los identificadores de nodo, arista y span deben ser únicos dentro de su categoría. Los extremos deben existir, las cantidades y tiempos deben ser finitos y no negativos, y las aristas deben avanzar de etapa. Esta PoC está orientada a diagramas pequeños y medianos legibles; no incorpora virtualización para miles de piezas.

## Construcción y verificación

```sh
node examples/visuals/build.mjs
node tools/verify-visuals.mjs
```

El ensamblador usa únicamente Node, incrusta datos, CSS y JavaScript y escribe `examples/visuals/index.html`. Admite una ruta de salida como argumento. Los ficheros `.tpl.html`, `demo.css`, `demo.js` y `data.mjs` son las fuentes del ejemplo; el módulo puede usarse por separado.

El HTML completo ocupa **73.9 KiB sin comprimir y 20.3 KiB gzip**. El runtime y su CSS por separado suman 31.9 KiB sin comprimir. La prueba fija un presupuesto de 100 KiB para toda la demo. Incluye comprobaciones de conservación y escala, geometría, escenarios, selección coordinada, teclado, movimiento reducido, XML exportado, validación atómica, aislamiento de instancias y cancelación del reloj.

Comprobaciones ejecutadas y correctas:

```sh
node --check graphx-visuals.js
node --check examples/visuals/demo.js
node graphx-build.mjs examples/pr-review-stack-202.json --mode dev --out /tmp/graphx-visuals-final.html
node tools/verify.mjs /tmp/graphx-visuals-final.html
node tools/verify-mermaid.mjs
node tools/verify-shapes.mjs
node tools/verify-tree.mjs
node tools/verify-visuals.mjs
```

La nueva suite contiene 29 comprobaciones. Las cuatro suites existentes también pasaron antes de modificar el proyecto. Además, se rasterizaron los SVG de sistema, flujo y tiempo con `rsvg-convert`; durante esa revisión se detectó y corrigió una declaración de namespace duplicada en la exportación XML.

La revisión visual se realizó con SVG exportados y rasterizados. La integración de navegador de esta sesión no pudo verificar su política administrativa para abrir la URL local; la pintura y el comportamiento responsive completos en navegador quedan pendientes de esa comprobación.
