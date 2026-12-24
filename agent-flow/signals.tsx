import type { ReactNode } from "react";
import type { FlowActor, FlowTone } from "./types.js";

export function contextPercent({ input, window }: { input: number; window: number }) {
  return Math.round(Math.max(0, Math.min(1, input / window)) * 100);
}

/* Trazos propios en una caja de 16: un solo grosor y ninguna dependencia de iconos. */
const ICONS = {
  flow: "M8 2.2v3.1M8 5.3H3.8v2.4M8 5.3h4.2v2.4M2 7.9h3.6v3.4H2zM10.4 7.9H14v3.4h-3.6zM6.4 1.6h3.2",
  agent: "M8 1.6l1.5 4.9L14.4 8l-4.9 1.5L8 14.4 6.5 9.5 1.6 8l4.9-1.5z",
  terminal: "M2 3.2h12v9.6H2zM4.6 6.2L6.6 8l-2 1.8M8.4 10h3",
  monitor: "M8 8l3.4-3.4M12.9 5.2a5.6 5.6 0 1 1-2.1-2.1M10.6 7.2a2.7 2.7 0 1 1-1.8-1.8",
  loop: "M3 7.2a5 5 0 0 1 8.8-2.4L13.4 6M13.4 2.8V6h-3.2M13 8.8a5 5 0 0 1-8.8 2.4L2.6 10M2.6 13.2V10h3.2",
  file: "M4 1.9h5.2L12.4 5v9.1H4zM9 2v3.2h3.3",
  edit: "M2.6 13.4l.7-3L10.7 3l2.3 2.3-7.4 7.4zM9.2 4.5l2.3 2.3",
  search: "M7 11.6A4.6 4.6 0 1 0 7 2.4a4.6 4.6 0 0 0 0 9.2zM10.4 10.4l3.2 3.2",
  tool: "M9.6 5.2a3 3 0 0 1 3.9-3.4l-1.9 1.9.7 1.6 1.7.5 1.8-1.8a3 3 0 0 1-4 3.6l-5.4 5.5a1.5 1.5 0 0 1-2.2-2.2z",
  message: "M2.2 3h11.6v8H7l-3.2 2.6V11H2.2z",
  relay: "M2 5h9.4M8.8 2.4L11.6 5 8.8 7.6M14 11H4.6M7.2 8.4L4.4 11l2.8 2.6",
  map: "M1.8 4l4-1.8 4.4 1.8 4-1.8v9.8l-4 1.8-4.4-1.8-4 1.8zM5.8 2.4v9.4M10.2 4.2v9.4",
  timeline: "M2 3.4h6.4M5 8h7.4M8.6 12.6H14",
  down: "M4 6.2L8 10l4-3.8", up: "M4 9.8L8 6l4 3.8", right: "M6.2 4L10 8l-3.8 4",
  close: "M4 4l8 8M12 4l-8 8", pin: "M5.4 2h5.2l-.8 4 2 2.4H4.2l2-2.4zM8 8.4V14",
  clock: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM8 4.8V8l2.2 1.6",
  play: "M4.8 2.8l8 5.2-8 5.2z", pause: "M5 3v10M11 3v10", end: "M3.4 3l6.6 5-6.6 5zM12.4 3v10",
  fold: "M3 6l5-3.6L13 6M3 10l5 3.6 5-3.6", critical: "M1.8 11.6h3l2-7.2 2.8 9 1.8-5h2.8",
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg className="flow-icon" viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor"
      strokeWidth={size > 18 ? 1.25 : 1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>
  );
}

/* Cada estado tiene silueta propia: anillo, cuadrado con barras, triángulo, círculo lleno y círculo hueco. */
const STATE: Record<FlowTone, ReactNode> = {
  active: <><circle className="flow-state-ring" cx="8" cy="8" r="6" pathLength="100" strokeDasharray="68 32" /><circle cx="8" cy="8" r="2.4" fill="currentColor" stroke="none" /></>,
  waiting: <><rect x="1.8" y="1.8" width="12.4" height="12.4" rx="3.4" fill="currentColor" stroke="none" /><path className="flow-state-cut" d="M6.1 5.4v5.2M9.9 5.4v5.2" /></>,
  error: <><path d="M8 1.9l6.5 11.6h-13z" fill="currentColor" /><path className="flow-state-cut" d="M8 6v3.4M8 11.5v.1" /></>,
  complete: <><circle cx="8" cy="8" r="6.8" fill="currentColor" stroke="none" /><path className="flow-state-cut" d="M5 8.3l2.1 2.1 4-4.4" /></>,
  idle: <><circle cx="8" cy="8" r="5.8" strokeDasharray="2.6 2.6" /><path d="M5.8 8h4.4" /></>,
};

export function StateMark({ tone, size = 16 }: { tone: FlowTone; size?: number }) {
  return (
    <svg className="flow-state-mark" data-tone={tone} viewBox="0 0 16 16" width={size} height={size} fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{STATE[tone]}</svg>
  );
}

export function toolIcon(name: string): [IconName, string] {
  const key = name.toLowerCase();
  if (/(edit|write|patch|replace|create)/.test(key)) return ["edit", "write"];
  if (/(search|grep|glob|find|fetch)/.test(key)) return ["search", "search"];
  if (/(bash|shell|command|run|test|terminal|exec)/.test(key)) return ["terminal", "run"];
  if (/(read|view|list|open)/.test(key)) return ["file", "read"];
  return ["tool", "other"];
}

export function ToolMark({ name }: { name: string }) {
  const [icon, tone] = toolIcon(name);
  return <span className="flow-tool-mark" data-tool={tone} aria-hidden="true"><Icon name={icon} size={13} /></span>;
}

export function ContextMeter({ usage, title }: { usage: NonNullable<FlowActor["usage"]>; title: string }) {
  if (!usage.context) return null;
  const percent = contextPercent(usage.context);
  return (
    <span className="flow-node-context" title={title} data-level={percent >= 90 ? "high" : percent >= 75 ? "warm" : "ok"}>
      <i><b style={{ transform: `scaleX(${percent / 100})` }} /></i>{percent}%
    </span>
  );
}
