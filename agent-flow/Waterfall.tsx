import { type CSSProperties, type PointerEvent, useMemo, useRef } from "react";
import { type Mark, Name, siblingMarks, twoLines } from "./names.js";
import type { Row, Segment, Session } from "./record.js";
import { Icon, StateMark } from "./signals.js";
import { type FlowStrings, formatCost, formatDuration } from "./strings.js";
import type { FlowActor, FlowRelation, FlowSelection, FlowTone } from "./types.js";

const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 43200, 86400].map((seconds) => seconds * 1000);
const clock = (ms: number) => ms ? formatDuration(ms).replace(/ 00[sm]$/, "") : "0";

export function Waterfall({ session, rows, actor, critical, time, target, tones, relations, relationKey, narrow, t, onSelect, onSeek }: {
  session: Session; rows: readonly Row[]; actor: (row: Row) => FlowActor; critical?: ReadonlyMap<string, Segment[]>; time: number | null;
  target: FlowSelection | null; tones?: ReadonlySet<FlowTone>; relations: readonly FlowRelation[]; relationKey?: string; narrow: boolean; t: FlowStrings;
  onSelect: (selection: FlowSelection) => void; onSeek: (time: number) => void;
}) {
  const area = useRef<HTMLDivElement>(null);
  const span = Math.max(1, session.end - session.start);
  const percent = (at: number) => Math.max(0, Math.min(100, (at - session.start) / span * 100));
  const step = STEPS.find((candidate) => span / candidate <= 7) ?? STEPS[STEPS.length - 1];
  const ticks = Array.from({ length: Math.floor(span / step) + 1 }, (_, index) => index * step).filter((tick) => tick / span < 0.96);
  const seek = (event: PointerEvent<HTMLElement>) => {
    const box = area.current?.getBoundingClientRect();
    if (box && (event.type === "pointerdown" || event.buttons)) {
      onSeek(session.start + Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)) * span);
    }
  };
  const ROW = narrow ? 42 : rows.length <= 14 ? 38 : 30;
  const marks = useMemo(() => new Map<unknown, Mark>([...new Set(session.rows.map(({ branch }) => branch))].flatMap((branch) => {
    const own = session.rows.filter((row) => row.branch === branch && row.task);
    const found = siblingMarks(branch.tasks, (task) => { const row = own.find((entry) => entry.task === task); return row ? actor(row).name : task.id; });
    return branch.tasks.map((task, index): [unknown, Mark] => [task, found[index]]);
  })), [session, actor]);
  const order = new Map(rows.map(({ key }, index) => [key, index]));
  const timed = relations.filter(({ from, to, at, coordinator }) => !coordinator && at !== undefined && order.has(from) && order.has(to));
  return (
    <div className="gxf-fall" data-traced={!!critical} style={{ "--gxf-row": `${ROW}px` } as CSSProperties} role="region" aria-label={t.timeline} tabIndex={0}>
      <div className="gxf-fall-axis"><span />
        <div>{ticks.map((tick) => <span key={tick} style={{ left: `${tick / span * 100}%` }}>{clock(tick)}</span>)}</div></div>
      <div className="gxf-fall-body">
        <div className="gxf-fall-grid" ref={area} style={{ height: rows.length * ROW }} aria-hidden="true"
          onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); seek(event); }} onPointerMove={seek}>
          {ticks.map((tick) => <i key={tick} style={{ left: `${tick / span * 100}%` }} />)}
        </div>
        <ol>
          {rows.map((row) => {
            const { key, branch, task, depth, start, end, open, segments } = row;
            const { name, tone, label, usage } = actor(row);
            const { attempt, ordinal }: Mark = marks.get(task) ?? {};
            const title = task ? name : branch.run.tabTitle;
            const short = twoLines(title, Math.max(8, 16 - 2 * depth - (attempt || ordinal ? 3 : 0)));
            const chosen = target?.run === branch.run.key && target.task === task?.id;
            const future = time !== null && start > time;
            return (
              <li key={key} data-depth={depth} data-tone={tone} data-future={future} data-current={chosen}
                data-dim={!!tones && !tones.has(tone)} data-critical={critical?.has(key)}
                style={{ "--flow-accent": branch.run.color ?? "var(--flow-default)", "--gxf-depth": depth } as CSSProperties}>
                <button type="button" aria-pressed={chosen} onClick={() => onSelect({ run: branch.run.key, ...(task ? { task: task.id } : {}) })}
                  aria-label={[name, attempt ? `${t.attempt} ${attempt}` : ordinal ? `#${ordinal}` : "", label, formatDuration(end - start)].filter(Boolean).join(", ")}>
                  <StateMark tone={tone} size={14} /><strong title={title} data-cut={narrow && short.cut}>{narrow ? short.text : <Name text={title} />}</strong>
                  {attempt ? <em><Icon name="loop" size={11} /><span>{t.attempt} </span>{attempt}</em> : ordinal ? <em data-ordinal="true">#{ordinal}</em> : usage?.cost !== undefined ? <small>{formatCost(usage.cost)}</small> : null}
                </button>
                <div className="gxf-fall-track" aria-hidden="true">
                  {segments.map((part, index) => <i key={index} data-tone={part.tone} data-open={open && index === segments.length - 1}
                    style={{ left: `${percent(part.from)}%`, width: `${percent(part.to) - percent(part.from)}%` }} />)}
                  {(task ?? branch).events?.map((event, index) => event.kind === "tool" || event.tone === "error"
                    ? <b key={index} data-tone={event.tone === "error" ? "error" : undefined} title={event.label} style={{ left: `${percent(event.at)}%` }} /> : null)}
                  {!(task ?? branch).events?.length && !open && tone === "error" ? <b data-tone="error" style={{ left: `${percent(end)}%` }} /> : null}
                  {critical?.get(key)?.map((part, index) => <u key={index}
                    style={{ left: `${percent(part.from)}%`, width: `${percent(part.to) - percent(part.from)}%` }} />)}
                  <span>{formatDuration(end - start)}</span>
                </div>
              </li>
            );
          })}
        </ol>
        <div className="gxf-fall-links" style={{ height: rows.length * ROW }} aria-hidden="true">
          <svg width="100%" height="100%">{timed.map(({ key, from, to, at = 0, kind }) => {
            const x = `${percent(at)}%`;
            const [a, b] = [order.get(from) ?? 0, order.get(to) ?? 0];
            return <g key={key} data-kind={kind} data-selected={key === relationKey}>
              <line x1={x} x2={x} y1={(a + 0.5) * ROW} y2={(b + 0.5) * ROW} /><circle cx={x} cy={(b + 0.5) * ROW} r="3.5" /></g>;
          })}</svg>
        </div>
        {time !== null ? <div className="gxf-fall-cursor" aria-hidden="true"><i style={{ left: `${percent(time)}%` }} /></div> : null}
      </div>
    </div>
  );
}
