/* El motor: `import { mount } from 'graphx/core'`. Los estilos van aparte (`graphx/graphx.css`) y ELK se carga de
   jsDelivr la primera vez que un grafo lo necesita, salvo que se importe `graphx/elk`. */
import type { GraphXEdge, GraphXFx, GraphXInstance, GraphXMessage, GraphXMountOptions, GraphXShapeNode, GraphXEffects, GraphXInsightsConfig, GraphXPack } from '../react/index.js';
export type * from '../react/index.js';

export type GraphXColor = string | { light?: string; dark?: string };
export interface GraphXLink { kind?: 'jira' | 'pr' | 'notion' | 'artifact' | 'doc' | 'url' | 'node'; url?: string; label?: string; key?: string; number?: number; repo?: string; target?: string; [key: string]: unknown }
export interface GraphXNode extends GraphXShapeNode {
  id: string;
  parent?: string;
  color?: GraphXColor;
  fill?: GraphXColor;
  textColor?: GraphXColor;
  status?: string;
  links?: GraphXLink[];
  details_html?: string;
  [key: string]: unknown;
}
export interface GraphXFlow { id: string; label?: string; participants: (string | { node: string; label?: string })[]; messages: GraphXMessage[]; [key: string]: unknown }
export type GraphXLayoutMode = 'gantt' | 'git' | 'sankey' | 'treemap' | 'timeline' | 'journey' | 'grid' | 'tree' | 'axes';
export interface GraphXLayoutOptions {
  mode?: GraphXLayoutMode;
  lanes?: 'strict' | 'flow';
  cycles?: 'dfs' | 'order' | 'greedy';
  backEdges?: 'route';
  trunks?: boolean;
  gap?: number;
  stackBelow?: number;
  density?: 'compact' | 'auto';
  cards?: 'fit';
  [key: string]: unknown;
}
/** Un paso de un recorrido. Los campos que no están aquí (`insight`, `route`, `effects`…) se admiten sin comprobar. */
export interface GraphXTourStep {
  id?: string;
  title?: string;
  body?: string;
  body_html?: string;
  focus?: { nodes?: string[]; edges?: string[]; messages?: string[] };
  depth?: number;
  expand?: string[];
  collapse?: string[];
  select?: string;
  view?: string;
  /** El mismo paso contado sin tecnicismos: lo enseña el botón «Fácil». */
  simple?: { title?: string; body?: string; body_html?: string };
  [key: string]: unknown;
}
export interface GraphXTour {
  id?: string;
  title?: string;
  question?: string;
  summary?: string;
  /** Solo en `tours`: la etiqueta (o el índice) del filtro de `filters` en el que se ve; `false`, el mapa entero;
   *  sin él, el más pequeño que cubra todo lo que señalan los pasos. */
  filter?: string | number | boolean;
  simple?: { question?: string };
  steps: GraphXTourStep[];
  [key: string]: unknown;
}
/** El JSON de GraphX (docs/referencia.md). Los campos que no están aquí se admiten sin comprobar. */
export interface GraphXSpec {
  title?: string;
  summary?: string;
  lang?: 'es' | 'en';
  direction?: 'right' | 'down';
  initialDepth?: number;
  initialView?: string;
  graphTab?: boolean;
  lanes?: { id: string; label?: string; color?: GraphXColor; [key: string]: unknown }[];
  nodes: GraphXNode[];
  edges?: GraphXEdge[];
  flows?: GraphXFlow[];
  layout?: GraphXLayoutOptions;
  axes?: Record<string, unknown>;
  tour?: GraphXTour;
  /** Varios recorridos, cada uno con la pregunta que contesta. Con `tour` y `tours`, manda `tours`. */
  tours?: GraphXTour[];
  fx?: GraphXFx;
  effects?: GraphXEffects | false;
  insights?: boolean | GraphXInsightsConfig;
  /** Pack de dominio: el objeto resuelto, o un nombre o `extends` si está `graphx/packs`. */
  pack?: string | GraphXPack;
  loops?: { edges: string[]; label?: string; goal?: string; type?: 'R' | 'B' }[];
  /** Análisis de sistemas (`graphx/systems`): se enciende solo si el JSON trae algo que analizar. */
  systems?: boolean | { traps?: boolean; leverage?: boolean };
  aggregates?: { field: string; label?: string; unit?: string }[];
  [key: string]: unknown;
}

/** Monta un diagrama en `host`. `ready` se resuelve con el primer dibujo. */
export declare function mount(host: HTMLElement, spec: GraphXSpec, opts?: GraphXMountOptions): GraphXInstance;
/** Monta todos los `[data-gx]` de `root` (por defecto, el documento). */
export declare function mountAll(root?: ParentNode): GraphXInstance[];
export declare function buildModel(spec: GraphXSpec): { warn: string[]; maxDepth: number; roots: string[]; [key: string]: unknown };
/** El JSON con su pack resuelto y aplicado (trazo, signo y retraso de cada conexión). Sin pack, el mismo objeto. */
export declare function withPack<T extends object>(spec: T): T;
export declare function resolveLink(link: GraphXLink, ctx?: unknown): unknown;
export declare function safeColor(value: string): string | null;
/** La clase ELK: la incluida en la página o la que se descarga. Con `big`, la que calcula en un worker, si se puede. */
export declare function loadELK(big?: boolean): Promise<new (options?: unknown) => { layout(graph: unknown, options?: unknown): Promise<unknown> }>;
export declare const uml: { rels: string[]; aliases: Record<string, string>; ends(rel: string): { rel: string; head?: string; tail?: string; line?: string } | null };
export declare const THEME_KEYS: string[];
export declare const version: string;
/** El registro global (`window.GraphX`): aquí cuelga cada módulo cargado y van `elkURL` y `elkWorker`. */
export declare const GraphX: {
  /** De dónde se descarga ELK si no está en la página. */
  elkURL?: string;
  /** Antes de montar: `true` calcula siempre en un Web Worker y `false`, nunca; sin definir, solo los diagramas grandes.
   *  Necesita `graphx/elk` o un bundle que lo incluya. */
  elkWorker?: boolean;
  mount: typeof mount;
  mountAll: typeof mountAll;
  [key: string]: unknown;
};
