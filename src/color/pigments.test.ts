import { describe, expect, it } from 'vitest';
import { pixelSrgb } from './km';
import { hexToSrgb, PALETTE, pigmentFromColor, spectralOf, srgbToHex, swatchSrgb } from './pigments';

const dist = (a: number[], b: number[]): number => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

describe('cualquier color', () => {
  it('la muestra a fuerza completa reproduce el color pedido (dentro de lo que el papel permite)', () => {
    for (const hex of ['#7a4fa0', '#3b4552', '#c49134', '#2a8f6e', '#d8331f', '#808080']) {
      expect(dist(swatchSrgb(pigmentFromColor(hex)), hexToSrgb(hex))).toBeLessThan(2 / 255);
    }
  });

  it('mezcla como pigmento: amarillo + azul da verde', () => {
    const y = spectralOf(pigmentFromColor('#f2d013')), b = spectralOf(pigmentFromColor('#0e5a9c'));
    const [r, g, bl] = pixelSrgb([y, b], [0.6, 0.6], [0, 0]);
    expect(g).toBeGreaterThan(r);
    expect(g).toBeGreaterThan(bl);
  });

  it('la paleta tiene ids únicos y reflectancias válidas', () => {
    expect(new Set(PALETTE.map((d) => d.id)).size).toBe(PALETTE.length);
    for (const d of PALETTE) {
      expect(d.reflect).toHaveLength(8);
      for (const v of d.reflect) expect(v).toBeGreaterThan(0);
    }
    expect(srgbToHex([1, 0.5, 0])).toBe('#ff8000');
  });
});
