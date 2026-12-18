import { describe, expect, it } from 'vitest';
import { TaperedTip, TIP_MIN } from './tip';

/** Trazo recto de `n` frames a `v` texels por frame, con radio 10; devuelve los grosores y el remate. */
function stroke(v: number, n: number, pressure: number | null = null) {
  const t = new TaperedTip();
  t.start();
  const body = [];
  for (let i = 0; i < n; i++) {
    t.frame(v, 15);
    body.push(t.move(i * v, 0, (i + 1) * v, 0, 10, pressure));
  }
  return { body, tail: t.lift(n * v, 0, 10) };
}

describe('punta afinada', () => {
  it('entra fina, se abre y remata en punta, sin saltos de grosor', () => {
    const { body, tail } = stroke(3, 60);
    expect(body[0].wa).toBe(TIP_MIN);
    expect(Math.max(...body.map((s) => s.wb))).toBeGreaterThan(0.9);
    expect(tail.at(-1)!.wb).toBe(0);
    const all = [...body, ...tail];
    for (let i = 1; i < all.length; i++) {
      expect(all[i].wa).toBeCloseTo(all[i - 1].wb, 6);
      expect(all[i].ax).toBeCloseTo(all[i - 1].bx, 6);
    }
    expect(tail.at(-1)!.bx).toBeGreaterThan(180);
  });
  it('a mano rápida adelgaza', () => {
    expect(stroke(15, 40).body.at(-1)!.wb).toBeLessThan(stroke(2, 100).body.at(-1)!.wb * 0.7);
  });
  it('con lápiz manda la presión', () => {
    expect(stroke(3, 60, 0.1).body.at(-1)!.wb).toBeLessThan(0.3);
    expect(stroke(3, 60, 0.8).body.at(-1)!.wb).toBeGreaterThan(0.95);
  });
  it('un toque sin mover engorda despacio y no deja remate', () => {
    const t = new TaperedTip();
    t.start();
    for (let i = 0; i < 60; i++) t.hold(null);
    expect(t.width).toBeGreaterThan(0.95);
    expect(t.lift(0, 0, 10)).toEqual([]);
  });
});
