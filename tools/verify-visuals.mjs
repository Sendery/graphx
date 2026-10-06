// Structural, numerical and lifecycle checks for the portable renderer and HTML.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';
import scenarios from '../examples/visuals/data.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'graphx-visuals.js'), 'utf8');
const scope = { GraphX: { existingEngine: true } }; scope.globalThis = scope;
vm.runInNewContext(source, scope);
const { model, layout } = scope.GraphX.visuals;
let count = 0;
const check = (name, fn) => { fn(); count++; console.log('  ✓ ' + name); };

check('optional module preserves the existing GraphX namespace', () => assert.equal(scope.GraphX.existingEngine, true));
for (const scenario of scenarios) {
  const m = model(scenario.spec);
  check(scenario.id + ': conserved quantities at every intermediate stage', () => {
    m.nodes.filter(n => m.incoming.get(n.id).length && m.outgoing.get(n.id).length).forEach(n => assert.equal(n.input, n.output));
    const input = m.nodes.filter(n => !m.incoming.get(n.id).length).reduce((s, n) => s + n.output, 0);
    const output = m.nodes.filter(n => !m.outgoing.get(n.id).length).reduce((s, n) => s + n.input, 0);
    assert.equal(input, output);
  });
  check(scenario.id + ': all views have finite nonnegative geometry', () => {
    for (const view of ['network', 'flow', 'trace']) {
      const l = layout(m, view);
      for (const r of l.nodes.values()) for (const k of ['x', 'y', 'w', 'h']) assert.ok(Number.isFinite(r[k]) && r[k] >= 0);
      for (const r of l.edges.values()) for (const value of Object.values(r)) assert.ok(Number.isFinite(value));
    }
  });
  check(scenario.id + ': ribbons share one scale and fit their source and target', () => {
    const l = layout(m, 'flow'); let ratio;
    m.edges.forEach(e => { const p = l.edges.get(e.id), a = l.nodes.get(e.from), b = l.nodes.get(e.to); ratio ??= p.h / e.value;
      assert.ok(Math.abs(p.h / e.value - ratio) < 1e-8);
      assert.ok(p.y1 - p.h / 2 >= a.y - 1e-7 && p.y1 + p.h / 2 <= a.y + a.h + 1e-7);
      assert.ok(p.y2 - p.h / 2 >= b.y - 1e-7 && p.y2 + p.h / 2 <= b.y + b.h + 1e-7);
    });
  });
  check(scenario.id + ': waterfall duration and bar lengths agree with data', () => {
    assert.equal(m.duration, scenario.duration); const l = layout(m, 'trace');
    for (const span of m.spans) assert.ok(Math.abs(l.nodes.get('span:' + span.id).w - span.duration / m.duration * l.track) < 1e-8);
  });
}
check('malformed graphs fail before rendering', () => {
  assert.throws(() => model({ nodes: [{ id: 'x' }, { id: 'x' }] }), /duplicate/);
  assert.throws(() => model({ nodes: [{ id: 'x' }], edges: [{ from: 'x', to: 'z' }] }), /endpoint/);
  assert.throws(() => model({ nodes: [{ id: 'x' }, { id: 'y' }], edges: [{ from: 'x', to: 'y' }, { from: 'y', to: 'x' }] }), /acyclic/);
  assert.throws(() => model({ nodes: [{ id: 'x' }, { id: 'y' }], edges: [{ from: 'x', to: 'y', value: -1 }] }), /value/);
  assert.throws(() => model({ nodes: [{ id: 'x' }], spans: [{ node: 'x', start: 1, duration: Infinity }] }), /duration/);
});
check('zero traffic has zero ribbon thickness', () => {
  const m = model({ nodes: [{ id: 'x' }, { id: 'y' }], edges: [{ id: 'e', from: 'x', to: 'y', value: 0 }] });
  assert.equal(layout(m, 'flow').edges.get('e').h, 0);
});
check('stage derivation and one-node graphs need no layout dependency', () => {
  const m = model({ nodes: [{ id: 'x' }, { id: 'y' }], edges: [{ from: 'x', to: 'y' }] });
  assert.equal(m.byId.get('y').stage, 1); assert.ok(layout(model({ nodes: [{ id: 'only' }] }), 'network').nodes.size === 1);
});

const html = fs.readFileSync(path.join(root, 'examples/visuals/index.html'), 'utf8');
const errors = [], vc = new VirtualConsole(); vc.on('jsdomError', e => errors.push(e.message));
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
  beforeParse(w) { w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} }); } });
const w = dom.window, d = w.document, api = w.signalDemo.instance;
try {
  check('HTML runs offline with no external resources and stays below 100 KiB', () => {
    assert.equal(d.querySelectorAll('script[src],link[href],img[src],iframe').length, 0);
    assert.ok(Buffer.byteLength(html) < 100 * 1024); assert.equal(errors.length, 0); assert.equal(d.querySelectorAll('.gxv-node').length, 10);
  });
  check('selection links graph, inspector and composition', () => {
    d.querySelector('[data-node="payments"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    assert.equal(api.state.selected, 'payments'); assert.equal(d.getElementById('inspect-title').textContent, 'Pagos');
    assert.ok(d.querySelectorAll('.gxv-edge.is-muted').length > 0);
    d.querySelector('.ring-sector').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    assert.equal(api.state.selected, 'web');
  });
  check('keyboard selects a node and Escape clears it', () => {
    d.querySelector('.gxv-node[data-node="checkout"]').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    assert.equal(api.state.selected, 'checkout');
    d.querySelector('.gxv-canvas').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); assert.equal(api.state.selected, null);
  });
  check('scenario update preserves selection and updates the metrics', () => {
    api.select('payments'); w.signalDemo.setScenario('peak'); assert.equal(api.state.selected, 'payments');
    assert.equal(d.getElementById('duration').textContent, '456'); assert.equal(d.getElementById('inspect-latency').textContent, '322');
  });
  check('view buttons switch geometry; trace retains only its participating spans', () => {
    d.querySelector('button[data-view="flow"]').click(); assert.equal(api.state.view, 'flow'); assert.equal(d.querySelectorAll('.gxv-ribbon').length, 11);
    d.querySelector('button[data-view="trace"]').click(); assert.equal(api.state.view, 'trace'); assert.equal(d.querySelectorAll('.gxv-node').length, 5);
  });
  check('scrubbing locates the active dependency without an animation clock', () => {
    api.setProgress(.5); assert.ok(d.querySelector('.gxv-node[data-node="payments"]').classList.contains('is-active'));
    assert.equal(d.getElementById('time').textContent, '228 / 456 ms');
  });
  check('semantic zoom removes secondary detail; view switch resets the zoom readout', () => {
    api.setView('network'); api.setZoom(.7); assert.ok(d.getElementById('canvas').classList.contains('gxv-compact'));
    api.setView('flow'); assert.equal(d.getElementById('zoom-level').textContent, '100%');
  });
  check('reduced motion cannot start playback and leaves manual scrubbing available', () => {
    api.setMotion(true); api.play(); assert.equal(api.state.playing, false); assert.equal(api.state.motion, false);
    api.setProgress(.25); assert.equal(api.state.progress, .25);
  });
  check('SVG export is valid XML with internal references and a background', () => {
    const output = api.exportSVG(), parsed = new w.DOMParser().parseFromString(output, 'image/svg+xml');
    assert.equal(parsed.querySelectorAll('parsererror').length, 0);
    assert.equal(parsed.documentElement.firstElementChild.getAttribute('fill'), '#0d171d');
    const ids = new Set([...parsed.querySelectorAll('[id]')].map(e => e.id));
    for (const match of output.matchAll(/url\(#([^\)]+)\)/g)) assert.ok(ids.has(match[1]));
    assert.ok(!/url\(["']?https?:/.test(output));
  });
  check('labels are text, invalid updates are atomic and multiple instances are isolated', () => {
    const host = d.createElement('div'); d.body.appendChild(host);
    const other = w.GraphX.visuals.mount(host, { nodes: [{ id: 'safe', label: '<img src=x onerror=alert(1)>' }] });
    assert.equal(host.querySelector('img'), null); assert.ok(host.textContent.includes('<img'));
    assert.throws(() => other.update({ nodes: [] }), /nodes/); assert.equal(other.model.nodes.length, 1);
    assert.equal(api.state.selected, 'payments');
    const ids = [...d.querySelectorAll('svg [id]')].map(e => e.id); assert.equal(ids.length, new Set(ids).size);
    other.destroy(); other.destroy(); assert.equal(host.children.length, 0);
  });
} finally { api.destroy(); w.close(); }

// A controllable clock proves cancellation and playback without wall-clock sleeps.
const clockDOM = new JSDOM('<div id="a"></div><div id="b"></div>', { runScripts: 'outside-only', pretendToBeVisual: true });
const c = clockDOM.window, tasks = new Map(); let sequence = 0;
c.requestAnimationFrame = fn => { const id = ++sequence; tasks.set(id, fn); return id; };
c.cancelAnimationFrame = id => tasks.delete(id);
c.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
c.eval(source);
const live = c.GraphX.visuals.mount(c.document.getElementById('a'), scenarios[0].spec);
const step = time => { const queued = [...tasks.values()]; tasks.clear(); queued.forEach(fn => fn(time)); };
try {
  check('motion owns one RAF and paused motion owns none', () => {
    assert.equal(tasks.size, 1); live.setMotion(false); assert.equal(tasks.size, 0); live.setMotion(true); assert.equal(tasks.size, 1);
  });
  check('playback finishes and rapid scene changes retain the final geometry', () => {
    live.play(); for (let i = 0; i < 250; i++) step(1000 + i * 50);
    assert.equal(live.state.progress, 1); assert.equal(live.state.playing, false);
    live.setView('flow'); live.update(scenarios[1].spec); live.setView('network'); live.setView('trace');
    for (let i = 0; i < 20; i++) step(15000 + i * 50);
    assert.equal(live.state.view, 'trace'); assert.equal(c.document.querySelectorAll('.gxv-node').length, 5);
  });
  check('destroy during playback cancels all animation work and detaches the SVG', () => {
    live.setProgress(0); live.play(); assert.equal(tasks.size, 1); live.destroy(); assert.equal(tasks.size, 0);
    assert.equal(c.document.getElementById('a').children.length, 0); live.setView('flow'); live.play(); assert.equal(tasks.size, 0);
  });
} finally { live.destroy(); c.close(); }
assert.equal(errors.length, 0, errors.join('\n'));
console.log(`\n✅ ${count} checks passed`);
