/* `import 'graphx/elk'`: ELK (solo `layered`, EPL-2.0) dentro de tu bundle, sin descargarlo. No se evalúa hasta el primer
   layout que lo usa. */
export declare function loadELK(big?: boolean): Promise<new (options?: unknown) => { layout(graph: unknown, options?: unknown): Promise<unknown> }>;
