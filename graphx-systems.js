/* GraphX · análisis de sistemas.
 *
 * Un módulo opcional sobre los bucles de realimentación que ya calcula graphx-fx.js (`findLoops`): las trampas
 * y los puntos de apalancamiento de Donella Meadows (Thinking in Systems, capítulos 5 y 6), los totales por el
 * camino más largo, lo que un sistema dice perseguir frente a lo que hace y lo que ve cada actor desde su sitio.
 *
 *   systems: true                       analizar (también se enciende solo si el JSON trae lo de abajo)
 *   aggregates: [{ field, label, unit }]    total por el camino más largo de un campo numérico
 *   pieza: statedPurpose, observedPurpose, purpose, leverage (nivel, 2–6 y 9–12), buffer: true
 *   systems: false                      nada: el diagrama es el de siempre
 *
 * Las trampas son sospechas: la forma coincide, y si el sistema cae en ella lo juzga quien lee.
 * `analyze(spec, { lang })` es una función pura: la usan el motor y el ensamblador.   */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GraphX = Object.assign(root.GraphX || {}, { systems: api });
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  const STR = {
    es: { traps: 'Posibles trampas', out: 'Salida', lever: 'Dónde intervenir', leverT: 'De más a menos eficaz. Cuanto más arriba, más se resiste el sistema y menos evidente es hacia dónde empujar', key: 'Signos', same: 'mismo sentido', opp: 'sentido contrario', delay: 'con retraso',
      sum: 'Acumulado', here: 'hasta aquí', whole: 'en total', stated: 'Dice perseguir', observed: 'Persigue de hecho', purpose: 'Propósito', gap: 'Lo que dice perseguir no es lo que hace', point: 'Punto de apalancamiento',
      see: 'Ver como', seeT: 'Resalta lo que este actor ve y lo que toca; el resto queda en gris', sees: 'Decide con', acts: 'Actúa sobre', blind: n => `${n} ${n === 1 ? 'pieza queda' : 'piezas quedan'} fuera de su vista` },
    en: { traps: 'Possible traps', out: 'Way out', lever: 'Where to intervene', leverT: 'Most effective first. The higher the point, the more the system resists and the less obvious which way to push', key: 'Signs', same: 'same direction', opp: 'opposite direction', delay: 'delayed',
      sum: 'Accumulated', here: 'up to here', whole: 'in total', stated: 'Says it pursues', observed: 'Actually pursues', purpose: 'Purpose', gap: 'What it says it pursues is not what it does', point: 'Leverage point',
      see: 'See as', seeT: 'Highlights what this actor sees and touches; the rest goes grey', sees: 'Decides on', acts: 'Acts on', blind: n => `${n} ${n === 1 ? 'part is' : 'parts are'} out of its sight` }
  };
  /* nivel → [clave, es, en]; el 1 (trascender paradigmas) no se ve en un dibujo */
  const LEVELS = { 2: ['paradigm', 'paradigma', 'paradigm'], 3: ['goals', 'metas', 'goals'], 4: ['evolution', 'capacidad de cambiar su propia estructura', 'power to change its own structure'], 5: ['rules', 'reglas', 'rules'], 6: ['info', 'flujos de información', 'information flows'],
    7: ['reinforcing', 'ganancia de los bucles que refuerzan', 'gain of the reinforcing loops'], 8: ['balancing', 'fuerza de los bucles que equilibran', 'strength of the balancing loops'], 9: ['delays', 'retrasos', 'delays'],
    10: ['stocks', 'estructura de existencias y flujos', 'stock and flow structure'], 11: ['buffers', 'amortiguadores', 'buffers'], 12: ['params', 'parámetros', 'parameters'] };
  const BY_HAND = [2, 3, 4, 5, 6, 9, 10, 11, 12];
  const TRAPS = {
    'policy-resistance': ['resistencia a las políticas', 'policy resistance', 'alinear las metas de los actores, o soltar y buscar una que compartan', 'align the actors’ goals, or let go and look for one they share'],
    'shifting-the-burden': ['desplazar la carga', 'shifting the burden', 'reforzar la capacidad propia del sistema antes de retirar el alivio', 'build the system’s own capacity before withdrawing the quick fix'],
    'success-to-the-successful': ['éxito para el exitoso', 'success to the successful', 'diversificar, poner un tope a lo que se lleva el ganador o nivelar el terreno', 'diversify, cap the winner’s share or level the field'],
    'drift-to-low-performance': ['deriva hacia el bajo rendimiento', 'drift to low performance', 'fijar la meta en absoluto, o atarla a los mejores resultados y no a los peores', 'keep the goal absolute, or tie it to the best results instead of the worst'],
    'escalation': ['escalada', 'escalation', 'que una de las partes afloje, o pactar un límite que frene a las dos', 'one side steps back, or both agree on a limit'],
    'rule-beating': ['esquivar las reglas', 'rule beating', 'rediseñar la regla para que esquivarla sea hacer lo que se buscaba', 'redesign the rule so that getting around it does what it was after'],
    'seeking-the-wrong-goal': ['perseguir la meta equivocada', 'seeking the wrong goal', 'medir lo que importa, no lo que es fácil de medir', 'measure what matters, not what is easy to measure'],
    'tragedy-of-the-commons': ['tragedia de los comunes', 'tragedy of the commons', 'que cada uno note lo que queda del recurso: educar, regular o repartirlo', 'let everybody feel the state of the commons: educate, regulate or divide it']
  };
  const ROLES = { stock: 1, flow: 1, variable: 1, cloud: 1, goal: 1, paradigm: 1, rule: 1, evolution: 1, actor: 1 };
  const GX = () => root.GraphX || {};
  const on = spec => (GX().withPack ? GX().withPack(spec) : spec);
  const packOf = spec => (spec.pack && typeof spec.pack === 'object' ? spec.pack : {});
  const kindOf = (n, p) => (n && p.nodeKinds && p.nodeKinds[n.kind]) || {};
  const roleOf = (n, p) => (n ? kindOf(n, p).role || (ROLES[n.kind] ? n.kind : null) : null);
  const catOf = (n, p) => (n ? n.category || kindOf(n, p).category || (n.kind === 'actor' ? 'actor' : null) : null);
  const polOf = e => { const p = e.polarity; return p === '+' || p === 'same' ? 1 : p === '-' || p === '−' || p === 'opposite' ? -1 : 0; };
  const text = v => (typeof v === 'string' ? v.trim() : '');

  /* ¿Hay algo que analizar? Un mapa con signos pero sin nada de esto se queda como estaba. */
  function wants(spec) {
    if (!spec || spec.systems === false) return false;
    if (spec.systems || (Array.isArray(spec.aggregates) && spec.aggregates.length)) return true;
    const all = (spec.nodes || []).concat(spec.edges || []);
    if (all.some(x => BY_HAND.includes(x.leverage) || text(x.statedPurpose) || text(x.observedPurpose))) return true;
    if (!spec.pack) return false;
    const s = on(spec), p = packOf(s);
    return (s.nodes || []).some(n => kindOf(n, p).role) && (s.edges || []).some(polOf);
  }

  function findTraps(spec, loops, lang) {
    const en = lang === 'en', t = (a, b) => (en ? b : a), and = l => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + t(' y ', ' and ') + l[l.length - 1]);
    const p = packOf(spec), N = new Map((spec.nodes || []).map(n => [n.id, n])), E = (spec.edges || []).filter(polOf);
    const name = id => `«${(N.get(id) || {}).label || id}»`, role = id => roleOf(N.get(id), p), isStock = id => role(id) === 'stock';
    const out = [], seen = new Set();
    const add = (key, of, ls, why, more) => {
      const id = key + ':' + of; if (seen.has(id)) return; seen.add(id);
      const x = TRAPS[key], m = more || {};
      out.push({ id, key, name: x[en ? 1 : 0], out: x[en ? 3 : 2], why, nodes: [...new Set((m.nodes || []).concat(...ls.map(l => l.nodes)))], edges: [...new Set((m.edges || []).concat(...ls.map(l => l.edges)))] });
    };
    /* la meta de un bucle: la que se le pone en `loops` o la de una pieza de tipo meta que entra en él */
    const goalOf = l => text(l.goal) || E.filter(e => role(e.from) === 'goal' && !l.nodes.includes(e.from) && l.nodes.includes(e.to)).map(e => N.get(e.from).label)[0] || '';
    const B = loops.filter(l => l.type === 'B'), R = loops.filter(l => l.type === 'R');
    for (const id of N.keys()) {
      if (!isStock(id)) continue;
      const pull = B.filter(l => l.nodes.includes(id) && goalOf(l));
      if (new Set(pull.map(l => goalOf(l).toLowerCase())).size > 1) add('policy-resistance', id, pull, t(`${and(pull.map(l => l.name))} tiran de ${name(id)} hacia metas distintas`, `${and(pull.map(l => l.name))} pull ${name(id)} toward different goals`));
    }
    for (const a of loops) for (const b of loops) {
      if (a === b) continue;
      const inA = new Set(a.nodes), inB = new Set(b.nodes);
      /* dos arreglos del mismo síntoma, y el rápido debilita al de fondo */
      if (a.type === 'B' && b.type === 'B' && a.nodes.some(x => inB.has(x))) {
        const side = E.find(e => polOf(e) < 0 && inA.has(e.from) && !inB.has(e.from) && inB.has(e.to) && !inA.has(e.to));
        if (side) add('shifting-the-burden', side.id, [a, b], t(`${a.name} alivia el síntoma y, de paso, ${name(side.from)} debilita ${name(side.to)}, de lo que vive ${b.name}`, `${a.name} eases the symptom and meanwhile ${name(side.from)} weakens ${name(side.to)}, which ${b.name} lives on`), { edges: [side.id] });
      }
      /* dos bucles que refuerzan sin nada en común y que se quitan el uno al otro */
      if (a.type === 'R' && b.type === 'R' && a.name < b.name && !a.nodes.some(x => inB.has(x))) {
        const es = [E.find(e => polOf(e) < 0 && inA.has(e.from) && inB.has(e.to)), E.find(e => polOf(e) < 0 && inB.has(e.from) && inA.has(e.to))];
        if (es[0] && es[1]) add('success-to-the-successful', a.name + '|' + b.name, [a, b], t(`${a.name} y ${b.name} compiten: lo que gana uno lo pierde el otro`, `${a.name} and ${b.name} compete: what one gains the other loses`), { edges: es.map(e => e.id) });
      }
    }
    /* una meta dentro del bucle que gobierna: los resultados la van moviendo */
    for (const l of loops) { const g = l.nodes.find(id => role(id) === 'goal'); if (g != null) add('drift-to-low-performance', g, [l], t(`${name(g)} se ajusta a lo que ${l.name} va consiguiendo`, `${name(g)} adjusts to whatever ${l.name} achieves`)); }
    const who = id => { const o = (N.get(id) || {}).owner, d = spec.owners && spec.owners[o]; return o ? (d && d.label) || o : null; };
    for (const l of R) {
      const ow = [...new Set(l.nodes.filter(isStock).map(who).filter(Boolean))].sort();
      if (ow.length > 1) add('escalation', ow.join('|'), [l], t(`en ${l.name}, ${and(ow)} responden cada uno al otro con más`, `in ${l.name}, ${and(ow)} each answer the other with more`));
    }
    for (const id of N.keys()) {
      if (!isStock(id)) continue;
      const drains = E.filter(e => e.to === id && polOf(e) < 0), ow = [...new Set(drains.map(e => who(e.from)).filter(Boolean))];
      const growing = drains.filter(e => R.some(l => l.nodes.includes(e.from) && !l.nodes.includes(id)));
      if (ow.length > 1 && growing.length > 1) add('tragedy-of-the-commons', id, [], t(`${and(ow)} gastan ${name(id)} y ninguno nota en su crecimiento lo que queda`, `${and(ow)} use up ${name(id)} and none of them feels in its own growth what is left`), { nodes: [id].concat(drains.map(e => e.from)), edges: drains.map(e => e.id) });
    }
    /* una regla que empuja algo en un sentido y, por cómo responde un actor, también en el contrario */
    for (const r of N.keys()) {
      if (role(r) !== 'rule') continue;
      const from = E.filter(e => e.from === r);
      for (const d of from) for (const q of from) {
        if (catOf(N.get(q.to), p) !== 'actor') continue;
        const back = E.find(e => e.from === q.to && e.to === d.to && polOf(q) * polOf(e) !== polOf(d));
        if (back) add('rule-beating', r + '>' + d.to, [], t(`${name(r)} empuja ${name(d.to)} en un sentido y la respuesta de ${name(q.to)} lo lleva al contrario`, `${name(r)} pushes ${name(d.to)} one way and the response of ${name(q.to)} takes it the other`), { nodes: [r, q.to, d.to], edges: [d.id, q.id, back.id] });
      }
    }
    for (const [id, n] of N) {
      if (role(id) !== 'goal' || !gap(n)) continue;
      const ls = loops.filter(l => l.nodes.includes(id) || E.some(e => e.from === id && l.nodes.includes(e.to)));
      add('seeking-the-wrong-goal', id, ls, t(`${name(id)} dice perseguir «${text(n.statedPurpose)}» y persigue «${text(n.observedPurpose)}»`, `${name(id)} says it pursues “${text(n.statedPurpose)}” and pursues “${text(n.observedPurpose)}”`), { nodes: [id] });
    }
    return out;
  }
  const gap = n => !!(text(n.statedPurpose) && text(n.observedPurpose) && text(n.statedPurpose).toLowerCase() !== text(n.observedPurpose).toLowerCase());

  /* Los puntos donde intervenir, del más eficaz (número bajo) al menos, según la forma de cada elemento. `leverage`
     escrito en la pieza o en la conexión manda: quien lo dibuja sabe que esa regla es, en realidad, un paradigma. */
  function leverage(spec, loops, lang) {
    const p = packOf(spec), by = new Map(), en = lang === 'en', causal = new Set();
    const put = (level, item) => { if (!by.has(level)) by.set(level, { level, key: LEVELS[level][0], name: LEVELS[level][en ? 2 : 1], items: [] }); by.get(level).items.push(item); };
    (spec.edges || []).forEach(e => { if (polOf(e)) { causal.add(e.from); causal.add(e.to); } });
    const label = new Map((spec.nodes || []).map(n => [n.id, n.label]));
    for (const n of spec.nodes || []) {
      const r = roleOf(n, p), it = { node: n.id, label: n.label };
      const auto = { paradigm: 2, goal: 3, evolution: 4, rule: 5, variable: 12 }[r] || (r === 'stock' ? (n.buffer ? 11 : 10) : null);
      if (BY_HAND.includes(n.leverage)) put(n.leverage, it);
      else if (auto && causal.has(n.id)) put(auto, it);
    }
    for (const e of spec.edges || []) {
      const it = { edge: e.id, label: e.label || `${label.get(e.from)} → ${label.get(e.to)}` }, k = (p.edgeKinds && p.edgeKinds[e.kind]) || {};
      if (BY_HAND.includes(e.leverage)) put(e.leverage, it);
      else if (polOf(e) && e.delay) put(9, it);
      else if (polOf(e) && k.info) put(6, it);
    }
    loops.forEach(l => put(l.type === 'B' ? 8 : 7, { loop: l.name, label: l.name + (l.label ? ' ' + l.label : '') }));
    return [...by.values()].sort((a, b) => a.level - b.level);
  }

  /* Todo junto. `aggregates` usa el mismo cálculo que el camino crítico (graphx-fx.js, `longest`). */
  function analyze(spec, o) {
    const lang = (o && o.lang) || spec.lang || 'es', en = lang === 'en', fx = GX().fx;
    spec = on(spec);
    const f = fx && fx.findLoops ? fx.findLoops(spec) : { loops: [], truncated: false };
    const traps = findTraps(spec, f.loops, lang), warnings = traps.map(t => (en ? `possible trap, ${t.name}: ${t.why}` : `posible trampa, ${t.name}: ${t.why}`));
    const aggregates = (Array.isArray(spec.aggregates) ? spec.aggregates : []).filter(a => a && a.field && fx && fx.longest).map(a => {
      const r = fx.longest((spec.nodes || []), spec.edges || [], a.field);
      return { field: a.field, label: a.label || a.field, unit: a.unit || '', total: r ? r.total : 0, nodes: r ? r.nodes : [], edges: r ? r.edges : [], at: r ? r.at : new Map() };
    });
    (Array.isArray(spec.loops) ? spec.loops : []).forEach(l => {
      const real = l && l.type && Array.isArray(l.edges) && f.loops.find(x => x.edges.length === l.edges.length && x.edges.every(id => l.edges.includes(id)));
      if (real && real.type !== l.type) warnings.push(en ? `loop “${l.label || real.name}” is declared ${l.type}, but its signs make it ${real.type}` : `el bucle «${l.label || real.name}» se declara ${l.type}, pero sus signos dan ${real.type}`);
    });
    return { loops: f.loops, truncated: f.truncated, traps, leverage: leverage(spec, f.loops, lang), aggregates, warnings };
  }

  const CSS = `
.gx-lg-sys li { align-items: flex-start; }
.gx-lg-sys button { box-sizing: border-box; display: flex; align-items: flex-start; gap: 8px; width: 100%; padding: 5px 6px; border: 0; border-radius: 6px; background: none; color: var(--gx-ink); font: inherit; text-align: left; cursor: pointer; }
.gx-lg-sys button:is(:hover, .on) { background: var(--gx-accent-soft); }
.gx-lg-sys button:focus-visible { outline: 2px solid var(--gx-accent); outline-offset: 2px; }
.gx-lg-sys button > i { flex: none; min-width: 20px; box-sizing: border-box; padding: 1px 5px; border: 1.5px solid var(--gx-muted); border-radius: 999px; color: var(--gx-muted); font: 800 10px var(--gx-mono); text-align: center; }
.gx-lg-sys button > i.trap { border-color: var(--gx-warn); color: var(--gx-warn); }
.gx-lg-sys button > span { flex: 1; min-width: 0; overflow-wrap: anywhere; } .gx-lg-sys button > b { font: 11px/1.6 var(--gx-mono); color: var(--gx-muted); }
.gx-lg-sys em { display: none; margin-top: 3px; font-style: normal; font-size: 11px; color: var(--gx-muted); } .gx-lg-sys button.on em { display: block; }
.gx-lg-key { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 0 0 8px; color: var(--gx-muted); } .gx-lg-key b { color: var(--gx-ink); font-family: var(--gx-mono); }
.gx-sys { margin-top: 12px; } .gx-sys h5 { margin: 0 0 6px; font-size: 10.5px; letter-spacing: .08em; text-transform: uppercase; color: var(--gx-faint); } .gx-sys h5:not(:first-child) { margin-top: 10px; }
.gx-sys dl { display: grid; gap: 6px; margin: 0; } .gx-sys dl div { padding: 6px 8px; border-radius: 8px; background: var(--gx-bg); }
.gx-sys dt { font-size: 10.5px; color: var(--gx-faint); } .gx-sys dd { margin: 1px 0 0; font-size: 12.5px; font-weight: 600; } .gx-sys dd small { font-weight: 400; color: var(--gx-muted); }
.gx-sys .gx-note b { display: block; }
@media (pointer: coarse) { .gx-lg-sys button { min-height: 44px; align-items: center; } }
`;
  let cssDone = null;
  function injectCSS() {
    if (typeof document === 'undefined' || cssDone === document) return;
    cssDone = document;
    const st = document.createElement('style'); st.setAttribute('data-gx-sys', ''); st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }
  const EYE = '<svg class="gx-ui" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.8 8S4 3.8 8 3.8 14.2 8 14.2 8 12 12.2 8 12.2 1.8 8 1.8 8zM8 6.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z"/></svg>';

  /* A: lo que presta el motor al montar (graphx.js) */
  function create(A) {
    const { S, G, M, h, esc, legend, lang } = A, spec = on(A.spec), L = STR[lang] || STR.es;
    if (!wants(spec)) return null;
    injectCSS();
    const X = analyze(spec, { lang }), show = Object.assign({ traps: true, leverage: true }, typeof spec.systems === 'object' ? spec.systems : null), pack = packOf(spec);
    const num = (v, unit) => { const F = GX().shapes; return F && F.fmt ? F.fmt(v, { lang, unit }) : `${Math.round(v * 100) / 100}${unit ? ' ' + unit : ''}`; };

    /* todo lo que se enciende es { id, nodes, edges } con ids del JSON; aquí se pasa a lo que está dibujado */
    const items = new Map(), loopBy = new Map(X.loops.map(l => [l.name, l])), edgeBy = new Map(G.edges.map(e => [e.id, e]));
    if (show.traps) X.traps.forEach(t => items.set('trap:' + t.id, t));
    if (show.leverage) X.leverage.forEach(g => {
      const nodes = [], edges = [];
      g.items.forEach(i => { if (i.node != null) nodes.push(i.node); else if (i.loop) { nodes.push(...loopBy.get(i.loop).nodes); edges.push(...loopBy.get(i.loop).edges); } else { const e = edgeBy.get(i.edge); if (e) { nodes.push(e.from, e.to); edges.push(e.id); } } });
      items.set('lever:' + g.level, { nodes, edges });
    });
    X.aggregates.forEach((a, i) => { if (a.nodes.length) items.set('sum:' + i, a); });
    const viewOf = id => { const es = G.edges.filter(e => e.from === id || e.to === id); return { nodes: [id].concat(es.map(e => (e.from === id ? e.to : e.from))), edges: es.map(e => e.id) }; };
    const isActor = n => !!n && !n.isLane && (roleOf(n, pack) === 'actor' || catOf(n, pack) === 'actor');
    const itemOf = key => (key.startsWith('see:') ? viewOf(key.slice(4)) : items.get(key));
    const setOf = key => {
      const x = itemOf(key); if (!x) return null;
      const ids = new Set(x.edges), edges = new Set();
      (S.vedges || []).forEach(v => { if (v.list.some(e => ids.has(e.id))) edges.add(v.id); });
      return { nodes: new Set(x.nodes.map(A.repOf).filter(r => r != null)), edges, id: null, sys: key };
    };
    const lit = () => (S.trace && S.trace.sys) || null;
    function light(key) {
      const was = lit();
      S.trace = key && key !== was ? setOf(key) : null;
      A.hover(null);
      if (was && was.startsWith('see:') || key && key.startsWith('see:')) { if (S.selected) A.renderPanel(); }
      return lit();
    }

    /* --- leyenda --- */
    const row = (key, mark, cls, label, count, more) => `<li><button type="button" data-sys="${esc(key)}" aria-pressed="false"><i class="${cls}">${esc(mark)}</i><span>${esc(label)}${more ? `<em>${more}</em>` : ''}</span>${count != null ? `<b>${esc(count)}</b>` : ''}</button></li>`;
    const html = [];
    if (X.aggregates.length) html.push(`<h4>${esc(L.sum)}</h4><ul>${X.aggregates.map((a, i) => row('sum:' + i, 'Σ', '', a.label, num(a.total, a.unit), esc(a.nodes.map(id => M.get(id).label).join(' → ')))).join('')}</ul>`);
    if (show.traps && X.traps.length) html.push(`<h4>${esc(L.traps)}</h4><ul>${X.traps.map(t => row('trap:' + t.id, '!', 'trap', t.name, null, `${esc(t.why)}.<br><b>${esc(L.out)}:</b> ${esc(t.out)}.`)).join('')}</ul>`);
    if (show.leverage && X.leverage.length) html.push(`<h4 title="${esc(L.leverT)}">${esc(L.lever)}</h4><ul>${X.leverage.map(g => row('lever:' + g.level, g.level, '', g.name, g.items.length, esc(g.items.map(i => i.label).join(' · ')))).join('')}</ul>`);
    if (G.edges.some(polOf)) html.push(`<h4>${esc(L.key)}</h4><p class="gx-lg-key"><span><b>+</b> ${esc(L.same)}</span><span><b>−</b> ${esc(L.opp)}</span>${G.edges.some(e => e.delay) ? `<span><b>‖</b> ${esc(L.delay)}</span>` : ''}</p>`);
    const box = html.length ? h('div', 'gx-lg-sys', html.join(''), legend) : null, rows = box ? [...box.querySelectorAll('[data-sys]')] : [];
    rows.forEach(b => {
      const key = b.getAttribute('data-sys');
      b.addEventListener('pointerenter', ev => { if (ev.pointerType !== 'touch' && !lit()) A.hover(setOf(key)); });
      b.addEventListener('pointerleave', () => A.hover(null));
      b.addEventListener('click', () => { A.toGraph(); if (light(key) && A.compact()) A.showLegend(false); });
    });

    /* --- panel --- */
    function panelActs(n) {
      if (!isActor(n)) return '';
      const is = lit() === 'see:' + n.id;
      return `<button type="button" class="gx-btn${is ? ' on' : ''}" data-act="see" title="${esc(L.seeT)}" aria-pressed="${is}">${EYE}<span>${esc(L.see)}</span></button>`;
    }
    function panelTop(n) {
      if (!n) return '';
      const out = [], kv = [], go = ids => `<div class="gx-bk-chips">${[...new Set(ids)].map(id => `<button type="button" class="gx-bk-chip" data-go="${esc(id)}">${esc(M.get(id).label)}</button>`).join('')}</div>`;
      if (lit() === 'see:' + n.id) {
        const see = G.edges.filter(e => e.to === n.id).map(e => e.from), act = G.edges.filter(e => e.from === n.id).map(e => e.to), near = new Set([n.id].concat(see, act));
        const rest = [...M.values()].filter(x => !x.isLane && !x.children.length && !near.has(x.id)).length;
        out.push((see.length ? `<h5>${esc(L.sees)}</h5>${go(see)}` : '') + (act.length ? `<h5>${esc(L.acts)}</h5>${go(act)}` : '') + (rest ? `<h5>${esc(L.blind(rest))}</h5>` : ''));
      }
      if (text(n.purpose)) kv.push([L.purpose, esc(n.purpose)]);
      if (text(n.statedPurpose)) kv.push([L.stated, esc(n.statedPurpose)]);
      if (text(n.observedPurpose)) kv.push([L.observed, esc(n.observedPurpose)]);
      X.aggregates.forEach(a => { if (a.at.get(n.id)) kv.push([a.label, `${esc(num(a.at.get(n.id), a.unit))} <small>${esc(a.nodes[a.nodes.length - 1] === n.id ? L.whole : L.here)}</small>`]); });
      const lv = show.leverage && X.leverage.find(g => g.items.some(i => i.node === n.id));
      if (lv) kv.push([L.point, `${lv.level} · ${esc(lv.name)}`]);
      if (kv.length) out.push(`<dl>${kv.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`);
      const mine = show.traps ? X.traps.filter(t => t.nodes.includes(n.id)) : [];
      if (gap(n) && !mine.some(t => t.key === 'seeking-the-wrong-goal' && t.id.endsWith(':' + n.id))) out.push(`<div class="gx-note warn">${esc(L.gap)}.</div>`);
      mine.forEach(t => out.push(`<div class="gx-note warn"><b>${esc(t.name[0].toUpperCase() + t.name.slice(1))}</b>${esc(t.why)}. ${esc(L.out)}: ${esc(t.out)}.</div>`));
      return out.length ? `<div class="gx-sys">${out.join('')}</div>` : '';
    }
    function seeAs(id) {
      if (id == null) { if ((lit() || '').startsWith('see:')) light(null); return false; }
      if (!M.has(id)) return false;
      A.toGraph(); if (S.selected !== id) A.select(id);
      return !!light('see:' + id);
    }
    return {
      panelActs, panelTop, panelAct: (a, id) => { if (a === 'see') light('see:' + id); },
      /* la fila encendida es la de S.trace: la quita también lo que el motor ponga encima */
      highlight() { const k = lit(); rows.forEach(b => { const is = b.getAttribute('data-sys') === k; b.classList.toggle('on', is); b.setAttribute('aria-pressed', is); }); },
      /* al plegar o desplegar, lo iluminado se vuelve a buscar en lo que se ve */
      afterLayout() { const k = lit(); if (k) { S.trace = setOf(k); A.applyHighlight(); } },
      data: Object.assign({}, X, { show: key => light(key) }), seeAs, destroy() { if (box) box.remove(); }
    };
  }

  return { wants, analyze, create, LEVELS: BY_HAND, traps: Object.keys(TRAPS), css: CSS, version: '2.0.0' };
});
