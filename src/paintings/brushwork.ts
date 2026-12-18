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

  /** Racimo: hojitas juntas que, en húmedo, se funden en una mancha de borde deshojado. */
  const tuft = (u: number, v: number, r: number, n: number, size: number): Pt[][] => Array.from({ length: n }, () => {
    const a = p.rand() * 6.28, d = r * Math.sqrt(p.rand());
    return leaf(u + d * Math.cos(a), v + d * Math.sin(a) * 0.75, size * pick(0.6, 1.3));
  });

  /** Borde deshojado: racimos a lo largo del contorno, cada `gap`. */
  const fringe = (shape: Shape, gap: number, r: number, n: number, size: number): Pt[][] => shape.flatMap(([u0, v0], i) => {
    const [u1, v1] = shape[(i + 1) % shape.length];
    const steps = Math.max(1, Math.round(Math.hypot(u1 - u0, (v1 - v0) * 1.33) / gap));
    return Array.from({ length: steps }, (_, k) => {
      const t = (k + p.rand()) / steps;
      return tuft(u0 + (u1 - u0) * t + jit(r), v0 + (v1 - v0) * t + jit(r * 0.75), r * pick(0.4, 1), n, size);
    }).flat();
  });

  return { jit, pick, rows, bumps, lobes, blots, leaf, tuft, fringe };
}

/** Punto de una rama en píxeles de la referencia: x, y y grosor (diámetro). */
export type Knot = [number, number, number];

/**
 * Encaja una imagen de otras proporciones en la hoja 3:4 sin deformarla: el ancho de la hoja equivale a
 * `width` píxeles, con (`left`, `top`) en la esquina. Así se calca en píxeles y lo que sobra es margen.
 */
export function framing(left: number, top: number, width: number) {
  const at = (x: number, y: number): [number, number] => [(x - left) / width, (y - top) / ((width * 4) / 3)];
  const shape = (px: [number, number][]): Shape => px.map(([x, y]) => at(x, y));
  /** Trazo de punta afinada con el grosor en píxeles, para un pincel de radio `grosor`. */
  const limb = (knots: Knot[], grosor: number): Pt[] => knots.map(([x, y, d]): Pt => {
    const w = d / 2 / width / grosor;
    return [...at(x, y), Math.min(1, Math.max(0.01, (w - 0.12) / 1.32))];
  });
  return { at, shape, limb };
}

/** Redondea una figura (o un recorrido abierto) pasando por sus puntos: curva de Catmull-Rom. */
export function smooth(pts: [number, number][], closed = true, n = 4): [number, number][] {
  const m = pts.length, q = (i: number): [number, number] => pts[closed ? (i + m) % m : Math.min(Math.max(i, 0), m - 1)];
  const out: [number, number][] = [];
  for (let i = 0; i < (closed ? m : m - 1); i++) {
    const [a, b, c, d] = [q(i - 1), q(i), q(i + 1), q(i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n, f = (j: 0 | 1): number => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  }
  if (!closed) out.push(pts[m - 1]);
  return out;
}
