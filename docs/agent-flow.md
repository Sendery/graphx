# Agent Flow

GraphX can render a live or recorded agent map with the renderer shared by Terax AI. A map contains branches with agents or shell processes, nested tasks, and optional relay or file relations. The standalone page adds a timeline, playback, a detail panel, a state filter and the critical path.

![An agent map: a coordinator, two branches, a delegated review and a monitor](img/ej-agent-flow.webp)

## Open a standalone map

```sh
node graphx-build.mjs examples/agent-flow.json --out /tmp/agent-flow.html
node graphx-build.mjs examples/agent-flow.json --check
```

The builder recognizes a top-level `agentFlow` object and emits a self-contained page. The page uses the dedicated browser bundle without ELK or the standard graph engine. It fills the window; `--height` and `--fragment` give it a fixed height or leave out the page around it.

Three fictional examples show the fields:

| Example | What it contains |
|---|---|
| `examples/agent-flow.json` | a small open session: a coordinator, two branches, a review that came back and a monitor |
| `examples/agent-flow-migration.json` | sixteen branches in Spanish, with failures, retries, a branch waiting for a decision and one still queued |
| `examples/agent-flow-incident.json` | a finished session recorded with events, to play back or read as a timeline |

The standalone renderer does not read session logs. Convert them to the document below first.

## Read the map

- **Who coordinates.** The coordinator is the band at the top, or on the left when the direction is `right`. Its lines start each branch.
- **How each agent is doing.** Shape and text give the state as well as color: a ring for working, bars for waiting, a triangle for failed, a check for done and a dashed circle for idle. The color of a branch only identifies the branch.
- **What it is doing.** A card shows the last message or activity and the last two tools. A waiting or failed agent shows what it waits for or what failed instead.
- **What it costs.** Cards show the time since the start, the context used, the tokens and the cost. The context meter changes color at 75% and 90%.
- **What came back.** A solid line leads to open work. A dashed line with an arrow back to the parent marks a task that returned.
- **What moved between branches.** A relay is a solid line with an arrow. A shared file is a dotted line with the name of the file.

The map has three levels of detail. Below 48% zoom each agent becomes a small card with its name and state. Below 33% each branch becomes one card with its state, the state of its tasks, its tokens and its cost.

A name that does not fit loses its middle and keeps its end, where siblings usually differ. Siblings with the same name show their attempt, or their order as `#1`, `#2`, when they are not retries. A filter lowers the weight and the color of the other agents, and their names stay readable.

On canvases up to 560 pixels wide the map fits their width and scrolls down, with at least 12 pixels for the main text and 10 for the rest. It uses full cards in one column, or one card per branch when the session is long. A button shows how many branches are left below.

### The bar

| Control | What it does |
|---|---|
| State counters | highlight the agents in one or more states and dim the rest |
| Critical path | highlights the chain of work that set the total duration: from the end backwards, the delegation that returned last or the handoff that arrived last |
| Collapse finished | leaves only the lead agent of the branches where everything is done; each branch also has its own button |
| Map · Timeline | switches between the map and one row per agent on a time axis |

The totals next to the title add up what each agent reports. The `usage` of an agent must therefore not include that of its subagents.

![The timeline of a recorded incident with its critical path](img/ej-agent-flow-cronologia.webp)

In the timeline a hatched stretch is a wait, a pale one is idle time, a tick is a tool call and a triangle is a failure. Vertical lines are relations with a time.

The bar at the bottom moves the time cursor. Its area shows how many agents were working at each moment and its triangles mark failures. The map, the timeline, the panel and the totals follow the cursor.

### The panel

Select an agent to see its delegation, times, model, tokens, cost, context, connections and recorded activity. Select an event to move the cursor to it. Select the label of a relation to see its description. On narrow screens the panel opens from the bottom.

### Keyboard and gestures

| Input | Action |
|---|---|
| Drag, scroll, or one finger | pan; a drag can start on a card |
| Ctrl or Cmd with scroll, or two fingers | zoom |
| Double-click on the background | zoom in |
| Tab, Enter | reach and select agents, relations and controls |
| Arrow keys | pan, or move to the nearest agent when one has the focus |
| `+` `-` `0` | zoom in, zoom out, fit the map |
| Space | play or pause, with the focus on the map |
| Escape | close the panel |

With `prefers-reduced-motion` nothing moves on its own.

## The document

Timestamps are in milliseconds. Branch keys are unique. Tasks have unique IDs within a branch and follow their parent in the task list. Fields other than the ones marked *required* are optional, and a document without the newer ones renders the same map.

| Field | Values |
|---|---|
| `title` · `theme` · `lang` | the page title · `light` (default), `dark` or `auto` (the system's) · `en` (default) or `es` for the renderer's own text |
| `agentFlow.direction` | `down` or `right` |
| `agentFlow.arrangement` | `fit` (packed) or `lanes` (one lane per branch) |
| `agentFlow.view` | the initial view: `map` or `timeline` |
| `agentFlow.time` | the initial time cursor: branches and tasks that start later are hidden |
| `agentFlow.branches[]` | *required* · `run` (`key`, `tabTitle`, `paneLabel`, `color`, `marker`: `coordinator`, `shell` or `background`, `active`), `start`, `end`, `tasks`, and optional `actor` and `events` |
| `tasks[]` | `id`, `at`, `parentId`, `returnedAt`, `running`, `attempt` (2, 3… when it repeats a failed task), `process` (`kind`: `monitor`, `loop` or `background`; `state`: `running`, `listening`, `scheduled` or `paused`; `cadence`), and optional `actor` and `events` |
| `actor` | `name`, `label`, `tone` (`active`, `waiting`, `complete`, `error` or `idle`), `agentLabel`, `markerLabel`, `model`, `waitingFor`, `error`, `activity`, `speech`, `tools[]` (each `id`, `at`, `label`, `text`, `file`), `signals[]` (`id`, `tone`: `message`, `tool`, `branch`, `return`, `attention` or `state`), `processActivityAt` and `usage` (`tokens`, `cost`, `context`: `input` and `window`) |
| `events[]` | `at`, `kind` (a signal tone), `label`, and optional `id`, `text`, `file`, `tone` and `usage` |
| `agentFlow.relations[]` | `key`, `from`, `to` (branch keys), `kind`: `relay` or `file`, `label`, `description`, `coordinator`, `at` |

### Record a session

`actor` describes an agent once. `events` describe how it got there, in time order, and are what playback needs:

```json
{
  "id": "index", "at": 1773133980000, "returnedAt": 1773134160000,
  "actor": { "name": "Build the index", "label": "Failed", "tone": "error" },
  "events": [
    { "at": 1773133990000, "kind": "tool", "label": "Bash", "text": "migrate up 0412", "usage": { "tokens": 6000, "cost": 0.02 } },
    { "at": 1773134160000, "kind": "state", "label": "Failed", "text": "Lock timeout after 120 s", "tone": "error" }
  ]
}
```

- `tone` changes the state from that moment on. Until the first one, the agent is working.
- `text` on an event with the `waiting` or `error` tone says what the agent waits for or what failed.
- `usage` is cumulative: the last value before the cursor counts.
- `end` on a branch and `returnedAt` on a task close them. Without them the work is still open.
- `at` on a relation hides it until then and lets the critical path cross from one branch to another.

Without events, an agent shows its `actor` as it is, and appears as working until it ends.

`npm run verify:agent-flow` checks the layout, the routes, the recordings, the document validation and the build. It reads `dist/agent-flow/`, so run `npm run build:agent-flow` first after a change.

## Embed a map with React

Import `FlowCanvas` from `graphx/agent-flow` and `graphx/agent-flow.css` for its styles. The component requires React 18 or later and a parent with the `agent-flow` class and an assigned height. It receives branches, relations, a time cursor and selection callbacks. Its `getActor` callback converts application data into node presentation as the renderer needs it, and can supply an application icon. All coordinates, layout, culling, navigation and node/edge presentation belong to GraphX.

The styles read their base colors from the host: `--background`, `--foreground`, `--card`, `--border`, `--muted-foreground` and `--ring`. They also expect `box-sizing: border-box` and buttons without browser styles. A host without them can wrap the map in an element with the `gx-agent-flow` class, plus `dark` for the dark theme, to get both.

These props are optional:

| Prop | Purpose |
|---|---|
| `lang` | `en` or `es` for the text of the map |
| `now` | a fixed clock for the elapsed time of open work in a recording |
| `trail` | with a time cursor, how many milliseconds a fact counts as recent and gets highlighted |
| `tones` | states to highlight |
| `critical` | agents to highlight, as keys from `nodeKey(run, task)` |
| `collapsed` · `onCollapse` | branches shown with only their lead agent · enables the button of each branch |
| `lean` | shorter cards, for maps without usage or tools |
| `insetRight` · `insetBottom` | the width and the height that a panel of the host covers on the right and at the bottom |

`getActor` can also return `model`, `waitingFor` and `error`. Keep `getActor`, `getColor`, `tones`, `critical` and `collapsed` stable between renders so that unchanged branches are not drawn again.

```sh
npm ci
npm run build:agent-flow
```

`dist/agent-flow/index.mjs` is the ES module with React external. It ships with type declarations, stylesheet and a manifest of file hashes. `browser.js` is the separate standalone build with the timeline and the panel. It bundles Preact in place of React, which keeps it under 100 KB. Run `npm run dist` to build both GraphX distributions together. The kit and release include the Agent Flow build.
