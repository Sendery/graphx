import type { FlowBranch, FlowDirection } from "./types.js";
/** Tres niveles de detalle: tarjetas completas, fichas por agente y una tarjeta por rama. */
export type FlowLevel = "expanded" | "compact" | "overview";
export declare const GUTTER = 66;
export declare const COMPACT_SCALE = 0.48;
export declare const OVERVIEW_SCALE = 0.33;
/**
 * Por debajo de este ancho el mapa se ajusta a lo ancho y se recorre hacia abajo. Las escalas mínimas dejan el texto
 * principal en 12 px y el secundario en 10 px; las fichas compactas no llegan, y por eso ahí no se usan.
 */
export declare const NARROW_WIDTH = 560;
export declare const NARROW_SCALE: {
    expanded: number;
    overview: number;
};
export declare function levelOf(scale: number, overview?: boolean, narrow?: boolean): FlowLevel;
export declare function levelGeometry(direction: FlowDirection, level: FlowLevel): {
    width: number;
    height: number;
    centerX: number;
    centerY: number;
} | {
    width: number;
    height: number;
    centerX: number;
    centerY: number;
} | {
    width: number;
    height: number;
    centerX: number;
    centerY: number;
} | {
    width: number;
    height: number;
    centerX: number;
    centerY: number;
};
export declare function nodeGeometry(direction: FlowDirection, compact?: boolean): {
    width: number;
    height: number;
    centerX: number;
    centerY: number;
} | {
    width: number;
    height: number;
    centerX: number;
    centerY: number;
} | {
    width: number;
    height: number;
    centerX: number;
    centerY: number;
} | {
    width: number;
    height: number;
    centerX: number;
    centerY: number;
};
export type Point = {
    x: number;
    y: number;
};
export type Box = Point & {
    width: number;
    height: number;
};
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
    nodes: {
        task?: TaskOf<Branch>;
        at: Point;
        parent?: Point;
    }[];
};
type TaskOf<Branch extends FlowBranch> = Branch["tasks"][number];
type Layout<Branch extends FlowBranch> = {
    clusters: Cluster<Branch>[];
    width: number;
    height: number;
};
/** Une puntos con tramos rectos y esquinas redondeadas; descarta los puntos repetidos y los alineados. */
export declare function roundedPath(points: readonly Point[], radius?: number): string;
/**
 * Conexión entre dos tarjetas a partir de sus esquinas superiores izquierdas. En vertical, el trazo nace debajo de la
 * tarjeta de origen, que es opaca: así vale para cualquier altura de tarjeta.
 */
export declare function edgeGeometry(from: Point, to: Point, direction: FlowDirection, returned: boolean, clusterHeight?: number, compact?: boolean): {
    d: string;
    arrow: string;
};
export declare function makeScene<Branch extends FlowBranch>(branches: readonly Branch[], direction: FlowDirection, arrangement?: FlowArrangement, compact?: boolean, options?: SceneOptions): Layout<Branch>;
export type FlowScene<Branch extends FlowBranch = FlowBranch> = Layout<Branch>;
export type Camera = Point & {
    scale: number;
};
export type FlowLayouts = {
    expanded: FlowScene;
    compact: FlowScene;
    overview?: FlowScene;
    /** Lienzo estrecho: se ajusta a lo ancho y no usa las fichas compactas. */
    narrow?: boolean;
};
export declare function fitCamera(scene: {
    width: number;
    height: number;
}, viewport: {
    width: number;
    height: number;
}, maxScale?: number): Camera;
/** Ancho del plano con el que `level` sigue siendo legible en un lienzo estrecho. */
export declare function narrowWidth(width: number, level: "expanded" | "overview"): number;
/** Centra lo que cabe y, de lo que no cabe, no deja pasar de los bordes. `margin` amplía el recorrido por abajo. */
export declare function settleCamera(camera: Camera, scene: {
    width: number;
    height: number;
}, viewport: {
    width: number;
    height: number;
}, margin?: number): Camera;
export declare function fitFlowCamera(layouts: FlowLayouts, viewport: {
    width: number;
    height: number;
}): Camera;
export declare function laneCamera(scene: {
    width: number;
    height: number;
}, viewport: {
    width: number;
    height: number;
}): Camera;
export declare function zoomCamera(camera: Camera, point: Point, factor: number): Camera;
export declare function zoomFlowCamera(camera: Camera, point: Point, factor: number, layouts: FlowLayouts, direction: FlowDirection, time: number | null): Camera;
export declare function overlaps(a: Box, b: Box): boolean;
export {};
