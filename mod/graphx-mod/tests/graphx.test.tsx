import { describe, expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { SCENES, DETAIL } from './fixtures'
import { detectCaps, withOverrides } from '../hooks/term/caps'
import { pickLang } from '../hooks/i18n'
import { outlineRows } from '../hooks/term/lists'
import { panelFit } from '../hooks/term/glyphs'
// @ts-expect-error: módulo del servidor en JS, sin tipos
import { annotations, toMermaid } from '../server/mermaid-out.mjs'

/* Un servidor de mentira debajo del mod: arrancarlo es un proceso que escribe su línea de listo y sigue vivo;
   «pinta» cada tablero que recibe (con escenas sacadas del motor de verdad, tests/fixtures.ts) y lo cuenta en /inbox. */
type Posted = { rev: number; board: Record<string, any> | null }
function fakeServer(on: On, env: Record<string, string> = { TERM_PROGRAM: 'iTerm.app', COLORTERM: 'truecolor', LANG: 'es_ES.UTF-8' }, images = { native: true, raster: true }) {
  const posted: Posted[] = []
  const uiCalls: Record<string, unknown>[] = []
  const spawned: string[][] = []
  const opened: string[] = []
  const filled: string[] = []
  const paths: string[] = []
  let pending: Record<string, unknown>[] = []
  let seq = 0
  mock.env(on, env)
  mock.clock(on, { now: 1_000 })
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('tool.register', (_$, e) => ({ value: { tool: `mcp__graphx-mod__${e.name}` } }))
  on('command.register', (_$, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('prompt.fill', (_$, e) => { filled.push(e.text); return { isFilled: true } })
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('config.list', () => ({ value: [] }))
  /* ficheros que lee `show { file }` */
  on('fs.read', (_$, e) => ({ value: /\.puml$/.test(e.path) ? '@startuml\nclass A\nclass B\nA <|-- B\n@enduml\n' : /\.md$/.test(e.path) ? 'Texto.\n\n```plantuml\n@startuml\nclass A\n@enduml\n```\n' : '{}' }))
  on('process.spawn', async function* (_$, e) {
    spawned.push([...e.argv])
    yield { stream: 'stdout' as const, text: '{"ready":true,"port":4567,"url":"http://localhost:4567/?t=x","engine":true,"rsvg":true}\n' }
    await new Promise(() => {})
    return { value: { code: 0, signal: null } }
  })
  on('process.run', (_$, e) => { opened.push(e.argv.join(' ')); return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } } })
  const sceneFor = (b: Record<string, any> | null) => {
    const src = b?.source
    /* UML: el PlantUML de clases, y en JSON el diagrama de clases o la máquina de estados (por su título) */
    const umlOf = (t: unknown) => (/clases/i.test(String(t ?? '')) ? SCENES.uml : /estados/i.test(String(t ?? '')) ? SCENES.state : null)
    const sc = !src ? { v: 1, kind: 'empty' } : /tablero/i.test(String(src.spec?.title ?? '')) ? SCENES.panels : src.kind === 'paths' ? SCENES.tree : src.kind === 'plantuml' ? SCENES.plantuml : src.kind === 'spec' && umlOf(src.spec?.title) ? umlOf(src.spec?.title)! : /sequenceDiagram/.test(src.text ?? '') ? { ...SCENES.seq, tour: null, step: { at: -1, n: 0 } } : /gantt/.test(src.text ?? '') ? SCENES.gantt : SCENES.graph
    /* varios recorridos del propio diagrama: el elegido, con sus pasos */
    if (Array.isArray(src?.spec?.tours)) {
      const own = src.spec.tours as { id?: string; title: string; question?: string; steps: { title: string }[] }[], pick = b?.guide?.pick ?? 0, i = b?.guide?.at ?? -1, t = own[pick]!
      return { ...SCENES.graph, tours: own.map(o => ({ i: o.id, t: o.title, q: o.question, n: o.steps.length })), pick, tour: { t: t.title, steps: t.steps.map(x => ({ t: x.title, n: [], e: [] })), own: 1 }, step: i >= 0 ? { at: i, n: t.steps.length, t: t.steps[i]?.title } : undefined, seq }
    }
    /* el paso del recorrido, como lo pondría el motor */
    const at = b?.guide?.at ?? -1
    const tour = (sc as { tour?: { steps: { t: string; b?: string }[] } | null }).tour
    const step = tour && at >= 0 && tour.steps[at] ? { at, n: tour.steps.length, t: tour.steps[at]!.t, b: tour.steps[at]!.b } : (sc as { step?: unknown }).step
    return { ...sc, step, seq }
  }
  on('http.fetch', (_$, e) => {
    const u = new URL(e.url)
    const path = u.pathname
    paths.push(path)
    const res = (status: number, text: string) => ({ value: { status, ok: status < 300, headers: {}, text } })
    const json = (v: unknown) => res(200, JSON.stringify(v))
    const last = () => posted[posted.length - 1]?.board ?? null
    if (path === '/health') return json({ ok: true })
    if (path === '/state') {
      const body = JSON.parse(String(e.init?.body)) as Posted
      posted.push(body); seq++
      const nodes = (SCENES.graph.nodes ?? []).map(n => ({ id: n.i, label: n.l }))
      pending.push({ type: 'rendered', rev: body.rev, ok: true, warnings: [], diagram: body.board?.source?.kind === 'plantuml' ? 'plantuml:class' : 'graphx', nodes, edges: [], lanes: [], nodeCount: nodes.length, edgeCount: 15, steps: body.board?.guide?.steps?.length ?? 0, flows: ['f1'], fx: ['heat', 'particles'] })
      return json({ ok: true, rev: body.rev, viewers: 0, seq })
    }
    if (path === '/scene') return json(sceneFor(last()))
    if (path === '/ui') { uiCalls.push(JSON.parse(String(e.init?.body))); seq++; return json(sceneFor(last())) }
    if (path === '/inbox') { const events = pending; pending = []; return json({ events, viewers: 0, seq }) }
    if (path === '/detail') return json(DETAIL)
    if (path === '/svg') return json({ svg: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>', fits: true, w: 10, h: 10 })
    if (path === '/png' || path === '/png.b64') return json({ file: '/tmp/x.png', b64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', w: 1400, h: 500 })
    if (path === '/terminal-image' && images.native) return json({ rgba: btoa('\xff'.repeat(2 * 8 * 4)), width: 2, height: 8 })
    if (path === '/raster' && images.raster) { const cols = Number(u.searchParams.get('cols')), rows = 6; return json({ cells: btoa(String.fromCharCode(...new Uint8Array(new Uint32Array(cols * rows * 3).fill(0x2580).buffer))), cols, rows }) }
    if (path === '/inline') return json({ scene: SCENES.graph, svg: { svg: '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>', fits: true } })
    if (path === '/convert') {
      const body = JSON.parse(String(e.init?.body)) as Record<string, unknown>
      if (body.mermaid) return json({ spec: { nodes: [{ id: 'a' }] }, type: 'flowchart', warnings: [], count: { nodes: 1 }, annotations: { nodes: { a: ['heat'] }, edges: {}, root: ['fx'], comments: 1, inline: 1 } })
      if (body.plantuml) return json({ spec: { nodes: [{ id: 'A', shape: 'class' }, { id: 'B', shape: 'class' }], edges: [{ id: 'e1', from: 'B', to: 'A', rel: 'generalization' }] }, type: 'class', warnings: ['línea 3: no entiendo «skinparam raro»'], count: { nodes: 2, edges: 1, rels: ['generalization'] } })
      return json({ text: 'flowchart LR\n  a --> b\n', type: 'flowchart', lossy: [] })
    }
    if (path === '/export') return json({ text: 'flowchart LR\n  web --> api\n%% @gx { "fx": "vivid" }\n', type: 'flowchart' })
    return res(404, '{}')
  })
  return { posted, uiCalls, spawned, opened, filled, paths, last: () => posted[posted.length - 1] }
}

const start = async ($: Engine) => { await $.session.start({ cwd: '/tmp', surface: 'terminal', isInteractive: true }) }
const text = (r: unknown) => { const res = (r as { result?: unknown }).result; return typeof res === 'string' ? res : JSON.stringify(res) }
const PANE = (bodyColumns: number, bodyRows: number, isFocused = true) => ({ plugin: 'graphx-mod', component: 'Pane' as const, requestId: 'graphx', props: { title: 'GraphX', isFocused, bodyColumns, placement: 'dock' as const, scroll: { offset: 0, bodyRows }, view: {} } })

describe('capacidades del terminal', () => {
  test('se deducen del entorno, con su motivo', async () => {
    expect(detectCaps({ NO_COLOR: '1', TERM: 'xterm-256color' }).color).toBe('mono')
    expect(detectCaps({ COLORTERM: 'truecolor', TERM: 'xterm-256color' }).color).toBe('truecolor')
    expect(detectCaps({ TERM: 'xterm-256color' }).color).toBe('256')
    expect(detectCaps({ TERM: 'xterm' }).color).toBe('16')
    expect(detectCaps({ TERM: 'linux' }).glyphs).toBe('basic')
    expect(detectCaps({ TERM: 'dumb' })).toMatchObject({ color: 'mono', glyphs: 'ascii', braille: false })
    expect(detectCaps({ TERM_PROGRAM: 'ghostty', TERM: 'xterm-ghostty' }).images).toBe('kitty')
    expect(detectCaps({ TERM_PROGRAM: 'ghostty', TMUX: '/tmp/t', TERM: 'tmux-256color' })).toMatchObject({ images: 'none', mux: 'tmux' })
    expect(detectCaps({ KITTY_WINDOW_ID: '1', SSH_CONNECTION: 'a b c d', TERM: 'xterm-kitty' })).toMatchObject({ images: 'kitty', fps: 4, remote: true })
    expect(detectCaps({ TERM_PROGRAM: 'libghostty', TERM: 'xterm-256color' })).toMatchObject({ images: 'kitty', color: 'truecolor' })
    expect(detectCaps({ TERM_PROGRAM: 'Terax', TERAX_KITTY_GRAPHICS: '1' }).images).toBe('kitty')
    expect(detectCaps({ TERM_PROGRAM: 'Terax', KITTY_WINDOW_ID: '1' }).images).toBe('none')
    expect(detectCaps({ TERM: 'xterm-256color', CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '1' }).images).toBe('kitty')
    expect(detectCaps({ TERM: 'screen-256color', CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '1' }).images).toBe('none')
    expect(detectCaps({ TERM: 'xterm-256color', COLORTERM: 'truecolor' }, { claudeTheme: 'dark-ansi' }).color).toBe('16')
    expect(detectCaps({ COLORFGBG: '0;15' }).theme).toBe('light')
    expect(detectCaps({}, { claudeTheme: 'light-daltonized' }).theme).toBe('light')
    expect(detectCaps({}, { fullscreen: true }).pointer).toBe(true)
    expect(detectCaps({ TERM: 'xterm' }).why.length).toBeGreaterThan(2)
    expect(withOverrides(detectCaps({ COLORTERM: 'truecolor' }), { glyphs: 'ascii', motion: 'off' })).toMatchObject({ glyphs: 'ascii', braille: false, motion: 'off' })
  })
})

describe('Mermaid de ida y vuelta', () => {
  test('recoge las anotaciones de GraphX por pieza, arista y raíz', async () => {
    const a = annotations('flowchart LR\n  web e1@--> api\n  api@{ shape: hex, heat: 85, owner: pagos }\n  e1@{ rate: 900 }\n  %% @gx { "fx": "vivid", "owners": {} }\n  %% @gx api { "blocks": [] }')
    expect(a.nodes.api).toEqual(['heat', 'owner', 'blocks'])
    expect(a.edges.e1).toEqual(['rate'])
    expect(a.root).toEqual(['fx', 'owners'])
    expect(a.comments).toBe(2)
  })
  test('exporta el objetivo cero y conserva las variaciones negativas', () => {
    const { text } = toMermaid({ nodes: [
      { id: 'm', label: 'Meta', shape: 'bullet', value: -2, target: 0 },
      { id: 'd', label: 'Cambio', shape: 'diverging', parts: [{ label: 'Web', value: -3 }] }
    ], edges: [] })
    expect(text).toContain('target: 0')
    expect(text).toContain('"shape":"bullet"')
    expect(text).toContain('"value":-3')
    expect(text).toContain('"shape":"diverging"')
  })
  test('un panel de datos viaja entero en su anotación', () => {
    const { text } = toMermaid({ nodes: [{ id: 'l', label: 'Latencia', shape: 'timeseries', unit: 'ms', step: '5m', series: [{ label: 'p95', values: [120, null, 180] }], bands: [{ from: 1, to: 2 }] }, { id: 'a', label: 'API', items: [1] }], edges: [] })
    for (const k of ['"shape":"timeseries"', '"step":"5m"', '"series":[{"label":"p95","values":[120,null,180]}]', '"bands":[{']) expect(text).toContain(k)
    expect(text).not.toContain('"items"')
  })
  test('expresa un JSON de GraphX como Mermaid con sus datos', async () => {
    const r = toMermaid({ title: 'Pagos', lanes: [{ id: 'b', label: 'Borde' }], nodes: [{ id: 'api-gw', label: 'API', lane: 'b', heat: 120, spark: [1, 2, 3], blocks: [{ type: 'text', text: 'x' }] }, { id: 'k', label: 'KPI', shape: 'kpi', value: 3 }], edges: [{ id: 'e1', from: 'api-gw', to: 'k', rate: 300, kind: 'event' }], fx: 'neon' })
    expect(r.type).toBe('flowchart')
    expect(r.text).toContain('api_gw@{ label: "API", heat: 120, spark: "1 2 3" }')
    expect(r.text).toContain('subgraph lane_b ["Borde"]')
    expect(r.text).toContain('api_gw e1@-.-> k')
    expect(r.text).toContain('e1@{ rate: 300, kind: "event" }')
    expect(r.text).toContain('%% @gx k {"shape":"kpi"')
    expect(r.text).toContain('%% @gx {"fx":"neon"}')
    const sq = toMermaid({ graphTab: false, nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B', shape: 'datastore' }], flows: [{ id: 'f', participants: ['a', 'b'], messages: [{ from: 'a', to: 'b', label: 'hola', kind: 'sync' }, { from: 'b', to: 'a', label: 'ok', kind: 'return' }] }] })
    expect(sq.type).toBe('sequenceDiagram')
    expect(sq.text).toContain('a->>b: hola')
    expect(sq.text).toContain('b-->>a: ok')
  })
})

describe('el esquema', () => {
  test('sigue las flechas y saca las calles de sus piezas cuando la escena no las lista', async () => {
    const n = (i: string, x: number, y: number, extra: Record<string, unknown> = {}) => ({ i, l: i, x, y, w: 10, h: 10, d: 0, ...extra })
    const scene = {
      mode: 'graph', dir: 'right',
      nodes: [n('hoja', 0, 0), n('raiz', 50, 50), n('rama', 20, 90)],
      edges: [{ i: 'e1', a: 'raiz', b: 'rama', p: [] }, { i: 'e2', a: 'rama', b: 'hoja', p: [] }]
    } as any
    expect(outlineRows(scene, null).map(r => r.id)).toEqual(['raiz', 'rama', 'hoja'])
    const git = {
      mode: 'git', dir: 'right', lanes: [],
      nodes: [n('branch:main', 0, 0, { g: 1, ln: 1, o: 1, k: 2 }), n('c2', 40, 0, { p: 'branch:main', la: 'branch:main' }), n('c1', 10, 0, { p: 'branch:main', la: 'branch:main' })],
      edges: []
    } as any
    const rows = outlineRows(git, null)
    expect(rows.map(r => r.id)).toEqual(['§branch:main', 'c1', 'c2'])
    expect(rows[0]!.lane).toBe('branch:main')
  })
})

describe('herramientas', () => {
  test('reference y capabilities explican el formato y el terminal', async ($, on) => {
    fakeServer(on, { TERM_PROGRAM: 'ghostty', TERM: 'xterm-ghostty', LANG: 'es_ES.UTF-8' })
    await start($)
    expect(text(await $.tool.call({ tool: 'mcp__graphx-mod__reference' } as never))).toContain('%% @gx')
    const caps = text(await $.tool.call({ tool: 'mcp__graphx-mod__capabilities' } as never))
    expect(caps).toContain('sequenceDiagram')
    expect(caps).toContain('imágenes kitty')
    expect(caps).toContain('blast')
  })

  test('show publica el tablero, arranca el servidor una vez y devuelve lo pintado', async ($, on) => {
    const srv = fakeServer(on)
    await start($)
    const r = await $.tool.call({ tool: 'mcp__graphx-mod__show', mermaid: 'flowchart LR\n web --> api', title: 'Tienda', fx: 'neon' } as never)
    expect(srv.spawned.length).toBe(1)
    expect(srv.spawned[0]?.[1]).toMatch(/server\/live\.mjs$/)
    expect(srv.last()?.board).toMatchObject({ source: { kind: 'mermaid', text: 'flowchart LR\n web --> api' }, title: 'Tienda', fx: 'neon' })
    expect(text(r)).toContain('Pintado')
    expect(text(r)).toContain('efectos: heat particles')
    expect(text(r)).toContain('gateway «API Gateway»')
    await $.tool.call({ tool: 'mcp__graphx-mod__patch', add: { nodes: [{ id: 'cache', label: 'Caché' }] } } as never)
    expect(srv.spawned.length).toBe(1)
    expect(srv.last()?.board?.patches).toEqual([{ add: { nodes: [{ id: 'cache', label: 'Caché' }] } }])
    expect(text(await $.tool.call({ tool: 'mcp__graphx-mod__show', mermaid: 'graph TD; a-->b', spec: { nodes: [] } } as never))).toContain('exactamente una fuente')
  })

  test('data acumula los datos en vivo y replace empieza de cero', async ($, on) => {
    const srv = fakeServer(on)
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { nodes: [{ id: 'api', label: 'API' }] } } as never)
    await $.tool.call({ tool: 'mcp__graphx-mod__data', nodes: { api: { heat: 300 } }, edges: { e1: { rate: 90 } } } as never)
    await $.tool.call({ tool: 'mcp__graphx-mod__data', nodes: { api: { alert: 'crit' } } } as never)
    expect(srv.last()?.board?.data).toEqual({ nodes: { api: { heat: 300, alert: 'crit' } }, edges: { e1: { rate: 90 } } })
    const r = await $.tool.call({ tool: 'mcp__graphx-mod__data', replace: true, nodes: { db: { progress: 0.5 } } } as never)
    expect(srv.last()?.board?.data).toEqual({ nodes: { db: { progress: 0.5 } }, edges: {} })
    expect(text(r)).toContain('Datos en vivo: 1 pieza')
  })

  test('guide mueve el recorrido y la vista: flujos, impacto, equipos y línea de tiempo', async ($, on) => {
    const srv = fakeServer(on)
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { nodes: [{ id: 'web' }, { id: 'api' }] } } as never)
    await $.tool.call({ tool: 'mcp__graphx-mod__guide', steps: [{ title: 'Entra', nodes: ['web'] }, { title: 'Sale', nodes: ['api'], signs: [{ at: 'api', text: 'Aquí falla' }] }], go: 2 } as never)
    expect(srv.last()?.board?.guide).toMatchObject({ at: 1 })
    expect((srv.last()?.board?.signs as { step?: number }[])[0]?.step).toBe(1)
    await $.tool.call({ tool: 'mcp__graphx-mod__guide', flow: 'f1', blast: 'api', owners: ['pagos'], timeline: '13:00' } as never)
    expect(srv.last()?.board?.view).toMatchObject({ flow: 'f1', blast: 'api', owners: ['pagos'], timeline: '13:00' })
  })

  test('guide elige entre los recorridos del diagrama, y R pasa al siguiente en el lienzo', async ($, on) => {
    const srv = fakeServer(on)
    await start($)
    const tours = [{ id: 'partes', title: 'Las partes', question: '¿Qué hay?', steps: [{ title: 'Una' }, { title: 'Dos' }] }, { id: 'viaje', title: 'El viaje', question: '¿Cómo llega?', steps: [{ title: 'Sale' }, { title: 'Cruza' }, { title: 'Llega' }] }]
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { nodes: [{ id: 'web' }], tours } } as never)
    const guide = () => srv.last()?.board?.guide
    expect(text(await $.tool.call({ tool: 'mcp__graphx-mod__guide', tour: 'viaje' } as never))).toContain('¿Cómo llega?')
    expect(guide()).toMatchObject({ pick: 1, at: 0 })
    await $.tool.call({ tool: 'mcp__graphx-mod__guide', go: 3 } as never)
    expect(guide()).toMatchObject({ pick: 1, at: 2 })
    await $.tool.call({ tool: 'mcp__graphx-mod__guide', tour: 1 } as never)
    expect(guide()).toMatchObject({ pick: 0, at: 0 })
    const ui = await $.ui.mount({ ...PANE(110, 32), surface: 'terminal' })
    await ui.advance(1500)
    await ui.key({ key: 'R', in: 'canvas' })
    await ui.advance(400)
    expect(guide()).toMatchObject({ pick: 1, at: 0 })
    await ui.unmount()
    /* con pasos de Claude, los del diagrama dejan de contar */
    await $.tool.call({ tool: 'mcp__graphx-mod__guide', steps: [{ title: 'Solo este' }], go: 1 } as never)
    expect(guide().pick).toBeUndefined()
  })

  test('signs añade, sustituye y quita carteles', async ($, on) => {
    const srv = fakeServer(on)
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { nodes: [{ id: 'web' }] } } as never)
    const r = await $.tool.call({ tool: 'mcp__graphx-mod__signs', put: [{ at: 'nope', text: 'Ancla rota' }, { text: 'Suelto', tone: 'bogus' }], banner: { text: 'Hola' } } as never)
    expect((srv.last()?.board?.signs as { id: string; tone: string }[]).map(s => s.id)).toEqual(['c1', 'c2'])
    expect(text(r)).toContain('c1→nope')
  })

  test('convert recoge las anotaciones de Mermaid y export escribe Mermaid', async ($, on) => {
    fakeServer(on)
    await start($)
    const c = text(await $.tool.call({ tool: 'mcp__graphx-mod__convert', mermaid: 'flowchart LR\n a@{ heat: 3 }\n%% @gx { "fx": "vivid" }' } as never))
    expect(c).toContain('1 en @{…}, 1 comentarios %% @gx')
    expect(c).toContain('pieza a: heat')
    expect(text(await $.tool.call({ tool: 'mcp__graphx-mod__convert', spec: { nodes: [{ id: 'a' }] } } as never))).toContain('```mermaid')
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { nodes: [{ id: 'web' }] } } as never)
    expect(text(await $.tool.call({ tool: 'mcp__graphx-mod__export' } as never))).toContain('%% @gx')
  })

  test('view enseña la captura del motor y el panel del terminal en texto', async ($, on) => {
    fakeServer(on)
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { nodes: [{ id: 'web' }] } } as never)
    const r = await $.tool.call({ tool: 'mcp__graphx-mod__view', text: true, cols: 110, rows: 30 } as never)
    expect(Array.isArray((r as { result?: unknown }).result)).toBe(true)
    expect(text(r)).toContain('"type":"image"')
    expect(text(r)).toContain('Checkout')
  })
})

describe('el panel', () => {
  test('en el terminal es el lienzo y en el escritorio el SVG del motor', async ($, on) => {
    fakeServer(on)
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { nodes: [{ id: 'web' }] } } as never)
    for (const surface of ['terminal', 'desktop'] as const) {
      const ui = await $.ui.mount({ ...PANE(120, 36), surface })
      await ui.advance(2000)
      if (surface === 'terminal') expect(await ui.find({ type: 'Text', text: /Checkout de la tienda/, in: 'canvas' })).toBeDefined()
      else { expect(await ui.find({ type: 'Svg' })).toBeDefined(); await ui.press({ key: 'cells' }) }
      await ui.unmount()
    }
    const ui = await $.ui.mount({ ...PANE(80, 30), surface: 'mobile' })
    expect(await ui.find({ type: 'Svg' })).toBeDefined()
    await ui.unmount()
  })

  test('a cada tamaño su vista: esquema en lo estrecho, panel lateral en lo ancho', async ($, on) => {
    fakeServer(on)
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { nodes: [{ id: 'web' }] } } as never)
    for (const [w, h] of [[30, 10], [56, 20], [100, 30], [170, 44]] as const) {
      const ui = await $.ui.mount({ ...PANE(w, h), surface: 'terminal' })
      await ui.advance(2000)
      const drawn = JSON.stringify(await ui.drawn({ in: 'canvas' }))
      expect(drawn.length).toBeLessThan(100000)
      if (w <= 56) { expect(drawn).toContain('CLIENTES'); expect(drawn).not.toContain('┆') }
      if (w >= 170) expect(drawn).toContain('LATENCIA P95')
      await ui.unmount()
    }
  })

  test('con 16 colores, sin color y en ASCII sigue dibujando', async ($, on) => {
    fakeServer(on, { TERM: 'xterm' })
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { nodes: [{ id: 'web' }] } } as never)
    for (const caps of ['color=16', 'color=mono glyphs=ascii', 'glyphs=basic theme=light']) {
      await $.command.run({ command: 'graphx-mod', args: `caps ${caps}`, presentation: { isFullscreen: true, columns: 120 } } as never)
      const ui = await $.ui.mount({ ...PANE(120, 36), surface: 'terminal' })
      await ui.advance(2000)
      expect(await ui.find({ type: 'Text', text: /Checkout/, in: 'canvas' })).toBeDefined()
      if (caps.includes('ascii')) expect(JSON.stringify(await ui.drawn({ in: 'canvas' }))).not.toMatch(/[╭╮╰╯▶●]/)
      await ui.unmount()
    }
  })

  test('el lienzo responde al teclado: pieza, detalle, impacto, búsqueda, vista y ayuda', async ($, on) => {
    const srv = fakeServer(on)
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { nodes: [{ id: 'web' }] } } as never)
    const ui = await $.ui.mount({ ...PANE(170, 44), surface: 'terminal' })
    await ui.advance(2000)
    await ui.key({ key: 'tab', in: 'canvas' })
    expect(srv.paths).toContain('/detail')
    await ui.key({ key: 'c', in: 'canvas' })
    expect(JSON.stringify(await ui.drawn({ in: 'canvas' }))).toContain('afectadas')
    await ui.key({ key: '/', in: 'canvas' })
    for (const ch of 'pago') await ui.key({ key: ch, in: 'canvas' })
    await ui.key({ key: 'return', in: 'canvas' })
    expect(srv.uiCalls).toContainEqual({ search: 'pago' })
    await ui.key({ key: '2', in: 'canvas' })
    expect(srv.uiCalls).toContainEqual({ depth: 1 })
    await ui.key({ key: 'y', in: 'canvas' })
    await ui.advance(2000)
    await ui.key({ key: '?', in: 'canvas' })
    expect(await ui.find({ type: 'Text', text: /Teclas del lienzo/, in: 'canvas' })).toBeDefined()
    await ui.key({ key: '?', in: 'canvas' })
    await ui.key({ key: 'q', in: 'canvas' })
    expect(srv.filled.join(' ')).toContain('en el diagrama de GraphX')
    await ui.unmount()
  })

  test('presentación: el recorrido paso a paso, automático si el diagrama no trae uno', async ($, on) => {
    fakeServer(on)
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', mermaid: 'sequenceDiagram\n a->>b: hola' } as never)
    const ui = await $.ui.mount({ ...PANE(110, 32), surface: 'terminal' })
    await ui.advance(1500)
    await ui.key({ key: 'r', in: 'canvas' })
    await ui.key({ key: 'n', in: 'canvas' })
    await ui.key({ key: 'right', in: 'canvas' })
    const drawn = JSON.stringify(await ui.drawn({ in: 'canvas' }))
    expect(drawn).toContain('3/')
    expect(drawn).toContain('r sale')
    expect(drawn).toContain('GET /login')
    await ui.key({ key: 'R', in: 'canvas' })
    expect(JSON.stringify(await ui.drawn({ in: 'canvas' }))).not.toContain('r sale')
    await ui.unmount()
  })

  test('/graphx-mod present sobre un panel ya abierto y usado entra en la presentación a la primera', async ($, on) => {
    fakeServer(on)
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { nodes: [{ id: 'web' }] } } as never)
    const ui = await $.ui.mount({ ...PANE(110, 32), surface: 'terminal' })
    await ui.advance(1500)
    await ui.key({ key: 's', in: 'canvas' })
    expect(JSON.stringify(await ui.drawn({ in: 'canvas' }))).not.toContain('r sale')
    await $.command.run({ command: 'graphx-mod', args: 'present', presentation: { isFullscreen: true, columns: 120 } } as never)
    await ui.advance(300)
    expect(JSON.stringify(await ui.drawn({ in: 'canvas' }))).toContain('r sale')
    await ui.unmount()
  })

  test('en el árbol, q pregunta por la fila y d no se come las flechas', async ($, on) => {
    const srv = fakeServer(on)
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', paths: ['src/app.ts', 'src/lib/a.ts', 'README.md'] } as never)
    const ui = await $.ui.mount({ ...PANE(110, 32), surface: 'terminal' })
    await ui.advance(1500)
    const cursorRow = async () => JSON.stringify(await ui.drawn({ in: 'canvas' })).split('❯')[1]?.slice(0, 80) ?? ''
    const first = await cursorRow()
    await ui.key({ key: 'd', in: 'canvas' })
    await ui.key({ key: 'j', in: 'canvas' })
    expect(await cursorRow()).not.toBe(first)
    await ui.key({ key: 'q', in: 'canvas' })
    expect(srv.filled.length).toBe(1)
    await ui.unmount()
  })

  test('con el panel enfocado, la barra de atajos maneja el lienzo sin ratón', async ($, on) => {
    fakeServer(on)
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { nodes: [{ id: 'web' }] } } as never)
    let ui = await $.ui.mount({ ...PANE(120, 36, false), surface: 'terminal' })
    expect(await ui.find({ type: 'Button', key: 'k-r' })).toBeUndefined()
    await ui.unmount()
    ui = await $.ui.mount({ ...PANE(120, 36, true), surface: 'terminal' })
    await ui.advance(1500)
    expect(await ui.findAll({ type: 'Button' })).toHaveLength(26)
    await ui.press({ key: 'k-r' })
    expect(JSON.stringify(await ui.drawn({ in: 'canvas' }))).toContain('r sale')
    await ui.press({ key: 'k-n' })
    expect(JSON.stringify(await ui.drawn({ in: 'canvas' }))).toMatch(/2\/\d+/)
    await ui.unmount()
  })

  test('en el esquema el cursor recorre piezas, conexiones y carriles', async ($, on) => {
    fakeServer(on)
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { nodes: [{ id: 'web' }] } } as never)
    const ui = await $.ui.mount({ ...PANE(56, 30), surface: 'terminal' })
    await ui.advance(2000)
    const cursorRow = async () => JSON.stringify(await ui.drawn({ in: 'canvas' })).split('❯')[1]?.slice(0, 120) ?? ''
    const seen = new Set<string>()
    for (let i = 0; i < 6; i++) { await ui.key({ key: 'down', in: 'canvas' }); seen.add(await cursorRow()) }
    expect(seen.size).toBeGreaterThan(4)
    await ui.unmount()
  })

  test('las secuencias, los gantt y los árboles se dibujan y se navegan', async ($, on) => {
    fakeServer(on)
    await start($)
    for (const [src, re] of [[{ mermaid: 'sequenceDiagram\n a->>b: hola' }, /Proveedor de identidad/], [{ mermaid: 'gantt\n title x' }, /Prototipo/], [{ paths: ['src/app.ts', 'README.md'] }, /repo/]] as const) {
      await $.tool.call({ tool: 'mcp__graphx-mod__show', ...src } as never)
      const ui = await $.ui.mount({ ...PANE(110, 32), surface: 'terminal' })
      await ui.advance(2000)
      expect(await ui.find({ type: 'Text', text: re, in: 'canvas' })).toBeDefined()
      await ui.key({ key: 'down', in: 'canvas' })
      await ui.key({ key: 'f', in: 'canvas' })
      await ui.advance(1200)
      await ui.unmount()
    }
  })

  test('los bloques mermaid de las respuestas se dibujan con GraphX', async ($, on) => {
    fakeServer(on)
    on('session.append', (_$, e) => ({ message: e.message, uuid: 'u1' }))
    on('ui.invalidate', () => ({ value: undefined }))
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { nodes: [{ id: 'web' }] } } as never)
    for (const surface of ['terminal', 'desktop'] as const) {
      const ui = await $.ui.mount({ plugin: 'graphx-mod', surface, component: 'AssistantMessage', requestId: 'm1', props: { text: 'Así queda:\n\n```mermaid\nflowchart LR\n a --> b\n```\n\nY ya.', isFirstOfReply: true } })
      if (surface === 'terminal') expect(await ui.find({ type: 'Client' })).toBeDefined()
      else expect(await ui.find({ type: 'Svg' })).toBeDefined()
      expect(await ui.find({ type: 'Markdown' })).toBeDefined()
      await ui.unmount()
    }
  })

  test('la imagen usa píxeles directos, cabe en el panel y deja cambiar a medios bloques o al lienzo', async ($, on) => {
    const server = fakeServer(on, { TERM_PROGRAM: 'libghostty', TERM: 'xterm-256color' })
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { nodes: [{ id: 'web' }] } } as never)
    await $.command.run({ command: 'graphx-mod', args: 'image', presentation: { isFullscreen: true, columns: 120 } } as never)
    const ui = await $.ui.mount({ ...PANE(100, 30), surface: 'terminal' })
    expect(await ui.find({ type: 'Image' })).toMatchObject({ props: { source: { width: 2, height: 8, rgba: btoa('\xff'.repeat(64)) }, columns: 14, rows: 27 } })
    expect(server.paths).toContain('/terminal-image')
    expect(server.paths).not.toContain('/png')
    await ui.press({ key: 'raster' })
    expect(await ui.find({ type: 'Raster' })).toBeDefined()
    await ui.press({ key: 'cells' })
    expect(await ui.find({ type: 'Client' })).toBeDefined()
    await ui.unmount()
  })

  test('si falla la imagen nativa, abre los medios bloques y conserva el recorrido interactivo', async ($, on) => {
    const server = fakeServer(on, { TERM: 'xterm-kitty' }, { native: false, raster: true })
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { nodes: [{ id: 'web' }] } } as never)
    await $.command.run({ command: 'graphx-mod', args: 'image', presentation: { isFullscreen: true, columns: 120 } } as never)
    const ui = await $.ui.mount({ ...PANE(100, 30), surface: 'terminal' })
    expect(server.paths).toContain('/terminal-image')
    expect(await ui.find({ type: 'Raster' })).toBeDefined()
    await $.command.run({ command: 'graphx-mod', args: 'present', presentation: { isFullscreen: true, columns: 120 } } as never)
    expect(await ui.find({ type: 'Client' })).toBeDefined()
    await ui.unmount()
  })

  test('las llamadas a las herramientas se ven como una fila corta', async ($, on) => {
    fakeServer(on)
    await start($)
    for (const surface of ['terminal', 'desktop'] as const) {
      const ui = await $.ui.mount({ plugin: 'graphx-mod', surface, component: 'ToolUse', requestId: 't1', props: { tool_use_id: 't1', tool: 'mcp__graphx-mod__show', input: { mermaid: 'flowchart LR\n a --> b' }, isRunning: false, isErrored: false, isInterrupted: false, output: 'GraphX · rev 1\nPintado: 2 piezas' } as never })
      expect(await ui.find({ type: 'Text', text: /dibuja un flowchart de Mermaid/ })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /Pintado: 2 piezas/ })).toBeDefined()
      await ui.unmount()
    }
  })

  test('/graphx-mod caps enseña lo detectado y lo deja forzar', async ($, on) => {
    fakeServer(on, { TERM: 'xterm-256color', TMUX: '/tmp/x' })
    await start($)
    const r = await $.command.run({ command: 'graphx-mod', args: 'caps', presentation: { isFullscreen: true, columns: 120 } } as never)
    expect(JSON.stringify(r)).toContain('color 256')
    expect(JSON.stringify(r)).toContain('tmux')
    const r2 = await $.command.run({ command: 'graphx-mod', args: 'caps color=mono motion=off', presentation: { isFullscreen: true, columns: 120 } } as never)
    expect(JSON.stringify(r2)).toContain('color mono')
    /* sin LANG ni idioma de Claude Code: inglés; lang=es lo fuerza */
    expect(JSON.stringify(await $.command.run({ command: 'graphx-mod', args: 'caps color=rojo', presentation: { isFullscreen: true, columns: 120 } } as never))).toContain("I don't understand")
    const r3 = await $.command.run({ command: 'graphx-mod', args: 'caps lang=es', presentation: { isFullscreen: true, columns: 120 } } as never)
    expect(JSON.stringify(r3)).toContain('idioma es')
    expect(JSON.stringify(await $.command.run({ command: 'graphx-mod', args: 'caps color=rojo', presentation: { isFullscreen: true, columns: 120 } } as never))).toContain('no entiendo')
  })

  test('el idioma: la opción del mod, el de Claude Code, LANG; inglés si nada lo dice', async () => {
    expect(pickLang({}).lang).toBe('en')
    expect(pickLang({ env: { LANG: 'es_ES.UTF-8' } }).lang).toBe('es')
    expect(pickLang({ claude: 'Spanish', env: { LANG: 'en_US.UTF-8' } }).lang).toBe('es')
    expect(pickLang({ claude: 'English', env: { LANG: 'es_ES.UTF-8' } }).lang).toBe('en')
    expect(pickLang({ option: 'en', claude: 'español' }).lang).toBe('en')
    expect(pickLang({ option: 'auto', claude: 'Japanese', env: { LANG: 'fr_FR.UTF-8' } }).lang).toBe('en')
  })

  test('en inglés: la ayuda, la barra de atajos y el panel vacío', async ($, on) => {
    fakeServer(on, { TERM_PROGRAM: 'iTerm.app', COLORTERM: 'truecolor', LANG: 'en_US.UTF-8' })
    await start($)
    const h = JSON.stringify(await $.command.run({ command: 'graphx-mod', args: 'help', presentation: { isFullscreen: true, columns: 120 } } as never))
    expect(h).toContain('the panel with the diagram')
    expect(h).toContain('/graphx help')
    const empty = await $.ui.mount({ ...PANE(120, 30), surface: 'terminal' })
    expect(JSON.stringify(await empty.drawn())).toContain('Ask Claude for a diagram')
    await empty.unmount()
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { nodes: [{ id: 'web' }] } } as never)
    const ui = await $.ui.mount({ ...PANE(120, 36, true), surface: 'terminal' })
    await ui.advance(1500)
    const bar = JSON.stringify(await ui.findAll({ type: 'Button' }))
    expect(bar).toContain('present')
    expect(bar).not.toContain('presentar')
    await ui.press({ key: 'k-r' })
    expect(JSON.stringify(await ui.drawn({ in: 'canvas' }))).toContain('r exits')
    await ui.unmount()
  })
})

describe('paneles de datos', () => {
  const show = async ($: Engine, on: On, env?: Record<string, string>) => {
    fakeServer(on, env)
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { title: 'Tablero de un servicio', nodes: [] } } as never)
    const ui = await $.ui.mount({ ...PANE(150, 60), surface: 'terminal' })
    await ui.advance(2000)
    const drawn = JSON.stringify(await ui.drawn({ in: 'canvas' }))
    await ui.unmount()
    return drawn
  }
  test('cada panel se lee en el terminal: series, umbrales, estados y registro', async ($, on) => {
    const drawn = await show($, on)
    for (const k of ['p95 ', '260 ms', '◆ 99,21%  ↓ 0,7%', '14:52:03', 'Pasarela']) expect(drawn).toContain(k)
    expect(drawn).toMatch(/[▁▂▃▄▅▆▇]{3}/)
  })
  test('en ASCII, sin bloques ni marcas Unicode', async ($, on) => {
    const drawn = await show($, on, { TERM: 'dumb' })
    expect(drawn).toContain('x 99,21%')
    expect(drawn).not.toMatch(/[▁▂▃▄▅▆▇█░▒▓─◆▲▼✓●]/)
  })
  test('si el panel es estrecho se acorta el dibujo, no la cifra', () => {
    const wide = [{ t: 'p95 ▁▁▂▂▃▃▄▄▅▅ 260 ms' }], narrow = [[{ t: 'p95 260 ms' }]]
    expect(panelFit(wide, narrow, 40)).toBe(wide)
    expect(panelFit(wide, narrow, 12)).toBe(narrow[0]!)
    expect(panelFit(wide, undefined, 5)).toBe(wide)
  })
})

describe('UML y PlantUML', () => {
  test('show acepta PlantUML como texto, como .puml y en un bloque ```plantuml de un .md', async ($, on) => {
    const srv = fakeServer(on)
    await start($)
    const r = await $.tool.call({ tool: 'mcp__graphx-mod__show', plantuml: '@startuml\nclass A\nB --|> A\n@enduml' } as never)
    expect(srv.last()?.board?.source).toEqual({ kind: 'plantuml', text: '@startuml\nclass A\nB --|> A\n@enduml' })
    expect(text(r)).toContain('Pintado (PlantUML class)')
    await $.tool.call({ tool: 'mcp__graphx-mod__show', file: '/tmp/modelo.puml' } as never)
    expect(srv.last()?.board?.source).toMatchObject({ kind: 'plantuml', text: expect.stringContaining('A <|-- B') })
    await $.tool.call({ tool: 'mcp__graphx-mod__show', file: '/tmp/diseno.md' } as never)
    expect(srv.last()?.board?.source).toEqual({ kind: 'plantuml', text: '@startuml\nclass A\n@enduml\n' })
    expect(text(await $.tool.call({ tool: 'mcp__graphx-mod__show', plantuml: '@startuml\n@enduml', spec: { nodes: [] } } as never))).toContain('exactamente una fuente: spec, mermaid, plantuml')
  })

  test('convert pasa PlantUML a GraphX con su tipo y sus avisos línea a línea', async ($, on) => {
    fakeServer(on)
    await start($)
    const c = text(await $.tool.call({ tool: 'mcp__graphx-mod__convert', plantuml: '@startuml\nclass A\nskinparam raro\n@enduml' } as never))
    expect(c).toContain('PlantUML class → GraphX')
    expect(c).toContain('"rels":["generalization"]')
    expect(c).toContain('línea 3')
    expect(c).toContain('"rel":"generalization"')
  })

  test('las llamadas con PlantUML se ven como una fila corta y la referencia lo explica', async ($, on) => {
    fakeServer(on)
    await start($)
    const ui = await $.ui.mount({ plugin: 'graphx-mod', surface: 'terminal', component: 'ToolUse', requestId: 't1', props: { tool_use_id: 't1', tool: 'mcp__graphx-mod__show', input: { plantuml: '@startuml\nclass A\n@enduml' }, isRunning: false, isErrored: false, isInterrupted: false, output: 'GraphX · rev 1\nPintado (PlantUML class): 1 piezas' } as never })
    expect(await ui.find({ type: 'Text', text: /dibuja un PlantUML \(3 líneas\)/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Pintado \(PlantUML class\)/ })).toBeDefined()
    await ui.unmount()
    const ref = text(await $.tool.call({ tool: 'mcp__graphx-mod__reference' } as never))
    for (const k of ['plantuml:', '## UML', 'generalization', 'stereotype', '"line": "solid|dashed|dotted"', 'history-deep']) expect(ref).toContain(k)
    expect(text(await $.tool.call({ tool: 'mcp__graphx-mod__capabilities' } as never))).toContain('- plantuml —')
  })

  test('un diagrama de clases en el terminal: estereotipos, cifras por miembro, puntas de cada relación y multiplicidades', async ($, on) => {
    fakeServer(on)
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { title: 'Pedidos · diagrama de clases', nodes: [] } } as never)
    const ui = await $.ui.mount({ ...PANE(130, 44), surface: 'terminal' })
    await ui.advance(2000)
    await ui.key({ key: 'z', in: 'canvas' })
    const drawn = JSON.stringify(await ui.drawn({ in: 'canvas' }))
    for (const k of ['«aggregate root»', '«layer» tienda.dominio', 'cc 12', '▷', '◆', '◇', '›', '1..*']) expect(drawn).toContain(k)
    await ui.unmount()
  })

  test('en ASCII, el UML sigue leyéndose: << >>, > y <> en vez de « » ▷ ◆', async ($, on) => {
    fakeServer(on, { TERM: 'dumb' })
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { title: 'Pedidos · diagrama de clases', nodes: [] } } as never)
    const a = await $.ui.mount({ ...PANE(130, 44), surface: 'terminal' })
    await a.advance(2000)
    await a.key({ key: 'z', in: 'canvas' })
    const ascii = JSON.stringify(await a.drawn({ in: 'canvas' }))
    for (const k of ['<<aggregate root>>', '<<use>>', '<>']) expect(ascii).toContain(k)
    expect(ascii).not.toMatch(/[«»▷◆◇›]/)
    await a.unmount()
  })

  test('una máquina de estados: estados redondeados con sus actividades, historia, fin de flujo y trazo punteado', async ($, on) => {
    fakeServer(on)
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', spec: { title: 'Pedido · máquina de estados', nodes: [] } } as never)
    const ui = await $.ui.mount({ ...PANE(120, 60), surface: 'terminal' })
    await ui.advance(2000)
    await ui.key({ key: 'z', in: 'canvas' })
    const drawn = JSON.stringify(await ui.drawn({ in: 'canvas' }))
    for (const k of ['entry / reservar stock', 'Ⓗ', '⊗', 'abandonado', '┊']) expect(drawn).toContain(k)
    await ui.unmount()
  })

  test('el PlantUML convertido se dibuja como el UML del JSON', async ($, on) => {
    fakeServer(on)
    await start($)
    await $.tool.call({ tool: 'mcp__graphx-mod__show', plantuml: '@startuml\nclass A\n@enduml' } as never)
    const ui = await $.ui.mount({ ...PANE(120, 36), surface: 'terminal' })
    await ui.advance(2000)
    expect(await ui.find({ type: 'Text', text: /PlantUML|plantuml/, in: 'canvas' })).toBeDefined()
    await ui.unmount()
  })

  test('GraphX → Mermaid conserva el símbolo, tamaño y módulo en las anotaciones', () => {
    const icons = toMermaid({ nodes: [{ id: 'api', label: 'API', kind: 'service', icon: 'server', iconSize: 24, iconColor: '#27abbc', iconEffect: 'sonar', finish: '3d', module: 'Pedidos' }], edges: [] }, { lang: 'es' })
    for (const k of ['"icon":"server"', '"iconSize":24', '"iconColor":"#27abbc"', '"iconEffect":"sonar"', '"finish":"3d"', '"module":"Pedidos"']) expect(icons.text).toContain(k)
  })

  test('GraphX → Mermaid: un diagrama de clases sale como classDiagram y el UML de un flowchart dice lo que pierde', async () => {
    const r = toMermaid({ title: 'Tienda', nodes: [
      { id: 'pkg', label: 'dominio', frame: 'package' },
      { id: 'P', parent: 'pkg', label: 'Pedido', shape: 'class', stereotype: 'aggregate root', rows: [{ name: 'id', type: 'UUID', vis: '+', section: 'attr' }, { name: 'total()', type: 'Dinero', vis: '+', section: 'method', static: true, badge: { text: 'cc 3' } }] },
      { id: 'L', parent: 'pkg', label: 'Linea', shape: 'class' }, { id: 'E', label: 'Entidad', shape: 'class', abstract: true }, { id: 'I', label: 'Pagable', shape: 'class', stereotype: 'interface' },
    ], edges: [
      { id: 'g', from: 'P', to: 'E', rel: 'generalization' }, { id: 'r', from: 'P', to: 'I', rel: 'realization' },
      { id: 'c', from: 'P', to: 'L', rel: 'composition', tailLabel: '1', headLabel: '1..*', label: 'líneas' }, { id: 'u', from: 'L', to: 'I', rel: 'usage' },
    ] }, { lang: 'es' })
    expect(r.type).toBe('classDiagram')
    for (const k of ['namespace dominio {', 'class P["Pedido"] {', '<<aggregate root>>', '+total()$ Dinero', '<<abstract>>', 'E <|-- P', 'I <|.. P', 'P "1" *-- "1..*" L : líneas', 'L ..> I : «use»', '%% @gx P']) expect(r.text).toContain(k)
    expect(r.lossy.join(' ')).toContain('badge')
    const f = toMermaid({ nodes: [{ id: 'a', label: 'Web', shape: 'component', stereotype: 'service' }, { id: 'i', label: 'IPago', shape: 'interface' }, { id: 's', label: 'Listo', shape: 'state' }], edges: [{ id: 'p', from: 'a', to: 'i', rel: 'provides' }, { id: 'd', from: 'a', to: 's', rel: 'dependency', line: 'dotted' }] }, { lang: 'en' })
    expect(f.type).toBe('flowchart')
    expect(f.text).toContain('label: "«service»<br>Web"')
    expect(f.text).toContain('a p@--- i')
    expect(f.text).toContain('a d@-.-> s')
    expect(f.text).toContain('%% @gx d {"line":"dotted","head":"open"}')
    expect(f.lossy.join(' ')).toContain('UML shapes (component, interface, state)')
    expect(f.lossy.join(' ')).toContain('dotted lines come out dashed')
  })
})
