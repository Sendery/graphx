import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  COMPACT_SCALE, OVERVIEW_SCALE, edgeGeometry, fitCamera, fitFlowCamera, laneCamera, levelGeometry, levelOf, makeScene, nodeGeometry,
  narrowWidth, NARROW_SCALE, nodeKey, overlaps, zoomCamera, zoomFlowCamera,
} from "graphx/agent-flow";
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { agentFlowHtml, validateAgentFlowDocument } from "./agent-flow-document.mjs";

const example = JSON.parse(fs.readFileSync(new URL("../examples/agent-flow.json", import.meta.url)));
const assets = new URL("../dist/agent-flow/", import.meta.url);
const examples = ["agent-flow", "agent-flow-incident", "agent-flow-migration"]
  .map((name) => [name, JSON.parse(fs.readFileSync(new URL(`../examples/${name}.json`, import.meta.url)))]);
const incident = examples[1][1];

/* La lectura de una grabación es del visor y no se exporta: se prueba desde su fuente. */
async function internals(name, extension = "ts") {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL(`../agent-flow/${name}.${extension}`, import.meta.url))], bundle: true, format: "esm", write: false, jsx: "automatic", alias: { react: "preact/compat" },
  });
  return import("data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64"));
}

const crew = (count, tasks = (index) => index % 4) => [
  { run: { key: "lead", tabTitle: "Lead", marker: "coordinator" }, start: 1, tasks: [] },
  ...Array.from({ length: count }, (_, index) => ({
    run: { key: `b${index}`, tabTitle: `Branch ${index}` }, start: 2 + index,
    tasks: Array.from({ length: tasks(index) }, (_, task) => ({ id: `t${task}`, at: 10 + task, ...(task === 2 ? { parentId: "t1" } : {}) })),
  })),
];

test("lays out nested tasks, a coordinator and separate runs in both orientations", () => {
  const { branches } = example.agentFlow;
  for (const direction of ["right", "down"]) {
    for (const compact of [false, true]) {
      const scene = makeScene(branches, direction, "lanes", compact);
      const [coordinator, app, checks] = scene.clusters;
      assert.equal(coordinator.branch.run.key, "coordinator");
      assert.equal(app.nodes.length, 3);
      assert.deepEqual(app.nodes[1].parent, app.nodes[0].at);
      if (direction === "right") assert.ok(app.box.y + app.box.height < checks.box.y);
      else assert.ok(app.box.x + app.box.width < checks.box.x);
      assert.ok(fitFlowCamera({ expanded: scene, compact: scene }, { width: 800, height: 600 }).scale > 0);
    }
  }
});

test("validates input and encodes text as data in a standalone page", () => {
  const fixture = structuredClone(example);
  fixture.title = "</script><img src=x>";
  validateAgentFlowDocument(fixture);
  const page = agentFlowHtml(fixture, fileURLToPath(assets), {});
  assert.ok(page.includes("&lt;/script&gt;&lt;img src=x&gt;"));
  assert.ok(page.includes("\\u003c/script>\\u003cimg src=x>"));
  assert.ok(page.includes("GraphXAgentFlow.mount"));
  assert.ok(!page.includes(fixture.title));
  fixture.agentFlow.branches[1].tasks[1].parentId = "missing";
  assert.throws(() => validateAgentFlowDocument(fixture), /must follow its parent/);
});

test("verifies the versioned ESM assets and keeps React external", () => {
  const manifest = JSON.parse(fs.readFileSync(new URL("manifest.json", assets)));
  const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url)));
  assert.equal(manifest.version, pkg.version);
  for (const [name, sha] of Object.entries(manifest.files)) {
    assert.equal(createHash("sha256").update(fs.readFileSync(new URL(name, assets))).digest("hex"), sha);
  }
  const esm = fs.readFileSync(new URL("index.mjs", assets), "utf8");
  assert.ok(esm.includes('from"react"'));
  assert.ok(Buffer.byteLength(esm) < 60 * 1024);
});

test("separates every branch and card at each level of detail", () => {
  for (const count of [1, 3, 12, 40]) for (const direction of ["right", "down"]) for (const arrangement of ["fit", "lanes"]) {
    for (const level of ["expanded", "compact", "overview"]) for (const ratio of [0.62, 1.7, 2.6]) {
      const { clusters, width, height } = makeScene(crew(count), direction, arrangement, level !== "expanded", { level, ratio });
      const size = levelGeometry(direction, level);
      const where = [count, direction, arrangement, level, ratio].join(" ");
      assert.equal(clusters.length, count + 1, where);
      assert.equal(clusters[0].branch.run.key, "lead", where);
      clusters.forEach(({ box, nodes }, index) => {
        assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, where);
        for (const other of clusters.slice(index + 1)) assert.ok(!overlaps(box, other.box), where + ": branches overlap");
        if (!index || level === "overview") return;
        const cards = nodes.map(({ at }) => ({ ...at, width: size.width, height: size.height }));
        cards.forEach((card, position) => {
          assert.ok(card.x >= 0 && card.y >= 0 && card.x + card.width <= box.width && card.y + card.height <= box.height, where + ": card outside");
          for (const other of cards.slice(position + 1)) assert.ok(!overlaps(card, other), where + ": cards overlap");
        });
      });
      const rail = clusters[0].box;
      for (const { box } of clusters.slice(1)) assert.ok(direction === "down" ? rail.y + rail.height < box.y : rail.x + rail.width < box.x, where);
    }
  }
});

test("fits narrow canvases to their width at a readable scale", () => {
  for (const direction of ["right", "down"]) for (const count of [1, 3, 16, 40]) for (const width of [320, 360, 390, 430, 540]) {
    const branches = crew(count);
    const layouts = { narrow: true, compact: makeScene(branches, direction, "fit", true),
      expanded: makeScene(branches, direction, "fit", false, { maxWidth: narrowWidth(width, "expanded") }),
      overview: makeScene(branches, direction, "fit", true, { level: "overview", maxWidth: narrowWidth(width, "overview") }) };
    const camera = fitFlowCamera(layouts, { width, height: 600 });
    const level = levelOf(camera.scale, true, true);
    const where = [direction, count, width, level].join(" ");
    assert.notEqual(level, "compact", where);
    assert.ok(camera.scale >= NARROW_SCALE[level], where + ": too small to read");
    const { clusters } = layouts[level];
    for (const { box } of clusters) {
      const left = box.x * camera.scale + camera.x;
      assert.ok(left >= 0 && left + box.width * camera.scale <= width, where + ": branch cut at the side");
    }
    assert.ok(clusters[0].box.y * camera.scale + camera.y >= 0, where + ": starts above the top");
  }
});

test("keeps siblings with similar names apart", async () => {
  const { siblingMarks, twoLines } = await internals("names", "tsx");
  assert.deepEqual(twoLines("Migrar existencias", 12), { text: "Migrar existencias", cut: false });
  const names = ["tests", "docs", "types"].map((end) => twoLines(`Migrate the inventory service ${end}`, 12));
  assert.equal(new Set(names.map(({ text }) => text)).size, 3);
  for (const { text, cut } of names) assert.ok(cut && text.length <= 24 && /(tests|docs|types)$/.test(text), text);
  const marks = (tasks) => siblingMarks(tasks, ({ name }) => name);
  assert.deepEqual(marks([{ name: "Index" }, { name: "Index", attempt: 2 }, { name: "Watch" }]), [{ attempt: 1 }, { attempt: 2 }, { attempt: undefined }]);
  assert.deepEqual(marks([{ name: "Explore" }, { name: "Explore" }]), [{ ordinal: 1 }, { ordinal: 2 }]);
  assert.deepEqual(marks([{ name: "Review", parentId: "a" }, { name: "Review", parentId: "b" }]), [{ attempt: undefined }, { attempt: undefined }]);
});

test("draws orthogonal links that end at the card they reach", () => {
  const branches = crew(4);
  for (const direction of ["right", "down"]) for (const compact of [false, true]) {
    const { width, height, centerX, centerY } = nodeGeometry(direction, compact);
    for (const { box, nodes } of makeScene(branches, direction, "fit", compact).clusters) for (const { at, parent } of nodes) {
      if (!parent) continue;
      const out = edgeGeometry(parent, at, direction, false, box.height, compact);
      const back = edgeGeometry(parent, at, direction, true, box.height, compact);
      assert.match(out.d, /^M [\d.]+ [\d.]+( [LQ]( [\d.]+){2,4})+$/);
      assert.equal(out.d, back.d);
      assert.notEqual(out.arrow, back.arrow);
      const values = out.d.match(/[\d.]+/g).map(Number);
      const [x, y] = values.slice(-2);
      assert.deepEqual([x, y], direction === "right" ? [at.x, at.y + centerY] : [at.x + centerX, at.y]);
      const start = values.slice(0, 2);
      assert.ok(start[0] >= parent.x && start[0] <= parent.x + width && start[1] >= parent.y && start[1] <= parent.y + height);
    }
  }
});

test("keeps the point under the cursor while zooming, across levels too", () => {
  const branches = crew(12);
  const layouts = Object.fromEntries(["expanded", "compact", "overview"].map((level) =>
    [level, makeScene(branches, "right", "fit", level !== "expanded", { level })]));
  assert.deepEqual([levelOf(1), levelOf(COMPACT_SCALE - 0.01), levelOf(OVERVIEW_SCALE - 0.01)], ["expanded", "compact", "overview"]);
  const start = { x: 30, y: -20, scale: 0.55 };
  const { centerX, centerY } = nodeGeometry("right");
  const { box, nodes: [{ at }] } = layouts.expanded.clusters[2];
  const point = { x: start.x + (box.x + at.x + centerX) * start.scale, y: start.y + (box.y + at.y + centerY) * start.scale };
  const near = zoomCamera(start, point, 1.4);
  assert.ok(Math.abs((point.x - start.x) / start.scale - (point.x - near.x) / near.scale) < 1e-9);
  const away = zoomFlowCamera(start, point, 0.8, layouts, "right", null);
  assert.equal(levelOf(away.scale), "compact");
  const again = zoomFlowCamera(away, point, 1.25, layouts, "right", null);
  for (const key of ["x", "y", "scale"]) assert.ok(Math.abs(again[key] - start[key]) < 1e-6, key);
  /* Un anfitrión que solo conoce dos niveles sigue funcionando. */
  const { expanded, compact } = layouts;
  assert.ok(fitFlowCamera({ expanded, compact }, { width: 540, height: 460 }).scale < COMPACT_SCALE);
  for (const size of [{ width: 390, height: 640 }, { width: 1400, height: 800 }]) {
    const camera = fitFlowCamera(layouts, size);
    const scene = layouts[levelOf(camera.scale)];
    assert.ok(scene.width * camera.scale <= size.width + 1 && scene.height * camera.scale <= size.height + 1);
  }
  assert.ok(fitCamera(expanded, { width: 800, height: 600 }).scale > 0);
  assert.equal(laneCamera(makeScene(branches, "right", "lanes"), { width: 200, height: 200 }).x, 0);
});

test("routes relations through the gaps between branches", async () => {
  const { routeRelations } = await internals("routes");
  const branches = crew(12);
  const relations = [
    ...branches.slice(1).map(({ run }) => ({ key: `start:${run.key}`, from: "lead", to: run.key, kind: "relay", label: "Start", coordinator: true })),
    { key: "near", from: "b0", to: "b1", kind: "relay", label: "Handoff" },
    { key: "far", from: "b0", to: "b11", kind: "file", label: "shared.ts" },
    { key: "back", from: "b9", to: "b2", kind: "relay", label: "Fix" },
  ];
  for (const direction of ["right", "down"]) for (const arrangement of ["fit", "lanes"]) {
    const scene = makeScene(branches, direction, arrangement);
    const routes = routeRelations(scene, relations, direction);
    assert.equal(routes.length, relations.length);
    for (const { relation, d } of routes) {
      let at = { x: 0, y: 0 };
      const points = [];
      for (const [, command, rest] of d.matchAll(/([MLHVQ]) ([^MLHVQ]+)/g)) {
        const values = rest.trim().split(/\s+/).map(Number);
        const next = command === "H" ? { x: values[0], y: at.y } : command === "V" ? { x: at.x, y: values[0] } : { x: values.at(-2), y: values.at(-1) };
        if (command !== "M") for (let step = 0; step <= 20; step++) points.push({ x: at.x + (next.x - at.x) * step / 20, y: at.y + (next.y - at.y) * step / 20 });
        at = next;
      }
      for (const { branch, box } of scene.clusters) {
        const crossed = points.some(({ x, y }) => x > box.x + 2 && x < box.x + box.width - 2 && y > box.y + 2 && y < box.y + box.height - 2);
        assert.ok(!crossed, `${direction} ${arrangement}: ${relation.key} crosses ${branch.run.key}`);
      }
    }
  }
});

test("reads the state of each agent at any moment of a recording", async () => {
  const { actorAt, readSession, totalsAt } = await internals("record");
  const task = { id: "t", at: 100, returnedAt: 500, actor: { name: "Tests", label: "Done", tone: "complete" }, events: [
    { at: 150, kind: "tool", label: "Bash", text: "npm test", usage: { tokens: 10, cost: 0.1 } },
    { at: 200, kind: "attention", label: "Needs approval", text: "run the migration", tone: "waiting" },
    { at: 300, kind: "message", label: "Reply", text: "Approved", tone: "active", usage: { tokens: 25, cost: 0.3 } },
    { at: 500, kind: "state", label: "Failed", text: "timeout", tone: "error" },
  ] };
  const branch = { run: { key: "b", tabTitle: "B" }, start: 100, end: 600, tasks: [task], actor: { name: "Lead", label: "Done", tone: "complete", usage: { tokens: 5 } } };
  const at = (time) => actorAt(branch, task, time);
  assert.deepEqual([at(120).tone, at(160).tone, at(250).tone, at(320).tone, at(500).tone], ["active", "active", "waiting", "active", "error"]);
  assert.equal(at(250).waitingFor, "run the migration");
  assert.equal(at(320).waitingFor, undefined);
  assert.equal(at(500).error, "timeout");
  assert.deepEqual([at(120).usage, at(160).usage.tokens, at(400).usage.tokens], [undefined, 10, 25]);
  assert.equal(at(160).tools[0].text, "npm test");
  /* Sin hechos grabados, el resultado no se adelanta al cursor. */
  assert.deepEqual([actorAt(branch, undefined, 300).tone, actorAt(branch, undefined, 600).tone], ["active", "complete"]);

  const session = readSession({ agentFlow: { branches: [branch] } });
  assert.deepEqual([session.start, session.end, session.rows.length], [100, 600, 2]);
  assert.deepEqual(session.rows[1].segments.map(({ tone, from, to }) => [tone, from, to]), [["active", 100, 200], ["waiting", 200, 300], ["active", 300, 500]]);
  assert.equal(session.rows[1].key, nodeKey("b", "t"));
  const totals = totalsAt(session, 400, ({ branch, task }) => actorAt(branch, task, 400));
  assert.deepEqual([totals.agents, totals.tokens, totals.cost, totals.tones.active], [2, 25, 0.3, 2]);
});

test("finds what the end of a session was waiting for", async () => {
  const { criticalPath, readSession } = await internals("record");
  const branch = (key, start, end, tasks = []) => ({ run: { key, tabTitle: key }, start, end, tasks });
  const document = { agentFlow: { branches: [
    { run: { key: "lead", tabTitle: "Lead", marker: "coordinator" }, start: 0, end: 100, tasks: [] },
    branch("early", 0, 30),
    branch("source", 5, 50, [{ id: "slow", at: 10, returnedAt: 40 }, { id: "quick", at: 10, returnedAt: 15 }]),
    branch("last", 20, 90, [{ id: "watch", at: 20, returnedAt: 89, process: { kind: "monitor" } }]),
  ] } };
  const session = readSession(document);
  const relations = [{ key: "r", from: "source", to: "last", kind: "relay", label: "Handoff", at: 50 }];
  assert.deepEqual([...criticalPath(session, relations).keys()].sort(), ["last", "lead", "source", nodeKey("source", "slow")].sort());
  assert.ok(!criticalPath(session).has("source"), "without the handoff nothing links both branches");
  for (const [, source] of examples) {
    const read = readSession(source);
    for (const [key, parts] of criticalPath(read, source.agentFlow.relations)) {
      const row = read.rows.find((entry) => entry.key === key);
      for (const { from, to } of parts) assert.ok(from < to && from >= row.start && to <= row.end, key);
    }
  }
});

test("rejects recordings that contradict themselves", () => {
  const cases = [
    [(flow) => { flow.branches[1].events = [{ at: flow.branches[1].start + 9, kind: "tool", label: "a" }, { at: flow.branches[1].start + 5, kind: "tool", label: "b" }]; }],
    [(flow) => { flow.branches[1].end = flow.branches[1].start - 1; }],
    [(flow) => { flow.branches[1].events[0].kind = "unknown"; }],
    [(flow) => { flow.branches[1].events[0].tone = "happy"; }],
    [(flow) => { flow.view = "table"; }],
    [(_, document) => { document.lang = "xx"; }],
    [(_, document) => { document.theme = "sepia"; }],
  ];
  for (const [change] of cases) {
    const copy = structuredClone(incident);
    validateAgentFlowDocument(copy);
    change(copy.agentFlow, copy);
    assert.throws(() => validateAgentFlowDocument(copy), Error, change.toString());
  }
});

test("mounts every example, and documents without the newer fields, in the standalone page", async () => {
  const plain = { agentFlow: { branches: [{ run: { key: "a", tabTitle: "Solo" }, start: 1, tasks: [{ id: "t", at: 1 }] }] } };
  const timed = { title: "Cursor", theme: "dark", agentFlow: { direction: "right", arrangement: "lanes", time: 5, branches: [
    { run: { key: "a", tabTitle: "Now" }, start: 1, tasks: [] }, { run: { key: "b", tabTitle: "Later" }, start: 9, tasks: [] }] } };
  for (const [name, source] of [...examples, ["plain", plain], ["timed", timed]]) {
    const errors = [];
    const { window } = new JSDOM(agentFlowHtml(source, fileURLToPath(assets), {}), { runScripts: "dangerously", pretendToBeVisual: true, beforeParse(window) {
      window.ResizeObserver = class { observe() {} disconnect() {} };
      window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
      window.Element.prototype.scrollTo = () => {};
      Object.defineProperty(window.HTMLElement.prototype, "clientWidth", { get: () => 1400 });
      Object.defineProperty(window.HTMLElement.prototype, "clientHeight", { get: () => 860 });
      window.addEventListener("error", ({ message }) => errors.push(message));
    } });
    await new Promise((resolve) => setTimeout(resolve, 120));
    const { document } = window;
    assert.deepEqual(errors, [], name);
    assert.ok(document.querySelectorAll("[data-node]").length, name + " draws its agents");
    assert.ok([...document.querySelectorAll("button, input")].every((element) =>
      (element.getAttribute("aria-label") ?? element.labels?.[0]?.textContent ?? element.textContent).trim()), name + " names its controls");
    if (name === "timed") assert.ok(!document.querySelector('[data-node="b"]'), "the time cursor hides what starts later");
    window.close();
  }
});

test("keeps the standalone viewer light and free of remote resources", () => {
  const engine = fs.readFileSync(new URL("browser.js", assets), "utf8");
  const styles = fs.readFileSync(new URL("agent-flow.css", assets), "utf8");
  assert.ok(Buffer.byteLength(engine) < 100 * 1024);
  assert.ok(Buffer.byteLength(styles) < 28 * 1024);
  assert.ok(!/@import|url\(\s*["']?(https?:)?\/\//.test(styles + engine));
  assert.match(styles, /prefers-reduced-motion/);
});
