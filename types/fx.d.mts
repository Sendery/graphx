/* `import 'graphx/fx'` basta: el motor usa los efectos si están registrados al montar. */
import type { GraphXFx } from '../react/index.js';
export declare const fx: { PRESETS: Record<string, object>; DEFAULTS: Record<string, unknown>; resolve(spec?: GraphXFx, opts?: GraphXFx): Record<string, unknown> | null; injectCSS(): void; [key: string]: any };
