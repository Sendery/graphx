import type { FlowBranch, FlowDirection } from "./types.js";

/** Tres niveles de detalle: tarjetas completas, fichas por agente y una tarjeta por rama. */
export type FlowLevel = "expanded" | "compact" | "overview";

const NODE_GEOMETRY = {
  down: { width: 300, height: 152, centerX: 150, centerY: 32 },
  right: { width: 300, height: 152, centerX: 150, centerY: 32 },
  compact: { width: 228, height: 96, centerX: 114, centerY: 48 },
  overview: { width: 620, height: 344, centerX: 310, centerY: 172 },
};
const LEAN_HEIGHT = 106;
const GAP = {
  down: { x: 24, y: 46 },
  right: { x: 60, y: 20 },
};
export const GUTTER = 66;
const COORDINATOR = {
  expanded: { width: 236, height: 82 },
  compact: { width: 300, height: 96 },
  overview: { width: 480, height: 176 },
};
const CLUSTER_PAD = 16;
const CLUSTER_HEADER = { expanded: 30, compact: 38, overview: 0 };
export const COMPACT_SCALE = 0.48;
export const OVERVIEW_SCALE = 0.33;
/**
 * Por debajo de este ancho el mapa se ajusta a lo ancho y se recorre hacia abajo. Las escalas mínimas dejan el texto
 * principal en 12 px y el secundario en 10 px; las fichas compactas no llegan, y por eso ahí no se usan.
 */
export const NARROW_WIDTH = 560;
export const NARROW_SCALE = { expanded: 0.74, overview: 0.24 };
/** Margen exterior del plano que se puede recortar sin tapar ningún enlace. */
const BLEED = 28;

export function levelOf(scale: number, overview = true, narrow = false): FlowLevel {
  if (narrow && scale < COMPACT_SCALE) return "overview";
  return scale >= COMPACT_SCALE ? "expanded" : overview && scale < OVERVIEW_SCALE ? "overview" : "compact";
}

export function levelGeometry(direction: FlowDirection, level: FlowLevel) {
  return NODE_GEOMETRY[level === "expanded" ? direction : level];
}

export function nodeGeometry(direction: FlowDirection, compact = false) {
  return levelGeometry(direction, compact ? "compact" : "expanded");
}

export type Point = { x: number; y: number };
export type Box = Point & { width: number; height: number };
export type FlowArrangement = "fit" | "lanes";
export type SceneOptions = {
  /** Proporción a la que tiende el reparto en filas. 1.7 por defecto. */
  ratio?: number;
  level?: FlowLevel;
  /** Tarjetas más bajas, para mapas sin consumo ni herramientas. */
  lean?: boolean;
  /** Ancho máximo del plano: reparte tareas y ramas en las columnas que quepan. */
  maxWidth?: number;
};

type Cluster<Branch extends FlowBranch> = {
  branch: Branch;
  box: Box;
  nodes: { task?: TaskOf<Branch>; at: Point; parent?: Point }[];
};

type TaskOf<Branch extends FlowBranch> = Branch["tasks"][number];

type Layout<Branch extends FlowBranch> = { clusters: Cluster<Branch>[]; width: number; height: number };

const round = (value: number) => Math.round(value * 10) / 10;

/** Une puntos con tramos rectos y esquinas redondeadas; descarta los puntos repetidos y los alineados. */
export function roundedPath(points: readonly Point[], radius = 10): string {
  const list = points.filter((point, index) => !index || point.x !== points[index - 1].x || point.y !== points[index - 1].y)
    .filter((point, index, all) => {
      const before = all[index - 1];
      const after = all[index + 1];
      return !before || !after || !((before.x === point.x && point.x === after.x) || (before.y === point.y && point.y === after.y));
    });
  if (!list.length) return "";
  let d = `M ${round(list[0].x)} ${round(list[0].y)}`;
  for (let index = 1; index < list.length; index++) {
    const point = list[index];
    const next = list[index + 1];
    if (!next) return `${d} L ${round(point.x)} ${round(point.y)}`;
    const before = list[index - 1];
    const inside = Math.hypot(point.x - before.x, point.y - before.y);
    const outside = Math.hypot(next.x - point.x, next.y - point.y);
    const bend = Math.min(radius, inside / 2, outside / 2);
    const enter = { x: point.x - (point.x - before.x) / inside * bend, y: point.y - (point.y - before.y) / inside * bend };
    const leave = { x: point.x + (next.x - point.x) / outside * bend, y: point.y + (next.y - point.y) / outside * bend };
    d += ` L ${round(enter.x)} ${round(enter.y)} Q ${round(point.x)} ${round(point.y)} ${round(leave.x)} ${round(leave.y)}`;
  }
  return d;
}

/**
 * Conexión entre dos tarjetas a partir de sus esquinas superiores izquierdas. En vertical, el trazo nace debajo de la
 * tarjeta de origen, que es opaca: así vale para cualquier altura de tarjeta.
 */
export function edgeGeometry(from: Point, to: Point, direction: FlowDirection, returned: boolean, clusterHeight?: number, compact = false) {
  const { width, height, centerX, centerY } = nodeGeometry(direction, compact);
  const gap = GAP[direction];
  if (direction === "right") {
    const start = { x: from.x + width, y: from.y + centerY };
    const end = { x: to.x, y: to.y + centerY };
    const points = [start];
    const inlet = end.x - gap.x / 2;
    if (clusterHeight !== undefined && to.x - start.x > gap.x + 1) {
      const exit = start.x + gap.x / 2;
      const bottom = clusterHeight - 7;
      points.push({ x: exit, y: start.y }, { x: exit, y: bottom }, { x: inlet, y: bottom });
    } else {
      points.push({ x: inlet, y: start.y });
    }
    points.push({ x: inlet, y: end.y }, end);
    const tip = returned ? start : end;
    const back = tip.x + (returned ? 7 : -7);
    return { d: roundedPath(points), arrow: `M ${back} ${tip.y - 4} L ${tip.x} ${tip.y} L ${back} ${tip.y + 4}` };
  }
  const start = { x: from.x + centerX, y: from.y + centerY };
  const end = { x: to.x + centerX, y: to.y };
  const bus = end.y - gap.y / 2 - 2;
  const points = [start];
  if (to.y - from.y > height + gap.y + 1) {
    /* La capa ocupa varias filas: baja por el hueco entre columnas para no pasar bajo otras tarjetas. */
    const first = from.y + height + gap.y / 2 - 2;
    const channel = to.x - gap.x / 2;
    points.push({ x: start.x, y: first }, { x: channel, y: first }, { x: channel, y: bus });
  } else {
    points.push({ x: start.x, y: bus });
  }
  points.push({ x: end.x, y: bus }, end);
  const tip = returned ? end.y - 11 : end.y - 1;
  const back = tip + (returned ? 7 : -7);
  return { d: roundedPath(points), arrow: `M ${end.x - 4} ${back} L ${end.x} ${tip} L ${end.x + 4} ${back}` };
}

export function makeScene<Branch extends FlowBranch>(branches: readonly Branch[], direction: FlowDirection, arrangement: FlowArrangement = "fit", compact = false, options: SceneOptions = {}) {
  const { level = compact ? "compact" : "expanded", ratio = 1.7, lean = false, maxWidth } = options;
  const overview = level === "overview";
  const geometry = levelGeometry(direction, level);
  const { width: nodeWidth, centerX, centerY } = geometry;
  const nodeHeight = lean && level === "expanded" ? LEAN_HEIGHT : geometry.height;
  const coordinator = branches.find(({ run }) => run.marker === "coordinator");
  const slotX = nodeWidth + GAP[direction].x;
  const slotY = nodeHeight + GAP[direction].y;
  const pad = overview ? 0 : CLUSTER_PAD;
  const header = CLUSTER_HEADER[level];
  const room = maxWidth === undefined ? Infinity
    : maxWidth - 2 * GUTTER - (coordinator && direction === "right" ? COORDINATOR[level].width + GUTTER : 0);
  const columns = direction === "down" ? Math.max(1, Math.min(4, Math.floor((room - 2 * pad + GAP.down.x) / slotX))) : 4;
  const placed = branches.filter(({ run }) => run.marker !== "coordinator").map((branch) => {
    const depths = new Map<string, number>();
    const layers: (TaskOf<Branch> | undefined)[][] = [[undefined]];
    const tasks: readonly TaskOf<Branch>[] = overview ? [] : branch.tasks;
    for (const task of tasks) {
      const depth = task.parentId ? (depths.get(task.parentId) ?? 0) + 1 : 1;
      depths.set(task.id, depth);
      const layer = layers[depth] ?? [];
      layer.push(task);
      layers[depth] = layer;
    }
    const breadth = Math.min(columns, Math.max(...layers.map((layer) => layer.length)));
    const depth = layers.reduce((total, layer) => total + Math.ceil(layer.length / breadth), 0);
    const width = ((direction === "down" ? breadth : depth) - 1) * slotX + nodeWidth + pad * 2;
    const rows = direction === "down" ? depth : breadth;
    const height = (rows - 1) * slotY + nodeHeight + header + pad * 2;
    const positions = new Map<string, Point>();
    const nodes: Cluster<Branch>["nodes"] = [];
    let rank = 0;
    const order = new Map<string | undefined, number>([[undefined, 0]]);
    for (const layer of layers) {
      /* Hermanos juntos y en el orden de sus padres: evita que se crucen las conexiones. */
      layer.sort((a, b) => (order.get(a?.parentId) ?? 0) - (order.get(b?.parentId) ?? 0));
      layer.forEach((task, index) => { if (task) order.set(task.id, index); });
      for (let index = 0; index < layer.length; index++) {
        const task = layer[index];
        const row = Math.floor(index / breadth);
        const count = Math.min(breadth, layer.length - row * breadth);
        const cross = (index % breadth) + (breadth - count) / 2;
        const at = direction === "down"
          ? { x: pad + cross * slotX, y: header + pad + (rank + row) * slotY }
          : { x: pad + (rank + row) * slotX, y: header + pad + cross * slotY };
        const parent = task?.parentId ? positions.get(task.parentId) : nodes[0]?.at;
        nodes.push({ task, at, parent });
        if (task) positions.set(task.id, at);
      }
      rank += Math.ceil(layer.length / breadth);
    }
    return { branch, width, height, nodes };
  });

  function addCoordinator(layout: Layout<Branch>): Layout<Branch> {
    if (!coordinator) return layout;
    const horizontal = direction === "right";
    const rail = COORDINATOR[level];
    const width = Math.max(layout.width, 2 * GUTTER + rail.width);
    const height = Math.max(layout.height, 2 * GUTTER + rail.height);
    const box = { x: GUTTER, y: GUTTER, width: horizontal ? rail.width : width - 2 * GUTTER,
      height: horizontal ? height - 2 * GUTTER : rail.height };
    const at = { x: box.width / 2 - centerX, y: box.height / 2 - centerY };
    const dx = horizontal ? box.width + GUTTER : 0;
    const dy = horizontal ? 0 : box.height + GUTTER;
    return {
      width: width + dx,
      height: height + dy,
      clusters: [
        { branch: coordinator, box, nodes: [{ at }] },
        ...layout.clusters.map((cluster) => ({ ...cluster, box: { ...cluster.box, x: cluster.box.x + dx, y: cluster.box.y + dy } })),
      ],
    };
  }

  if (arrangement === "lanes" && !overview) {
    const across = direction === "down";
    const crossSize = placed.reduce((max, group) => Math.max(max, across ? group.height : group.width), 0);
    let nextLane = GUTTER;
    const clusters = placed.map((group): Cluster<Branch> => {
      const box = across
        ? { x: nextLane, y: GUTTER, width: group.width, height: compact ? group.height : crossSize }
        : { x: GUTTER, y: nextLane, width: compact ? group.width : crossSize, height: group.height };
      nextLane += (across ? group.width : group.height) + GUTTER;
      return { branch: group.branch, box, nodes: group.nodes };
    });
    return addCoordinator({
      clusters,
      width: across ? nextLane : crossSize + 2 * GUTTER,
      height: across ? crossSize + 2 * GUTTER : nextLane,
    });
  }

  /* En una columna no hay filas que igualar: se respeta el orden de la sesión. */
  const ordered = maxWidth !== undefined ? placed : [...placed].sort((a, b) => b.height - a.height || b.width - a.width);
  const widest = Math.max(0, ...ordered.map(({ width }) => width));
  const area = placed.reduce((sum, { width, height }) => sum + (width + GUTTER) * (height + GUTTER), 0);
  const nominal = Math.sqrt(area * ratio);
  const widths = maxWidth !== undefined ? [room] : placed.length > 140 ? [nominal] : [nominal, nominal * 1.2, nominal * 1.44, nominal * 1.68, nominal * 0.83];
  let best: Layout<Branch> | undefined;
  for (const candidate of widths) {
    const rowWidth = Math.max(widest, candidate);
    let x = GUTTER;
    let y = GUTTER;
    let tallest = 0;
    let right = 0;
    const clusters: Cluster<Branch>[] = [];
    for (const group of ordered) {
      if (x > GUTTER && x + group.width > rowWidth + GUTTER) {
        x = GUTTER;
        y += tallest + GUTTER;
        tallest = 0;
      }
      clusters.push({ branch: group.branch, box: { x, y, width: group.width, height: group.height }, nodes: group.nodes });
      tallest = Math.max(tallest, group.height);
      right = Math.max(right, x + group.width);
      x += group.width + GUTTER;
    }
    const layout = { clusters, width: right + GUTTER, height: y + tallest + GUTTER };
    if (!best || Math.max(layout.width / ratio, layout.height) < Math.max(best.width / ratio, best.height)) {
      best = layout;
    }
  }
  return addCoordinator(best ?? { clusters: [], width: GUTTER, height: GUTTER });
}

export type FlowScene<Branch extends FlowBranch = FlowBranch> = Layout<Branch>;
export type Camera = Point & { scale: number };
export type FlowLayouts = { expanded: FlowScene; compact: FlowScene; overview?: FlowScene;
  /** Lienzo estrecho: se ajusta a lo ancho y no usa las fichas compactas. */
  narrow?: boolean };

export function fitCamera(scene: { width: number; height: number }, viewport: { width: number; height: number }, maxScale = 1.15): Camera {
  const scale = Math.min(maxScale, Math.max(0.07, Math.min(
    (viewport.width - 26) / Math.max(scene.width, 1),
    (viewport.height - 36) / Math.max(scene.height, 1),
  )));
  return { scale, x: (viewport.width - scene.width * scale) / 2, y: (viewport.height - scene.height * scale) / 2 };
}

/** Ancho del plano con el que `level` sigue siendo legible en un lienzo estrecho. */
export function narrowWidth(width: number, level: "expanded" | "overview"): number {
  return (width - 16) / NARROW_SCALE[level] + 2 * BLEED;
}

function fitWidthCamera(scene: FlowScene, viewport: { width: number; height: number }, maxScale: number): Camera {
  const scale = Math.min(maxScale, (viewport.width - 16) / Math.max(1, scene.width - 2 * BLEED));
  return settleCamera({ x: 0, y: Infinity, scale }, scene, viewport);
}

/** Centra lo que cabe y, de lo que no cabe, no deja pasar de los bordes. `margin` amplía el recorrido por abajo. */
export function settleCamera(camera: Camera, scene: { width: number; height: number }, viewport: { width: number; height: number }, margin = 0): Camera {
  const { scale } = camera;
  const across = (scene.width - 2 * BLEED) * scale <= viewport.width;
  const top = 14 - GUTTER * scale;
  const bottom = viewport.height - 14 - (scene.height - GUTTER) * scale;
  return {
    scale,
    x: across ? (viewport.width - scene.width * scale) / 2 : camera.x,
    y: bottom >= top && !margin ? (top + bottom) / 2 : Math.max(Math.min(bottom, top) - margin, Math.min(top, camera.y)),
  };
}

export function fitFlowCamera(layouts: FlowLayouts, viewport: { width: number; height: number }): Camera {
  if (layouts.narrow && layouts.overview) {
    const camera = fitWidthCamera(layouts.expanded, viewport, 1.1);
    /* Hasta cinco pantallas y media se leen las tarjetas; con más, gana ver cada rama en una. */
    return camera.scale >= NARROW_SCALE.expanded && layouts.expanded.height * camera.scale <= 5.5 * viewport.height
      ? camera : fitWidthCamera(layouts.overview, viewport, COMPACT_SCALE - 0.01);
  }
  const expanded = fitCamera(layouts.expanded, viewport);
  if (expanded.scale >= COMPACT_SCALE) return expanded;
  const compact = fitCamera(layouts.compact, viewport, COMPACT_SCALE - 0.01);
  return !layouts.overview || compact.scale >= OVERVIEW_SCALE ? compact : fitCamera(layouts.overview, viewport, OVERVIEW_SCALE - 0.01);
}

export function laneCamera(scene: { width: number; height: number }, viewport: { width: number; height: number }): Camera {
  /* Una pila de carriles se recorre en un sentido: basta con que quepa el otro. */
  const whole = fitCamera(scene, viewport).scale;
  const across = Math.max((viewport.width - 26) / Math.max(scene.width, 1), (viewport.height - 36) / Math.max(scene.height, 1));
  const scale = Math.max(0.56, Math.min(1, whole), Math.min(0.85, across));
  const freeX = viewport.width - scene.width * scale;
  const freeY = viewport.height - scene.height * scale;
  return { scale, x: Math.max(0, freeX / 2), y: Math.max(0, freeY / 2) };
}

export function zoomCamera(camera: Camera, point: Point, factor: number): Camera {
  const scale = Math.max(0.07, Math.min(2.2, camera.scale * factor));
  const ratio = scale / camera.scale;
  return { scale, x: point.x - (point.x - camera.x) * ratio, y: point.y - (point.y - camera.y) * ratio };
}

export function zoomFlowCamera(camera: Camera, point: Point, factor: number, layouts: FlowLayouts, direction: FlowDirection, time: number | null): Camera {
  const next = zoomCamera(camera, point, factor);
  const before = levelOf(camera.scale, !!layouts.overview, layouts.narrow);
  const after = levelOf(next.scale, !!layouts.overview, layouts.narrow);
  const from = layouts[before];
  const to = layouts[after];
  if (before === after || !from || !to) return next;

  const oldNode = levelGeometry(direction, before);
  const newNode = levelGeometry(direction, after);
  const world = { x: (point.x - camera.x) / camera.scale, y: (point.y - camera.y) / camera.scale };
  let closest: Cluster<FlowBranch> | undefined;
  let distance = Infinity;
  for (const cluster of from.clusters) {
    if (time !== null && cluster.branch.start > time) continue;
    const { x, y, width, height } = cluster.box;
    const gap = Math.max(0, x - world.x, world.x - x - width) ** 2
      + Math.max(0, y - world.y, world.y - y - height) ** 2;
    if (gap >= distance) continue;
    closest = cluster;
    distance = gap;
  }
  if (!closest) return next;
  const key = closest.branch.run.key;
  const destination = to.clusters.find(({ branch }) => branch.run.key === key);
  if (!destination) return next;
  const { box, nodes } = closest;
  let index = 0;
  distance = Infinity;
  nodes.forEach(({ at, task }, i) => {
    if (task && time !== null && task.at > time) return;
    const gap = (box.x + at.x + oldNode.centerX - world.x) ** 2 + (box.y + at.y + oldNode.centerY - world.y) ** 2;
    if (gap >= distance) return;
    index = i;
    distance = gap;
  });
  const start = nodes[index].at;
  const end = (destination.nodes[index] ?? destination.nodes[0]).at;
  return {
    ...next,
    x: next.x - (destination.box.x + end.x + newNode.centerX - box.x - start.x - oldNode.centerX) * next.scale,
    y: next.y - (destination.box.y + end.y + newNode.centerY - box.y - start.y - oldNode.centerY) * next.scale,
  };
}

export function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}
