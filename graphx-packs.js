/* GraphX · packs de dominio.
 *
 * Un módulo opcional: el vocabulario de un dominio (qué tipos de pieza y de conexión hay, cómo se llaman, qué
 * icono y qué trazo llevan, hacia dónde se propaga un fallo) y las reglas que un mapa de ese dominio tiene que
 * cumplir. El motor solo necesita el pack como objeto (`pack: { nodeKinds, edgeKinds }`); con este módulo
 * cargado admite también el nombre y `extends`.
 *
 *   pack: "process"                                      uno de la casa
 *   pack: { extends: "process", nodeKinds: { … } }       uno de la casa con tipos propios
 *   GraphX.packs.define({ name: "obra", … })             registrar uno para usarlo por su nombre
 *
 * Los de la casa son los JSON de packs/: el ensamblador los lee de ahí y mete en la página solo los tipos que
 * usa el diagrama. dist/graphx-packs.min.js (y `import 'graphx/packs'`) ya los lleva registrados.
 *
 * `check(spec, pack)` valida las reglas y es lo que usa el ensamblador. No toca el DOM.   */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GraphX = Object.assign(root.GraphX || {}, { packs: api });
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  /* lo que no encaja en ningún tipo cae en una de estas, nunca en un tipo inventado */
  const CATEGORIES = ['actor', 'unit', 'resource', 'activity', 'artifact', 'concept', 'event', 'state'];
  const STYLES = ['solid', 'dashed', 'dotted'], BLAST = ['back', 'forward', 'both'];
  const ROLES = ['stock', 'flow', 'variable', 'cloud', 'goal', 'paradigm', 'rule', 'evolution', 'actor'];
  const REG = new Map();
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const own = (o, k) => (isObj(o) && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null);

  function define(def) {
    if (!isObj(def) || !/^[a-z0-9][a-z0-9-]*$/.test(def.name || '')) throw new Error(`pack: necesita name en minúsculas, cifras y guiones (tiene «${def && def.name}»)`);
    REG.set(def.name, def); return def.name;
  }
  /* El pack entero, con lo que hereda ya mezclado. Tipos e iconos se mezclan por nombre; las reglas se suman. */
  function resolve(ref, seen) {
    seen = seen || [];
    let def = ref;
    if (typeof ref === 'string') {
      if (seen.includes(ref)) throw new Error(`pack: extends en círculo (${seen.concat(ref).join(' → ')})`);
      def = REG.get(ref);
      if (!def) throw new Error(`pack «${ref}» no existe (hay: ${[...REG.keys()].join(', ') || 'ninguno registrado'})`);
      seen = seen.concat(ref);
    }
    if (!isObj(def)) throw new Error('pack debe ser el nombre de un pack o un objeto { extends, nodeKinds, edgeKinds }');
    for (const k of ['nodeKinds', 'edgeKinds', 'nesting', 'icons']) if (def[k] != null && !isObj(def[k])) throw new Error(`pack ${def.name || '(sin nombre)'}: ${k} debe ser un objeto`);
    for (const k of ['cardinality', 'trace', 'bannedLabels']) if (def[k] != null && !Array.isArray(def[k])) throw new Error(`pack ${def.name || '(sin nombre)'}: ${k} debe ser una lista`);
    const base = def.extends ? resolve(def.extends, seen) : {};
    const kinds = k => { const out = Object.assign({}, base[k]); for (const [n, v] of Object.entries(def[k] || {})) out[n] = isObj(v) && isObj(out[n]) ? Object.assign({}, out[n], v) : v; return out; };
    const p = Object.assign({}, base, def, { nodeKinds: kinds('nodeKinds'), edgeKinds: kinds('edgeKinds'), nesting: Object.assign({}, base.nesting, def.nesting), icons: Object.assign({}, base.icons, def.icons),
      cardinality: (base.cardinality || []).concat(def.cardinality || []), trace: (base.trace || []).concat(def.trace || []), bannedLabels: [...new Set((base.bannedLabels || []).concat(def.bannedLabels || []))] });
    delete p.extends;
    if (!def.name && base.name) p.name = base.name + ' (ampliado)';
    return p;
  }

  /* lo que se lleva la página: los tipos que usa el diagrama y, de cada uno, lo que pinta el motor */
  function pick(pack, spec) {
    const some = (list, defs, fields) => {
      const out = {};
      (list || []).forEach(x => { const d = own(defs, x.kind); if (d && !out[x.kind]) { const o = out[x.kind] = {}; fields.forEach(f => { if (d[f] != null) o[f] = d[f]; }); } });
      return out;
    };
    const nodeKinds = some(spec.nodes, pack.nodeKinds, ['label', 'icon', 'category', 'role', 'describe']), icons = {};
    Object.values(nodeKinds).forEach(d => { const i = own(pack.icons, d.icon); if (i) icons[d.icon] = i; });
    const out = { name: pack.name, nodeKinds, edgeKinds: some(spec.edges, pack.edgeKinds, ['label', 'style', 'blast', 'polarity', 'delay', 'info']) };
    if (Object.keys(icons).length) out.icons = icons;
    return out;
  }

  /* ¿Está bien escrito el pack? `hasIcon` (opcional) dice qué nombres de icono conoce el motor. */
  function lint(pack, hasIcon) {
    const errs = [], at = `pack ${pack.name || '(sin nombre)'}`, N = pack.nodeKinds, known = new Set(Object.keys(N).concat(CATEGORIES));
    const list = (v, where) => { if (v == null) return; if (!Array.isArray(v)) { errs.push(`${at}: ${where} debe ser una lista de tipos o categorías`); return; } v.forEach(k => { if (!known.has(k)) errs.push(`${at}: ${where} nombra «${k}», que no es un tipo ni una categoría`); }); };
    const one = (v, ok, where) => { if (v != null && !ok.includes(v)) errs.push(`${at}: ${where} «${v}» no vale (${ok.join(', ')})`); };
    for (const [k, v] of Object.entries(N)) {
      if (!isObj(v) || !CATEGORIES.includes(v.category)) { errs.push(`${at}: nodeKinds.${k} necesita category (${CATEGORIES.join(', ')})`); if (!isObj(v)) continue; }
      if (v.icon != null && hasIcon && !own(pack.icons, v.icon) && !hasIcon(v.icon)) errs.push(`${at}: nodeKinds.${k}.icon «${v.icon}» no existe`);
      one(v.role, ROLES, `nodeKinds.${k}.role`);
    }
    for (const [k, v] of Object.entries(pack.edgeKinds)) {
      if (!isObj(v)) { errs.push(`${at}: edgeKinds.${k} debe ser un objeto`); continue; }
      one(v.style, STYLES, `edgeKinds.${k}.style`); one(v.blast, BLAST, `edgeKinds.${k}.blast`); one(v.polarity, ['+', '-'], `edgeKinds.${k}.polarity`);
      list(v.from, `edgeKinds.${k}.from`); list(v.to, `edgeKinds.${k}.to`);
    }
    for (const [k, v] of Object.entries(pack.nesting)) { if (!known.has(k)) errs.push(`${at}: nesting nombra «${k}», que no es un tipo ni una categoría`); list(v, `nesting.${k}`); }
    pack.trace.forEach((r, i) => { if (!isObj(r) || !Array.isArray(r.from) || !Array.isArray(r.to)) errs.push(`${at}: trace[${i}] necesita las listas from y to`); else { list(r.from, `trace[${i}].from`); list(r.to, `trace[${i}].to`); (r.via || []).forEach(k => { if (!own(pack.edgeKinds, k)) errs.push(`${at}: trace[${i}].via nombra «${k}», que no es un tipo de conexión`); }); } });
    pack.cardinality.forEach((r, i) => {
      if (!isObj(r) || !own(pack.edgeKinds, r.edge)) { errs.push(`${at}: cardinality[${i}].edge «${r && r.edge}» no es un tipo de conexión`); return; }
      one(r.side || 'to', ['from', 'to'], `cardinality[${i}].side`); list(r.kinds, `cardinality[${i}].kinds`);
      if (!(r.min >= 0) && !(r.max >= 0)) errs.push(`${at}: cardinality[${i}] necesita min o max`);
    });
    if (pack.budget != null && !(isObj(pack.budget) && pack.budget.view > 0)) errs.push(`${at}: budget debe ser { view: número de piezas }`);
    return errs;
  }

  /* Los campos neutros: valen con pack o sin él y solo se miran si están. */
  const who = x => (x.from != null ? `arista ${x.id || x.from + '→' + x.to}` : `nodo ${x.id}`);
  function checkFields(spec) {
    const errs = [];
    for (const x of (spec.nodes || []).concat(spec.edges || [])) {
      if (x.sources != null && !(Array.isArray(x.sources) && x.sources.every(q => (typeof q === 'string' ? q.trim() !== '' : isObj(q) && (typeof q.quote === 'string' || typeof q.ref === 'string'))))) errs.push(`${who(x)}: sources debe ser una lista de citas (texto o { quote, ref })`);
      if (x.confidence != null && !(typeof x.confidence === 'number' && x.confidence >= 0 && x.confidence <= 1)) errs.push(`${who(x)}: confidence debe ser un número entre 0 y 1`);
      if (x.category != null && !CATEGORIES.includes(x.category)) errs.push(`${who(x)}: category «${x.category}» no vale (${CATEGORIES.join(', ')})`);
      if (x.from != null && x.style != null && !STYLES.includes(x.style)) errs.push(`${who(x)}: style «${x.style}» no vale (${STYLES.join(', ')})`);
    }
    return errs;
  }

  /* Las reglas de un pack resuelto sobre un diagrama. `model` es el de GraphX.buildModel (para el presupuesto). */
  function check(spec, pack, o) {
    o = o || {};
    const errors = lint(pack, o.hasIcon), warns = [];
    if (errors.length) return { errors, warns };
    const nodes = spec.nodes || [], edges = spec.edges || [], byId = new Map(nodes.map(n => [n.id, n]));
    const catOf = n => n.category || (own(pack.nodeKinds, n.kind) || {}).category || (CATEGORIES.includes(n.kind) ? n.kind : null);
    const fits = (n, list) => !list || list.includes(n.kind) || list.includes(catOf(n));
    for (const n of nodes) {
      const par = n.parent != null && byId.get(n.parent), allowed = par && own(pack.nesting, par.kind);
      if (allowed && !fits(n, allowed)) warns.push(`nodo ${n.id}: en ${pack.name}, «${n.kind || 'other'}» no va dentro de «${par.kind}» (admite: ${allowed.join(', ')})`);
      if (n.kind === 'unmapped' && !n.category) warns.push(`nodo ${n.id}: kind unmapped necesita category, para saber qué clase de cosa es`);
    }
    for (const e of edges) {
      const k = own(pack.edgeKinds, e.kind), a = byId.get(e.from), b = byId.get(e.to);
      if (!k || !a || !b) continue;
      if (!fits(a, k.from)) warns.push(`${who(e)}: ${e.kind} no sale de «${a.kind || 'other'}» (sale de: ${k.from.join(', ')})`);
      if (!fits(b, k.to)) warns.push(`${who(e)}: ${e.kind} no llega a «${b.kind || 'other'}» (llega a: ${k.to.join(', ')})`);
      if (k.requireLabel && !e.label) warns.push(`${who(e)}: ${e.kind} necesita label, una frase que se lea entre «${a.label}» y «${b.label}»`);
    }
    /* { from, to, via }: cada pieza de esos tipos tiene que llevar a una de los otros, por sus conexiones (solo las de
       `via`, si está) o subiendo por sus padres: lo que se hace sirve para algo */
    for (const r of pack.trace) {
      const out = new Map();
      edges.filter(e => !r.via || r.via.includes(e.kind)).forEach(e => { if (!out.has(e.from)) out.set(e.from, []); out.get(e.from).push(e.to); });
      for (const n of nodes.filter(x => fits(x, r.from))) {
        const seen = new Set([n.id]), q = [n.id]; let ok = false;
        while (q.length && !ok) {
          const x = q.shift(), nx = byId.get(x);
          if (x !== n.id && nx && fits(nx, r.to)) { ok = true; break; }
          for (const y of (out.get(x) || []).concat(nx && nx.parent != null ? nx.parent : [])) if (!seen.has(y)) { seen.add(y); q.push(y); }
        }
        if (!ok) warns.push(`nodo ${n.id}: «${n.label}» no lleva a nada de tipo ${r.to.join(' o ')}; ¿para qué sirve?`);
      }
    }
    for (const r of pack.cardinality) for (const n of nodes.filter(x => fits(x, r.kinds))) {
      const c = edges.filter(e => e.kind === r.edge && e[r.side === 'from' ? 'from' : 'to'] === n.id).length;
      if (r.min != null && c < r.min) warns.push(`nodo ${n.id}: necesita al menos ${r.min} ${r.edge} (tiene ${c})`);
      if (r.max != null && c > r.max) warns.push(`nodo ${n.id}: admite como mucho ${r.max} ${r.edge} (tiene ${c})`);
    }
    const banned = new Set(pack.bannedLabels.map(l => String(l).toLowerCase()));
    for (const x of nodes.concat(edges)) if (x.label && banned.has(String(x.label).trim().toLowerCase())) warns.push(`${who(x)}: «${x.label}» es demasiado genérico; nombra el caso concreto`);
    if (pack.requireSources) for (const x of nodes.concat(edges)) if (!Array.isArray(x.sources) || !x.sources.length) warns.push(`${who(x)}: sin sources; ${pack.name} pide decir de dónde sale`);
    const top = pack.budget && pack.budget.view, G = o.model;
    if (top && G) {
      const M = G.M, depth = spec.initialDepth != null ? spec.initialDepth : Math.min(1, G.maxDepth);
      const shown = [...M.values()].filter(n => !n.isLane && (n.depth === depth || (n.depth < depth && !n.children.length))).length;
      if (shown > top) {
        /* se pliega bien lo que tiene muchas más conexiones dentro que hacia fuera */
        const groups = [...M.values()].filter(n => n.children.length && (n.isLane || n.depth < depth)).map(g => {
          const has = id => { for (let x = M.get(id); x; x = M.get(x.parent)) if (x.id === g.id) return true; return false; };
          let i = 0, x = 0; G.edges.forEach(e => { const a = has(e.from), b = has(e.to); if (a && b) i++; else if (a || b) x++; });
          return { label: g.label, i, x };
        }).filter(g => g.i >= 2 && g.i >= 2 * g.x).sort((a, b) => b.i / (b.x + 1) - a.i / (a.x + 1)).slice(0, 3);
        warns.push(`la vista inicial enseña ${shown} piezas (${pack.name} recomienda ${top} como mucho): pliega alguna o parte el mapa en vistas${groups.length ? `; se pliegan bien ${groups.map(g => `${g.label} (${g.i} conexiones dentro, ${g.x} fuera)`).join(', ')}` : ''}`);
      }
      (spec.filters || []).forEach(f => { if (f && Array.isArray(f.nodes) && f.nodes.length > top) warns.push(`filtro «${f.label}»: ${f.nodes.length} piezas (${pack.name} recomienda ${top} como mucho)`); });
    }
    return { errors, warns };
  }

  return { CATEGORIES, define, resolve, pick, lint, check, checkFields, has: n => REG.has(n), get names() { return [...REG.keys()]; }, version: '2.0.0' };
});
