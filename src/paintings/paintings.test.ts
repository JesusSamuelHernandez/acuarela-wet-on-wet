import { describe, expect, it } from 'vitest';
import { PALETTE_SETS } from '../color/palettes';
import { PAINTINGS } from '.';
import type { Performer, Pt, Script } from './performer';

/** Pintor de mentira: recorre el guion sin navegador y comprueba cada instrucción. */
function rehearse(script: (p: Performer) => Script): { strokes: number; errors: string[] } {
  const errors: string[] = [];
  let palette = 'clasica', strokes = 0, seed = 11;
  const check = (pts: Pt[]): void => {
    strokes++;
    for (const [u, v] of pts) if (!(u > -0.1 && u < 1.1 && v > -0.1 && v < 1.1)) errors.push(`punto fuera de la hoja: ${u}, ${v}`);
  };
  const RANGES: Record<string, Record<string, [number, number]>> = {
    Pincel: { Grosor: [0.004, 0.1], Agua: [0.001, 0.06], Carga: [0.002, 0.05] },
    Pluma: { Grosor: [0.0015, 0.015] }, Enmascarar: { Grosor: [0.003, 0.06] },
  };
  const fake = {
    rand: () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    *wait() {},
    *dry() {},
    *dock(label: string) { if (!['Pincel', 'Pluma', 'Gotero', 'Relleno', 'Secado', 'Enmascarar'].includes(label)) errors.push(`botón ${label}`); },
    *palette(id: string) { if (!PALETTE_SETS.some((s) => s.id === id)) errors.push(`paleta ${id}`); palette = id; },
    *color(name: string) {
      const set = PALETTE_SETS.find((s) => s.id === palette);
      if (name !== 'Agua' && !set?.colors.some((c) => c.name === name)) errors.push(`${name} no está en ${palette}`);
    },
    *brushOptions(o: Record<string, number>) { yield* this.options('Pincel', o); },
    *options(tool: string, o: Record<string, number>) {
      const ranges = RANGES[tool];
      for (const [k, x] of Object.entries(o)) if (typeof x === 'number' && !(x >= ranges[k][0] && x <= ranges[k][1])) errors.push(`${k} = ${x} fuera del control`);
    },
    *unmask() {},
    *burst(list: Pt[][]) { list.forEach(check); },
    *stroke(pts: Pt[]) { check(pts); },
    *dab(p: [number, number]) { check([p]); },
  };
  for (const _ of script(fake as unknown as Performer)) { /* cada yield es un frame */ }
  return { strokes, errors };
}

describe('pinturas de «Dibújame algo»', () => {
  it('tienen identificadores únicos', () => {
    expect(new Set(PAINTINGS.map((p) => p.id)).size).toBe(PAINTINGS.length);
  });
  it.each(PAINTINGS)('$id solo usa colores, controles y puntos válidos', ({ script }) => {
    const { strokes, errors } = rehearse(script);
    expect(errors).toEqual([]);
    expect(strokes).toBeGreaterThan(20);
  });
});
