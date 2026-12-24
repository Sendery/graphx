/* Compone la demo local con un selector de símbolos. El selector queda fuera del motor distribuido. */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dest = new URL('../arquitectura.html', import.meta.url);
execFileSync(process.execPath, ['graphx-build.mjs', 'examples/fx/arquitectura.json', '--out', fileURLToPath(dest), '--height', '446', '--strict', '--mode', 'bundle'], { cwd: root, stdio: 'inherit' });
const panel = fs.readFileSync(new URL('iconos.tpl.html', import.meta.url), 'utf8');
const views = ['arquitectura', 'red', 'acabados'].map(key => {
  const file = 'examples/fx/' + key + '.json';
  if (key !== 'arquitectura') execFileSync(process.execPath, ['graphx-build.mjs', file, '--check', '--strict'], {cwd:root, stdio:'inherit'});
  return JSON.parse(fs.readFileSync(root + file, 'utf8'));
});
/* los trazos de los emblemas, para que el selector de estilo funcione al cambiar de icono */
await import('../../graphx-shapes.js'); await import('../../graphx-icons.js');
const { shapes, iconLib } = globalThis.GraphX, names = Object.values(shapes.iconSets).flat();
views[0] = iconLib.embed(views[0], names);
const data = '<script type="application/json" id="views">' + JSON.stringify(views).replace(/</g, '\\u003c') + '</script>';
fs.writeFileSync(dest, fs.readFileSync(dest, 'utf8').replace('</body>', () => data + panel + '\n</body>'));
