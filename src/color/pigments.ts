import { pigmentFromTarget, pixelSrgb, type SpectralPigment, type Spectrum } from './km';

/**
 * Pigmentos del MVP (3 activos, uno por canal RGB de las texturas G y D).
 *
 * Color (Kubelka-Munk espectral, ver km.ts): `reflect` es su aspecto a fuerza completa sobre el
 * papel (reflectancia por banda, 400-700 nm) y `scatter` su dispersión por unidad; de ahí salen K y S.
 */
export interface PigmentDef {
  id: string;
  name: string;
  /** Reflectancia objetivo a fuerza completa sobre el papel, 8 bandas. */
  reflect: Spectrum;
  /** Dispersión S por unidad de fuerza completa (0 = transparente; tierras y opacos, más). */
  scatter: number;
  /** 0..1. Más denso = se asienta antes y más en los valles del papel (granulación). */
  density: number;
  /** 0..1. Más tintante = no se levanta al volver a mojar. */
  staining: number;
  /** Difusión en el agua (texel²/paso, ≤ 0.04 por estabilidad). */
  diffusion: number;
}

export const PIGMENTS: PigmentDef[] = [
  // Azul violáceo: refleja el azul, absorbe verde-amarillo, una cola roja leve. Granulante.
  { id: 'ultramarine', name: 'Ultramarino', reflect: [0.45, 0.48, 0.25, 0.05, 0.02, 0.025, 0.05, 0.12], scatter: 0.05,
    density: 0.85, staining: 0.3, diffusion: 0.012 },
  // Azul verdoso muy transparente y tintante: absorbe casi todo el rojo.
  { id: 'phthalo', name: 'Ftalo', reflect: [0.2, 0.4, 0.38, 0.18, 0.04, 0.008, 0.004, 0.004], scatter: 0.02,
    density: 0.1, staining: 0.95, diffusion: 0.035 },
  // Tierra cálida: absorbe azul y verde, algo opaca (más dispersión).
  { id: 'sienna', name: 'Siena tostada', reflect: [0.012, 0.013, 0.02, 0.04, 0.09, 0.22, 0.32, 0.36], scatter: 0.12,
    density: 0.7, staining: 0.5, diffusion: 0.02 },
];

/**
 * Tinta china de la pluma fuente: negro de humo muy fino (sin granulación), totalmente tintante (no
 * se levanta al volver a mojar) y con goma, así que en agua se abre en plumas. Va en su propio campo
 * de pigmento (no ocupa ninguno de los 3 canales de color).
 */
export const INK: PigmentDef = {
  id: 'ink', name: 'Tinta china', reflect: [0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03], scatter: 0.05,
  density: 0.05, staining: 1, diffusion: 0.006,
};

/** Masa de pigmento por celda que equivale a "fuerza completa" (espesor óptico 1). */
export const FULL_STRENGTH_MASS = 0.08;

/** K y S por banda de un pigmento. */
export function spectralOf(def: PigmentDef): SpectralPigment {
  return pigmentFromTarget(def.reflect, def.scatter);
}

/** Color de muestra (sRGB 0..1): el pigmento a fuerza completa sobre el papel. */
export function swatchSrgb(def: PigmentDef): [number, number, number] {
  return pixelSrgb([spectralOf(def)], [1], [0]);
}
