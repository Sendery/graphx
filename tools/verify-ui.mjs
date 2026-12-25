#!/usr/bin/env node
/* Prueba la interfaz en un navegador real: cada control, con ratón, teclado y dedo, a 1440, 820 y 390 px.
 *
 *   node tools/verify-ui.mjs [--only mouse|keyboard|touch] [--width 1440|820|390] [--shots <dir>]
 *
 * jsdom no calcula cajas ni aplica la hoja de estilos: un botón tapado, cortado o sin sitio pasa allí todas las
 * pruebas. Aquí cada acción se hace como la haría una persona y se comprueba lo que cambia en el diagrama.
 *
 * Necesita Playwright (`playwright` instalado o PLAYWRIGHT=/…/playwright/index.mjs) y, si su Chromium no está,
 * CHROMIUM=/ruta/al/ejecutable. Sin Playwright avisa y termina sin error. */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const opt = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };

let chromium;
try { chromium = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright').then(m => m.chromium || m.default.chromium); }
catch (_) { console.warn('⚠ verify-ui: Playwright no está instalado; prueba omitida (npm i --no-save playwright && npx playwright install chromium)'); process.exit(0); }

const SHOTS = opt('--shots', ''); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'graphx-ui-'));
const page = (name, src) => {
  const out = path.join(TMP, name + '.html');
  execFileSync(process.execPath, [path.join(ROOT, 'graphx-build.mjs'), path.resolve(ROOT, 'examples', src), '--mode', 'dev', '--lang', 'es', '--out', out], { stdio: 'ignore' });
  return pathToFileURL(out).href;
};
const PAGES = { pr: page('pr', 'pr-review-stack-202.json'), datos: page('datos', 'fx/software.json'), libros: page('libros', 'biblioteca.json') };

let pass = 0, scope = ''; const fails = [];
const ok = (c, msg) => { if (c) pass++; else { fails.push(`${scope} · ${msg}`); console.log(`  ✗ ${msg}`); } };
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

const SIZES = { 1440: 900, 820: 1100, 390: 780 };
async function open(url, width, how, extra) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width, height: SIZES[width] }, reducedMotion: url === PAGES.datos ? 'no-preference' : 'reduce' }, how === 'touch' ? { hasTouch: true, isMobile: width < 720 } : {}, extra));
  const p = await ctx.newPage();
  p.setDefaultTimeout(4000);
  p.on('pageerror', e => ok(false, 'error en la página: ' + e.message + ' ' + String(e.stack).split('\n').slice(1, 3).join(' ').trim().slice(0, 200)));
  await p.goto(url); await p.waitForFunction(() => document.querySelector('[data-gx]') && document.querySelector('[data-gx]')._gx);
  await p.evaluate(() => document.querySelector('[data-gx]')._gx.ready); await p.waitForTimeout(250);
  const inst = fn => p.evaluate(`(() => { const host = document.querySelector('[data-gx]'), gx = host._gx, S = gx.state, q = s => host.querySelector(s); return (${fn})(); })()`);
  const seen = sel => p.locator(sel).first().isVisible();
  /* la misma intención con cada forma de entrada; el teclado llega por el foco, como quien tabula */
  const press = async sel => {
    const l = p.locator(sel).first();
    if (how === 'mouse') await l.click(); else if (how === 'touch') await l.tap();
    else { await l.focus(); await p.keyboard.press('Enter'); }
    await p.waitForTimeout(140);
  };
  /* un control puede estar en la barra o recogido en «Vista»: primero se busca a la vista */
  const control = async sel => { if (!await seen(sel)) await press('.gx-view-b'); await press(sel); };
  const closeMenu = async () => { if (await seen('.gx-menu')) await press('.gx-view-b'); };
  return { ctx, p, inst, seen, press, control, closeMenu, width, how, compact: width < 720 };
}

/* --- lo que tiene que cumplir cualquier pantalla --- */
async function audit(t, what) {
  const r = await t.p.evaluate(touch => {
    const host = document.querySelector('[data-gx]'), R = e => e.getBoundingClientRect(), out = { name: [], small: [], hidden: [], clash: [], contrast: [] };
    const vis = e => { const r = R(e), c = getComputedStyle(e); return r.width > 1 && r.height > 1 && c.visibility !== 'hidden' && +c.opacity > .05; };
    const id = e => (e.getAttribute('aria-label') || e.textContent || e.className || e.tagName).trim().slice(0, 40);
    const modal = host.querySelector('.gx-help');
    /* lo que se abre a propósito encima: en estrecho, las hojas; en ancho, la ficha solo puede tapar los rótulos fijos de los carriles */
    const compact = host.classList.contains('gx-compact');
    const all = [...(modal || host).querySelectorAll('button,input,select')].filter(e => vis(e) && !e.closest('.gx-mini'));
    /* recortado por el desplazamiento de su propia caja (menú, panel, pestañas): se llega desplazando */
    const scrolled = e => { for (let a = e.parentElement; a && a !== host; a = a.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(a).overflow)) { const b = R(a), r = R(e); if (r.bottom > b.bottom + 1 || r.top < b.top - 1 || r.right > b.right + 1 || r.left < b.left - 1) return true; } return false; };
    for (const e of all) {
      const over = compact ? '.gx-panel,.gx-legend,.gx-menu,.gx-own-pop,.gx-search,.gx-tour-w .gx-tour-list' : e.closest('.gx-sticky') ? '.gx-panel,.gx-legend,.gx-menu,.gx-coach' : 'label';
      const r = R(e), text = (e.getAttribute('aria-label') || (e.labels && e.labels.length && e.labels[0].textContent) || e.textContent || e.getAttribute('title') || '').trim();
      if (!text) out.name.push(e.className || e.tagName);
      if (touch && !e.closest('.gx-pbody,.gx-dots') && !e.matches('input') && (r.height < 43.5 || r.width < 40)) out.small.push(`${id(e)} ${Math.round(r.width)}×${Math.round(r.height)}`);
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (!e.disabled && !scrolled(e) && x > 0 && y > 0 && x < innerWidth && y < innerHeight) { const h = document.elementFromPoint(x, y); if (h && !e.contains(h) && !h.contains(e) && !h.closest(over)) out.hidden.push(`${id(e)} ← ${h.className.baseVal || h.className || h.tagName}`); }
    }
    const float = [...host.querySelectorAll('.gx-stage > .gx-zoom, .gx-stage > .gx-mini, .gx-stage > .gx-seqctl, .gx-stage > .gx-heatkey')].filter(vis);
    float.forEach((a, i) => float.slice(i + 1).forEach(b => { const x = R(a), y = R(b); if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1) out.clash.push(a.className + ' × ' + b.className); }));
    /* contraste AA de los textos de la interfaz: se componen los fondos hasta el primero opaco */
    const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgba = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
    const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
    const lum = c => { const f = c.slice(0, 3).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
    const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      const e = n.parentElement; if (!n.data.trim() || !e || e.closest('svg,.gx-pbody,:disabled,.gx-fxkey') || !vis(e) || !e.getClientRects().length) continue;
      const layers = []; let a = e, dim = false;
      for (; a; a = a.parentElement) { const c = getComputedStyle(a); if (+c.opacity < .9) dim = true; if (c.backgroundImage !== 'none') { dim = true; break; } const b = rgba(c.backgroundColor); if (b[3]) layers.push(b); if (b[3] > .98) break; }
      if (dim) continue;
      const bg = layers.reverse().reduce((x, y) => over(y, x), [255, 255, 255, 1]), s = getComputedStyle(e), fg = over(rgba(s.color), bg), L = [lum(fg), lum(bg)].sort((x, y) => y - x), k = (L[0] + .05) / (L[1] + .05), px = parseFloat(s.fontSize);
      if (k < (px >= 24 || (px >= 18.6 && +s.fontWeight >= 700) ? 3 : 4.5)) out.contrast.push(`«${n.data.trim().slice(0, 24)}» ${k.toFixed(2)}`);
    }
    out.scroll = document.documentElement.scrollWidth - innerWidth;
    return out;
  }, t.how === 'touch');
  ok(!r.name.length, `${what}: todos los controles tienen nombre (${r.name.join(', ')})`);
  ok(!r.small.length, `${what}: con el dedo, cada control mide al menos 44 px (${r.small.join(', ')})`);
  ok(!r.hidden.length, `${what}: ningún control queda tapado (${r.hidden.join(', ')})`);
  ok(!r.clash.length, `${what}: los controles flotantes no se pisan (${r.clash.join(', ')})`);
  ok(!r.contrast.length, `${what}: los textos cumplen AA (${[...new Set(r.contrast)].join(', ')})`);
  ok(r.scroll <= 0, `${what}: la página no se desborda en horizontal (${r.scroll} px)`);
}
const shot = async (t, name) => { if (SHOTS) await t.p.screenshot({ path: path.join(SHOTS, `${name}-${t.width}-${t.how}.png`) }); };

/* --- los controles, uno a uno --- */
async function controls(t) {
  const { p, inst, press, control, closeMenu, seen, compact } = t;
  await audit(t, 'al abrir'); await shot(t, 'inicio');

  if (compact) { await press('.gx-find-b'); ok(await p.evaluate(() => document.activeElement.type === 'search' || document.activeElement.closest('.gx-search')), 'Buscar abre el buscador con el cursor dentro'); }
  else await press('.gx-search input');
  await p.keyboard.type('RunOperationJob'); await p.waitForTimeout(200);
  ok(await seen('.gx-search-list button'), 'el buscador propone piezas'); await audit(t, 'buscando');
  if (t.how === 'keyboard') { await p.keyboard.press('Enter'); await p.waitForTimeout(140); } else await press('.gx-search-list button');
  ok(await inst(() => !!S.selected && q('.gx-panel').classList.contains('on')), 'elegir un resultado abre su detalle');
  await p.waitForTimeout(350); await audit(t, 'con el detalle'); await shot(t, 'detalle');

  const before = await inst(() => S.expanded.size);
  await press('.gx-panel [data-act="toggle"]'); ok(await inst(() => S.expanded.size) !== before, 'el detalle abre y pliega la pieza');
  if (!await seen('.gx-panel.on')) await p.evaluate(() => document.querySelector('[data-gx]')._gx.focusNode(document.querySelector('[data-gx]')._gx.state.rove));
  for (const dir of ['up', 'down']) { await press(`.gx-panel [data-act="${dir}"]`); ok(await inst(`() => !!S.trace && S.trace.dir === '${dir}'`), `traza de dependencias (${dir})`); }
  await press('.gx-panel [data-act="untrace"]'); ok(await inst(() => !S.trace), 'la traza se quita');
  await press('.gx-panel [data-act="center"]');
  await press('.gx-panel .gx-x'); ok(await inst(() => !S.selected && !q('.gx-panel').classList.contains('on')), 'el detalle se cierra');

  const n = await inst(() => host.querySelectorAll('.gx-seg [data-depth]').length); const counts = [];
  for (let i = 0; i < n; i++) { await control(`.gx-seg [data-depth]:nth-child(${i + 1})`); await p.waitForTimeout(450); counts.push(await inst(() => S.els.size)); }
  ok(n > 2 && counts.every((c, i) => !i || c > counts[i - 1]), `cada nivel de detalle enseña más piezas (${counts.join(' → ')})`);
  await control('.gx-seg [data-depth]:nth-child(2)'); await p.waitForTimeout(400);

  const only = '.gx-toggle:has-text("Solo cambios")', was = await inst(() => host.querySelectorAll('.gx-svg:not(.gx-seq) .gx-node.off, .gx-svg:not(.gx-seq) .faded').length + ':' + S.els.size);
  await control(only); await p.waitForTimeout(350);
  ok(await p.locator(only).first().getAttribute('aria-pressed') === 'true', '«Solo cambios» se marca'); ok(await inst(() => host.querySelectorAll('.gx-svg:not(.gx-seq) .gx-node.off, .gx-svg:not(.gx-seq) .faded').length + ':' + S.els.size) !== was, '«Solo cambios» cambia el diagrama');
  await control(only); await p.waitForTimeout(250);
  await control('.gx-files-b'); ok(await inst(() => S.selected === '__files__'), '«Ficheros» abre la lista'); await press('.gx-panel .gx-x');

  await press('.gx-legend-b'); ok(await seen('.gx-legend.on'), 'la leyenda se abre'); await p.waitForTimeout(250); await audit(t, 'con la leyenda'); await shot(t, 'leyenda');
  await press('.gx-lg-h .gx-x'); ok(!await inst(() => q('.gx-legend').classList.contains('on')), 'la leyenda se cierra con su aspa');

  await press('.gx-view-b'); ok(await seen('.gx-menu.on') && await p.locator('.gx-view-b').getAttribute('aria-expanded') === 'true', '«Vista» abre el menú'); await p.waitForTimeout(250); await audit(t, 'con el menú'); await shot(t, 'menu'); await closeMenu();
  const size = () => inst(() => S.expanded.size);
  await control('.gx-menu .gx-btn:has-text("Expandir todo")'); await p.waitForTimeout(700); const full = await size();
  await control('.gx-menu .gx-btn:has-text("Plegar todo")'); await p.waitForTimeout(500); ok(full > 5 && await size() < full, 'expandir y plegar todo');
  await control('.gx-menu .gx-btn:has-text("Marcos")'); ok(await p.locator('.gx-menu .gx-btn:has-text("Marcos")').getAttribute('aria-pressed') === 'false', 'los marcos se quitan'); await p.waitForTimeout(300); await control('.gx-menu .gx-btn:has-text("Marcos")');
  const pressed = () => inst(() => [...host.querySelectorAll('.gx-menu .gx-toggle')].find(b => /Minimapa/.test(b.textContent)).getAttribute('aria-pressed')), mini = await pressed(); await control('.gx-menu .gx-btn:has-text("Minimapa")'); ok(await pressed() !== mini, 'el minimapa se pone y se quita');
  const dir = await inst(() => S.flow); await control('.gx-menu .gx-btn:has-text("Orientación")'); await p.waitForTimeout(500); ok(await inst(() => S.flow) !== dir, 'la orientación cambia'); await control('.gx-menu .gx-btn:has-text("Orientación")'); await p.waitForTimeout(500);
  await closeMenu();

  const k = () => inst(() => S.cam.k), k0 = await k();
  await press('.gx-zoom .gx-btn:nth-child(3)'); await p.waitForTimeout(200); const k1 = await k(); ok(k1 > k0 * 1.15, 'el botón + acerca');
  await press('.gx-zoom .gx-btn:nth-child(1)'); await p.waitForTimeout(200); ok(await k() < k1 * .9, 'el botón − aleja');
  if (await seen('.gx-pct')) { await press('.gx-pct'); await p.waitForTimeout(200); ok(Math.abs(await k() - 1) < .01 && /100/.test(await p.textContent('.gx-pct')), 'el porcentaje lleva al 100 %'); }
  await press('.gx-fit-b'); await p.waitForTimeout(250); ok(Math.abs(await k() - k0) < k0 * .25, 'ajustar vuelve al encuadre inicial');

  await press('.gx-explore-b'); await p.waitForTimeout(150);
  ok(await inst(() => { const r = host.getBoundingClientRect(); return host.getAttribute('role') === 'dialog' && r.top <= 1 && r.height >= innerHeight - 1; }), 'ampliar llena la ventana'); await audit(t, 'ampliado');
  /* con el rótulo del botón a la vista, colocado para la ventana entera */
  if (t.how === 'keyboard') { await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press('Tab'); await p.focus('.gx-explore-b'); await p.waitForTimeout(250); }
  await press('.gx-explore-b'); ok(await inst(() => !S.expanded2 && host.getAttribute('role') !== 'dialog'), 'y se reduce'); await p.waitForTimeout(100);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'y el rótulo del botón no se queda fuera de la página');

  await press('.gx-tour [data-t="next"]'); await p.waitForTimeout(250);
  ok(await inst(() => S.tour === 0) && /Paso 1 de/.test(await p.textContent('.gx-tour')), '«Empezar» arranca el recorrido'); await audit(t, 'en el recorrido'); await shot(t, 'recorrido');
  ok(await inst(() => { const a = q('.gx-stage').getBoundingClientRect(), b = q('.gx-tour').getBoundingClientRect(); return b.top >= a.bottom; }), 'el texto del recorrido no tapa el diagrama');
  await press('.gx-tour [data-t="next"]'); ok(await inst(() => S.tour === 1), 'siguiente'); await press('.gx-tour [data-t="prev"]'); ok(await inst(() => S.tour === 0), 'anterior');
  await press('.gx-dotb:nth-child(4)'); ok(await inst(() => S.tour === 3), 'saltar a un paso'); await press('.gx-tour [data-t="stop"]'); ok(await inst(() => S.tour < 0), 'salir del recorrido'); await p.waitForTimeout(300);

  await press('.gx-present-b'); await p.waitForTimeout(300); ok(await inst(() => S.present && S.tour === 0), 'presentar empieza por el primer paso'); await audit(t, 'presentando'); await shot(t, 'presentar');
  await press('.gx-tour [data-t="next"]'); ok(await inst(() => S.tour === 1), 'siguiente, presentando'); await press('.gx-tour [data-t="exit"]'); ok(await inst(() => !S.present), 'salir de la presentación'); await p.waitForTimeout(300);

  await press('.gx-tab:nth-of-type(2)'); await p.waitForTimeout(250); ok(await inst(() => S.view !== 'graph') && await seen('.gx-seqctl'), 'la pestaña abre la secuencia'); await audit(t, 'en la secuencia'); await shot(t, 'secuencia');
  await press('[data-sq="next"]'); await press('[data-sq="next"]'); ok(await inst(() => S.seqAt === 1) && /2 \/ /.test(await p.textContent('.gx-seqb')), 'la secuencia avanza mensaje a mensaje'); ok(/→/.test(await p.textContent('.gx-seqt')), 'y dice de quién a quién');
  await press('[data-sq="prev"]'); ok(await inst(() => S.seqAt === 0), 'la secuencia retrocede');
  await press('[data-sq="play"]'); ok(await inst(() => !!S.seqPlay), 'reproducir'); await press('[data-sq="play"]'); ok(await inst(() => !S.seqPlay), 'pausa');
  await press('.gx-tab:nth-of-type(1)');

  await control('.gx-menu .gx-btn:has-text("Atajos y gestos")'); ok(await seen('.gx-help-c[role="dialog"]'), 'la ayuda se abre'); await p.waitForTimeout(250); await audit(t, 'con la ayuda');
  for (let i = 0; i < 4; i++) await p.keyboard.press('Tab'); ok(await p.evaluate(() => !!document.activeElement.closest('.gx-help')), 'el foco no sale de la ayuda');
  await press('.gx-help .gx-x'); ok(!await seen('.gx-help'), 'la ayuda se cierra');
}

/* equipos, flujo, impacto y línea de tiempo */
async function effects(t) {
  const { p, inst, control, press, closeMenu, seen } = t;
  await audit(t, 'datos'); await shot(t, 'datos');
  const flow = await p.locator('.gx-fx-play').getAttribute('aria-pressed'); await control('.gx-fx-play'); ok(await p.locator('.gx-fx-play').getAttribute('aria-pressed') !== flow, 'el flujo se anima y se para'); await closeMenu();
  await control('.gx-fx-own'); ok(await seen('.gx-own-pop.on'), 'los equipos se abren'); await audit(t, 'con los equipos');
  await press('.gx-own-r:nth-of-type(1)'); ok(await inst(() => !!q('.gx-ownf')), 'elegir un equipo atenúa el resto'); await press('.gx-own-f [data-c]'); ok(await inst(() => !!q('.gx-ownc')), 'colorear por equipo');
  if (t.how === 'keyboard') ok(await p.evaluate(() => !!document.activeElement.closest('.gx-own-pop')), 'el foco sigue en la lista de equipos');
  await press('.gx-own-f [data-x]'); ok(await inst(() => !q('.gx-ownf') && !q('.gx-ownc')), 'limpiar'); await p.keyboard.press('Escape'); if (await seen('.gx-own-pop.on')) await p.mouse.click(4, 4);
  const now = () => p.textContent('.gx-tml-now');
  await press('.gx-tml-bar .gx-seg [data-k]:nth-child(3)'); const at = await now(); await press('.gx-tml-play'); await p.waitForTimeout(900); ok(await now() !== at, 'la línea de tiempo avanza'); await press('.gx-tml-play');
  const box = await p.locator('.gx-tml-plot').boundingBox(); await p.locator('.gx-tml-plot').scrollIntoViewIfNeeded(); const b2 = await p.locator('.gx-tml-plot').boundingBox(), a2 = await now();
  if (box && t.how === 'touch') await p.touchscreen.tap(b2.x + b2.width * .45, b2.y + b2.height * .1); else if (t.how === 'mouse') await p.mouse.click(b2.x + b2.width * .45, b2.y + b2.height * .1);
  if (t.how !== 'keyboard') { await p.waitForTimeout(150); ok(await now() !== a2, 'tocar la línea de tiempo lleva a esa hora'); }
}

/* --- lo propio de cada forma de entrada --- */
async function mouseOnly(t) {
  const { p, inst, seen } = t, box = await p.locator('.gx-stage').boundingBox(), cx = box.x + box.width / 2, cy = box.y + 40, cam = () => inst(() => ({ ...S.cam }));
  await p.mouse.move(cx, cy); await p.waitForTimeout(200); if (!t.compact) { ok(await seen('.gx-coach'), 'la primera vez se explica cómo moverse'); await p.click('.gx-coach button'); ok(!await seen('.gx-coach'), 'y se cierra'); }
  let a = await cam(); await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + 80, cy + 30, { steps: 4 }); await p.mouse.up(); let b = await cam(); ok(Math.abs(b.x - a.x - 80) < 3, 'arrastrar mueve el diagrama');
  await p.keyboard.down('Control'); await p.mouse.wheel(0, -200); await p.keyboard.up('Control'); await p.waitForTimeout(150); ok(await inst(() => S.cam.k) > b.k * 1.05, 'Ctrl + rueda acerca');
  if (!t.compact) { await p.hover('.gx-legend-b'); await p.waitForTimeout(500); ok(await seen('.gx-tt.on') && /Leyenda/.test(await p.textContent('.gx-tt')) && /L/.test(await p.textContent('.gx-tt kbd')), 'el botón dice su nombre y su atajo'); }
  await p.reload(); await p.waitForTimeout(700); await p.mouse.move(cx, cy); await p.waitForTimeout(200); ok(!await seen('.gx-coach'), 'la explicación no vuelve a salir');
}
async function keyboardOnly(t) {
  const { p, inst, seen, compact } = t, key = async k => { await p.keyboard.press(k); await p.waitForTimeout(160); };
  await p.locator('[data-gx]').focus();
  await key('?'); ok(await seen('.gx-help'), '? abre la ayuda'); await key('Escape'); ok(!await seen('.gx-help'), 'Esc la cierra');
  await key('l'); ok(await seen('.gx-legend.on'), 'L abre la leyenda'); await key('Escape'); ok(await inst(() => !q('.gx-legend').classList.contains('on')), 'Esc la cierra');
  await key('v'); ok(await seen('.gx-menu.on') && await p.evaluate(() => !!document.activeElement.closest('.gx-menu')), 'V abre el menú y entra en él'); await key('ArrowDown'); ok(await p.evaluate(() => !!document.activeElement.closest('.gx-menu')), 'las flechas lo recorren'); await key('Escape'); ok(!await seen('.gx-menu') && await p.evaluate(() => document.activeElement.classList.contains('gx-view-b')), 'Esc lo cierra y devuelve el foco');
  await key('m'); await key('m');
  let k = await inst(() => S.cam.k); await key('+'); await p.waitForTimeout(200); ok(await inst(() => S.cam.k) > k, '+ acerca'); await key('1'); await p.waitForTimeout(200); ok(Math.abs(await inst(() => S.cam.k) - 1) < .01, '1 pone el 100 %'); await key('-'); await p.waitForTimeout(200); ok(await inst(() => S.cam.k) < 1, '− aleja'); await key('0'); await p.waitForTimeout(250); ok(Math.abs(await inst(() => S.cam.k) - k) < k * .3, '0 enseña el diagrama entero');
  await key('f'); ok(await inst(() => S.expanded2), 'F amplía'); for (let i = 0; i < 40; i++) await p.keyboard.press('Tab'); ok(await p.evaluate(() => !!document.activeElement.closest('[data-gx]')), 'ampliado, el foco no sale del diagrama'); await p.locator('[data-gx]').focus(); await key('Escape'); ok(await inst(() => !S.expanded2), 'Esc reduce');
  await p.locator('[data-gx]').focus(); await key('p'); await p.waitForTimeout(200); ok(await inst(() => S.present), 'P presenta'); await key('ArrowRight'); ok(await inst(() => S.tour === 1), '→ avanza'); await key('ArrowLeft'); ok(await inst(() => S.tour === 0), '← vuelve'); await key('Escape'); ok(await inst(() => !S.present), 'Esc termina');
  await p.waitForTimeout(400); await p.locator('[data-gx]').focus(); await key('/'); ok(await p.evaluate(() => document.activeElement.matches('.gx-search input')), '/ va al buscador'); await p.keyboard.type('redis'); await p.waitForTimeout(200); await key('ArrowDown'); await key('Enter'); await p.waitForTimeout(300); ok(await inst(() => !!S.selected), 'buscar y abrir sin tocar el ratón'); await key('Escape'); await key('Escape');
  /* el lienzo es una sola parada de tabulador y las flechas van de pieza en pieza */
  const stops = await inst(() => host.querySelectorAll('.gx-svg:not(.gx-seq) [tabindex="0"]').length); ok(stops === 1, `una sola parada en el lienzo (${stops})`);
  await p.locator('.gx-svg:not(.gx-seq) [tabindex="0"]').focus(); const path0 = new Set([await inst(() => S.rove)]);
  for (const a of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) { await key(a); path0.add(await inst(() => S.rove)); } ok(path0.size >= 3, `las flechas recorren las piezas (${path0.size})`);
  const from = await inst(() => S.rove); await key('Enter'); await p.waitForTimeout(250); ok(await p.evaluate(() => !!document.activeElement.closest('.gx-panel')), 'Intro abre el detalle y entra en él');
  await p.focus('.gx-panel .gx-x'); await key('Enter'); await p.waitForTimeout(200); ok(await inst(() => S.rove) === from && await p.evaluate(() => !!document.activeElement.closest('.gx-svg')), 'al cerrarlo, el foco vuelve a la pieza');
  ok(await inst(() => !!q('.gx-live[aria-live]') && q('.gx-live').textContent.length > 0), 'lo que pasa se anuncia'); void compact;
}
async function touchOnly(t) {
  const { p, inst, press, seen } = t, cdp = await t.ctx.newCDPSession(p), stage = p.locator('.gx-stage'); await stage.scrollIntoViewIfNeeded(); const box = await stage.boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + Math.min(box.height, SIZES[t.width] - box.y) / 2, touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const drag = async (dx, dy) => { await touch('touchStart', [[cx, cy]]); for (let i = 1; i <= 8; i++) { await touch('touchMove', [[cx + dx * i / 8, cy + dy * i / 8]]); await p.waitForTimeout(16); } await touch('touchEnd', []); await p.waitForTimeout(250); };
  const cam = () => inst(() => ({ ...S.cam })), y = () => p.evaluate(() => scrollY);
  await p.evaluate(() => { document.body.style.paddingBottom = '900px'; scrollTo(0, 0); });
  let a = await cam(), s0 = await y(); await drag(0, -160); let b = await cam(); ok(await y() > s0 + 60, 'un dedo en vertical desplaza la página'); ok(Math.abs(b.y - a.y) < 2, 'sin mover el diagrama');
  await p.waitForTimeout(700); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(200); a = await cam(); s0 = await y(); await drag(-110, 0); b = await cam(); ok(b.x < a.x - 60 && Math.abs(await y() - s0) < 4, `un dedo de lado mueve el diagrama (${Math.round(b.x - a.x)} px, página ${Math.round(await y() - s0)} px)`);
  a = await cam(); await touch('touchStart', [[cx - 30, cy], [cx + 30, cy]]); for (let i = 1; i <= 8; i++) { await touch('touchMove', [[cx - 30 - 8 * i, cy], [cx + 30 + 8 * i, cy]]); await p.waitForTimeout(16); } await touch('touchEnd', []); await p.waitForTimeout(200); b = await cam();
  ok(b.k > a.k * 1.5 && await p.evaluate(() => (window.visualViewport || { scale: 1 }).scale) === 1, 'dos dedos amplían el diagrama, no la página');
  await press('.gx-fit-b'); await p.waitForTimeout(300);
  if (!t.compact) return;
  /* la ficha es una hoja: se estira y se cierra arrastrando el asa */
  await p.evaluate(() => document.querySelector('[data-gx]')._gx.focusNode('verbs') || 0).catch(() => 0); if (!await seen('.gx-panel.on')) { await press('.gx-find-b'); await p.keyboard.type('redis'); await p.waitForTimeout(200); await press('.gx-search-list button'); }
  await p.waitForTimeout(500); const grip = await p.locator('.gx-grip').boundingBox(), h = () => p.locator('.gx-panel').evaluate(e => e.offsetHeight), pull = async (from, dy) => { const x = from.x + from.width / 2, y0 = from.y + from.height / 2; await touch('touchStart', [[x, y0]]); for (let i = 1; i <= 6; i++) await touch('touchMove', [[x, y0 + dy * i / 6]]); await touch('touchEnd', []); await p.waitForTimeout(450); };
  const h0 = await h(); await pull(grip, -140); ok(await h() > h0 * 1.3, 'subir el asa estira la hoja'); await pull(await p.locator('.gx-grip').boundingBox(), 640); ok(!await inst(() => q('.gx-panel').classList.contains('on')), 'bajarla la cierra');
}

/* --- varios recorridos: elegir uno por su pregunta, cambiar sin salir, la versión fácil y volver a lo que había --- */
async function tours(t) {
  const { p, inst, press, seen, how } = t, key = async k => { await p.keyboard.press(k); await p.waitForTimeout(140); };
  const text = sel => p.locator(sel).first().innerText(), focused = sel => p.evaluate(s => document.activeElement.matches(s), sel), settle = () => p.waitForTimeout(450);
  /* lo que señala el paso está en pantalla y no debajo de la caja, del filtro ni de los controles */
  const clear = () => inst(() => { const R = e => e.getBoundingClientRect(), st = R(q('.gx-stage')), over = [...host.querySelectorAll('.gx-tour, .gx-stage [data-gx-float]')].filter(e => e.offsetParent && !e.contains(q('.gx-svg'))).map(R); return ((gx.model.steps[S.tour].focus || {}).nodes || []).filter(id => { const e = host.querySelector(`.gx-node[data-id="${id}"], [data-node="${id}"]`); if (!e) return false; const r = R(e), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2; return x < st.left || x > st.right || y < st.top || y > st.bottom || over.some(o => x > o.left && x < o.right && y > o.top && y < o.bottom); }); });
  ok(await p.locator('.gx-tours [data-tour]').count() === 3, 'la lista de recorridos, a la vista'); await audit(t, 'lista de recorridos');
  const before = await inst(() => [...S.els.keys()].sort().join());
  if (how === 'keyboard') { await p.locator('[data-gx]').focus(); await key('t'); await key('ArrowDown'); ok(await focused('[data-tour="1"]'), 'T y ↓ llevan al segundo'); await key('Enter'); } else await press('.gx-tours [data-tour="1"]');
  await settle();
  ok(await inst(() => S.tour === 0 && S.tourIx === 1 && S.focus.label === 'Reserva y envío'), 'elegir una pregunta empieza su recorrido, en su filtro'); ok(!(await clear()).length, `lo que señala el paso queda a la vista (${await clear()})`); await audit(t, 'recorrido');
  await p.evaluate(() => localStorage.removeItem('graphx:easy'));
  const plain = await text('.gx-tour h3'); await press('.gx-easy'); ok(await text('.gx-tour h3') !== plain && await p.locator('.gx-easy').getAttribute('aria-pressed') === 'true' && await inst(() => S.tour === 0), '«Fácil» cambia el texto, no el paso');
  if (how === 'keyboard') ok(await focused('.gx-easy'), 'y el foco se queda en el botón'); await audit(t, 'fácil');
  await press('.gx-tour [data-t="next"]'); await settle(); const away = await clear(); ok(await inst(() => S.tour === 1) && (t.compact ? away.length < 3 : !away.length), `siguiente (fuera de la vista: ${away.join(', ') || 'nada'})`); /* en estrecho no baja del tamaño que se lee */
  await press('.gx-tour-q'); ok(await seen('.gx-tour-w .gx-tour-list') && await p.locator('.gx-tour-q').getAttribute('aria-expanded') === 'true', 'la pregunta abre la lista');
  ok(await inst(() => { const r = q('.gx-tour-w .gx-tour-list').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0; }), 'que cabe en la pantalla'); await audit(t, 'cambiar de recorrido');
  if (how === 'keyboard') { ok(await focused('.gx-tour-w [aria-current]'), 'con el teclado se entra en ella'); await key('Escape'); ok(!await seen('.gx-tour-w .gx-tour-list') && await focused('.gx-tour-q') && await inst(() => S.tour === 1), 'Esc la cierra, no el recorrido'); await key('t'); await key('ArrowDown'); await key('Enter'); }
  else { const b = await p.locator('.gx-tour h3').boundingBox(); if (how === 'mouse') await p.mouse.click(b.x + 4, b.y + b.height - 4); else await p.touchscreen.tap(b.x + 4, b.y + b.height - 4); await p.waitForTimeout(140); ok(!await seen('.gx-tour-w .gx-tour-list'), 'tocar fuera la cierra'); await press('.gx-tour-q'); await press('.gx-tour-w [data-tour="2"]'); }
  await settle(); ok(await inst(() => S.tour === 0 && S.tourIx === 2 && S.focus.label === 'Sedes'), 'se cambia sin salir, y el filtro con él'); ok(!await seen('.gx-easy'), 'sin versión fácil, sin botón'); await audit(t, 'otro recorrido');
  await press('.gx-tour [data-t="stop"]'); await settle(); ok(await inst(() => S.tour < 0 && !S.focus) && await inst(() => [...S.els.keys()].sort().join()) === before && await seen('.gx-tours'), 'al salir, el mapa de antes y la lista'); if (how === 'keyboard') ok(await p.evaluate(() => !!document.activeElement.closest('.gx-tour')), 'y el foco en ella');
  await p.reload(); await p.waitForFunction(() => document.querySelector('[data-gx]') && document.querySelector('[data-gx]')._gx); await p.evaluate(() => document.querySelector('[data-gx]')._gx.ready); await p.waitForTimeout(250);
  ok(await p.locator('.gx-easy').getAttribute('aria-pressed') === 'true', 'al volver a entrar se recuerda «Fácil»'); await press('.gx-easy'); ok(await p.locator('.gx-easy').getAttribute('aria-pressed') === 'false', 'y se quita desde la lista');
  if (how === 'keyboard') { await p.locator('[data-gx]').focus(); await key('p'); await settle(); ok(await inst(() => S.present && S.tour === 0), 'P presenta'); await audit(t, 'presentación'); await key('t'); await key('ArrowDown'); await key('Enter'); await settle(); ok(await inst(() => S.present && S.tourIx === 1), 'y T cambia de recorrido sin salir de ella'); await key('Escape'); await settle(); ok(await inst(() => !S.present && S.tour < 0), 'Esc termina'); }
}

/* --- un diagrama estrecho dentro de una página ancha: manda el contenedor, no la ventana --- */
async function container() {
  scope = 'incrustado'; console.log('· incrustado a 380 px en una página de 1440');
  const t = await open(PAGES.pr, 1440, 'mouse'); await t.p.evaluate(() => { document.querySelector('[data-gx]').style.width = '380px'; }); await t.p.waitForTimeout(400);
  ok(await t.inst(() => host.classList.contains('gx-compact') && q('.gx-tools').previousElementSibling === q('.gx-stage')), 'los controles pasan debajo del lienzo'); await audit(t, 'estrecho'); await t.press('.gx-view-b'); await t.p.waitForTimeout(200); await audit(t, 'estrecho, con el menú'); await t.closeMenu();
  await t.p.evaluate(() => { document.querySelector('[data-gx]').style.width = ''; }); await t.p.waitForTimeout(400); ok(await t.inst(() => !host.classList.contains('gx-compact') && q('.gx-bar').contains(q('.gx-tools'))), 'y vuelven a la barra al ensanchar'); await t.ctx.close();
}
/* --- un grafo que no cabe se parte en filas: ninguna arista puede quedar apuntando al vacío --- */
const BAY = {
  title: 'Bahía', lang: 'es', direction: 'right', layout: { cycles: 'dfs' },
  nodes: [['peces', 'Peces en la bahía'], ['cria', 'Peces nuevos al año'], ['captura-n', 'Captura de la flota Norte'], ['captura-s', 'Captura de la flota Sur'], ['barcos-n', 'Barcos del Norte'], ['barcos-s', 'Barcos del Sur'], ['cuota', 'Cuota por barco'], ['patrones', 'Patrones'], ['toneladas', 'Toneladas desembarcadas'], ['inagotable', '«El mar siempre da más»']].map(([id, label]) => ({ id, label, kind: 'service' })),
  edges: [['cria', 'peces', 'rest', ''], ['peces', 'cria', 'uses', ''], ['captura-n', 'peces', 'rest', ''], ['captura-s', 'peces', 'rest', ''], ['captura-n', 'barcos-n', 'uses', ''], ['barcos-n', 'captura-n', 'uses', ''], ['captura-s', 'barcos-s', 'uses', ''], ['barcos-s', 'captura-s', 'uses', ''], ['barcos-n', 'barcos-s', 'uses', 'no quedarse atrás'], ['barcos-s', 'barcos-n', 'uses', 'no quedarse atrás'], ['cuota', 'captura-n', 'uses', ''], ['cuota', 'patrones', 'uses', 'aprieta'], ['patrones', 'captura-n', 'uses', 'desembarcan de noche'], ['peces', 'patrones', 'uses', 'las redes vienen vacías'], ['toneladas', 'captura-s', 'reads', ''], ['inagotable', 'toneladas', 'reads', '']].map(([from, to, kind, label], i) => ({ id: 'e' + i, from, to, kind, ...(label ? { label } : {}) }))
};
async function attached() {
  const src = path.join(TMP, 'bahia.json'); fs.writeFileSync(src, JSON.stringify(BAY)); const url = page('bahia', src);
  for (const w of [1440, 820]) {
    scope = `aristas ${w}`; console.log(`· aristas de un grafo en filas a ${w} px`); const t = await open(url, w, 'mouse');
    const r = await t.inst(() => {
      const box = id => [...host.querySelectorAll('.gx-node')].find(e => e.dataset.id === id).querySelector('.gx-card').getBoundingClientRect(), loose = []; let n = 0;
      host.querySelectorAll('.gx-edge').forEach(e => {
        const v = S.vedges.find(x => x.id === e.dataset.id), l = e.querySelector('.gx-eline'), m = l.getScreenCTM(), at = k => { const p = l.getPointAtLength(k); return new DOMPoint(p.x, p.y).matrixTransform(m); };
        n++; [[v.from, at(0)], [v.to, at(l.getTotalLength())]].forEach(([id, p]) => { const b = box(id); if (Math.hypot(Math.max(b.left - p.x, 0, p.x - b.right), Math.max(b.top - p.y, 0, p.y - b.bottom)) > 24) loose.push(v.from + ' → ' + v.to); });
      });
      return { n, loose };
    });
    ok(r.n === BAY.edges.length, `se dibujan las ${BAY.edges.length} aristas (${r.n})`); ok(!r.loose.length, 'todas llegan a su pieza: ' + r.loose.join(', ')); await t.ctx.close();
  }
}
async function dark() {
  for (const w of [1440, 390]) { scope = `oscuro ${w}`; console.log(`· oscuro a ${w} px`); const t = await open(PAGES.datos, w, w < 720 ? 'touch' : 'mouse', { colorScheme: 'dark' }); await audit(t, 'al abrir'); await t.press('.gx-view-b'); await t.p.waitForTimeout(250); await audit(t, 'con el menú'); await t.closeMenu(); await t.press('.gx-legend-b'); await t.p.waitForTimeout(250); await audit(t, 'con la leyenda'); await t.press('.gx-lg-h .gx-x'); await t.press('.gx-tour [data-t="next"]'); await audit(t, 'en el recorrido'); await t.ctx.close();
    const l = await open(PAGES.libros, w, w < 720 ? 'touch' : 'mouse', { colorScheme: 'dark' }); await audit(l, 'lista de recorridos'); await l.press('.gx-tours [data-tour="1"]'); await l.p.waitForTimeout(450); await l.press('.gx-easy'); await audit(l, 'versión fácil'); await l.press('.gx-tour-q'); await audit(l, 'cambiar de recorrido'); await l.ctx.close(); }
}

const widths = opt('--width') ? [+opt('--width')] : [1440, 820, 390], hows = opt('--only') ? [opt('--only')] : ['mouse', 'keyboard', 'touch'];
const NAME = { mouse: 'ratón', keyboard: 'teclado', touch: 'dedo' }, OWN = { mouse: mouseOnly, keyboard: keyboardOnly, touch: touchOnly };
for (const w of widths) for (const how of hows) {
  scope = `${w} ${NAME[how]}`; console.log(`· ${w} px con ${NAME[how]}`);
  for (const [url, run] of [[PAGES.pr, controls], [PAGES.datos, effects], [PAGES.libros, tours], [PAGES.pr, OWN[how]]]) {
    const t = await open(url, w, how);
    try { await run(t); } catch (e) { ok(false, `${run.name}: ${e.message.split('\n').slice(0, 3).join(' ')} (${((e.stack || '').match(/verify-ui\.mjs:(\d+)/g) || []).slice(-2).join(' ')})`); if (SHOTS) await shot(t, 'fallo-' + run.name); }
    await t.ctx.close();
  }
}
if (!opt('--width') && !opt('--only')) { await container(); await attached(); await dark(); }
await browser.close(); fs.rmSync(TMP, { recursive: true, force: true });
console.log(fails.length ? `\n${fails.length} fallos de ${pass + fails.length}:\n${fails.map(f => '  ✗ ' + f).join('\n')}` : `\nSin fallos: ${pass} comprobaciones.`);
process.exit(fails.length ? 1 : 0);
