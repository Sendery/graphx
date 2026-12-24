/* `import { fromPlantUML } from 'graphx/plantuml'`: funciona sin el motor; `mountPlantUML` y `replacePlantUML` lo necesitan. */
import type { GraphXFx, GraphXInstance, GraphXMountOptions } from '../react/index.js';
import type { GraphXSpec } from './core.mjs';
export declare function fromPlantUML(text: string, opts?: { lang?: 'es' | 'en'; title?: string; fx?: GraphXFx }): { spec: GraphXSpec; type: string; warnings: string[] };
export declare function mountPlantUML(host: HTMLElement, text: string, opts?: GraphXMountOptions): GraphXInstance;
/** Sustituye `pre.plantuml`, `div.plantuml` y `code.language-plantuml` (o `-puml`) por diagramas. */
export declare function replacePlantUML(root?: ParentNode, opts?: GraphXMountOptions): GraphXInstance[];
export declare class PlantUMLError extends Error { line: number | null }
export declare const plantuml: { types: string[]; detect(text: string): string | null };
