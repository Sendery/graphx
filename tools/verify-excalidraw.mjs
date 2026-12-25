/* Comprueba la biblioteca de Excalidraw (excalidraw/): esquema, identificadores, grupos, vínculos, cobertura del catálogo
   de GraphX, que los ejemplos solo usen piezas de la biblioteca y que los ficheros estén al día con el generador. */
import fs from 'fs';
import path from 'path';
import { createEngine } from './excalidraw/engine.mjs';
import { covered } from './excalidraw/pieces.mjs';
import { hash } from './excalidraw/elements.mjs';
import * as C from './excalidraw/catalog.mjs';
import { FILES, ROOT, generate } from './build-excalidraw.mjs';

const fail = [], ok = (c, m, list = []) => { if (!c) fail.push(m); console.log((c ? '  ✓ ' : '  ✗ ') + m + (c || !list.length ? '' : '\n      ' + list.slice(0, 8).join('\n      ') + (list.length > 8 ? `\n      … y ${list.length - 8} más` : ''))); };
const disk = {}; for (const dir of ['', 'examples']) if (fs.existsSync(path.join(ROOT, dir))) for (const f of fs.readdirSync(path.join(ROOT, dir))) if (/\.excalidraw(lib)?$/.test(f)) disk[path.posix.join(dir, f)] = fs.readFileSync(path.join(ROOT, dir, f), 'utf8');
const expected = [...Object.values(FILES).map(f => f + '.excalidrawlib'), ...Object.keys(C.EXAMPLES).map(n => `examples/${n}.excalidraw`)];

console.log('— ficheros —');
ok(expected.every(f => disk[f]) && Object.keys(disk).length === expected.length, `están los ${expected.length} ficheros y ninguno de más`, [...expected.filter(f => !disk[f]).map(f => 'falta ' + f), ...Object.keys(disk).filter(f => !expected.includes(f)).map(f => 'sobra ' + f)]);
const docs = {}, broken = []; for (const [f, t] of Object.entries(disk)) { try { docs[f] = JSON.parse(t); } catch (e) { broken.push(`${f}: ${e.message}`); } }
ok(!broken.length, 'todos son JSON', broken);
const libs = Object.entries(docs).filter(([f]) => f.endsWith('lib')), scenes = Object.entries(docs).filter(([f]) => !f.endsWith('lib')), items = libs.flatMap(([f, d]) => d.libraryItems.map(i => ({ ...i, f })));
/* cada pieza y cada escena se comprueban por separado: son los conjuntos que se pegan juntos */
const sets = [...items.map(i => [i.id, i.elements]), ...scenes.map(([f, d]) => [f, d.elements])], each = check => sets.flatMap(([name, els]) => { const at = new Map(els.map(e => [e.id, e])); return els.flatMap(e => [check(e, at, els)].flat().filter(Boolean).map(m => `${name} · ${e.id}: ${m}`)); });

console.log('— esquema —');
{
  const bad = [...libs.flatMap(([f, d]) => [d.type !== 'excalidrawlib' && `${f}: type`, d.version !== 2 && `${f}: version`, !d.libraryItems.length && `${f}: vacía`]), ...scenes.flatMap(([f, d]) => [d.type !== 'excalidraw' && `${f}: type`, !d.appState.viewBackgroundColor && `${f}: fondo`]), ...items.flatMap(i => [!/^[a-z-]+\/[\w-]+$/.test(i.id) && `${i.id}: id`, !i.name && `${i.id}: sin nombre`, i.status !== 'published' && `${i.id}: status`, !(i.created > 0) && `${i.id}: created`, !i.elements.length && `${i.id}: sin elementos`])].filter(Boolean);
  ok(!bad.length, `${libs.length} bibliotecas con ${items.length} piezas y ${scenes.length} escenas bien formadas`, bad);
}
const num = Number.isFinite, color = c => c === 'transparent' || /^#[\da-f]{6}$/.test(c), TYPES = ['rectangle', 'ellipse', 'diamond', 'line', 'arrow', 'text'];
const HEADS = [null, 'arrow', 'bar', 'circle', 'circle_outline', 'triangle', 'triangle_outline', 'diamond', 'diamond_outline', 'crowfoot_one', 'crowfoot_many', 'crowfoot_one_or_many'];
{
  const bad = each(e => [
    !TYPES.includes(e.type) && `tipo ${e.type}`, ![e.x, e.y, e.width, e.height, e.angle].every(num) && 'medidas', (e.width < 0 || e.height < 0) && 'medidas negativas', !color(e.strokeColor) && `trazo ${e.strokeColor}`, !color(e.backgroundColor) && `fondo ${e.backgroundColor}`,
    !(e.strokeWidth > 0) && 'grosor', !['solid', 'dashed', 'dotted'].includes(e.strokeStyle) && 'estilo de trazo', !(e.opacity > 0 && e.opacity <= 100) && `opacidad ${e.opacity}`, e.isDeleted !== false && 'borrado', e.locked !== false && 'bloqueado: no se podría editar', e.link !== null && 'lleva un enlace', !Array.isArray(e.groupIds) && 'groupIds', !Array.isArray(e.boundElements) && 'boundElements', !(e.version > 0 && Number.isInteger(e.seed) && Number.isInteger(e.versionNonce)) && 'versión',
    ...(e.type === 'text' ? [!e.text.trim() && 'texto vacío', !(e.fontSize > 0) && 'cuerpo', ![6, 3].includes(e.fontFamily) && 'fuente', !(e.lineHeight > 0) && 'interlínea', typeof e.originalText !== 'string' && 'originalText'] : []),
    ...(e.points ? [e.points.length < 2 && 'menos de dos puntos', !e.points.flat().every(num) && 'puntos', (e.points[0][0] || e.points[0][1]) && 'no empieza en (0, 0)', !HEADS.includes(e.startArrowhead) && `punta ${e.startArrowhead}`, !HEADS.includes(e.endArrowhead) && `punta ${e.endArrowhead}`] : []),
    e.elbowed && !e.points.every((p, i, a) => !i || p[0] === a[i - 1][0] || p[1] === a[i - 1][1]) && 'flecha acodada con un tramo torcido'
  ]);
  ok(!bad.length, `${sets.reduce((n, s) => n + s[1].length, 0)} elementos nativos con sus campos`, bad);
}
console.log('— identificadores —');
{
  const twice = list => { const seen = new Set(); return list.filter(x => seen.has(x) || !seen.add(x)); }, all = items.flatMap(i => i.elements.map(e => e.id));
  ok(!twice(items.map(i => i.id)).length && !twice(items.map(i => i.name)).length, 'id y nombre de cada pieza, sin repetir entre bibliotecas', [...twice(items.map(i => i.id)), ...twice(items.map(i => i.name))]);
  ok(!twice(all).length, 'ids de elemento sin repetir entre todas las piezas', twice(all)); const inScene = scenes.flatMap(([f, d]) => twice(d.elements.map(e => e.id)).map(x => f + ': ' + x)); ok(!inScene.length, 'ni dentro de cada escena', inScene);
  const bad = each(e => [!/^gx\.[\w./-]+$/.test(e.id) && 'el id no sale del nombre', (e.seed !== hash(e.id) || e.versionNonce !== hash(e.id + '#')) && 'semilla que no sale del id']); ok(!bad.length, 'ids estables: salen del nombre de la pieza, no del azar', bad);
}
console.log('— grupos —');
{
  /* un grupo tiene siempre los mismos grupos por fuera, y más de un miembro */
  const bad = sets.flatMap(([name, els]) => { const outer = new Map(), count = new Map(), out = []; for (const e of els) e.groupIds.forEach((g, i) => { const o = e.groupIds.slice(i + 1).join('|'); count.set(g, (count.get(g) || 0) + 1); if (outer.has(g) && outer.get(g) !== o) out.push(`${name}: ${g} está en dos grupos`); outer.set(g, o); }); return out; });
  ok(!bad.length, 'grupos bien anidados', bad);
  /* una conexión agrupada obligaría a entrar en el grupo para arrastrar sus extremos */
  const loose = items.filter(i => !/^plantilla\//.test(i.id) && !i.elements.some(e => e.type === 'arrow' && !e.groupIds.length) && i.elements.length > 1 && !(g => g && i.elements.every(e => e.groupIds[e.groupIds.length - 1] === g))(i.elements[0].groupIds[i.elements[0].groupIds.length - 1])).map(i => i.id);
  ok(!loose.length, 'cada pieza es un solo grupo y se mueve entera; las conexiones van sueltas para poder engancharlas', loose);
  const split = each((e, at) => e.containerId && at.get(e.containerId) && String(at.get(e.containerId).groupIds) !== String(e.groupIds) && 'no está en el grupo de su recipiente'); ok(!split.length, 'cada texto vinculado comparte grupo con su recipiente', split);
}
console.log('— vínculos —');
{
  const BIND = ['rectangle', 'ellipse', 'diamond', 'text'];
  const bad = each((e, at) => [
    ...e.boundElements.map(b => { const o = at.get(b.id); return !o ? `vinculado a ${b.id}, que no existe` : o.type !== b.type ? `${b.id} no es ${b.type}` : b.type === 'text' ? o.containerId !== e.id && `${b.id} no lo reconoce` : ![o.startBinding, o.endBinding].some(x => x && x.elementId === e.id) && `${b.id} no lo reconoce`; }),
    e.containerId && !(at.get(e.containerId) && at.get(e.containerId).boundElements.some(b => b.id === e.id)) && 'su recipiente no lo reconoce',
    ...['startBinding', 'endBinding'].map(k => { const b = e[k], o = b && at.get(b.elementId); return b && (!o ? `${k} a ${b.elementId}, que no existe` : !BIND.includes(o.type) ? `${k} a un ${o.type}` : !o.boundElements.some(x => x.id === e.id) ? `${b.elementId} no la reconoce` : e.elbowed && !(b.fixedPoint && b.fixedPoint.every(num)) && `${k} sin punto fijo`); })
  ]);
  const arrows = sets.flatMap(s => s[1]).filter(e => e.type === 'arrow'); ok(!bad.length, `${arrows.filter(e => e.startBinding || e.endBinding).length} flechas y ${sets.flatMap(s => s[1]).filter(e => e.containerId).length} textos vinculados en los dos sentidos`, bad);
  const free = scenes.flatMap(([f, d]) => d.elements.filter(e => e.type === 'arrow' && !(e.startBinding && e.endBinding) && !/encontrado|perdido/.test((e.customData || {}).graphx) && !(/self$/.test((e.customData || {}).graphx) && e.groupIds.length > 1)).map(e => `${f} · ${e.id}`)); ok(!free.length, 'en los ejemplos, todas las conexiones están enganchadas por los dos extremos (un mensaje a sí mismo, en el grupo de su participante)', free);
}
console.log('— cobertura del catálogo —');
const engine = createEngine(), { GraphX } = engine, has = new Set(items.map(i => i.id)), used = new Set(items.flatMap(i => i.elements.map(e => (e.customData || {}).graphx)).filter(Boolean));
const cover = (what, names, prefix) => { const miss = names.filter(n => !has.has(prefix + n)); ok(names.length > 0 && !miss.length, `${what}: ${names.length}`, miss.map(n => 'falta ' + prefix + n)); };
{
  const panels = GraphX.panels.names, ref = fs.readFileSync(new URL('../docs/referencia.md', import.meta.url), 'utf8'), row = re => { const m = re.exec(ref); return m ? m[0] : ''; };
  cover('formas', GraphX.shapes.names.filter(n => !panels.includes(n)), 'forma/'); cover('paneles', panels, 'panel/'); cover('tipos de tarjeta', Object.keys(GraphX.icons).filter(k => !C.KIND_ICONS_ONLY.includes(k)), 'tarjeta/');
  cover('acabados', GraphX.shapes.finishes, 'acabado/'); cover('estilos de icono', GraphX.shapes.iconStyles, 'estilo-icono/'); cover('relaciones de UML', GraphX.uml.rels, 'relacion/'); cover('puntas', Object.keys(GraphX.shapes.markers), 'punta/');
  cover('emblemas', Object.values(GraphX.shapes.iconSets).flat(), 'emblema/'); cover('temas, en claro y oscuro', GraphX.themes.names.flatMap(n => [n + '-claro', n + '-oscuro']), 'tema/');
  ok(GraphX.iconLib.areas.every(a => a.names.some(n => has.has('icono/' + n))), `áreas de iconos: ${GraphX.iconLib.areas.length}`);
  /* estas tres listas no las publica el motor: se leen de la referencia */
  cover('tipos de conexión (docs/referencia.md)', ((/`(call [a-z ]+)`/.exec(ref) || [])[1] || '').split(' ').filter(Boolean), 'conexion/');
  cover('marcos de contenedor (docs/referencia.md)', [...new Set([...row(/(?<=\| \| `frame` \|).*/).split('·').map(s => (/^[^`]*`(\w+)`/.exec(s) || [])[1]).filter(Boolean), 'network'])], 'marco/');
  const pk = GraphX.packs.names.filter(n => n !== 'software'), of = (k, mid) => pk.flatMap(n => Object.keys(GraphX.packs.resolve(n)[k]).map(x => `${n}-${mid}${x}`));
  cover('tipos de pieza de los packs', of('nodeKinds', ''), 'pack/'); cover('tipos de conexión de los packs', of('edgeKinds', 'conexion-'), 'pack/');
  cover('mensajes de secuencia', ['sync', 'async', 'return', 'self', 'encontrado', 'perdido'], 'secuencia/mensaje-'); cover('marcos de secuencia', Object.keys(C.SEQ_BLOCKS), 'secuencia/marco-');
  let stops = 0; for (const what of ['formas', 'paneles']) try { covered(what, ['una-nueva', 'rect'], ['rect']); } catch (e) { stops += /una-nueva/.test(e.message); } ok(stops === 2, 'una forma o un panel nuevo sin pieza detiene el generador');
}
engine.close();
console.log('— ejemplos —');
{
  const bad = scenes.flatMap(([f, d]) => [...new Set(d.elements.map(e => (e.customData || {}).graphx).filter(n => n && !used.has(n)))].map(n => `${f}: ${n}`)); ok(!bad.length, 'cada pieza de un ejemplo está en la biblioteca', bad);
  /* un elemento suelto tiene que ser parte de una conexión (etiqueta, avance o marcas) */
  const loose = scenes.flatMap(([f, d]) => { const groups = new Set(d.elements.filter(e => e.customData).flatMap(e => e.groupIds)), lines = d.elements.filter(e => e.type === 'arrow').map(e => e.id); return d.elements.filter(e => !e.customData && !e.groupIds.some(g => groups.has(g)) && !lines.some(id => e.id.startsWith(id + '.'))).map(e => `${f} · ${e.id}`); }); ok(!loose.length, 'ningún trazo suelto que no sea de una pieza', loose);
}
console.log('— al día —');
{
  const a = (await generate()).files, b = (await generate()).files, bad = [...a].filter(([f, t]) => t !== b.get(f)).map(([f]) => f), old = [...a].filter(([f, t]) => t !== disk[f]).map(([f]) => f);
  ok(!bad.length, 'dos ejecuciones del generador dan los mismos bytes', bad); ok(!old.length, 'los ficheros coinciden con el generador (npm run excalidraw)', old);
}
console.log(fail.length ? `\n❌ ${fail.length} fallos` : '\n✅ Sin fallos');
process.exit(fail.length ? 1 : 0);
