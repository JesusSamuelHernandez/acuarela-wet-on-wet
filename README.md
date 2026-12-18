# Acuarela wet-on-wet

Simulador de acuarela en el navegador (WebGL2 + TypeScript + Vite). El agua, el pigmento y el papel se simulan en la GPU: el color se abre dentro de lo mojado, deja borde oscuro al secarse, granula en los valles del papel y se mezcla como pigmento real (Kubelka-Munk espectral, 8 bandas).

## Qué se puede hacer

- **Color:** paletas propuestas (clásica, paisaje, marina, otoño, flores, tríada, monocromos) con pigmentos de acuarela (cada uno con su granulación y su poder de tinción) y cualquier color con el selector. Sin límite de colores mojados a la vez: cada punto de la hoja guarda su propia mezcla espectral.
- **Pincel** (B) con agua y carga de pigmento por separado, y modo **Tocar** (T) para dejar caer color en zonas mojadas.
- **Pluma fuente** (F) con tinta china: línea nítida en seco, se abre en lo mojado.
- **Gotero** (G): una gota cargada de agua (con el color elegido o limpia) que conserva su cúpula, empuja el agua y salpica gotitas; sobre papel seco su borde queda anclado.
- **Relleno** (R): toca una zona cerrada y se llena con un lavado.
- **Punta afinada** (en las tarjetas Pincel y Pluma): el trazo entra fino, se abre y remata en punta; con lápiz óptico responde a la presión.
- **Enmascarar** (E): pon líquido donde el papel deba quedar blanco, pinta encima, seca y retíralo (Q).
- **Mojar la hoja** (M), **secar ya** (S), **limpiar** (C) y **descargar PNG** (P), enmarcado en una tarjeta con título y fecha.
- La hoja abre mojada y no se seca sola: todo queda húmedo hasta «Secar ya» (S), salvo que se active «Secado natural».
- Controles de flujo del agua, secado natural y su velocidad, tipo, rugosidad y grano del papel.
- Cuanta más agua tiene la hoja, más lejos viaja el pigmento (mojar varias veces abre más las manchas).

## Interfaz

Una barra de iconos de vidrio a la izquierda: herramientas (pincel, pluma, gotero, relleno, enmascarar), secado, mojar la hoja, hoja nueva, descargar y ayuda. Los iconos con opciones despliegan una tarjeta junto a ellos (se cierra con otro clic, Escape o tocando la hoja). Los colores flotan en una bandeja siempre visible (a la derecha; abajo en el celular): agua limpia, la paleta elegida y cualquier color. Arriba a la izquierda se ve la herramienta activa y con qué pinta; arriba a la derecha, cuánta hoja está mojada y cuánta agua tiene (100% = una pasada de «Mojar la hoja», 200% = dos…). El papel y el flujo del agua quedan fijos (las teclas 1-3 aún cambian el papel).

**Dibújame algo** (la varita de la barra): la app pinta en vivo una obra del catálogo usando sus propios botones y pinceles, como en un video. Se puede pausar, acelerar o terminar y seguir pintando encima. También con `?pintar=sol` o `?pintar=otono` (va a 2× por defecto; `&v=1`, a ritmo real). Cómo añadir pinturas: [docs/pinturas.md](docs/pinturas.md).

## Física

- **Agua «película»** (por defecto): el agua de la pincelada se queda donde se puso, avanza con un frente nítido que sigue el grano del papel y se seca desde las orillas. Ver [docs/fisica/agua_pelicula.md](docs/fisica/agua_pelicula.md).
- **Agua «aguas someras»** (`?agua=someras`): el modelo anterior, un fluido con presión e inercia, documentado para reutilizarlo en [docs/fisica/agua_aguas_someras.md](docs/fisica/agua_aguas_someras.md). Su código congelado está en la etiqueta `fisica-aguas-someras-v1`.

## Desarrollo

Requiere Node.js 22.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # pruebas unitarias (color, estadísticas)
npm run build    # sitio estático en dist/
```

Cada push a `main` se publica en GitHub Pages con `.github/workflows/deploy.yml`.

Modos de depuración por URL: `?demo=palette|touch|ink|strokes|bloom|…`, `?test=colors`, `?test=pigment|edges|mask`, `?res=384`, `?o=param:valor`.

## Créditos

Algunas ideas de interacción (pincel que arrastra el agua, relleno con frente que avanza, mojar la hoja, presentación de la hoja sobre la mesa) se inspiran en [watercolor-playground](https://github.com/msurguy/watercolor-playground) de Maksim Surguy (MIT). La física, el color y el código de este proyecto son propios.
