# Recorridos

Un recorrido contesta **una pregunta de un lector concreto**, como un camino por el mapa. Un sistema no se entiende con
una sola pregunta, así que un mapa puede llevar varios: `tours` en la raíz, cada uno con su `title`, su `question` y
sus `steps`. El lector los elige por la pregunta y cambia de uno a otro sin salir. Con uno basta `tour`.

Lee esto antes de escribir un recorrido, o cuando la persona pida «explícame cómo funciona» sobre un mapa. Los campos
están en `docs/referencia.md` (§3.2) del repositorio, y un ejemplo completo, en `examples/biblioteca.json`.

## Qué recorridos hacen falta

Cuatro tipos cubren casi todo. No hacen falta los cuatro: hacen falta los que contestan preguntas que alguien hace.

| Tipo | Pregunta | Forma del camino |
|---|---|---|
| **Estructura** | ¿qué partes hay y cómo se ordenan? | de lo grande a lo pequeño: carriles, piezas, cómo se tocan |
| **Flujo** | ¿qué pasa cuando ocurre X, de principio a fin? | un caso concreto, en el orden en que pasa, siguiendo aristas |
| **Tema transversal** | ¿cómo funciona una idea que toca a todo? | la misma regla vista desde cada sitio que la usa |
| **Cambio** | ¿dónde toco para hacer X y qué más se mueve? | dónde va lo nuevo, quién lo lee, qué falla si falta |

El de estructura casi siempre va primero. Para los demás, pregunta a la persona qué le preguntan a ella sobre el
sistema, o mira de dónde viene el mapa (README, onboarding, incidentes).

## Cómo es un recorrido

- **`question`**: una frase, la que se hace el lector. Es lo que ve en la lista; `title` solo lo nombra y `summary` dice
  para quién es.
- **4–7 pasos.** Con menos, basta un párrafo; con más, hay otra pregunta que merece su propio recorrido.
- **`filter`**: el recorrido se ve dentro de un filtro de `filters`, el flujo entero y no solo la pieza del paso. Sin
  él se usa el más pequeño que cubra todo lo que señalan los pasos; `filter: false` enseña el mapa entero, que es lo
  que pide el de estructura. Lo que un paso no señala queda atenuado, y así se ve dónde encaja. Al salir vuelve la
  vista que había.
- **El último paso devuelve el mapa al lector**: qué probar ahora (un filtro, una pieza, otro recorrido).

## Cómo es un paso

- **`title`**: la conclusión, como afirmación. «Solo Préstamos cambia un ejemplar», no «El servicio de préstamos».
- **`body`**: tres frases como mucho. Qué se ve, por qué está hecho así y en qué fijarse. El porqué es lo que el mapa no
  dice solo. `body_html` si necesita formato.
- **`focus`** señala algo visible: piezas, aristas o mensajes. Lo que el mapa no puede enseñar va en un documento.
- **`depth`** si el paso necesita otro nivel; **`select`** si la ficha cuenta mejor el detalle.
- Un paso, una idea. Si el `body` dice «y además», parte el paso.

## Cómo escribir el texto

El lector mira el dibujo y lee la caja a la vez. La caja dice **qué mirar, qué significa y por qué importa**.

- **Empieza por lo que se ve**: «A la izquierda, quien pide y presta». Sin ancla, el lector busca mientras lee.
- **Una palabra por cosa.** Si el mapa dice «ejemplar», el texto también: un sinónimo parece otra pieza.
- **Define antes de usar.** La primera vez que sale un término del sistema, explícalo en media frase.
- **Primero el caso, luego la regla**: «cuando reservas un libro de otra sede» antes que «las reservas entran en cola».
- **Di si lo iluminado es una parte**: «de todos los que leen la ficha, estos dos». Antes de acercarte a una parte,
  enseña el todo en un paso.
- **El porqué, en la última frase**: qué problema evita o qué permite.
- **Frases cortas, voz activa.** «Préstamos publica el cambio», no «el cambio es publicado».
- **Sin cifras escritas a mano** ni nombres que el mapa no enseña.

## Versión fácil (ELI5)

Cada paso puede llevar `simple: { title, body }` (o `body_html`), y cada recorrido, `simple: { question }`. Con eso sale
el botón **Fácil** (*ELI5* en inglés) en la caja, y el navegador recuerda la elección. El texto normal puede ir tan hondo
como haga falta; el fácil es para quien no conoce el tema.

- **Una analogía, y que aguante.** Elige una imagen de todos los días (una panadería, un hotel, una oficina de correos)
  y úsala en todo el recorrido: cambiarla a mitad obliga a empezar de cero.
- **Qué es y para qué sirve, antes que cómo funciona**: «Es como coger número en la panadería».
- **Sin jerga.** Si una palabra técnica tiene que salir porque está en el dibujo, ponla entre comillas y tradúcela.
- **El mismo foco.** El paso señala lo mismo en las dos versiones; solo cambia cómo se cuenta.
- **Todos los pasos o ninguno.** `--check` avisa de los que faltan: ahí el lector caería en el texto técnico.
- **Prueba**: alguien de fuera lo lee en voz alta y lo entiende a la primera.

## La descripción del mapa

El `summary` de la raíz se lee antes que cualquier recorrido. Tres frases, en este orden:

1. **Qué es**, con una categoría que el lector ya conoce: «Una red de bibliotecas que se prestan libros entre sedes».
2. **Cómo lo hace**: la idea central.
3. **Qué hay en el mapa**: las partes que va a ver y cómo se relacionan.

## Errores típicos

- **El recorrido como índice**: un paso por carril que describe lo que ya se ve. Cuenta por qué, o sobra.
- **Afirmar lo que el mapa no enseña**: si el paso dice «X lee Y», esa arista tiene que estar en el foco.
- **Una pregunta para varios lectores**: quien usa el sistema y quien lo cambia preguntan cosas distintas. Son dos
  recorridos.
- **Recuentos en el texto** («tiene diez servicios»): se quedan viejos. Sácalos de los datos al generar el JSON.

## Cómo trabajarlo con la persona

1. **Primero, las preguntas.** Propón 3 o 4 con su tipo, y que elija o cambie.
2. **Después, el esquema**: de cada recorrido, solo los títulos y el foco. Es barato de cambiar y ya enseña si el camino
   tiene sentido.
3. **Luego, los `body`**, comprobando cada afirmación contra el mapa.
4. **Al final, `node graphx-build.mjs <fichero> --check`**: falla si un paso señala algo que ya no existe, y dice en qué
   recorrido.

En el terminal, `guide` con `tour: <id>` empieza uno de los recorridos del diagrama y `R` pasa al siguiente. Los pasos
que tú pones con `guide.steps` mandan sobre los del JSON.
