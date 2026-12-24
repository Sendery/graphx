/* ELK para GraphX: `window.ELK` sin evaluar ELK hasta que alguien lo pide.
 *
 * Evaluarlo cuesta unos milisegundos en cada carga, y un gantt, una secuencia o un árbol no lo usan nunca. Aquí ELK va
 * dentro de una función y `window.ELK` es una propiedad que la llama la primera vez que se lee.
 *
 * Un diagrama grande se calcula en un Web Worker creado desde un Blob con este mismo código, sin ficheros aparte, para
 * que la página siga respondiendo; lo pide el motor (`loadELK` en graphx.js). Si la página no lo permite (CSP, navegador
 * antiguo), el worker falla o no contesta, el mismo encargo se hace en la página. `GraphX.elkWorker`: true lo usa
 * siempre, false nunca.
 *
 * tools/compile.mjs pone el código de ELK en la marca.                                                            */
(function (g) {
  if (Object.getOwnPropertyDescriptor(g, 'ELK')) return;
  function source() {
    var module = { exports: {} }, exports = module.exports;
    /* elkjs encarga cada layout con setTimeout(…, 0), que el navegador retrasa hasta 15 ms cuando se encadenan: un
       mensaje va igual en su propia tarea, sin esa espera */
    var wait = typeof window !== 'undefined' && window.setTimeout, chan = wait && typeof MessageChannel === 'function' && new MessageChannel(), due = [];
    if (chan) chan.port1.onmessage = function () { due.shift()(); };
    var setTimeout = chan ? function (f, ms) { if (ms) return wait(f, ms); due.push(f); chan.port2.postMessage(0); } : wait || globalThis.setTimeout;
    /*__ELK__*/
    return module.exports;
  }
  var Real, shared;
  function real() { return Real || (Real = source()); }

  /* lo que corre dentro del worker; `document` le hace creer a ELK que está en una página */
  var inWorker = 'var document={},E=(' + '__SRC__' + ')(),elk=new E();postMessage({});onmessage=function(e){var m=e.data;elk.layout(m.graph,m.options).then(function(r){postMessage({id:m.id,graph:r})},function(x){postMessage({id:m.id,error:String(x&&x.message||x)})})}';
  /* Un worker, y hasta dos más mientras haya encargos a la vez (el motor prueba varias colocaciones de un diagrama
     grande); los de más se cierran al rato de no usarse. */
  function boot() {
    if (shared) return shared;
    var pool = [], page = null, seq = 0, url, spare, max = Math.max(1, Math.min(3, (g.navigator && g.navigator.hardwareConcurrency || 2) - 1));
    function fallback() {
      if (page) return;
      page = new (real())();
      pool.splice(0).forEach(function (w) {
        w.terminate();
        Object.keys(w.jobs).forEach(function (id) { var j = w.jobs[id]; page.layout(j.graph, j.options).then(j.ok, j.ko); });
      });
    }
    function open() {
      var w = new Worker(url), alive = false;
      w.jobs = {}; w.load = 0;
      w.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); fallback(); };
      w.onmessage = function (e) {
        alive = true;
        var m = e.data, j = w.jobs[m.id]; if (!j) return;
        delete w.jobs[m.id]; w.load--;
        if (m.error) j.ko(new Error(m.error)); else j.ok(m.graph);
      };
      /* donde un worker se crea pero no llega a arrancar */
      setTimeout(function () { if (!alive && pool.indexOf(w) >= 0) fallback(); }, 8000);
      pool.push(w); return w;
    }
    function trim() { pool = pool.filter(function (w, i) { if (i && !w.load) { w.terminate(); return false; } return true; }); }
    try {
      url = URL.createObjectURL(new Blob([inWorker.replace('__SRC__', function () { return source.toString(); })], { type: 'text/javascript' }));
      open();
    } catch (_) { fallback(); }
    return shared = {
      wide: function () { return page ? 1 : max; },
      layout: function (graph, options) {
        if (page) return page.layout(graph, options);
        return new Promise(function (ok, ko) {
          var w = pool.reduce(function (a, b) { return b.load < a.load ? b : a; }), id = ++seq;
          try { if (w.load && pool.length < max) w = open(); } catch (_) { }
          w.jobs[id] = { graph: graph, options: options, ok: ok, ko: ko }; w.load++;
          clearTimeout(spare); spare = setTimeout(trim, 15000);
          try { w.postMessage({ id: id, graph: graph, options: options }); } catch (_) { delete w.jobs[id]; w.load--; new (real())().layout(graph, options).then(ok, ko); }
        });
      },
      terminateWorker: function () { pool.splice(0).forEach(function (w) { w.terminate(); }); shared = null; }
    };
  }
  function WorkerELK() { return boot(); }
  function able() { return typeof Worker === 'function' && typeof Blob === 'function' && typeof URL === 'function' && !!URL.createObjectURL; }
  function get() { return g.GraphX && g.GraphX.elkWorker && able() ? WorkerELK : real(); }
  /* para el motor: el ELK del worker, sin evaluar el de la página */
  get.worker = function () { return able() ? WorkerELK : null; };

  Object.defineProperty(g, 'ELK', {
    configurable: true, enumerable: true,
    get: get,
    set: function (v) { Object.defineProperty(g, 'ELK', { configurable: true, enumerable: true, writable: true, value: v }); }
  });
})(typeof window !== 'undefined' ? window : globalThis);
