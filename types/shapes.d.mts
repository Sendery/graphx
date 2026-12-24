import type { GraphXShapeNode, GraphXShapeTree } from '../react/index.js';
export interface GraphXShapeContext { textW?(text: string, size: number, weight?: number, mono?: boolean): number; lang?: 'es' | 'en'; dir?: 'right' | 'down'; [key: string]: unknown }
export declare const shapes: {
  names: string[];
  has(name: string): boolean;
  measure(node: GraphXShapeNode, ctx: GraphXShapeContext): { w: number; h: number; [key: string]: unknown };
  render(node: GraphXShapeNode, w: number, h: number, ctx: GraphXShapeContext, lay?: unknown): GraphXShapeTree;
  [key: string]: any;
};
