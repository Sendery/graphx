import type { FlowTask } from "./types.js";

function linesOf(name: string, perLine: number) {
  let lines = 1;
  let used = 0;
  for (const word of name.split(/\s+/)) {
    if (used && used + 1 + word.length > perLine) {
      lines++;
      used = 0;
    }
    used += (used ? 1 : 0) + word.length;
    while (used > perLine) {
      lines++;
      used -= perLine;
    }
  }
  return lines;
}

/** Dónde empieza el final de un nombre: las últimas palabras enteras que caben en `room`, o los últimos caracteres. */
function tailOf(name: string, room: number) {
  const from = name.length - room;
  const word = name.indexOf(" ", from - 1) + 1;
  return word && name.length - word >= 4 ? word : from;
}

/**
 * Un nombre que cabe en dos líneas de `perLine` caracteres. Si no cabe, pierde el centro y no el final: dos hermanos
 * suelen compartir el principio y distinguirse en la última palabra.
 */
export function twoLines(name: string, perLine: number): { text: string; cut: boolean } {
  if (linesOf(name, perLine) <= 2) return { text: name, cut: false };
  const room = 2 * perLine - 2;
  const tail = name.slice(tailOf(name, Math.floor(room / 2)));
  return { text: `${name.slice(0, room - tail.length).trimEnd()}…${tail}`, cut: true };
}

/** Un nombre en una línea que, si no cabe, se recorta por el centro sin medir nada. */
export function Name({ text }: { text: string }) {
  if (text.length <= 20) return <>{text}</>;
  const cut = tailOf(text, 13);
  return <span className="flow-name"><span>{text.slice(0, cut)}</span><span>{text.slice(cut)}</span></span>;
}

export type Mark = { attempt?: number; ordinal?: number };

/** Distingue a los hermanos con el mismo nombre: por su intento si alguno repite a otro, o por su orden. */
export function siblingMarks(tasks: readonly FlowTask[], nameOf: (task: FlowTask, index: number) => string): Mark[] {
  const groups = new Map<string, number[]>();
  tasks.forEach((task, index) => {
    const key = JSON.stringify([task.parentId, nameOf(task, index)]);
    groups.set(key, [...groups.get(key) ?? [], index]);
  });
  const marks: Mark[] = tasks.map(({ attempt }) => ({ attempt }));
  for (const same of groups.values()) {
    if (same.length < 2) continue;
    const retried = same.some((index) => tasks[index].attempt);
    same.forEach((index, order) => {
      if (tasks[index].attempt) return;
      marks[index] = retried ? { attempt: 1 } : { ordinal: order + 1 };
    });
  }
  return marks;
}
