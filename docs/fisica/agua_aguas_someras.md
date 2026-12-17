# Física de agua «aguas someras» (modelo v1)

Documento de referencia para reutilizar este modelo en otros proyectos. Describe el motor de agua con el que nació el simulador de acuarela, hasta diciembre de 2026.

- **Código congelado:** etiqueta git `fisica-aguas-someras-v1` del repositorio `JesusSamuelHernandez/acuarela-wet-on-wet`.
- **Código vivo:** [src/sim/shallowWater.ts](../../src/sim/shallowWater.ts), [src/sim/shaders.ts](../../src/sim/shaders.ts) y [src/sim/params.ts](../../src/sim/params.ts). Se elige en la app con `?agua=someras`.
- **Pigmento acoplado:** [src/sim/pigments.ts](../../src/sim/pigments.ts) y [src/sim/pigmentShaders.ts](../../src/sim/pigmentShaders.ts).

## 1. Cuándo conviene este modelo

Es un fluido de verdad: el agua tiene **masa que se conserva**, **inercia** y **presión hidrostática**. Por eso:

- Se nivela, forma ondas, rebota en los bordes y corre por las pendientes del papel.
- Un charco grande se comporta de forma creíble: lavados con mucha agua, charcos que se vacían hacia el borde, agua inclinada y chorreados (añadiendo un término de gravedad).
- El «anillo de café» sale de la física: el borde anclado evapora más y el agua del interior lo repone y arrastra pigmento.

No conviene para pinceladas pequeñas. Una pincelada real es una película delgada dominada por la tensión superficial y la absorción del papel, casi sin inercia. Con este modelo la pincelada se reparte y oscila como agua en una alberca. Para eso está el modelo «película» (ver [agua_pelicula.md](agua_pelicula.md)).

Buenos usos fuera de este proyecto:

- simulación de charcos, derrames o tinta sobre superficies;
- efectos de agua en juegos 2D vistos desde arriba;
- marmolado con agua de densidad variable;
- cualquier fluido somero sobre un relieve (lodo, lava fría, café).

## 2. Estado

Todo vive en texturas de la GPU, del mismo tamaño que la hoja. Unidades: texel y sub-paso (dt = 1); hay 4 sub-pasos por frame.

| Textura | Canales | Significado |
|---|---|---|
| Estado (RGBA16F, ping-pong) | r = w | Altura de agua en superficie |
| | g, b = u, v | Velocidad promediada en profundidad (texel/sub-paso) |
| | a = s | Agua absorbida por el papel (saturación) |
| Papel (RGBA) | r = h | Micro-relieve visible, en [0,1] |
| | g = c | Capacidad de absorción |
| | b = hφ | Relieve **físico**: h suavizado con una gaussiana |
| Máscara (RGBA16F) | r | Indicador de mojado suavizado (gaussiana, σ = 3) |
| | g | Profundidad media suavizada |

**Regla clave:** la física usa hφ (el relieve suavizado), nunca el relieve de escala texel. Con el detalle fino, el agua abre canales de una celda y aparecen escalones alineados con la rejilla.

## 3. Ecuaciones (por sub-paso)

### 3.1 Velocidad (`VEL_FRAG`)

Superficie libre: η = w + α·hφ. La aceleración en cada cara entre dos celdas es

    a = −g · Δη · gate(w_fuente) · openFace(...)

donde `gate(w) = smoothstep(0, w0, w)` exige agua en la celda fuente. A esa aceleración se suman:

- **Flujo capilar hacia el borde** en capa fina: `−kcap · ∇M · thin`, con M la máscara suavizada. Refuerza el anillo de café.
- **Densidad variable (modelo de Ripa):** `−kDense · w · ∇ρ`, con ρ = Σ (peso del pigmento · g_k / w). El agua cargada de pigmento se mete por debajo de la limpia; donde ∇ρ no es paralelo a ∇w aparece rotacional, que da vetas y remolinos.
- **Vorticity confinement:** `vort · ω · (N⊥)`, solo con capa suficiente.
- **Fricción:** `v ·= exp(−(mu0 + mu1·thin))`, mayor en capa fina porque el papel frena.
- **Límites:** Neumann en los bordes del lienzo, velocidad 0 en celdas secas y tope `umax`.

### 3.2 Línea de contacto anclada (`CONTACT_GLSL`, `openFace`)

El agua entra libremente en celdas ya mojadas. Para invadir una celda seca hace falta superar un umbral:

    thr   = wadv · (0.5 + h_destino) · (1 − 0.7 · humedad_previa)
    drive = mezcla(w_fuente, profundidad_media_alrededor_del_destino / 0.43, tension)
    abierta = smoothstep(0.8·thr, 1.2·thr, drive + α·(h_fuente − h_destino))

- Las crestas cuestan más, así que el frente sigue los valles y sale dentado.
- El papel que ya estuvo mojado cuesta menos.
- `tension = 1` usa la profundidad media isótropa: un dedo de una celda no avanza (la media delante de su punta es casi 0) y una muesca se rellena. Es una forma barata de modelar la tensión superficial.

Agua y pigmento usan **la misma** función de apertura, para que el pigmento nunca entre donde el agua no entra.

### 3.3 Advección (`ADV_FRAG`)

- **Agua:** flujo upwind por caras, conservativo, respetando `openFace`. Con `umax = 0.24`, una celda nunca pierde más agua de la que tiene.
- **Velocidad:** advección semi-lagrangiana.

### 3.4 Secado y absorción (`DRY_FRAG`)

Se aplica una vez por frame, con dt = sub-pasos acumulados × dryRate. En half float, una pérdida por paso menor que unos 5e-4·w se redondea a cero; agrupar los pasos la hace visible.

    w −= dt · e0 · (1 + e1·edge + e2·exp(−w/0.03))
    edge = clamp(2·(1 − M), 0, 1) · (0.6 + 0.8·h)
    ds = min(w, dt · kA · (1 − s/(c·sCap)))   →   s += ds, w −= ds
    sin agua en superficie: s −= dt · e0 · eS

- `e1` evapora más en el perímetro. Hace falta un término **continuo** (máscara suavizada más el grano): con el criterio binario «tiene un vecino seco», todo un borde recto se secaba a la vez y retrocedía en escalones de una celda, dejando franjas.
- `e2` seca antes la capa fina.

### 3.5 Pigmento acoplado (`PIG_ADV_FRAG`, `SETTLE_*`)

- **G** = masa en suspensión por pigmento (canales rgb), y **G.a** = goma/tensoactivo.
- **D** = masa fijada en el papel.
- **Transporte:** con los mismos flujos por cara que el agua, más:
  - difusión proporcional al espesor;
  - deriva de los pigmentos densos hacia los valles en capa fina (granulación);
  - **Marangoni:** velocidad propia ∝ Γa − Γb, con Γ = min(goma/w / Γsat, 1). La goma decae (`gumLife`), así que solo la pintura fresca «se abre». Esto da el bloom y la apertura al tocar.
- **Asentamiento:** tasa ∝ concentración (g/w): `(kS·(0.05 + 2.5·ρ·valle²) + kStain·σ) / w · (1 + kEdge·edge)`. El pigmento en agua profunda sigue en suspensión y el de capa fina se fija enseguida. Sin agua, todo se fija.
- **Levantado:** `kL · (1 − staining) · d`, al volver a mojar.

## 4. Parámetros calibrados

| Parámetro | Valor | Efecto |
|---|---|---|
| g | 1 | Gravedad efectiva |
| alpha | 0.15 | Peso del relieve en η |
| w0 | 0.01 | Compuerta de flujo |
| wmin | 0.005 | Celda «seca» |
| wcap | 0.25 | Tope de profundidad |
| mu0 / mu1 | 0.03 / 0.5 | Fricción base / capa fina |
| wadv | 0.3 | Umbral de avance sobre papel seco |
| tension | 1 | Frente isótropo |
| kcap | 0.5 | Flujo capilar al borde |
| maskSigma | 3 | Desenfoque de la máscara |
| kDense | 0.3 | Densidad del pigmento |
| vort | 0.2 | Confinamiento de vórtices |
| umax | 0.24 | Tope de velocidad (CFL) |
| e0, e1, e2 | 2e-5, 6, 2 | Evaporación base, perímetro, capa fina |
| kA, sCap, eS | 4e-5, 0.02, 0.25 | Absorción |
| dryRate | 1 en pruebas, 0.2 en la app | Velocidad de secado |
| substeps | 4 | Sub-pasos por frame |

Pigmento: kS 1e-5, kStain 3e-5, kL 5e-4, kEdge 3, kGran 0.12, granFine 0.5, kSpread 0.12, spreadGrain 0.8, gamSat 0.5, gumLife 300, diffGum 0.02, vmax 0.2.

## 5. Resultados medidos

Pruebas `?test=pigment` en una rejilla 3:4 de 96×128, con dryRate 1 y flujo 0, antes del cambio de secado continuo:

| Métrica | Valor |
|---|---|
| Deriva de masa (agua y pigmento) | 0 |
| Anillo de café, borde/interior (ultramarino / ftalo) | 1.76 / 1.78 |
| Granulación, contraste fino (ultramarino / ftalo) | 0.761 / 0.399 |
| Bloom, centro/fondo (menos = más fuerte) | 0.73 |
| Estabilidad | Sin NaN a 200 sub-pasos, maxU 0.175 |

Con el borde de evaporación continuo (última versión), el anillo sube a 2.92 y el bloom se debilita a 0.90.

## 6. Problemas conocidos

- **Comportamiento de alberca:** las pinceladas pequeñas se nivelan y oscilan. Es la razón del modelo «película».
- **Franjas y filas de puntos al secar** junto a bordes rectos. Vienen de umbrales binarios por celda: «celda seca → se fija todo», el conteo de vecinos mojados en el asentamiento y la línea de contacto celda a celda. El borde continuo las redujo, pero no las elimina.
- **Coste:** 4 sub-pasos × (velocidad + advección + pigmento) a resolución completa.

## 7. Cómo reutilizarlo en otro proyecto

1. Copia `src/gl/` (contexto, framebuffers ping-pong y programas), `src/sim/shaders.ts`, `src/sim/params.ts`, `src/sim/shallowWater.ts` y `src/sim/stats.ts`.
2. Proporciona un papel: una textura RGBA con h, c y hφ (ver [src/paper/paper.ts](../../src/paper/paper.ts)). Si no hay relieve, basta una textura constante 0.5.
3. Bucle: `water.inject(...)` para añadir agua y `water.step()` cada frame. Para acoplar algo transportado (tinta, calor, partículas), usa los ganchos `afterVel` y `afterDry` y las mismas caras (`openFace`).
4. Requiere WebGL2 con `EXT_color_buffer_float`, o half float renderizable.
