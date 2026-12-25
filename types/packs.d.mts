/* `import 'graphx/packs'` basta: registra los seis packs y el motor admite `pack: "process"` y `extends`. Sin él, el motor
   solo entiende un pack ya resuelto (el objeto que devuelve `resolve`). */
import type { GraphXCategory, GraphXPack } from '../react/index.js';
export declare const packs: {
  readonly names: string[];
  CATEGORIES: GraphXCategory[];
  has(name: string): boolean;
  /** Registra un pack propio y devuelve su nombre. */
  define(pack: GraphXPack & { name: string }): string;
  /** El pack entero, con lo que hereda ya mezclado. Lanza un error si no existe o si `extends` da vueltas. */
  resolve(pack: string | GraphXPack): GraphXPack;
  /** Solo los tipos que usa un diagrama: lo que mete el ensamblador en la página. */
  pick(pack: GraphXPack, spec: { nodes?: unknown[]; edges?: unknown[] }): GraphXPack;
  /** Errores de escritura de un pack resuelto; vacío si está bien. */
  lint(pack: GraphXPack, hasIcon?: (name: string) => boolean): string[];
  /** Las reglas del pack (ya resuelto) sobre un diagrama. */
  check(spec: object, pack: GraphXPack, opts?: { model?: unknown; hasIcon?: (name: string) => boolean }): { errors: string[]; warns: string[] };
  checkFields(spec: object): string[];
  version: string;
};
