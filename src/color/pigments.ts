import {
  BAND_TO_RGB, BANDS, PAPER_R, pigmentFromTarget, pixelSrgb, srgbToLinear,
  type SpectralPigment, type Spectrum,
} from './km';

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

const ULTRAMARINE: PigmentDef =
  // Azul violáceo: refleja el azul, absorbe verde-amarillo, una cola roja leve. Granulante.
  { id: 'ultramarine', name: 'Ultramarino', reflect: [0.45, 0.48, 0.25, 0.05, 0.02, 0.025, 0.05, 0.12], scatter: 0.05,
    density: 0.85, staining: 0.3, diffusion: 0.012 };
const PHTHALO: PigmentDef =
  // Azul verdoso muy transparente y tintante: absorbe casi todo el rojo.
  { id: 'phthalo', name: 'Ftalo', reflect: [0.2, 0.4, 0.38, 0.18, 0.04, 0.008, 0.004, 0.004], scatter: 0.02,
    density: 0.1, staining: 0.95, diffusion: 0.035 };
const SIENNA: PigmentDef =
  // Tierra cálida: absorbe azul y verde, algo opaca (más dispersión).
  { id: 'sienna', name: 'Siena tostada', reflect: [0.012, 0.013, 0.02, 0.04, 0.09, 0.22, 0.32, 0.36], scatter: 0.12,
    density: 0.7, staining: 0.5, diffusion: 0.02 };

/** Los 3 pigmentos con que arranca la hoja (uno por canal); las escenas y pruebas cuentan con ellos. */
export const PIGMENTS: PigmentDef[] = [ULTRAMARINE, PHTHALO, SIENNA];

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

// ---------------------------------------------------------------------------------------------
// Cualquier color: sRGB → reflectancia espectral.
//
// Como spectral.js (Ronald van Wijnen, MIT) y watercolor-playground: el color se descompone en
// blanco + cian, magenta, amarillo + rojo, verde, azul, y cada parte aporta el espectro de su
// primario. Así dos colores mezclados restan como pigmentos (azul + amarillo = verde) y no como luz.
// Primarios de spectral.js promediados en nuestras 8 bandas (400-700 nm).
// ---------------------------------------------------------------------------------------------
const PRIMARIES8: Spectrum[] = [
  [0.97005, 0.98338, 0.99415, 0.99505, 0.92828, 0.17652, 0.01838, 0.01461], // cian
  [0.85609, 0.98233, 0.38505, 0.02931, 0.07419, 0.91516, 0.82057, 0.56978], // magenta
  [0.02156, 0.05783, 0.59362, 0.96595, 0.98589, 0.98579, 0.98423, 0.9837], // amarillo
  [0.02993, 0.01666, 0.00588, 0.00497, 0.07181, 0.82328, 0.98152, 0.98531], // rojo
  [0.14687, 0.01701, 0.61892, 0.97193, 0.92333, 0.08552, 0.18124, 0.43319], // verde
  [0.97815, 0.94222, 0.40656, 0.03402, 0.01416, 0.01417, 0.01542, 0.01571], // azul
];

export function hexToSrgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function srgbToHex(rgb: readonly number[]): string {
  return '#' + rgb.map((v) => Math.round(Math.min(Math.max(v, 0), 1) * 255).toString(16).padStart(2, '0')).join('');
}

/** Reflectancia suave cuyo color (sRGB lineal) es `lin`, por descomposición en primarios. */
function upsample(lin: [number, number, number]): Spectrum {
  let [r, g, b] = lin;
  const w = Math.min(r, g, b);
  r -= w; g -= w; b -= w;
  const c = Math.min(g, b), m = Math.min(r, b), y = Math.min(r, g);
  const rr = Math.min(Math.max(0, r - b), Math.max(0, r - g));
  const gg = Math.min(Math.max(0, g - b), Math.max(0, g - r));
  const bb = Math.min(Math.max(0, b - g), Math.max(0, b - r));
  const k = [c, m, y, rr, gg, bb];
  return Array.from({ length: BANDS }, (_, i) =>
    w + k.reduce((acc, kj, j) => acc + kj * PRIMARIES8[j][i], 0));
}

// Pseudoinversa de BAND_TO_RGB (Mᵀ(MMᵀ)⁻¹), para corregir la reflectancia hacia el color pedido.
const PINV: number[][] = (() => {
  const M = BAND_TO_RGB;
  const A = [0, 1, 2].map((i) => [0, 1, 2].map((j) => M[i].reduce((s, v, k) => s + v * M[j][k], 0)));
  const [[a, b, c], [d, e, f], [g, h, i]] = A;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const inv = [
    [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det],
    [(f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det],
    [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det],
  ];
  return Array.from({ length: BANDS }, (_, k) =>
    [0, 1, 2].map((j) => M[0][k] * inv[0][j] + M[1][k] * inv[1][j] + M[2][k] * inv[2][j]));
})();

export interface PigmentTraits {
  id?: string;
  name?: string;
  scatter?: number;
  density?: number;
  staining?: number;
  diffusion?: number;
}

/**
 * Pigmento cuyo aspecto a fuerza completa sobre el papel es `hex` (lo más cerca que el papel permite:
 * nada puede ser más claro que él). Unas iteraciones de Newton ajustan la reflectancia para que la
 * muestra coincida con el color pedido también con la dispersión. Por defecto, comportamiento medio.
 */
export function pigmentFromColor(hex: string, traits: PigmentTraits = {}): PigmentDef {
  const target = hexToSrgb(hex).map(srgbToLinear) as [number, number, number];
  const def: PigmentDef = {
    id: traits.id ?? `custom-${hex.toLowerCase()}`,
    name: traits.name ?? hex.toLowerCase(),
    reflect: upsample(target).map((v, i) => Math.min(Math.max(v, 1e-3), PAPER_R[i] * 0.999)),
    scatter: traits.scatter ?? 0.03,
    density: traits.density ?? 0.4,
    staining: traits.staining ?? 0.5,
    diffusion: traits.diffusion ?? 0.022,
  };
  for (let it = 0; it < 8; it++) {
    const got = swatchSrgb(def).map(srgbToLinear);
    const err = target.map((t, j) => t - got[j]);
    def.reflect = def.reflect.map((v, i) =>
      Math.min(Math.max(v + PINV[i][0] * err[0] + PINV[i][1] * err[1] + PINV[i][2] * err[2], 1e-3), PAPER_R[i] * 0.999));
  }
  return def;
}

/**
 * Paleta de acuarela: primarios divididos (cálido y frío de cada uno), tierras y neutros. Los tres
 * del arranque tienen espectro hecho a mano; el resto sale de su color de masa con su comportamiento:
 * densos y granulantes (cerúleo, tierras), tintantes (ftalos, quinacridona, pirrol), cubrientes
 * (más dispersión: cerúleo, ocre).
 */
export const PALETTE: PigmentDef[] = [
  pigmentFromColor('#f2d013', { id: 'hansa', name: 'Amarillo hansa', density: 0.2, staining: 0.6, diffusion: 0.03 }),
  pigmentFromColor('#eca10a', { id: 'gamboge', name: 'Gutagamba', density: 0.2, staining: 0.6, diffusion: 0.03 }),
  pigmentFromColor('#c49134', { id: 'ochre', name: 'Ocre amarillo', scatter: 0.15, density: 0.65, staining: 0.3, diffusion: 0.02 }),
  SIENNA,
  pigmentFromColor('#d8331f', { id: 'pyrrol', name: 'Rojo pirrol', scatter: 0.06, density: 0.3, staining: 0.7, diffusion: 0.025 }),
  pigmentFromColor('#c8306a', { id: 'quinacridone', name: 'Rosa quinacridona', scatter: 0.02, density: 0.15, staining: 0.85, diffusion: 0.03 }),
  pigmentFromColor('#4b2c7a', { id: 'dioxazine', name: 'Violeta dioxazina', scatter: 0.02, density: 0.2, staining: 0.9, diffusion: 0.03 }),
  ULTRAMARINE,
  pigmentFromColor('#3d86b8', { id: 'cerulean', name: 'Azul cerúleo', scatter: 0.2, density: 0.9, staining: 0.15, diffusion: 0.015 }),
  PHTHALO,
  pigmentFromColor('#4f7d2a', { id: 'sapgreen', name: 'Verde savia', scatter: 0.03, density: 0.3, staining: 0.5, diffusion: 0.025 }),
  pigmentFromColor('#5c3a21', { id: 'umber', name: 'Sombra tostada', scatter: 0.1, density: 0.8, staining: 0.3, diffusion: 0.018 }),
  pigmentFromColor('#3b4552', { id: 'payne', name: 'Gris de Payne', scatter: 0.04, density: 0.5, staining: 0.5, diffusion: 0.02 }),
];
