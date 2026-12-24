import { type Box, type FlowScene, GUTTER, type Point, roundedPath } from "./layout.js";
import type { FlowDirection, FlowRelation } from "./types.js";

export type Route = { relation: FlowRelation; d: string; arrow: string; label: Point; side: boolean };

export function fromCoordinator(relation: FlowRelation) {
  return relation.kind === "relay" && relation.coordinator === true;
}

const head = (tip: Point, x: number, y: number) => x
  ? `M ${tip.x - x * 8} ${tip.y - 5} L ${tip.x} ${tip.y} L ${tip.x - x * 8} ${tip.y + 5}`
  : `M ${tip.x - 5} ${tip.y - y * 8} L ${tip.x} ${tip.y} L ${tip.x + 5} ${tip.y - y * 8}`;

/**
 * Traza las relaciones entre ramas por los pasillos que dejan libres las filas del reparto: nunca pasan por encima de
 * una rama. Las del coordinador comparten un bus por fila; el resto usa carriles propios del mismo pasillo.
 */
export function routeRelations(scene: FlowScene, relations: readonly FlowRelation[], direction: FlowDirection, labels = true): Route[] {
  const boxes = new Map<string, Box>();
  let rail: Box | undefined;
  for (const { branch, box } of scene.clusters) {
    if (branch.run.marker === "coordinator") rail = box;
    boxes.set(branch.run.key, box);
  }
  const placed = [...boxes.values()].filter((box) => box !== rail);
  const rows = [...new Set(placed.map(({ y }) => y))].sort((a, b) => a - b);
  const bottom = Math.max(0, ...placed.map((box) => box.y + box.height));
  const right = Math.max(0, ...placed.map((box) => box.x + box.width));
  const lanes = new Map<string, number>();
  const lane = (key: string) => {
    const count = lanes.get(key) ?? 0;
    lanes.set(key, count + 1);
    return count;
  };
  const chips: Box[] = labels && rail ? relations.flatMap((relation) => {
    const to = fromCoordinator(relation) ? boxes.get(relation.to) : undefined;
    return to ? [{ x: to.x + to.width / 2 - 14, y: to.y - 38, width: 28, height: 28 }] : [];
  }) : [];
  /* Desplaza el rótulo por su tramo hasta que no pise a otro. */
  const settle = (from: Point, to: Point, width: number) => {
    const height = 26;
    for (const at of [0.5, 0.32, 0.68, 0.18, 0.82, 0.06, 0.94]) {
      const point = { x: from.x + (to.x - from.x) * at, y: from.y + (to.y - from.y) * at };
      const box = { x: point.x - width / 2, y: point.y - height / 2, width, height };
      if (chips.some((chip) => box.x < chip.x + chip.width && box.x + width > chip.x && box.y < chip.y + chip.height && box.y + height > chip.y)) continue;
      chips.push(box);
      return point;
    }
    return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  };

  return relations.flatMap((relation): Route[] => {
    const from = fromCoordinator(relation) ? rail : boxes.get(relation.from);
    const to = boxes.get(relation.to);
    if (!from || !to || from === to) return [];
    const width = labels ? Math.min(170, 40 + relation.label.length * 6.4) : 30;
    if (from === rail) {
      const first = to.y === rows[0];
      if (direction === "right") {
        if (placed.every((box) => box.y !== to.y || box.x >= to.x)) {
          const y = to.y + Math.min(28, to.height / 2);
          return [{ relation, side: true, d: roundedPath([{ x: from.x + from.width, y }, { x: to.x, y }]),
            arrow: head({ x: to.x, y }, 1, 0), label: { x: from.x + from.width + GUTTER / 2 - 4, y } }];
        }
        const bus = to.y - GUTTER + 18;
        const x = to.x + to.width / 2;
        return [{ relation, side: true, d: roundedPath([{ x: from.x + from.width, y: bus }, { x, y: bus }, { x, y: to.y }]),
          arrow: head({ x, y: to.y }, 0, 1), label: { x, y: to.y - 22 } }];
      }
      const x = to.x + to.width / 2;
      const tip = { x, y: to.y };
      const bus = to.y - GUTTER + 16;
      const points = first
        ? [{ x: Math.max(from.x + 24, Math.min(from.x + from.width - 24, x)), y: from.y + from.height }, tip]
        : [{ x: from.x, y: from.y + from.height / 2 }, { x: from.x - 24, y: from.y + from.height / 2 },
          { x: from.x - 24, y: bus }, { x, y: bus }, tip];
      return [{ relation, side: true, d: roundedPath(points), arrow: head(tip, 0, 1), label: { x, y: to.y - 24 } }];
    }

    if (from.y === to.y) {
      const forward = from.x < to.x;
      const [a, b] = forward ? [from, to] : [to, from];
      if (!placed.some((box) => box.y === a.y && box.x > a.x && box.x < b.x)) {
        const y = a.y + Math.min(a.height, b.height) / 2 + lane(`side:${a.x}:${a.y}`) * 44;
        const start = { x: forward ? a.x + a.width : b.x, y };
        const end = { x: forward ? b.x : a.x + a.width, y };
        const near = b.x - a.x - a.width < 2 * GUTTER;
        return [{ relation, side: near, d: roundedPath([start, end]), arrow: head(end, forward ? 1 : -1, 0),
          /* En un hueco estrecho el rótulo va encima del trazo, para no tapar la flecha. */
          label: near ? { x: (start.x + end.x) / 2, y: y - 19 } : settle(start, end, width) }];
      }
    }
    const source = rows.indexOf(from.y);
    const target = rows.indexOf(to.y);
    const under = (row: number, index: number) => (row + 1 < rows.length ? rows[row + 1] - 20 : bottom + 22) + (index % 2 ? 6 : -6) * Math.ceil(index / 2);
    const x1 = from.x + from.width / 2 + 26 * (1 + lane(`out:${relation.from}`));
    const x2 = to.x + to.width / 2 + 26 * (1 + lane(`in:${relation.to}`));
    const down = target > source;
    const leave = under(down || source === target ? source : source - 1, lane(`row:${down || source === target ? source : source - 1}`));
    const start = { x: x1, y: leave > from.y ? from.y + from.height : from.y };
    if (source === target) {
      const tip = { x: x2, y: to.y + to.height };
      return [{ relation, side: false, d: roundedPath([start, { x: x1, y: leave }, { x: x2, y: leave }, tip]),
        arrow: head(tip, 0, -1), label: settle({ x: x1, y: leave }, { x: x2, y: leave }, width) }];
    }
    const tip = { x: x2, y: down ? to.y : to.y + to.height };
    if (Math.abs(target - source) === 1) {
      const straight = x1 === x2 || (from.x === to.x && from.width === to.width);
      const points = straight ? [{ ...start, x: x1 }, { x: x1, y: tip.y }]
        : [start, { x: x1, y: leave }, { x: x2, y: leave }, tip];
      const end = straight ? { x: x1, y: tip.y } : tip;
      return [{ relation, side: false, d: roundedPath(points), arrow: head(end, 0, down ? 1 : -1),
        label: straight ? settle({ x: x1, y: leave }, { x: x1 + 60, y: leave }, width) : settle({ x: x1, y: leave }, { x: x2, y: leave }, width) }];
    }
    const arrive = under(down ? target - 1 : target, lane(`row:${down ? target - 1 : target}`));
    const channel = right + 16 + lane("channel") * 8;
    return [{ relation, side: false, arrow: head(tip, 0, down ? 1 : -1),
      d: roundedPath([start, { x: x1, y: leave }, { x: channel, y: leave }, { x: channel, y: arrive }, { x: x2, y: arrive }, tip]),
      label: settle({ x: x1, y: leave }, { x: Math.max(x1 + 80, channel - 60), y: leave }, width) }];
  });
}
