/* `import 'graphx/panels'` basta: registra las formas de panel y el layout `dashboard`. */
export declare const panels: {
  names: string[];
  has(name: string): boolean;
  /** HTML de un panel suelto. */
  block(block: object, ctx?: { lang?: 'es' | 'en' }): string;
  /** Líneas de texto para un terminal. */
  text(node: object, ctx?: { lang?: 'es' | 'en'; w?: number; rows?: number }): { t: string; tone?: string }[];
  /** Los mismos datos en tabla, o null si no hay. */
  table(node: object, ctx?: { lang?: 'es' | 'en' }): { cols: string[]; rows: unknown[][] } | null;
  [key: string]: any;
};
