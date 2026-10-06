// A small, conserved flow with a nested execution trace. All data is illustrative.
const definitions = [
  ['web', 'Web', 'storefront', 0, '#73baff'],
  ['mobile', 'Mobile', 'iOS · Android', 0, '#72dfd1'],
  ['partners', 'Partners', 'API pública', 0, '#c29aff'],
  ['gateway', 'Gateway', 'routing · auth', 1, '#b9f279'],
  ['catalog', 'Catálogo', 'queries', 2, '#72dfd1'],
  ['checkout', 'Checkout', 'orquestación', 2, '#c29aff'],
  ['events', 'Eventos', 'async pipeline', 2, '#ffbc7c'],
  ['cache', 'Cache', 'in-memory', 3, '#72dfd1'],
  ['payments', 'Pagos', 'proveedor externo', 3, '#c29aff'],
  ['ledger', 'Ledger', 'persistencia', 3, '#ffbc7c']
];
const descriptions = {
  web: 'La entrada principal a la tienda. Cada petición atraviesa el gateway antes de llegar a su servicio.',
  mobile: 'El canal móvil comparte contratos y servicios con la web. Su color permite seguir su aportación al tráfico.',
  partners: 'Las integraciones externas aportan un flujo pequeño pero constante a la API pública.',
  gateway: 'Distribuye las peticiones entre catálogo, checkout y eventos. Su volumen de entrada coincide con el de salida.',
  catalog: 'Resuelve las consultas de producto. La mayoría terminan en caché; una parte consulta el ledger.',
  checkout: 'Coordina el pago y la escritura del pedido. Su tiempo incluye la espera del proveedor de pagos.',
  events: 'Procesa tareas asíncronas y envía sus resultados al ledger.',
  cache: 'Responde consultas frecuentes sin acceder al almacenamiento persistente.',
  payments: 'El proveedor externo es la dependencia más lenta de esta petición. En el pico de tráfico concentra la espera.',
  ledger: 'Conserva pedidos y eventos. Recibe escrituras de checkout y eventos, además de consultas del catálogo.'
};
const scenarios = [
  { id: 'normal', label: 'Operación normal', tag: 'BASELINE', note: 'El tráfico fluye. La arquitectura se deja leer.', traffic: [620, 290, 90], split: [520, 360, 120], errors: .06, duration: 228,
    latency: [8, 24, 18, 38, 42, 190, 18, 8, 126, 24],
    spans: [['web', 0, 228], ['gateway', 8, 212], ['checkout', 26, 190], ['payments', 64, 126], ['ledger', 196, 24]],
    trend: [190, 182, 188, 202, 195, 208, 201, 197, 210, 222, 214, 209, 216, 228, 222, 212, 207, 224, 218, 226, 221, 218, 224, 228],
    insight: 'Pagos concentra 126 ms de espera.', detail: 'El proveedor externo es el tramo hoja más largo de la petición. Selecciónalo para ver sus conexiones y su posición temporal.' },
  { id: 'peak', label: 'Pico de tráfico', tag: 'BAJO PRESIÓN', note: 'Más volumen. La espera aparece en el mismo lugar.', traffic: [980, 510, 150], split: [800, 660, 180], errors: 1.8, duration: 456,
    latency: [12, 38, 30, 62, 71, 418, 44, 14, 322, 50],
    spans: [['web', 0, 456], ['gateway', 8, 440], ['checkout', 26, 418], ['payments', 64, 322], ['ledger', 392, 50]],
    trend: [196, 202, 210, 214, 229, 244, 268, 271, 284, 315, 308, 332, 350, 378, 362, 396, 412, 440, 431, 458, 470, 462, 450, 456],
    insight: 'El volumen sube un 64 %. La petición tarda el doble.', detail: 'Pagos pasa de 126 a 322 ms. El waterfall muestra que la espera está en una dependencia externa, no repartida entre todos los servicios.' },
  { id: 'recovery', label: 'Recuperación', tag: 'ESTABILIZADO', note: 'La espera baja. El sistema recupera su ritmo.', traffic: [760, 350, 110], split: [620, 450, 150], errors: .03, duration: 194,
    latency: [7, 20, 17, 32, 38, 155, 17, 6, 96, 20],
    spans: [['web', 0, 194], ['gateway', 7, 180], ['checkout', 22, 155], ['payments', 55, 96], ['ledger', 158, 20]],
    trend: [450, 420, 388, 350, 326, 298, 280, 257, 238, 224, 216, 209, 202, 211, 203, 197, 201, 196, 198, 194, 197, 190, 192, 194],
    insight: 'Más tráfico que al inicio. Menos tiempo de espera.', detail: 'La petición baja a 194 ms con 1.220 solicitudes por segundo. La vista proporcional conserva el reparto mientras el waterfall hace visible la recuperación.' }
];
export default scenarios.map(s => {
  const source = definitions.slice(0, 3).map(n => n[0]);
  const edges = source.map((id, i) => ({ id: id + '-gateway', from: id, to: 'gateway', value: s.traffic[i] }));
  ['catalog', 'checkout', 'events'].forEach((id, i) => edges.push({ id: 'gateway-' + id, from: 'gateway', to: id, value: s.split[i] }));
  const reads = Math.round(s.split[0] * .88), writes = Math.round(s.split[1] * .1);
  edges.push({ id: 'catalog-cache', from: 'catalog', to: 'cache', value: reads }, { id: 'catalog-ledger', from: 'catalog', to: 'ledger', value: s.split[0] - reads },
    { id: 'checkout-payments', from: 'checkout', to: 'payments', value: s.split[1] - writes }, { id: 'checkout-ledger', from: 'checkout', to: 'ledger', value: writes },
    { id: 'events-ledger', from: 'events', to: 'ledger', value: s.split[2] });
  return Object.assign({}, s, { spec: {
    stages: ['Canales', 'Distribución', 'Servicios', 'Dependencias'],
    nodes: definitions.map(([id, label, subtitle, stage, color], i) => ({ id, label, subtitle, stage, color, description: descriptions[id], latency: s.latency[i], series: s.trend.slice(-12).map((v, j) => Math.max(1, Math.round(s.latency[i] * v / s.duration * (1 + Math.sin(j * 1.3 + i) * .06)))) })),
    edges, spans: s.spans.map(([node, start, duration]) => ({ id: node, node, start, duration }))
  } });
});
