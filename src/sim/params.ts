/**
 * Parámetros del agua poco profunda. Todo en unidades de texel y paso (dt = 1).
 * Los valores iniciales están sin validar: se ajustan mirando el resultado (Tarea 8).
 */
export interface WaterParams {
  /** Gravedad efectiva: acelera el agua hacia donde η = w + α·h es menor. */
  g: number;
  /** Peso de la topografía del papel en η. Mayor α = bordes que siguen más el grano. */
  alpha: number;
  /** Anchura del suavizado de la compuerta de flujo (profundidad mínima que "empuja"). */
  w0: number;
  /** Por debajo de esta profundidad la celda se considera seca. */
  wmin: number;
  /** Tope de profundidad: la inyección satura aquí, así los clics rápidos no explotan. */
  wcap: number;
  /** Fricción base y extra para capas finas. */
  mu0: number;
  mu1: number;
  /**
   * Umbral de avance de la línea de contacto: profundidad que necesita el agua para invadir
   * papel seco (se escala con la altura del papel y baja sobre papel húmedo). Ancla el borde.
   */
  wadv: number;
  /**
   * Tensión superficial / isotropía del frente, en [0,1]: 1 = la profundidad que empuja el avance es
   * la media gaussiana alrededor de la celda destino (frentes isótropos, sin dedos de una celda);
   * 0 = la de una sola vecina (canales de una celda y escalones alineados con la rejilla).
   */
  tension: number;
  /** Flujo capilar hacia el borde del charco en capa fina (refuerza el anillo de café). */
  kcap: number;
  /** Desviación (texels) del desenfoque de la máscara de humedad que usa el flujo capilar. */
  maskSigma: number;
  /** Flujo por densidad del pigmento (agua de densidad variable): genera remolinos y vetas. */
  kDense: number;
  /** Vorticity confinement: conserva remolinos y filamentos. */
  vort: number;
  /** Velocidad máxima por componente (texel/paso). Con 0.24 el flujo upwind nunca vacía más de w. */
  umax: number;
  /**
   * Arrastre del pincel: fracción de la velocidad del pincel que adopta el agua que toca (por
   * inyección), y tope de esa velocidad como fracción de umax. 0 = el pincel no empuja el agua.
   */
  kDrag: number;
  dragMax: number;
  /**
   * Flujo (control del usuario), [0,1]: 0 = física calibrada de las pruebas; 1 = agua viva, como en
   * los simuladores de fluido incompresible: menos fricción (la velocidad dura ~1 s en vez de
   * desaparecer en una décima), el pincel arrastra más y, quieto, remueve el agua bajo él. Solo toca
   * la velocidad: la masa de agua y pigmento se sigue conservando. Solo baja la fricción base (mu0):
   * la de capa fina (mu1) se mantiene porque sin ella el agua de una gota se reparte en vez de empujar
   * el pigmento (se pierden bloom y borde oscuro). No sube `vort`: el confinamiento actual actúa a
   * escala de celda y con más fuerza llena el agua de ruido (brillos granulados); sobre el rotacional
   * suavizado (σ 3) tampoco: forma un panal regular de manchas, no remolinos grandes.
   */
  flow: number;
  /** Evaporación: base, bonus en el perímetro y bonus en capa fina. */
  e0: number;
  e1: number;
  e2: number;
  /** Absorción por el papel: tasa y capacidad máxima (multiplica c). */
  kA: number;
  sCap: number;
  /**
   * Secado del agua absorbida (s) cuando ya no hay agua en superficie, relativo a e0·sCap: el papel
   * pasa de "brillante" a "húmedo mate" y luego a seco. Mientras está húmedo los bordes salen suaves.
   */
  eS: number;
  /**
   * Velocidad de secado (control del usuario): multiplica evaporación, absorción y secado de s.
   * 1 = calibración física de las pruebas (charco de wcap: ~9 s sin agua en superficie, ~18 s hasta
   * papel seco a 240 sub-pasos/s); 0.2 ≈ 45 s y 1.5 min.
   */
  dryRate: number;
  /** Sub-pasos físicos por frame. */
  substeps: number;

  // --- Modelo «película» (FilmWater); el de aguas someras los ignora. ---
  /** Avance del agua por difusión, fracción mezclada con las vecinas por frame. */
  fSpread: number;
  /** Profundidad a la que el avance es pleno (D ∝ (w/fWsp)²: la película fina apenas avanza). */
  fWsp: number;
  /** Cuánto más avanza por los valles del papel que por las crestas, [0,1]. */
  fGrain: number;
  /** Fracción de la velocidad que arrastra el agua (el pigmento la sigue entera). */
  fAdv: number;
  /** Tiempo de secado exponencial (sub-pasos por e-fold con dryRate = 1). */
  fTau: number;
  /** Profundidad a la que la velocidad ya no está frenada por la capa fina. */
  fWref: number;
  /** Profundidad a la que el pigmento es plenamente móvil (por debajo se va quedando). */
  fWmob: number;
  /** Línea de marea: flujo de pigmento hacia el lado más seco por unidad de diferencia de agua. */
  fTide: number;
  /** Película: espesor con el que el agua rompe el ángulo de contacto y avanza sobre papel seco. */
  fPin: number;
  /** Amortiguación de la velocidad por sub-paso (flujo 0; con flujo 1 baja a 1/5). */
  fDamp: number;
  /** Confinamiento de vórtices por sub-paso (flujo 0; con flujo 1, ×6.5). */
  fVort: number;
  /** Iteraciones de Jacobi de la presión por frame. */
  fIters: number;
}

export const DEFAULT_WATER_PARAMS: WaterParams = {
  g: 1,
  alpha: 0.15,
  w0: 0.01,
  wmin: 0.005,
  wcap: 0.25,
  mu0: 0.03,
  mu1: 0.5,
  wadv: 0.3,
  tension: 1,
  kcap: 0.5,
  maskSigma: 3,
  kDense: 0.3,
  vort: 0.2,
  umax: 0.24,
  kDrag: 0.5,
  dragMax: 1,
  flow: 0,
  // Tasas por sub-paso, pero aplicadas una vez por frame (×substeps) para que half float no las redondee a 0.
  e0: 2e-5,
  e1: 6,
  e2: 2,
  kA: 4e-5,
  sCap: 0.02,
  eS: 0.25,
  dryRate: 0.2,
  substeps: 4,
  fSpread: 0.15,
  fWsp: 0.05,
  fGrain: 1,
  fAdv: 0.6,
  fTau: 600,
  fWref: 0.04,
  fWmob: 0.03,
  fTide: 1.2,
  fPin: 0.08,
  fDamp: 3 / 240,
  fVort: 4 / 240,
  fIters: 20,
};

/** Valores efectivos de los parámetros que modula `flow` (ver WaterParams.flow). */
export function flowScaled(p: WaterParams): { mu0: number; kDrag: number; stir: number } {
  const f = Math.min(Math.max(p.flow, 0), 1);
  return {
    mu0: p.mu0 * Math.pow(0.1, f),
    kDrag: Math.min(p.kDrag * (1 + f), 1),
    // Velocidad (texel/sub-paso) de los empujones del pincel quieto.
    stir: f * 0.25 * p.umax,
  };
}
