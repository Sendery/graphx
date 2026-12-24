/* `import 'graphx/icons'` basta para que valgan todos los nombres. Para no llevar la biblioteca entera, incrusta en
   el JSON solo los que usa: `mount(host, iconLib.embed(spec))`. */
export interface IconPaths { o: string; i: string; s: string }
export declare const iconLib: {
  areas: { id: string; es: string; en: string; names: string[] }[];
  names: string[];
  license: string;
  resolve(name: string): string | null;
  has(name: string): boolean;
  get(name: string): IconPaths | null;
  info(name: string): { name: string; area: string; es: string[]; en: string[] } | null;
  search(text: string, opts?: { area?: string; limit?: number }): string[];
  suggest(name: string, max?: number): string[];
  pick(spec: object, extra?: string[]): Record<string, IconPaths>;
  embed<T extends object>(spec: T, extra?: string[]): T;
};
