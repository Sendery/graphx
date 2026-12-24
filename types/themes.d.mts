/* `import 'graphx/themes'` basta: el motor usa los temas si están registrados al montar. */
import type { GraphXTheme } from '../react/index.js';
export interface ThemeSwatch { canvas: string; card: string; ink: string; accent: string; line: string; colors: string[] }
export interface ThemeInfo { name: string; alias: string; label: string; about: string; font: string; radius: number; stroke: number; light: ThemeSwatch; dark: ThemeSwatch }
export declare const themes: {
  readonly names: string[];
  skins: string[];
  list(lang?: 'es' | 'en'): ThemeInfo[];
  /** Registra un tema propio (colores de marca o semillas) y devuelve su nombre. */
  define(name: string, theme: object): string;
  /** Contrastes que el tema incumple; vacío si cumple AA. */
  check(theme: GraphXTheme): { mode: 'light' | 'dark'; what: string; ratio: number; min: number }[];
  /** Los tokens calculados de un tema, o null si no es un tema con nombre ni de marca. */
  tokens(theme: GraphXTheme, mode?: 'light' | 'dark'): Record<string, string> | null;
  [key: string]: any;
};
