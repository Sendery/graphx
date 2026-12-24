import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { FlowCanvas } from "./FlowCanvas.js";
import { Inspector } from "./Inspector.js";
import { nodeKey } from "./keys.js";
import { actorAt, criticalPath, readSession, type Row, type Session, totalsAt } from "./record.js";
import { Icon, StateMark } from "./signals.js";
import { formatCost, formatCount, formatDuration, strings, type FlowStrings } from "./strings.js";
import type { FlowDocument, FlowDocumentBranch, FlowDocumentTask, FlowRelation, FlowSelection, FlowTone } from "./types.js";
import css from "./viewer.css";
import { Waterfall } from "./Waterfall.js";

const noop = () => {};
const NONE: readonly FlowRelation[] = [];
const TONES: readonly FlowTone[] = ["error", "waiting", "active", "complete", "idle"];
const RATES = [1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1800, 3600];

function toggled<Value>(set: ReadonlySet<Value>, value: Value): ReadonlySet<Value> {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
}

/** Cuántos agentes trabajan a la vez, en 120 muestras: sitúa los momentos de más carga en la barra de tiempo. */
function loadArea({ rows, start, end }: Session) {
  const agents = rows.filter(({ branch, task }) => task ? !task.process : !branch.run.marker);
  const samples = Array.from({ length: 121 }, (_, index) => {
    const at = start + (end - start) * index / 120;
    return agents.filter(({ segments }) => segments.some(({ tone, from, to }) => tone === "active" && from <= at && to > at)).length;
  });
  const peak = Math.max(1, ...samples);
  return { peak, d: `M0 24${samples.map((value, index) => `L${index} ${24 - value / peak * 21}`).join("")}L120 24Z` };
}

function Transport({ session, time, playing, rate, t, onSeek, onPlay, onRate }: {
  session: Session; time: number | null; playing: boolean; rate: number; t: FlowStrings;
  onSeek: (time: number | null) => void; onPlay: () => void; onRate: () => void;
}) {
  const { start, end, rows } = session;
  const at = time ?? end;
  const load = useMemo(() => loadArea(session), [session]);
  const failures = useMemo(() => rows.flatMap(({ branch, task, end: over, open }) => {
    const { events, actor } = task ?? branch;
    return events?.length ? events.filter(({ tone }) => tone === "error").map((event) => event.at) : actor?.tone === "error" && !open ? [over] : [];
  }), [rows]);
  return (
    <footer className="gxf-transport">
      <button type="button" className="gxf-icon gxf-play" onClick={onPlay} aria-label={playing ? t.pause : t.play} title={playing ? t.pause : t.play}>
        <Icon name={playing ? "pause" : "play"} size={17} /></button>
      <button type="button" className="gxf-rate" onClick={onRate} aria-label={`${t.speed}: ${rate}×`} title={t.speed}>{rate}×</button>
      <div className="gxf-scrub" style={{ "--gxf-at": `${(at - start) / (end - start) * 100}%` } as CSSProperties} title={`${load.peak} ${t.concurrency}`}>
        <svg viewBox="0 0 120 24" preserveAspectRatio="none" aria-hidden="true"><path d={load.d} /></svg>
        {failures.map((failure, index) => <i key={index} style={{ left: `${(failure - start) / (end - start) * 100}%` }} />)}
        <input type="range" min={start} max={end} step={Math.max(1, Math.round((end - start) / 500))} value={at} aria-label={t.cursor}
          aria-valuetext={`${formatDuration(at - start)} ${t.total} ${formatDuration(end - start)}`}
          onChange={(event) => { const next = Number(event.target.value); onSeek(next >= end ? null : next); }} />
      </div>
      <output><b>{formatDuration(at - start)}</b> / {formatDuration(end - start)}</output>
      <button type="button" className="gxf-icon" disabled={time === null} onClick={() => onSeek(null)} aria-label={t.end} title={t.end}><Icon name="end" size={15} /></button>
    </footer>
  );
}

function AgentFlowDocument({ source }: { source: FlowDocument }) {
  const { direction = "down", arrangement = "fit", branches, relations = NONE } = source.agentFlow;
  const t = strings(source.lang);
  const session = useMemo(() => readSession(source), [source]);
  const [time, setTime] = useState<number | null>(source.agentFlow.time ?? null);
  const [playing, setPlaying] = useState(false);
  const base = Math.max(1, RATES.findIndex((value) => value >= (session.end - session.start) / 45000));
  const [rateIndex, setRateIndex] = useState(base);
  const rate = RATES[Math.min(RATES.length - 1, rateIndex)];
  const [view, setView] = useState(source.agentFlow.view ?? "map");
  const [target, setTarget] = useState<FlowSelection | null>(null);
  const [relationKey, setRelationKey] = useState<string>();
  const [tones, setTones] = useState<ReadonlySet<FlowTone>>(new Set());
  const [traced, setTraced] = useState(false);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [width, setWidth] = useState(0);
  const [stageHeight, setStageHeight] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const systemDark = typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;

  useEffect(() => {
    if (!root.current) return;
    const measure = () => { setWidth(root.current?.clientWidth ?? 0); setStageHeight(stage.current?.clientHeight ?? 0); };
    const observer = new ResizeObserver(measure);
    observer.observe(root.current);
    if (stage.current) observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = 0;
    const advance = (now: number) => {
      /* Ocho pasos por segundo bastan para leer la sesión y dejan libre el resto del fotograma. */
      if (now - last >= 125) {
        const passed = (now - last) * rate;
        last = now;
        setTime((current) => {
          const next = (current ?? session.start) + passed;
          return next >= session.end ? null : next;
        });
      }
      frame = requestAnimationFrame(advance);
    };
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [playing, rate, session]);

  useEffect(() => { if (time === null) setPlaying(false); }, [time]);

  const getActor = useCallback((branch: FlowDocumentBranch, task: FlowDocumentTask | undefined, at: number | null) => actorAt(branch, task, at, t), [t]);
  const actors = useMemo(() => new Map(session.rows.map((row) => [row.key, actorAt(row.branch, row.task, time, t)])), [session, time, t]);
  const actor = useCallback((row: Row) => actors.get(row.key) ?? actorAt(row.branch, row.task, time, t), [actors, time, t]);
  const totals = useMemo(() => totalsAt(session, time, actor), [session, time, actor]);
  const path = useMemo(() => session.timed ? criticalPath(session, relations) : new Map(), [session, relations]);
  const pathKeys = useMemo(() => new Set(path.keys()), [path]);
  const lean = useMemo(() => session.rows.every(({ branch, task }) => {
    const { actor: described, events } = task ?? branch;
    return !events?.length && !described?.usage && !described?.tools?.length;
  }), [session]);
  const done = useMemo(() => branches.filter((branch) => branch.tasks.length && branch.run.marker !== "coordinator"
    && [branch.run.key, ...branch.tasks.map(({ id }) => nodeKey(branch.run.key, id))].every((key) => actors.get(key)?.tone === "complete"))
    .map(({ run }) => run.key), [branches, actors]);
  const allFolded = done.length > 0 && done.every((key) => collapsed.has(key));
  const rows = useMemo(() => session.rows.filter(({ branch, task }) => !task || !collapsed.has(branch.run.key)), [session, collapsed]);

  const select = (selection: FlowSelection | null) => { setTarget(selection); setRelationKey(undefined); };
  const chooseRelation = (key: string) => { setTarget(null); setRelationKey((current) => current === key ? undefined : key); };
  const seek = (next: number | null) => { setPlaying(false); setTime(next); };
  const play = () => {
    if (!playing && time === null) setTime(session.start);
    setPlaying(!playing);
  };
  const row = target ? session.rows.find(({ key }) => key === nodeKey(target.run, target.task)) : undefined;
  const relation = relations.find(({ key }) => key === relationKey);
  const open = !!row || !!relation;
  const filter = tones.size ? tones : undefined;
  const elapsed = (time ?? session.end) - session.start;
  const theme = source.theme === "auto" ? systemDark : source.theme === "dark";
  return (
    <div className={theme ? "gx-agent-flow dark" : "gx-agent-flow"} lang={source.lang ?? "en"}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) select(null);
        if (event.key === " " && session.timed && !(event.target as HTMLElement).closest("button, input")) {
          event.preventDefault();
          play();
        }
      }}>
      <style>{css}</style>
      <div className="agent-flow gxf" ref={root} data-open={open}>
        <header className="gxf-bar">
          <div className="gxf-title">
            {source.title ? <h1>{source.title}</h1> : null}
            <p>{session.timed ? <span title={t.elapsed}><Icon name="clock" size={13} />{formatDuration(elapsed)}</span> : null}
              {totals.tokens ? <span>{formatCount(totals.tokens)} {t.tokens}</span> : null}
              {totals.cost !== undefined ? <span title={t.spent}><b>{formatCost(totals.cost)}</b></span> : null}</p>
          </div>
          <div className="gxf-filters" role="group" aria-label={t.filter}>
            {TONES.map((tone) => totals.tones[tone] || tones.has(tone) ? (
              <button type="button" key={tone} data-tone={tone} aria-pressed={tones.has(tone)} onClick={() => setTones(toggled(tones, tone))}>
                <StateMark tone={tone} size={14} /><b>{totals.tones[tone]}</b> {t.counted[tone]}</button>
            ) : null)}
          </div>
          <div className="gxf-tools">
            {path.size > 1 ? <button type="button" aria-pressed={traced} aria-label={t.critical} title={`${t.critical}. ${t.criticalHelp}`} onClick={() => setTraced(!traced)}>
              <Icon name="critical" size={15} /><span>{t.critical}</span></button> : null}
            {done.length ? <button type="button" aria-pressed={allFolded} aria-label={t.foldDone} title={t.foldDone} onClick={() => setCollapsed(allFolded ? new Set() : new Set([...collapsed, ...done]))}>
              <Icon name="fold" size={15} /><span>{t.foldDone}</span></button> : null}
            {session.timed ? <div className="gxf-views" role="group" aria-label={t.view}>
              {(["map", "timeline"] as const).map((name) => <button type="button" key={name} aria-pressed={view === name} onClick={() => setView(name)}>
                <Icon name={name === "map" ? "flow" : "timeline"} size={15} /><span>{name === "map" ? t.mapView : t.timeline}</span></button>)}
            </div> : null}
          </div>
        </header>
        <div className="gxf-stage" ref={stage}>
          {view === "timeline" && session.timed ? (
            <Waterfall session={session} rows={rows} actor={actor} critical={traced ? path : undefined} time={time} target={target} tones={filter}
              relations={relations} relationKey={relationKey} narrow={width > 0 && width <= 720} t={t} onSelect={select} onSeek={seek} />
          ) : (
            <FlowCanvas branches={branches} getActor={getActor} direction={direction} arrangement={arrangement}
              time={time} now={session.end} trail={playing ? rate * 900 : 0} target={target} relations={relations} activeRelation={relation}
              focusRequest={null} fitRequest={`${direction}:${arrangement}`} pinnedRun={null} lang={source.lang} lean={lean}
              tones={filter} critical={traced ? pathKeys : undefined} collapsed={collapsed} onCollapse={(key) => setCollapsed(toggled(collapsed, key))}
              insetRight={open && width > 720 ? 332 : 0} insetBottom={open && width <= 720 ? Math.round(stageHeight * 0.58) : 0} onSelect={select} onVisible={noop} onRelation={chooseRelation} />
          )}
          {open ? <Inspector key={row?.key ?? relationKey} session={session} row={row} relation={relation} relations={relations} actor={actor} time={time}
            target={target} t={t} onSelect={select} onRelation={chooseRelation} onSeek={seek} onClose={() => select(null)} /> : null}
        </div>
        {session.timed ? <Transport session={session} time={time} playing={playing} rate={rate} t={t} onSeek={seek} onPlay={play}
          onRate={() => setRateIndex(rateIndex > base ? base - 1 : rateIndex + 1)} /> : null}
      </div>
    </div>
  );
}

export function mount(element: HTMLElement, source: FlowDocument) {
  const root = createRoot(element);
  root.render(<AgentFlowDocument source={source} />);
  return () => root.unmount();
}
