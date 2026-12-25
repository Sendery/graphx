import type { ComponentType, CSSProperties, MouseEventHandler, ReactElement, ReactNode } from 'react';

/** Una fila de una tabla (entidad de ER, clase UML o requisito). */
export interface GraphXRow {
  name: string;
  type?: string;
  keys?: string;
  vis?: '+' | '-' | '#' | '~';
  section?: 'attr' | 'method';
  static?: boolean;
  abstract?: boolean;
  /** Una cifra del miembro a la derecha de su fila (complejidad, cobertura…), con su tono. */
  badge?: string | { text: string; tone?: 'warn' | 'crit' | 'good' | 'info' | 'muted' };
}

/** El estereotipo de UML, sin comillas angulares: `"entity"` o `["entity", "root"]` → «entity, root». */
export type GraphXStereotype = string | string[];
/** Marco de un contenedor: discontinuo, punteado, la pestaña de un paquete, el canto de un nodo de
    despliegue o las esquinas redondas de un estado compuesto. */
export type GraphXFrame = 'solid' | 'dashed' | 'dotted' | 'package' | 'node' | 'rounded' | 'network';
/** Puntas de arista (graphx-shapes.markers) y de mensaje. */
export type GraphXMarker = 'arrow' | 'none' | 'line' | 'triangle' | 'diamond' | 'odiamond' | 'circle' | 'cross' | 'open' | 'lollipop' | 'socket' | 'contain'
  | 'square' | 'many' | 'one' | 'zero-one' | 'one-many' | 'zero-many' | 'half-top' | 'half-bottom';
/** Relaciones de UML (`rel`) y sus alias. */
export type GraphXRel = 'generalization' | 'realization' | 'association' | 'navigable' | 'aggregation' | 'composition' | 'dependency' | 'usage'
  | 'include' | 'extend' | 'import' | 'provides' | 'requires' | 'containment' | (string & {});

/** La parte de una pieza de GraphX que dibuja una forma. */
export interface GraphXShapeNode {
  label: string;
  shape?: string;
  kind?: string;
  subtitle?: string;
  summary?: string;
  delta?: 'added' | 'modified' | 'removed' | 'unchanged';
  rows?: GraphXRow[];
  span?: { start: string | number; end?: string | number; milestone?: boolean; live?: boolean };
  score?: number;
  value?: number;
  badge?: string;
  avatar?: string;
  head?: boolean;
  abstract?: boolean;
  /** UML: estereotipo, tope de filas de una tabla o una clase (14 por defecto) y marco de un contenedor. */
  stereotype?: GraphXStereotype;
  maxRows?: number;
  maxWidth?: number;
  frame?: GraphXFrame;
  /** De dónde sale: citas (texto o { quote, ref }) y cuánto te fías, de 0 a 1. Se ven en el panel. */
  sources?: GraphXSource[];
  confidence?: number;
  /** Qué clase de cosa es cuando no encaja en ningún tipo del pack. */
  category?: GraphXCategory;
  /** Análisis de sistemas: el nivel de Meadows (manda sobre el que se deduce), amortiguador y propósitos. */
  leverage?: 2 | 3 | 4 | 5 | 6 | 9 | 10 | 11 | 12;
  buffer?: boolean;
  purpose?: string;
  statedPurpose?: string;
  observedPurpose?: string;
  /** Árbol de ficheros: ruta, extensión, su color, cambios y cuentas de una carpeta. */
  path?: string;
  ext?: string;
  extColor?: string;
  additions?: number;
  deletions?: number;
  renamed?: boolean;
  metrics?: { label: string; value: string }[];
  tree?: GraphXFolderStats;
  /** Gráficos como piezas (`kpi`, `gauge`, `donut`, `dial`, `bullet`, `diverging`) y datos de los efectos (graphx-fx). */
  unit?: string;
  decimals?: number;
  change?: number;
  good?: 'up' | 'down' | 'high' | 'low';
  min?: number;
  max?: number;
  target?: number;
  thresholds?: [number, number];
  parts?: { label: string; value: number; color?: string }[];
  spark?: number[];
  heat?: number;
  progress?: number;
  queue?: GraphXQueue;
  updatedAt?: string | number;
  /** «15m», «2h» o segundos. */
  age?: string | number;
  duration?: number;
  latency?: number;
  before?: Record<string, unknown>;
  alert?: 'crit' | 'warn' | 'info' | 'ok';
  /** Equipo dueño (una clave de `owners`) y bloques ricos para el panel (graphx-fx). */
  owner?: string;
  /** Un nombre propio o uno de la biblioteca de iconos (`import 'graphx/icons'` o `GraphX.iconLib.embed(spec)`). */
  icon?: string;
  iconSize?: number;
  iconColor?: string | { light: string; dark: string } | null;
  /** Tratamiento del dibujo. Sin él, los nombres propios se ven como siempre y los de la biblioteca, en relieve. */
  iconStyle?: 'relief' | 'line' | 'duotone' | 'solid' | 'badge';
  iconEffect?: 'none' | 'orbit' | 'spark' | 'pulse' | 'sonar' | 'comet' | 'prism' | 'signal';
  finish?: 'flat' | '3d' | 'sunken' | 'handwritten' | 'wireframe' | 'glass' | 'circuit';
  module?: string;
  blocks?: GraphXBlock[];
}

/** Un panel de datos (graphx-panels.js), como pieza o como bloque. Los campos de cada forma, en docs/referencia.md §8.6. */
export type GraphXPanelShape = 'timeseries' | 'stat' | 'bargauge' | 'states' | 'heatmap' | 'histogram' | 'datatable' | 'logs' | 'trace' | 'funnel' | 'scatter' | 'slo' | 'calendar';
export type GraphXTone = 'ok' | 'warn' | 'crit' | 'info' | 'none';
export interface GraphXPanel {
  label?: string;
  subtitle?: string;
  shape: GraphXPanelShape;
  unit?: string;
  decimals?: number;
  min?: number;
  max?: number;
  target?: number;
  thresholds?: number[];
  good?: 'up' | 'down' | 'high' | 'low';
  tone?: GraphXTone;
  /** Eje de tiempo: `from` y `step` ('5m', '1h' o ms), o una fecha por muestra en `times`. */
  from?: string | number;
  to?: string | number;
  step?: string | number;
  times?: (string | number)[];
  labels?: string[];
  plot?: 'line' | 'area' | 'stack' | 'bars' | 'step' | 'timeline' | 'status' | 'waterfall' | 'flame';
  series?: { key?: string; label?: string; values: (number | null)[]; color?: string }[];
  values?: (number | null)[];
  annotations?: { at: string | number; label?: string; tone?: GraphXTone }[];
  bands?: { from: string | number; to: string | number; label?: string; tone?: GraphXTone }[];
  /** Sitio en `layout.mode: "dashboard"`: de 1 a 12 columnas. */
  grid?: { span?: number; rows?: number; c?: number; r?: number };
  [key: string]: unknown;
}
/** Muestras nuevas para un panel en `setData`. */
export interface GraphXPanelAppend { time?: string | number; label?: string; value?: number | null; values?: (number | null)[] | Record<string, number | null>; line?: unknown; lines?: unknown[]; points?: unknown[] }

/** Una arista del JSON: lo que dibuja la relación entre dos piezas. */
export interface GraphXEdge {
  id?: string;
  from: string;
  to: string;
  kind?: string;
  label?: string;
  summary?: string;
  /** Relación de UML: pone las puntas y el trazo; `head`, `tail` y `line` escritos a mano mandan. */
  rel?: GraphXRel;
  stereotype?: GraphXStereotype;
  line?: 'solid' | 'dashed' | 'dotted';
  /** Lo mismo que `line`. */
  style?: 'solid' | 'dashed' | 'dotted';
  /** Bucles causales: signo y retraso. `null` quita el signo que pone el pack. */
  polarity?: '+' | '-' | 'same' | 'opposite' | null;
  delay?: boolean | string | { type?: string; duration?: string };
  sources?: GraphXSource[];
  confidence?: number;
  category?: GraphXCategory;
  leverage?: 2 | 3 | 4 | 5 | 6 | 9 | 10 | 11 | 12;
  /** Grosor de la línea en px. */
  width?: number;
  head?: GraphXMarker;
  tail?: GraphXMarker;
  headLabel?: string;
  tailLabel?: string;
  weight?: number;
  color?: string | { light?: string; dark?: string };
  [key: string]: unknown;
}

/** Una fila de una secuencia: un mensaje o un marco, una nota, una activación… */
export interface GraphXMessage {
  id?: string;
  /** `null` con `found: true`: llega desde un punto junto a la línea de vida de `to`. */
  from?: string | null;
  /** `null` con `lost: true`: acaba en un punto junto a la línea de vida de `from`. */
  to?: string | null;
  found?: boolean;
  lost?: boolean;
  /** Lado del punto de un mensaje encontrado o perdido (por defecto, izquierda y derecha). */
  side?: 'left' | 'right' | 'over';
  label?: string;
  kind?: 'sync' | 'async' | 'return' | 'self' | 'phase' | 'block' | 'else' | 'end' | 'note' | 'activate' | 'deactivate' | 'create' | 'destroy';
  head?: GraphXMarker;
  tail?: GraphXMarker;
  activate?: string;
  deactivate?: string;
  [key: string]: unknown;
}

/** Lo que el diagrama cuenta a la página (`on(nombre, detalle)` o los eventos `gx:<nombre>` del DOM). */
export interface GraphXEventMap {
  /** Pieza elegida, o `null` al quitar la selección. */
  select: { id: string | null };
  /** Arista elegida (con las aristas que agrupa si es ×N). */
  edge: { id: string; from: string; to: string; edges: string[] };
  /** Doble clic o Intro sobre una pieza. */
  open: { id: string };
  /** Clic en un mensaje de una secuencia. */
  message: { id: string; flow: string };
}
export type GraphXEventName = keyof GraphXEventMap;
export type GraphXEventHandler = <K extends GraphXEventName>(name: K, detail: GraphXEventMap[K]) => void;
/** Opciones de `GraphX.mount(host, spec, opts)`. */
export interface GraphXMountOptions {
  lang?: 'es' | 'en';
  height?: number | string | null;
  fx?: GraphXFx;
  /** Manda sobre el `theme` del JSON. */
  theme?: GraphXTheme;
  minimap?: boolean;
  hints?: boolean;
  title?: string;
  /** Recibe los eventos del diagrama sin escuchar el DOM. */
  on?: GraphXEventHandler;
  [key: string]: unknown;
}

/** Un bloque del panel: text, callout, quote, code, kv, list, checklist, steps, badges, table, stats, spark,
    chart, bars, progress, gauge, donut, kpi, dial, bullet, diverging, timeline, heatstrip, image, heading, divider o un panel de datos (`GraphXPanelShape`). */
export interface GraphXBlock { type: string; title?: string; [key: string]: unknown }

/** Efectos de graphx-fx: un preset, un objeto con cada efecto o false (ninguno). */
export type GraphXFxPreset = 'calm' | 'vivid' | 'neon' | 'blueprint' | 'glass' | 'orbital' | 'present' | 'off';
export interface GraphXFxOptions {
  preset?: GraphXFxPreset;
  particles?: boolean | 'data' | 'flow' | 'all' | { mode?: 'data' | 'flow' | 'all'; speed?: number; density?: number; max?: number };
  heat?: boolean | { metric?: string; label?: string; unit?: string; domain?: [number, number]; scheme?: 'traffic' | 'heat' | 'cool' | 'viridis' | 'magma' | string[]; invert?: boolean; rollup?: 'max' | 'avg' | 'sum' | false; key?: boolean };
  spark?: boolean; progress?: boolean; alerts?: boolean; waves?: boolean; hoverFlow?: boolean; grid?: boolean;
  lod?: boolean | { k?: number };
  play?: boolean | { hop?: number; loop?: boolean; from?: string | string[] };
  spotlight?: boolean; entrance?: boolean | 'cascade'; glow?: boolean; gradient?: boolean;
  /** 'theme' (por defecto): solo con un tema con nombre y si el diagrama no trae colores. */
  autoColor?: boolean | 'theme' | 'auto' | 'lanes' | 'groups' | 'kinds' | 'owners' | 'teams' | 'depth' | 'nodes';
  skin?: 'neon' | 'blueprint' | 'glass' | 'orbital' | null;
  sketch?: boolean;
  owners?: boolean;
  blast?: boolean | { mode?: 'auto' | 'callers' | 'downstream' | 'both' };
  blocks?: boolean;
  timeline?: boolean;
  attach?: boolean;
  /** Avance, latencia, reintentos, errores y colas en aristas y piezas. */
  signals?: boolean;
  /** Antigüedad del dato (`updatedAt` o `age`): a partir de `max` se marca como atrasado. */
  freshness?: boolean | { max?: string | number; now?: string | number };
  /** Marca lo que cambia con cada `setData`, `hold` ms. */
  changes?: boolean | { hold?: number };
  /** La cadena que más suma. */
  critical?: boolean | GraphXCriticalOptions;
  /** `before` en piezas y aristas; `control: false` quita el conmutador. */
  compare?: boolean | { control?: boolean };
  /** Un trazo por `protocol`; con un objeto, { grpc: "8 3" }. */
  protocol?: boolean | Record<string, string>;
}
export interface GraphXCriticalOptions { by?: 'duration' | 'latency'; unit?: string }
export interface GraphXCriticalPath { by: string; nodes: string[]; edges: string[]; total: number; text: string }

export type GraphXThemeName = 'editorial' | 'milimetrado' | 'atardecer' | 'menta' | 'pizarra' | 'terminal' | 'pop' | 'metro' | 'nordico' | 'contraste' | 'daltonismo' | 'impresion'
  | 'graph-paper' | 'sunset' | 'mint' | 'chalkboard' | 'subway' | 'nordic' | 'high-contrast' | 'colorblind' | 'print' | 'neon' | 'blueprint' | 'glass' | 'orbital' | 'graphx';
export interface GraphXThemeOptions {
  /** El tema de partida. */
  name?: GraphXThemeName | (string & {});
  /** De uno a cuatro colores de marca: el resto y el contraste AA se calculan. */
  brand?: string | string[];
  label?: string;
  mode?: 'light' | 'dark' | 'auto';
  /** 'keep': los colores del diagrama, sin ajustar. */
  colors?: 'keep';
  font?: string; radius?: number; stroke?: number; edgeWidth?: number; tint?: number;
  canvas?: string; head?: 'band' | 'solid' | 'rule' | 'none'; edges?: 'plain' | 'source' | 'gradient'; labels?: 'pill' | 'box' | 'plain';
  /** Tokens sueltos por modo, encima del tema. */
  light?: Record<string, string>; dark?: Record<string, string>;
  [token: string]: unknown;
}
export type GraphXTheme = GraphXThemeName | (string & {}) | GraphXThemeOptions | null;
/** La línea de tiempo de una instancia (si el JSON trae `timeline`). */
export interface GraphXTimeline {
  seek(index: number | string): void;
  play(): void;
  pause(): void;
  readonly index: number;
  readonly length: number;
  readonly labels: string[];
}
export type GraphXFx = false | GraphXFxPreset | GraphXFxOptions;
/** Cambios de datos en vivo para `setData`. */
export interface GraphXDataPatch {
  nodes?: Record<string, (Partial<GraphXShapeNode> | Partial<GraphXPanel>) & { summary?: string; color?: string; status?: string; append?: GraphXPanelAppend | GraphXPanelAppend[] }>;
  edges?: Record<string, { rate?: number; weight?: number; animated?: boolean; speed?: 'fast' | 'slow' | number; emphasis?: 'hero' | 'normal' | 'muted'; label?: string; summary?: string; progress?: number; latency?: number; retry?: number | boolean; error?: string | number | boolean; queue?: GraphXQueue; duration?: number; before?: Record<string, unknown> }>;
}
export type GraphXQueue = number | { value: number; max?: number };

/** Lo que resume una carpeta plegada: cuentas, reparto por extensión y ficheros cambiados. */
export interface GraphXFolderStats {
  files?: number;
  dirs?: number;
  exts?: { ext: string; n: number; color?: string }[];
  changed?: { name: string; path: string; additions?: number; deletions?: number; delta?: string }[];
  more?: number;
}

export interface GraphXShapeProps {
  lang?: 'es' | 'en';
  node: GraphXShapeNode;
  shape?: string;
  width?: number;
  height?: number;
  /** Margen alrededor de la forma dentro de su <svg>. */
  pad?: number;
  dir?: 'right' | 'down';
  /** Rango de fechas del diagrama, para colocar la barra de un gantt. */
  span?: { min: number; max: number } | null;
  maxValue?: number;
  now?: number;
  state?: 'lit' | 'sel';
  delta?: GraphXShapeNode['delta'];
  /** Color de acento de la pieza (cualquier color CSS). */
  color?: string;
  /** Relleno y color de texto propios. */
  fill?: string;
  textColor?: string;
  iconColor?: string;
  icons?: Record<string, string>;
  className?: string;
  /** Tarjetas del árbol: el detalle abierto y las coincidencias de un filtro dentro de una carpeta. */
  open?: boolean;
  hits?: number;
  /** Devuelve un <g> en vez de un <svg>, para colocarlo dentro de otro dibujo. */
  asGroup?: boolean;
  onClick?: MouseEventHandler<SVGGElement>;
}

/** Todos los efectos desactivados por defecto; false desactiva incluso los de pasos. */
export interface GraphXEffects {
  flow?: boolean;
  halo?: boolean;
  numbers?: boolean;
  trail?: boolean;
  matrix?: boolean;
  scope?: 'focus' | 'all';
  /** Velocidad en unidades SVG/segundo, 10–500. */
  speed?: number;
  /** Presupuesto compartido por instancia, 0–120; por defecto 36. */
  maxParticles?: number;
  particleSize?: number;
  haloWidth?: number;
  haloOpacity?: number;
  trailWidth?: number;
  trailOpacity?: number;
}
export interface GraphXInsightsConfig {
  /** Transiciones apagadas por defecto; respetan movimiento reducido. */
  motion?: boolean;
  duration?: number;
  maxAnimated?: number;
  controls?: boolean;
}
export interface GraphXInsightQuery {
  view?: 'impact' | 'corridor' | 'cycles';
  source?: string;
  target?: string;
  direction?: 'outgoing' | 'incoming';
  hops?: number;
  exclude?: string[];
  onlyCycles?: boolean;
}
export interface GraphXInsightResult {
  view: 'impact' | 'corridor' | 'cycles';
  source: string;
  target: string;
  nodes: Set<string>;
  edges: { id: string; from: string; to: string }[];
  layers: Map<string, number>;
  blocked: Set<string>;
  lost: Set<string>;
  reachable: number;
  reachableBefore: number;
  total: number;
  hops?: number;
  maxDepth?: number;
  distance?: number | null;
  baselineDistance?: number | null;
  paths?: number;
  baselinePaths?: number;
  capped?: boolean;
  groups?: string[][];
  cycleCount?: number;
}
export interface GraphXInstance {
  explore(query?: GraphXInsightQuery): Promise<GraphXInsightResult | null>;
  closeInsights(): void;
  fitInsights(): void;
  zoomInsights(factor: number): void;
  setInsights(config?: boolean | GraphXInsightsConfig): void;
  getInsight(): GraphXInsightResult | null;
  setEffects(effects?: GraphXEffects | false): void;
  showMatrix(): boolean;
  closeMatrix(): void;
  playRoute(edgeIds: string[], options?: { autoplay?: boolean; interval?: number }): boolean;
  pauseRoute(): void;
  seekRoute(index: number): void;
  stopRoute(): void;
  ready: Promise<void>;
  destroy(): void;
  expandTo(depth: number): Promise<void>;
  setDirection(dir: 'right' | 'down'): Promise<void>;
  toggle(id: string): Promise<void>;
  reveal(id: string): void;
  select(id: string): void;
  focusNode(id: string): void;
  trace(id: string, direction: 'up' | 'down'): void;
  goStep(index: number): void;
  /** Empieza (o cambia a) un recorrido de `tours`, por su `id` o su índice; sin él, el activo. `goStep` se mueve por ese. */
  startTour(tour?: string | number, step?: number): Promise<void>;
  /** La versión fácil de los pasos que la traen, como el botón «Fácil». Se recuerda en el navegador. */
  setEasy(on: boolean): void;
  showView(view: string): void;
  setPresent(on: boolean): void;
  setExplore(on: boolean): void;
  showHelp(on?: boolean): void;
  refreshTools(): void;
  resetView(): void;
  /** Filtra por rutas: deja abiertas solo las ramas que llevan a esas piezas (ids o una función). */
  filter(sel: string[] | ((node: GraphXShapeNode & { id: string }) => boolean), opts?: { label?: string; prune?: boolean; fit?: boolean }): Promise<void>;
  clearFilter(): Promise<void> | void;
  /** Abre o cierra la tarjeta de detalle de una pieza. */
  toggleDetail(id: string, open?: boolean): Promise<void> | void;
  setMinimap(on: boolean): void;
  /** Datos en vivo (graphx-fx): cada pieza se rehace en su sitio y se anima hasta el valor nuevo. */
  setData(patch: GraphXDataPatch, opts?: { duration?: number; highlight?: boolean; hold?: number }): Promise<void>;
  /** Cambia el tema en vivo; null vuelve al aspecto de siempre. Emite `gx:theme`. */
  setTheme(theme: GraphXTheme): Promise<void>;
  readonly theme: string | null;
  /** Un selector de temas dentro de `el`; null si falta graphx-themes.js. */
  mountThemePicker(el: Element, opts?: { lang?: 'es' | 'en'; names?: string[] }): { el: Element; destroy(): void } | null;
  criticalPath(opts?: GraphXCriticalOptions): GraphXCriticalPath | null;
  /** Pinta el camino crítico (o lo quita con false). */
  critical(opts?: boolean | GraphXCriticalOptions): GraphXCriticalPath | null;
  /** Pasa a los valores de `before` o vuelve a los de ahora. */
  compare(to: 'before' | 'after'): Promise<void>;
  /** «▶ Flujo»: una onda que sale de los orígenes (o de `from`) y recorre el grafo. */
  playFlow(opts?: { from?: string | string[]; hop?: number; loop?: boolean }): Promise<void>;
  stopFlow(): void;
  timeline: GraphXTimeline | null;
  /** Radio de impacto de una pieza (qué deja de funcionar si falla). */
  blast(id: string): void;
  clearBlast(): void;
  filterOwners(ids: string[]): void;
  colorOwners(on: boolean): void;
  /** La configuración de efectos resuelta, o null sin efectos. */
  fx: Record<string, unknown> | null;
  /** Lo que ha encontrado el análisis de sistemas, o null si no se ha pedido o falta graphx-systems.js. */
  systems: GraphXSystemsData | null;
  /** Mira el mapa desde un actor (o cualquier pieza): lo que ve y lo que toca. null lo quita. */
  seeAs(id: string | null): boolean;
}

export type GraphXSource = string | { quote?: string; ref?: string };
export type GraphXCategory = 'actor' | 'unit' | 'resource' | 'activity' | 'artifact' | 'concept' | 'event' | 'state';
export type GraphXLabel = string | { es?: string; en?: string };
/** El vocabulario de un dominio. Al motor le basta con esto ya resuelto; `extends` necesita `graphx/packs`. */
export interface GraphXPack {
  name?: string;
  extends?: string | GraphXPack;
  nodeKinds?: Record<string, { label?: GraphXLabel; describe?: GraphXLabel; category?: GraphXCategory; icon?: string; role?: string }>;
  edgeKinds?: Record<string, { label?: GraphXLabel; style?: 'solid' | 'dashed' | 'dotted'; blast?: 'back' | 'forward' | 'both'; polarity?: '+' | '-'; delay?: boolean | string; info?: boolean; from?: string[]; to?: string[]; requireLabel?: boolean }>;
  icons?: Record<string, string>;
  nesting?: Record<string, string[]>;
  cardinality?: { edge: string; side?: 'from' | 'to'; kinds?: string[]; min?: number; max?: number }[];
  trace?: { from: string[]; to: string[]; via?: string[] }[];
  bannedLabels?: string[];
  requireSources?: boolean;
  budget?: { view: number };
}
export interface GraphXSystemsData {
  loops: { name: string; type: 'R' | 'B'; label?: string; nodes: string[]; edges: string[]; [key: string]: unknown }[];
  truncated: boolean;
  traps: { id: string; key: string; name: string; why: string; out: string; nodes: string[]; edges: string[] }[];
  leverage: { level: number; key: string; name: string; items: { node?: string; edge?: string; loop?: string; label: string }[] }[];
  aggregates: { field: string; label: string; unit: string; total: number; nodes: string[]; edges: string[]; at: Map<string, number> }[];
  /** Enciende `trap:<id>`, `lever:<nivel>`, `sum:<n>` o `see:<pieza>`; null lo apaga. Devuelve lo que queda encendido. */
  show(key: string | null): string | null;
}

/** Una entrada de un árbol de ficheros: una ruta o una ruta con sus datos. */
export type GraphXTreeEntry = string | { path: string; size?: number; lines?: number; additions?: number; deletions?: number; status?: 'A' | 'M' | 'D' | 'R'; from?: string; summary?: string; metrics?: { label: string; value: string }[]; dir?: boolean };
export interface GraphXTreeOptions {
  title?: string; summary?: string; lang?: 'es' | 'en';
  /** Nombre de la carpeta raíz; false, sin raíz. */
  root?: string | false;
  /** Une las cadenas de carpetas con un solo hijo (por defecto, sí). */
  compact?: boolean;
  /** 'changes' (por defecto si hay cambios), una lista de rutas o null. */
  focus?: 'changes' | string[] | null;
  prune?: boolean;
  direction?: 'down' | 'right';
  initialDepth?: number;
  links?: { repo?: string; sha?: string };
  filters?: { label: string; query?: string; paths?: string[]; delta?: string | string[]; kinds?: string[]; nodes?: string[]; prune?: boolean }[];
}
export declare const tree: {
  fromPaths(entries: GraphXTreeEntry[], opts?: GraphXTreeOptions): unknown;
  fromTreeText(text: string, opts?: GraphXTreeOptions): unknown;
  fromGit(src: { files?: string | string[]; numstat?: string; nameStatus?: string }, opts?: GraphXTreeOptions): unknown;
  parseTree(text: string): { entries: GraphXTreeEntry[]; root: string | null };
};

/** Nodo del árbol SVG que devuelven las formas. */
export interface GraphXShapeTree {
  tag: string;
  attrs: Record<string, string | number | boolean>;
  children: GraphXShapeTree[];
  text?: string;
}

export interface GraphXProps {
  insights?: boolean | GraphXInsightsConfig;
  effects?: GraphXEffects | false;
  /** El JSON de GraphX. */
  spec?: unknown;
  /** O el código de un diagrama de Mermaid (necesita graphx-mermaid.js). */
  mermaid?: string;
  /** O el de un diagrama de PlantUML (necesita graphx-plantuml.js). */
  plantuml?: string;
  lang?: 'es' | 'en';
  height?: number | string;
  /** Efectos (necesita graphx-fx.js cargado): manda sobre el `fx` del JSON. */
  fx?: GraphXFx;
  /** Un tema con nombre, colores de marca o tokens (necesita graphx-themes.js): cambiarlo no vuelve a montar el diagrama. */
  theme?: GraphXTheme;
  className?: string;
  style?: CSSProperties;
  onReady?: (instance: GraphXInstance) => void;
  onError?: (error: Error) => void;
  onWarnings?: (warnings: string[]) => void;
  /** Los eventos del diagrama: select, edge, open y message. */
  on?: GraphXEventHandler;
}

export declare function GraphX(props: GraphXProps): ReactElement;
export declare function GraphXShape(props: GraphXShapeProps): ReactElement | null;
export declare function GraphXScope(props: { children?: ReactNode; className?: string; style?: CSSProperties }): ReactElement;
export declare const Shapes: Record<string, ComponentType<Omit<GraphXShapeProps, 'shape'>>>;
export declare function toReact(node: GraphXShapeTree, key: string | number, icons: Record<string, string>): ReactElement;
declare const api: { GraphX: typeof GraphX; GraphXShape: typeof GraphXShape; GraphXScope: typeof GraphXScope; Shapes: typeof Shapes; toReact: typeof toReact };
export default api;
