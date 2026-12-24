/* GraphX · componentes de React.
 *
 * Las formas de GraphX (graphx-shapes.js) son funciones puras que devuelven un árbol SVG. Este
 * módulo convierte ese árbol en elementos de React, así que una forma se ve igual en el motor y en
 * una aplicación de React: mismas clases, mismos tokens, mismos efectos.
 *
 *   <GraphX spec={spec} />, <GraphX mermaid={texto} />       el diagrama entero (monta el motor)
 *   o <GraphX plantuml={texto} />
 *   <GraphXShape node={{ label, shape: 'decision' }} />       una forma suelta
 *   <GraphXScope>…</GraphXScope>                              tokens de color para formas sueltas
 *   Shapes.Decision, Shapes.Table…                            un componente por forma
 *   Shapes.File, Shapes.Folder, Shapes.FolderOpen             las tarjetas del árbol de ficheros
 *
 * Necesita React (16.8+) y graphx-shapes.js. `GraphX` necesita además el motor (graphx.js) y, para
 * `mermaid`, graphx-mermaid.js (para `plantuml`, graphx-plantuml.js). Sin JSX: funciona cargado desde
 * un <script> o desde un bundler.                                                                    */
(function (root, factory) {
  const gx = () => root.GraphX || {};
  if (typeof module === 'object' && module.exports) module.exports = factory(require('react'), gx);
  else {
    /* en un bundler con ESM, react/index.mjs llama a la fábrica con su React */
    root.GraphXReactFactory = factory;
    if (root.React) root.GraphXReact = factory(root.React, gx);
  }
})(typeof window !== 'undefined' ? window : globalThis, function (React, getGX) {
  'use strict';
  const h = React.createElement;
  const { useEffect, useMemo, useRef } = React;
  /* la última versión de un valor, sin que cambiarla dispare un efecto (callbacks de GraphX) */
  function useLatest(v) { const r = useRef(v); r.current = v; return r; }

  /* atributos del árbol → props de React: class → className, text-anchor → textAnchor, style → objeto */
  const camel = k => (/^(data|aria)-/.test(k) ? k : k.replace(/-([a-z])/g, (_, c) => c.toUpperCase()));
  function styleObj(str) {
    const o = {};
    String(str).split(';').forEach(d => { const i = d.indexOf(':'); if (i > 0) o[d.slice(0, i).trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = d.slice(i + 1).trim(); });
    return o;
  }
  function props(attrs, key) {
    const p = { key };
    for (const k in attrs) {
      if (k === 'class') p.className = attrs[k];
      else if (k === 'style') p.style = styleObj(attrs[k]);
      else p[camel(k)] = attrs[k];
    }
    return p;
  }
  /* el icono de una pieza: el mismo dibujo que el motor (fondo redondeado y trazo de 16×16) */
  function glyphEl(a, key, icons) {
    const d = icons[a.kind] || icons.other || '';
    if (a.bare) return h('path', { key, d, className: 'gx-glyph-ic gx-bigic', transform: `translate(${a.x},${a.y}) scale(${a.size / 16})` });
    return h('g', { key, className: 'gx-glyph', transform: `translate(${a.x},${a.y})` },
      h('rect', { width: a.size, height: a.size, rx: a.size * .28, className: 'gx-glyph-bg' }),
      h('path', { d, className: 'gx-glyph-ic', transform: `translate(5,5) scale(${(a.size - 10) / 16})` }));
  }
  function toReact(node, key, icons) {
    if (node.tag === 'glyph') return glyphEl(node.attrs, key, icons);
    const kids = node.children.map((c, i) => toReact(c, i, icons));
    if (node.text != null) kids.push(node.text);
    return h(node.tag, props(node.attrs, key), ...kids);
  }

  /* medir texto en el navegador (canvas) para que el tamaño coincida con el del motor */
  let ctx2d = null;
  function textW(text, size, weight, mono) {
    if (ctx2d === null) { try { ctx2d = document.createElement('canvas').getContext('2d') || false; } catch (_) { ctx2d = false; } }
    if (!ctx2d) return null;
    ctx2d.font = `${weight || 400} ${size}px ${mono ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'system-ui, -apple-system, "Segoe UI", sans-serif'}`;
    return ctx2d.measureText(String(text)).width;
  }

  /* Una forma suelta. `state`: 'lit' (iluminada) o 'sel' (seleccionada); `color`: el de la pieza;
     `delta`: added | modified | removed. El resto de la pieza (`rows`, `span`, `score`…) va en `node`. */
  function GraphXShape(p) {
    const GX = getGX(), S = GX.shapes;
    /* `open`: la tarjeta de detalle abierta; `hits`: coincidencias de un filtro (tarjetas del árbol de ficheros) */
    const node = Object.assign({ kind: 'other', label: '' }, p.node, p.shape ? { shape: p.shape } : null, p.open != null ? { _open: !!p.open } : null, p.hits != null ? { _hits: p.hits } : null);
    const ctx = useMemo(() => {
      const est = S && S.estW;
      return { textW: (t, sz, w, m) => { const v = textW(t, sz, w, m); return v == null ? est(t, sz, w, m) : v; }, lang: p.lang, dir: p.dir || 'right', span: p.span || null, maxValue: p.maxValue || 1, now: p.now != null ? p.now : Date.now() };
    }, [p.lang, p.dir, p.span, p.maxValue, p.now, S]);
    if (!S || !S.has(node.shape)) return null;
    const lay = S.measure(node, ctx);
    const w = p.width || lay.w, hh = p.height || lay.h;
    const tree = S.render(node, w, hh, ctx, lay);
    const icons = p.icons || GX.icons || {};
    /* color de acento, relleno y texto: props o, si son texto, los de la pieza ({ light, dark } → el claro) */
    /* un color que venga de los datos solo pasa si es un color CSS (va dentro de un atributo style) */
    const COLOR = /^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla|oklch|oklab|lab|lch)\([0-9.,%\s/+-]+(deg|turn|rad)?[0-9.,%\s/+-]*\)|[a-z]{3,20})$/i;
    const safe = v => (typeof v === 'string' && COLOR.test(v.trim()) ? v.trim() : null);
    const pick = v => safe(typeof v === 'string' ? v : v && v.light);
    const tint = safe(p.iconColor) || pick(node.iconColor);
    const color = safe(p.color) || pick(node.color), fill = safe(p.fill) || pick(node.fill), text = safe(p.textColor) || pick(node.textColor);
    const cls = ['gx-node', 'gx-leaf', 'gx-shape', 'fam-' + tree.family, 'sh-' + node.shape, 'd-' + (p.delta || node.delta || 'unchanged'), p.state || '', S.finishOf(node) ? 'gx-finish-' + node.finish : '', tint ? 'has-ic' : '', color ? 'has-c' : '', fill ? 'has-f' : '', text ? 'has-t' : '', p.className || ''].filter(Boolean).join(' ');
    const style = color || fill || text || tint ? Object.assign({}, tint ? { '--gx-ic': tint } : null, color ? { '--gx-c': color } : null, fill ? { '--gx-f': fill } : null, text ? { '--gx-tc': text } : null) : undefined;
    const pad = p.pad != null ? p.pad : 6;
    const g = h('g', { className: cls, style, transform: `translate(${pad},${pad})`, onClick: p.onClick, tabIndex: p.onClick ? 0 : undefined, role: p.onClick ? 'button' : undefined, 'aria-label': tree.ariaLabel || node.label },
      tree.children.map((c, i) => toReact(c, i, icons)));
    if (p.asGroup) return g;
    return h('svg', { className: 'gx-svg gx-shape-svg', width: w + pad * 2, height: hh + pad * 2, viewBox: `0 0 ${w + pad * 2} ${hh + pad * 2}`, role: 'img', 'aria-label': tree.ariaLabel || node.label }, g);
  }

  /* los tokens de color de GraphX (claro y oscuro) para formas fuera de un diagrama */
  function GraphXScope(p) {
    return h('div', { className: 'gx gx-scope' + (p.className ? ' ' + p.className : ''), style: p.style }, p.children);
  }

  /* El diagrama entero: monta el motor en un div y lo destruye al desmontar o al cambiar la
     entrada. Los errores de conversión de Mermaid o de PlantUML llegan por `onError`. */
  function GraphX(p) {
    const ref = useRef(null), instance = useRef(null);
    const { spec, mermaid, plantuml, lang, height, fx, theme, effects, insights } = p;
    const effectsRef = useLatest(effects), insightsRef = useLatest(insights);
    const insightsKey = JSON.stringify(insights), themeKey = JSON.stringify(theme), themeRef = useLatest(theme);
    const effectsKey = JSON.stringify(effects);
    const cb = useLatest({ onReady: p.onReady, onError: p.onError, onWarnings: p.onWarnings, on: p.on });
    /* un spec escrito en línea es un objeto nuevo en cada render: se compara por contenido para no
       volver a montar el motor si no ha cambiado */
    const specKey = useMemo(() => (spec == null ? null : JSON.stringify(spec)), [spec]);
    /* `fx`: los efectos de graphx-fx (un preset, un objeto o false); se comparan por contenido */
    const fxKey = useMemo(() => (fx == null ? null : JSON.stringify(fx)), [fx]);
    useEffect(() => {
      const { onReady, onError, onWarnings } = cb.current;
      const GX = getGX(), host = ref.current;
      if (!host || !GX.mount) return undefined;
      let inst = null;
      try {
        let s = spec;
        if (mermaid != null) {
          if (!GX.fromMermaid) throw new Error('GraphX: falta graphx-mermaid.js para convertir Mermaid');
          const r = GX.fromMermaid(mermaid, { lang });
          s = r.spec;
          if (r.warnings.length && onWarnings) onWarnings(r.warnings);
        } else if (plantuml != null) {
          if (!GX.fromPlantUML) throw new Error('GraphX: falta graphx-plantuml.js para convertir PlantUML');
          const r = GX.fromPlantUML(plantuml, { lang });
          s = r.spec;
          if (r.warnings.length && onWarnings) onWarnings(r.warnings);
        }
        if (!s) return undefined;
        /* `on` se lee al llegar cada evento: cambiarlo no vuelve a montar el motor */
        inst = GX.mount(host, s, { lang, height, fx, theme: themeRef.current, effects: effectsRef.current, insights: insightsRef.current, on: (name, detail) => { const f = cb.current.on; if (f) f(name, detail); } });
        instance.current = inst;
        if (onReady) onReady(inst);
      } catch (e) { if (onError) onError(e); else if (typeof console !== 'undefined') console.error(e); }
      return () => { if (inst) inst.destroy(); instance.current = null; };
    }, [specKey, mermaid, plantuml, lang, height, fxKey]);
    /* cambiar estas props actualiza la instancia sin volver a montarla; el montaje ya las aplica, y un motor anterior no las tiene */
    const applied = useRef({ effects: effectsKey, insights: insightsKey, theme: themeKey });
    useEffect(() => {
      const gx = instance.current, was = applied.current;
      if (gx && was.effects !== effectsKey && gx.setEffects) gx.setEffects(effects === undefined ? spec && spec.effects : effects);
      if (gx && was.insights !== insightsKey && gx.setInsights) gx.setInsights(insights === undefined ? spec && spec.insights : insights);
      if (gx && was.theme !== themeKey && gx.setTheme) gx.setTheme(theme === undefined ? spec && spec.theme : theme);
      applied.current = { effects: effectsKey, insights: insightsKey, theme: themeKey };
    }, [effectsKey, insightsKey, themeKey]);
    return h('div', { ref, className: 'gx-host' + (p.className ? ' ' + p.className : ''), style: p.style });
  }

  /* un componente por forma: <Shapes.Decision node={{ label: '¿Stock?' }} /> */
  const pascal = n => n.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase());
  const Shapes = {};
  const S0 = getGX().shapes;
  (S0 ? S0.names : []).forEach(name => {
    const C = p => h(GraphXShape, Object.assign({}, p, { shape: name }));
    C.displayName = 'GraphX.' + pascal(name);
    Shapes[pascal(name)] = C;
  });

  return { GraphX, GraphXShape, GraphXScope, Shapes, toReact };
});
