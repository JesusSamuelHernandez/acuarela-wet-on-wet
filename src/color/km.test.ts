import { describe, expect, it } from 'vitest';
import { BANDS, bandsToLinear, kmLayer, linearToSrgb, PAPER_R, pixelSrgb } from './km';
import { INK, PIGMENTS, spectralOf } from './pigments';

const pigs = PIGMENTS.map(spectralOf);
const srgb = (dry: number[], wet: number[] = [0, 0, 0]): number[] => pixelSrgb(pigs, dry, wet);
const lum = (c: number[]): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

describe('Kubelka-Munk espectral', () => {
  it('blanco perfecto → blanco', () => {
    const w = bandsToLinear(new Array(BANDS).fill(1));
    for (const c of w) expect(c).toBeCloseTo(1, 6);
  });

  it('el papel sale blanco cálido (≈ el del render anterior)', () => {
    const p = bandsToLinear(PAPER_R).map(linearToSrgb);
    expect(p[0]).toBeCloseTo(0.965, 1);
    expect(p[1]).toBeCloseTo(0.952, 1);
    expect(p[2]).toBeCloseTo(0.918, 1);
    expect(p[0]).toBeGreaterThan(p[2]); // cálido
  });

  it('una capa vacía no cambia el fondo; sin dispersión es un filtro', () => {
    expect(kmLayer(0, 0, 0.7)).toBeCloseTo(0.7, 9);
    expect(kmLayer(0.5, 0, 0.7)).toBeCloseTo(0.7 * Math.exp(-1), 9);
    // Continuidad: dispersión mínima ≈ filtro.
    expect(kmLayer(0.5, 2e-4, 0.7)).toBeCloseTo(0.7 * Math.exp(-1), 3);
  });

  it('cada pigmento oscurece al aumentar la cantidad y conserva su tono', () => {
    PIGMENTS.forEach((_, i) => {
      const x = (v: number): number[] => [0, 1, 2].map((k) => (k === i ? v : 0));
      const l = [0.25, 1, 3].map((v) => lum(srgb(x(v))));
      expect(l[0]).toBeGreaterThan(l[1]);
      expect(l[1]).toBeGreaterThan(l[2]);
    });
    const [u, f, s] = [srgb([1, 0, 0]), srgb([0, 1, 0]), srgb([0, 0, 1])];
    expect(u[2]).toBeGreaterThan(u[0]); // ultramarino azul
    expect(f[2]).toBeGreaterThan(f[0]); // ftalo azul verdoso
    expect(f[1]).toBeGreaterThan(u[1]);
    expect(s[0]).toBeGreaterThan(s[2]); // siena cálida
  });

  it('mezcla sustractiva: ultramarino + siena da un gris casi neutro, no un promedio vivo', () => {
    const m = srgb([0.7, 0, 0.7]);
    const spread = Math.max(...m) - Math.min(...m);
    expect(spread).toBeLessThan(0.1);
    expect(lum(m)).toBeLessThan(Math.min(lum(srgb([0.7, 0, 0])), lum(srgb([0, 0, 0.7]))));
  });

  it('la veladura húmeda encima es más oscura que cualquiera de las dos capas solas', () => {
    const both = lum(srgb([0, 1, 0], [0, 0, 0.5]));
    expect(both).toBeLessThan(lum(srgb([0, 1, 0])));
    expect(both).toBeLessThan(lum(srgb([0, 0, 0], [0, 0, 0.5])));
  });

  it('la tinta a fuerza completa es casi negra y neutra', () => {
    const c = pixelSrgb([spectralOf(INK)], [1], [0]);
    for (const v of c) expect(v).toBeLessThan(0.25);
    expect(Math.max(...c) - Math.min(...c)).toBeLessThan(0.05);
  });
});
