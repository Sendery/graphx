/* `import { mount, fromMermaid } from 'graphx'`: un bundler se queda solo con los módulos usados. Los efectos
   (`graphx/fx`), los temas (`graphx/themes`), los paneles (`graphx/panels`), los packs de
   dominio (`graphx/packs`), el análisis de sistemas (`graphx/systems`), los iconos (`graphx/icons`) y ELK (`graphx/elk`) se importan aparte. */
export * from './core.mjs';
export * from './mermaid.mjs';
export * from './plantuml.mjs';
export * from './shapes.mjs';
export * from './layouts.mjs';
export { tree } from './tree.mjs';
