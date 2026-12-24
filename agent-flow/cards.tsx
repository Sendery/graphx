import { type CSSProperties, memo, useEffect, useMemo, useReducer } from "react";
import { type Box, edgeGeometry, type FlowLevel, type FlowScene, type Point } from "./layout.js";
import { nodeKey } from "./keys.js";
import { type Mark, Name, siblingMarks, twoLines } from "./names.js";
import { ContextMeter, Icon, type IconName, StateMark, ToolMark } from "./signals.js";
import { type FlowStrings, formatCost, formatCount, formatDuration } from "./strings.js";
import type { FlowActor, FlowBranch, FlowDirection, FlowNodeStatus, FlowSelection, FlowTask, FlowTone } from "./types.js";

export function accentStyle(color?: string): CSSProperties {
  return { "--flow-accent": color ?? "var(--flow-default)" } as CSSProperties;
}

export function recent(event: number | undefined, time: number | null, trail: number) {
  if (event === undefined) return false;
  return time === null ? Math.abs(Date.now() - event) < 6000 : event === time || (event <= time && time - event < trail);
}

/* Un solo temporizador para todos los relojes a la vista. */
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
const EPOCH = 1e11;

function Elapsed({ from, to, now }: { from: number; to?: number; now?: number }) {
  const [, tick] = useReducer((count: number) => count + 1, 0);
  const live = to === undefined && now === undefined && from > EPOCH;
  useEffect(() => {
    if (!live) return;
    listeners.add(tick);
    timer ??= setInterval(() => listeners.forEach((listener) => listener()), 1000);
    return () => {
      listeners.delete(tick);
      if (listeners.size || timer === undefined) return;
      clearInterval(timer);
      timer = undefined;
    };
  }, [live]);
  const end = to ?? now ?? (live ? Date.now() : undefined);
  /* Los documentos con tiempos simbólicos (0, 10, 20…) no tienen una duración que enseñar. */
  if (end === undefined || end - from < 1000) return null;
  return <time className="flow-node-time">{formatDuration(end - from)}</time>;
}

const PROCESS: Record<NonNullable<FlowTask["process"]>["kind"], IconName> = { monitor: "monitor", loop: "loop", background: "terminal" };
const activityTime = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });
const basename = (file: string) => file.split(/[\\/]/).pop();

export type CardContext = {
  t: FlowStrings;
  time: number | null;
  now?: number;
  trail: number;
  level: FlowLevel;
  detailed: boolean;
  lean: boolean;
  tones?: ReadonlySet<FlowTone>;
  critical?: ReadonlySet<string>;
  onSelect: (selection: FlowSelection) => void;
  onCollapse?: (run: string) => void;
};

function ActorCard({ at, branch, task, mark, actor, status, selection, context }: {
  at: Point; branch: FlowBranch; task?: FlowTask; mark?: Mark; actor: FlowActor; status?: FlowNodeStatus; selection: FlowSelection | null; context: CardContext;
}) {
  const { t, time, now, trail, level, tones, critical, onSelect } = context;
  const { run } = branch;
  const { name, usage } = actor;
  const process = task?.process;
  const isMarker = !task && !!run.marker;
  const current = !!selection && selection.task === task?.id;
  const select = (event?: { id: string }) =>
    onSelect({ run: run.key, ...(task ? { task: task.id } : {}), ...(event ? { event: event.id } : {}) });
  const { pending, notice } = status ?? {};
  const tone: FlowTone = pending ? "waiting" : status?.working ? "active" : actor.tone;
  const stateLabel = pending ?? (status?.working ? t.tones.active : isMarker
    ? actor.markerLabel ?? (run.marker === "shell" ? t.shell : t.backgroundTasks) : actor.label);
  const from = task?.at ?? branch.start;
  const until = task ? task.returnedAt : branch.end;
  const finished = until !== undefined && (time === null || until <= time);
  const running = !finished && (tone === "active" || tone === "waiting");
  const flash = notice && recent(notice.at, time, trail);
  const compact = level !== "expanded";
  const caption = twoLines(name, 12);
  const { attempt, ordinal } = mark ?? {};
  const icon: IconName = process ? PROCESS[process.kind] : isMarker ? (run.marker === "shell" ? "terminal" : "flow") : "agent";

  const trouble = tone === "error" ? actor.error : tone === "waiting" ? actor.waitingFor : undefined;
  const { speech, activity } = actor;
  const activityText = activity?.text ?? (activity?.file ? `${activity.label} ${basename(activity.file)}` : activity?.label);
  const startedAt = actor.processActivityAt ?? (from > EPOCH ? from : undefined);
  return (
    <div className="flow-actor" data-node={nodeKey(run.key, task?.id)} data-tone={tone} data-compact={compact} data-lean={context.lean}
      data-kind={process ? "process" : isMarker ? run.marker : task ? "subagent" : "agent"} data-notice={notice?.tone}
      data-current={current} data-dim={!!tones && !tones.has(tone)} data-critical={critical?.has(nodeKey(run.key, task?.id))}
      style={{ left: at.x, top: at.y }}>
      <button type="button" className="flow-node" aria-pressed={current} onClick={() => select()}
        aria-label={[name, attempt ? `${t.attempt} ${attempt}` : ordinal ? `#${ordinal}` : "", stateLabel, trouble, run.tabTitle, notice && !notice.read ? notice.label : ""].filter(Boolean).join(", ")}>
        <span className="flow-glyph">{(!process && !isMarker && actor.glyph) || <Icon name={icon} size={compact ? 26 : 19} />}
          <span className="flow-node-status"><StateMark tone={tone} size={compact ? 24 : 17} /></span>
        </span>
        <span className="flow-node-head">
          <span className="flow-node-caption" title={name} data-cut={compact && caption.cut}>{compact ? caption.text : <Name text={name} />}</span>
          <span className="flow-node-state" data-room={compact && name.length <= 12}>{stateLabel}</span>
        </span>
        {!compact || attempt || ordinal ? <span className="flow-node-aside">
          {!compact && (finished || running) ? <Elapsed from={from} to={finished ? until : undefined} now={time ?? now} /> : null}
          {attempt ? <span className="flow-node-attempt" title={`${t.attempt} ${attempt}`}><Icon name="loop" size={compact ? 16 : 11} />{attempt}</span>
            : ordinal ? <span className="flow-node-attempt" data-ordinal="true">#{ordinal}</span> : null}
        </span> : null}
        {notice && !notice.read ? <span className="flow-notice-mark" aria-hidden="true" title={notice.label} /> : null}
      </button>
      {flash ? <i key={notice.id} className="flow-notice-wave" aria-hidden="true" /> : null}
      {!compact && !isMarker ? <>
        <div className="flow-node-events">
          {trouble ? (
            <div className="flow-activity-label" data-trouble={tone}><span>{tone === "error" ? t.failed : t.waitingFor}</span><strong title={trouble}>{trouble}</strong></div>
          ) : process ? (
            <div className="flow-activity-label flow-process-label">
              <span>{t[process.kind]}</span><strong>{process.cadence ?? activityText ?? stateLabel}</strong>
              {startedAt !== undefined ? <small>{actor.processActivityAt !== undefined ? t.lastActivity : t.started} {activityTime.format(startedAt)}</small> : null}
            </div>
          ) : speech?.text ? (
            <button type="button" className="flow-speech" key={speech.id} tabIndex={current ? 0 : -1}
              data-new={recent(speech.at, time, trail)} data-current={current && selection?.event === speech.id}
              title={speech.text} aria-label={`${speech.label}: ${speech.text}`} onClick={() => select(speech)}>
              <strong>{speech.text}</strong>
            </button>
          ) : activityText && activityText !== stateLabel ? <div className="flow-activity-label"><strong>{activityText}</strong></div>
            : <div className="flow-activity-label" data-quiet="true"><strong>{task ? t.subagent : actor.agentLabel ?? run.paneLabel ?? t.self}</strong></div>}
        </div>
        {actor.tools?.length && !trouble ? (
          <div className="flow-tool-links">
            {actor.tools.slice(0, 2).map((event) => (
              <button type="button" key={event.id} tabIndex={current ? 0 : -1} data-new={recent(event.at, time, trail)}
                data-current={current && selection?.event === event.id}
                title={[event.label, event.file ?? event.text].filter(Boolean).join(" · ")} onClick={() => select(event)}>
                <ToolMark name={event.label} />
                <span className="flow-tool-path">{event.file ? basename(event.file) : event.text ?? event.label}</span>
              </button>
            ))}
          </div>
        ) : null}
        {usage ? (
          <div className="flow-node-foot">
            <ContextMeter usage={usage} title={usage.context ? t.contextTitle(usage.context.input.toLocaleString(), usage.context.window.toLocaleString()) : ""} />
            <span className="flow-node-usage"><b>{formatCount(usage.tokens)}</b> {t.tokens}</span>
            {usage.cost !== undefined ? <span className="flow-node-cost" title={t.cost}>{formatCost(usage.cost)}</span> : null}
          </div>
        ) : null}
      </> : null}
    </div>
  );
}

const ORDER: readonly FlowTone[] = ["error", "waiting", "active", "complete", "idle"];

function ToneCounts({ tones, t }: { tones: readonly FlowTone[]; t: FlowStrings }) {
  return <span className="flow-cluster-counts">{ORDER.map((tone) => {
    const count = tones.filter((entry) => entry === tone).length;
    return count ? <span key={tone} data-tone={tone} title={`${count} · ${t.tones[tone]}`}><StateMark tone={tone} size={13} />{count}</span> : null;
  })}</span>;
}

/** De lejos, cada rama es una sola tarjeta: estado, título, un símbolo por tarea y su consumo total. */
function BranchSummary({ branch, actors, tasks, tone, stateLabel, current, context }: {
  branch: FlowBranch; actors: readonly FlowActor[]; tasks: readonly { task: FlowTask; tone: FlowTone }[];
  tone: FlowTone; stateLabel: string; current: boolean; context: CardContext;
}) {
  const { t, time, now, onSelect } = context;
  const tokens = actors.reduce((sum, { usage }) => sum + (usage?.tokens ?? 0), 0);
  const costs = actors.flatMap(({ usage }) => usage?.cost === undefined ? [] : [usage.cost]);
  const finished = branch.end !== undefined && (time === null || branch.end <= time);
  const { usage } = actors[0];
  const title = twoLines(branch.run.tabTitle, 17);
  const marked = context.critical && [undefined, ...branch.tasks].some((task) => context.critical?.has(nodeKey(branch.run.key, task?.id)));
  return (
    <div className="flow-summary" data-node={branch.run.key} data-tone={tone} data-critical={marked}>
      <button type="button" className="flow-node" aria-pressed={current} onClick={() => onSelect({ run: branch.run.key })}
        aria-label={[branch.run.tabTitle, stateLabel, tasks.length ? `${tasks.length} ${tasks.length === 1 ? t.task : t.tasks}` : ""].filter(Boolean).join(", ")}>
        <span className="flow-summary-title"><StateMark tone={tone} size={58} /><strong title={branch.run.tabTitle} data-cut={title.cut}>{title.text}</strong></span>
        <span className="flow-summary-state">{stateLabel}</span>
        <span className="flow-summary-tasks">{tasks.slice(0, 11).map(({ task, tone: state }) => <StateMark key={task.id} tone={state} size={38} />)}
          {tasks.length > 11 ? <b>+{tasks.length - 11}</b> : null}</span>
        <span className="flow-summary-foot">
          {finished || tone === "active" || tone === "waiting" ? <Elapsed from={branch.start} to={finished ? branch.end : undefined} now={time ?? now} /> : null}
          {tokens ? <span>{formatCount(tokens)}</span> : null}
          {costs.length ? <b>{formatCost(costs.reduce((sum, cost) => sum + cost, 0))}</b> : null}
        </span>
        {usage?.context ? <ContextMeter usage={usage} title="" /> : null}
      </button>
    </div>
  );
}

type Cluster<Branch extends FlowBranch> = FlowScene<Branch>["clusters"][number];

export type ClusterProps<Branch extends FlowBranch = FlowBranch> = {
  cluster: Cluster<Branch>;
  getActor: (branch: Branch, task: Branch["tasks"][number] | undefined, time: number | null) => FlowActor;
  direction: FlowDirection;
  color?: string;
  context: CardContext;
  selection: FlowSelection | null;
  status?: FlowNodeStatus;
  linked: boolean;
  pinned: boolean;
  folded?: number;
  /** Índices de las tarjetas que caen fuera de la vista. */
  culled: string;
};

function ClusterContents<Branch extends FlowBranch>({
  cluster, getActor, direction, color, context, selection, status, linked, pinned, folded, culled,
}: ClusterProps<Branch>) {
  const { branch, box, nodes } = cluster;
  const { run } = branch;
  const { t, time, trail, level, tones, critical, onCollapse } = context;
  const overview = level === "overview";
  const compact = level === "compact";
  const actors = useMemo(() => {
    const tasks: readonly Branch["tasks"][number][] = branch.tasks;
    return [getActor(branch, undefined, time), ...tasks.map((task) => getActor(branch, task, time))];
  }, [branch, getActor, time]);
  const marks = useMemo(() => siblingMarks(branch.tasks, (_, at) => actors[at + 1].name), [branch, actors]);
  const index = useMemo(() => new Map<string | undefined, number>([[undefined, 0], ...branch.tasks.map((task, at): [string, number] => [task.id, at + 1])]), [branch]);
  const started = (task?: FlowTask) => !task || time === null || task.at <= time;
  const rootTone: FlowTone = status?.pending ? "waiting" : status?.working ? "active" : actors[0].tone;
  const states = branch.tasks.flatMap((task, at) => started(task) ? [{ task, tone: actors[at + 1].tone }] : []);
  const all = run.marker ? states.map(({ tone }) => tone) : [rootTone, ...states.map(({ tone }) => tone)];
  const operating = !!status?.working || rootTone === "active" || states.some(({ task, tone }) =>
    tone === "active" || (time === null && task.returnedAt === undefined && (task.running || task.process?.state === "running")));
  const show = nodes.map((node, at) => ({ ...node, at: node.at, slot: at })).filter(({ task }) => started(task));
  const hidden = culled ? new Set(culled.split(",").map(Number)) : undefined;
  const dim = !!tones && !all.some((tone) => tones.has(tone));
  return (
    <section className="flow-cluster" data-active={!!run.active && time === null} data-operating={operating} data-dim={dim}
      data-selected={!!selection} data-pinned={pinned} data-linked={linked} data-marker={run.marker} data-tone={rootTone}
      style={{ ...accentStyle(color), left: box.x, top: box.y, width: box.width, height: box.height }} aria-label={run.tabTitle}>
      {overview ? <BranchSummary branch={branch} actors={actors} tasks={states} tone={rootTone} current={!!selection} context={context}
        stateLabel={status?.pending ?? (status?.working ? t.tones.active : actors[0].label)} /> : <>
        <header className="flow-cluster-tag"><span /><strong title={run.tabTitle}><Name text={run.tabTitle} />{run.paneLabel ? <small> · {run.paneLabel}</small> : null}</strong>
          {pinned ? <Icon name="pin" size={13} /> : null}
          {all.length > 1 ? <ToneCounts tones={all} t={t} /> : null}
          {onCollapse && (folded || branch.tasks.length) ? (
            <button type="button" className="flow-cluster-fold" aria-expanded={!folded} onClick={() => onCollapse(run.key)}
              aria-label={`${folded ? t.unfold : t.fold} ${run.tabTitle}`} title={folded ? t.unfold : t.fold}>
              {folded ? `+${folded}` : <Icon name="fold" size={13} />}
            </button>
          ) : null}
        </header>
        {show.length > 1 ? (
          <svg className="flow-connections" width={box.width} height={box.height} aria-hidden="true">
            {show.map(({ task, parent, at }) => {
              if (!parent || !task) return null;
              const returned = task.returnedAt !== undefined && (time === null || task.returnedAt <= time);
              const { d, arrow } = edgeGeometry(parent, at, direction, returned, box.height, compact);
              const state = actors[index.get(task.id) ?? 0].tone;
              const marked = critical?.has(nodeKey(run.key, task.id));
              return (
                <g key={task.id} data-returned={returned} data-tone={state} data-critical={marked}
                  data-current={selection?.task === task.id} data-dim={!!tones && !tones.has(state)}>
                  <path d={d} className="flow-edge" data-returned={returned} />
                  <path d={arrow} className="flow-edge-arrow" data-returned={returned} />
                  {!compact && recent(returned ? task.returnedAt : task.at, time, trail)
                    ? <path key={`${task.id}:${returned}`} d={d} pathLength="1" className="flow-transit" data-returned={returned} /> : null}
                </g>
              );
            })}
          </svg>
        ) : null}
        {show.map(({ task, at, slot }) => hidden?.has(slot) ? null : (
          <ActorCard key={task?.id ?? "root"} at={at} branch={branch} task={task} mark={marks[(index.get(task?.id) ?? 0) - 1]} actor={actors[index.get(task?.id) ?? 0]}
            status={task ? undefined : status} selection={selection} context={context} />
        ))}
      </>}
    </section>
  );
}

export const ClusterView = memo(ClusterContents) as typeof ClusterContents;

export function CoordinatorRail({ branch, box, actor, selected, linked, anchor, direction, context }: {
  branch: FlowBranch; box: Box; actor: FlowActor; selected: boolean; linked: boolean; anchor: number; direction: FlowDirection; context: CardContext;
}) {
  const { t, level, onSelect } = context;
  const { run } = branch;
  /* Un anfitrión puede no describir al coordinador: sin actividad ni consumo solo se enseña su nombre. */
  const known = !!(actor.speech || actor.usage || (actor.activity && actor.tone !== "idle"));
  const wide = direction === "down" && level === "expanded" && box.width >= 560;
  return (
    <section className="flow-coordinator" data-marker="coordinator" data-linked={linked} data-level={level} aria-label={run.tabTitle}
      style={{ left: box.x, top: box.y, width: box.width, height: box.height }}>
      <button type="button" data-node={run.key} aria-pressed={selected} onClick={() => onSelect({ run: run.key })}
        style={direction === "down" ? { left: anchor } : { top: anchor }}>
        <span className="flow-coordinator-mark"><Icon name="flow" size={level === "overview" ? 62 : level === "compact" ? 34 : 22} />
          {known ? <span className="flow-node-status" data-tone={actor.tone}><StateMark tone={actor.tone} size={level === "overview" ? 46 : 17} /></span> : null}</span>
        <span className="flow-coordinator-name"><strong>{run.tabTitle}</strong>
          <small>{known ? actor.label : run.tabTitle === t.coordinator ? run.paneLabel : t.coordinator}</small></span>
        {wide && actor.speech?.text ? <span className="flow-coordinator-speech">{actor.speech.text}</span> : null}
        {wide && actor.usage ? <span className="flow-coordinator-usage">
          <ContextMeter usage={actor.usage} title="" />{actor.usage.cost !== undefined ? <span>{formatCost(actor.usage.cost)}</span> : null}</span> : null}
      </button>
    </section>
  );
}
