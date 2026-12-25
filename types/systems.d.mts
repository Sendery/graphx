/* `import 'graphx/systems'` registra el análisis de sistemas; necesita también `graphx/fx`, que es quien calcula los bucles. */
import type { GraphXSystemsData } from '../react/index.js';
export declare const systems: {
  /** ¿Trae el JSON algo que analizar? */
  wants(spec: object): boolean;
  /** Bucles, trampas, puntos donde intervenir y acumulados de un diagrama. Función pura. */
  analyze(spec: object, opts?: { lang?: 'es' | 'en' }): Omit<GraphXSystemsData, 'show'> & { warnings: string[] };
  /** Los niveles que admite `leverage` en una pieza o una conexión. */
  LEVELS: number[];
  traps: string[];
  version: string;
  [key: string]: any;
};
