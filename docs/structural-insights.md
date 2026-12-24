# Exploración estructural del mismo diagrama

La primera revisión añadía una presentación más explícita a funciones existentes. Esta introduce consultas que el motor no tenía y proyecciones calculadas a partir de ellas. Demo: [interrogar un diagrama](../examples/insights/index.html).

| Antes | Ahora |
|---|---|
| `trace()` iluminaba conectividad transitiva en el mismo layout | Ondas por distancia mínima, frontera de saltos controlable y comparación de alcance al excluir nodos |
| Una ruta era una lista de aristas elegida por el autor | Corredor calculado con **todas** las rutas mínimas entre dos extremos y recuento de alternativas |
| ELK resolvía ciclos para colocar el grafo | Componentes fuertemente conexas explícitas, con piezas originales dentro de cada grupo y conexiones entre grupos |
| El diagrama se exploraba tal como estaba | Consulta contrafactual sobre una copia lógica: exclusiones que recalculan rutas, alcance y ciclos sin modificar el spec |

En la demo, Portal → Pagos tiene **cuatro rutas mínimas de seis saltos**. Al excluir Catálogo queda **una de ocho saltos**. Al excluir Pagos se rompe el ciclo Pedidos/Pagos y se conserva el otro grupo cíclico. Son resultados del modelo, no contadores escritos a mano.

## Contrato

```js
const gx = GraphX.mount(host, spec, {
  insights: {
    motion: true,       // falso por defecto, respeta prefers-reduced-motion
    duration: 650,      // 100–2000 ms, solo tiempo de la transición visual
    maxAnimated: 180,   // nodos + aristas; 0 desactiva, máximo 2000
    controls: true      // false para una interfaz anfitriona propia
  }
});
await gx.ready;

await gx.explore({ view: 'impact', source: 'api', hops: 2 });
await gx.explore({ view: 'corridor', source: 'web', target: 'payments' });
await gx.explore({ view: 'corridor', source: 'web', target: 'payments', exclude: ['catalog'] });
await gx.explore({ view: 'cycles' }); // por defecto muestra solo componentes cíclicas
await gx.explore({ view: 'cycles', onlyCycles: false }); // modelo completo por componentes

// `source`, `target` y `exclude` son piezas o extremos de una relación. Un grupo sin relaciones propias
// no forma parte del modelo: pedirlo rechaza la promesa y deja la vista como estaba.

const result = gx.getInsight(); // null cuando la vista está cerrada
// result.nodes / result.blocked / result.lost: Set de IDs
// result.edges: relaciones originales; result.layers: Map de distancias
// result.distance, result.paths, result.baselineDistance: corredor
// result.groups, result.cycleCount: componentes

gx.zoomInsights(1.4);
gx.fitInsights();
gx.closeInsights();            // vuelve al mismo SVG original, sin recalcularlo
gx.setInsights(false);         // deshabilita incluso explore()
gx.setInsights({ motion: false });

host.addEventListener('gx:insight', event => {
  // Resultado de la consulta vigente, después de completar su transición.
  console.log(event.detail);
});
```

Configuración también en `spec.insights`, opciones de `mountMermaid` y `replaceMermaid`, `fromMermaid(text, { insights })` y prop React `insights`. Las vistas no se activan ni añaden controles por defecto. Llamar explícitamente a `explore()` también es opt-in, salvo que la instancia tenga `insights: false`. Un paso nativo puede declarar `tour.steps[i].insight` con la consulta que quiere presentar.

`direction: 'incoming'` invierte la consulta de alcance/rutas; por defecto sigue `from → to`. Las flechas dibujadas mantienen la dirección del modelo. `hops` limita la frontera visible, mientras `reachable` sigue contando el alcance total. `exclude` admite múltiples IDs; el selector nativo ofrece la exclusión de un elemento a la vez. Las consultas inválidas rechazan su promesa sin sustituir la vista actual. Un origen igual al destino tiene una ruta de cero saltos; la ausencia de ruta devuelve `distance: null` y `paths: 0`.

Los resultados y sus relaciones se deben tratar como datos de solo lectura. Cerrar, resetear, navegar al gráfico/secuencia, iniciar un paso normal o destruir el motor cancela la transición. Cambiar rápidamente de consulta deja vigente la última. Zoom, desplazamiento y controles de teclado funcionan sobre la proyección sin mover el lienzo original.

## Significado y límites

- **Son consultas de estructura, no simulaciones de ejecución.** Una exclusión responde sobre alcanzabilidad matemática; no predice fallos, probabilidad, latencia o impacto de negocio.
- La distancia es el número de relaciones, no su peso. El corredor conserva todas las alternativas mínimas, no todos los caminos posibles. Cuenta secuencias de nodos distintas; las aristas paralelas se conservan, pero no multiplican ese contador. Si se supera el entero seguro de JavaScript, se muestra un límite inferior con `≥`.
- Se consultan las relaciones dirigidas `from/to` del modelo completo, con independencia de qué grupos estén plegados o filtrados en el lienzo. No se inventan relaciones para diagramas sin aristas. En asociaciones sin punta visible, la dirección sigue siendo el orden `from/to` del modelo; no se infiere una relación bidireccional por su aspecto.
- En secuencias se utilizan los participantes/mensajes de la vista activa. Las respuestas pueden formar un ciclo estructural; eso no implica un interbloqueo. Tampoco una relación UML representa necesariamente una llamada de programa.
- Por defecto, ciclos muestra solamente los miembros de componentes cíclicas y las conexiones **directas** entre ellos. El total de componentes incluye también las acíclicas. `onlyCycles: false` dibuja el modelo completo. No se fabrican flechas entre grupos separados por componentes ocultas.
- Se reutilizan `makeLeaf`, `placeLeaf` y `makeEdge`: formas Mermaid, tarjetas, colores del tema y marcadores nativos. Las etiquetas de relaciones están disponibles como títulos SVG al pasar por ellas; se omiten del centro del lienzo para reducir cruces. El diagrama original permanece disponible, con sus etiquetas y controles.
- Estas proyecciones no intentan minimizar todos los cruces en un grafo denso. Hay zoom y desplazamiento, consultas por saltos, corredores y foco en ciclos para reducir la información mostrada.

## Portabilidad y rendimiento

Sin dependencias nuevas. Algoritmos en `graphx-layouts.js`, controles y render integrado en `graphx.js`, SVG/CSS estándar. Las consultas y la disposición nueva no invocan ELK. Índices de adyacencia cacheados por vista; BFS y componentes fuertemente conexas iterativas O(V + E). Las rutas se cuentan sobre el corredor, sin enumeración exponencial. La suite comprueba una cadena de 15.000 nodos sin desbordamiento de pila; esto prueba el algoritmo, no promete renderizar 15.000 tarjetas con fluidez.

Las transiciones interpolan geometría con un único RAF temporal. Por encima del presupuesto configurado se muestran directamente las posiciones finales. Sin bucle de física ni animación permanente. Movimiento reducido, ocultación y destrucción cancelan el trabajo. Las tarjetas no se rediseñan ni se reemplaza el renderer original.

Incremento medido frente a `461711b`: **18.5 KiB minificados / 6.7 KiB gzip** entre motor, layouts y CSS. Demo autónoma: **1.71 MiB / 541 KiB gzip**, incluyendo ELK para que la vista original también funcione offline. En un embed que ya carga GraphX se comparte el runtime entre instancias.

## Verificación

Comandos ejecutados satisfactoriamente:

```sh
node graphx-build.mjs examples/pr-review-stack-202.json --check
node graphx-build.mjs examples/pr-review-stack-202.json --mode dev --out /tmp/graphx-lenses-final.html
node tools/verify.mjs /tmp/graphx-lenses-final.html
node tools/verify-mermaid.mjs
node tools/verify-shapes.mjs
node tools/verify-tree.mjs
node tools/verify-visuals.mjs
node tools/verify-effects.mjs
node tools/verify-explanations.mjs
node tools/verify-insights.mjs
node tools/verify-insights-demo.mjs --snapshot
node examples/insights/build.mjs
node examples/explanations/build.mjs
node tools/build-dist.mjs
```

39 comprobaciones estructurales: BFS, alternativas, ciclos, exclusiones, dirección inversa, no mutación, geometría, aislamiento del lienzo original, cancelación, animación reducida, zoom y límites de trabajo. La demo comprueba además los resultados concretos del ejemplo, el modo original y conversión de otra secuencia Mermaid.

Se exportaron las tres vistas a SVG y se inspeccionaron sus rasterizaciones con `rsvg-convert`. La herramienta de navegador de la sesión tiene bloqueado el acceso porque no puede verificar la política administrada; no se afirma una validación visual completa en navegador ni compatibilidad certificada entre navegadores.
