import type { ReactNode } from "react";
import type { Row, Session } from "./record.js";
import { contextPercent, Icon, StateMark, ToolMark } from "./signals.js";
import { type FlowStrings, formatCost, formatDuration } from "./strings.js";
import type { FlowActor, FlowEvent, FlowRelation, FlowSelection } from "./types.js";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt>{label}</dt><dd>{children}</dd></div>;
}

export function Inspector({ session, row, relation, relations, actor, time, target, t, onSelect, onRelation, onSeek, onClose }: {
  session: Session; row?: Row; relation?: FlowRelation; relations: readonly FlowRelation[]; actor: (row: Row) => FlowActor; time: number | null;
  target: FlowSelection | null; t: FlowStrings; onSelect: (selection: FlowSelection) => void; onRelation: (key: string) => void;
  onSeek: (time: number) => void; onClose: () => void;
}) {
  const title = (key: string) => session.rows.find((entry) => entry.key === key)?.branch.run.tabTitle ?? key;
  const past = (at: number) => time === null || at <= time;
  const close = <button type="button" className="gxf-icon" aria-label={t.close} title={t.close} onClick={onClose}><Icon name="close" size={15} /></button>;
  if (relation) {
    return (
      <aside className="gxf-panel" aria-label={t.links}>
        <header><Icon name={relation.kind === "file" ? "file" : "relay"} size={20} />
          <div><h2>{relation.label}</h2><p>{relation.kind === "file" ? t.file : t.relay}</p></div>{close}</header>
        <div className="gxf-scroll">
          {relation.description ? <p className="gxf-lead">{relation.description}</p> : null}
          <ul className="gxf-links">
            {[relation.from, relation.to].map((key) => <li key={key}>
              <button type="button" onClick={() => onSelect({ run: key })}><Icon name="agent" size={14} /><span>{title(key)}</span></button></li>)}
          </ul>
          {relation.at !== undefined && session.timed ? <button type="button" className="gxf-text" onClick={() => onSeek(relation.at ?? 0)}>
            <Icon name="clock" size={14} />{formatDuration(relation.at - session.start)}</button> : null}
        </div>
      </aside>
    );
  }
  if (!row) return null;
  const { branch, task, start, end, open } = row;
  const state = actor(row);
  const { usage } = state;
  const until = time === null ? end : Math.min(time, end);
  const source = task ?? branch;
  const recorded: readonly FlowEvent[] = source.events ?? [...state.tools ?? [], ...(state.speech ? [state.speech] : [])]
    .map((event) => ({ ...event, kind: event === state.speech ? "message" as const : "tool" as const })).sort((a, b) => a.at - b.at);
  const children = session.rows.filter((entry) => entry.branch === branch && entry.task && entry.task.parentId === task?.id && past(entry.start));
  const parent = task && session.rows.find((entry) => entry.branch === branch && entry.task?.id === task.parentId);
  const links = task ? [] : relations.filter(({ from, to, at }) => (from === branch.run.key || to === branch.run.key) && (at === undefined || past(at)));
  const files = [...new Set(recorded.flatMap(({ file, at }) => file && past(at) ? [file] : []))];
  return (
    <aside className="gxf-panel" aria-label={t.detail} data-tone={state.tone}>
      <header><StateMark tone={state.tone} size={24} />
        <div><h2>{state.name}</h2><p>{state.label}{task?.attempt ? ` · ${t.attempt} ${task.attempt}` : ""}</p></div>{close}</header>
      <div className="gxf-scroll">
        {state.waitingFor || state.error ? <p className="gxf-trouble"><b>{state.error ? t.failed : t.waitingFor}</b>{state.error ?? state.waitingFor}</p> : null}
        <dl>
          <Fact label={t.branch}>{branch.run.tabTitle}</Fact>
          {parent ? <Fact label={t.delegatedBy}>
            <button type="button" className="gxf-text" onClick={() => onSelect({ run: branch.run.key, ...(parent.task ? { task: parent.task.id } : {}) })}>{actor(parent).name}</button></Fact> : null}
          {session.timed && until > start ? <Fact label={t.duration}>{formatDuration(until - start)}{open || until < end ? " …" : ""}</Fact> : null}
          {state.model ? <Fact label={t.model}>{state.model}</Fact> : null}
          {usage ? <Fact label="Tokens">{usage.tokens.toLocaleString()}</Fact> : null}
          {usage?.cost !== undefined ? <Fact label={t.spent}>{formatCost(usage.cost)}</Fact> : null}
          {usage?.context ? <Fact label={t.context[0].toUpperCase() + t.context.slice(1)}>{contextPercent(usage.context)}% <small>{t.total} {Math.round(usage.context.window / 1000)}K</small></Fact> : null}
        </dl>
        {children.length ? <><h3>{t.delegated}</h3><ul className="gxf-links">{children.map((entry) => {
          const child = actor(entry);
          return <li key={entry.key}><button type="button" onClick={() => onSelect({ run: branch.run.key, task: entry.task?.id })}>
            <StateMark tone={child.tone} size={14} /><span>{child.name}</span><small>{child.label}</small></button></li>;
        })}</ul></> : null}
        {links.length ? <><h3>{t.links}</h3><ul className="gxf-links">{links.map((entry) => <li key={entry.key}>
          <button type="button" onClick={() => onRelation(entry.key)}><Icon name={entry.kind === "file" ? "file" : "relay"} size={14} />
            <span>{entry.label}</span><small>{entry.from === branch.run.key ? `→ ${title(entry.to)}` : `← ${title(entry.from)}`}</small></button></li>)}</ul></> : null}
        {files.length ? <><h3>{t.files}</h3><ul className="gxf-files">{files.map((file) => <li key={file} title={file}>{file}</li>)}</ul></> : null}
        <h3>{t.events}</h3>
        {recorded.length ? <ol className="gxf-events">{[...recorded].reverse().map((event, index) => (
          <li key={`${event.at}:${index}`} data-signal={event.kind} data-tone={event.tone} data-future={!past(event.at)} data-current={target?.event !== undefined && target.event === event.id}>
            <button type="button" title={t.seek} disabled={!session.timed} onClick={() => onSeek(event.at)}>
              {event.kind === "tool" ? <ToolMark name={event.label} /> : event.tone ? <StateMark tone={event.tone} size={13} /> : <Icon name={event.kind === "message" ? "message" : "relay"} size={13} />}
              <span><b>{event.label}</b>{event.file || event.text ? <span>{event.file ?? event.text}</span> : null}</span>
              {session.timed ? <time>{formatDuration(event.at - session.start)}</time> : null}
            </button>
          </li>
        ))}</ol> : <p className="gxf-none">{t.noEvents}</p>}
      </div>
    </aside>
  );
}
