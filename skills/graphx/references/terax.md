# Elegir una vista en Terax

Elige según lo que la persona quiera hacer después. Consulta las herramientas disponibles en esta sesión. El conector de Terax y el mod de Claude son independientes.

| Intención | Vista | Cómo abrirla |
|---|---|---|
| Explorar un sistema, plegar niveles o conservar el JSON | Documento GraphX | `terax_open_view` con `action: "open_graphx"`, `source` como cadena JSON y un `graphId` estable |
| Conservar el código y navegar el resultado | GraphX desde texto | `convert_to_graphx` con `format: "mermaid"` o `"plantuml"` y `text`. Para editar Mermaid directamente usa `open_mermaid` con `source` |
| Ver las facetas de Orbital, animaciones, una comparación temporal o un atlas web | Vista web integrada | `open_preview` con la URL de bucle local del visor del mod o del HTML generado con el motor que contiene esas funciones |
| Mover elementos a mano o anotar en equipo | Pizarra Excalidraw | `open_sketch` con `source` GraphX o Mermaid. Para incorporar contenido a una pizarra existente utiliza `import_into_sketch` solo cuando lo pidan |
| Revisar cambios de código | Diagrama de impacto y revisión | Parte de archivos y dependencias comprobados. Para el diff usa `open_git_diff` o `open_git_comparison`. Para el historial usa `open_git_history` y para una versión concreta `open_commit_file` |
| Consultar una captura, PDF, audio, vídeo o el código de un archivo | Visor de archivo | `open_file` con `path`. Una captura sirve para comprobar el aspecto. La interacción requiere una vista navegable |

## Abrir y continuar

- En una instancia conectada, lee `terax_inspect` con `action: "guide", topic: "overview"` y luego `snapshot`. Usa `status` si falla la conexión. Consulta `list_commands` para resolver dudas sobre los argumentos instalados. Las acciones de apertura de la tabla pertenecen a `terax_open_view`.
- Respeta la ubicación solicitada. `open: "beside"` permite comparar con el código. `open: "tab"` da una pestaña independiente. `place_graphx` mueve un documento a `left`, `right`, `floating` o `tab`. Comprueba la respuesta y la pestaña activa. Distingue entre abrir la vista y haber visto su contenido.
- Para cambiar un diagrama ya abierto lee `read_graphx` por `graphId`. Conserva las ediciones y pasa el `documentId` y la revisión como `expectedRevision` a `update_graphx` con el JSON o a `apply_text_to_graphx` con el texto fuente y su formato. Si cambió la revisión, relee antes de integrar. Evita duplicar pestañas o sustituir trabajo ajeno.
- En la pizarra, consulta `sketch_library` por `category` (`kind`, `shape`, `edge`). Usa `inspect_sketch` para obtener los identificadores y `edit_sketch` para operaciones `component`, `connect` y `update`. Ejemplos habituales son `kind:service`, `shape:c4-db`, `shape:kpi`, `edge:event`. Para volver al dato usa `read_sketch` con `format: "graphx"` o `convert_sketch`. Para entregar una imagen usa `export_sketch` con `fileType: "png"` o `"svg"`. Si piden revisar una explicación grabada, `list_sketch_recordings` y `read_sketch_recording` dan la transcripción y la secuencia temporal de las acciones.
- La biblioteca de la pizarra, el documento nativo y el motor de la vista web pueden tener versiones distintas. Comprueba la superficie elegida. Conserva el JSON original al convertir. Si hace falta un efecto del motor local y el usuario pidió Terax, abre el visor dentro de Terax. Para un HTML autónomo utiliza una URL en 127.0.0.1 que sirva exclusivamente el archivo solicitado. Evita exponer el directorio del proyecto. Si ya hay un visor del mod con el diagrama correcto, reutiliza la URL de `view` con `image: false`.

## Estudio de iconos en la vista web

Si piden probar las opciones visuales, usa la demo interactiva cuando tengas el repositorio de GraphX. Desde su raíz, `node examples/fx/iconos.mjs` valida las tres vistas y genera `examples/arquitectura.html`. Sirve ese archivo en bucle local como se indica arriba y usa `open_preview`. Los fragmentos van al final de la URL.

| Vista | Qué se puede comprobar |
|---|---|
| Pedidos, sin fragmento | Abre la leyenda, selecciona «Plataforma» para ver el equipo y después «Pedidos» para ver el módulo. La pestaña lateral abre el minimapa. |
| Red privada, `#red` | Sigue el cambio desde los actores y la fábrica de software hasta la red. Pliega el perímetro. Prueba otro color para el firewall y «Heredar» para recuperar el del nodo. |
| Acabados, `#acabados` | Compara las seis cajas, selecciona el agente de entrega y cambia el radar por destellos. El botón de efectos pausa el movimiento cuando está disponible. |

Elige la pieza, una colección, un símbolo, tamaño, color y efecto. Las tarjetas y anotaciones compatibles ofrecen además el acabado. «Copiar JSON» entrega los campos de la pieza. «Restaurar pieza» recupera sus valores iniciales. Los cambios se mantienen al pasar de una vista a otra durante esa sesión. Para conservarlos, aplica esos campos al documento solicitado.

Si solo está disponible el mod, dibuja el [ejemplo de red](iconos.md) con `show.spec` y abre el visor con `view`. Permite mostrar los gráficos y cambiarlos con `patch`. Los controles del estudio pertenecen a la demo.

## Peticiones que combinan capacidades

- **«Enséñame cómo compramos y quién responde si cae la cola».** Abre el mapa con equipos y módulos. Traza el camino de un pedido, luego muestra el impacto desde la cola. Distingue una dependencia observada de una caída hipotética. En el mod usa `guide.trace` y `guide.blast`.
- **«Pasa este flujo a la pizarra para retocarlo».** Usa la fuente original, comprueba los componentes disponibles y abre una pizarra editable. Verifica los enlaces de los elementos importados. Mantén los detalles que no se puedan trasladar en la fuente.
- **«Compárame dos versiones de esta PR».** Usa el rango de commits solicitado. Conserva los mismos IDs y las mismas escalas para los dos diagramas. Marca deltas, archivos y equipos. Muestra el diff cuando quieran verificar una afirmación.
- **«Ponlo en mi terminal».** El mod ofrece `cells` para navegar, `image` para un PNG en terminales compatibles y `raster` para medios bloques. `/graphx-mod caps` informa de la detección. La compatibilidad con gráficos depende del host que integra libghostty. No des por hecho que el nombre del emulador la garantiza.
