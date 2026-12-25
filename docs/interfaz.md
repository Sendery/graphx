# La interfaz: controles, atajos y tamaños

Qué hay en pantalla cuando se abre un diagrama, cómo se maneja con ratón, teclado y dedo, y qué puede ajustar
la página que lo aloja. Lo que se escribe en el JSON está en la [referencia](referencia.md).

## Dónde está cada cosa

Un control solo aparece si ese diagrama lo necesita: sin carriles no hay «Marcos», sin `delta` no hay «Solo cambios»,
sin recorrido no hay «Presentar».

| Zona | Controles |
|---|---|
| Barra, a la izquierda | pestañas (Grafo y una por secuencia), **Buscar**, nivel de detalle, «Solo cambios», «Ficheros», «Equipos», «Flujo» |
| Barra, a la derecha | **Leyenda**, **Vista**, **Presentar** y pantalla completa |
| Menú «Vista» | *Nivel de detalle* (expandir y plegar todo) · *Mostrar* (marcos, minimapa, movimiento) · *Disposición* (orientación) · *Analizar* (matriz, explicaciones) · *Atajos y gestos* |
| Sobre el lienzo | zoom (−, porcentaje, +, ver entero) abajo a la derecha; minimapa abajo a la izquierda, solo si hay algo fuera de la vista; mando de la secuencia en su pestaña |
| Debajo | la línea de tiempo y el recorrido, si los hay |

Cuando la barra no cabe, lo menos usado se recoge en «Vista»: primero equipos y flujo, después ficheros, filtros,
«Solo cambios» y, al final, el nivel de detalle. Cada botón dice su nombre y su atajo al pasar por encima o al llegar con el tabulador.

La ficha se abre a la derecha y los controles del lienzo se corren a su lado. El texto del recorrido va debajo del
diagrama, también al presentar: no tapa lo que explica.

Si el diagrama trae varios recorridos, en ese sitio sale la lista de preguntas que contestan. Con uno en marcha, su
pregunta abre la lista para cambiar a otro. **Fácil** lo cuenta sin tecnicismos, si el recorrido trae esa versión.

## Atajos

Funcionan con el foco dentro del diagrama. La misma lista sale con <kbd>?</kbd>.

| Tecla | Qué hace |
|---|---|
| <kbd>/</kbd> | buscar; ↑ ↓ eligen e <kbd>Intro</kbd> abre |
| <kbd>Tab</kbd> | entrar en el diagrama: el lienzo es una sola parada |
| <kbd>←</kbd> <kbd>↑</kbd> <kbd>↓</kbd> <kbd>→</kbd> | con una pieza enfocada, ir a la más cercana en esa dirección; si no, mover el lienzo; en el recorrido, paso anterior y siguiente |
| <kbd>Intro</kbd> | abrir la ficha y entrar en ella; al cerrarla, el foco vuelve a la pieza |
| <kbd>E</kbd> | abrir o plegar la pieza enfocada |
| <kbd>+</kbd> <kbd>−</kbd> · <kbd>1</kbd> · <kbd>0</kbd> | acercar y alejar · 100 % · ver entero |
| <kbd>L</kbd> · <kbd>M</kbd> · <kbd>V</kbd> | leyenda · minimapa · menú «Vista» |
| <kbd>F</kbd> · <kbd>P</kbd> | pantalla completa · presentar |
| <kbd>T</kbd> | elegir un recorrido o cambiar a otro, si hay varios; ↑ ↓ recorren la lista |
| <kbd>Esc</kbd> | cerrar lo último que se abrió: menú, leyenda, ficha, pantalla completa, recorrido |

En un árbol de ficheros las flechas siguen siendo las de un explorador ([referencia, §7.3](referencia.md)).

**Ratón.** Arrastrar mueve el diagrama, también si se empieza sobre una pieza. ⌘ o Ctrl + rueda acerca; con el
diagrama ya pulsado basta la rueda, y dos dedos en un panel táctil lo mueven. Un clic abre la ficha y un doble clic centra.

**Dedo.** Dentro de una página, un dedo de arriba abajo desplaza la página y de lado mueve el diagrama; dos dedos lo
mueven y lo amplían. A pantalla completa, un dedo ya es del diagrama. Los controles miden al menos 44 px.

## Estrecho: manda el contenedor

El cambio depende del ancho del **contenedor**, no de la ventana: un diagrama en una columna de 380 px de una página
ancha se comporta como en un móvil. Por debajo de 720 px:

- los botones pasan debajo del lienzo, con icono y nombre, al alcance del pulgar;
- la ficha y la leyenda son hojas que suben desde abajo; la de la ficha se estira y se cierra arrastrando el asa (o con <kbd>Intro</kbd> sobre ella);
- el minimapa empieza plegado y el buscador se abre sobre el lienzo.

El anfitrión lleva entonces la clase `gx-compact`.

## Estados

- **Primera visita.** Al entrar con el ratón, una línea explica cómo moverse. Sale una vez por navegador (`localStorage`, clave `graphx:coach`) y no aparece con `hints: false`, en el JSON o en `mount`.
- **Cargando.** Un aviso, solo si colocar las piezas tarda más de 180 ms.
- **Sin piezas.** Se dice, y se retiran los controles que no tendrían efecto.
- **Error.** El mensaje y un botón para reintentar. Un JSON que no se puede leer se avisa en el sitio del diagrama.

## Accesibilidad

Botones, pestañas y piezas tienen nombre y estado (`aria-pressed`, `aria-expanded`). A pantalla completa y al presentar, el
diagrama es un `dialog` y el foco no sale de él. El paso del recorrido y el resultado de un filtro se anuncian en una región `aria-live`. Los textos de
la interfaz cumplen AA en claro y en oscuro con los colores de serie; si cambias `accent` en el tema, comprueba el tuyo.
Con `prefers-reduced-motion` no hay transiciones.

## Para quien lo incrusta

| | |
|---|---|
| `hints: false` | sin la explicación de la primera visita (JSON u opción de `mount`) |
| `inst.showHelp(on = true)` | abre o cierra los atajos |
| `inst.refreshTools()` | vuelve a repartir los controles; hace falta solo si la página añade o quita botones de `.gx-tools` |
| `data-gx-float="left\|right\|top\|bottom"` | marca lo que flota sobre el lienzo y a qué borde se pega (la ficha, solo mientras está abierta), para calcular el hueco libre |

El aspecto sale de variables CSS que se pueden redefinir en `.gx`, además de los [colores del tema](referencia.md):

| Variables | Para qué |
|---|---|
| `--gx-f1` … `--gx-f6` | escala de texto: 11, 12, 13, 15, 18 y 22 px |
| `--gx-s1` … `--gx-s4` | espacios: 4, 8, 12 y 16 px |
| `--gx-r1` … `--gx-r3` | radios: 6, 9 y 13 px |
| `--gx-tap` | alto de un control: 32 px, 44 con el dedo |
| `--gx-on-accent` | texto sobre el color de acento |
| `--gx-pop`, `--gx-ease` | sombra de lo que se abre encima y curva de las transiciones |

## Comprobarla

```bash
npm run verify:ui                                  # ratón, teclado y dedo a 1440, 820 y 390 px
npm run verify:ui -- --width 390 --only touch      # solo una combinación
npm run verify:ui -- --shots /tmp/ui               # además guarda capturas
```

Usa un navegador real, con Playwright (`PLAYWRIGHT` y `CHROMIUM` si no está instalado en el proyecto); sin él, avisa y
no falla. Acciona los controles principales y, en cada pantalla, mira que tengan nombre, que ninguno quede tapado, que los flotantes no se pisen, que
con el dedo midan 44 px, que el texto cumpla AA y que la página no se desborde.
