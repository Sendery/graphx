# Ejemplos del repositorio

Cada ejemplo se convierte en una página con `node graphx-build.mjs <fichero>` (añade `--out x.html`).
Los que llevan datos sintéticos se regeneran con su script.

| Ejemplo | Qué demuestra | Se regenera con |
|---|---|---|
| [Checkout de la tienda](#checkout-de-la-tienda) | línea de tiempo TSV, calor, caudal, equipos, impacto, paneles ricos, secuencia | `node examples/fx/software/gen.mjs` |
| [Postmortem de un incidente](#postmortem-de-un-incidente) | cronología minuto a minuto, eventos, recorrido narrado, acciones | `node examples/fx/gen-ejemplos.mjs` |
| [La carga nocturna de datos](#la-carga-nocturna-de-datos) | CSV en formato largo con `tools/timeline.mjs`, caudales, retraso como calor | `node examples/fx/gen-ejemplos.mjs` |
| [Clúster de Kubernetes](#clúster-de-kubernetes) | tres niveles, calor que sube al contenedor, rollout, CrashLoopBackOff | `node examples/fx/gen-ejemplos.mjs` |
| [CI/CD en Mermaid](#cicd-en-mermaid) | Mermaid válido con datos `@gx`, tema `neutral`, formas con extras | (a mano) |
| [Plataforma de pagos en vivo](#plataforma-de-pagos-en-vivo) | el JSON base de la demo en vivo: KPI, gauge, donut, alertas | (a mano) |
| [Almacén de Getafe](#almacén-de-getafe) | proceso de negocio con calor, ritmo y KPIs | (a mano) |
| [Galería de piezas](#galería-de-piezas) | cada clase de pieza en una rejilla, con un bloque distinto en cada panel | `node examples/fx/galeria.mjs` |
| [Búsqueda de productos](#búsqueda-de-productos) | Mermaid con `@{…}` y `%% @gx` | (a mano) |
| [Incorporación de una persona](#incorporación-de-una-persona) | proceso de RR. HH. sin código: carriles, niveles, flujo | (a mano) |
| [Radar de PRs](#radar-de-prs) | estados propios, enlaces y recorrido generados desde datos | `node examples/warehouses-pr-radar/gen-graph.mjs` |
| [Revisión de una PR](#revisión-de-una-pr) | diff de 73 piezas en cuatro niveles | (a mano) |
| [Atlas de una tienda](#atlas-de-una-tienda) | varias perspectivas con las piezas compartidas, fichas e interiores | `node examples/fx/build-atlas.mjs <salida.html>` |
| [Ejes: blueprint y Wardley](#ejes-blueprint-y-wardley) | la posición significa algo: bandas con líneas con nombre, un mapa de evolución y una matriz de interesados | (a mano) |
| [Bucles de la tienda](#bucles-de-la-tienda) | diagrama de bucles causales: signos, retrasos, bucles R/B con nombre y meta, riesgo de oscilación, recorrido | (a mano) |
| [Packs de dominio](#packs-de-dominio) | un mapa por vocabulario: proceso, negocio, árbol de oportunidades, argumento y software ampliado; fuentes, confianza y acumulados | (a mano) |
| [Trampas y dónde intervenir](#trampas-y-dónde-intervenir) | posibles trampas, puntos de apalancamiento, «ver como» un actor, dos modelos clásicos | (a mano) |
| [Préstamo entre bibliotecas](#préstamo-entre-bibliotecas) | tres recorridos, cada uno con su pregunta y su filtro; uno, con versión fácil | (a mano) |
| [Pedido en curso](../examples/fx/senales.json) | todas las señales a la vez, el camino crítico y el antes y después, con el tema `nordico` | (a mano) |
| [Estudio de temas](../examples/temas/build.mjs) | un diagrama en los doce temas, seis tipos de diagrama, el tema de tu marca y el contraste medido | `node examples/temas/build.mjs <salida.html>` |
| [Tableros de datos](#tableros-de-datos) | los 13 paneles en tres tableros: un servicio, un negocio (en inglés) y una casa con placas, con equipos conectados | (a mano) |
| Mermaid, uno por tipo | `examples/mermaid/*.mmd`: flowchart, secuencia, clases, estados, ER, gantt, git, C4… | (a mano) |

## Checkout de la tienda

`examples/fx/software.json` · el mapa de servicios de la pestaña Software. La tabla de 24 filas × 22 series
la escribe `software/gen.mjs`, como saldría de una consulta horaria.

![Checkout de la tienda](img/ej-software.webp)

## Postmortem de un incidente

`examples/fx/postmortem.json` · la caída del inicio de sesión del 2 de octubre, cada 2 minutos de 10:36 a
11:28. Seis eventos en la línea de tiempo, un recorrido de cinco pasos («Qué pasó») y, en los paneles, la
causa raíz, la cronología, las conexiones de la base de datos y el checklist de acciones.

![Postmortem a las 10:50](img/ej-postmortem.webp)

## La carga nocturna de datos

`examples/fx/pipeline-datos.json` · del CRM, el ERP y la analítica web al lakehouse. La línea de tiempo
sale de `datos/pipeline.csv` en formato largo (`time,id,field,value`) y de `datos/pipeline-eventos.tsv`:

```bash
node tools/timeline.mjs examples/fx/pipeline-datos.json examples/fx/datos/pipeline.csv --events examples/fx/datos/pipeline-eventos.tsv
```

![La carga nocturna a las 03:40](img/ej-pipeline.webp)

## Clúster de Kubernetes

`examples/fx/kubernetes.json` · namespaces → deployments → pods. El calor es la CPU de cada pod y un
deployment plegado enseña el máximo de los suyos; checkout está a mitad de un rollout y un pod de pagos en
CrashLoopBackOff. Abre el nivel «Pod».

![El clúster a nivel de pod](img/ej-kubernetes.webp)

## CI/CD en Mermaid

`examples/fx/ci-cd.mmd` · un pipeline de despliegue que sigue siendo Mermaid válido: la duración de cada
etapa como calor, el canario con su progreso, los equipos y, por `%% @gx`, los resultados de las pruebas.

![CI/CD](img/ej-ci-cd.webp)

## Plataforma de pagos en vivo

`examples/fx/plataforma-viva.json` · el JSON de partida de la pestaña En vivo.

![Plataforma de pagos](img/ej-plataforma-viva.webp)

## Almacén de Getafe

`examples/fx/almacen.json` · del camión al transportista, con el tiempo en cola como calor.

![Almacén](img/ej-almacen.webp)

## Galería de piezas

`examples/fx/galeria.json` · ver [catalogo.md](catalogo.md).

![Galería](img/demo-galeria.webp)

## Búsqueda de productos

`examples/fx/arquitectura.mmd` · ver [efectos.md](efectos.md#formas-de-mermaid-con-datos).

![Búsqueda de productos](img/fx-formas-mermaid.webp)

## Incorporación de una persona

`examples/onboarding-proceso.json` · un proceso entre departamentos, vertical y con colores.

![Incorporación](img/ej-onboarding.webp)

## Radar de PRs

`examples/warehouses-pr-radar.json` · las PRs de un proyecto y sus dependencias, generado desde
`warehouses-pr-radar/data.js`.

![Radar de PRs](img/ej-radar.webp)

## Revisión de una PR

`examples/pr-review-stack-202.json` · el ejemplo con el que nació GraphX: un diff en cuatro niveles.

![Revisión de una PR](img/ej-pr-review.webp)

## Atlas de una tienda

`examples/fx/atlas.json` (en inglés, `examples/en/fx/atlas.json`) · no es un diagrama sino un atlas: 20 piezas
declaradas una vez y siete perspectivas que las usan (arquitectura, ciclo de un pedido, flujo de datos, impacto,
cambios del sprint y, por dentro, Pagos y los estados de un pedido). Se monta con `examples/fx/atlas.js`;
`node examples/fx/build-atlas.mjs <salida.html> [--lang en]` hace la página. Ver [la demo](demo.md#atlas).

![El atlas](img/demo-atlas.webp)

## Ejes: blueprint y Wardley

`examples/axes/` (en inglés, `examples/en/axes/`) · tres diagramas en los que la posición significa algo, con
`axes` y `at` en cada pieza. El service blueprint del primer pedido de la tienda (etapas × lo que ve quien compra y lo
que no, con las líneas de interacción y de visibilidad), su mapa de Wardley (qué se construye y qué se compra) y la
matriz de interesados de un cambio de pasarela de pagos.

![Service blueprint del primer pedido](img/ej-blueprint.webp)

![Mapa de Wardley de la tienda](img/ej-wardley.webp)

## UML

`examples/uml/` (en inglés, `examples/en/uml/`) · cinco diagramas de la misma tienda con notación de UML: las
**clases** del dominio de pedidos (estereotipos, herencia, composición, multiplicidades y la complejidad de cada
método como insignia), sus **componentes** (interfaces ofrecidas y requeridas), el **despliegue** (nodos y
artefactos), los **estados** de un pedido (actividades internas, historia, elección) y los **casos de uso**
(«include» y «extend»). Cada relación es un `rel`; las puntas, el trazo y la leyenda los pone el motor.

| | |
|---|---|
| ![Diagrama de clases](img/uml-clases.webp) | ![Máquina de estados](img/uml-estados.webp) |

![Diagrama de componentes](img/uml-componentes.webp)

![Diagrama de despliegue](img/uml-despliegue.webp)

![Casos de uso](img/uml-casos.webp)

`examples/plantuml/` (en inglés, `examples/en/plantuml/`) · los mismos tipos escritos en PlantUML, uno por fichero
`.puml`: `node graphx-build.mjs examples/plantuml/class.puml --out /tmp/clases.html` los convierte y los dibuja.

## Agent Flow

`examples/agent-flow.json` · no es un grafo de GraphX sino un mapa de agentes: un coordinador, una rama con su
agente principal, una revisión delegada que ya ha vuelto, un monitor a la escucha y otra rama de shell enlazada
por un fichero compartido. El builder reconoce el objeto `agentFlow` y emite una página con su propio visor, sin
ELK ni el motor de grafos ([agent-flow.md](agent-flow.md)).

![Un mapa de agentes con Agent Flow](img/ej-agent-flow.webp)

`examples/agent-flow-migration.json` · una migración con dieciséis ramas a medio terminar: fallos, un tercer intento,
una rama que espera una decisión y otra en cola. Sirve para probar el filtro por estado, el plegado de las ramas
terminadas y la vista de lejos.

![Dieciséis ramas de una migración, con fallos y reintentos](img/ej-agent-flow-migracion.webp)

`examples/agent-flow-incident.json` · un incidente grabado de principio a fin, con los hechos de cada agente (`events`).
Se reproduce sobre el mapa o se lee en la cronología, que aquí tiene marcado el camino crítico.

![La cronología de un incidente, con el camino crítico marcado](img/ej-agent-flow-cronologia.webp)

## Bucles de la tienda

`examples/systems/tienda.json` (en inglés, `examples/en/systems/`) · por qué vender más no basta: la publicidad
refuerza el crecimiento (R1), el almacén se satura y las reseñas tardan dos meses en notarlo (B2), y contratar
llega seis semanas tarde (B1). Cada arista lleva su signo y su retraso; el motor encuentra los bucles, avisa de los
que pueden oscilar y los pone en la leyenda y en el panel.

![Bucles de la tienda](img/ej-bucles.webp)

## Trampas y dónde intervenir

`examples/systems/bahia.json` (en inglés, `examples/en/systems/`) · dos flotas inventadas pescan en la misma bahía. La leyenda
enumera cuatro posibles trampas (la carrera de barcos, el recurso común, la cuota que se esquiva y una meta que no mide lo que
dice) con su salida, y los puntos donde intervenir. En el panel de «Patrones», «Ver como» enseña con qué deciden.

`poblacion.json` e `inventario.json` son dos modelos clásicos de Donella Meadows: un bucle de cada clase sobre la misma
existencia, y un concesionario cuyo inventario oscila por los retrasos.

## Packs de dominio

`examples/packs/` (en inglés, `examples/en/packs/`) · uno por vocabulario ([referencia](referencia.md#21--packs-de-dominio)):

- `biblioteca.json` (`process`) · un libro que solo tiene otra biblioteca, desde que se pide hasta que se recoge. Los días de
  cada paso se suman por el camino más largo.
- `panaderia.json` (`business`) · a quién sirve una panadería, con qué cuenta y qué mueve sus suscripciones.
- `remo.json` (`tree`) · el árbol de oportunidades de un club de remo: cada prueba lleva a un resultado.
- `silencio.json` (`concept`) · un argumento con lo que lo apoya y lo que lo contradice; cada evidencia lleva su fuente y su confianza.
- `reservas.json` (`software` ampliado) · la web de reservas del club, con dos tipos propios.

## Préstamo entre bibliotecas

`examples/biblioteca.json` (en inglés, `examples/en/biblioteca.json`) · una red ficticia de bibliotecas, contada con tres
preguntas: qué partes hay, qué pasa al reservar un libro de otra sede y qué hay que tocar para abrir una nueva. Cada
recorrido se ve en su filtro, y el de la reserva tiene versión **Fácil**, con la misma analogía de principio a fin.

![Un paso de la reserva, en su versión fácil](img/ej-biblioteca.webp)

## Tableros de datos

`examples/panels/` · tres tableros con `layout.mode: "dashboard"` y datos inventados. `servicio.json` cuenta un incidente:
el despliegue `v183` sube la latencia y se revierte, y los paneles comparten el eje, así que el cursor señala el mismo
instante en todos.

![Tablero de un servicio](img/cat-paneles.webp)

`negocio.json`, en inglés: ingresos contra objetivo, embudo, tabla por región, campañas y calendario de pedidos.

![Tablero de negocio](img/ej-negocio.webp)

`energia.json`: placas, inversor, batería y red como piezas conectadas, junto a lo que producen y consumen.

![Casa solar](img/ej-casa-solar.webp)
