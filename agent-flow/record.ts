import { nodeKey } from "./keys.js";
import type { FlowStrings } from "./strings.js";
import { strings } from "./strings.js";
import type { FlowActor, FlowDocument, FlowDocumentBranch, FlowDocumentTask, FlowEvent, FlowRelation, FlowTone } from "./types.js";

export type Segment = { tone: FlowTone; from: number; to: number };
/** Un agente de la sesión en orden de lectura: cada rama y, debajo, lo que delegó. */
export type Row = {
  key: string;
  branch: FlowDocumentBranch;
  task?: FlowDocumentTask;
  depth: number;
  start: number;
  /** Fin real, o el de la grabación si seguía abierto. */
  end: number;
  open: boolean;
  segments: Segment[];
};
export type Session = { start: number; end: number; rows: Row[]; moments: number[]; timed: boolean };

const instant = (event: { at: number }, time: number | null) => time === null || event.at <= time;

function lastTone(events: readonly FlowEvent[]): FlowEvent | undefined {
  for (let index = events.length - 1; index >= 0; index--) if (events[index].tone) return events[index];
  return undefined;
}

/** El estado de un agente en un momento, a partir de sus hechos grabados o, si no los hay, de su descripción fija. */
export function actorAt(branch: FlowDocumentBranch, task: FlowDocumentTask | undefined, time: number | null, t: FlowStrings = strings()): FlowActor {
  const source = task ?? branch;
  const until = task ? task.returnedAt : branch.end;
  const over = until !== undefined && (time === null || until <= time);
  const base: FlowActor = source.actor ?? { name: task?.id ?? branch.run.tabTitle, label: t.recorded, tone: "idle" };
  const events = source.events;
  if (!events?.length) {
    if (time === null) return base;
    /* Sin hechos, el estado final solo vale desde que terminó. */
    const early = until !== undefined && !over && (base.tone === "complete" || base.tone === "error");
    return {
      ...base, ...(early ? { tone: "active", label: t.tones.active } : {}),
      activity: base.activity && instant(base.activity, time) ? base.activity : undefined,
      speech: base.speech && instant(base.speech, time) ? base.speech : undefined,
      tools: base.tools?.filter((event) => instant(event, time)),
      usage: early ? undefined : base.usage,
    };
  }
  const past = events.filter((event) => instant(event, time));
  const identified = (event: FlowEvent) => ({ ...event, id: event.id ?? `${event.kind}:${event.at}:${event.label}` });
  const state = lastTone(past);
  let tone: FlowTone = state?.tone ?? "active";
  let label = state?.kind === "state" || state?.kind === "attention" || state?.kind === "return" ? state.label : t.tones[tone];
  if (over && tone !== "error" && tone !== "complete") {
    tone = "complete";
    label = task ? t.returned : t.tones.complete;
  }
  const reversed = [...past].reverse();
  const speech = reversed.find((event) => event.kind === "message" && event.text);
  const usage = reversed.find((event) => event.usage)?.usage ?? (time === null || over ? base.usage : undefined);
  const latest = reversed[0];
  return {
    ...base, tone, label, usage,
    activity: latest && identified(latest),
    speech: speech && identified(speech),
    tools: reversed.filter(({ kind }) => kind === "tool").slice(0, 2).map(identified),
    signals: past.slice(-12).map((event) => ({ id: identified(event).id, tone: event.kind })),
    waitingFor: tone === "waiting" ? state?.text ?? base.waitingFor : undefined,
    error: tone === "error" ? state?.text ?? base.error : undefined,
  };
}

function segmentsOf(source: FlowDocumentBranch | FlowDocumentTask, start: number, end: number): Segment[] {
  const segments: Segment[] = [];
  let tone: FlowTone = source.events?.some((event) => event.tone) ? "active"
    : source.actor?.tone === "waiting" || source.actor?.tone === "idle" ? source.actor.tone : "active";
  let from = start;
  for (const event of source.events ?? []) {
    if (!event.tone || event.tone === tone) continue;
    if (event.at > from) segments.push({ tone, from, to: Math.min(event.at, end) });
    tone = event.tone;
    from = Math.max(from, event.at);
  }
  if (end > from) segments.push({ tone, from, to: end });
  return segments;
}

/** Ordena la sesión para leerla en el tiempo: filas, límites y los instantes en los que cambia algo. */
export function readSession({ agentFlow: { branches, relations = [] } }: FlowDocument): Session {
  const moments = new Set<number>();
  const add = (...values: (number | undefined)[]) => values.forEach((value) => { if (value !== undefined) moments.add(value); });
  for (const branch of branches) {
    add(branch.start, branch.end, branch.actor?.speech?.at, branch.actor?.activity?.at);
    branch.events?.forEach(({ at }) => add(at));
    for (const task of branch.tasks) {
      add(task.at, task.returnedAt, task.actor?.speech?.at, task.actor?.activity?.at);
      task.events?.forEach(({ at }) => add(at));
    }
  }
  relations.forEach(({ at }) => add(at));
  const sorted = [...moments].sort((a, b) => a - b);
  const start = sorted[0] ?? 0;
  const end = sorted[sorted.length - 1] ?? 0;
  const rows: Row[] = [];
  for (const branch of branches) {
    const row = (depth: number, from: number, to: number | undefined, task?: FlowDocumentTask) => rows.push({
      key: nodeKey(branch.run.key, task?.id), branch, task, depth, start: from, end: to ?? end, open: to === undefined,
      segments: segmentsOf(task ?? branch, from, to ?? end),
    });
    row(0, branch.start, branch.end);
    const nest = (parent: string | undefined, depth: number) => {
      for (const task of branch.tasks) {
        if (task.parentId !== parent) continue;
        row(depth, task.at, task.returnedAt, task);
        nest(task.id, depth + 1);
      }
    };
    nest(undefined, 1);
  }
  return { start, end, rows, moments: sorted, timed: end - start >= 1000 };
}

/**
 * Camino crítico: desde el final hacia atrás, lo último que se estuvo esperando. En cada agente, eso es el encargo que
 * volvió más tarde o el relevo que otra rama le pasó; lo que queda entre medias es trabajo propio.
 */
export function criticalPath(session: Session, relations: readonly FlowRelation[] = []): Map<string, Segment[]> {
  const path = new Map<string, Segment[]>();
  const mark = (key: string, from: number, to: number) => {
    if (to > from) path.set(key, [{ tone: "active", from, to }, ...path.get(key) ?? []]);
  };
  const roots = session.rows.filter(({ task, branch }) => !task && branch.run.marker !== "coordinator");
  const coordinator = session.rows.find(({ branch }) => branch.run.marker === "coordinator");
  const children = (row?: Row) => !row || row === coordinator ? roots
    : session.rows.filter(({ branch, task }) => branch === row.branch && task && task.parentId === row.task?.id && !task.process);
  const used = new Set<string>();
  /* Devuelve el instante en que empezó la cadena que lleva hasta `until`. */
  const walk = (row: Row | undefined, until: number): number => {
    const from = row?.start ?? session.start;
    const handoffs = row && !row.task && row !== coordinator
      ? relations.filter(({ kind, coordinator: started, to }) => kind === "relay" && !started && to === row.key) : [];
    let cursor = until;
    while (cursor > from) {
      const child = children(row).filter(({ start, end }) => end <= cursor && end > from && start < cursor).sort((a, b) => b.end - a.end)[0];
      const handoff = handoffs.filter(({ key, at }) => at !== undefined && at <= cursor && at > from && !used.has(key))
        .sort((a, b) => (b.at ?? 0) - (a.at ?? 0))[0];
      const source = handoff && roots.find(({ key }) => key === handoff.from);
      if (source && handoff.at !== undefined && handoff.at >= (child?.end ?? -Infinity) && source.start < handoff.at) {
        used.add(handoff.key);
        if (row) mark(row.key, handoff.at, cursor);
        return walk(source, handoff.at);
      }
      if (!child) break;
      if (row) mark(row.key, child.end, cursor);
      cursor = Math.min(child.start, walk(child, child.end));
    }
    if (row) mark(row.key, from, cursor);
    return Math.min(from, cursor);
  };
  walk(coordinator, coordinator?.end ?? session.end);
  return path;
}

export type Totals = { tones: Record<FlowTone, number>; tokens: number; cost?: number; agents: number };

export function totalsAt(session: Session, time: number | null, actor: (row: Row) => FlowActor): Totals {
  const tones: Totals["tones"] = { error: 0, waiting: 0, active: 0, complete: 0, idle: 0 };
  let tokens = 0;
  let cost: number | undefined;
  let agents = 0;
  for (const row of session.rows) {
    if (time !== null && row.start > time) continue;
    const { tone, usage } = actor(row);
    tokens += usage?.tokens ?? 0;
    if (usage?.cost !== undefined) cost = (cost ?? 0) + usage.cost;
    /* El coordinador y las shells no son agentes que atender: su consumo cuenta, su estado no. */
    if (!row.task && row.branch.run.marker) continue;
    tones[tone]++;
    agents++;
  }
  return { tones, tokens, cost, agents };
}
