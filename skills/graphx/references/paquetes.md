# Packs: mapas de cualquier dominio

Un pack es el vocabulario de un dominio: qué tipos de pieza y de conexión hay, cómo se llaman, qué trazo llevan y qué reglas
cumple un buen mapa. El motor es el mismo para todos. Los campos y cómo ampliar un pack están en la referencia, §2.1.

| `pack` | Cuándo | Qué comprueba o añade |
|---|---|---|
| (ninguno) o `software` | arquitectura, dependencias, PRs | el radio de impacto, según cada conexión |
| `process` | quién hace qué y en qué orden | un solo `accountable` por paso |
| `systems` | por qué algo crece, se frena o va a golpes | bucles, trampas de Meadows y dónde intervenir |
| `business` | a quién sirve un negocio, con qué cuenta y qué mueve sus cifras | bucles de crecimiento y de bajas |
| `tree` | árbol de oportunidades, OKR, mapa de impacto | que cada solución lleve a un resultado |
| `concept` | mapas conceptuales y argumentos | que cada `relates` se lea como una frase |

Para un mapa que no es de software, elige un pack: sin él, todas las piezas acaban siendo `other`. Antes de escribir, lee
`packs/<nombre>.json`: `describe` dice qué cuenta como cada tipo, y `from` y `to`, hacia dónde apunta cada conexión. Lo que no
encaje lleva por `kind` una categoría (`actor unit resource activity artifact concept event state`). No inventes tipos sueltos:
si el dominio los pide, decláralos con `pack: { "extends": "…", "nodeKinds": { … } }`.

Ejemplos: `examples/packs/` (uno por pack) y `examples/systems/`.

## De un texto a un mapa

Cuando la fuente es una entrevista, un memo, un proceso escrito o un ensayo:

1. **Elige el pack** y di por qué en una línea. Si dudas entre dos y la persona no lo ha dicho, pregunta.
2. **Extrae** solo lo que la fuente afirma, cada pieza y cada conexión con su cita corta en
   `sources: [{ "quote": "…", "ref": "…" }]`. Sin cita, no entra. No partas una frase compuesta en varias piezas ni hagas una
   pieza de cada ejemplo de una lista, y no generalices: si dice «el alquiler», la pieza no es «costes».
3. **Normaliza**: junta los nombres distintos de una misma cosa, da a cada pieza un tipo del pack y etiqueta con las palabras de
   la fuente («Familias a menos de dos kilómetros», no «Clientes»). Donde la fuente deje dudas, pon `confidence` (de 0 a 1).
4. **Contrasta** cada conexión con su cita: ¿dice eso? Quita las que no. Después, una sola pasada buscando lo que falta.
5. **Encaja** en el presupuesto del pack (`budget.view`: las piezas visibles al abrir). Lo que sobra se pliega bajo un padre, no
   se borra. Los equipos van como `lanes`; las fases que nombre la fuente, como padres de sus pasos.
6. **Valida** con `node graphx-build.mjs <spec>.json --check`. Cada aviso empieza por `nodo <id>` o `arista <id>`: corrige esas
   piezas y repite hasta que no quede ninguno de los del pack.
7. **Revisa**: ¿contesta la pregunta de la persona? ¿Cada etiqueta nombra algo que se podría señalar?

Con cita obligatoria para todo: `pack: { "extends": "process", "requireSources": true }`.

## Sistemas y negocio

- El signo sale del tipo de conexión; `polarity` lo cambia. El retraso va en `delay` con el tiempo que dé la fuente.
- Nombra cada bucle que salga en `--check` con `loops: [{ "edges": [ids], "label", "goal" }]`. La etiqueta dice qué hace, sin el
  «R1» delante. `goal` solo cuando alguien persigue esa meta: dos metas distintas sobre la misma existencia son una trampa.
- Si la fuente dice que una meta persigue otra cosa de la que declara, `statedPurpose` y `observedPurpose`. La creencia de
  fondo es una pieza `paradigm`; una existencia que absorbe golpes lleva `buffer: true`.
- `--check` enumera posibles trampas y dónde intervenir. Son hallazgos, no errores: cuéntaselos a la persona como sospechas.

Con tiempos o costes por paso, ponlos como número en cada pieza (`"dias": 4`) y declara
`aggregates: [{ "field": "dias", "label": "Plazo", "unit": "días" }]`: suma el camino más largo.
