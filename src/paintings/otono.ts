import type { Performer, Script } from './performer';

type Pt = [number, number];

/** Contorno de la copa (u, v), en el sentido del reloj desde arriba. */
const CROWN: Pt[] = [[0.46, 0.125], [0.55, 0.135], [0.62, 0.17], [0.7, 0.195], [0.745, 0.24], [0.76, 0.29], [0.81, 0.34],
  [0.825, 0.39], [0.875, 0.45], [0.93, 0.51], [0.945, 0.575], [0.9, 0.615], [0.83, 0.645], [0.72, 0.66], [0.6, 0.665],
  [0.48, 0.668], [0.36, 0.655], [0.24, 0.632], [0.16, 0.612], [0.12, 0.57], [0.125, 0.52], [0.12, 0.465], [0.145, 0.415],
  [0.14, 0.36], [0.2, 0.3], [0.255, 0.24], [0.3, 0.195], [0.36, 0.15]];

/** Borde izquierdo y derecho de la copa a la altura v. */
function span(v: number): Pt {
  let lo = 1, hi = 0;
  CROWN.forEach(([u0, v0], i) => {
    const [u1, v1] = CROWN[(i + 1) % CROWN.length];
    if ((v0 - v) * (v1 - v) > 0 || v0 === v1) return;
    const u = u0 + ((u1 - u0) * (v - v0)) / (v1 - v0);
    lo = Math.min(lo, u);
    hi = Math.max(hi, u);
  });
  return [lo, hi];
}

/**
 * «Árboles de otoño con paraguas», pintado en vivo con la app. La copa es mojado sobre mojado: amarillo,
 * rojo que entra en lo húmedo (el naranja sale de la mezcla) y sombras; luego, veladuras, troncos y hojas.
 */
export function* paintAutumn(p: Performer): Script {
  const jit = (a: number): number => a * (p.rand() - 0.5);

  /** Relleno en vaivén de la copa entre dos alturas, metido `inset` hacia dentro. */
  const rows = (v0: number, v1: number, dv: number, inset: number): Pt[] => {
    const pts: Pt[] = [];
    let left = true;
    for (let v = v0; v <= v1; v += dv) {
      const [lo, hi] = span(v), a = lo + inset, b = hi - inset, n = 6;
      for (let k = 0; k <= n; k++) {
        const t = left ? k / n : 1 - k / n;
        pts.push([a + (b - a) * t, v + jit(0.012)]);
      }
      left = !left;
    }
    return pts;
  };

  /** Racimo de hojas: garabato redondeado que deja un borde lobulado. */
  function* clump(u: number, v: number, size: number, speed = 2.2): Script {
    const pts: Pt[] = [];
    const a0 = p.rand() * 6.28, n = 7;
    for (let i = 0; i <= n; i++) {
      const a = a0 + i * 1.9, r = size * (0.45 + 0.55 * p.rand());
      pts.push([u + r * Math.cos(a), v + r * 0.7 * Math.sin(a)]);
    }
    yield* p.stroke(pts, speed, 0.8);
  }

  /** Lóbulos del borde de la copa entre las alturas v0 y v1 (por los dos lados). */
  function* fringe(v0: number, v1: number, size: number): Script {
    for (let i = 0; i < CROWN.length; i++) {
      const [a, b] = [CROWN[i], CROWN[(i + 1) % CROWN.length]];
      for (const t of [0.2, 0.7]) {
        const u = a[0] + (b[0] - a[0]) * t, v = a[1] + (b[1] - a[1]) * t;
        if (v < v0 || v >= v1) continue;
        // Cada lóbulo sale de la copa una distancia distinta: el contorno queda irregular.
        const out = 0.07 * p.rand() - 0.01;
        const x = u + (u - 0.5) * out, y = v + (v - 0.42) * out;
        yield* p.stroke([[u + (0.5 - u) * 0.1, v + (0.42 - v) * 0.1], [x, y], [x + jit(size * 2.4), y + jit(size * 1.6)]], 2.2, 0.6);
      }
    }
  }

  yield* p.wait(60);

  // 1. Copa, mojado sobre mojado. Amarillo arriba y en el centro.
  yield* p.palette('otono');
  yield* p.color('Gutagamba');
  yield* p.brushOptions({ Grosor: 0.045, Agua: 0.02, Carga: 0.006 });
  yield* p.stroke(rows(0.17, 0.64, 0.037, 0.05), 4.8);
  yield* p.brushOptions({ Grosor: 0.02, Agua: 0.015, Carga: 0.005 });
  yield* fringe(0, 0.4, 0.02);
  // El rojo entra aguado en el amarillo (naranja) y se carga hacia abajo.
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.04, Agua: 0.012, Carga: 0.002 });
  yield* p.stroke(rows(0.34, 0.5, 0.04, 0.05), 4.6);
  yield* p.brushOptions({ Grosor: 0.045, Agua: 0.02, Carga: 0.0036 });
  yield* p.stroke(rows(0.49, 0.64, 0.034, 0.05), 4);
  yield* p.brushOptions({ Grosor: 0.02, Agua: 0.015, Carga: 0.006 });
  yield* fringe(0.4, 1, 0.022);
  // Manchas rojas que se abren en lo húmedo.
  yield* p.brushOptions({ Grosor: 0.028, Agua: 0.003, Carga: 0.006 });
  for (const [u, v, s] of [[0.2, 0.5, 0.05], [0.33, 0.53, 0.06], [0.24, 0.585, 0.05], [0.47, 0.5, 0.05], [0.62, 0.53, 0.06], [0.5, 0.4, 0.03], [0.74, 0.56, 0.05]]) {
    yield* clump(u, v, s);
  }
  // Sombra cálida en la base, entre los troncos.
  yield* p.color('Sepia');
  yield* p.brushOptions({ Grosor: 0.024, Agua: 0.003, Carga: 0.0055 });
  for (const [u, v, s] of [[0.36, 0.625, 0.045], [0.47, 0.6, 0.05], [0.58, 0.615, 0.05], [0.68, 0.63, 0.04], [0.52, 0.645, 0.04]]) yield* clump(u, v, s);
  yield* p.wait(110);
  yield* p.dry();

  // 2. Follaje con el pincel fino casi seco: hojas sueltas dentro de la copa y rompiendo el contorno.
  function* foliage(v0: number, v1: number, inside: number, edge: number): Script {
    const spots: Pt[] = [];
    for (let i = 0; i < inside; i++) {
      const v = v0 + (v1 - v0) * p.rand(), [lo, hi] = span(v);
      spots.push([lo + (hi - lo) * (0.06 + 0.88 * p.rand()), v]);
    }
    const rim = CROWN.filter(([, v]) => v >= v0 - 0.04 && v <= v1 + 0.03);
    for (let i = 0; i < edge; i++) {
      const [u, v] = rim[Math.floor(p.rand() * rim.length)], k = 1.02 + 0.09 * p.rand();
      spots.push([0.5 + (u - 0.5) * k + jit(0.06), 0.42 + (v - 0.42) * k + jit(0.04)]);
    }
    // Va al punto más cercano, como una mano que recorre la zona.
    let at: Pt = [0.5, v0];
    while (spots.length) {
      let best = 0;
      spots.forEach((q, i) => { if (Math.hypot(q[0] - at[0], q[1] - at[1]) < Math.hypot(spots[best][0] - at[0], spots[best][1] - at[1])) best = i; });
      at = spots.splice(best, 1)[0];
      let [u, v] = at;
      const pts: Pt[] = [[u, v]], n = 1 + Math.floor(3 * p.rand());
      for (let i = 0; i < n; i++) pts.push([u += jit(0.045), v += jit(0.026)]);
      yield* p.stroke(pts, 1.8, 0.6);
    }
  }
  yield* p.color('Gutagamba');
  yield* p.brushOptions({ Grosor: 0.0095, Agua: 0.005, Carga: 0.011 });
  yield* foliage(0.16, 0.36, 20, 12);
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Carga: 0.0035 });
  yield* foliage(0.29, 0.47, 24, 6);
  yield* p.brushOptions({ Carga: 0.011 });
  yield* foliage(0.44, 0.65, 24, 16);
  yield* p.wait(30);
  yield* p.dry();

  // 3. Suelo: franja de agua con gris muy diluido, más oscura bajo los troncos.
  yield* p.palette('clasica');
  yield* p.color('Agua');
  yield* p.brushOptions({ Grosor: 0.02, Agua: 0.012 });
  yield* p.stroke([[-0.02, 0.808], [0.5, 0.8], [0.96, 0.812]], 4.2, 1);
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: 0.012, Agua: 0.008, Carga: 0.0028 });
  yield* p.stroke([[0, 0.814], [0.2, 0.806], [0.45, 0.812], [0.7, 0.81], [0.92, 0.817]], 3.2, 0.8);
  yield* p.brushOptions({ Grosor: 0.008, Carga: 0.008 });
  yield* p.stroke([[0.3, 0.812], [0.5, 0.817], [0.72, 0.813]], 2.8, 0.8);
  yield* p.wait(30);

  // 4. Troncos con pincel: los dos del centro oscuros, los de fuera más claros.
  yield* p.brushOptions({ Grosor: 0.009, Agua: 0.005, Carga: 0.03 });
  yield* p.stroke([[0.453, 0.812], [0.452, 0.74], [0.45, 0.67], [0.447, 0.6]], 2.2, 0.3);
  yield* p.stroke([[0.558, 0.808], [0.56, 0.74], [0.561, 0.67], [0.566, 0.59]], 2.2, 0.3);
  yield* p.brushOptions({ Grosor: 0.0062, Carga: 0.02 });
  yield* p.stroke([[0.447, 0.6], [0.444, 0.5], [0.442, 0.42]], 2.2, 0.4);
  yield* p.stroke([[0.566, 0.59], [0.567, 0.48], [0.57, 0.36]], 2.2, 0.4);
  yield* p.brushOptions({ Grosor: 0.007, Carga: 0.011 });
  yield* p.stroke([[0.338, 0.79], [0.337, 0.72], [0.334, 0.65], [0.336, 0.57]], 2.2, 0.3);
  yield* p.stroke([[0.654, 0.808], [0.653, 0.74], [0.66, 0.69], [0.676, 0.62]], 2.2, 0.3);

  // 5. Ramas finas con la pluma.
  yield* p.dock('Pluma');
  yield* p.dock('Pluma'); // el segundo clic cierra su tarjeta
  const twigs: Pt[][] = [
    [[0.442, 0.42], [0.438, 0.34], [0.443, 0.26]], [[0.57, 0.36], [0.572, 0.27], [0.562, 0.19]],
    [[0.447, 0.59], [0.415, 0.53], [0.372, 0.48]], [[0.446, 0.56], [0.47, 0.48], [0.498, 0.38]], [[0.452, 0.69], [0.425, 0.672], [0.4, 0.665]],
    [[0.443, 0.46], [0.41, 0.39], [0.36, 0.33]], [[0.566, 0.56], [0.6, 0.48], [0.63, 0.37]], [[0.569, 0.4], [0.605, 0.33], [0.632, 0.29]],
    [[0.562, 0.69], [0.545, 0.675], [0.53, 0.66]], [[0.563, 0.67], [0.6, 0.6], [0.622, 0.55]], [[0.568, 0.44], [0.545, 0.36], [0.538, 0.3]],
    [[0.336, 0.57], [0.332, 0.49], [0.32, 0.42]], [[0.335, 0.64], [0.3, 0.56], [0.285, 0.49]], [[0.334, 0.69], [0.3, 0.665], [0.26, 0.645]], [[0.336, 0.63], [0.36, 0.57]],
    [[0.67, 0.64], [0.655, 0.56], [0.665, 0.5]], [[0.664, 0.67], [0.73, 0.62], [0.79, 0.57]], [[0.7, 0.645], [0.72, 0.59]], [[0.656, 0.71], [0.638, 0.68]],
  ];
  for (const t of twigs) yield* p.stroke(t, 3, 0.8);

  // 6. La persona: abrigo rojo, paraguas gris y piernas a pluma.
  yield* p.stroke([[0.214, 0.782], [0.213, 0.806]], 1.4, 0);
  yield* p.stroke([[0.222, 0.782], [0.223, 0.806]], 1.4, 0);
  yield* p.stroke([[0.217, 0.722], [0.217, 0.75]], 1.6, 0);
  yield* p.dock('Pincel');
  yield* p.dock('Pincel');
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.0085, Agua: 0.004, Carga: 0.026 });
  yield* p.stroke([[0.218, 0.748], [0.214, 0.767], [0.213, 0.781], [0.223, 0.781], [0.22, 0.76]], 1.5, 0.1);
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: 0.0065, Agua: 0.005, Carga: 0.013 });
  yield* p.stroke([[0.178, 0.738], [0.192, 0.729], [0.217, 0.724], [0.242, 0.729], [0.256, 0.738]], 1.5, 0.1);
  yield* p.stroke([[0.192, 0.734], [0.217, 0.731], [0.243, 0.734]], 1.7, 0.1);

  // 7. Reflejos: rayas verticales casi transparentes.
  yield* p.brushOptions({ Grosor: 0.008, Agua: 0.008, Carga: 0.0022 });
  for (const [u, v] of [[0.453, 0.93], [0.558, 0.91], [0.654, 0.925], [0.338, 0.9], [0.218, 0.89]]) yield* p.stroke([[u, 0.832], [u + 0.002, v]], 2.6, 0.8);

  // 8. Hojas: en el aire alrededor de la copa y caídas en el suelo.
  function* leaves(list: Pt[]): Script {
    for (const [u, v] of list) yield* p.stroke([[u, v], [u + jit(0.014), v + jit(0.007)]], 1, 0);
  }
  const ground: Pt[] = Array.from({ length: 24 }, () => [0.03 + 0.92 * p.rand(), 0.835 + 0.1 * p.rand() * p.rand()]);
  const left: Pt[] = [[0.05, 0.54], [0.08, 0.59], [0.1, 0.63], [0.07, 0.71], [0.16, 0.66], [0.13, 0.65], [0.09, 0.5], [0.2, 0.66]];
  const right: Pt[] = [[0.93, 0.47], [0.9, 0.42], [0.96, 0.66], [0.86, 0.7], [0.8, 0.69], [0.94, 0.64], [0.76, 0.68], [0.68, 0.7]];
  yield* p.palette('otono');
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.0062, Agua: 0.005, Carga: 0.016 });
  yield* leaves([...left, ...right, ...ground.sort((a, b) => a[0] - b[0])]);
  yield* p.color('Gutagamba');
  yield* leaves([[0.14, 0.32], [0.17, 0.26], [0.24, 0.19], [0.29, 0.14], [0.38, 0.1], [0.43, 0.09], [0.54, 0.1], [0.66, 0.15], [0.75, 0.19], [0.82, 0.27], [0.86, 0.35], [0.1, 0.4]]);
  yield* p.wait(50);
  yield* p.dry();
  yield* p.wait(60);
}
