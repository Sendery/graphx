import type { ReactNode } from "react";
export type FlowDirection = "down" | "right";
export type FlowSelection = {
    run: string;
    task?: string;
    event?: string;
};
export type SignalTone = "message" | "tool" | "branch" | "return" | "attention" | "state";
export type FlowTone = "active" | "waiting" | "complete" | "error" | "idle";
export type FlowLang = "en" | "es";
export type FlowTask = {
    id: string;
    at: number;
    parentId?: string;
    returnedAt?: number;
    running?: boolean;
    /** Número de intento cuando la tarea repite otra que falló: 2, 3… */
    attempt?: number;
    process?: {
        kind: "monitor" | "loop" | "background";
        state?: "running" | "listening" | "scheduled" | "paused";
        cadence?: string;
    };
};
export type FlowBranch = {
    run: {
        key: string;
        tabTitle: string;
        paneLabel?: string;
        color?: string;
        marker?: "coordinator" | "shell" | "background";
        active?: boolean;
    };
    start: number;
    /** Fin de la rama. Sin él, la rama sigue abierta. */
    end?: number;
    tasks: readonly FlowTask[];
};
export type FlowRelation = {
    key: string;
    from: string;
    to: string;
    kind: "relay" | "file";
    label: string;
    description?: string;
    coordinator?: boolean;
    /** Momento en que ocurre. Con un cursor de tiempo anterior, no se dibuja. */
    at?: number;
};
export type FlowNodeStatus = {
    pending?: string;
    notice?: {
        id: string;
        at: number;
        tone: string;
        read: boolean;
        label: string;
    };
    working?: boolean;
};
type DisplayEvent = {
    id: string;
    at: number;
    label: string;
    text?: string;
    file?: string | null;
};
export type FlowUsage = {
    tokens: number;
    cost?: number;
    context?: {
        input: number;
        window: number;
    };
};
export type FlowActor = {
    name: string;
    label: string;
    agentLabel?: string;
    markerLabel?: string;
    glyph?: ReactNode;
    tone: FlowTone;
    activity?: DisplayEvent;
    speech?: DisplayEvent;
    tools?: readonly DisplayEvent[];
    signals?: readonly {
        id: string;
        tone: SignalTone;
    }[];
    usage?: FlowUsage;
    processActivityAt?: number;
    model?: string;
    /** Qué espera, cuando `tone` es `waiting`. */
    waitingFor?: string;
    /** Qué falló, cuando `tone` es `error`. */
    error?: string;
};
/** Un hecho grabado de un agente. `tone` cambia su estado desde ese momento; `usage` es acumulado. */
export type FlowEvent = {
    at: number;
    kind: SignalTone;
    label: string;
    id?: string;
    text?: string;
    file?: string | null;
    tone?: FlowTone;
    usage?: FlowUsage;
};
type DocumentActor = Omit<FlowActor, "glyph">;
export type FlowDocumentTask = FlowTask & {
    actor?: DocumentActor;
    events?: readonly FlowEvent[];
};
export type FlowDocumentBranch = Omit<FlowBranch, "tasks"> & {
    actor?: DocumentActor;
    events?: readonly FlowEvent[];
    tasks: readonly FlowDocumentTask[];
};
export type FlowDocument = {
    title?: string;
    theme?: "light" | "dark" | "auto";
    lang?: FlowLang;
    agentFlow: {
        direction?: FlowDirection;
        arrangement?: "fit" | "lanes";
        view?: "map" | "timeline";
        time?: number;
        branches: readonly FlowDocumentBranch[];
        relations?: readonly FlowRelation[];
    };
};
export {};
