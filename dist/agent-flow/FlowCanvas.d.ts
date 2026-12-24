import { type FlowArrangement } from "./layout.js";
import type { FlowActor, FlowBranch, FlowDirection, FlowLang, FlowNodeStatus, FlowRelation, FlowSelection, FlowTone } from "./types.js";
export { accentStyle } from "./cards.js";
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
    focusRequest: {
        key: string;
        tick: number;
    } | null;
    fitRequest: string;
    empty?: {
        title: string;
        description?: string;
    };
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
export declare function FlowCanvas<Branch extends FlowBranch>({ branches, getActor, getColor, direction, arrangement, time, target, pinnedRun, relations, activeRelation, nodeStatus, focusRequest, fitRequest, empty, onSelect, onVisible, onRelation, lang, now, trail, tones, critical, collapsed, onCollapse, lean, insetRight, insetBottom, }: CanvasProps<Branch>): import("react").JSX.Element;
