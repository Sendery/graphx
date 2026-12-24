import {
  type CSSProperties, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent,
  useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState,
} from "react";
import { accentStyle, type CardContext, ClusterView, CoordinatorRail } from "./cards.js";
import { nodeKey } from "./keys.js";
import {
  fitFlowCamera, GUTTER, laneCamera, levelGeometry, levelOf, makeScene, NARROW_SCALE, NARROW_WIDTH, narrowWidth, nodeGeometry, overlaps, settleCamera, zoomFlowCamera,
  type Box, type Camera, type FlowArrangement, type FlowLayouts, type Point,
} from "./layout.js";
import { fromCoordinator, routeRelations } from "./routes.js";
import { Icon } from "./signals.js";
import { strings } from "./strings.js";
import type {
  FlowActor, FlowBranch, FlowDirection, FlowLang, FlowNodeStatus, FlowRelation, FlowSelection, FlowTone,
} from "./types.js";

export { accentStyle } from "./cards.js";

const initialCamera: View = { x: 0, y: 0, scale: 1 };
type View = Camera & { glide?: boolean };
const DOCK = 46;

export type CanvasProps<Branch extends FlowBranch = FlowBranch> = {
  branches: readonly Branch[];
  getColor?: (branch: Branch) => string | undefined;
  getActor: (branch: Branch, task: Branch["tasks"][number] | undefined, time: number | null) => FlowActor;
  direction: FlowDirection;
  arrangement: FlowArrangement;
  time: number | null;
  target: FlowSelection | null;
  pinnedRun: string | null;
  relations: readonly FlowRelation[];
  activeRelation?: FlowRelation;
  nodeStatus?: ReadonlyMap<string, FlowNodeStatus>;
  onRelation: (key: string) => void;
  focusRequest: { key: string; tick: number } | null;
  fitRequest: string;
  empty?: { title: string; description?: string };
  onSelect: (selection: FlowSelection) => void;
  onVisible: (runs: string[]) => void;
  /** Idioma de los textos propios del mapa. Inglés por defecto. */
  lang?: FlowLang;
  /** Reloj fijo para medir lo que sigue abierto en una grabación. Sin él se usa la hora actual. */
  now?: number;
  /** Con un cursor de tiempo, milisegundos durante los que un hecho cuenta como recién ocurrido. */
  trail?: number;
  /** Estados que se resaltan; el resto se atenúa. */
  tones?: ReadonlySet<FlowTone>;
  /** Agentes que se resaltan, con claves de `nodeKey(run, task)`; por ejemplo, el camino crítico. */
  critical?: ReadonlySet<string>;
  /** Ramas plegadas: solo muestran su agente principal. */
  collapsed?: ReadonlySet<string>;
  /** Activa el botón de plegar de cada rama. */
  onCollapse?: (run: string) => void;
  /** Tarjetas más bajas, para mapas sin consumo ni herramientas. */
  lean?: boolean;
  /** Ancho que tapa un panel del anfitrión a la derecha: el agente elegido se aparta de él. */
  insetRight?: number;
  /** Alto que tapa un panel del anfitrión por abajo. */
  insetBottom?: number;
};

/* Una función estable que siempre llama a la última recibida: así no se repinta cada rama. */
function useLatest<Args extends unknown[]>(callback: ((...args: Args) => void) | undefined) {
  const ref = useRef(callback);
  useLayoutEffect(() => { ref.current = callback; });
  return useCallback((...args: Args) => ref.current?.(...args), []);
}

/* La proporción del reparto cambia por escalones: un retoque del tamaño no recoloca el mapa. */
function ratioFor({ width, height }: { width: number; height: number }) {
  const ratio = width / Math.max(height, 1);
  return !width || !height ? 1.7 : ratio < 0.85 ? 0.62 : ratio < 1.3 ? 1.05 : ratio < 2.3 ? 1.7 : 2.6;
}

export function FlowCanvas<Branch extends FlowBranch>({
  branches, getActor, getColor, direction, arrangement, time, target, pinnedRun, relations, activeRelation, nodeStatus,
  focusRequest, fitRequest, empty, onSelect, onVisible, onRelation,
  lang, now, trail = 0, tones, critical, collapsed, onCollapse, lean = false, insetRight = 0, insetBottom = 0,
}: CanvasProps<Branch>) {
  const t = strings(lang);
  const viewport = useRef<HTMLElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [camera, setCamera] = useState<View>(initialCamera);
  const ratio = ratioFor(size);
  const narrow = size.width > 0 && size.width <= NARROW_WIDTH;
  const level = levelOf(camera.scale, true, narrow);
  const folded = useMemo(() => collapsed?.size
    ? branches.map((branch) => collapsed.has(branch.run.key) && branch.tasks.length ? { ...branch, tasks: [] } : branch) as readonly Branch[]
    : branches, [branches, collapsed]);
  const layouts = useMemo(() => ({
    expanded: makeScene(folded, direction, arrangement, false, { ratio, lean, maxWidth: narrow && arrangement === "fit" ? narrowWidth(size.width, "expanded") : undefined }),
    compact: makeScene(folded, direction, arrangement, true, { ratio }),
    overview: makeScene(folded, direction, "fit", true, { ratio, level: "overview", maxWidth: narrow ? narrowWidth(size.width, "overview") : undefined }),
    narrow,
  }) satisfies FlowLayouts, [folded, direction, arrangement, ratio, lean, narrow, narrow && size.width]);
  const scene = layouts[level];
  const { width: nodeWidth, height: nodeHeight } = levelGeometry(direction, level);
  const [minimapOpen, setMinimapOpen] = useState(false);
  const minimapId = useId();
  const helpId = useId();
  const cameraRef = useRef<View>(initialCamera);
  const narrowRef = useRef(narrow);
  narrowRef.current = narrow;
  const frame = useRef<number | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const dragged = useRef(false);
  const fitted = useRef("");
  const manualCamera = useRef(false);
  const fitAllRequested = useRef(false);
  const fittedBounds = useRef("");
  const focused = useRef<number | null>(null);
  const pendingFocus = useRef<string | null>(null);
  const lastAnchor = useRef<{ key: string; position: Point } | null>(null);
  const select = useLatest(onSelect);
  const collapse = useLatest(onCollapse);

  /* En un lienzo estrecho el mapa se recorre en vertical: lo que cabe a lo ancho no se mueve hacia los lados. */
  const settle = useRef<(next: View) => View>((next) => next);
  settle.current = (next) => narrow && arrangement === "fit"
    ? { ...next, ...settleCamera(next, layouts[levelOf(next.scale, true, true)], { width: size.width, height: size.height - DOCK }, insetBottom) } : next;

  const commit = useCallback((next: View, immediate = false) => {
    next = settle.current(next);
    /* El deslizamiento solo tiene sentido dentro del mismo nivel de detalle: entre niveles cambia el reparto. */
    if (next.glide && levelOf(next.scale, true, narrowRef.current) !== levelOf(cameraRef.current.scale, true, narrowRef.current)) next = { ...next, glide: false };
    cameraRef.current = next;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    if (immediate) {
      frame.current = null;
      setCamera(next);
      return;
    }
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      setCamera(cameraRef.current);
    });
  }, []);

  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const resize = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!size.width || !size.height) return;
    const { expanded, compact } = layouts;
    if (!expanded.clusters.length) {
      fitted.current = "";
      return;
    }
    if (fitted.current !== fitRequest) {
      fitted.current = fitRequest;
      manualCamera.current = false;
      fitAllRequested.current = false;
      fittedBounds.current = "";
    }
    const bounds = `${expanded.width}:${expanded.height}:${compact.width}:${compact.height}:${size.width}:${size.height}`;
    if (manualCamera.current || bounds === fittedBounds.current || (pinnedRun && lastAnchor.current && fittedBounds.current)) return;
    fittedBounds.current = bounds;
    const lanes = arrangement === "lanes" && !fitAllRequested.current ? laneCamera(expanded, size) : undefined;
    commit(!lanes ? fitCameraToMap() : narrow && lanes.scale < NARROW_SCALE.expanded ? { x: 0, y: 0, scale: NARROW_SCALE.expanded } : lanes, true);
  }, [size, layouts, fitRequest, commit, arrangement, pinnedRun]);

  useLayoutEffect(() => {
    const pinned = pinnedRun && scene.clusters.find(({ branch }) => branch.run.key === pinnedRun);
    const previous = lastAnchor.current;
    if (!pinned) {
      lastAnchor.current = null;
      return;
    }
    const key = `${fitRequest}:${pinnedRun}:${level}`;
    const at = pinned.nodes[0].at;
    const position = { x: pinned.box.x + at.x, y: pinned.box.y + at.y };
    lastAnchor.current = { key, position };
    if (previous?.key !== key || (previous.position.x === position.x && previous.position.y === position.y)) return;
    const current = cameraRef.current;
    commit({
      ...current, glide: false,
      x: current.x + (previous.position.x - position.x) * current.scale,
      y: current.y + (previous.position.y - position.y) * current.scale,
    }, true);
  }, [scene, pinnedRun, fitRequest, commit, level]);

  useEffect(() => {
    if (!focusRequest || focused.current === focusRequest.tick || !size.width) return;
    const cluster = layouts.expanded.clusters.find(({ branch }) => branch.run.key === focusRequest.key);
    if (!cluster) return;
    focused.current = focusRequest.tick;
    manualCamera.current = true;
    const scale = Math.max(0.7, Math.min(1.1, cameraRef.current.scale));
    const { box, nodes } = cluster;
    const root = nodes[0].at;
    const { width, height } = nodeGeometry(direction);
    commit({
      scale, glide: true,
      x: (size.width - insetRight) / 2 - (box.x + root.x + width / 2) * scale,
      y: size.height / 2 - (box.y + root.y + height / 2) * scale,
    }, true);
  }, [focusRequest, layouts, size, commit, direction]);

  const zoomAt = useCallback((point: Point, factor: number, immediate = false) => {
    manualCamera.current = true;
    commit({ ...zoomFlowCamera(cameraRef.current, point, factor, layouts, direction, time), glide: immediate }, immediate);
  }, [commit, direction, layouts, time]);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      manualCamera.current = true;
      const current = cameraRef.current;
      if (event.ctrlKey || event.metaKey) {
        const rect = element.getBoundingClientRect();
        zoomAt({ x: event.clientX - rect.left, y: event.clientY - rect.top }, Math.exp(-event.deltaY * 0.008));
      } else {
        const unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? element.clientHeight : 1;
        commit({ ...current, glide: false, x: current.x - event.deltaX * unit, y: current.y - event.deltaY * unit });
      }
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [commit, zoomAt]);

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
  }, []);

  const cards = useMemo(() => scene.clusters.flatMap(({ branch, box, nodes }) => nodes.flatMap(({ task, at }) => {
    if (time !== null && (branch.start > time || (task && task.at > time))) return [];
    const coordinator = branch.run.marker === "coordinator";
    return [{ key: nodeKey(branch.run.key, task?.id), box: coordinator ? box
      : { x: box.x + at.x, y: box.y + at.y, width: nodeWidth, height: nodeHeight } }];
  })), [scene, time, nodeWidth, nodeHeight]);

  /* Mueve lo justo para que una tarjeta quede entera a la vista. */
  const reveal = useCallback((box: Box) => {
    const { x, y, scale } = cameraRef.current;
    const free = { left: 14, top: 14, right: size.width - insetRight - 14, bottom: size.height - (insetBottom || DOCK) - 14 };
    const left = box.x * scale + x;
    const top = box.y * scale + y;
    const shift = (start: number, length: number, low: number, high: number) =>
      length > high - low ? low - start : start < low ? low - start : start + length > high ? high - start - length : 0;
    const dx = shift(left, box.width * scale, free.left, free.right);
    const dy = shift(top, box.height * scale, free.top, free.bottom);
    if (!dx && !dy) return;
    manualCamera.current = true;
    commit({ scale, x: x + dx, y: y + dy, glide: true }, true);
  }, [commit, size, insetRight, insetBottom]);

  const targetKey = target && nodeKey(target.run, level === "overview" ? undefined : target.task);
  useEffect(() => {
    const card = targetKey && size.width ? cards.find(({ key }) => key === targetKey) : undefined;
    const coordinator = card && scene.clusters[0]?.branch.run.marker === "coordinator" && scene.clusters[0].branch.run.key === card.key;
    if (card && !coordinator) reveal(card.box);
    // Solo al cambiar la selección o el espacio libre: mover el mapa a mano después no la persigue.
  }, [targetKey, insetRight, insetBottom]);

  useEffect(() => {
    if (!pendingFocus.current) return;
    const element = [...viewport.current?.querySelectorAll<HTMLElement>("[data-node]") ?? []]
      .find((node) => node.dataset.node === pendingFocus.current);
    if (!element) return;
    pendingFocus.current = null;
    (element.matches("button") ? element : element.querySelector("button"))?.focus({ preventScroll: true });
  });

  const margin = 150 / camera.scale;
  const view: Box = {
    x: -camera.x / camera.scale - margin, y: -camera.y / camera.scale - margin,
    width: size.width / camera.scale + 2 * margin, height: size.height / camera.scale + 2 * margin,
  };
  const visible = scene.clusters.filter((cluster) => overlaps(view, cluster.box));
  const near = visible.map(({ branch }) => branch.run.key).join("\n");
  useEffect(() => {
    onVisible(near ? near.split("\n") : []);
  }, [near, onVisible]);

  function fitCameraToMap(): Camera {
    return fitFlowCamera(layouts, { width: Math.max(80, size.width - insetRight), height: Math.max(80, size.height - DOCK) });
  }

  function zoom(factor: number) {
    zoomAt({ x: (size.width - insetRight) / 2, y: size.height / 2 }, factor, true);
  }

  function fitAll() {
    manualCamera.current = false;
    fitAllRequested.current = true;
    commit({ ...fitCameraToMap(), glide: true }, true);
  }

  /* Un dedo o el ratón desplazan, dos dedos amplían. El arrastre puede empezar sobre una tarjeta: solo captura el
     puntero cuando de verdad se mueve, y entonces anula el clic. */
  function pointerDown(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === "mouse" && event.button > 1) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 1) dragged.current = false;
  }

  function pointerMove(event: PointerEvent<HTMLElement>) {
    const from = pointers.current.get(event.pointerId);
    if (!from) return;
    const to = { x: event.clientX, y: event.clientY };
    if (!dragged.current) {
      if (Math.hypot(to.x - from.x, to.y - from.y) < 5) return;
      dragged.current = true;
      event.currentTarget.dataset.dragging = "true";
    }
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId);
    manualCamera.current = true;
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, to);
    const current = cameraRef.current;
    if (!other) {
      commit({ ...current, glide: false, x: current.x + to.x - from.x, y: current.y + to.y - from.y });
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const middle = { x: (to.x + other.x) / 2 - rect.left, y: (to.y + other.y) / 2 - rect.top };
    const spread = Math.hypot(from.x - other.x, from.y - other.y);
    const moved = { ...current, x: current.x + (to.x - from.x) / 2, y: current.y + (to.y - from.y) / 2 };
    commit({ ...zoomFlowCamera(moved, middle, spread ? Math.hypot(to.x - other.x, to.y - other.y) / spread : 1, layouts, direction, time), glide: false });
  }

  function pointerEnd(event: PointerEvent<HTMLElement>) {
    pointers.current.delete(event.pointerId);
    if (!pointers.current.size) delete event.currentTarget.dataset.dragging;
  }

  function clickCapture(event: MouseEvent<HTMLElement>) {
    if (!dragged.current || !event.detail) return;
    dragged.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  function doubleClick(event: MouseEvent<HTMLElement>) {
    if ((event.target as HTMLElement).closest("button")) return;
    const rect = event.currentTarget.getBoundingClientRect();
    zoomAt({ x: event.clientX - rect.left, y: event.clientY - rect.top }, 1.7, true);
  }

  function focusIn(event: FocusEvent<HTMLElement>) {
    /* El navegador desplaza el contenedor para enseñar el foco; aquí de eso se encarga la cámara. */
    event.currentTarget.scrollTo(0, 0);
    const element = event.target as HTMLElement;
    const key = element.closest<HTMLElement>("[data-node]")?.dataset.node;
    const card = key && element.matches(":focus-visible") ? cards.find((entry) => entry.key === key) : undefined;
    if (card && card.key !== coordinator?.branch.run.key) reveal(card.box);
  }

  function navigate(event: KeyboardEvent<HTMLElement>) {
    const direct: Record<string, Point> = { ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 } };
    const movement = direct[event.key];
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (movement) {
      event.preventDefault();
      const key = (event.target as HTMLElement).closest<HTMLElement>("[data-node]")?.dataset.node;
      const origin = key && cards.find((card) => card.key === key)?.box;
      if (!origin) {
        manualCamera.current = true;
        const current = cameraRef.current;
        commit({ ...current, glide: false, x: current.x - movement.x * 70, y: current.y - movement.y * 70 }, true);
        return;
      }
      let best: { key: string; box: Box } | undefined;
      let distance = Infinity;
      for (const card of cards) {
        const dx = card.box.x + card.box.width / 2 - origin.x - origin.width / 2;
        const dy = card.box.y + card.box.height / 2 - origin.y - origin.height / 2;
        const ahead = dx * movement.x + dy * movement.y;
        const aside = Math.max(0, Math.abs(dx * movement.y) + Math.abs(dy * movement.x)
          - (movement.x ? origin.height + card.box.height : origin.width + card.box.width) / 2 * 0.8);
        if (card.key === key || ahead <= 4 || ahead + aside * 2.5 >= distance) continue;
        best = card;
        distance = ahead + aside * 2.5;
      }
      if (!best) return;
      pendingFocus.current = best.key;
      if (best.key !== coordinator?.branch.run.key) reveal(best.box);
      setCamera({ ...cameraRef.current });
    } else if (event.key === "+" || event.key === "=" || event.key === "-" || event.key === "0") {
      event.preventDefault();
      if (event.key === "0") fitAll();
      else zoom(event.key === "-" ? 0.82 : 1.22);
    }
  }

  const detailed = level === "expanded" && camera.scale >= (narrow ? 0.9 : 0.72);
  const context = useMemo((): CardContext => ({
    t, time, now, trail, level, detailed, lean: lean && level === "expanded", tones, critical, onSelect: select, onCollapse: onCollapse ? collapse : undefined,
  }), [t, time, now, trail, level, detailed, lean, tones, critical, select, !onCollapse, collapse]);
  const coordinator = scene.clusters.find(({ branch }) => branch.run.marker === "coordinator" && (time === null || branch.start <= time));
  const coordinatorActor = useMemo(() => coordinator && getActor(coordinator.branch, undefined, time), [coordinator, getActor, time]);

  const present = time === null ? "" : branches.map(({ start }) => Number(start <= time)).join("");
  const occurred = time === null ? "" : relations.map(({ at }) => Number(at === undefined || at <= time)).join("");
  const routes = useMemo(() => {
    const started = new Set(scene.clusters.flatMap(({ branch }) => time === null || branch.start <= time ? [branch.run.key] : []));
    const known = activeRelation && !relations.some(({ key }) => key === activeRelation.key) ? [...relations, activeRelation] : relations;
    return routeRelations(scene, known.filter((relation) => started.has(relation.to)
      && (fromCoordinator(relation) || started.has(relation.from)) && (time === null || relation.at === undefined || relation.at <= time)), direction, level === "expanded" && !narrow);
  }, [scene, relations, activeRelation, direction, level, narrow, present, occurred]);
  const inView = new Set(visible.map(({ branch }) => branch.run.key));
  const shownRoutes = routes.filter(({ relation }) => inView.has(relation.to) || inView.has(relation.from) || relation.key === activeRelation?.key);

  const railAnchor = (() => {
    if (!coordinator) return 0;
    const { box } = coordinator;
    if (direction === "down") {
      const half = Math.min(box.width / 2, level === "overview" ? 320 : 190);
      return Math.max(half, Math.min(box.width - half, (size.width / 2 - camera.x) / camera.scale - box.x));
    }
    return Math.max(12, Math.min(box.height - 190, (14 - camera.y) / camera.scale - box.y));
  })();

  /* Lo que queda por debajo de la vista, cuando el mapa se recorre en vertical. */
  const floor = size.height - DOCK;
  const below = narrow && !insetBottom ? scene.clusters.filter(({ branch, box }) => (time === null || branch.start <= time)
    && box.y * camera.scale + camera.y > floor - 24).length : 0;
  const continues = narrow && !insetBottom && (scene.height - GUTTER) * camera.scale + camera.y > size.height;

  return (
    <div className="flow-canvas" data-ambient={time === null && level === "expanded"} data-continues={continues}>
      <section className="flow-viewport" ref={viewport} aria-label={t.map} aria-describedby={helpId} tabIndex={0}
        onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd}
        onClickCapture={clickCapture} onDoubleClick={doubleClick} onFocus={focusIn} onKeyDown={navigate}>
        <span id={helpId} className="flow-sr-only">{t.help}</span>
        <div className="flow-world" data-detail={level === "expanded" ? (detailed ? "full" : "conversation") : level} data-direction={direction}
          data-layout={arrangement} data-narrow={narrow} data-glide={!!camera.glide} data-traced={!!critical}
          style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})`,
            "--flow-live-stroke": `${Math.round(150 / camera.scale) / 100}px`,
            "--flow-node-width": `${nodeWidth}px`,
            "--flow-node-height": `${nodeHeight}px` } as CSSProperties}>
          <svg className="flow-relations" width="1" height="1" aria-hidden="true">
            {shownRoutes.map(({ relation, d, arrow }) => (
              <g key={relation.key} className="flow-relation-line" data-kind={relation.kind} data-coordinator={fromCoordinator(relation)}
                data-selected={relation.key === activeRelation?.key}
                data-linked={!!target && (relation.from === target.run || relation.to === target.run)}>
                <path d={d} />{relation.kind === "relay" ? <path className="flow-relation-arrow" d={arrow} /> : null}
              </g>
            ))}
          </svg>
          {visible.map((cluster) => {
            const { branch, box, nodes } = cluster;
            const { run } = branch;
            if (time !== null && branch.start > time) return null;
            const linked = activeRelation?.from === run.key || activeRelation?.to === run.key;
            if (run.marker === "coordinator") return coordinatorActor ? (
              <CoordinatorRail key={run.key} branch={branch} box={box} actor={coordinatorActor} linked={linked}
                selected={target?.run === run.key} anchor={railAnchor} direction={direction} context={context} />
            ) : null;
            const inside = box.x >= view.x && box.y >= view.y && box.x + box.width <= view.x + view.width && box.y + box.height <= view.y + view.height;
            const culled = inside ? "" : nodes.flatMap(({ at }, index) =>
              overlaps(view, { x: box.x + at.x, y: box.y + at.y, width: nodeWidth, height: nodeHeight }) ? [] : [index]).join(",");
            return (
              <ClusterView key={run.key} cluster={cluster} getActor={getActor} direction={direction} context={context}
                color={getColor ? getColor(branch) : run.color} selection={target?.run === run.key ? target : null}
                status={time === null ? nodeStatus?.get(run.key) : undefined} linked={linked} pinned={pinnedRun === run.key} culled={culled}
                folded={collapsed?.has(run.key) ? branches.find((entry) => entry.run.key === run.key)?.tasks.length : undefined} />
            );
          })}
          {level !== "overview" ? shownRoutes.map(({ relation, label, side }) => {
            const { description = relation.label } = relation;
            const coordinated = fromCoordinator(relation);
            return (
              <button type="button" key={relation.key} className="flow-relation-label" data-kind={relation.kind} data-coordinator={coordinated}
                data-side={side} aria-pressed={relation.key === activeRelation?.key} title={description} aria-label={description}
                style={{ left: label.x, top: label.y }} onClick={() => onRelation(relation.key)}>
                <Icon name={relation.kind === "file" ? "file" : coordinated ? "message" : "relay"} size={level === "compact" ? 20 : 13} />
                {coordinated ? null : <span>{relation.label}</span>}
              </button>
            );
          }) : null}
        </div>
        {!scene.clusters.length ? (
          <div className="flow-empty" role="status">
            <div className="flow-empty-symbol"><Icon name="flow" size={28} /></div>
            <h2>{empty?.title ?? t.empty}</h2>
            {empty?.description ? <p>{empty.description}</p> : null}
          </div>
        ) : null}
      </section>
      {below ? <button type="button" className="flow-more" title={t.moreHelp} aria-label={`${t.moreHelp}: ${below}`}
        onClick={() => { manualCamera.current = true; const current = cameraRef.current; commit({ ...current, y: current.y - floor * 0.8, glide: true }, true); }}>
        {t.more(below)}<Icon name="down" size={14} /></button> : null}
      <div className="flow-map-dock">
        {scene.clusters.length ? (
          <div id={minimapId} hidden={!minimapOpen}>
            {minimapOpen ? (
              <button type="button" className="flow-minimap" aria-label={t.minimap}
                onClick={(event) => {
                  if (!event.detail) {
                    fitAll();
                    return;
                  }
                  const rect = event.currentTarget.querySelector("svg")?.getBoundingClientRect();
                  if (!rect) return;
                  const scale = Math.min(rect.width / scene.width, rect.height / scene.height);
                  if (scale <= 0) return;
                  const x = scene.width / 2 + (event.clientX - rect.left - rect.width / 2) / scale;
                  const y = scene.height / 2 + (event.clientY - rect.top - rect.height / 2) / scale;
                  manualCamera.current = true;
                  commit({ scale: camera.scale, glide: true, x: size.width / 2 - x * camera.scale, y: size.height / 2 - y * camera.scale }, true);
                }}>
                <svg viewBox={`0 0 ${scene.width} ${scene.height}`} aria-hidden="true">
                  {scene.clusters.map(({ box, branch }) => (
                    <rect key={branch.run.key} x={box.x} y={box.y} width={box.width} height={box.height} rx={12}
                      style={accentStyle(getColor ? getColor(branch) : branch.run.color)} data-active={!!branch.run.active} />
                  ))}
                  <rect className="flow-map-window" x={-camera.x / camera.scale} y={-camera.y / camera.scale}
                    width={size.width / camera.scale} height={size.height / camera.scale} rx={9} />
                </svg>
              </button>
            ) : null}
          </div>
        ) : null}
        <fieldset className="flow-camera" onKeyDown={navigate}>
          <legend className="flow-sr-only">{t.navigation} {t.help}</legend>
          {scene.clusters.length ? (
            <button type="button" className="flow-minimap-toggle" aria-controls={minimapId} aria-expanded={minimapOpen}
              aria-label={minimapOpen ? t.hideMinimap : t.showMinimap}
              title={minimapOpen ? t.hideMinimap : t.showMinimap}
              onClick={() => setMinimapOpen((open) => !open)}><Icon name="map" size={15} /></button>
          ) : null}
          <button type="button" aria-label={t.zoomOut} title={t.zoomOut} disabled={camera.scale <= 0.07} onClick={() => zoom(0.8)}>−</button>
          <span>{Math.round(camera.scale * 100)}%</span>
          <button type="button" aria-label={t.zoomIn} title={t.zoomIn} disabled={camera.scale >= 2.2} onClick={() => zoom(1.25)}>+</button>
          <button type="button" onClick={fitAll}>{t.fitAll}</button>
        </fieldset>
      </div>
    </div>
  );
}
