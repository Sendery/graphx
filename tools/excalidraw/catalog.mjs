/* Qué lleva la biblioteca: el nombre con el que se busca cada pieza y los datos de muestra con los que se dibuja.
   Las listas de formas, paneles, tipos, relaciones, puntas, iconos y temas las da el motor; aquí se les pone nombre.
   Si el motor añade una y falta aquí, el generador y verify:excalidraw fallan. */

const rows = (...r) => r.map(([keys, name, type]) => ({ keys, name, type }));

/* forma → [familia, nombre, datos] */
export const SHAPES = {
  rect: ['Flujo', 'Proceso', { label: 'Validar pedido' }],
  rounded: ['Flujo', 'Proceso redondeado', { label: 'Revisar datos' }],
  terminal: ['Flujo', 'Inicio o fin con texto', { label: 'Pedido recibido' }],
  subroutine: ['Flujo', 'Subproceso', { label: 'Reparto' }],
  datastore: ['Flujo', 'Base de datos', { label: 'Pedidos' }],
  'cylinder-h': ['Flujo', 'Almacén en línea o cola', { label: 'Cola de envíos' }],
  circle: ['Flujo', 'Círculo', { label: 'Paso' }],
  dcircle: ['Flujo', 'Círculo doble', { label: 'Fin' }],
  hexagon: ['Flujo', 'Preparación', { label: 'Preparar envío' }],
  decision: ['Flujo', 'Decisión', { label: '¿Hay stock?' }],
  io: ['Flujo', 'Entrada o salida', { label: 'Leer datos' }],
  'io-l': ['Flujo', 'Entrada o salida invertida', { label: 'Escribir datos' }],
  trapezoid: ['Flujo', 'Operación manual', { label: 'Firma manual' }],
  'trapezoid-t': ['Flujo', 'Operación manual invertida', { label: 'Carga manual' }],
  flag: ['Flujo', 'Banderín', { label: 'Aviso' }],
  chevron: ['Flujo', 'Fase', { label: 'Fase 1' }],
  envelope: ['Flujo', 'Sobre', { label: 'Mensaje' }],
  document: ['Flujo', 'Documento', { label: 'Albarán' }],
  cloud: ['Nube', 'Nube', { label: 'Red pública' }],
  bang: ['Flujo', 'Destacado', { label: 'Novedad' }],
  triangle: ['Flujo', 'Extraer', { label: 'Extraer' }],
  'triangle-down': ['Flujo', 'Combinar', { label: 'Unir' }],
  hourglass: ['Flujo', 'Espera', { label: 'Cotejar' }],
  delay: ['Flujo', 'Demora', { label: 'Esperar respuesta' }],
  card: ['Flujo', 'Ficha', { label: 'Ficha' }],
  text: ['Flujo', 'Texto suelto', { label: 'Texto suelto' }],
  'arrow-right': ['Flujo', 'Flecha derecha', { label: 'Sigue' }],
  'arrow-left': ['Flujo', 'Flecha izquierda', { label: 'Vuelve' }],
  'arrow-up': ['Flujo', 'Flecha arriba', { label: 'Sube' }],
  'arrow-down': ['Flujo', 'Flecha abajo', { label: 'Baja' }],
  callout: ['Texto', 'Aviso destacado', { label: 'Antes de publicar', summary: 'Comprueba la copia de seguridad y avisa al equipo de guardia.', icon: 'approval' }],
  quote: ['Texto', 'Cita', { label: 'Persona usuaria', summary: 'Quiero saber dónde está mi pedido sin llamar.' }],
  note: ['Texto', 'Nota', { label: 'Se guarda 30 días y luego se borra' }],
  start: ['Marcas', 'Inicio', { label: '' }],
  end: ['Marcas', 'Fin', { label: '' }],
  junction: ['Marcas', 'Unión', { label: '' }],
  choice: ['Marcas', 'Elección', { label: '' }],
  fork: ['Marcas', 'Bifurcación o sincronización', { label: '' }],
  'flow-final': ['Marcas', 'Fin de flujo', { label: '' }],
  history: ['Marcas', 'Historia', { label: '' }],
  'history-deep': ['Marcas', 'Historia profunda', { label: '' }],
  commit: ['Git', 'Commit', { label: 'feat: inicio de sesión' }],
  'commit-merge': ['Git', 'Commit de fusión', { label: 'Merge develop', badge: 'v1.0' }],
  'commit-highlight': ['Git', 'Commit destacado', { label: 'Publicación' }],
  'commit-reverse': ['Git', 'Commit revertido', { label: 'Revert «caché»' }],
  table: ['Datos', 'Entidad de base de datos (ER)', { label: 'PEDIDO', rows: rows(['PK', 'id', 'int'], ['FK', 'cliente_id', 'int'], ['', 'total', 'decimal'], ['', 'creado_en', 'timestamp']) }],
  class: ['UML', 'Clase', { label: 'Pedido', rows: [{ name: 'id', type: 'UUID', vis: '-', section: 'attr' }, { name: 'estado', type: 'Estado', vis: '-', section: 'attr' }, { name: 'confirmar()', type: 'void', vis: '+', section: 'method' }, { name: 'total()', type: 'Dinero', vis: '+', section: 'method' }] }],
  requirement: ['UML', 'Requisito', { label: 'Pago seguro', stereotype: 'requirement', rows: [{ name: 'Id', type: 'R-12' }, { name: 'Riesgo', type: 'alto' }, { name: 'Verificación', type: 'prueba' }] }],
  component: ['UML', 'Componente', { label: 'Catálogo', stereotype: 'component' }],
  package: ['UML', 'Paquete', { label: 'dominio' }],
  'uml-node': ['UML', 'Nodo de despliegue', { label: 'Servidor web', stereotype: 'device' }],
  artifact: ['UML', 'Artefacto', { label: 'app.jar', stereotype: 'artifact' }],
  state: ['UML', 'Estado', { label: 'Preparando', rows: ['entry / reservar', 'exit / avisar'] }],
  object: ['UML', 'Objeto', { label: 'p1: Pedido', rows: [{ name: 'id', type: '88121' }, { name: 'estado', type: 'pagado' }] }],
  usecase: ['UML', 'Caso de uso', { label: 'Hacer un pedido' }],
  collections: ['UML', 'Colección', { label: 'Pedidos' }],
  'signal-send': ['UML', 'Señal enviada', { label: 'Enviar aviso' }],
  'signal-receive': ['UML', 'Señal recibida', { label: 'Aviso recibido' }],
  interface: ['UML', 'Interfaz', { label: 'IPagos' }],
  boundary: ['UML', 'Frontera', { label: 'Pantalla' }],
  control: ['UML', 'Control', { label: 'Gestor' }],
  entity: ['UML', 'Entidad', { label: 'Pedido' }],
  actor: ['UML', 'Actor', { label: 'Clienta' }],
  tile: ['Nube', 'Servicio con icono', { label: 'Servidor', kind: 'service' }],
  emblem: ['Nube', 'Emblema', { label: 'Pasarela', icon: 'gateway' }],
  person: ['C4', 'Persona', { label: 'Cliente', subtitle: '[Persona]', summary: 'Consulta sus cuentas' }],
  c4: ['C4', 'Sistema o contenedor', { label: 'Banca online', subtitle: '[Contenedor: React]', summary: 'Consulta cuentas y hace pagos' }],
  'c4-db': ['C4', 'Base de datos', { label: 'Cuentas', subtitle: '[Contenedor: PostgreSQL]', summary: 'Guarda las cuentas' }],
  'c4-queue': ['C4', 'Cola', { label: 'Eventos', subtitle: '[Contenedor: Kafka]', summary: 'Reparte los movimientos' }],
  bar: ['Planificación', 'Tarea de Gantt', { label: 'Desarrollo', subtitle: '5 días', span: { start: '2026-01-10', end: '2026-01-20' } }],
  gbar: ['Planificación', 'Barra de Gantt', { label: 'Desarrollo', subtitle: '5 días', span: { start: '2026-01-10', end: '2026-01-20' } }],
  score: ['Planificación', 'Paso de un viaje de cliente', { label: 'Pagar', score: 4 }],
  ticket: ['Planificación', 'Tarjeta de tablero kanban', { label: 'Diseñar la API', badge: 'API-1', avatar: 'ana', subtitle: 'Alta' }],
  flowbar: ['Datos', 'Tramo de flujo (Sankey)', { label: 'Red', value: 60 }],
  sbar: ['Datos', 'Barra de Sankey', { label: 'Red', value: 60 }],
  block: ['Datos', 'Bloque de treemap', { label: 'Salarios', value: 700 }],
  file: ['Ficheros', 'Fichero', { label: 'pedido.ts', delta: 'modified', ext: 'ts', additions: 24, deletions: 6 }],
  folder: ['Ficheros', 'Carpeta', { label: 'src', subtitle: '12 ficheros' }],
  'folder-open': ['Ficheros', 'Carpeta abierta', { label: 'src' }],
  kpi: ['Datos', 'Indicador', { label: 'Conversión', value: 3.42, unit: '%', change: 4.1, spark: [2.9, 3, 3.1, 3, 3.2, 3.3, 3.42] }],
  gauge: ['Datos', 'Medidor', { label: 'CPU', value: 72, unit: '%', min: 0, max: 100, thresholds: [70, 90] }],
  dial: ['Datos', 'Esfera graduada', { label: 'Carga', value: 64, target: 80, unit: '%' }],
  bullet: ['Datos', 'Barra con objetivo', { label: 'Ventas', value: 72, target: 85, unit: '%' }],
  diverging: ['Datos', 'Variaciones', { label: 'Cambio por zona', unit: '%', parts: [{ label: 'Norte', value: 12 }, { label: 'Sur', value: -8 }, { label: 'Centro', value: 5 }] }],
  donut: ['Datos', 'Reparto', { label: 'Tráfico', unit: '%', parts: [{ label: 'Móvil', value: 58 }, { label: 'Web', value: 32 }, { label: 'Otros', value: 10 }] }]
};

/* panel → [nombre, columnas de doce, datos] */
export const PANELS = {
  stat: ['Cifra', 3, { label: 'Latencia p95', value: 366, unit: 'ms', thresholds: [350, 800], change: 18, good: 'down', spark: [235, 226, 255, 294, 348, 408, 626, 543, 382, 366] }],
  timeseries: ['Serie temporal', 6, { label: 'Latencia por percentil', unit: 'ms', from: '2026-03-12T10:00', step: '30m', thresholds: [800, 1200], series: [{ label: 'p50', values: [108, 101, 100, 98, 110, 121, 131, 150, 162, 158, 140, 128] }, { label: 'p95', values: [273, 233, 261, 249, 292, 361, 379, 910, 870, 402, 367, 303] }], annotations: [{ at: '2026-03-12T13:30', label: 'v183', tone: 'info' }] }],
  bargauge: ['Barras por recurso', 4, { label: 'Uso por recurso', unit: '%', thresholds: [70, 90], items: [{ label: 'CPU', value: 64 }, { label: 'Memoria', value: 78 }, { label: 'Conexiones', value: 92 }, { label: 'Disco', value: 41 }] }],
  states: ['Estados en el tiempo', 6, { label: 'Estado por servicio', from: '2026-03-12T08:00', step: '1h', tracks: [{ label: 'Pasarela', values: Array(10).fill('ok') }, { label: 'Pedidos', values: ['ok', 'ok', 'ok', 'ok', 'degradado', 'caído', 'degradado', 'ok', 'ok', 'ok'] }, { label: 'Catálogo', values: ['ok', 'ok', 'mantenimiento', 'mantenimiento', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok'] }] }],
  heatmap: ['Mapa de calor', 6, { label: 'Actividad por hora', unit: 'peticiones', rowLabels: ['Lunes', 'Martes', 'Miércoles', 'Jueves'], labels: ['8 h', '10 h', '12 h', '14 h', '16 h', '18 h', '20 h', '22 h'], cells: [[12, 34, 52, 40, 48, 36, 18, 6], [14, 38, 58, 44, 51, 33, 20, 8], [10, 30, 61, 47, 55, 39, 22, 7], [16, 41, 49, 38, 60, 44, 25, 9]] }],
  histogram: ['Histograma', 4, { label: 'Tiempo de respuesta', unit: 'ms', percentiles: [50, 95], buckets: [[0, 50, 4], [50, 100, 22], [100, 150, 61], [150, 200, 48], [200, 250, 27], [250, 300, 14], [300, 350, 6], [350, 400, 3]].map(([from, to, count]) => ({ from, to, count })) }],
  datatable: ['Tabla de datos', 6, { label: 'Zonas', columns: [{ key: 'z', label: 'Zona' }, { key: 'v', label: 'Ventas', unit: 'EUR', type: 'bar' }, { key: 'd', label: 'Interanual', type: 'delta' }, { key: 'e', label: 'Plan', type: 'status' }], states: { bien: { label: 'En plan', tone: 'ok' }, mal: { label: 'Por debajo', tone: 'warn' } }, data: [{ z: 'Norte', v: 1480000, d: 14.2, e: 'bien' }, { z: 'Centro', v: 1120000, d: 9.8, e: 'bien' }, { z: 'Sur', v: 790000, d: -3.1, e: 'mal' }] }],
  logs: ['Registro', 6, { label: 'Registro', subtitle: 'pedidos', lines: [{ time: '14:51:58', level: 'info', source: 'http', text: 'POST /pedidos 201 en 312 ms' }, { time: '14:52:01', level: 'warn', source: 'pagos', text: 'reserva de conexiones al 92 %' }, { time: '14:52:03', level: 'error', source: 'pagos', text: 'plazo agotado tras 500 ms' }, { time: '14:52:04', level: 'info', source: 'http', text: 'POST /pedidos 201 en 1240 ms' }] }],
  trace: ['Traza', 6, { label: 'POST /pedidos', subtitle: 'petición lenta', spans: [{ id: 'a', label: 'POST /pedidos', service: 'pasarela', start: 0, duration: 1240 }, { id: 'b', parent: 'a', label: 'crear pedido', service: 'pedidos', start: 18, duration: 1196 }, { id: 'c', parent: 'b', label: 'reservar', service: 'catálogo', start: 98, duration: 132 }, { id: 'd', parent: 'b', label: 'cobrar', service: 'pagos', start: 236, duration: 860, error: true }, { id: 'e', parent: 'b', label: 'guardar', service: 'pedidos', start: 1102, duration: 96 }] }],
  funnel: ['Embudo', 6, { label: 'Embudo de compra', subtitle: 'últimos 30 días', items: [{ label: 'Ficha de producto', value: 412000 }, { label: 'Añadido al carrito', value: 96400 }, { label: 'Pago iniciado', value: 51200 }, { label: 'Pedido hecho', value: 33100 }] }],
  scatter: ['Dispersión', 6, { label: 'Campañas', unit: 'EUR', yLabel: 'Ingresos', xLabel: 'Gasto', xUnit: 'EUR', sizeLabel: 'pedidos', points: [[12000, 86000, 1700, 'Búsqueda', 'Rendimiento'], [18500, 74000, 1500, 'Catálogo', 'Rendimiento'], [22000, 41000, 830, 'Vídeo', 'Marca'], [15000, 19000, 300, 'Pódcast', 'Marca'], [4000, 38000, 900, 'Boletín', 'Propias']].map(([x, y, size, label, group]) => ({ x, y, size, label, group })) }],
  slo: ['Objetivo de servicio (SLO)', 4, { label: 'SLO de disponibilidad', target: 99.9, value: 99.94, window: '30d', burn: 1.4, from: '2026-02-11', step: '3d', values: [98.8, 96.6, 94.2, 92.4, 78.1, 69.9, 67.5, 65.6, 63.3, 58.5] }],
  calendar: ['Calendario de actividad', 6, { label: 'Pedidos por día', from: '2026-01-05', values: Array.from({ length: 84 }, (_, i) => (i % 7 > 4 ? 60 : 150) + (i * 37) % 90) }]
};

/* tipo de tarjeta → nombre; los que no salen aquí los reserva el motor para sus propios iconos */
export const KINDS = {
  service: 'Servicio', app: 'Aplicación', module: 'Módulo', function: 'Función', route: 'Ruta', job: 'Tarea programada', queue: 'Cola', datastore: 'Base de datos', cache: 'Caché', external: 'Servicio externo', ui: 'Interfaz', config: 'Configuración', test: 'Prueba', package: 'Paquete',
  method: 'Método', class: 'Clase', component: 'Componente', interface: 'Interfaz de código', state: 'Estado', usecase: 'Caso de uso', artifact: 'Artefacto', node: 'Nodo', enum: 'Enumeración', actor: 'Actor', file: 'Fichero', folder: 'Carpeta', other: 'Genérica',
  user: 'Persona usuaria', mobile: 'Móvil', cloud: 'Nube', lock: 'Acceso', key: 'Clave', shield: 'Protección', card: 'Pago', cart: 'Compra', search: 'Búsqueda', mail: 'Correo', bell: 'Aviso', cpu: 'Cómputo', bug: 'Incidencia', branch: 'Rama', chart: 'Informe', gauge: 'Métrica'
};
/* pack de dominio → cómo empieza el nombre de sus piezas */
export const PACKS = { process: 'Proceso', business: 'Negocio', systems: 'Sistemas', concept: 'Argumento', tree: 'Árbol de metas' };
export const KIND_ICONS_ONLY = ['lane', 'link', 'jira', 'pr', 'notion', 'doc', 'url', 'linknode', 'claude'];

/* tarjetas con estados y señales: id → [nombre, datos] */
export const CARDS = {
  basica: ['Con subtítulo', { label: 'API de pedidos', kind: 'service', subtitle: 'Node.js' }],
  estrecha: ['Estrecha, título de cuatro líneas', { label: 'Conciliación automática de los pagos recurrentes y devoluciones con la entidad financiera', kind: 'service', subtitle: 'Java' }],
  color: ['Con color propio', { label: 'Pagos', kind: 'service', subtitle: 'Autoriza y captura', color: '#8250df' }],
  anadida: ['Añadida', { label: 'Reembolsos', kind: 'module', subtitle: 'nuevo', delta: 'added' }],
  modificada: ['Modificada', { label: 'Pedidos', kind: 'module', subtitle: 'cambia', delta: 'modified' }],
  eliminada: ['Eliminada', { label: 'Pasarela antigua', kind: 'module', subtitle: 'se retira', delta: 'removed' }],
  'alerta-critica': ['Alerta crítica', { label: 'Pagos', kind: 'service', subtitle: 'sin respuesta', alert: 'crit' }],
  'alerta-aviso': ['Alerta de aviso', { label: 'Inventario', kind: 'service', subtitle: 'va lento', alert: 'warn' }],
  'alerta-info': ['Alerta informativa', { label: 'Correo', kind: 'service', subtitle: 'en mantenimiento', alert: 'info' }],
  'alerta-bien': ['Alerta correcta', { label: 'Catálogo', kind: 'service', subtitle: 'recuperado', alert: 'ok' }],
  calor: ['Con mapa de calor', { label: 'Búsqueda', kind: 'service', subtitle: 'Go', heat: 85 }],
  serie: ['Con serie', { label: 'API', kind: 'service', subtitle: 'peticiones', spark: [40, 52, 61, 58, 72, 80, 76], unit: 'rps' }],
  progreso: ['Con avance', { label: 'Migración', kind: 'job', subtitle: 'tabla de pedidos', progress: 0.6 }],
  equipo: ['Con equipo', { label: 'Cobros', kind: 'service', subtitle: 'Node.js', owner: 'pagos' }],
  cola: ['Con cola', { label: 'Cola de envíos', kind: 'queue', subtitle: 'AMQP', queue: { value: 930, max: 1000 } }],
  antiguedad: ['Con antigüedad', { label: 'Precios', kind: 'service', subtitle: 'Kotlin', age: '2m' }],
  atrasada: ['Con dato atrasado', { label: 'Inventario', kind: 'service', subtitle: 'Rust', age: '3h' }],
  cambio: ['Con cambio frente a antes', { label: 'Facturas', kind: 'service', subtitle: 'Go', heat: 520, before: { heat: 310 } }],
  enlaces: ['Con enlaces', { label: 'Sesiones', kind: 'module', subtitle: 'src/sesiones', links: [{ kind: 'pr', label: 'PR 12', url: 'https://example.com/pr/12' }, { kind: 'doc', label: 'Diseño', url: 'https://example.com/doc' }] }],
  notas: ['Con nota de aviso', { label: 'Permisos', kind: 'module', subtitle: 'src/permisos', notes: [{ tone: 'warn', text: 'Falta una prueba' }] }],
  ficheros: ['Con ficheros cambiados', { label: 'Informes', kind: 'module', subtitle: 'src/informes', delta: 'modified', files: [{ path: 'src/a.ts', additions: 24, deletions: 6 }, { path: 'src/b.ts', additions: 8, deletions: 0 }] }]
};
export const FINISHES = { flat: 'Plano', '3d': 'Volumen', sunken: 'Bajorrelieve', handwritten: 'A mano', wireframe: 'Boceto', glass: 'Cristal', circuit: 'Circuito' };
export const ICON_STYLES = { relief: 'Relieve', line: 'Línea', duotone: 'Dos tonos', solid: 'Relleno', badge: 'Insignia' };

/* conexiones: el motor no publica la lista de tipos; verify:excalidraw la compara con la de docs/referencia.md */
export const EDGES = {
  call: ['Llamada', 'llama'], http: ['HTTP', 'GET /pedidos'], rpc: ['RPC', 'reservar'], event: ['Evento', 'pedido creado'], queue: ['Cola', 'encola'], data: ['Datos', 'lee'], dependency: ['Dependencia', 'depende de'], render: ['Presentación', 'muestra'], async: ['Asíncrona', 'avisa'], other: ['Otra', 'relación']
};
export const EDGE_STYLES = {
  principal: ['Principal', { emphasis: 'hero', label: 'confirma' }], atenuada: ['Atenuada', { emphasis: 'muted', label: 'a veces' }], discontinua: ['Discontinua', { line: 'dashed', label: 'opcional' }], punteada: ['Punteada', { line: 'dotted', label: 'indirecta' }],
  anadida: ['Añadida', { delta: 'added', label: 'nueva' }], eliminada: ['Eliminada', { delta: 'removed', label: 'se retira' }], 'doble-sentido': ['En los dos sentidos', { tail: 'arrow', label: 'sincroniza' }], 'sin-etiqueta': ['Sin etiqueta', {}]
};
/* esta la reparte el motor al colocar las piezas: se dibuja con dos tarjetas de verdad */
export const LONG_LABEL = 'pago confirmado y factura emitida al cliente con copia al equipo';
export const EDGE_SIGNALS = {
  latencia: ['Con latencia', { label: 'cobra', latency: 240 }], reintento: ['Con reintentos', { label: 'reserva', retry: 3, latency: 120 }], error: ['Con error', { label: 'recibo', error: '503' }],
  avance: ['Con avance', { label: 'copia', progress: 0.6 }], entregada: ['Entregada', { label: 'crea', progress: 1 }], cola: ['Con cola', { label: 'encola', queue: { value: 180, max: 200 } }],
  refuerza: ['Refuerza (+)', { label: 'más ventas', polarity: '+' }], equilibra: ['Equilibra (−) con retraso', { polarity: '-', delay: true }], cardinalidad: ['Con cardinalidades', { headLabel: '0..*', tailLabel: '1' }]
};
export const RELS = {
  generalization: 'Herencia', realization: 'Realización', association: 'Asociación', navigable: 'Asociación navegable', aggregation: 'Agregación', composition: 'Composición', dependency: 'Dependencia', usage: 'Uso', include: 'Inclusión', extend: 'Extensión', import: 'Importación', provides: 'Interfaz ofrecida', requires: 'Interfaz requerida', containment: 'Contención'
};
export const MARKERS = {
  arrow: 'Flecha', triangle: 'Triángulo hueco', diamond: 'Rombo', odiamond: 'Rombo hueco', circle: 'Círculo', cross: 'Aspa', one: 'Uno', 'zero-one': 'Cero o uno', 'one-many': 'Uno o varios', 'zero-many': 'Cero o varios', lollipop: 'Interfaz ofrecida', open: 'Flecha abierta', socket: 'Interfaz requerida', contain: 'Contención', square: 'Cuadrado', many: 'Varios', 'half-top': 'Media punta superior', 'half-bottom': 'Media punta inferior'
};
export const FRAMES = { grupo: 'Grupo', dashed: 'Frontera discontinua', dotted: 'Frontera punteada', package: 'Paquete', node: 'Nodo de despliegue', rounded: 'Estado compuesto', network: 'Red' };

/* secuencia: de una sola salen los mensajes, los participantes y la plantilla; de otra, los marcos */
export const SEQ_BLOCKS = { loop: ['Bucle', 'cada línea'], alt: ['Alternativa', 'hay stock', 'no hay stock'], opt: ['Opcional', 'si hay cupón'], par: ['Paralelo', 'avisa', 'factura'], critical: ['Crítico', 'cobro'], break: ['Interrupción', 'error'], ref: ['Referencia', 'Ver «Cobro»'], rect: ['Zona de color', ''] };
export const SEQUENCE = {
  lanes: [{ id: 'cliente', label: 'Cliente' }, { id: 'servidor', label: 'Servidor' }],
  nodes: [{ id: 'ana', label: 'Clienta', shape: 'actor', lane: 'cliente' }, { id: 'web', label: 'Web', kind: 'ui', lane: 'cliente' }, { id: 'api', label: 'API', kind: 'service', lane: 'servidor' }, { id: 'bd', label: 'Pedidos', shape: 'datastore', lane: 'servidor' }],
  flows: [{ id: 'f', title: 'Pedido', participants: ['ana', 'web', 'api', 'bd'], messages: [
    { kind: 'phase', label: 'Preparar' }, { from: 'ana', to: 'web', label: 'pulsa «Comprar»', kind: 'sync' }, { from: 'web', to: 'api', label: 'crea el pedido', kind: 'sync', activate: 'api' }, { from: 'api', to: 'api', label: 'valida', kind: 'self' },
    { kind: 'note', over: ['api'], side: 'right', label: 'Comprueba el stock' }, { from: 'api', to: 'web', label: 'pedido creado', kind: 'return', deactivate: 'api' }, { from: 'api', to: 'bd', label: 'guarda', kind: 'async' },
    { from: null, to: 'web', found: true, label: 'aviso externo' }, { from: 'api', to: null, lost: true, label: 'métrica' }] }]
};
export const SEQ_MESSAGES = { sync: 'Mensaje síncrono', async: 'Mensaje asíncrono', return: 'Respuesta', self: 'Mensaje a sí mismo', encontrado: 'Mensaje encontrado', perdido: 'Mensaje perdido' };

/* iconos elegidos por área: los más usados al dibujar sistemas, procesos y productos */
export const ICONS = {
  cloud: ['server-rack', 'cloud-server', 'cloud-upload', 'api-gateway', 'hard-drive', 'chip', 'webhook', 'boxes', 'workflow', 'globe'],
  data: ['data-warehouse', 'database-sync', 'database-backup', 'table', 'bar-chart', 'line-chart', 'pie-chart', 'dashboard', 'filter', 'funnel'],
  ai: ['ai', 'ai-brain', 'neural-network', 'agent', 'chatbot', 'prompt', 'tool-server', 'sparkles'],
  security: ['shield-check', 'shield-alert', 'fingerprint', 'password', 'two-factor', 'encrypt', 'warning', 'virus'],
  development: ['code', 'command-line', 'git-commit', 'git-merge', 'git-pull-request', 'debug', 'test-tube', 'config-file', 'plugin', 'settings'],
  interface: ['laptop', 'desktop', 'tablet', 'qr-code', 'home', 'list', 'form', 'eye', 'flag', 'check', 'cancel', 'information'],
  business: ['bank', 'money', 'wallet', 'invoice', 'receipt', 'store', 'discount', 'contract', 'target', 'growth'],
  people: ['user-add', 'user-check', 'users', 'customer-support', 'meeting', 'idea', 'roadmap', 'task-done', 'feedback', 'stopwatch'],
  science: ['microscope', 'flask', 'atom', 'dna', 'telescope', 'spaceship'],
  health: ['hospital', 'doctor', 'heart-rate', 'pill', 'syringe', 'ambulance'],
  education: ['school', 'student', 'graduation', 'book', 'pencil', 'online-learning'],
  industry: ['warehouse', 'truck', 'delivery-box', 'shipment-tracking', 'forklift', 'cargo-ship', 'gears', 'supply-chain'],
  energy: ['solar-panel', 'wind-turbine', 'power-tower', 'battery-charging', 'ev-charger', 'recycle', 'water', 'sun'],
  legal: ['scales', 'gavel', 'legal-document', 'signature', 'passport', 'archive'],
  media: ['camera', 'image', 'video', 'play', 'microphone', 'palette'],
  communication: ['phone', 'message', 'conversation', 'inbox', 'megaphone', 'notification'],
  travel: ['plane', 'train', 'car', 'bicycle', 'map-location', 'route-path', 'hotel', 'city'],
  leisure: ['football', 'racing-flag', 'dice', 'guitar', 'cake', 'pizza']
};
/* entradas de la paleta: [variable, nombre] */
export const TOKENS = [['canvas', 'lienzo'], ['card', 'tarjeta'], ['group', 'grupo'], ['band-b', 'carril'], ['ink', 'texto'], ['muted', 'secundario'], ['faint', 'terciario'], ['line', 'línea'], ['card-line', 'borde'], ['accent', 'acento'], ['add', 'añadido'], ['mod', 'modificado'], ['del', 'eliminado'], ['warn', 'aviso'], ['note', 'nota'], ['accent-soft', 'realce'], ...Array.from({ length: 8 }, (_, i) => ['p' + i, 'serie ' + (i + 1)])];
/* cifras con su tono: la señal va también en la forma (✓ ▲ ◆) */
export const STATS = { bien: ['correcta', { label: 'Disponibilidad', value: 99.95, unit: '%', thresholds: [99.9, 99.5], good: 'high' }], critica: ['crítica', { label: 'Errores', value: 6.4, unit: '%', thresholds: [2, 5] }], texto: ['con texto', { label: 'Último despliegue', text: 'v184 · correcto', tone: 'ok', subtitle: 'hace 3 h' }] };
/* diagramas enteros para empezar: nombre, ejemplo del que salen y, si hace falta, ancho del lienzo */
export const TEMPLATES = { er: ['Entidad-relación', 'mermaid/er.mmd'], c4: ['C4', 'mermaid/c4.mmd'], estados: ['Máquina de estados', 'mermaid/state.mmd'], git: ['Ramas de Git', 'mermaid/git.mmd'], 'git-vertical': ['Ramas de Git, en vertical', 'mermaid/git.mmd', { width: 460 }], gantt: ['Gantt', 'mermaid/gantt.mmd'], cronologia: ['Cronología', 'mermaid/timeline.mmd'], viaje: ['Viaje de cliente', 'mermaid/journey.mmd'], kanban: ['Tablero kanban', 'mermaid/kanban.mmd'], sankey: ['Sankey', 'mermaid/sankey.mmd'], treemap: ['Treemap', 'mermaid/treemap.mmd'], bucles: ['Bucles de realimentación', 'systems/tienda.json'], blueprint: ['Service blueprint', 'axes/blueprint.json'], wardley: ['Mapa de Wardley', 'axes/wardley.json'], interesados: ['Matriz de interesados', 'axes/interesados.json'] };
export const THEMES = { editorial: 'Editorial', milimetrado: 'Milimetrado', atardecer: 'Atardecer', menta: 'Menta', pizarra: 'Pizarra', terminal: 'Terminal', pop: 'Pop', metro: 'Metro', nordico: 'Nórdico', contraste: 'Contraste', daltonismo: 'Daltonismo', impresion: 'Impresión' };
/* escenas de excalidraw/examples: ejemplo del que salen; `flow` abre su primera secuencia */
export const EXAMPLES = { arquitectura: { from: 'fx/arquitectura.json' }, clases: { from: 'uml/clases.json' }, secuencia: { from: 'mermaid/sequence.mmd', flow: true }, tablero: { from: 'panels/servicio.json' }, senales: { from: 'fx/senales.json' }, sistemas: { from: 'systems/poblacion.json' }, 'agent-flow': { from: 'agent-flow.json' } };
