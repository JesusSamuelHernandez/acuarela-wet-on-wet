# Pinturas de «Dibújame algo»

Cada pintura es un guion en `src/paintings/`: la lista de pasos que daría una persona con la app (elegir paleta y color, ajustar el pincel, trazar, secar). El pintor (`performer.ts`) los ejecuta con el cursor, los botones y el pincel reales.

| Guion | Obra | Duración a 1× |
|---|---|---|
| `sol.ts` | Sol sobre el lago | 7 min |
| `otono.ts` | Árboles de otoño | 7 min |
| `cerezo.ts` | Cerezo en flor | 9 min |
| `erizo.ts` | Erizo con hoja de otoño | 7 min |
| `bici.ts` | Bicicleta en el muro naranja | 8 min |
| `gatos.ts` | Torre de gatos en el loto | 10 min |

## Añadir una pintura

1. Crear `src/paintings/<id>.ts` con `export function* pintar(p: Performer): Script`.
2. Guardar una miniatura 3:4 del resultado en `src/paintings/thumbs/<id>.jpg` (216×288).
3. Añadir una línea en `src/paintings/index.ts`.
4. `npm test` ensaya todos los guiones: colores que existan en la paleta, controles dentro de su rango y puntos dentro de la hoja.
5. Verla con `?pintar=<id>&v=20&ensayo`: sin paseos del cursor ni pausas (~40 s). El color se mezcla menos que a ritmo real, así que la revisión final va sin `&ensayo`.

## Instrucciones disponibles

Los puntos son fracciones de la hoja `[u, v]`, con `v` desde arriba. `yield` deja pasar un frame (1/60 s).

| Paso | Qué hace |
|---|---|
| `p.palette('otono')` | Cambia de paleta |
| `p.color('Rojo pirrol')`, `p.color('Agua')` | Elige un color de la paleta visible, o agua limpia |
| `p.brushOptions({ Grosor, Agua, Carga })` | Abre la tarjeta del pincel y mueve esos controles |
| `p.options('Pluma', { Grosor, Punta })`, `p.options('Enmascarar', { Grosor })` | Elige una herramienta con tarjeta y la ajusta. `Punta: true` = punta afinada |
| `p.dock('Gotero')` | Elige una herramienta sin tarjeta |
| `p.unmask()` | Pulsa «Retirar máscara» |
| `p.stroke(puntos, velocidad, pulso)` | Un trazo; la velocidad va en texels por frame (2-3 detalle, 4-5 manchas) |
| `p.burst(trazos, { hands, speed, rate })` | Cámara rápida: el cursor se desvanece y los trazos brotan en orden, varios a la vez. Para lo repetitivo (hojas, lóbulos, ramitas); ordenarlos por cercanía |
| `p.dab(punto, frames)` | Un toque o una gota |
| `p.dry()` | Pulsa «Secar ya» y espera |
| `p.wait(frames)` | Pausa |

## Ayudas para el trazado (`brushwork.ts`)

- `framing(izquierda, arriba, ancho)`: calca en píxeles de la referencia y la encaja entera en la hoja 3:4, sin deformarla. Lo que sobra es margen (`cerezo`, `erizo`) o se prolonga el fondo (`bici`). Devuelve `at` (punto), `shape` (figura) y `limb` (rama con el grosor en píxeles).
- `brushwork(p)`: rellenos (`rows`, `bumps`), bordes (`lobes` redondos, `fringe` deshojado), `blots`, `leaf` y `tuft` (racimo que se funde en húmedo).
- `smooth(puntos)`: redondea una figura o un recorrido. `nearby(trazos, desde)`: los ordena por cercanía.

## Lo aprendido al pasar una imagen a guion

- **Orden:** de claro a oscuro y de lejos a cerca, secando entre capas cuando el borde deba quedar nítido.
- **Manchas grandes:** pincel ancho (0,03-0,05), agua 0,012-0,03 y poca carga (0,002-0,006). Con poca agua se notan las pasadas.
- **Bruma:** mojar antes con agua la zona donde el color debe desvanecerse y pintar la cresta justo encima.
- **Mezclas:** poner el segundo color mientras el primero sigue mojado; el naranja del otoño es rojo sobre amarillo húmedo.
- **Detalle (hojas, pinos, ramas):** pincel fino (0,006-0,01) casi seco (agua 0,003-0,008) y carga alta.
- **Evitar:** manchas pequeñas y aguadas sobre pintura seca; dejan un cerco oscuro y parecen pegadas.
- **Blancos:** no hay pintura blanca. Se deja el papel sin pintar o se reserva con **Enmascarar** al principio (ver `otono.ts`); secar antes de `p.unmask()`.
- **Volumen (copas, nubes):** veladuras de borde lobulado, de claro a oscuro y secando entre ellas; en cada una, manchas más cargadas mientras sigue húmeda. Rellenar primero los salientes y enseguida el resto, o queda una costura.
- **Grosor variable:** con `Punta: true`, un tercer número en cada punto es la presión (0 a 1): troncos anchos en la base, hojas con barriga.
- **Ritmo:** primero a mano lo que da gusto ver y luego cámara rápida; el cursor no debe correr de un lado a otro.
- **Amarillo sobre rojo no funciona:** la pintura es transparente. Lo claro sobre un fondo oscuro (cuadro y hojas de `bici.ts`) se reserva con máscara y se pinta al final.
- **Rojo muy diluido se ve rosa:** para un naranja, primero un amarillo cargado. La sombra tostada diluida tira a oliva; para piel o madera clara va mejor la siena.
- **Dibujo de línea (gatos, erizo):** color primero, secar y contorno encima con punta afinada; para ojos, un toque con `Punta: false`.
