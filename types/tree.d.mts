import type { GraphXTreeEntry, GraphXTreeOptions } from '../react/index.js';
import type { GraphXSpec } from './core.mjs';
export declare const tree: {
  fromPaths(entries: GraphXTreeEntry[], opts?: GraphXTreeOptions): GraphXSpec;
  fromTreeText(text: string, opts?: GraphXTreeOptions): GraphXSpec;
  fromGit(src: { files?: string | string[]; numstat?: string; nameStatus?: string }, opts?: GraphXTreeOptions): GraphXSpec;
  parseTree(text: string): { entries: GraphXTreeEntry[]; root: string | null };
  extColor(ext: string): string | null;
};
