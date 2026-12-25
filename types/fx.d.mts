/* `import 'graphx/fx'` basta: el motor usa los efectos si están registrados al montar. */
import type { GraphXFx } from '../react/index.js';
export declare const fx: { PRESETS: Record<string, object>; DEFAULTS: Record<string, unknown>; resolve(spec?: GraphXFx, opts?: GraphXFx): Record<string, unknown> | null; injectCSS(): void;
  /** El camino más largo según un campo numérico: es el cálculo de `critical` y de `aggregates`. */
  longest(nodes: object[], edges: object[], by: string): { nodes: string[]; edges: string[]; total: number; at: Map<string, number> } | null; [key: string]: any };
