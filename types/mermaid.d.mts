/* `import { fromMermaid } from 'graphx/mermaid'`: funciona sin el motor; `mountMermaid` y `replaceMermaid` lo necesitan. */
import type { GraphXInstance, GraphXMountOptions } from '../react/index.js';
import type { GraphXSpec } from './core.mjs';
export declare function fromMermaid(text: string, opts?: { lang?: 'es' | 'en'; title?: string }): { spec: GraphXSpec; type: string; warnings: string[] };
export declare function mountMermaid(host: HTMLElement, text: string, opts?: GraphXMountOptions): GraphXInstance;
/** Sustituye `pre.mermaid`, `div.mermaid` y `code.language-mermaid` por diagramas. */
export declare function replaceMermaid(root?: ParentNode, opts?: GraphXMountOptions): GraphXInstance[];
export declare class MermaidError extends Error { line: number | null }
export declare const mermaidTypes: string[];
