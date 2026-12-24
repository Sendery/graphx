/* Texto como lo mide y lo coloca Excalidraw. Las dos fuentes viajan dentro de Excalidraw, así que una pieza se ve igual en
   cualquier máquina: Nunito («Normal») y Cascadia para lo que GraphX escribe en monoespaciada. No tienen negrita.
   nunito.json guarda los anchos, en milésimas de em, medidos una vez con la fuente de Excalidraw. */
import fs from 'fs';

const widths = new Map();
for (const [w, chars] of Object.entries(JSON.parse(fs.readFileSync(new URL('./nunito.json', import.meta.url), 'utf8')))) for (const c of chars) widths.set(c, +w / 1000);

export const FONT = {
  sans: { id: 6, em: 1000, asc: 1011, desc: -353 },
  mono: { id: 3, em: 2048, asc: 1900, desc: -480, advance: .586 }
};
export function textWidth(text, size, { mono } = {}) {
  let w = 0;
  for (const c of String(text)) w += mono ? FONT.mono.advance : widths.get(c) ?? (c.codePointAt(0) > 0x2fff ? 1 : .6);
  return w * size;
}
/* distancia de la parte de arriba de una línea a su línea base (getVerticalOffset de Excalidraw) */
export function baseline(size, lineHeight, mono) {
  const f = mono ? FONT.mono : FONT.sans, asc = f.asc / f.em * size, desc = f.desc / f.em * size;
  return asc + (size * lineHeight - asc + desc) / 2;
}
