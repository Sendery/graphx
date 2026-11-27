/* Verificación del conversor de PlantUML (graphx-plantuml.js), sin navegador.
 *   node tools/verify-plantuml.mjs            convierte, valida y comprueba cada examples/plantuml/*.puml
 *   node tools/verify-plantuml.mjs --mount    además monta cada diagrama en jsdom con ELK (más lento)
 * Cada ejemplo pasa por el modelo del motor (buildModel), por el mismo validador que el ensamblador
 * (graphx-build.mjs --check --strict) y por unas comprobaciones de lo que tiene que haber salido:
 * tipo, formas, relaciones UML, multiplicidades, anidamiento, flujos. Después, sintaxis suelta.       */
import fs from 'fs';
import os from 'os';
import path from 'path';
import vm from 'vm';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const EX = path.join(ROOT, 'examples', 'plantuml');
const sb = { console: { warn() {}, error() {}, log() {} } }; sb.globalThis = sb; vm.createContext(sb);
for (const f of ['graphx-shapes.js', 'graphx-layouts.js', 'graphx.js', 'graphx-plantuml.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sb);
const conv = (text, o) => { const r = sb.GraphX.fromPlantUML(text, o); return Object.assign(r, { spec: JSON.parse(JSON.stringify(r.spec)) }); };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gx-puml-'));

const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); console.log((c ? '  ✓ ' : '  ✗ ') + m); };
const node = (s, id) => s.nodes.find(n => n.id === id) || {};
const edge = (s, a, b) => s.edges.find(e => e.from === a && e.to === b) || {};
const msgs = s => s.flows[0].messages;
/* pasa por el validador del ensamblador: 0 errores y 0 avisos con --strict */
function strict(spec, name) {
  const f = path.join(TMP, name + '.json'); fs.writeFileSync(f, JSON.stringify(spec));
  let out = '';
  try { out = execFileSync('node', [path.join(ROOT, 'graphx-build.mjs'), f, '--check', '--strict'], { encoding: 'utf8' }); }
  catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); }
  return { ok: /✓ válido · 0 avisos/.test(out), out };
}

/* lo que tiene que salir de cada ejemplo */
const CHECKS = {
  class: (s, r) => {
    ok(r.type === 'class' && s.nodes.length === 14 && s.edges.length === 12, 'tipo class: 14 piezas (2 paquetes, 10 clases, 2 notas) y 12 conexiones');
    ok(s.title === 'Tienda · modelo de pedidos' && s.direction === 'down' && s.layout.cards === 'fit' && s.layout.trunks === false, 'title, dirección y layout de clases (cards fit, sin troncos)');
    ok(node(s, 'Pedido').parent === 'dominio' && node(s, 'dominio').frame === 'package' && node(s, 'RepositorioPedidos').parent === 'infra', 'package "…" as X { } → contenedor con pestaña de paquete');
    ok(s.levels && s.levels[0].label === 'Paquete' && s.levels[1].label === 'Clase' && s.initialDepth === 1, 'niveles con nombre y todo abierto');
    const p = node(s, 'Pedido');
    ok(p.shape === 'class' && p.stereotype === 'aggregate root' && !!p.color && !!p.fill, 'clase con estereotipo y color #E8F0FE');
    ok(p.rows.length === 5 && p.rows[0].vis === '-' && p.rows[0].type === 'EstadoPedido' && p.rows[0].section === 'attr', 'atributo: visibilidad, nombre y tipo; el separador -- no es una fila');
    ok(p.rows.some(x => x.name === 'nuevo(cliente : Cliente)' && x.static && x.type === 'Pedido' && x.section === 'method'), 'método {static} con su tipo de retorno');
    ok(node(s, 'Entidad').abstract === true && node(s, 'Entidad').rows.some(x => x.abstract && x.name === 'validar()'), 'abstract class y {abstract}');
    ok(node(s, 'EstadoPedido').kind === 'enum' && node(s, 'EstadoPedido').rows.length === 4 && !node(s, 'EstadoPedido').rows[0].section, 'enum con sus valores');
    ok(node(s, 'Pagable').kind === 'interface' && node(s, 'Pagable').stereotype === 'interface', 'interface → «interface»');
    ok(edge(s, 'Pedido', 'Entidad').rel === 'generalization' && edge(s, 'Pedido', 'Pagable').rel === 'realization', '<|-- y <|..: el hijo va a su padre (triángulo en el padre)');
    const c = edge(s, 'Pedido', 'LineaPedido');
    ok(c.rel === 'composition' && c.tailLabel === '1' && c.headLabel === '1..*' && c.label === 'líneas', '"1" *-- "1..*" : líneas > → composición desde el todo, multiplicidades y etiqueta sin el >');
    const a = edge(s, 'Cliente', 'Pedido');
    ok(a.rel === 'aggregation' && a.tailLabel === '1' && a.headLabel === '0..*', 'o-- → agregación desde el todo');
    ok(edge(s, 'Pedido', 'EstadoPedido').rel === 'navigable' && edge(s, 'LineaPedido', 'Dinero').rel === 'dependency', '--> navegable, ..> dependencia');
    ok(edge(s, 'PasarelaPago', 'Pagable').rel === 'usage' && !edge(s, 'PasarelaPago', 'Pagable').label, ': <<use>> → rel usage (sin etiqueta repetida)');
    ok(s.nodes.filter(n => n.shape === 'note').length === 2 && edge(s, 'N1', 'LineaPedido').head === 'none' && edge(s, 'N1', 'LineaPedido').line === 'dashed', 'note right of y note "…" as N1 + N1 .. X');
    ok(s.legend.edges.some(e => e.rel === 'composition') && s.legend.edges.some(e => e.line === 'dashed' && e.head === 'none'), 'leyenda con las relaciones usadas y la línea de nota');
    ok(/Clase «aggregate root» con 2 atributos y 3 métodos/.test(p.summary) && /Hereda de: Entidad/.test(p.summary), 'summary: «Clase … con N atributos y M métodos» y sus relaciones');
  },
  object: (s, r) => {
    ok(r.type === 'object' && s.nodes.length === 8 && s.edges.length === 7, 'tipo object: 7 objetos y una nota; 7 conexiones');
    ok(node(s, 'p').shape === 'object' && node(s, 'p').label === 'pedido1042 : Pedido' && node(s, 'p').rows[0].name === 'numero' && node(s, 'p').rows[0].type === '1042', 'object "x : T" as p { campo = valor } → filas name = valor');
    ok(node(s, 'envio').rows.every(x => typeof x === 'string' && / => /.test(x)), 'map { clave => valor }');
    ok(edge(s, 'p', 'l1').rel === 'composition' && edge(s, 'ana', 'p').label === 'realizó', 'composición entre objetos y etiqueta');
  },
  component: (s, r) => {
    ok(r.type === 'component' && s.nodes.length === 14 && s.edges.length === 11, 'tipo component: 14 piezas, 11 conexiones');
    ok(s.direction === 'right', 'left to right direction → right');
    ok(node(s, 'web').shape === 'component' && node(s, 'web').parent === 'Frontend' && node(s, 'web').label === 'Web de la tienda', '[Largo] as X dentro de un package');
    ok(node(s, 'rest').shape === 'interface' && node(s, 'ipagos').shape === 'interface', '() "…" as I e interface → bola de interfaz');
    ok(node(s, 'api').stereotype === 'REST' && node(s, 'db').shape === 'datastore' && node(s, 'bus').shape === 'cylinder-h' && node(s, 'banco').shape === 'cloud', 'estereotipo, database, queue y cloud');
    ok(edge(s, 'api', 'ipagos').rel === 'usage' && edge(s, 'rest', 'api').rel === 'association', '..> : <<use>> y - (asociación)');
  },
  deployment: (s, r) => {
    ok(r.type === 'deployment' && s.nodes.length === 13 && s.edges.length === 9, 'tipo deployment: 13 piezas, 9 conexiones');
    ok(node(s, 'k8s').frame === 'node' && node(s, 'pod1').parent === 'k8s' && node(s, 'jar').parent === 'pod1' && node(s, 'jar').shape === 'artifact', 'node { node { artifact } } → tres niveles, marco de nodo');
    ok(node(s, 'bastion').shape === 'uml-node' && node(s, 's3').kind === 'datastore' && node(s, 'rds').stereotype === 'primaria', 'nodo suelto, storage y estereotipo');
    ok(s.levels.length === 3 && s.initialDepth === 2, 'tres niveles, abiertos');
    ok(edge(s, 'rds', 'replica').rel === 'dependency' && edge(s, 'rds', 'replica').label === 'replicación', '..> : texto → dependencia con etiqueta');
  },
  usecase: (s, r) => {
    ok(r.type === 'usecase' && s.nodes.length === 13 && s.edges.length === 12, 'tipo usecase: 13 piezas, 12 conexiones');
    ok(['cli', 'reg', 'admin', 'pg'].every(id => node(s, id).shape === 'actor') && node(s, 'admin').label === 'Administrador', 'actor X, actor "…" as X y actor :…: as X');
    ok(node(s, 'UC7').shape === 'usecase' && node(s, 'UC7').label === 'Consultar pedidos' && node(s, 'UC1').parent === 'Tienda-online', 'usecase "…" as X y (…) as X dentro del sistema');
    ok(edge(s, 'UC3', 'UC4').rel === 'include' && edge(s, 'UC7', 'UC4').rel === 'include' && edge(s, 'UC5', 'UC3').rel === 'extend', '.> : include, : <<include>> y : extend');
    ok(edge(s, 'reg', 'cli').rel === 'generalization' && node(s, 'Tienda-online').frame === 'solid', 'herencia entre actores; rectangle → marco');
  },
  state: (s, r) => {
    ok(r.type === 'state' && s.nodes.length === 14 && s.edges.length === 14, 'tipo state: 14 piezas, 14 transiciones');
    ok(node(s, 'start').shape === 'start' && s.nodes.filter(n => n.shape === 'end').length === 2, '[*] → inicio y fin');
    ok(node(s, 'Preparando').parent === 'Pagado' && s.nodes.some(n => n.shape === 'start' && n.parent === 'Pagado'), 'estado compuesto con su propio [*]');
    ok(node(s, 'PendientePago').label === 'Pendiente de pago' && node(s, 'decide').shape === 'choice', 'state "…" as X y <<choice>>');
    ok(node(s, 'Borrador').shape === 'state' && node(s, 'Borrador').rows[0] === 'entry / crearCarrito()' && node(s, 'Cancelado').rows[0] === 'do / liberarStock()', 'X : entry / … → filas del estado');
    const e = edge(s, 'PendientePago', 'Pagado');
    ok(e.label === 'pagoAceptado / emitirRecibo()' && /Evento: pagoAceptado/.test(e.summary) && /Acción: emitirRecibo/.test(e.summary), 'evento [guarda] / acción en la etiqueta y en palabras');
    ok(!!node(s, 'Pagado').color && s.fx && s.fx.play === true && s.layout.cycles === 'order', 'color, ▶ Flujo y ciclos por orden');
    ok(node(s, 'Pagado').frame === 'rounded' && !node(s, 'Preparando').frame, 'el estado compuesto lleva las esquinas redondas de un estado (frame: rounded)');
  },
  sequence: (s, r) => {
    const f = s.flows[0], M = msgs(s);
    ok(r.type === 'sequence' && s.graphTab === false && f.participants.join() === 'cli,web,api,db,pg,kafka', 'solo secuencia, 6 participantes en orden');
    ok(node(s, 'cli').shape === 'actor' && node(s, 'db').shape === 'datastore' && node(s, 'kafka').shape === 'cylinder-h' && node(s, 'pg').stereotype === 'externo', 'actor, database, queue y estereotipo');
    ok(s.lanes.length === 1 && node(s, 'api').lane === s.lanes[0].id && !node(s, 'pg').lane, 'box … end box → carril');
    ok(M.find(m => m.id === 'm2').activate === 'api' && M.find(m => m.id === 'm6').deactivate === 'pg', '++ activa al destino, -- desactiva al origen');
    const ret = M.find(m => m.label === '200 OK');
    ok(ret && ret.from === 'api' && ret.to === 'web' && ret.kind === 'return' && ret.deactivate === 'api', 'return vuelve a quien activó y cierra la activación');
    ok(M.some(m => m.kind === 'phase' && m.label === 'Cobro'), '== Cobro == → fase');
    ok(M.filter(m => m.kind === 'block').length === 2 && M.filter(m => m.kind === 'else').length === 1 && M.filter(m => m.kind === 'end').length === 2, 'alt/else/end y ref over → marcos');
    ok(M.some(m => m.kind === 'note' && m.block == null && m.over.join() === 'cli,web'), 'ref over A, B : texto');
    ok(M.some(m => m.kind === 'self') && M.some(m => m.head === 'open' && m.to === 'kafka') && M.some(m => m.kind === 'return' && m.from === 'db'), 'automensaje, ->> con punta abierta y --> de respuesta');
    ok(M.filter(m => m.from).map(m => m.id).join() === Array.from({ length: 11 }, (_, i) => 'm' + (i + 1)).join(), 'los mensajes se numeran m1…m11');
  },
  activity: (s, r) => {
    ok(r.type === 'activity' && s.nodes.length === 20 && s.edges.length === 23, 'tipo activity: 20 piezas, 23 flechas');
    ok(s.nodes.filter(n => n.shape === 'start').length === 1 && s.nodes.filter(n => n.shape === 'end').length === 2, 'start y dos stop');
    ok(s.nodes.filter(n => n.shape === 'decision').length === 4 && edge(s, 'Hay-stock-de-todo', 'Avisar-al-cliente').label === 'no', 'if/else, while y repeat → rombos con ramas etiquetadas');
    ok(edge(s, 'Reservar-linea', 'Quedan-lineas').from === 'Reservar-linea' && edge(s, 'Peso-incorrecto', 'Pesar-paquete').label === 'sí', 'endwhile y repeat while vuelven atrás');
    ok(s.nodes.filter(n => n.shape === 'fork').length === 2 && edge(s, 'fork', 'Preparar-paquete').from && edge(s, 'Imprimir-etiqueta', 'join').from, 'fork / fork again / end fork → dos barras');
    ok(s.lanes.length === 2 && node(s, 'Pesar-paquete').lane === 'Almacen' && node(s, 'Recibir-pedido').lane === 'Tienda', '|Calle| → carriles');
    ok(node(s, 'Entregar-al-transportista').shape === 'signal-send' && s.nodes.some(n => n.shape === 'note'), ':acción> → envío de señal; note right');
    ok(s.direction === 'down' && s.layout.cycles === 'order' && s.fx.play === true, 'de arriba abajo, bucles como vuelta atrás, ▶ Flujo');
  }
};

for (const f of fs.readdirSync(EX).filter(f => f.endsWith('.puml')).sort()) {
  const name = f.replace(/\.puml$/, '');
  const text = fs.readFileSync(path.join(EX, f), 'utf8');
  console.log(`— ${name} —`);
  let r;
  try { r = conv(text); } catch (e) { ok(false, `convierte (${e.message})`); continue; }
  ok(r.warnings.length === 0, `sin avisos del conversor${r.warnings.length ? ': ' + r.warnings.join(' | ') : ''}`);
  ok(sb.GraphX.plantuml.detect(text) === r.type && r.type === name, `detect() → ${r.type}`);
  ok(sb.GraphX.buildModel(r.spec).warn.length === 0, 'buildModel sin avisos');
  ok(r.spec.nodes.every(n => n.summary && /^[A-Za-z0-9][A-Za-z0-9._:/-]*$/.test(n.id)), 'todas las piezas tienen summary e id válido');
  const st = strict(r.spec, name);
  ok(st.ok, 'pasa el validador del ensamblador (--check --strict)' + (st.ok ? '' : '\n' + st.out));
  if (CHECKS[name]) { try { CHECKS[name](r.spec, r); } catch (e) { ok(false, 'comprobaciones: ' + e.message); } }
  /* en inglés: los mismos números, los textos generados en inglés y válido igual */
  let en; try { en = conv(text, { lang: 'en' }); } catch (e) { ok(false, `convierte en inglés (${e.message})`); continue; }
  const sEn = strict(en.spec, name + '.en');
  ok(en.spec.lang === 'en' && en.spec.nodes.length === r.spec.nodes.length && en.warnings.length === 0 && sEn.ok && !/ Contiene | Llega desde| con \d/.test(en.spec.nodes.map(n => n.summary).join(' ')), 'en inglés: mismo diagrama, textos en inglés, válido');
}

/* casos sueltos: sintaxis que tiene que entenderse (o avisar con su línea) */
console.log('— sintaxis suelta —');
const one = (t, o) => conv(t, o).spec;
let s, r;

r = conv(`' sin @startuml
/' comentario
   de bloque '/
skinparam class {
  BackgroundColor #fff
}
!include common.iuml
class A
class B /' en línea '/
A --> B
esto no es nada
A ??? B`);
ok(r.spec.nodes.length === 2 && r.spec.edges.length === 1, 'sin @startuml, comentarios de línea y de bloque, skinparam { } en silencio');
ok(r.warnings.length === 3 && /^línea 7: .*!include common\.iuml/.test(r.warnings[0]) && /^línea 11: se ignora «esto no es nada»/.test(r.warnings[1]) && /^línea 12: /.test(r.warnings[2]), '!include y las líneas que no se entienden avisan con su número de línea');

s = one(`@startuml
class A
class B
class C
class D
class E
class F
class G
class H
A -up-> B
A -[#red]-> C
A -[hidden]- D
A --|> E
F ..|> E
A --* G
A --o H
G +-- H
B <-- C
B .. D
A x-- F
C }|--o{ D
@enduml`);
ok(!s.edges.some(e => e.to === 'D' && e.from === 'A'), '-[hidden]- no se dibuja');
ok(edge(s, 'A', 'B').rel === 'navigable' && !!edge(s, 'A', 'C').color, 'dirección (-up->) y color (-[#red]->)');
ok(edge(s, 'A', 'E').rel === 'generalization' && edge(s, 'F', 'E').rel === 'realization', '--|> y ..|> (el triángulo a la derecha)');
ok(edge(s, 'G', 'A').rel === 'composition' && edge(s, 'H', 'A').rel === 'aggregation' && edge(s, 'G', 'H').rel === 'containment', '--* y --o: el todo es el de la derecha; +-- contención');
ok(edge(s, 'C', 'B').rel === 'navigable' && edge(s, 'B', 'D').line === 'dashed' && edge(s, 'B', 'D').rel === 'association', '<-- invierte el sentido; .. asociación discontinua');
ok(edge(s, 'F', 'A').head === 'cross' && edge(s, 'F', 'A').rel === 'association', 'x-- → aspa en el extremo de A');
ok(edge(s, 'C', 'D').tail === 'one-many' && edge(s, 'C', 'D').head === 'zero-many', '}|--o{ → patas de gallo');
s = one('class A\nclass B\nclass C\nclass D\nA #-- B\nC }-- D\nC --{ A');
ok(edge(s, 'B', 'A').head === 'square' && edge(s, 'D', 'C').head === 'many' && edge(s, 'C', 'A').head === 'many' && /many/.test(edge(s, 'D', 'C').summary), '#-- → cuadrado; }-- y --{ → pata de gallo sin barra');
ok(strict(s, 'marcas').ok, 'y pasa el validador del ensamblador');

s = one(`@startuml
class Caja<T>
class "Nombre largo" as L
class L2 as "Otro nombre"
abstract Base
interface I1
interface I2
class Hijo extends Base implements I1, I2 <<servicio>> <<v2>>
Hijo : +campo : int
Hijo : String nombre
Hijo : void ejecutar(int n)
Caja --> L
note left of L
  varias
  líneas
end note
L2 -- Caja
note on link : una nota en la línea
@enduml`);
ok(node(s, 'Caja').label === 'Caja<T>' && node(s, 'L').label === 'Nombre largo' && node(s, 'L2').label === 'Otro nombre', 'genéricos y alias en los dos sentidos');
ok(edge(s, 'Hijo', 'Base').rel === 'generalization' && edge(s, 'Hijo', 'I1').rel === 'realization' && edge(s, 'Hijo', 'I2').rel === 'realization', 'extends / implements en la declaración');
ok(JSON.stringify(node(s, 'Hijo').stereotype) === '["servicio","v2"]' && node(s, 'Base').abstract, 'varios estereotipos; abstract suelto');
const hr = node(s, 'Hijo').rows;
ok(hr.length === 3 && hr[1].name === 'nombre' && hr[1].type === 'String' && hr[2].name === 'ejecutar(int n)' && hr[2].type === 'void', 'A : miembro, estilo Java «Tipo nombre» y «void m()»');
ok(s.nodes.some(n => n.shape === 'note' && n.label === 'varias\nlíneas') && /una nota en la línea/.test(edge(s, 'L2', 'Caja').summary), 'note … end note de varias líneas y note on link');

s = one(`@startuml
[*] --> Activo
state Activo {
  [*] --> A1
  A1 --> A2
  --
  [*] --> B1
  B1 -> B2 : evento
}
state F <<fork>>
state "Con texto" as T : una descripción
Activo --> F
F --> T
T --> Activo[H]
T --> [H*]
@enduml`);
const regs = s.nodes.filter(n => n.parent === 'Activo' && n.frame);
ok(regs.length === 2 && regs.every(n => n.frame === 'dashed') && node(s, 'A1').parent === regs[0].id && node(s, 'B1').parent === regs[1].id, '-- parte el compuesto en dos regiones, cada una con su [*]');
ok(s.nodes.filter(n => n.shape === 'start').length === 3, 'un [*] inicial por ámbito (raíz y dos regiones)');
ok(node(s, 'F').shape === 'fork' && node(s, 'T').rows[0] === 'una descripción' && node(s, 'T').label === 'Con texto', '<<fork>> y state "…" as X : descripción');
ok(s.nodes.some(n => n.shape === 'history' && n.parent === 'Activo') && s.nodes.some(n => n.shape === 'history-deep'), 'X[H] y [H*]');

s = one(`@startuml
participant "Segundo" as B order 20
participant A order 10
[-> A : llega
A -> B ++ : crea
A ->x B : perdido
A <- B : vuelve
A <-> B : en los dos sentidos
A -> C ** : nace
A -> C !! : muere
create D
A -> D : hola
group Mi grupo [detalle]
  A -> ] : sale
end
note across : para todos
@enduml`);
let M = msgs(s);
ok(s.flows[0].participants.slice(0, 2).join() === 'A,B', 'order N reordena los participantes');
ok(M[0].from === null && M[0].found === true && M[0].to === 'A' && !M[0].side && /fuera/.test(M[0].summary), '[-> X: mensaje encontrado (from: null, found: true)');
ok(M.some(m => m.label === 'sale' && m.from === 'A' && m.to === null && m.lost === true && !m.side), '-> ]: mensaje perdido (to: null, lost: true)');
ok(strict(s, 'fuera').ok, 'encontrados y perdidos pasan el validador del ensamblador');
ok(M.some(m => m.head === 'cross') && M.some(m => m.from === 'B' && m.to === 'A' && m.label === 'vuelve') && M.some(m => m.tail === 'arrow' && /dos sentidos/.test(m.summary)), '->x, <- (al revés) y <->');
ok(M.some(m => m.kind === 'create' && m.node === 'C') && M.some(m => m.kind === 'destroy' && m.node === 'C') && M.some(m => m.kind === 'create' && m.node === 'D'), '** y create crean; !! destruye');
ok(M.some(m => m.kind === 'block' && m.title === 'Mi grupo' && m.label === 'detalle') && M.some(m => m.kind === 'note' && m.over.length === 2), 'group Título [etiqueta] y note across');
s = one(`@startuml
participant A
participant B
collections W
[o-> A : con punto
A ->o] : sale con punto
A <-] : desde la derecha
[<- B : hacia la izquierda
?-> B : corto
A -\\ B : arriba
A -/ B : abajo
B /- A : arriba al revés
A ->x] : perdido con aspa
note right : tras un perdido
@enduml`);
M = msgs(s);
const by = l => M.find(m => m.label === l) || {};
ok(by('con punto').found && !by('con punto').tail && by('sale con punto').lost && !by('sale con punto').head, '[o-> y ->o]: el círculo es el propio punto (sin punta de más)');
ok(by('desde la derecha').found && by('desde la derecha').side === 'right' && by('desde la derecha').to === 'A' && by('hacia la izquierda').lost && by('hacia la izquierda').side === 'left' && by('hacia la izquierda').from === 'B' && by('corto').found && by('corto').to === 'B', '<-] y [<-: el punto al otro lado (side); ?-> también');
ok(by('arriba').head === 'half-top' && by('abajo').head === 'half-bottom' && by('arriba al revés').head === 'half-top' && by('arriba al revés').from === 'A', '-\\ y -/ (y /- escrito al revés): medias puntas');
ok(by('perdido con aspa').head === 'cross' && by('perdido con aspa').lost && M.find(m => m.kind === 'note' && m.label === 'tras un perdido').over.join() === 'A', '->x]: perdido con aspa; una nota tras él se pega al extremo que es participante');
ok(node(s, 'W').shape === 'collections' && strict(s, 'bordes').ok, 'collections → la forma de pila; todo válido para el ensamblador');
r = conv('@startuml\nparticipant A\nA -> B : x\n[-> ] : nada\n@enduml');
ok(r.warnings.length === 1 && /^línea 4: /.test(r.warnings[0]) && msgs(r.spec).length === 1, 'un mensaje sin ningún extremo de verdad se salta con aviso');
ok(one('component C\ncollections Cs\nC --> Cs').nodes.find(n => n.id === 'Cs').shape === 'collections', 'collections en componentes, también');
r = conv('@startuml\nA -> B : hola\nreturn sin nada\n@enduml');
ok(r.warnings.length === 1 && /^línea 3: return sin una activación/.test(r.warnings[0]), 'return sin activación avisa');

s = one(`@startuml
start
partition Preparación {
  :Leer
  varias líneas;
}
if (¿A?) then (sí)
  :Uno|
elseif (¿B?) then (sí)
  :Dos<
else (ninguno)
  -> por defecto;
  :Tres;
endif
switch (¿Canal?)
case (web)
  :Web;
case (tienda)
  :Tienda;
endswitch
#pink:Coloreada;
detach
@enduml`);
ok(node(s, 'Leer-varias-lineas').parent === s.nodes.find(n => n.label === 'Preparación').id && node(s, 'Leer-varias-lineas').label === 'Leer\nvarias líneas', 'partition { } y acción de varias líneas');
ok(s.nodes.filter(n => n.shape === 'decision').length === 3 && edge(s, 'A', 'B').from === 'A', 'elseif encadena rombos; switch es otro');
ok(node(s, 'Uno').shape === 'rect' && node(s, 'Dos').shape === 'signal-receive' && edge(s, 'B', 'Tres').label === 'ninguno', ':x| y :x< ; la rama else lleva su etiqueta');
ok(edge(s, 'Canal', 'Web').label === 'web' && !!node(s, 'Coloreada').color, 'case (…) etiqueta su rama; #color:acción;');

/* tipos, rechazos y textos */
for (const [t, ty] of [['participant A\nA -> B : x', 'sequence'], ['actor U\ndatabase D\nU -> D : lee', 'sequence'], ['[*] --> A', 'state'], ['start\n:a;\nstop', 'activity'],
  ['class A\nA <|-- B', 'class'], ['object o', 'object'], ['actor U\nU --> (Comprar)', 'usecase'], ['[A] --> [B]', 'component'], ['node N\nartifact X\nN --> X', 'deployment']]) {
  ok(sb.GraphX.plantuml.detect(t) === ty, `detect: ${JSON.stringify(t.split('\n')[0])}… → ${ty}`);
}
for (const [t, re] of [['@startmindmap\n* a\n@endmindmap', /@startmindmap/], ['(*) --> "uno"\n"uno" --> (*)', /sintaxis antigua/], ['', /vacío/], ["' solo un comentario", /vacío/]]) {
  let m = ''; try { conv(t); } catch (e) { m = e.message; } ok(re.test(m), `rechazo con motivo: ${JSON.stringify(t.split('\n')[0]) || '(vacío)'}`);
}
s = one('class A\nclass B\nA *-- B', { lang: 'en' });
ok(s.lang === 'en' && /Class/.test(node(s, 'A').summary) && /is composed of/.test(s.edges[0].summary), 'textos generados en inglés');
ok(sb.GraphX.plantuml.types.join() === 'class,object,component,deployment,usecase,state,activity,sequence', 'GraphX.plantuml.types');

/* montaje real (ELK en jsdom), con mountPlantUML */
if (process.argv.includes('--mount')) {
  console.log('— montaje en jsdom —');
  const { JSDOM } = await import('jsdom');
  const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const blocks = fs.readdirSync(EX).filter(f => f.endsWith('.puml')).sort()
    .map(f => `<div class="gx-host" data-puml data-name="${f}"><script type="text/plain">${R('examples/plantuml/' + f).replace(/<\/script/gi, '<\\/script')}</script></div>`).join('\n');
  const html = `<!doctype html><html><head><style>${R('graphx.css')}</style></head><body>${blocks}
<script>${R('vendor/elk.bundled.js')}</script><script>${R('graphx-shapes.js')}</script><script>${R('graphx-layouts.js')}</script><script>${R('graphx.js')}</script><script>${R('graphx-plantuml.js')}</script>
<script>document.querySelectorAll('[data-puml]').forEach(el => { try { el._gx = GraphX.mountPlantUML(el, el.querySelector('script').textContent); } catch (e) { el.dataset.err = e.message; } })</script></body></html>`;
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }); w.HTMLCanvasElement.prototype.getContext = () => null; } });
  const w = dom.window; await new Promise(res => w.addEventListener('load', res));
  for (const el of w.document.querySelectorAll('[data-puml]')) {
    if (!el._gx) { ok(false, `${el.dataset.name}: no se montó (${el.dataset.err || el.textContent.slice(0, 80)})`); continue; }
    await el._gx.ready;
    const seq = el._gx.state.view !== 'graph';
    ok(seq ? el.querySelectorAll('.gx-seq-msg').length > 0 : el.querySelectorAll('.gx-node').length > 0, `${el.dataset.name}: montado (${seq ? el.querySelectorAll('.gx-seq-msg').length + ' mensajes' : el.querySelectorAll('.gx-node').length + ' piezas'})`);
  }
  /* replacePlantUML: los bloques de una página, como replaceMermaid; uno que no se convierte se queda */
  const pg = `<!doctype html><html><head><style>${R('graphx.css')}</style></head><body>
<pre class="plantuml">@startuml\nclass A\nclass B\nA --> B\n@enduml</pre>
<div class="plantuml">participant X\nX -> Y : hola</div>
<pre><code class="language-puml">[*] --> Uno\nUno --> [*]</code></pre>
<pre><code class="language-plantuml">@startmindmap\n* a\n@endmindmap</code></pre>
<pre class="other">nada</pre>
<script>${R('vendor/elk.bundled.js')}</script><script>${R('graphx-shapes.js')}</script><script>${R('graphx-layouts.js')}</script><script>${R('graphx.js')}</script><script>${R('graphx-plantuml.js')}</script>
<script>console.warn = () => {}; window.__out = GraphX.replacePlantUML(document)</script></body></html>`;
  const d2 = new JSDOM(pg, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }); w.HTMLCanvasElement.prototype.getContext = () => null; } });
  const w2 = d2.window; await new Promise(res => w2.addEventListener('load', res));
  await Promise.all(w2.__out.map(i => i.ready));
  const doc = w2.document;
  ok(w2.__out.length === 3 && doc.querySelectorAll('.gx-host[data-gx]').length === 3 && !doc.querySelector('pre.plantuml, div.plantuml, code.language-puml') && !!doc.querySelector('code.language-plantuml') && !!doc.querySelector('pre.other'),
    'replacePlantUML: pre.plantuml, div.plantuml y code.language-puml se sustituyen; lo que no se convierte (mindmap) y lo demás se quedan');
  ok(w2.GraphX.replacePlantUML(doc).length === 0, 'replacePlantUML: una segunda pasada no toca lo ya sustituido');
}

fs.rmSync(TMP, { recursive: true, force: true });
console.log(fail.length ? `\n❌ ${fail.length} fallos` : '\n✅ Sin fallos');
process.exit(fail.length ? 1 : 0);
