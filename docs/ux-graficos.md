# Propuesta de UX para GraphX

Quien abre el diagrama debería poder seguir un proceso, comprobar su resultado y encontrar la explicación sin perder el contexto. La primera entrega agrupa esas tres tareas en una vista.

![Del carrito al recibo. La conversión alcanza el 74 % frente a una meta del 70 %. El envío de recibos queda un punto por debajo de su meta.](img/compra.png)

## Probar los iconos en una arquitectura

Ejecuta `node examples/fx/iconos.mjs` y abre `examples/arquitectura.html`. La página incluye el [mapa de pedidos](../examples/fx/arquitectura.json), una [red privada](../examples/fx/red.json) y un [cuaderno de acabados](../examples/fx/acabados.json). Las tres vistas funcionan sin conexión. Elige la pieza, una colección y un símbolo. El control de tamaño aplica el cambio al soltarlo. **Copiar JSON** da los campos para otro diagrama. **Restaurar pieza** recupera los valores iniciales de esa pieza. Los cambios de la sesión quedan en memoria.

![Arquitectura de pedidos con el selector de símbolos](img/arquitectura.png)

Abre **Leyenda** y elige «Plataforma». Se resaltan sus cuatro piezas. Quita el filtro y elige «Pedidos» para ver el módulo que comparten dos equipos. La inicial dentro del círculo indica el responsable. Los colores de los iconos indican la función. Cada fila explica su propio criterio.

La [guía de iconos](../skills/graphx/references/iconos.md) incluye los 56 nombres, tamaños y un ejemplo. El catálogo interactivo se distribuye aparte del motor. El dibujo de una tarjeta solo crea los trazados del icono elegido.

## Comparar efectos y acabados

En **Red privada**, cambia el tinte del firewall o elige **Heredar** para recuperar el verde de la red. Pliega el perímetro para seguir la entrega a nivel de módulos. En **Acabados**, prueba el mismo mensaje en cristal, bajorrelieve y boceto. Cambia a la pieza «Agente de entrega» para comparar el barrido del radar con las ondas de señal. El botón **Efectos** pausa el movimiento de los iconos en la vista actual.

![Seis superficies bajo tres emblemas con destellos, pulso y radar](img/acabados.png)

## Probar la experiencia

El [ejemplo de compra](../examples/fx/compra.json) usa datos ficticios. Este comando genera una página autónoma que se puede abrir sin conexión.

```sh
node graphx-build.mjs examples/fx/compra.json --out examples/compra.html --height 552 --strict
```

1. **Seguir el pedido.** Pulsar **Flujo** recorre el paquete, la tarjeta y el avión de papel. Cada `emblem` cambia de gesto al recibir la onda. **Órbitas** detiene el movimiento ambiental. Ambos efectos se omiten cuando el sistema pide reducir el movimiento.
2. **Comprobar el resultado.** En la línea de tiempo, pasar de las 13:00 a las 17:00. La entrega rápida baja del 99 % al 97 % y cruza la marca del 98 %. Cada `dial` dibuja el valor con un arco y la meta con un triángulo. Las curvas inferiores permiten comparar las dos métricas en una escala común.
3. **Investigar un cambio.** Abrir «Compras de hoy frente a ayer». El nodo `diverging` muestra cinco canales con signo y un eje común. El indicador «+2» cuenta los canales restantes. El panel permite recorrer las siete filas. El desglose refleja el cierre y permanece fijo al cambiar de hora.
4. **Encontrar la voz del cliente.** Buscar `pague` y pulsar Intro para abrir la cita que contiene «Pagué». Las flechas recorren coincidencias y Esc limpia la búsqueda. Las cajas `quote` atribuyen la cita a su fuente y los avisos `callout` destacan una acción.
5. **Cambiar de pantalla.** Al reducir el lienzo por debajo de 740 px, los nueve nodos se apilan en orden de lectura. El umbral es opcional y se configura con `layout.stackBelow`. Las rejillas que fijan coordenadas en la raíz mantienen su distribución.

## Utilizar Orbital en otro diagrama

```json
{
  "title": "Confirmación de pago",
  "fx": "orbital",
  "nodes": [
    { "id": "pago", "shape": "emblem", "kind": "card", "label": "Pago", "color": "#6bbaff" },
    { "id": "ok", "shape": "dial", "label": "Primer intento", "value": 93, "target": 95, "unit": "%" }
  ],
  "edges": [{ "id": "a", "from": "pago", "to": "ok" }]
}
```

El paquete usa `kind: "cart"` y el avión de papel usa `kind: "mail"`. Para escoger el dibujo sin cambiar el tipo se usa `icon`. El emblema sin símbolo reconocido por `kind` usa la gema. Para una versión compacta del indicador, cambiar `dial` por `bullet`. La vista de texto del terminal usa una barra con la marca de objetivo.

## Criterios de diseño y rendimiento

| Decisión aplicada | Efecto para el lector | Coste |
|---|---|---|
| Valores, signos y marcas además del color | Se distingue el sentido del cambio en monocromo | Las barras y esferas reutilizan SVG y las animaciones de `setData` |
| Altura estable para las métricas | Los nodos vecinos y el foco permanecen en su sitio al actualizar valores | Cambiar `value`, `target` o `parts` evita recalcular el layout |
| Cuerpo de texto limitado y nombre accesible completo | Se puede leer la cita completa en el panel o con lector de pantalla | Hasta ocho líneas de cuerpo por caja |
| Resultados exactos antes de los parciales | Una coincidencia exacta sigue apareciendo aunque haya muchos prefijos | Índice bajo demanda y ocho resultados visibles, sin ordenar toda la colección |
| Filas del gráfico en orden de entrada | El autor elige qué destacar y el panel da acceso al resto | Se dibujan cinco filas por vista. La terminal en modo texto conserva hasta doce en el detalle |

### Mediciones locales

Comparación con `c1a85c8` mediante gzip de Node con nivel 9. El paquete ligero pasa de 171 495 a 187 354 bytes (+9,25 %). El completo pasa de 611 465 a 627 726 bytes (+2,66 %). La captura y los ejemplos quedan fuera de ambos paquetes. No se añaden dependencias.

`node tools/bench-shapes.mjs` mide la preparación del árbol SVG en Node 22.22.0. En una ejecución local, la mediana de nueve tandas de 5 000 piezas fue de 3,43 µs por gráfico de variaciones con 7 filas y 3,26 µs con 5 000 filas. Ambos generaron 19 elementos. La diferencia de tiempo es pequeña y puede variar entre ejecuciones. La prueba excluye la lectura de JSON, el layout y el pintado del navegador.

## Siguientes mejoras propuestas

| Prioridad | Cambio | Cómo decidir si merece incorporarse |
|---|---|---|
| 1 | Añadir una escala compartida opcional a grupos de indicadores | Comparar dos metas con rangos distintos y comprobar si los lectores identifican cuál está más lejos de su objetivo |
| 2 | Permitir fijar dos nodos para compararlos en el panel | Medir si disminuyen las aperturas del panel al contrastar datos de dos equipos, sin duplicar el diagrama |
| 3 | Ofrecer un modo compacto para anotaciones largas | Probar un tablero con cien notas y comprobar que el texto completo siga disponible por teclado y en la búsqueda |

La [referencia del JSON](referencia.md) y el [catálogo](catalogo.md) describen las opciones disponibles.
