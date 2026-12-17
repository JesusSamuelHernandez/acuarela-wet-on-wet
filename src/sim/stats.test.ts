import { describe, expect, it } from 'vitest';
import { computeStats } from './stats';

function make(width: number, height: number, fill: (x: number, y: number) => number) {
  const state = new Float32Array(width * height * 4);
  const paper = new Float32Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      state[i] = fill(x, y);
      paper[i] = 0.5;
    }
  }
  return { state, paper };
}

describe('computeStats', () => {
  it('mide área, perímetro y suma de un cuadrado mojado', () => {
    const { state, paper } = make(20, 20, (x, y) => (x >= 5 && x < 15 && y >= 5 && y < 15 ? 0.1 : 0));
    const s = computeStats(state, paper, 20, 20, 0.005);
    expect(s.area).toBe(100);
    expect(s.perimeter).toBe(40);
    expect(s.sumW).toBeCloseTo(10, 5);
    expect(s.circularity).toBeCloseTo(Math.PI / 4, 3);
    expect(s.nonFinite).toBe(false);
  });

  it('detecta NaN', () => {
    const { state, paper } = make(4, 4, () => 0);
    state[0] = NaN;
    expect(computeStats(state, paper, 4, 4, 0.005).nonFinite).toBe(true);
  });

  it('sin agua todo es cero', () => {
    const { state, paper } = make(8, 8, () => 0);
    const s = computeStats(state, paper, 8, 8, 0.005);
    expect(s.area).toBe(0);
    expect(s.circularity).toBe(0);
  });
});
