/* Textos del estudio y las señales, en los dos idiomas. */
export const TEXT = {
  es: {
    title: 'Estudio de temas', lead: 'Un diagrama, todos los temas. Elige uno, cambia el tipo de diagrama o parte de los colores de tu marca y llévate el JSON.',
    repo: 'tienda', mode: 'Modo', auto: 'Auto', light: 'Claro', dark: 'Oscuro', theme: 'Tema', brand: 'Con tu marca', brandHelp: 'De dos a cuatro colores. El resto de la paleta, los fondos y el texto se calculan para que se lean.',
    colour: 'Color', add: 'Añadir color', remove: 'Quitar color', base: 'Forma', baseOwn: 'La de serie', apply: 'Aplicar mi marca', copy: 'Copiar', copied: 'Copiado', json: 'Para tu JSON', contrast: 'Contraste medido',
    cText: 'Texto', cMuted: 'Texto secundario', cAccent: 'Acento', cColour: 'Color más flojo', cEdge: 'Conexiones', min: 'mínimo', diagram: 'Diagrama',
    arch: 'Arquitectura', seq: 'Secuencia', cls: 'Clases', gantt: 'Gantt', board: 'Tablero', tree: 'Ficheros',
    all: 'Todos los temas', allHelp: 'El mismo diagrama en cada uno. Pulsa «Usar» para verlo en grande.', use: 'Usar',
    sig: 'Señales', sigHelp: 'Cada marca sale de un campo del JSON. Con movimiento reducido se quedan quietas y dicen lo mismo.', update: 'Cambiar el dato'
  },
  en: {
    title: 'Theme studio', lead: 'One diagram, every theme. Pick one, switch the type of diagram, or start from your brand colours, and take the JSON with you.',
    repo: 'shop', mode: 'Mode', auto: 'Auto', light: 'Light', dark: 'Dark', theme: 'Theme', brand: 'With your brand', brandHelp: 'Two to four colours. The rest of the palette, the backgrounds and the text are computed so that everything stays readable.',
    colour: 'Colour', add: 'Add colour', remove: 'Remove colour', base: 'Shape', baseOwn: 'Default', apply: 'Apply my brand', copy: 'Copy', copied: 'Copied', json: 'For your JSON', contrast: 'Measured contrast',
    cText: 'Text', cMuted: 'Secondary text', cAccent: 'Accent', cColour: 'Weakest colour', cEdge: 'Connections', min: 'minimum', diagram: 'Diagram',
    arch: 'Architecture', seq: 'Sequence', cls: 'Classes', gantt: 'Gantt', board: 'Dashboard', tree: 'Files',
    all: 'Every theme', allHelp: 'The same diagram in each one. Press “Use” to see it at full size.', use: 'Use',
    sig: 'Signals', sigHelp: 'Every mark comes from a field in the JSON. With reduced motion they stand still and say the same.', update: 'Change the data'
  }
};

/* el diagrama de las muestras: pequeño, con grupos, colores por equipo y una conexión de cada clase */
export function sample(lang) {
  const t = (es, en) => (lang === 'en' ? en : es);
  return { lang, direction: 'right', minimap: false, legend: false, initialDepth: 9, fx: { lod: false },
    nodes: [
      { id: 'g1', label: t('Compra', 'Checkout'), kind: 'module' }, { id: 'web', parent: 'g1', label: t('Tienda web', 'Web shop'), kind: 'ui', subtitle: 'Next.js' }, { id: 'api', parent: 'g1', label: t('Pedidos', 'Orders'), kind: 'service', subtitle: 'Node.js' },
      { id: 'g2', label: t('Entrega', 'Delivery'), kind: 'module' }, { id: 'pay', parent: 'g2', label: t('Pagos', 'Payments'), kind: 'service', subtitle: 'gRPC', status: 'mod' }, { id: 'db', parent: 'g2', label: t('Almacén', 'Stock'), kind: 'datastore', subtitle: 'PostgreSQL' }
    ],
    edges: [{ id: 'a', from: 'web', to: 'api' }, { id: 'b', from: 'api', to: 'pay', label: t('cobra', 'charges') }, { id: 'c', from: 'api', to: 'db', kind: 'async', label: t('reserva', 'reserves') }] };
}

/* cada señal: título, qué dice, el trozo de JSON que la produce y un diagrama mínimo */
export function signals(lang) {
  const t = (es, en) => (lang === 'en' ? en : es);
  const A = { id: 'a', label: t('Pedidos', 'Orders'), kind: 'service' }, B = { id: 'b', label: t('Envíos', 'Shipping'), kind: 'service' };
  const L = t('envía el pedido', 'sends the order'), edge = o => ({ nodes: [A, B], edges: [Object.assign({ id: 'e', from: 'a', to: 'b', label: L }, o)] }), node = o => ({ nodes: [A, Object.assign({}, B, o)], edges: [{ id: 'e', from: 'a', to: 'b' }] });
  const C = { id: 'c', label: t('Correo', 'Email'), kind: 'external' };
  return [
    { id: 'progress', t: t('Avance', 'Progress'), d: t('La línea se llena hasta donde va el envío.', 'The line fills up to where the delivery is.'), j: '{ "progress": 0.6 }', s: edge({ progress: 0.6 }) },
    { id: 'delivered', t: t('Entregado', 'Delivered'), d: t('Al llegar al 100 % la línea se cierra y aparece la marca.', 'At 100% the line closes and the tick appears.'), j: '{ "progress": 1 }', s: edge({ progress: 1 }) },
    { id: 'latency', t: t('Latencia', 'Latency'), d: t('Un paquete por conexión: el que más tarda, cruza más despacio.', 'One packet per connection: the slower the link, the slower it crosses.'), j: '{ "latency": 900 }', s: { nodes: [A, B, C], edges: [{ id: 'e', from: 'a', to: 'b', label: L, latency: 90 }, { id: 'f', from: 'a', to: 'c', label: t('avisa', 'notifies'), latency: 900 }] } },
    { id: 'retry', t: t('Reintentos', 'Retries'), d: t('El paquete rebota y al final entra.', 'The packet bounces and finally gets in.'), j: '{ "retry": 3 }', s: edge({ retry: 3 }) },
    { id: 'error', t: t('Error', 'Error'), d: t('El paquete no llega y la conexión se marca con su código.', 'The packet never arrives and the connection shows its code.'), j: '{ "error": "503" }', s: edge({ error: '503' }) },
    { id: 'queue', t: t('Cola', 'Queue'), d: t('Celdas que se llenan. Avisa al 70 % y se pone en rojo al 90 %.', 'Cells that fill up. Warns at 70% and turns red at 90%.'), j: '{ "queue": { "value": 930, "max": 1000 } }', s: node({ queue: { value: 930, max: 1000 } }) },
    { id: 'age', t: t('Antigüedad', 'Freshness'), d: t('Cuánto hace del último dato. Pasado el límite, la tarjeta se apaga.', 'How old the last reading is. Past the limit, the card fades.'), j: '{ "age": "3h" }  +  fx.freshness.max: "1h"', s: Object.assign(node({ age: '3h' }), { fx: { freshness: { max: '1h' } } }) },
    { id: 'protocol', t: t('Protocolo', 'Protocol'), d: t('Cada protocolo, su trazo, explicado en la leyenda.', 'One stroke per protocol, explained in the legend.'), j: '{ "protocol": "grpc" }', s: { nodes: [A, B, C], edges: [{ id: 'e', from: 'a', to: 'b', protocol: 'grpc', label: 'gRPC' }, { id: 'f', from: 'a', to: 'c', protocol: 'smtp', label: 'SMTP' }] } },
    { id: 'critical', t: t('Camino crítico', 'Critical path'), d: t('La cadena que marca el tiempo total, con su suma.', 'The chain that sets the total time, with its sum.'), j: '"fx": { "critical": { "by": "latency" } }', s: { fx: { critical: { by: 'latency' } }, nodes: [A, B, C], edges: [{ id: 'e', from: 'a', to: 'b', label: L, latency: 420 }, { id: 'f', from: 'a', to: 'c', label: t('avisa', 'notifies'), latency: 60 }] } },
    { id: 'compare', t: t('Antes y después', 'Before and after'), d: t('Un conmutador entre dos estados, con lo que ha cambiado.', 'A switch between two states, showing what changed.'), j: '{ "queue": 240, "before": { "queue": 80 } }', s: node({ queue: { value: 240, max: 300 }, before: { queue: { value: 80, max: 300 } } }) },
    { id: 'changed', t: t('Recién cambiado', 'Just changed'), d: t('Al actualizar los datos, lo que cambia se anilla con su diferencia.', 'When the data updates, whatever changed gets a ring and its difference.'), j: 'gx.setData(…, { highlight: true })', s: node({ queue: { value: 40, max: 200 } }), live: true }
  ];
}
