/* ELK a la medida de GraphX: de vendor/elk.bundled.js (elkjs, EPL-2.0) deja solo el algoritmo `layered`, el único
 * que usa el motor, y todo lo que ese algoritmo puede alcanzar.
 *
 *   import { slimELK } from './elk-slim.mjs';  const { code, stats } = slimELK(fuente);
 *
 * elkjs es Java compilado con GWT: un ámbito enorme con funciones sueltas, clases (`pdb(id, superclase, …)`
 * seguidas de `_.metodo = function…`) y literales de clase. No se recorta por cobertura (lo que se ejecuta en unas
 * pruebas), sino por alcance: se quitan del registro los demás algoritmos (stress, mrtree, radial, force, disco,
 * spore*, rectpacking) y después lo que ningún código vivo nombra.
 *   · una función vive si la nombra algo vivo;
 *   · una clase vive si vive uno de sus constructores o una subclase suya;
 *   · un método vive si vive su clase y algo vivo nombra esa propiedad (o la lleva en una cadena).
 * Cualquier otra sentencia se conserva. Nada de lo que queda cambia: ni el texto de una función ni su orden.
 *
 * Es una modificación de un programa EPL-2.0: vendor/elk.bundled.js conserva la fuente original, este fichero es
 * la modificación, y las cabeceras de dist/ lo dicen. tools/verify-dist.mjs compara el resultado con el original
 * sobre los ejemplos y sobre grafos al azar. */
import ts from 'typescript';

const K = ts.SyntaxKind;
export const ELK_ALGORITHMS = ['layered'];

export function slimELK(source, keep = ELK_ALGORITHMS) {
  const fail = why => { throw new Error('elk-slim: ' + why + ' (¿ha cambiado la versión de elkjs?)'); };
  const sf = ts.createSourceFile('elk.js', source, ts.ScriptTarget.ES2020, false, ts.ScriptKind.JS);
  const txt = n => source.slice(n.getStart(sf), n.end);

  /* el ámbito generado por GWT: el bloque con más sentencias del fichero */
  let scope = null;
  (function walk(n) { if ((n.kind === K.Block || n.kind === K.SourceFile) && (!scope || n.statements.length > scope.statements.length)) scope = n; ts.forEachChild(n, walk); })(sf);
  if (!scope || scope.statements.length < 5000) fail('no encuentro el ámbito generado');

  /* registro de algoritmos: `vgb(b,'layered')?registrar(…):vgb(b,'force')?…` → solo los de `keep` */
  const names = n => { const out = []; (function walk(x) { if (x.kind === K.StringLiteral) out.push(x.text); ts.forEachChild(x, walk); })(n); return out; };
  const dropped = new Set(), edits = [];
  const registry = scope.statements.find(s => s.kind === K.FunctionDeclaration && /'mrtree'/.test(txt(s)) && /'rectpacking'/.test(txt(s)) && /'layered'/.test(txt(s)));
  if (!registry) fail('no encuentro el registro de algoritmos');
  (function walk(n) {
    if (n.kind === K.ConditionalExpression || (n.kind === K.BinaryExpression && n.operatorToken.kind === K.AmpersandAmpersandToken)) {
      const cond = n.kind === K.ConditionalExpression ? n.condition : n.left, then = n.kind === K.ConditionalExpression ? n.whenTrue : n.right;
      const algs = names(cond);
      if (algs.length && !algs.some(a => keep.includes(a))) { algs.forEach(a => dropped.add(a)); edits.push([then.getStart(sf), then.end, '0']); (function mark(x) { x.gone = true; ts.forEachChild(x, mark); })(then); }
    }
    ts.forEachChild(n, walk);
  })(registry);
  if (dropped.size < 7) fail('el registro de algoritmos no tiene la forma esperada');

  /* lo que nombra un nodo: identificadores (también los locales que coincidan: sobra, nunca falta) y propiedades */
  const refs = root => {
    const ids = new Set(), props = new Set();
    (function walk(n) {
      if (n.gone) return;
      if (n.kind === K.PropertyAccessExpression) { props.add(n.name.text); walk(n.expression); return; }
      if (n.kind === K.PropertyAssignment) { props.add(n.name.text); walk(n.initializer); return; }
      if (n.kind === K.Identifier) ids.add(n.text);
      else if (n.kind === K.StringLiteral || n.kind === K.NoSubstitutionTemplateLiteral) props.add(n.text);
      ts.forEachChild(n, walk);
    })(root);
    return { ids, props };
  };

  /* --- unidades: funciones, variables, clases y el resto --- */
  const isNum = n => n && (n.kind === K.NumericLiteral || (n.kind === K.PrefixUnaryExpression && n.operand.kind === K.NumericLiteral));
  const callee = e => (e && e.kind === K.CallExpression && e.expression.kind === K.Identifier ? e.expression.text : null);
  /* createClass de GWT: la función a la que se llama con (id numérico, superclase | null, { interfaces }, …ctores) */
  const calls = new Map();
  for (const s of scope.statements) if (s.kind === K.ExpressionStatement) {
    const c = callee(s.expression), a = c && s.expression.arguments;
    if (c && a.length >= 3 && isNum(a[0])) calls.set(c, (calls.get(c) || 0) + 1);
  }
  const defineClass = [...calls].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!defineClass || calls.get(defineClass) < 1000) fail('no encuentro las definiciones de clase');

  /* un número que se repite va en una constante (`var Tte=2028`): también vale como id de clase */
  const consts = new Map();
  for (const s of scope.statements) if (s.kind === K.VariableStatement) for (const d of s.declarationList.declarations) if (isNum(d.initializer)) consts.set(d.name.text, txt(d.initializer));
  const idOf = n => (!n ? null : isNum(n) ? txt(n) : n.kind === K.Identifier && consts.has(n.text) ? consts.get(n.text) : null);
  const byName = new Map();   /* nombre → unidades que lo declaran */
  const classes = new Map();  /* id de clase → unidad */
  const units = [], roots = [];
  const unit = u => { units.push(u); return u; };
  const declare = (name, u) => { if (!byName.has(name)) byName.set(name, []); byName.get(name).push(u); };
  /* un literal de clase (`var X=Ceb('paquete','Clase',id)`) solo crea su descripción y la cuelga de la clase */
  const classLiteral = e => callee(e) && e.arguments.length >= 2 && e.arguments.every(a => [K.StringLiteral, K.Identifier, K.NumericLiteral, K.NullKeyword].includes(a.kind)) && [K.StringLiteral, K.Identifier].includes(e.arguments[0].kind);
  const inert = e => !e || [K.StringLiteral, K.NumericLiteral, K.NullKeyword, K.TrueKeyword, K.FalseKeyword, K.Identifier, K.PrefixUnaryExpression].includes(e.kind)
    || (e.kind === K.ObjectLiteralExpression && e.properties.every(p => inert(p.initializer)));
  let cls = null;
  for (const s of scope.statements) {
    if (s.kind === K.FunctionDeclaration) { declare(s.name.text, unit({ node: s, name: s.name.text })); continue; }
    if (s.kind === K.VariableStatement) {
      for (const d of s.declarationList.declarations) {
        const u = unit({ node: d, decl: s, name: d.name.text }); declare(d.name.text, u);
        if (classLiteral(d.initializer)) { const id = idOf(d.initializer.arguments[2]); if (id != null && classes.has(id)) classes.get(id).extra.push(u); }
        else if (!inert(d.initializer)) roots.push(u);
      }
      continue;
    }
    if (s.kind === K.ExpressionStatement) {
      const e = s.expression;
      if (callee(e) === defineClass) {
        const [id, sup, , ...ctors] = e.arguments;
        const cid = idOf(id), sid = idOf(sup);
        if (cid == null || (sid == null && sup.kind !== K.NullKeyword && !/^\$wnd\./.test(txt(sup)))) fail('clase con un id o una superclase que no entiendo: ' + txt(s).slice(0, 60));
        cls = unit({ node: s, cls: cid, sup: sid, members: [], extra: [] }); classes.set(cid, cls);
        ctors.forEach(c => { if (c.kind === K.Identifier) { if (!byName.has('ctor:' + c.text)) byName.set('ctor:' + c.text, []); byName.get('ctor:' + c.text).push(cls); } });
        cls.head = e; continue;
      }
      if (cls && e.kind === K.BinaryExpression && e.operatorToken.kind === K.EqualsToken && e.left.kind === K.PropertyAccessExpression && e.left.expression.kind === K.Identifier && e.left.expression.text === '_') {
        cls.members.push(unit({ node: s, member: e.left.name.text, value: e.right })); continue;
      }
    }
    roots.push(unit({ node: s })); 
    if (s.kind !== K.EmptyStatement) cls = null;
  }

  /* --- alcance --- */
  const live = new Set(), props = new Set(), waiting = new Map(), queue = [];
  const wake = u => { if (u && !live.has(u)) { live.add(u); queue.push(u); } };
  const member = m => {
    /* datos, nombres largos (toString, equals…: los llama el propio JavaScript) y lo ya nombrado */
    if (m.value.kind !== K.FunctionExpression || m.member.length > 3 || props.has(m.member)) return wake(m);
    if (!waiting.has(m.member)) waiting.set(m.member, []); waiting.get(m.member).push(m);
  };
  const see = r => {
    r.props.forEach(p => { if (!props.has(p)) { props.add(p); (waiting.get(p) || []).forEach(wake); waiting.delete(p); } });
    r.ids.forEach(name => { (byName.get(name) || []).forEach(wake); (byName.get('ctor:' + name) || []).forEach(wake); });
  };
  roots.forEach(wake);
  /* lo que rodea al ámbito (el adaptador que lo exporta) también cuenta */
  for (let u; (u = queue.pop());) {
    if (u.cls) {
      if (u.sup != null) { if (!classes.has(u.sup)) fail('superclase desconocida ' + u.sup); wake(classes.get(u.sup)); }
      /* los constructores que nadie nombra no resucitan la clase, pero si vive hacen falta para definirla */
      see(refs(u.head)); u.members.forEach(member); u.extra.forEach(wake);
    } else see(refs(u.member ? u.value : u.node));
  }

  /* --- salida: el mismo texto sin lo que ha muerto --- */
  const cuts = edits.slice();
  const deadDecl = new Map();
  for (const u of units) if (!live.has(u)) {
    if (u.decl) { if (!deadDecl.has(u.decl)) deadDecl.set(u.decl, new Set()); deadDecl.get(u.decl).add(u.node); }
    else cuts.push([u.node.getStart(sf), u.node.end, '']);
  }
  deadDecl.forEach((dead, s) => {
    const left = s.declarationList.declarations.filter(d => !dead.has(d));
    cuts.push([s.getStart(sf), s.end, left.length ? 'var ' + left.map(txt).join(',') + ';' : '']);
  });
  cuts.sort((a, b) => a[0] - b[0]);
  let code = '', at = 0;
  for (const [a, b, r] of cuts) { if (a < at) continue; code += source.slice(at, a) + r; at = b; }
  code += source.slice(at);
  const count = (list, f) => list.filter(f).length;
  return {
    code, dropped: [...dropped],
    stats: { bytes: [Buffer.byteLength(source), Buffer.byteLength(code)],
      functions: [count(units, u => u.node.kind === K.FunctionDeclaration), count(units, u => u.node.kind === K.FunctionDeclaration && live.has(u))],
      classes: [classes.size, count([...classes.values()], u => live.has(u))],
      methods: [count(units, u => u.member), count(units, u => u.member && live.has(u))] }
  };
}
