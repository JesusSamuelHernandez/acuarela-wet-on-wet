# Física de agua «película» (modelo v2, por defecto)

Modelo de agua actual del simulador. Sustituye al de aguas someras ([agua_aguas_someras.md](agua_aguas_someras.md)), que sigue disponible con `?agua=someras`.

- **Código:** [src/sim/filmWater.ts](../../src/sim/filmWater.ts) y [src/sim/filmShaders.ts](../../src/sim/filmShaders.ts); parámetros `f*` en [src/sim/params.ts](../../src/sim/params.ts).
- **Inspiración:** watercolor-playground de Maksim Surguy (MIT): humedad escalar más un fluido incompresible amortiguado, confinado a lo mojado.

## Idea

Una pincelada es una **película fina**: la tensión superficial y el papel dominan, no la gravedad. No tiene presión hidrostática ni inercia apreciables, así que no se nivela ni oscila como en una alberca. Se separan dos cosas:

1. **Cuánta agua hay (w):** se queda donde se puso, avanza despacio y se evapora.
2. **Cómo se mueve (u, v):** una velocidad que solo crean el pincel y la densidad del pigmento. Es incompresible, conserva remolinos, se amortigua sola y vive solo en lo mojado.

El estado es el mismo que en aguas someras (r = w, g = u, b = v, a = s), así que el pigmento, el color y las herramientas sirven para los dos modelos (interfaz `WaterSim` en [src/sim/water.ts](../../src/sim/water.ts)).

## Por frame (k = 4 sub-pasos)

1. **Máscara:** humedad suavizada, gaussiana σ = 3 (igual que en v1).
2. **Velocidad:**
   - auto-advección semi-lagrangiana con dt = k;
   - amortiguación `exp(−k·(fDamp·(1 − 0.8·flujo) + 0.2·mu1·thin))`;
   - densidad del pigmento: `−k·0.1·kDense·w·∇ρ`;
   - confinamiento: `v ·= smoothstep(wmin, fWref, w)`;
   - vorticity confinement: `fVort·(1 + 5.5·flujo)·k`;
   - proyección incompresible: divergencia más `fIters` iteraciones de Jacobi con arranque tibio (×0.8), luego restar el gradiente;
   - tope `umax` y bordes de Neumann.
3. **Pigmento:** se transporta k veces con esa velocidad (`afterVel`).
4. **Agua:**
   - arrastre: `w(x − fAdv·k·v)`;
   - avance por **difusión no lineal** (medio poroso): `w = mix(w, media4(±1.6 px), fSpread·min(((w+n)/2/fWsp)², 1)·grano)`. Con D ∝ w², la película gruesa avanza y la fina casi no: el frente es nítido y se detiene solo. Con difusión lineal quedaba una cola fina que crecía sin fin y daba bordes borrosos;
   - grano: `clamp(1 + fGrain·(1 − 2h), 0.2, 2)`, así avanza más por los valles y el borde sigue el papel;
   - secado: `w = w·exp(−dt/fTau) − dt·e0`. El término exponencial hace que la capa fina se seque antes, de forma continua, y el lineal que termine. En half float se acumula dt hasta una pérdida de al menos 0.3 %;
   - recorte `w < 0.2·wmin → 0`; s guarda la humedad del papel y decae.
5. **Asentamiento del pigmento** (`afterDry`).

## Pigmento en modo película

Esto es lo que elimina las franjas y las filas de puntos.

- **Cada cara deja pasar según la movilidad de ambos lados:** `mob(w) = smoothstep(wmin, fWmob, w)`. Es suave, sin la decisión binaria «celda mojada o seca» ni la línea de contacto celda a celda del modelo v1.
- **Línea de marea:** el pigmento fluye hacia el lado más seco, `e = clamp(fTide·(w_a − w_b), ±0.04)`, multiplicado por la movilidad. Donde la movilidad se apaga, queda varado y forma el borde oscuro.
- **Borde del asentamiento:** se toma de la humedad suavizada, no del conteo de vecinos mojados.
- **Se conservan:** Marangoni y goma (apertura y bloom), granulación, poder de tinción y levantado.

## Parámetros

| Parámetro | Valor | Efecto |
|---|---|---|
| fSpread | 0.15 | Avance por frame |
| fWsp | 0.05 | Profundidad de avance pleno |
| fGrain | 1 | Avance por valles |
| fAdv | 0.6 | Arrastre del agua por la velocidad |
| fTau | 600 | Sub-pasos por e-fold con dryRate = 1 |
| fWref | 0.04 | Velocidad libre a partir de esta profundidad |
| fWmob | 0.03 | Pigmento plenamente móvil |
| fTide | 1.2 | Línea de marea |
| fDamp | 3/240 | Amortiguación por sub-paso |
| fVort | 4/240 | Remolinos por sub-paso |
| fIters | 20 | Iteraciones de presión |

Pigmento en modo película (`FILM_PIGMENT_PARAMS` en [src/sim/watercolor.ts](../../src/sim/watercolor.ts)): kGran 0.06 y granFine 0.3, la mitad que en v1. El agua queda fina más tiempo y la granulación calibrada para v1 salía exagerada.

Comparte con v1: wmin, wcap, umax, kDrag, dragMax, flow, kDense, e0, eS, sCap, dryRate y substeps.
