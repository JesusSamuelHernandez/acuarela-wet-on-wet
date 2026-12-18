# Active Context

**Fecha:** 2026-12-16

**Ahora:** Tarea 6 (color KM espectral) hecha. Siguiente: Tarea 7 (herramientas/UI; pluma, relleno, mojar hoja y descargar ya adelantados). Antes: Reintento de la Tarea 5 con Opus hecho: anillo, granulación diferenciada y bloom logrados; **filamentos (ref-4) siguen sin lograrse**. Siguiente: Tarea 6 (Kubelka-Munk espectral; sustituye el render PROVISIONAL Beer-Lambert de `PaperView`). Física de pintura → usar Opus.

## Tarea 5b (blueprint) — en curso
Orden acordado con el usuario: (1) canales cuadrados ✅, (2) secado lento/controlable + rugosidad ✅, (3) "mojar y tocar" ✅ (+3b bloom/pincel que empuja ✅) (video `legacy/ejmeplos/WhatsApp Video ...mp4`: círculos de agua limpia y luego tocar con pigmento), (4) hoja de tamaño fijo con fondo minimalista ✅, (5) control de Flujo (agua viva, idea de watercolor-playground) ✅. Después Tarea 6.

**Paso 1 hecho (canales cuadrados):**
- Causa: (a) el papel se define en celdas por lado del lienzo; el grano fino caía a escala de 1-2 texels y la física lo veía; (b) el umbral de avance dependía de la profundidad de UNA vecina → canales de una celda alineados con la rejilla.
- Papel: canal `b` = relieve FÍSICO (gaussiana σ=1.5 texels + contraste reescalado a la desviación de `h`, ganancia ≤4, lectura a CPU solo al generar). Toda la física usa `.b`; el render sigue usando `.r`.
- Frente isótropo con tensión superficial: la máscara de humedad ahora tiene g = profundidad media gaussiana; `openFace` usa como empuje esa media en la celda destino /0.43 (`tension` 1; 0 = criterio antiguo por cara). La punta de un dedo estrecho no avanza y las muescas se rellenan.
- Medido (`?test=edges`, 224): fracción de dedos de 1 texel 0.1-0.2 % (antes 1.8-3.7 %); capturas `wetinwet`/`wash` sin canales (con `?o=tension:0` reaparecen).
- Efectos secundarios: bordes bastante lisos (la rugosidad visible pasa al paso 2) y contraste de granulación más bajo (ultra 0.60 vs ftalo 0.31, sigue ~2×). Conservación exacta, anillo 1.25/1.6, estable.
- Escena nueva `wetinwet` (zona mojada + trazos encima).

**Paso 2 hecho (secado controlable + rugosidad):**
- `dryRate` (agua): multiplica evaporación, absorción y secado de `s`. 1 = calibración de las pruebas (charco: 2200 sub-pasos sin agua en superficie, 4400 papel seco); app 0.2 (~45 s / ~1.5 min a 240 sub-pasos/s). Las pruebas fuerzan dryRate 1 (`calibratedDrying`) salvo `?o=dryRate:x`.
- En half float la pasada de secado se aplaza hasta acumular la pérdida de un frame a dryRate 1 (si no, el redondeo la anula).
- `s` (agua absorbida) ahora se evapora sin agua en superficie (`eS` 0.25): antes el papel quedaba "húmedo" para siempre.
- "Secar ya" (`ShallowWater.dryNow()`, tecla S): dryRate 30 durante 120 frames; charco seco en ~100 sub-pasos.
- `Paper.roughness` (escala ambos relieves) y `Paper.grain` (tamaño de grano); `?rough=`, `?grain=`; deslizadores provisionales en la barra.
- Granulación: deriva y sedimentación usan mix(relieve físico, grano fino visible, `granFine` 0.5).
- Medido: bordes dab rough 1.03 (r=1) → 1.29 (r=2), dedos 1 texel ≤0.2 %; granulación ultra 0.64 (r=1) / 0.71 (r=2), ftalo 0.33, corr(d,h) −0.67. El 1.10 antiguo venía en parte de los canales cuadrados. Regresión 128: conservación 0, anillo 1.28/1.61, escena A borde/medio 1.64 (antes 0.35), bloom centro 0.76 (antes 0.60, más débil), estable.
- Notas para el paso 3: la escena `drop` sale casi invisible (el pigmento se diluye en el charco); el bloom se debilitó.

**Paso 3 hecho (mojar y tocar):**
- Causa de la escena `drop` invisible: el pigmento se inyectaba ∝ Δw del agua; sobre agua al tope (wcap) no entraba. Ahora `PIG_INJECT` añade masa `f·uMass` independiente del agua. `Watercolor.paint(…, water, pigment, load)` separa agua y carga; `inject(…, q, pig, conc)` sigue igual (load = q·conc) para escenas y pruebas.
- Pincel: `BrushSettings { radius, water, pigment, load }`, `BRUSH_PRESETS.paint` (0.03 / 0.009) y `.touch` (0.004 / 0.03). UI: deslizadores Agua y Carga, botón/tecla T "Tocar".
- Apertura (Marangoni) como velocidad PROPIA del pigmento en `PIG_ADV` (entre celdas mojadas): vMar = kSpread·(Γa−Γb)·grainMod·deep, Γ = min(Σg/w / gamSat, 1), deep = smoothstep(wmin, 0.02, w). Params: `kSpread` 0.12, `spreadGrain` 0.8, `gamSat` 0.5.
- Descartado: Marangoni como fuerza en el agua (sin efecto: en el modelo promediado la presión lo equilibra con una inclinación mínima) y difusión no lineal (topada por estabilidad D ≤ 0.05). También el umbral deep 0.01–0.06: los círculos prehumedecidos son películas de ~0.01–0.02 y lo anulaba.
- Medido (`only=touch`, 128, círculo r≈16): r90/r_mojado ultra 0.45 → 0.65–0.72, ftalo 0.86–0.91; sin apertura 0.45; pigmento fuera de lo mojado 0. Escena `touch` (3 círculos + toques) a 224: se abre y queda contenido.
- Regresión: conservación 0, anillo 1.37/1.71, granulación 0.65/0.32, escena A 1.40, estable, bordes igual.
- Coste: el **bloom desaparece** (centro 0.97 vs 0.76): la apertura arrastra el pigmento HACIA la gota de agua limpia. Pendiente: el bloom real lo empuja el agua de la gota fluyendo hacia papel húmedo-mate; habría que reducir la apertura hacia celdas mucho más profundas que la fuente o reforzar el flujo de la gota.

**Paso 3b hecho (bloom recuperado + pincel que empuja), inspirado en msurguy/watercolor-playground (MIT, modelo inkwash):**
- Referencia estudiada: su "física" es un fluido incompresible (stable fluids + vorticity confinement) con agua NO conservada (blend MAX, decaimiento exponencial), pigmento con flujo conservativo por caras + término `edge` (pigmento hacia el vecino más seco), granulación y oscurecimiento de borde solo en el render, color espectral de 7 coeficientes de absorbancia (Beer-Lambert). Lo que les da vida: el pincel inyecta su velocidad en el agua. Ideas pendientes de tomar: presentación hoja-sobre-mesa (`desk()` con sombra, papel iluminado, mojado más oscuro) para el paso 4; compresión espectral para la Tarea 6 (con KM, no Beer-Lambert).
- Bloom: la causa era que Γ salía de la concentración del pigmento, así que la apertura mezclaba indefinidamente (difusión fuerte) y llevaba el pigmento del lavado hacia la gota limpia. Ahora la **goma** es un campo propio en `G.a`: entra con el pigmento (misma masa), viaja con él (misma velocidad v0+vMar, difusión `diffGum` 0.02) y se agota con vida `gumLife` 300 sub-pasos (en SETTLE; sin agua → 0). Γ = min(goma/w / gamSat, 1). La apertura es cosa de pintura fresca.
- Descartados (medidos): frenar la apertura hacia agua más profunda (`spreadDeep`: bloom 0.91–0.87) y deriva capilar tipo inkwash `edge` (`kWick`: bloom 0.92–0.98 y peor tocar).
- Barrido gumLife: 150 → bloom 0.80 / ultra 0.54; 300 → 0.79 / 0.57–0.62; 800 → 0.85 / 0.60. Sin apertura el techo es 0.75.
- Pincel que empuja: `INJECT_FRAG` mezcla la velocidad del agua ya presente hacia la del pincel (`uDrag`, texel/sub-paso) con peso `kDrag`·perfil; tope `dragMax`·umax. Params agua `kDrag` 0.5, `dragMax` 1. `Watercolor.paint(…, drag)`, `WaterBrush` calcula la velocidad por segmento. Prueba `only=drag`: desplazamiento de la mancha (en radios) 0.32 sin arrastre → ~0.9 (kDrag 0.5) → 1.02 (0.6), estirada 1.18, fuera de lo mojado 0.
- Regresión: conservación 0, anillo 1.33/1.63, granulación 0.60/0.33, **bloom centro 0.79**, escena A 1.53, estable (maxU 0.021), bordes 224 iguales (dab 1.056, strokes 4.195, wash 1.658), tocar ultra 0.57–0.62 / ftalo 0.86, fuera 0.

**Paso 4 hecho (hoja sobre la mesa):**
- `index.html`: `<aside id="panel">` + `<main id="desk"><canvas id="canvas">`. El lienzo ES la hoja (3:4 vertical, `SHEET_ASPECT`), centrada con margen ≥40 px; `fitSheet` ajusta tamaño CSS y búfer (×devicePixelRatio, tope 2) al redimensionar. La mesa (viñeta suave) y la sombra (contacto + amplia hacia abajo) son CSS en `style.css`, no shader.
- Rejilla física fija e independiente de la ventana: alto = `res` (512 por defecto → 384×512), ancho = 3/4. OJO: las pruebas pasan de una rejilla apaisada (128×100 con ventana 900×700) a 96×128; las referencias cambian (ver abajo).
- Panel lateral con secciones (Papel, Color, Pincel, Agua, Secado, Textura del papel), botones `.on`, muestras de color redondas; en pantallas <700 px el panel baja.
- Escena `touch`: círculos en fila a lo largo del lado largo (antes se solapaban en vertical).
- Nuevas referencias (128 → 96×128): conservación 0, anillo 1.76/1.78, granulación 0.76/0.40, bloom centro 0.73, escena A borde/medio 1.10 (geometría distinta), tocar ultra 0.50 / ftalo 0.61 (el círculo mide ahora 23 texels; la apertura absoluta es parecida), fuera 0. Bordes (168×224): dab 1.04, dab_r2 1.84, strokes 3.58, wash 1.54, dedos ≤0.5 %.
- Estabilidad: a los 1000 sub-pasos ya no queda agua en la prueba 3:4 (maxU 0); se añadió una medición a los 200 sub-pasos.

**Paso 5 hecho (control de Flujo, idea de watercolor-playground):**
- `WaterParams.flow` [0,1] (0 = física calibrada; las pruebas lo fuerzan a 0 en `calibratedDrying` salvo `?o=flow:x`; la app arranca en `APP_FLOW` 0.6, deslizador "Flujo" en la sección Agua). `flowScaled(p)`: mu0·0.1^f (la velocidad dura ~1 s), kDrag·(1+f) (tope 1) y `stir` = f·0.25·umax (el pincel quieto remueve el agua en una dirección al azar cada frame, en `WaterBrush.flush`).
- Descartado (medido): subir `vort` (×1.6 ya llena el agua de brillos granulados: el confinamiento actúa a escala de celda; pendiente un confinamiento sobre rotacional suavizado si se quieren remolinos grandes) y bajar mu1 (bloom 0.94, anillo 1.56).
- Medido (96×128): flow 0 / 0.6 / 1 → anillo ultra 1.76/1.69/1.75, bloom 0.73/0.83/0.86, arrastre (radios) 0.15/0.42/0.65, conservación 0, sin NaN, maxU ≤0.224 (<umax 0.24), tocar ultra 0.50/0.57/0.57, fuera 0.

**Tanda de herramientas (2026-12-16, pedidos del usuario):**
- Remolinos grandes: probado confinamiento sobre el rotacional suavizado (σ 3, en el canal b de la máscara) → con poca fuerza no se ve, con más forma un panal regular de manchas (y ≥2 franjas diagonales y fugas). Revertido. Conclusión: los remolinos de la referencia vienen de su fluido incompresible (proyección de presión, conserva el giro); en aguas someras el giro se va en ondas de altura. Si se retoma: forzado a gran escala (pincel) o una capa de velocidad incompresible aparte.
- "Mojar la hoja" (`Watercolor.wetAll`, botón/tecla M): +0.02 de agua uniforme (cápsula de radio enorme).
- Descargar PNG (botón/tecla P): redibuja a 2× la rejilla (`EXPORT_SCALE`) sin brillo ni oscurecido de humedad, `toBlob`, restaura el tamaño. Sin probar con clic real (headless no descarga).
- Pluma fuente (herramienta F): `Watercolor.ink` = segundo `PigmentField` con `INK` (negro, densidad 0.05, tinción 1, goma) en su canal r; `pen()` inyecta tinta SIN agua: en seco se fija en el mismo frame (línea nítida), en mojado queda en suspensión y se abre. Solo se simula si se usó (`inkUsed`). Render: `uIG/uID/uInkAbs` en PaperView. Radio 0.003·alto, 0.05 de tinta por inyección. En lo mojado se ve como gris difuso, todavía sin plumas marcadas.
- Relleno (herramienta R, `tools/fill.ts`): al tocar lee pigmento y tinta (CPU), zona = celdas conectadas con masa < masa del punto + 0.3·fuerza completa (la tinta pesa ×2), distancia geodésica (Dijkstra 1/√2, sin colarse en diagonal entre paredes; OJO: `best` en Float64, en Float32 se perdían las diagonales), textura R32F; cada frame el frente avanza 3 texels con rampa de 6 (`FILL_WATER_FRAG`, `PIG_FILL_FRAG`): cada celda recibe una vez el agua del pincel y 4× su carga. Prueba: `?demo=ink&fillat=0.5,0.3`.
- Teclas: B pincel, F pluma, R relleno, M mojar la hoja, P descargar.

**Tarea 6 hecha (color Kubelka-Munk espectral):**
- `src/color/km.ts`: 8 bandas 400-700 nm; CMF CIE 1931 (ajuste analítico de Wyman-Sloan-Shirley) integradas por banda → `BAND_TO_RGB` (3×8, blanco equilibrado: R≡1 → (1,1,1)); `kmLayer(KX, SX, Rg)` (capa finita; sin dispersión = filtro e^(−2KX)); `reflectance`/`pixelSrgb` = referencia CPU. `PAPER_R` blanco cálido (sRGB ≈ 0.970/0.959/0.910).
- Pigmentos (`color/pigments.ts`): `reflect` (aspecto a fuerza completa sobre el papel, 8 bandas) + `scatter`; `spectralOf` despeja K como filtro (K = −ln(T/Rp)/2), S constante. Ultramarino (azul violáceo, S 0.05), ftalo (azul verdoso, S 0.02), siena (tierra, S 0.12), tinta (plana 0.03, S 0.05). `swatchSrgb` para el panel. Se quitó `rgb`.
- Render (`PaperView`): veladuras = capa fijada (D + tinta D) sobre el papel, encima la húmeda (G + tinta G); K/S/papel/matriz como uniforms (`uK[8]`, `uS[8]`, `uPaperR[2]`, `uM[6]`); el relieve y la humedad se aplican después sobre el sRGB (como antes).
- Pruebas `km.test.ts` (7): blanco, papel cálido, límites de la capa, oscurecimiento monótono y tono, ultramarino+siena ≈ gris neutro y más oscuro, veladura más oscura que cada capa, tinta casi negra neutra. Vitest 10/10.
- Pendientes vistos en capturas: (a) la tinta en lo mojado se diluye a un gris muy pálido (la tinta china real queda oscura con plumas: bajar difusión/apertura de la tinta o darle más carga); (b) franjas de 1 texel paralelas a paredes rectas alineadas con la rejilla en lavados que se secan contra ellas (relleno dentro de un cuadrado de tinta), también con flow 0: frente de secado anclado celda a celda.

## Estado de la simulación
- `src/sim/`: `shallowWater.ts` (agua; `step(n, hooks)`), `pigments.ts` + `pigmentShaders.ts` (`PigmentField`), `watercolor.ts` (facade), `params.ts`, `shaders.ts`, `stats.ts`. Escenas reproducibles en `src/dev/scenes.ts` (`strokes`, `wash`=A, `bloom`, `bloomBase`, `drop`=B); `?demo=<nombre>` las pinta y las pruebas miden las mismas.
- Agua: línea de contacto anclada (`CONTACT_GLSL.openFace`: invadir papel seco exige profundidad > `wadv`·(0.5+h), menos sobre papel húmedo); máscara de humedad gaussiana separable (`maskSigma`); flujo capilar al borde (`kcap`); agua de densidad variable (`kDense`, Ripa); vorticity confinement (`vort`).
- Pigmento: G/D en **float32** si la GPU lo permite (`pigmentFormat`, main.ts lo elige por `caps.floatRenderable`). Con half float la deriva llegaba a +3.5 % (el asentamiento por frame ~1e-5 es del orden del ulp). Ahora deriva 0.
- Fijación ∝ **concentración** (tasa fraccional ∝ 1/w): en agua profunda el pigmento sigue en suspensión y viaja al borde; en capa fina se fija. `kS` = sedimentación (densos, (1-h)²), `kStain` = adsorción de tintantes (uniforme). `kGran` = deriva del denso hacia valles. `kDark` = 0 (artificial, no conserva).
- Render provisional Beer-Lambert (Tarea 6 lo reemplaza).

## Parámetros actuales (cambiados en el reintento)
Agua: `wadv` 0.3, `kcap` 0.5, `maskSigma` 3, `kDense` 0.3, `vort` 0.2, `e0` 2e-5 (el charco anclado ocupa menos área → secaba el doble de lento). Pigmento: `kS` 1e-5, `kStain` 3e-5, `kGran` 0.12, `kDark` 0.
- Probado y descartado: `kcap` 3 + `wadv` 0.5 (mejores métricas, pero velocidades pegadas a `umax`, circulación perpetua, el pigmento de la escena drop acababa todo en el borde; trazos "de rotulador"). `kcap` 1 + `wadv` 0.2 + `kGran` 0.4: dedos ramificados pixelados y puntos negros.

## Mediciones finales (headless, 128, Cold-press, `?test=pigment`)
- Conservación de pigmento: deriva 0 (float32); seca del todo a ~2400 sub-pasos.
- Anillo (perfil radial, borde / interior sin el anillo 0): ultra 1.19, ftalo 1.46; control sin anclaje 1.04 (se extiende plano). A 224 se ve borde más oscuro en lavado y trazos.
- Granulación (contraste fino d/media local 7×7): ultra 1.10, ftalo 0.49, ultra sin deriva 0.72 → el denso granula ~2× más.
- Bloom (gota de agua a los 900 sub-pasos): centro 0.60 del control, anillo exterior 1.09 (débil, sin "coliflor").
- Filamentos: circularidad 0.092 vs 0.095 sin densidad/vorticidad → **sin efecto**. En la captura las gotas quedan como manchas suaves.
- Escena A a 128: borde/medio 0.35 (no hay borde duro medible a esta resolución), hueco blanco casi limpio (0.0017).
- Estabilidad: 200 toques de pigmento, sin NaN, maxU 0.04. Agua (`?test`): ráfaga maxU 0.12 sin NaN, deriva float32 −1.4e-5, circularidad 0.28 vs 0.62 con α=0.

## Pendientes / ideas

- **Pedidos del usuario (2026-12-16), inspirados en https://github.com/msurguy/watercolor-playground (MIT; demo https://msurguy.github.io/watercolor-playground/):**
  - "Mojar toda la hoja": botón que moja la hoja entera con agua limpia.
  - Pluma fuente para detalles: línea fina de tinta que, al tocar agua, se comporta como tinta china (se abre en plumas dentro de lo mojado, muy tintante: se fija y no se levanta).
  - Relleno (fill): tocar una zona cerrada y que un lavado la llene avanzando desde el punto, y se seque como uno pintado a mano.
  - Más colores en la paleta. Límite actual: 3 pigmentos simultáneos (G.rgb; G.a es la goma). Opciones: más texturas de pigmento (coste) o pasar a coeficientes espectrales por celda (colores ilimitados, pero las propiedades físicas por pigmento pasan a ser promedios por celda).
  - Guardar el enlace del repositorio en la bóveda de Obsidian: pendiente porque el MCP de obsidian no conectaba (ECONNREFUSED).
- Filamentos: forzado con ruido rizado al inyectar o gotero con impulso (Tarea 7); el término de densidad solo no basta.
- Pequeños "muñones" pixelados en los bordes (dedos de 1-2 texels por los valles).
- Bloom tipo coliflor: probablemente necesita que el frente del agua nueva empuje el pigmento suspendido (más `kL` en zonas húmedas).
- Calibración Tarea 8: grano "palomita", brillo "gel", velocidad por resolución.

## Cómo verificar en headless (Windows)
- `npm run build` y `npm run preview` (4173); detenerlo al terminar; NO matar Chrome del usuario.
- `?test=pigment&res=128&paper=cold[&only=conservation,ring,bloom,filaments,sceneA,stability,dryseq][&o=param:valor]`. `dryseq` = perfiles radiales de w/g/velocidad durante el secado (diagnóstico).
- Capturas: `?demo=wash|bloom|drop|strokes&res=224&paper=cold&warm=3200`.
- Scripts en el scratchpad: `headless.ps1`, `pt.ps1`, `summ.ps1` (resumen legible).

**Notas:** preferir PowerShell a Bash. No es repositorio git. El canvas no se redimensiona con la ventana.

**Bloqueadores:** ninguno.

## Franjas de secado, tinta y publicación (2026-12-16)
- **Franjas paralelas a paredes rectas:** venían del bono de evaporación binario del perímetro (e1), que hacía retroceder el borde celda a celda. DRY_FRAG ahora usa un término de borde continuo desde la máscara suavizada (`clamp(2(1-m))`) con jitter del grano del papel. Las franjas desaparecen; queda una línea de marea irregular.
- **Regresión tras ese cambio (malla 3:4, res 128):** conservación 0, sin NaN (maxU 0.13). Anillo ultra **2.92** (antes 1.76) y ftalo 2.69: el borde oscuro se reforzó. **Bloom 0.90** (antes 0.73): se debilitó; hay que recuperarlo. Escena A edge/mid 0.98 (antes 1.10). Tocar: ultra r90 0.39, ftalo 0.46, fuera 0.
- **Tinta:** INK_PARAMS (kStain 4e-4, kSpread 0.1, gumLife 80) y difusión 0.006. Falta la verificación visual.
- **Publicación:** repo público https://github.com/JesusSamuelHernandez/acuarela-wet-on-wet (cuenta personal; autor local je34.41@gmail.com). Cada push a main despliega a https://jesussamuelhernandez.github.io/acuarela-wet-on-wet/ (Pages vía Actions). Primer despliegue verificado el 2026-12-17.

## Tarea 7a: paleta y cualquier color (2026-12-17)
- Estudio de watercolor-playground: guarda en cada texel la absorbancia espectral (7 coeficientes) en vez de un id de pigmento, así que cualquier color hex cabe (sRGB → espectro con los primarios de spectral.js). Contra: todos los colores comparten la misma física.
- Nuestra solución híbrida: se mantienen 3 canales con física propia (godetes). `Watercolor.useColor(def)` busca, en este orden, el mismo id, un canal vacío o un canal seco (G ≈ 0); si el canal tenía pigmento fijado, `BakedLayer` lo hornea en K (8 bandas) y S y el canal se vacía. Si los 3 canales están mojados, devuelve -1 y la UI pide esperar o secar (S). Lo horneado ya no se levanta.
- Render: la capa seca suma D + horneado (K y S lineales en la masa). La prueba `?test=colors` da una diferencia relativa de K/S de 7e-8 al hornear, bloqueo con los 3 mojados y reutilización del mismo canal.
- `pigmentFromColor(hex, rasgos)`: primarios de spectral.js promediados a 8 bandas, más Newton con la pseudoinversa de BAND_TO_RGB para que la muestra coincida con el hex. `PALETTE` tiene 13 pigmentos con su comportamiento; `PIGMENTS` (los 3 iniciales) no cambia para escenas y pruebas.
- UI: Agua (4), 3 godetes (5-7), paleta de 13 y "cualquier color" (input color). Escena `?demo=palette`.
- Pendiente de la Tarea 7: pincel fino por velocidad, gotero y salpicadura, pausa del secado y modo demo.

## Agua «película» (2026-12-17)
- El usuario reportó dos problemas: filas de puntos y líneas rectas al secar los bordes, y agua que se comporta «como en una alberca».
- La física de aguas someras se guardó en tres sitios: la etiqueta `fisica-aguas-someras-v1` (en GitHub), `docs/fisica/agua_aguas_someras.md` (para otros proyectos) y la app con `?agua=someras`.
- Nuevo `FilmWater` (por defecto), basado en watercolor-playground. Interfaz común `WaterSim` en `src/sim/water.ts`.
  - **Agua:** w sin presión; avanza por difusión no lineal (D ∝ w², frente nítido), más por los valles; secado exponencial (fTau) más pérdida lineal.
  - **Velocidad:** solo del pincel y de la densidad del pigmento; proyección incompresible (Jacobi ×20), vorticity confinement, amortiguada y confinada a lo mojado.
  - **Pigmento (uFilm = 1):** caras con movilidad suave mob(w) = smoothstep(wmin, fWmob, w); línea de marea `fTide·Δw` hacia lo más seco; borde de asentamiento por la máscara. Granulación a la mitad (`FILM_PIGMENT_PARAMS`).
- Capturas: sin franjas ni puntos en el relleno con bordes rectos; trazos con borde nítido y algo de marea. Con fTide 4 casi todo el pigmento iba al borde; 1.2 queda equilibrado.
- Pendiente: recalibrar las métricas de `?test=pigment` (anillo, bloom, tocar) para el modelo de película; son de aguas someras.

## Configuración de arranque (2026-12-17)
- La app abre con la hoja mojada (`wetAll` si no hay `?demo`), dryRate 0.01 (el mínimo del deslizador, antes 0.05), rugosidad 0.3 (mínimo) y grano 2.5 (máximo). `?rough=`, `?grain=` y `?o=dryRate:` lo cambian.
- Medido con `?test=wetall` en el modelo de película, a dryRate 1, en sub-pasos hasta perder el brillo / fijarse el pigmento / no quedar agua: ×1 = 240/380/540; ×2 = 520/680/840; ×3 = 720/880/1040; ×5 = 980/1140/1300; ×13 (tope wcap) = 1500/1640/1800. El tiempo escala con 1/dryRate; a 0.05 y 240 sub-pasos/s, ×1 seca en ~45 s.

## Paletas, gotero y cursores (2026-12-17)
- `src/color/palettes.ts`: 8 paletas propuestas (Clásica, Paisaje, Marina, Otoño, Flores, Tríada, Monocromo sepia e índigo) con 10 pigmentos extra; los pigmentos compartidos son el mismo objeto (mismo id → mismo godete). Se eligen con un selector en el panel y el botón «cualquier color» se conserva.
- Gotero (G, `ToolKind 'drop'`): `Watercolor.drop` inyecta una gota (radio 1.3× el pincel, agua 0.15, carga ×6) con empuje radial (`uRadial` en INJECT_FRAG, 0.6·umax) y 3-8 gotitas de salpicadura. Escena `?demo=drops`.
- Cursores SVG por herramienta (`src/ui/cursors.ts`): pincel con gota (agua) o punto del color cargado, plumín, gotero con el color y bote; se actualizan al cambiar de herramienta o de color.
- Siguiente: el camino 2 (color espectral por punto, colores ilimitados) en la rama `color-espectral`.

## Camino 2: color espectral por texel (rama `color-espectral`, 2026-12-17)
- Sin límite de colores húmedos: cada texel guarda cantidades ponderadas por masa (mezcla aditiva).
  G (MRT 4 texturas): Q0 = K bandas 0-3 ·m/FULL, Q1 = K 4-7, Q2 = (m, S·m/FULL, ρ·m, σ·m), Q3 = goma. D: Q0-Q2.
- Comportamiento por promedio de masa (ρ̄ = ρm/m, σ̄ = σm/m); difusión única `diff` 0.022. La tinta sigue con su `PigmentField`.
- `Watercolor.colors` es un registro sin tope; `useColor` nunca falla. UI: «recientes» (3 últimos, teclas 5-7) en vez de godetes.
- Código: `src/sim/spectralShaders.ts`, `src/sim/spectralPigments.ts`, `TargetSet`/`PingPongSet` en `gl/framebuffer.ts`.
- `?test=colors` (reescrito): 8 colores húmedos, masa conservada (1.5e-9), densidad por mancha exacta, mezcla 0.525 (entre 0.2 y 0.85).
- Vista previa: https://jesussamuelhernandez.github.io/acuarela-wet-on-wet/color-espectral/ — si gusta, fusionar en main.
- Ajustes tras la primera revisión (2026-12-17):
  - UI de color: solo «4 · Agua» y «5 · color actual» (el último elegido); la paleta sigue visible.
  - Secado: `dryRate = 0` por defecto (botón «Secado natural: no/sí»; el deslizador guarda la velocidad). «Secar ya» usa DRY_BOOST igual; `wetAll` cancela un secado en curso.
  - Agua película: línea de contacto anclada (`fPin` 0.08: una cara mojada↔seca solo se abre si el lado mojado supera fPin) y cúpula de gota que no se nivela ni se advecta por encima de fPin..1.8·fPin. La marea de pigmento al borde solo actúa en agua < 0.04-0.08 (al evaporarse).
  - Gotero: DROP_WATER 0.4 con tope propio (inject acepta `cap`); salpicadura ≤ wcap.
  - Render del agua: sin la normal del papel en el brillo (daba aspecto de aceite); en gotas (> wcap, vecindad de 8 muestras a 5 texels) lente que aumenta el papel, brillo puntual (pow 600), franja de borde oscura, cáustica leve y sombra sobre el papel del lado opuesto a la luz.
- Agua y expansión (2026-12-17): la cúpula congelada/no advectada solo por encima de wcap (gotas); antes se activaba con fPin y 4 «Mojar» congelaban la hoja. Difusión de pigmento y goma ×(1 + diffDepth·k), k = clamp((dmin−0.02)/0.1), diffDepth 1.5, tope 0.05/0.04 por cara. `?test=spread` (radio rms tras 2400 sub-pasos): ×1 10.8, ×3 17.6, ×6 21.4 (antes 10.8 / 14.7 / 15.3).
- Interfaz de iconos de vidrio (2026-12-17): `src/ui/icons.ts` (glassIcon: forma con degradado + vidrio teñido con el fondo difuminado + símbolo blanco + resplandor), `src/ui/dock.ts` (barra y tarjetas; una abierta a la vez), `src/ui/wetBadge.ts` + `src/sim/wetness.ts` (resumen 16×16 en GPU leído cada 20 frames). `?pop=<etiqueta>` abre una tarjeta al arrancar (capturas). Tamaño de icono `--btn` = clamp por altura de ventana.

## Interfaz v2 (2026-12-17, rama color-espectral)
- Color sale del dock: bandeja flotante `.tray` dentro de #desk (vertical a la derecha; horizontal abajo en ≤700px). `fitSheet` reserva su hueco.
- Sin iconos de Papel ni Agua/Flujo (flujo fijo APP_FLOW; teclas 1-3 siguen cambiando papel).
- `ToolBadge` (src/ui/toolBadge.ts): herramienta activa + color/agua/tinta + «tocar», arriba a la izquierda.
- WetnessMeter mide `amount` (canal alfa) = agua media en unidades de WET_ALL_DEPTH (0.02), tope 8 por muestra; WetBadge muestra 100%/200%/… con pulso al subir. Verificado: ?mojar=2 → 200% estable tras 600 sub-pasos.
- `?mojar=N`: N pasadas de Mojar al arrancar.

## Cursores de vidrio (2026-12-18)
- `src/ui/cursors.ts` reescrito: cursores SVG 44×44 con el estilo de los iconos (degradado de la herramienta, brillo, borde blanco, resplandor). El contenido (agua/color/tinta) tiñe la punta. Punto activo en la punta (4,40; cubo 5,41). `toolCursorSvg` para muestras.
- Relleno con la figura del cubo de Paint (rombo con asa, derrame a la derecha) en cursor e icono; el punto activo del cursor de relleno es la gota, abajo a la derecha (37,41).

## Pintura en vivo ?pintar (2026-12-18)
- `src/paintings/performer.ts` (cursor, clics reales, deslizadores, trazos con WaterBrush.press/drag/release) y `src/paintings/sol.ts` (guion del sol sobre el lago, generador: 1 yield = 1 frame). ~21 900 frames = 6.1 min. `?pintar=<id>&v=N` (N = velocidad); espacio pausa; Escape corta.
- Nuevo deslizador Grosor en la tarjeta Pincel (0.004-0.1 del alto). Faltan teclas [ ] y circulo en el cursor.
- Pruebas rapidas: Chrome headless con `--use-angle=d3d11` usa la GPU real (~20x mas rapido que swiftshader).
- Segunda pintura: `src/paintings/otono.ts`, `?pintar=otono`; velocidad con `&v=N`. Tecnica: copa mojado sobre mojado + hojas con pincel casi seco (los racimos aguados en seco dejan cerco y parecen flores).
- Rama `dibujame-algo`: menu «Dibújame algo» (varita) con catalogo `src/paintings/index.ts`, azar, y barra Pausa / velocidad / Terminar. Al terminar se restauran pincel, herramienta y color. Guia en docs/pinturas.md.
- Pendiente: teclas [ ] y circulo de grosor.

## Máscara y marco de descarga (2026-12-18, rama dibujame-algo)
- Herramienta `mask` (E; retirar Q): `src/sim/gumMask.ts` (textura R8, trazos con blend MAX) y `gumShaders.ts` (GUM_GLSL, `uGumOn` 0 por defecto = sin coste). Todas las inyecciones van × (1 − goma) y F_WATER deja w = 0 donde goma > 0.5 (vecina enmascarada = pared sin flujo); sin agua la movilidad es 0 y el pigmento no entra. El relleno la trata como pared. `Watercolor.clear` la borra. El modelo `?agua=someras` solo respeta la máscara al inyectar pigmento.
- `?test=mask`: bajo la máscara agua, pigmento y tinta = 0 exacto (pincel, gotero, pluma, relleno, mojar); deriva de masa fuera 3e-7.
- Si se retira con la hoja mojada, el agua puede invadir el blanco (como en la realidad): la tarjeta pide secar antes.
- Descarga: `src/render/frame.ts` (tarjeta de la galería a 848×1240, PNG transparente fuera). Tarjeta «Descargar» con título (por defecto «Mi acuarela»; «Dibújame algo» pone el nombre de la pintura; Hoja nueva lo vacía) y fecha.
- Posible siguiente paso: usar la máscara en `otono.ts` para los blancos entre hojas; quitar solo un trozo de máscara.

## Punta afinada (2026-12-18, rama punta-afinada)
- `src/tools/tip.ts` (`TaperedTip`, con pruebas): entra a 0.12 del grosor, se abre en 5 radios, adelgaza con la velocidad, engorda quieta y remata en punta al soltar (la cola sobresale un poco del punto donde se suelta). Presion solo con `pointerType === 'pen'` (no probada con un lapiz real); `press/drag` aceptan presion (utiles para los guiones).
- Inyecciones: `uRb` (radio en b, capsula conica) y `uCont` 0..1 (descuenta el disco en a ya cubierto). Pluma cont = 1 (linea pareja, sin cuentas); pincel afinado cont = 1.5*paso/radio en [0.3, 1]: 1 deja escamas con pasos cortos y 0 deja cuentas con pasos largos. El pincel redondo no cambia (cont 0).
- Ajustes `taper` (pincel, apagado por defecto) y `penTaper` (pluma, encendido). Pluma con tarjeta propia (Grosor 0.0015-0.015, por defecto 0.005). `perform` fija punta redonda, penRadius 0.003 y penLoad 0.036 para las pinturas guardadas.
- Plan acordado: 1) punta afinada, 2) camara rapida (el cursor se desvanece y las hojas brotan por zonas vecinas), 3) rehacer otono con mas capas y mascara (7-8 min), 4) lo mismo con el sol.

## Camara rapida y arbol nuevo (2026-12-18, rama punta-afinada)
- `Performer.burst(trazos, {hands, speed, rate})`: oculta el cursor (clase `away`) y pinta varios trazos por frame SIN mas pasos de simulacion (la GPU integrada no da mas de ~2.7x tiempo real). Medido a 1x: misma fluidez que el ritmo normal (~17 ms por frame).
- `options(herramienta, valores)`, `unmask()`, puntos con presion `[u, v, p]`, modo `&ensayo` (quick).
- `otono.ts` rehecho: mascara de 78 motas, 5 veladuras lobuladas, hojas, arbustos, troncos y ramas con presion, figura, reflejos y hojas caidas. 25 132 frames = 7.0 min. Comparado con la referencia del usuario (no se versiona).
- Con presion, el remate de la punta es corto (1.2 radios): si no, las hojas parecian renacuajos.
- Siguiente del plan: aplicar lo mismo a `sol.ts`.

## Sol rehecho y cuatro pinturas nuevas (2026-12-18, rama punta-afinada)
- `src/paintings/brushwork.ts`: tecnicas comunes + `framing` (calcar en pixeles y encajar imagenes de otra proporcion), `limb`, `smooth`, `tuft`, `fringe`.
- `sol.ts` rehecho (7.5 min). Nuevos: `cerezo.ts` (33 063 frames = 9.2 min), `erizo.ts` (7.4), `bici.ts` (7.6) y `gatos.ts` (10.3; agrupa por color para no repetir botones y secados). Referencias en `legacy/imagenes a dibujar/` (ignoradas por git). La marca de agua de la referencia del cerezo no se reproduce.
- `Performer.burst`: los trazos que brotan enteros se entregan de 16 en 16 tramos (antes `WaterBrush.flush` descartaba puntos y las curvas largas salian poligonales).
- El guion se revisa con `&ensayo` y al final a ritmo real: el color cambia algo entre ambos.
- Pendiente: publicar (la rama solo esta en local).
- La tarjeta «Dibújame algo» se desplaza por dentro (`.gallery` con alto máximo): con seis pinturas se salía de la ventana.

## Velocidad por defecto (2026-12-18, rama velocidad-2x)
- «Dibújame algo» empieza a 2× (`SHOW_SPEED` en `src/main.ts`), también con `?pintar=`; el menú muestra la duración a esa velocidad. Se probó el menú sin miniaturas y se descartó: se quedan.
