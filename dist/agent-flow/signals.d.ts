import type { FlowActor, FlowTone } from "./types.js";
export declare function contextPercent({ input, window }: {
    input: number;
    window: number;
}): number;
declare const ICONS: {
    readonly flow: "M8 2.2v3.1M8 5.3H3.8v2.4M8 5.3h4.2v2.4M2 7.9h3.6v3.4H2zM10.4 7.9H14v3.4h-3.6zM6.4 1.6h3.2";
    readonly agent: "M8 1.6l1.5 4.9L14.4 8l-4.9 1.5L8 14.4 6.5 9.5 1.6 8l4.9-1.5z";
    readonly terminal: "M2 3.2h12v9.6H2zM4.6 6.2L6.6 8l-2 1.8M8.4 10h3";
    readonly monitor: "M8 8l3.4-3.4M12.9 5.2a5.6 5.6 0 1 1-2.1-2.1M10.6 7.2a2.7 2.7 0 1 1-1.8-1.8";
    readonly loop: "M3 7.2a5 5 0 0 1 8.8-2.4L13.4 6M13.4 2.8V6h-3.2M13 8.8a5 5 0 0 1-8.8 2.4L2.6 10M2.6 13.2V10h3.2";
    readonly file: "M4 1.9h5.2L12.4 5v9.1H4zM9 2v3.2h3.3";
    readonly edit: "M2.6 13.4l.7-3L10.7 3l2.3 2.3-7.4 7.4zM9.2 4.5l2.3 2.3";
    readonly search: "M7 11.6A4.6 4.6 0 1 0 7 2.4a4.6 4.6 0 0 0 0 9.2zM10.4 10.4l3.2 3.2";
    readonly tool: "M9.6 5.2a3 3 0 0 1 3.9-3.4l-1.9 1.9.7 1.6 1.7.5 1.8-1.8a3 3 0 0 1-4 3.6l-5.4 5.5a1.5 1.5 0 0 1-2.2-2.2z";
    readonly message: "M2.2 3h11.6v8H7l-3.2 2.6V11H2.2z";
    readonly relay: "M2 5h9.4M8.8 2.4L11.6 5 8.8 7.6M14 11H4.6M7.2 8.4L4.4 11l2.8 2.6";
    readonly map: "M1.8 4l4-1.8 4.4 1.8 4-1.8v9.8l-4 1.8-4.4-1.8-4 1.8zM5.8 2.4v9.4M10.2 4.2v9.4";
    readonly timeline: "M2 3.4h6.4M5 8h7.4M8.6 12.6H14";
    readonly down: "M4 6.2L8 10l4-3.8";
    readonly up: "M4 9.8L8 6l4 3.8";
    readonly right: "M6.2 4L10 8l-3.8 4";
    readonly close: "M4 4l8 8M12 4l-8 8";
    readonly pin: "M5.4 2h5.2l-.8 4 2 2.4H4.2l2-2.4zM8 8.4V14";
    readonly clock: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM8 4.8V8l2.2 1.6";
    readonly play: "M4.8 2.8l8 5.2-8 5.2z";
    readonly pause: "M5 3v10M11 3v10";
    readonly end: "M3.4 3l6.6 5-6.6 5zM12.4 3v10";
    readonly fold: "M3 6l5-3.6L13 6M3 10l5 3.6 5-3.6";
    readonly critical: "M1.8 11.6h3l2-7.2 2.8 9 1.8-5h2.8";
};
export type IconName = keyof typeof ICONS;
export declare function Icon({ name, size }: {
    name: IconName;
    size?: number;
}): import("react").JSX.Element;
export declare function StateMark({ tone, size }: {
    tone: FlowTone;
    size?: number;
}): import("react").JSX.Element;
export declare function toolIcon(name: string): [IconName, string];
export declare function ToolMark({ name }: {
    name: string;
}): import("react").JSX.Element;
export declare function ContextMeter({ usage, title }: {
    usage: NonNullable<FlowActor["usage"]>;
    title: string;
}): import("react").JSX.Element | null;
export {};
