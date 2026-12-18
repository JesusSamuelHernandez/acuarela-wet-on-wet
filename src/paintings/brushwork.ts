import type { Performer, Pt } from './performer';

/** Figura cerrada en fracciones de la hoja (u, v), con v desde arriba. */
export type Shape = [number, number][];

/** Tramos [izquierda, derecha] de la figura a la altura v. */
export function spans(shape: Shape, v: number): [number, number][] {
  const us: number[] = [];
  shape.forEach(([u0, v0], i) => {
    const [u1, v1] = shape[(i + 1) % shape.length];
    if (v0 > v !== v1 > v) us.push(u0 + ((u1 - u0) * (v - v0)) / (v1 - v0));
  });
  us.sort((x, y) => x - y);
  return Array.from({ length: us.length / 2 }, (_, i) => [us[2 * i], us[2 * i + 1]]);
}

export function inside(shape: Shape, u: number, v: number): boolean {
  let odd = false;
  shape.forEach(([u0, v0], i) => {
    const [u1, v1] = shape[(i + 1) % shape.length];
    if (v0 > v !== v1 > v && u < u0 + ((u1 - u0) * (v - v0)) / (v1 - v0)) odd = !odd;
  });
  return odd;
}

/** Ordena los trazos como los recorrería una mano: cada uno, el más cercano al anterior. */
export function nearby(strokes: Pt[][], from: Pt): Pt[][] {
  const rest = [...strokes], out: Pt[][] = [];
  let at = from;
  while (rest.length) {
    let best = 0, dist = Infinity;
    rest.forEach(([q], i) => {
      const d = Math.hypot(q[0] - at[0], q[1] - at[1]);
      if (d < dist) { dist = d; best = i; }
    });
    const [s] = rest.splice(best, 1);
    out.push(s);
    at = s[s.length - 1];
  }
  return out;
}

/** Técnicas comunes a las pinturas: devuelven trazos para `stroke` o `burst`, con el azar del pintor. */
export function brushwork(p: Performer) {
  const jit = (a: number): number => a * (p.rand() - 0.5);
  const pick = (a: number, b: number): number => a + (b - a) * p.rand();

  /** Vaivén que rellena la figura, metido `inset` hacia dentro. Las alturas partidas por un entrante van en `bumps`. */
  const rows = (shape: Shape, dv: number, inset: number): Pt[] => {
    const vs = shape.map(([, v]) => v), pts: Pt[] = [];
    let left = true;
    for (let v = Math.min(...vs) + inset * 0.75; v <= Math.max(...vs) - inset * 0.75; v += dv) {
      const [s, other] = spans(shape, v);
      if (!s || other || s[1] - s[0] < 2 * inset) continue;
      const a = s[0] + inset, b = s[1] - inset;
      for (let k = 0; k <= 5; k++) pts.push([a + (b - a) * (left ? k / 5 : 1 - k / 5), v + jit(0.01)]);
      left = !left;
    }
    return pts;
  };

  /** Relleno de los salientes de arriba: un trazo por tramo, sin cruzar los entrantes. */
  const bumps = (shape: Shape, dv: number, inset: number): Pt[][] => {
    const vs = shape.map(([, v]) => v), out: Pt[][] = [];
    let joined = false;
    for (let v = Math.min(...vs) + inset * 0.6; v <= Math.max(...vs); v += dv) {
      const all = spans(shape, v);
      // Y una pasada más bajo el último entrante, que enlaza con el vaivén.
      if (all.length < 2 && (!out.length || joined)) continue;
      joined = all.length < 2;
      for (const [a, b] of all) out.push(b - a > 2 * inset ? [[a + inset, v], [b - inset, v + jit(0.01)]] : [[(a + b) / 2, v]]);
    }
    return out;
  };

  /** Lóbulos a lo largo del contorno: garabatos redondos que asoman distancias distintas. */
  const lobes = (shape: Shape, size: number, keep: (u: number, v: number) => boolean = () => true): Pt[][] => {
    const out: Pt[][] = [];
    const cu = shape.reduce((s, q) => s + q[0], 0) / shape.length, cv = shape.reduce((s, q) => s + q[1], 0) / shape.length;
    let next = 0;
    shape.forEach(([u0, v0], i) => {
      const [u1, v1] = shape[(i + 1) % shape.length];
      const len = Math.hypot(u1 - u0, (v1 - v0) * 1.33);
      for (; next < len; next += size * pick(0.8, 1.9)) {
        const t = next / len, u = u0 + (u1 - u0) * t, v = v0 + (v1 - v0) * t;
        if (!keep(u, v)) continue;
        const d = Math.hypot(u - cu, v - cv), nu = (u - cu) / d, nv = (v - cv) / d, reach = size * pick(-0.7, 0.9);
        out.push([[u - nu * size * 1.8, v - nv * size * 1.4], [u + nu * reach, v + nv * reach * 0.75], [u + nu * reach + jit(size), v + nv * reach * 0.75 + jit(size * 0.8)]]);
      }
      next -= len;
    });
    return out;
  };

  /** Manchas sueltas dentro de una figura: varían el tono mientras está húmeda. */
  const blots = (shape: Shape, n: number, size: number): Pt[][] => {
    const out: Pt[][] = [];
    const us = shape.map((q) => q[0]), vs = shape.map((q) => q[1]);
    for (let tries = 0; out.length < n && tries < 4000; tries++) {
      const u = pick(Math.min(...us), Math.max(...us)), v = pick(Math.min(...vs), Math.max(...vs));
      if (inside(shape, u, v)) out.push([[u, v], [u + jit(size), v + jit(size * 0.7)], [u + jit(size), v + jit(size * 0.7)]]);
    }
    return out;
  };

  /** Hoja con la punta afinada: entra fina, barriga y punta. */
  const leaf = (u: number, v: number, size: number, flat = false): Pt[] => {
    const a = flat ? jit(0.7) + (p.rand() < 0.5 ? Math.PI : 0) : p.rand() * 6.28;
    const du = Math.cos(a) * size, dv = Math.sin(a) * size * 0.75;
    return [[u - du * 0.5, v - dv * 0.5, 0.05], [u - du * 0.15, v - dv * 0.15, 0.62], [u + du * 0.15, v + dv * 0.15, 0.62], [u + du * 0.5, v + dv * 0.5, 0.02]];
  };

  return { jit, pick, rows, bumps, lobes, blots, leaf };
}
