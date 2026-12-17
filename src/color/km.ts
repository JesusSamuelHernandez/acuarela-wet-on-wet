/**
 * Color Kubelka-Munk espectral en 8 bandas (400-700 nm). Referencia en CPU del render (el shader de
 * PaperView hace exactamente lo mismo) y datos para sus uniforms.
 *
 * - Cada pigmento tiene absorción K(λ) y dispersión S(λ) por unidad de "fuerza completa" (masa por
 *   celda = FULL_STRENGTH_MASS). En una mezcla se suman ponderadas por la cantidad: KX = Σ Xi·Ki.
 * - Una capa sobre un fondo de reflectancia Rg refleja R = KM(KX, SX, Rg) (fórmula de capa finita).
 *   Veladuras: primero la capa fijada sobre el papel, encima la capa húmeda.
 * - La reflectancia por banda pasa a sRGB lineal con las funciones CIE 1931 (aproximación analítica)
 *   integradas en cada banda, con el blanco equilibrado: R(λ) = 1 da (1, 1, 1).
 */

export const BANDS = 8;
export const LAMBDA_MIN = 400;
export const LAMBDA_MAX = 700;
const BAND_WIDTH = (LAMBDA_MAX - LAMBDA_MIN) / BANDS;

export type Spectrum = number[]; // BANDS valores

/** Centro de cada banda (nm). */
export const BAND_CENTERS: number[] = Array.from({ length: BANDS }, (_, i) => LAMBDA_MIN + BAND_WIDTH * (i + 0.5));

// Funciones de igualación CIE 1931 (ajuste de varios lóbulos gaussianos de Wyman, Sloan y Shirley, 2013).
function g(x: number, mu: number, s1: number, s2: number): number {
  const t = (x - mu) / (x < mu ? s1 : s2);
  return Math.exp(-0.5 * t * t);
}
function cie(l: number): [number, number, number] {
  const x = 1.056 * g(l, 599.8, 37.9, 31.0) + 0.362 * g(l, 442.0, 16.0, 26.7) - 0.065 * g(l, 501.1, 20.4, 26.2);
  const y = 0.821 * g(l, 568.8, 46.9, 40.5) + 0.286 * g(l, 530.9, 16.3, 31.1);
  const z = 1.217 * g(l, 437.0, 11.8, 36.0) + 0.681 * g(l, 459.0, 26.0, 13.8);
  return [x, y, z];
}

const XYZ_TO_RGB = [
  [3.2406, -1.5372, -0.4986],
  [-0.9689, 1.8758, 0.0415],
  [0.0557, -0.204, 1.057],
];

/**
 * Matriz 3×BANDS: sRGB lineal = M · R. Integra las CMF en cada banda (paso de 1 nm, iluminante
 * equienergético) y normaliza cada canal para que R ≡ 1 dé blanco (equilibrio de blancos tipo von Kries).
 */
export const BAND_TO_RGB: number[][] = (() => {
  const xyz: [number, number, number][] = [];
  for (let b = 0; b < BANDS; b++) {
    const acc: [number, number, number] = [0, 0, 0];
    for (let l = LAMBDA_MIN + b * BAND_WIDTH + 0.5; l < LAMBDA_MIN + (b + 1) * BAND_WIDTH; l += 1) {
      const c = cie(l);
      acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2];
    }
    xyz.push(acc);
  }
  const m = XYZ_TO_RGB.map((row) => xyz.map((c) => row[0] * c[0] + row[1] * c[1] + row[2] * c[2]));
  return m.map((row) => {
    const white = row.reduce((a, v) => a + v, 0);
    return row.map((v) => v / white);
  });
})();

/** Reflectancia por bandas → sRGB lineal. */
export function bandsToLinear(r: Spectrum): [number, number, number] {
  const out: [number, number, number] = [0, 0, 0];
  for (let c = 0; c < 3; c++) for (let b = 0; b < BANDS; b++) out[c] += BAND_TO_RGB[c][b] * r[b];
  return out;
}

export function linearToSrgb(v: number): number {
  const c = Math.min(Math.max(v, 0), 1);
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

export function srgbToLinear(v: number): number {
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

/**
 * Reflectancia de una capa con absorción total KX y dispersión total SX sobre un fondo Rg (una banda).
 * Fórmula de Kubelka-Munk para capa finita; sin dispersión, la capa es un filtro transparente
 * (la luz la cruza dos veces: R = Rg·e^(−2KX)).
 */
export function kmLayer(KX: number, SX: number, Rg: number): number {
  if (SX < 1e-4) return Rg * Math.exp(-2 * KX);
  const a = 1 + KX / SX;
  const b = Math.sqrt(Math.max(a * a - 1, 1e-8));
  const coth = 1 / Math.tanh(Math.min(b * SX, 20));
  return (1 - Rg * (a - b * coth)) / (a - Rg + b * coth);
}

export interface SpectralPigment {
  K: Spectrum;
  S: Spectrum;
}

/** Papel de algodón blanco cálido (reflectancia por banda). */
export const PAPER_R: Spectrum = [0.76, 0.83, 0.88, 0.9, 0.915, 0.93, 0.935, 0.935];

/**
 * Pigmento desde su aspecto a fuerza completa sobre el papel (reflectancia objetivo por banda) y su
 * dispersión por unidad. K se despeja como si la capa fuera transparente (R = Rp·e^(−2K)); con
 * poca dispersión el resultado real queda muy cerca y las pruebas lo comprueban.
 */
export function pigmentFromTarget(target: Spectrum, scatter: number): SpectralPigment {
  return {
    K: target.map((t, i) => Math.max(-Math.log(Math.min(t / PAPER_R[i], 0.999)) / 2, 0)),
    S: target.map(() => scatter),
  };
}

/**
 * Reflectancia de un píxel: capa fijada (cantidades `dry`, en unidades de fuerza completa) sobre el
 * papel y encima la húmeda (`wet`). `pigs[i]` corresponde a dry[i] / wet[i].
 */
export function reflectance(pigs: SpectralPigment[], dry: number[], wet: number[], paper: Spectrum = PAPER_R): Spectrum {
  const out: Spectrum = [];
  for (let b = 0; b < BANDS; b++) {
    let kd = 0, sd = 0, kw = 0, sw = 0;
    pigs.forEach((p, i) => {
      kd += (dry[i] ?? 0) * p.K[b]; sd += (dry[i] ?? 0) * p.S[b];
      kw += (wet[i] ?? 0) * p.K[b]; sw += (wet[i] ?? 0) * p.S[b];
    });
    out.push(kmLayer(kw, sw, kmLayer(kd, sd, paper[b])));
  }
  return out;
}

/** Atajo: color sRGB (0..1) de un píxel. */
export function pixelSrgb(pigs: SpectralPigment[], dry: number[], wet: number[]): [number, number, number] {
  return bandsToLinear(reflectance(pigs, dry, wet)).map(linearToSrgb) as [number, number, number];
}
