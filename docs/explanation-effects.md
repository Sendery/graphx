# Capas nativas de explicación

Revisión de la POC: las mejoras viven en `graphx.js` y `graphx.css`, no en el renderer independiente de `graphx-visuals.js`. Se mantienen las formas, temas, colores, puntas UML/ER, geometría y layouts existentes. La demo nueva está en `examples/explanations/index.html`.

## Activación y compatibilidad

Todas las capas están desactivadas por defecto. Se pueden declarar en `spec.effects`, pasar en `GraphX.mount(host, spec, { effects })`, en las opciones de `mountMermaid`/`replaceMermaid`, o en la prop React `effects`. `fromMermaid(text, { effects })` conserva la configuración en el spec. Cambiar la prop de React actualiza la instancia sin remontar el diagrama.

```js
const effects = {
  flow: true,             // partículas sobre el path SVG original
  halo: true,             // contorno de las piezas del foco; mensajes en secuencia
  numbers: true,          // orden de focus.nodes; secuencias mantienen su numeración nativa
  trail: true,            // conserva las relaciones visitadas durante una ruta
  matrix: true,           // botón opcional de la vista de relaciones
  scope: 'focus',         // 'all' para todas las conexiones (flujo/estela)
  speed: 90,             // unidades SVG/segundo: 10–500, no representa caudal
  maxParticles: 36,      // presupuesto total por instancia: 0–120
  particleSize: 3.5,     // radio: 1–10
  haloWidth: 10,         // 1–30
  haloOpacity: 0.18,     // 0–1
  trailWidth: 6,         // 1–24
  trailOpacity: 0.2      // 0–1
};
const gx = GraphX.mount(host, spec, { effects });
await gx.ready;
gx.setEffects({ halo: true }); // sustituye la configuración base; las demás capas se apagan
ngx.setEffects(false);          // desactiva incluso los efectos declarados por pasos
```

Un paso `tour.steps[i].effects` puede sobreescribir la configuración base; `effects: false` en el paso apaga sus capas. El `false` de instancia siempre prevalece. Omitir `effects` permite las opciones declarativas del spec/pasos. El foco nativo del tour sigue funcionando como antes: los interruptores de esta API solo controlan las capas nuevas.

Los efectos siguen las conexiones elevadas al contenedor cuando se pliega un grupo y se reconstruyen después del layout. En los árboles, el flujo puede seguir sus conectores nativos con `scope: 'all'`; halo y numeración usan `focus.nodes`. En secuencias se utilizan los paths reales de mensajes, respuestas y llamadas a sí mismo. Un diagrama sin relaciones no recibe relaciones inventadas: su matriz estará vacía y una ruta vacía será rechazada.

## Rutas explicadas

```js
gx.playRoute(['e1', 'e4', 'e7'], { interval: 1800, autoplay: true });
gx.pauseRoute();
gx.seekRoute(1);   // índice desde cero
gx.stopRoute();    // elimina la barra y restaura el foco del tour actual
host.addEventListener('gx:route', event => console.log(event.detail));
// { index, edge, total }
```

Una ruta es una lista explícita de IDs de aristas del grafo o mensajes de la secuencia activa. No presupone conectividad, causalidad, ejecución ni tiempos reales; puede explicar relaciones independientes. No calcula un camino ni infiere una historia a partir de Mermaid. Devuelve `false` y conserva la ruta actual si la lista es vacía o contiene un ID desconocido. Repetir un ID permite explicar ciclos. La barra ofrece anterior, siguiente, reproducir/pausar y cerrar. Cambiar de vista, iniciar otro paso o resetear cancela la ruta. `tour.steps[i].route` puede iniciar una ruta explícita en ese paso.

Con estela, se conservan las relaciones ya visitadas y los paquetes señalan la actual. Con `scope: 'all'`, el flujo se aplica a todas las conexiones deliberadamente. Los IDs se pueden obtener de `gx.model.edges` o `gx.model.flows` tras convertir Mermaid. Las velocidades de la capa visual no son medidas del sistema representado.

## Matriz de relaciones

`gx.showMatrix()` y `gx.closeMatrix()` abren/cierran la vista si `matrix` está activado. Reutiliza el modelo original; filas = origen, columnas = destino. Una celda cuenta relaciones explícitas paralelas, no pesos ni cantidades. Seleccionarla abre una ruta manual de esas relaciones sobre el diagrama original. También funciona con mensajes de secuencia.

Búsqueda por nombre o ID, filas y columnas paginadas independientemente en bloques de 24: máximo 576 celdas visibles, sin perder conexiones que crucen páginas. No requiere un segundo layout ELK. Escape cierra y devuelve el foco; los controles tienen etiquetas accesibles. Desplazar o usar el teclado en la matriz no manipula el lienzo de fondo.

## Portabilidad y coste

Sin dependencias nuevas, Canvas, WebGL, filtros SVG pesados, tipografías ni recursos externos. SVG estándar, CSS y un `requestAnimationFrame` por instancia con flujo activo. Longitudes medidas una vez al reconstruir la capa, no por fotograma; solo se actualizan coordenadas de un número limitado de círculos. `IntersectionObserver` es una optimización opcional con alternativa funcional sin él. Ocultar la página/instancia o abrir la matriz suspende el trabajo; destruir la instancia cancela sus frames, temporizadores y suscripciones.

`prefers-reduced-motion` deja pistas estáticas y navegación manual, sin reproducción automática. Sus cambios en vivo también se respetan cuando el navegador ofrece el listener de MediaQueryList. No se ha hecho una certificación entre navegadores; el ensayo automatizado de geometría SVG usa un stub porque jsdom no calcula longitudes de paths.

El incremento frente a `a0b4f2e` es aproximadamente **11 KiB minificados / 3.8 KiB gzip** entre motor y CSS. El HTML de demostración pesa aproximadamente **1.69 MiB / 533 KiB gzip** porque incluye ELK completo para funcionar desconectado. No equivale al tamaño incremental de los efectos. En una página que ya carga GraphX no se duplica el runtime por gráfico; el bundle lite sigue disponible cuando ELK ya se suministra por separado o se permite su carga bajo demanda.

## Validación

Comandos ejecutados, todos con resultado correcto:

- `node graphx-build.mjs examples/pr-review-stack-202.json --check`
- `node graphx-build.mjs examples/pr-review-stack-202.json --mode dev --out /tmp/graphx-effects-final.html`
- `node tools/verify.mjs /tmp/graphx-effects-final.html`
- `node tools/verify-mermaid.mjs`
- `node tools/verify-shapes.mjs`
- `node tools/verify-tree.mjs`
- `node tools/verify-visuals.mjs` — mantiene las comprobaciones de la POC anterior.
- `node tools/verify-effects.mjs` — 39 comprobaciones de opt-in, geometría intacta, contornos, rutas y reproducción, matriz, ciclos de vida, preferencias y aislamiento.
- `node tools/verify-explanations.mjs --snapshot` — cuatro Mermaid, doce pasos, rutas, matriz, modo original, consola y HTML sin recursos externos. Genera `/tmp/graphx-explanation.svg`; se rasterizó con `rsvg-convert` y se inspeccionó visualmente.
- `node examples/explanations/build.mjs` — HTML autónomo generado desde template y bundle.
- `GRAPHX_ESBUILD=node_modules/.bin/esbuild node tools/build-dist.mjs` — bundles y huella de fuentes regenerados con el binario local de la versión fijada. El comando normal intentó acceder a npm y falló por falta de red; se añadió esta opción para poder construir sin red. No se cambió la versión del compilador.

La validación interactiva en navegador no está disponible en esta sesión: la herramienta no pudo verificar la política de seguridad administrada y denegó el acceso a la vista previa local. Las comprobaciones de interacción se ejecutaron en jsdom y se inspeccionó una rasterización del SVG, no una captura completa de navegador.
