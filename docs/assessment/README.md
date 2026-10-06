# Evaluación de capacidades y evolución de GraphX

GraphX tiene una base potente para explicar sistemas: combina un modelo jerárquico, navegación, relaciones agregadas, secuencias y recorridos con una biblioteca de formas compartida con React. Su mayor oportunidad es convertir esa capacidad en embeds pequeños y fiables, y mejorar la lectura de diagramas grandes mediante zoom semántico y animaciones que expliquen el flujo.

La propuesta es avanzar en este orden: corregir los contratos de montaje y desmontaje; separar distribución y layout; añadir una primera experiencia visual de arquitectura con tráfico; ampliar después el catálogo de componentes y diagramas. Los nuevos efectos deben entrar sobre un motor medido, con límites de trabajo por fotograma y una representación estática equivalente.

Evaluación del **6 de octubre de 2026**, sobre GraphX **1.7.0**, commit local de `develop` **`1c18e8cc1c1b68763ca0db4eeee3dc25419bfa91`**. Rama: `assessment/capabilities-2026-10-06`. Este trabajo añade documentación, mediciones y un diagnóstico reproducible; las propuestas de producto no están implementadas.

## Capacidades actuales

| Área | Qué existe | Límite relevante |
| --- | --- | --- |
| Modelo | Nodos, aristas, carriles, jerarquías, estados, métricas, ficheros y enlaces | No hay un `GraphXSpec` tipado completo ni versión de schema |
| Navegación | Plegado por profundidad, búsqueda, foco, trazado, filtros, minimapa, panel y orientación | El zoom transforma la misma representación; no cambia el nivel de detalle visual |
| Grafo | ELK layered, rutas ortogonales, ciclos y elevación de aristas al contenedor visible | Puede haber dos llamadas a ELK por relayout; sin worker real configurado |
| Secuencias | Participantes, mensajes, activaciones, notas, bloques, creación y destrucción, reproducción | No hay línea temporal de ejecución con datos observados y control de tiempo |
| Narrativa | Recorrido por pasos, foco, cámara y presentación | La vista de secuencia y la de grafo no comparten un cursor temporal de ejecución |
| Formas | **57 formas** con medición y render SVG, marcadores de arista y contornos | El registro de formas es interno; no hay API pública de plugins |
| Layouts propios | **8 modos**: gantt, git, sankey, treemap, timeline, journey, grid y tree | El motor sigue asumiendo rectángulos, aristas y decoraciones; los charts requieren un contrato específico |
| Mermaid | **17 familias** de conversión, incluyendo C4, ER, UML, estados, arquitectura y secuencias | Es un parser propio de un subconjunto; reconoce sintaxis con avisos y rechaza otras familias |
| Árboles | Paths, salida de `tree`, datos de git, filtros, detalle, densidad y teclado | La densidad reduce detalle pero sigue montando los elementos visibles completos |
| React | Diagrama completo, formas sueltas, scope de tokens y constructor de árboles | Usa globals y efectos de importación; cambia el spec mediante desmontaje y montaje |
| Apariencia | Tokens, temas claro y oscuro, colores por elemento, sombras, trazos animados, pulsos y cascadas | Faltan presets visuales completos y un presupuesto global de efectos |
| Distribución | HTML autocontenido, full/lite/dev, fragmentos y bundles externos | El bundle lite contiene todo excepto ELK; no hay carga diferida por capacidad |

Estas capacidades se apoyan en [el modelo y montaje](../../graphx.js#L214), [las formas](../../graphx-shapes.js), [los layouts](../../graphx-layouts.js), [el conversor](../../graphx-mermaid.js#L1550) y [React](../../react/graphx-react.js). Reconocer una familia Mermaid no implica paridad completa con su renderer oficial.

La separación de formas y layouts como funciones que producen geometría SVG es el mejor punto de extensión. Permite compartir apariencia entre navegador, React y exportación, sin implementar cada componente dos veces.

## Resultados medidos

### Tamaño de distribución

Los valores siguientes son bytes de ficheros convertidos a KiB y MiB binarios. Gzip usa nivel 9; representa compresión de transporte si el servidor la aplica, no el peso de un fichero local. La huella de `dist/` coincide con las seis fuentes incluidas en el hash.

| Artefacto | Sin comprimir | Gzip |
| --- | ---: | ---: |
| ELK vendorizado | 1.535 MiB | 455.8 KiB |
| Bundle completo | 1.670 MiB | 525.2 KiB |
| Bundle lite | 285.9 KiB | 96.7 KiB |
| Motor minificado separado | 106.8 KiB | 38.4 KiB |
| CSS minificado separado | 53.4 KiB | 10.5 KiB |
| HTML full de onboarding | 1.679 MiB | 528.3 KiB |
| HTML lite de onboarding | 295.1 KiB | 99.9 KiB |

El README anuncia un lite de 109 KB y una página de alrededor de 160 KB. La distribución actual ha crecido: no conviene usar esas cifras para diseñar una integración. La diferencia full–lite es **1,458,448 bytes**, aproximadamente el **83 %** del full actual. Las cifras exactas están en [sizes.json](sizes.json).

El bundle full también incrusta ELK para un árbol, gantt o secuencia que nunca lo necesita en ejecución. Lite evita esa carga de red en los modos propios, pero conserva todos los módulos GraphX. Esta distinción hace especialmente atractiva la generación de bundles por capacidades.

### Coste de montaje y relayout

Medianas de **tres ejecuciones**, Node **v26.3.0**, macOS arm64, **Apple M4 Pro**, jsdom, estimación de texto sin canvas y movimiento reducido. Cada ejecución mide montaje, expansión completa y repetición de esa misma expansión. Los tiempos incluyen modelo, layout y construcción del DOM desde `mount()` o `expandTo()`, pero excluyen evaluación inicial de scripts, CSS, red, pintura y animación del navegador. Entre acciones se espera la retirada de elementos temporales, fuera del tiempo medido.

| Caso | Montar | Expandir todo | Repetir expansión | ELK al expandir | Elementos SVG estables |
| --- | ---: | ---: | ---: | ---: | ---: |
| PR real, 73 nodos y 5 carriles | 105 ms | 193 ms | 164 ms | 2 | 1,540 |
| Cadena de 100 nodos | 70 ms | 41 ms | 27 ms | 1 | 1,340 |
| Cadena de 300 nodos | 138 ms | 81 ms | 71 ms | 1 | 3,940 |
| Cadena de 1,000 nodos | 412 ms | 266 ms | 256 ms | 1 | 13,040 |
| DAG ancho, 300 nodos y 539 aristas | 384 ms | 302 ms | 281 ms | 1 | 4,660 |
| 300 nodos con retornos | 354 ms | 267 ms | 250 ms | 2 | 4,030 |
| Árbol de 1,000 ficheros | 14 ms | 166 ms | 36 ms | 0 | 13,930 |

En el ejemplo PR, el layout ocupa **177 de 193 ms** al expandir. En el DAG ancho ocupa **279 de 302 ms**. En el árbol domina otro trabajo: montar casi catorce mil elementos SVG. Los tiempos de repetición bajan por calentamiento y reutilización de nodos, pero el motor continúa recalculando el layout aunque el estado solicitado sea idéntico.

**Interpretación:** hay dos problemas diferentes que resolver: cálculo de posiciones y cantidad de DOM. Mover ELK a un worker ayuda a liberar el hilo de la interfaz, pero no reduce la carga de SVG. Los layouts propios ya evitan ELK y deberían poder distribuirse sin él.

Estas cifras no son FPS, percentiles p95 ni una promesa de soportar mil nodos interactivos. Una cadena tiene una topología fácil y un lienzo muy largo; el DAG ancho ya tarda más con menos nodos. El campo de retraso de temporizadores del JSON es un diagnóstico de Node, no una medición de respuesta del navegador. Resultados y reproducción: [measurements.json](measurements.json) y [benchmark.mjs](benchmark.mjs).

### Comprobaciones existentes y diagnósticos

| Verificación | Resultado |
| --- | --- |
| `verify.mjs` sobre el HTML dev del ejemplo PR | Pasa, 90 comprobaciones marcadas |
| `verify-mermaid.mjs` | Pasa, 136 comprobaciones marcadas |
| `verify-shapes.mjs` | Pasa, 36 comprobaciones marcadas |
| `verify-tree.mjs` | Pasa, 56 comprobaciones marcadas |
| Full/lite del onboarding y dev de PR/gantt/sankey | Generados sin avisos |
| Benchmark | 63 muestras, sin errores de layout en los casos normales |

Los diagnósticos adicionales reproducen que `ready` se resuelve después de un fallo de layout, que una secuencia conserva su temporizador tras `destroy()`, y que el panel conserva atributos de evento de HTML y un `href="javascript:…"` recibido por `files[].url`. Los últimos dos no ejecutan un ataque en el diagnóstico: comprueban que esos datos atraviesan el render sin el filtrado que sí tienen los enlaces relacionados.

La verificación visual usa snapshots SVG rasterizados con las herramientas del repo. La integración disponible de navegador rechazó abrir la página local por su política de URLs; no se verificaron pintura real, móvil, fullscreen, CSP ni interacciones entre varios embeds en Chrome, Safari o Firefox.

## Mejoras de performance

El criterio de prioridad es impacto sobre la respuesta de la interfaz y frecuencia de uso. S significa aproximadamente 1–2 días, M 3–5 días, L 1–2 semanas y XL varias semanas para una persona familiarizada con el repo. Son órdenes de magnitud de implementación y verificación, con dependencias; no plazos comprometidos.

| Prioridad | Cambio | Base en el código | Cómo demostrar el resultado | Esfuerzo |
| --- | --- | --- | --- | --- |
| P1 | ELK en worker configurable, con fallback | `layout()` crea `new ELK()` sin opciones en `graphx.js:673` | Medir respuesta durante layout en navegador; resolver ready y errores igual en ambos modos | M |
| P1 | Evitar acciones sin cambio y cachear geometría | `expandTo()` siempre llama `relayout()`; `layout()` recalcula todo | Repetir profundidad u orientación idéntica hace cero llamadas a ELK; revisar invalidación por datos y medidas | M |
| P1 | Reutilizar aristas y labels por ID | `relayout()` conserva nodos pero retira y recrea todas las aristas en `graphx.js:1245` | Un relayout equivalente no crea nuevos paths; mismos marcadores, hit areas, selección y labels | M |
| P1 | Cancelar trabajo y animaciones obsoletas | `layoutId` descarta resultados; `tween()` no comprueba generación o estado muerto | Pulsar rápidamente plegado, orientación y tour termina en la última acción sin escrituras tardías | M |
| P1 | Simplificar detalle a zoom lejano | `setCam()` escala el SVG completo | Reducir texto, filas y filtros al alejar sin perder selección ni accesibilidad | M |
| P2 | Culling por viewport con margen | Todos los nodos visibles por jerarquía entran al DOM | El DOM depende de lo que está en pantalla; reveal y teclado vuelven a montar los destinos | L |
| P2 | Índices de vecinos, descendientes y búsqueda | `degreeOf()`, hover, trace y highlight recorren conjuntos o aristas; búsquedas normalizan texto | Comparar hover, búsqueda y trazado en grafos anchos; invalidar índices al actualizar spec | M |
| P2 | Agrupar escrituras de cámara por fotograma | Pointer/wheel llaman cámara; minimapa y cabeceras se actualizan con ella | Como máximo una actualización visual por frame durante arrastre, con posición final exacta | S–M |
| P2 | Presupuesto de animación y pausa fuera de pantalla | Hay dash animations y pulsos continuos, sombras SVG y blur | No animar embeds ocultos; limitar efectos activos y medir batería/CPU en portátil y móvil | M |
| P3 | Renderer Canvas o híbrido para redes masivas | El renderer y las interacciones actuales están acoplados al DOM SVG | Abrir un spike solo si culling y detalle adaptativo no cumplen un caso real | XL |

ELK ya ofrece soporte de Web Workers mediante `workerUrl` o una fábrica de worker. La integración es viable sin cambiar de algoritmo; full autocontenido necesitaría una estrategia compatible con `worker-src`, y lite podría apuntar a un worker hospedado. El fallback sigue siendo necesario para hosts que no lo admitan. [Documentación de elkjs](https://github.com/kieler/elkjs#usage).

La caché debe incluir orientación, nodos expandidos, filtros, tamaños medidos, modo, opciones de layout y revisión del spec. Gantt usa `now`, y las formas tienen contexto de fechas, dirección y valor máximo: una caché global ingenua puede devolver geometría incorrecta. Conviene empezar por detectar acciones sin cambios y cachear mediciones de texto, antes de almacenar layouts completos.

Como objetivos iniciales propuestos: cero relayouts redundantes, cero tareas largas de ELK en el hilo principal cuando haya worker, y actualización de cámara dentro de un fotograma en el hardware de referencia. La matriz de navegador debe medir percentiles sobre recorridos reales; los números de jsdom son una línea base de CPU y DOM.

## Distribución HTML y contratos de integración

### Perfiles de entrega propuestos

| Perfil | Uso | Composición |
| --- | --- | --- |
| Autocontenido offline | Un HTML portátil con un diagrama | Solo las capacidades del spec; incrustar ELK únicamente si el layout lo usa |
| Página con varios diagramas | Documentación, dashboards y galerías | Un runtime y un CSS compartidos, datos por host, montaje diferido cuando se aproxima al viewport |
| Web con CSP restrictiva | Aplicación corporativa o documentación endurecida | JS/CSS externos del mismo origen, sin autoboot obligatorio, estrategia explícita para estilos y worker |
| Paquete ESM y React | Aplicaciones con bundler | Exports reales por capacidad, tipos completos y dependencias importadas explícitamente |
| Iframe aislado | Embed en un sitio que no debe compartir DOM | HTML autónomo, eventos con `postMessage`, resize y fullscreen con protocolo definido |
| Imagen o modo estático | Correos, documentación imprimible y vista inicial | SVG con tokens resueltos; mejora a interactivo cuando el host lo permita |

El bundle externo compartido ahorra duplicación entre diagramas y aprovecha la caché de HTTP entre páginas. Un full HTML conserva la portabilidad offline. Ninguno sustituye al otro: el ensamblador debería exponer estos perfiles claramente y fallar ante modos desconocidos, sin una degradación inesperada de lite a dev.

### Correcciones previas a ampliar la distribución

| Prioridad | Hallazgo | Cambio propuesto |
| --- | --- | --- |
| P0 | `relayout()` captura el error, lo envía a consola y retorna; `ready` parece correcto (`graphx.js:1158`) | Rechazar `ready` en el montaje fallido; mostrar error recuperable y definir cómo fallan las acciones posteriores |
| P0 | `destroy()` solo limpia parte de los recursos (`graphx.js:2457`) | Detener secuencia, cancelar raf/timers, invalidar callbacks y liberar el worker; probar desmontaje durante layout, reproducción y arrastre de minimapa |
| P0 si recibe datos ajenos | `details_html` y `body_html` se insertan directamente; URLs de `files` no pasan por `resolveLink()` | Definir HTML confiable explícito o sanitización optativa compatible; validar esquemas de URLs tanto en CLI como en runtime |
| P1 | React llama `onReady(inst)` antes de `inst.ready`; los fallos async no llegan a `onError` (`react/graphx-react.js:122`) | Alinear callbacks con el estado real y exponer referencia a instancia; documentar si hay un callback distinto de montaje |
| P1 | Todo cambio de spec recrea la instancia | Añadir `updateSpec()` que preserve cámara, selección, expansión y foco cuando los IDs sobrevivan |
| P1 | Exports de motor y utilidades son scripts de globals; el spec es `unknown` en tipos | Separar fábrica del motor y bootstrap; definir `GraphXSpec`, eventos y tipos de promesas, minimapa y opciones |
| P1 | Hay estilos inline, `<style>` dinámicos y HTML con scripts inline | Publicar perfil de integración CSP y un caso real de prueba; externalizar scripts no resuelve por sí solo los estilos |
| P1 | `SOURCE_HASH` no incluye ELK, generador de bundle ni wrapper React | Manifest de build con entradas y versiones; verificación de frescura antes de emitir o publicar |
| P2 | Bundle y etiqueta de CSS anuncian 1.4, package y motor 1.7.0 | Generar versión desde una fuente y actualizar tamaños y documentación |
| P2 | No hay licencia raíz del proyecto ni manifiesto de avisos de terceros en el árbol revisado | Resolver los metadatos de distribución y mantener identificada la procedencia de ELK antes de publicar un paquete |

El uso directo de HTML puede ser una capacidad intencional para documentos generados por el autor. Lo que debe quedar explícito es el límite de confianza al reutilizar el motor con contenido de usuarios o de otros sistemas. Escapar atributos no elimina un esquema de URL peligroso.

Una CSP que define `script-src` o `default-src` bloquea por defecto JavaScript inline. El perfil de host necesita resolver también sus estilos generados y los orígenes del worker y de ELK. [Referencia de CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy).

Un Web Component con Shadow DOM ofrece aislamiento de CSS, pero requeriría adaptar selectores de tema basados en `:root`, foco, búsquedas DOM y fullscreen. Es una mejora P2 de interoperabilidad, no una simple envoltura del montaje actual. El tema debería entrar por custom properties y eventos públicos. [Uso de Shadow DOM](https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_shadow_DOM).

Para iframes, definir mensajes `ready`, `error`, `resize`, `select` y `navigate`, con versión, identificador de instancia y validación de origen. La aplicación anfitriona debe conocer la altura y los estados del diagrama sin depender de su DOM interno.

## Dirección visual

### Lectura actual

El snapshot del ejemplo PR a profundidad 2 ocupa **6482 × 1515 unidades SVG**. Al ajustar un diagrama tan ancho a una página de 1320 px, el texto se reduce aproximadamente a una quinta parte. Más brillo no arreglaría esa pérdida de lectura: la mayor mejora visual sería una representación resumida cuando está lejos, seguida de una apertura clara del detalle al acercarse.

![Vista general actual del ejemplo de PR](assets/pr-overview.png)

Gantt ya muestra una base visual aprovechable: bandas discretas, fechas, hitos y dependencias sobre tema oscuro. La evolución puede usar ese mismo lenguaje en arquitectura y ejecución, manteniendo jerarquía y contraste.

![Gantt actual con tema oscuro](assets/gantt-dark.png)

Los snapshots son referencia de geometría y jerarquía. El rasterizador aproxima tipografía y resolución de CSS; no prueba la apariencia exacta del navegador ni las animaciones.

### Experiencias espectaculares que encajan en el motor

| Experiencia | Qué ve la persona | Cómo encaja | Coste y límite |
| --- | --- | --- | --- |
| **Zoom semántico** | Lejos: siluetas, nombres de grupos, contadores y conexiones principales. Cerca: tarjetas, métricas y puertos | Aprovecha niveles, tamaños y cámara; separar detalle visual de plegado lógico | M–L; umbrales con histéresis para evitar parpadeo |
| **Flujo de energía** | Paquetes recorren una petición: entrada, servicio, cola y persistencia; cada salto revela un dato | Generalizar `pulse()` de secuencias a los paths del grafo y coordinarlo con tour | M; máximo configurable de partículas activas, sin simular tráfico que no exista |
| **Arquitectura por capas** | Al abrir un sistema, sus hijos emergen de su contenedor y las conexiones se desdoblan conservando contexto | Extiende tween, anclaje y aristas elevadas; ya hay morfología de carpetas | L; IDs estables y cancelación previa obligatoria |
| **Recorrido cinematográfico** | Cámara de conjunto a detalle, pausa narrativa, trayecto destacado y cierre con visión global | Usar tour como timeline determinista, con scrub, pausa y cámara predefinida | M–L; exportación o vídeo sería otra fase |
| **Mapa de impacto de un cambio** | Una onda recorre las dependencias; el riesgo y el cambio real aparecen como color, grosor y badge | Extiende trace, delta y estados; escala visual declarada y leyenda | M; no atribuir riesgo solo por distancia de un nodo |
| **Vista de ejecución sincronizada** | La misma petición se sigue en grafo y secuencia con un cursor temporal compartido | Vincular mensajes a aristas y nodos mediante IDs de ejecución | L; necesita schema temporal y APIs de actualización |
| **Sankey con transición de periodo** | Las cintas cambian de proporción entre dos conjuntos de datos y el detalle explica la diferencia | Usar el layout propio y reconciliación por ID | M–L; preservar masas, unidades y baseline explícitos |
| **Presets de acabado** | Estética técnica sobria, presentación nocturna luminosa o impresión editorial | Tokens ampliados de radio, espaciado, grosor, tipografía y motion; mismos componentes | S–M; contraste y legibilidad primero, efectos acotados |

Estas son propuestas de diseño derivadas de las extensiones disponibles. La mejor primera combinación es **zoom semántico + paquetes en rutas + cámara de recorrido** sobre una arquitectura pequeña. Tiene impacto visual y aprovecha lo que GraphX ya hace bien.

Para esa demo, una petición `Checkout → API → Cola → Worker → DB` mostraría un paquete con método y payload, una espera en cola y una respuesta. Al alejarse, los servicios se convertirían en tres bloques de sistema; al acercarse aparecerían métricas y puertos. Un modo estático conservaría el trayecto numerado y su explicación.

Cada efecto debe aportar una lectura concreta: dirección, cambio, tiempo o foco. Sombras suaves sobre uno o pocos elementos seleccionados son razonables; filtros de glow/blur sobre cientos de nodos compiten con la lectura y el presupuesto de render. Conviene ofrecer `motion: off | subtle | cinematic`, respetar movimiento reducido y pausar cuando el embed queda oculto.

## Expansión de componentes visuales

El catálogo ya tiene rombos, tablas, commits, barras, tickets y tarjetas de árbol. La ampliación más útil es añadir piezas con información y comportamiento propios.

| Componente nuevo | Datos útiles | Aplicaciones | Esfuerzo |
| --- | --- | --- | --- |
| Tarjeta de servicio | Estado, versión, latencia, tasa de errores, capacidad | Arquitectura y operación | M |
| Puertos y contratos | Entradas/salidas nombradas, protocolo y schema | APIs, eventos, UML y hardware | M–L |
| Métrica con sparkline | Serie pequeña, unidad, ventana y umbral | Comparación de servicios y pipelines | M |
| Cola o buffer | Profundidad, throughput y consumidores | Sistemas asíncronos y streaming | M |
| Diff de código compacto | Líneas añadidas/eliminadas y referencia de fichero | Review y árbol de repositorio | M |
| Stack de recursos | Réplicas, shards, regiones o entornos | Infraestructura y despliegues | M |
| Bundle de conexiones | Protocolos y cantidades agregadas, apertura de detalle | Redes densas y sistemas entre dominios | M–L |
| Annotation con ancla | Texto, rango de tiempo o referencia a nodo/arista | Narrativa, incidencias y documentación | S–M |
| Estado operativo | Healthy/degraded/down con texto e icono | Mapas de runtime | S |
| Tabla con puertos por fila | Campos de entidad y relaciones desde un atributo concreto | ER y clases | M–L |

El contrato propuesto de una forma debería reunir `measure`, `render`, `hull/hit`, puntos de conexión y una descripción accesible. El contrato de un layout debe declarar si necesita ELK, cómo agrega jerarquías, qué geometría devuelve y cómo exporta. Un registro público por namespace permitiría extensiones sin editar el catálogo central; `Shapes` de React debería derivarse del mismo registro y resolver cómo aparecen plugins cargados después de crear la fábrica.

Antes de añadir controles a formas React, completar teclado y eventos: hoy una forma con `onClick` recibe `role="button"` y `tabIndex`, pero no maneja Enter/espacio en su componente. También conviene sincronizar tokens light/dark por elemento: el wrapper escoge el color light cuando recibe un par de colores.

## Nuevos diagramas

El criterio es añadir diagramas con una necesidad de lectura distinta, y reutilizar las formas actuales cuando la diferencia sea solo una plantilla.

| Familia propuesta | Valor | Reutilización y trabajo nuevo | Prioridad / esfuerzo |
| --- | --- | --- | --- |
| **BPMN simplificado** | Procesos con eventos, gateways, tareas, pools y excepciones | Lanes, decision y markers; faltan semántica de tokens, tipos de evento y boundary events | P1 / L |
| **Trace y waterfall** | Latencia y causalidad de una petición | Gantt/timeline y secuencias; spans con escala temporal y padre, correlación y errores | P1 / L |
| **DAG de pipelines** | CI/CD, ETL, agentes y ML con ejecución | Grafo actual; plantilla con estados, duración, artefactos y puertos | P1 / M |
| **Mapa de despliegue** | Regiones, clusters, namespaces, workloads y réplicas | Jerarquías, C4 y nuevas tarjetas; plantilla y agrupaciones | P1 / M |
| **Matriz de dependencias** | Leer redes densas sin cruces de aristas | Renderer de filas/columnas y selección sincronizada con grafo | P2 / L |
| **Cuadrantes** | Priorización y comparación de alternativas | Layout XY normalizado y puntos interactivos | P2 / M |
| **XY y barras** | Valores numéricos y tendencias | Ejes, series, escalas y acceso a datos; componente chart específico | P2 / M–L |
| **Radar** | Comparar capacidades o perfiles | Layout polar, series y áreas | P2 / M |
| **Pie y donut** | Repartos simples dentro de tarjetas o reportes | Sectores SVG, etiquetas y tabla de valores accesible | P2 / S–M |
| **Sunburst o árbol radial** | Jerarquías anchas y composición | Datos de jerarquía existentes, geometría polar y navegación | P2 / L |
| **Chords o bundles radiales** | Relaciones entre grandes grupos | Nuevo layout, control de saturación y selección | P3 / L |
| **Packet y mapa de memoria** | Protocolos y estructuras binarias | Grid y bloques; offsets, bits, campos y rangos | P3 / M |

BPMN simplificado sería una capacidad propia: no implica compatibilidad con el estándar completo ni importación BPMN XML. Un pipeline o mapa de despliegue puede empezar como presets de JSON sobre el grafo actual. Trace, matriz y charts sí justifican representaciones nuevas.

El conversor actual rechaza explícitamente pie, quadrantChart, xychart, radar, packet y venn en `graphx-mermaid.js:146`. Mermaid documenta hoy [cuadrantes](https://mermaid.js.org/syntax/quadrantChart.html), [XY](https://mermaid.js.org/syntax/xyChart) y [radar](https://mermaid.js.org/syntax/radar). Si se decide ampliar compatibilidad, debe publicarse una matriz por sintaxis, fixtures positivos y errores claros para lo no implementado.

Los charts necesitan unidades, escalas, series y etiquetas, además de nodos y relaciones. Conviene compartir tokens, selección y componentes SVG, manteniendo un schema de series propio, sin convertir cada valor en un nodo de arquitectura artificial.

## Roadmap propuesto

| Orden | Entrega | Contenido | Criterio de salida |
| --- | --- | --- | --- |
| 1 | Contratos fiables | Errores async, destroy completo, confianza de HTML/URLs, callbacks y tipos React | Montar/desmontar durante tareas deja cero trabajo activo; los errores son observables; teclado equivalente |
| 2 | Performance y medición en navegador | Worker, acciones sin cambios, reutilización de aristas, harness de navegador y presupuestos | Medianas y percentiles por fase; interacción durante layout; matriz de varios embeds y móvil |
| 3 | Distribución modular | ESM, perfiles de build, manifest, carga diferida y runtime compartido | Árbol/gantt/secuencia no incluyen ELK; página de varios diagramas carga cada capacidad una vez |
| 4 | Primera experiencia visual | Zoom semántico, partículas sobre rutas y recorrido de cámara | Demo de checkout legible a tres escalas, con cancelación, pausa y modo estático |
| 5 | Catálogo de información | Servicio, métrica, puerto, cola y annotation | Misma geometría en motor, React y exportación; ejemplos y API de extensión |
| 6 | Dos familias nuevas | Waterfall y BPMN simplificado, o matriz si domina la necesidad de grafos densos | Schema claro, fixtures, explicación del subconjunto y casos de uso reales |

El primer punto requiere aproximadamente una iteración corta; performance y distribución suman varias según CSP y empaquetado. La experiencia visual debería cerrarse con una demo concreta antes de abrir simultáneamente muchas familias de diagramas. La edición visual completa y un renderer WebGL son expansiones costosas que merecen un caso de uso separado.

## Reproducción

Desde la raíz del worktree, con las dependencias del proyecto instaladas:

```sh
node graphx-build.mjs examples/pr-review-stack-202.json --mode dev --out /tmp/graphx-assessment-pr.html
node tools/verify.mjs /tmp/graphx-assessment-pr.html
node tools/verify-mermaid.mjs
node tools/verify-shapes.mjs
node tools/verify-tree.mjs
node docs/assessment/benchmark.mjs > /tmp/graphx-measurements.json
```

Los snapshots guardados se generan con `tools/snap-depth.mjs` y `tools/snapshot-svg.mjs`: profundidad 2 y tema light para PR, profundidad 3 y tema dark para gantt. El snapshot [sankey-light.png](assets/sankey-light.png) usa profundidad 3 y tema light. Estas herramientas requieren jsdom y `rsvg-convert`.

Para una siguiente medición de navegador, fijar tamaños de viewport y fuentes, probar reduced motion y movimiento normal, y separar parse, modelo, layout, DOM, animación y pintura. Incluir PR real, DAG ancho, ciclos, árbol de mil ficheros, varios diagramas, hosts inicialmente ocultos, fallo de carga de ELK y desmontaje en plena interacción. Eso permitirá convertir los objetivos propuestos en compromisos de producto medibles.
