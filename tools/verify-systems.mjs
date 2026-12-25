/* Verificación del análisis de sistemas (graphx-systems.js), sin navegador.
 *   node tools/verify-systems.mjs
 * 1. los modelos clásicos: población (sin trampas) e inventario (oscila);
 * 2. un motivo por trampa: cada uno levanta la suya y ninguna más;
 * 3. puntos donde intervenir y acumulados por el camino más largo;
 * 4. la interfaz: leyenda, panel, «ver como», impacto con signos y retrasos, y apagado;
 * 5. un JSON que no lo pide se queda como estaba, y lo que dice el ensamblador.          */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { JSDOM } from 'jsdom';
import { MODULES, ROOT, source } from './sources.mjs';

const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), J = f => JSON.parse(R(f));
const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); console.log((c ? '  ✓ ' : '  ✗ ') + m); };
const wait = ms => new Promise(r => setTimeout(r, ms));

const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window; w.matchMedia = q => ({ matches: false, media: q, addEventListener() { }, removeEventListener() { } });
w.HTMLCanvasElement.prototype.getContext = () => null; w.console.warn = () => { };
w.eval(R('vendor/elk.bundled.js'));
MODULES.filter(m => ['shapes', 'layouts', 'fx', 'systems', 'core', 'packs'].includes(m.id)).forEach(m => w.eval(source(m)));
const SY = w.GraphX.systems, an = (s, lang) => SY.analyze(s, { lang: lang || 'es' });
const mount = async spec => { const el = w.document.createElement('div'); w.document.body.appendChild(el); const g = w.GraphX.mount(el, spec, { lang: spec.lang || 'es' }); await g.ready; await wait(30); return { el, g, off() { g.destroy(); el.remove(); } }; };
const click = b => b.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));

console.log('— modelos clásicos —');
{
  const a = an(J('examples/systems/poblacion.json')), t = a.loops.map(l => l.type).sort().join('');
  ok(t === 'BR' && a.traps.length === 0, 'población: un bucle que refuerza, uno que equilibra y ninguna trampa');
  const b = an(J('examples/systems/inventario.json'));
  ok(b.loops.length === 1 && b.loops[0].type === 'B' && b.loops[0].osc && b.traps.length === 0, 'inventario: equilibra con retraso (puede oscilar) y ninguna trampa');
  ok(JSON.stringify(an(J('examples/systems/bahia.json')).traps.map(x => x.key).sort()) === JSON.stringify(['escalation', 'rule-beating', 'seeking-the-wrong-goal', 'tragedy-of-the-commons']), 'bahía: escalada, comunes, esquivar la regla y meta equivocada, y ninguna más');
  ok(an(J('examples/packs/panaderia.json')).traps.length === 0, 'panadería: bucles sin trampas');
}

console.log('— trampas —');
/* piezas «id:tipo[@dueño]» y conexiones «a>b» (+), «a!b» (−) */
const motif = (nodes, edges, extra) => Object.assign({ pack: 'systems', nodes: nodes.split(' ').map(x => { const [, id, kind, owner] = /^([^:]+):([^@]+)@?(.*)$/.exec(x); return Object.assign({ id, label: id, kind }, owner && { owner }); }),
  edges: edges.split(' ').map((x, i) => { const [, from, s, to] = /^(\w+)([>!])(\w+)$/.exec(x); return { id: 'e' + (i + 1), from, to, kind: 'link', polarity: s === '>' ? '+' : '-' }; }) }, extra);
const M = {
  'policy-resistance': motif('ruido:stock multas:flow fiestas:flow', 'ruido>multas multas!ruido ruido!fiestas fiestas>ruido', { loops: [{ edges: ['e1', 'e2'], goal: 'dormir' }, { edges: ['e3', 'e4'], goal: 'llenar el bar' }] }),
  'shifting-the-burden': motif('goteras:stock cubos:flow tejado:flow', 'goteras>cubos cubos!goteras goteras>tejado tejado!goteras cubos!tejado'),
  'success-to-the-successful': motif('famaA:stock obrasA:flow famaB:stock obrasB:flow', 'famaA>obrasA obrasA>famaA famaB>obrasB obrasB>famaB famaA!obrasB famaB!obrasA'),
  'drift-to-low-performance': motif('puntualidad:stock horario:goal esfuerzo:flow', 'horario>esfuerzo puntualidad!esfuerzo esfuerzo>puntualidad puntualidad>horario'),
  'escalation': motif('cartelA:stock@A gastoA:flow cartelB:stock@B gastoB:flow', 'cartelA>gastoB gastoB>cartelB cartelB>gastoA gastoA>cartelA'),
  'tragedy-of-the-commons': motif('pozo:stock riegoA:flow@A riegoB:flow@B huertaA:stock huertaB:stock', 'riegoA!pozo riegoB!pozo riegoA>huertaA huertaA>riegoA riegoB>huertaB huertaB>riegoB'),
  'rule-beating': motif('tope:rule jefes:actor gasto:stock', 'tope!gasto tope>jefes jefes>gasto'),
  'seeking-the-wrong-goal': (s => { Object.assign(s.nodes[0], { statedPurpose: 'que se lea más', observedPurpose: 'prestar más libros' }); return s; })(motif('prestamos:goal pendientes:stock cierre:flow', 'prestamos>cierre pendientes>cierre cierre!pendientes'))
};
ok(SY.traps.every(k => M[k]) && SY.traps.length === 8, 'hay un motivo por cada una de las ocho trampas');
for (const [k, s] of Object.entries(M)) { const t = an(s).traps; ok(t.length === 1 && t[0].key === k, `${k}: ${t.map(x => x.key).join(', ') || 'nada'}${t[0] ? ` — ${t[0].why}` : ''}`); }
{
  const all = { pack: 'systems', loops: [], nodes: [], edges: [] };
  Object.entries(M).forEach(([, s], i) => { const p = x => 'm' + i + x; s.nodes.forEach(n => all.nodes.push({ ...n, id: p(n.id) })); s.edges.forEach(e => all.edges.push({ ...e, id: p(e.id), from: p(e.from), to: p(e.to) })); (s.loops || []).forEach(l => all.loops.push({ ...l, edges: l.edges.map(p) })); });
  const t = an(all).traps.map(x => x.key); ok(t.length === 8 && new Set(t).size === 8, 'juntas en un mapa siguen siendo ocho');
  const en = an(all, 'en').traps; ok(en.every(x => !/[áéíóúñ¿]| (el|la|de|y) /.test(x.name + x.why.replace(/[«“][^»”]*[»”]/g, '') + x.out)), 'en inglés, los textos en inglés');
}
{
  const s = JSON.parse(JSON.stringify(M['policy-resistance'])); s.loops[1].goal = 'Dormir';
  ok(an(s).traps.length === 0, 'dos bucles con la misma meta no se resisten');
  const g = JSON.parse(JSON.stringify(M['seeking-the-wrong-goal'])); g.nodes[0].observedPurpose = 'Que se lea más ';
  ok(an(g).traps.length === 0, 'decir y hacer lo mismo no es una trampa');
  const c = JSON.parse(JSON.stringify(M.escalation)); c.nodes.forEach(n => { delete n.owner; });
  ok(an(c).traps.length === 0, 'sin dueños distintos no hay escalada');
}

console.log('— dónde intervenir —');
{
  const s = motif('idea:paradigm fondo:stock ritmo:flow plan:evolution cifra:variable suelta:variable', 'idea>ritmo ritmo>fondo plan>ritmo cifra>ritmo'); s.nodes[1].buffer = true; s.edges[1].delay = true; s.nodes[4].leverage = 3;
  const l = an(s).leverage; ok(l.map(g => g.level).join() === [...l.map(g => g.level)].sort((a, b) => a - b).join() && l[0].level === 2, `de más a menos eficaz: ${l.map(g => g.level + ' ' + g.name).join(', ')}`);
  const at = id => l.find(g => g.items.some(i => i.node === id || i.edge === id))?.level;
  ok(at('fondo') === 11 && at('plan') === 4 && at('e2') === 9, 'amortiguador, cambio de estructura y retraso, en su nivel');
  ok(at('cifra') === 3, 'leverage escrito en la pieza manda'); ok(at('suelta') === undefined, 'una pieza fuera del mapa causal no cuenta');
  ok(an(M['shifting-the-burden']).leverage.some(g => g.level === 8 && g.items.length === 2), 'los bucles que equilibran son el nivel 8');
}

console.log('— acumulados —');
{
  const s = { nodes: [['a', 3], ['b', 1], ['c', 4], ['d', 5]].map(([id, dias]) => ({ id, label: id, dias })), edges: [['a', 'b'], ['a', 'c'], ['b', 'd'], ['c', 'd'], ['d', 'a']].map(([from, to], i) => ({ id: 'e' + i, from, to, ...(i === 1 && { dias: 1 }) })), aggregates: [{ field: 'dias', unit: 'días' }] };
  const a = an(s).aggregates[0]; ok(a.total === 13 && a.nodes.join('') === 'acd', `suma por el camino más largo, contando las conexiones y sin dar vueltas en un ciclo: ${a.total} por ${a.nodes.join(' → ')}`);
  ok(a.at.get('c') === 8 && a.at.get('d') === 13, 'y lo que se lleva en cada pieza');
  const crit = w.GraphX.fx.longest(s.nodes, s.edges, 'dias'); ok(crit.total === a.total && crit.nodes.join() === a.nodes.join(), 'es el mismo cálculo que el camino crítico');
  ok(an({ ...s, aggregates: [{ field: 'nada' }] }).aggregates[0].total === 0, 'un campo que nadie lleva da cero, sin fallar');
}

console.log('— interfaz —');
{
  const { el, g, off } = await mount(J('examples/systems/bahia.json')), row = k => el.querySelector(`.gx-legend [data-sys^="${k}"]`), dim = () => (el.querySelector('.gx-world').classList.contains('gx-dim') ? el.querySelectorAll('.gx-node:not(.lit)').length : 0);
  ok(el.querySelectorAll('.gx-legend [data-sys^="trap:"]').length === 4 && el.querySelectorAll('.gx-legend [data-sys^="lever:"]').length === g.systems.leverage.length, 'la leyenda lista trampas y puntos donde intervenir');
  ok(/Posibles trampas/.test(el.querySelector('.gx-legend').textContent) && /mismo sentido/.test(el.querySelector('.gx-legend').textContent), 'y la clave de los signos');
  click(row('trap:rule')); ok(row('trap:rule').getAttribute('aria-pressed') === 'true' && dim() > 0 && el.querySelector('.gx-node[data-id="cuota"]').classList.contains('lit'), 'al pulsar una trampa se resaltan sus piezas');
  click(row('lever:3')); ok(row('trap:rule').getAttribute('aria-pressed') === 'false' && row('lever:3').getAttribute('aria-pressed') === 'true', 'solo hay una encendida');
  click(row('lever:3')); ok(dim() === 0, 'otra pulsación lo quita');
  g.select('toneladas'); await wait(20); const panel = el.querySelector('.gx-panel');
  ok(/Dice perseguir/.test(panel.textContent) && /desembarcar más que el año pasado/.test(panel.textContent) && /3 · metas/.test(panel.textContent) && !panel.querySelector('[data-act="see"]'), 'el panel enseña lo que dice perseguir, lo que hace y su nivel');
  g.select('patrones'); await wait(20); click(panel.querySelector('[data-act="see"]')); await wait(20);
  ok(panel.querySelector('[data-act="see"]').getAttribute('aria-pressed') === 'true' && /Decide con/.test(panel.textContent) && /fuera de su vista/.test(panel.textContent) && dim() === 7, '«ver como» un actor: lo que ve, lo que toca y lo que se le escapa');
  g.seeAs(null); ok(dim() === 0, 'seeAs(null) lo quita'); ok(g.seeAs('patrones') === true && dim() === 7 && g.seeAs('nadie') === false, 'seeAs(id) desde la API');
  g.seeAs(null); g.select('cuota'); g.blast('cuota'); await wait(20);
  ok(/▼/.test(panel.textContent) && /▲/.test(panel.textContent) && /Si «Cuota por barco» sube/.test(panel.textContent), 'el impacto dice en qué sentido cambia cada pieza');
  g.select('peces'); g.blast('peces'); await wait(20); ok(/⧗/.test(panel.textContent), 'y por dónde llega con retraso');
  off(); ok(!w.document.querySelector('.gx-lg-sys'), 'destroy no deja nada');
}
{
  const s = J('examples/systems/bahia.json');
  let v = await mount({ ...s, systems: false }); ok(v.g.systems === null && !v.el.querySelector('.gx-lg-sys') && v.g.seeAs('patrones') === false, 'systems: false lo apaga'); v.off();
  v = await mount({ ...s, systems: { traps: false } }); ok(!v.el.querySelector('[data-sys^="trap:"]') && v.el.querySelector('[data-sys^="lever:"]'), 'systems: { traps: false } esconde las trampas'); v.off();
  v = await mount({ ...J('examples/en/systems/bahia.json') }); ok(/Where to intervene/.test(v.el.querySelector('.gx-legend').textContent) && !/Dónde/.test(v.el.textContent), 'en inglés, la interfaz en inglés'); v.off();
  v = await mount(J('examples/packs/biblioteca.json')); ok(/Plazo/.test(v.el.querySelector('[data-sys="sum:0"]').textContent) && v.g.systems.aggregates[0].total === 17, 'el acumulado sale en la leyenda con su unidad'); v.off();
}

console.log('— lo que no lo pide —');
{
  const old = J('examples/systems/tienda.json'); ok(!SY.wants(old), 'un mapa con bucles y signos de antes no enciende nada');
  ok(!SY.wants({ nodes: [{ id: 'a', leverage: 1.5 }] }) && SY.wants({ nodes: [{ id: 'a', leverage: 3 }] }), 'un campo leverage que no es un nivel tampoco');
  const v = await mount(old); ok(v.g.systems === null && !v.el.querySelector('.gx-lg-sys'), 'y su leyenda se queda como estaba'); v.off();
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gx-sys-')), 'x.json'), run = s => { fs.writeFileSync(f, JSON.stringify(s)); const r = spawnSync(process.execPath, [path.join(ROOT, 'graphx-build.mjs'), f, '--check'], { encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };
  let r = run(M['rule-beating']); ok(r.code === 0 && /posible trampa: esquivar las reglas/.test(r.out) && !/⚠.*trampa/.test(r.out), 'el ensamblador cuenta las trampas sin convertirlas en avisos');
  r = run({ ...M['rule-beating'], nodes: M['rule-beating'].nodes.map(n => ({ ...n, leverage: 7 })) }); ok(r.code !== 0 && /leverage 7 no es un punto que se pueda asignar/.test(r.out), 'un nivel que no se puede asignar: lo explica');
  r = run({ nodes: [{ id: 'a', label: 'A' }], edges: [], aggregates: [{ field: 'dias' }] }); ok(/aggregates «dias»: ninguna pieza/.test(r.out), 'un acumulado de un campo que nadie lleva: avisa');
  fs.rmSync(path.dirname(f), { recursive: true, force: true });
}

console.log(fail.length ? `\n✗ ${fail.length} fallos:\n- ` + fail.join('\n- ') : '\n✓ sistemas: todo correcto');
process.exit(fail.length ? 1 : 0);
