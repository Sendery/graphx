# Reglas de GraphX

## Mantener la biblioteca de Excalidraw con cada cambio

El proyecto debe incluir una biblioteca importable y versionada en `excalidraw/graphx.excalidrawlib`. El objetivo es que quien use Excalidraw pueda componer y editar las mismas visualizaciones que en GraphX.

- **Crear la base.** Si la biblioteca aún no existe, créala a partir del catálogo actual de GraphX. Mantén en `excalidraw/README.md` las instrucciones de importación, la correspondencia entre componentes y las diferencias conocidas.
- **Revisar cada cambio.** Comprueba si afecta a formas, iconos, nodos, cajas de texto, contenedores, conexiones, leyendas, gráficos, estilos o composición. Actualiza la biblioteca, la correspondencia y los ejemplos afectados en el mismo cambio. Si no hay impacto visual, indícalo en el resumen y evita regenerar archivos idénticos.
- **Permitir la composición.** Usa elementos editables de Excalidraw, con texto, colores y tamaños modificables, grupos reutilizables y conectores vinculados cuando corresponda. Conserva los nombres e identificadores estables y reutiliza las definiciones de GraphX cuando sea posible. Una captura del diagrama completo no cumple esta regla.
- **Representar la interacción.** Cuando una animación, filtro, plegado o actualización de datos carezca de equivalente directo, ofrece estados estáticos editables que conserven su significado y documenta cómo usarlos.
- **Verificar antes de cerrar.** Para cambios visuales, importa la biblioteca en una escena vacía y reproduce con sus componentes un ejemplo representativo de GraphX. Comprueba la legibilidad, la jerarquía, los colores y las conexiones al mover o redimensionar las piezas. Guarda los ejemplos de referencia en `excalidraw/examples/` e indica qué se verificó y qué diferencias quedan.
