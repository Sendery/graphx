/* ELK para GraphX: `window.ELK` sin evaluar ELK hasta que alguien lo pide.
 *
 * Evaluarlo cuesta unos milisegundos en cada carga, y un gantt, una secuencia o un árbol no lo usan nunca. Aquí ELK va
 * dentro de una función y `window.ELK` es una propiedad que la llama la primera vez que se lee.
 *
 * `GraphX.elkWorker = true` (antes del primer layout) calcula en un Web Worker creado desde un Blob con este mismo
 * código, sin ficheros aparte. Si la página no lo permite (CSP, navegador antiguo) o el worker falla, el mismo
 * encargo se hace en la página.
 *
 * tools/compile.mjs pone el código de ELK en la marca.                                                            */
(function (g) {
  if (Object.getOwnPropertyDescriptor(g, 'ELK')) return;
  function source() { var module = { exports: {} }, exports = module.exports; /*__ELK__*/ return module.exports; }
  var Real, shared;
  function real() { return Real || (Real = source()); }

  /* lo que corre dentro del worker; `document` le hace creer a ELK que está en una página */
  var inWorker = 'var document={},E=(' + '__SRC__' + ')(),elk=new E();onmessage=function(e){var m=e.data;elk.layout(m.graph,m.options).then(function(r){postMessage({id:m.id,graph:r})},function(x){postMessage({id:m.id,error:String(x&&x.message||x)})})}';
  function boot() {
    if (shared) return shared;
    var worker = null, page = null, waiting = {}, seq = 0;
    function fallback() {
      if (page) return;
      page = new (real())();
      if (worker) worker.terminate();
      Object.keys(waiting).forEach(function (id) { var j = waiting[id]; delete waiting[id]; page.layout(j.graph, j.options).then(j.ok, j.ko); });
    }
    try {
      var url = URL.createObjectURL(new Blob([inWorker.replace('__SRC__', function () { return source.toString(); })], { type: 'text/javascript' }));
      worker = new Worker(url);
      worker.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); fallback(); };
      worker.onmessage = function (e) {
        var m = e.data, j = waiting[m.id]; if (!j) return;
        delete waiting[m.id]; if (m.error) j.ko(new Error(m.error)); else j.ok(m.graph);
      };
    } catch (_) { fallback(); }
    return shared = {
      layout: function (graph, options) {
        if (page) return page.layout(graph, options);
        return new Promise(function (ok, ko) {
          var id = ++seq; waiting[id] = { graph: graph, options: options, ok: ok, ko: ko };
          try { worker.postMessage({ id: id, graph: graph, options: options }); } catch (_) { delete waiting[id]; new (real())().layout(graph, options).then(ok, ko); }
        });
      },
      terminateWorker: function () { if (worker) worker.terminate(); shared = null; }
    };
  }
  function WorkerELK() { return boot(); }

  Object.defineProperty(g, 'ELK', {
    configurable: true, enumerable: true,
    get: function () { return g.GraphX && g.GraphX.elkWorker && typeof Worker === 'function' && typeof Blob === 'function' ? WorkerELK : real(); },
    set: function (v) { Object.defineProperty(g, 'ELK', { configurable: true, enumerable: true, writable: true, value: v }); }
  });
})(typeof window !== 'undefined' ? window : globalThis);
