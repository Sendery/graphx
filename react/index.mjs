/* Entrada ESM para bundlers (Vite, esbuild, webpack): carga las formas y el puente de React y
 * exporta los componentes con el React de la aplicación. El motor (graphx.js) y los conversores de
 * Mermaid (graphx-mermaid.js) y PlantUML (graphx-plantuml.js) se importan aparte cuando se usa <GraphX>. Los
 * paneles de datos también: `import 'graphx/panels'` antes que el motor. */
import React from 'react';
import '../graphx-shapes.js';
import '../graphx-layouts.js';
import '../graphx-tree.js';
import './graphx-react.js';

const api = globalThis.GraphXReactFactory(React, () => globalThis.GraphX || {});
export const { GraphX, GraphXShape, GraphXScope, Shapes, toReact } = api;
/* árboles de ficheros: rutas, salida de `tree` o git → spec de GraphX (graphx-tree.js) */
export const tree = globalThis.GraphX.tree;
export default api;
