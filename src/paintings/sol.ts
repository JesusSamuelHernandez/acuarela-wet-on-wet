import type { Performer, Script } from './performer';

type Pt = [number, number];
/** Alto/ancho de la hoja: convierte distancias horizontales en verticales (u, v son fracciones). */
const ASPECT = 4 / 3;

/** Perfil de una cordillera: une los puntos (u, v) con curvas suaves y añade un serrado fino. */
const ridge = (pts: Pt[], jag: number) => (u: number): number => {
  let i = 0;
  while (i < pts.length - 2 && u > pts[i + 1][0]) i++;
  const [u0, v0] = pts[i], [u1, v1] = pts[i + 1];
  const t = Math.min(Math.max((u - u0) / (u1 - u0), 0), 1);
  return v0 + (v1 - v0) * t * t * (3 - 2 * t) +
    jag * (Math.sin(u * 97) * 0.5 + Math.sin(u * 211 + 1) * 0.3 + Math.sin(u * 53 + 2) * 0.4);
};

/** Recorre `f` de u0 a u1 (en cualquier sentido). */
const along = (f: (u: number) => number, u0: number, u1: number, dv = 0): Pt[] => {
  const n = Math.max(2, Math.ceil(Math.abs(u1 - u0) / 0.008));
  return Array.from({ length: n + 1 }, (_, i): Pt => {
    const u = u0 + ((u1 - u0) * i) / n;
    return [u, f(u) + dv];
  });
};

const FAR = ridge([[-0.05, 0.46], [0.12, 0.44], [0.22, 0.475], [0.38, 0.495], [0.5, 0.47], [0.62, 0.44],
  [0.72, 0.415], [0.84, 0.365], [0.92, 0.4], [1.05, 0.42]], 0.005);
const MID = ridge([[-0.05, 0.5], [0.08, 0.485], [0.2, 0.525], [0.32, 0.555], [0.45, 0.585], [0.55, 0.6],
  [0.7, 0.56], [0.82, 0.53], [1.05, 0.56]], 0.007);
const NEAR = ridge([[-0.05, 0.53], [0.08, 0.55], [0.18, 0.595], [0.3, 0.635], [0.42, 0.68], [0.5, 0.712]], 0.01);
const ISLE = ridge([[0.76, 0.73], [0.82, 0.69], [0.9, 0.665], [1.05, 0.645]], 0.008);
const SHORE = 0.722;

/**
 * «Sol rojo sobre el lago», pintado en vivo con la app como lo haría una persona: por capas, mojando,
 * cargando color y secando entre una y otra. Dura unos cinco minutos a 60 frames por segundo.
 */
export function* paintSunLake(p: Performer): Script {
  yield* p.wait(60);

  yield* p.palette('clasica');

  // 1. Sol: borde primero y relleno en espiral hacia el centro; en húmedo, toques más cargados abajo.
  const sun: Pt = [0.51, 0.27], R = 0.2;
  const inSun = (r: number, a: number): Pt => [sun[0] + r * Math.cos(a), sun[1] + (r * Math.sin(a)) / ASPECT];
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.03, Agua: 0.03, Carga: 0.0036 });
  const spiral: Pt[] = [];
  for (let a = -1.6; a <= 60; a += 0.09) {
    // Entra en curva desde dentro (sin muesca), da una vuelta por el borde y se cierra hacia el centro.
    const r = R - 0.034 - 0.04 * Math.max(0, -a / 1.6) - Math.max(0, a / (2 * Math.PI) - 1) * 0.026;
    if (r < 0.006) break;
    spiral.push(inSun(r, a - 0.6));
  }
  yield* p.stroke(spiral, 3.2, 0.2);
  yield* p.brushOptions({ Agua: 0.003, Carga: 0.009 });
  for (const [r, a, l] of [[0.13, 2.7, 0.06], [0.08, 2.4, 0.1], [0.1, 0.4, 0.08], [0.12, 1.5, 0.12], [0.02, 0.4, 0.08],
    [0.14, 0.0, 0.03]]) {
    const c = inSun(r, a);
    yield* p.stroke([[c[0] - l / 2, c[1]], [c[0], c[1] + 0.008], [c[0] + l / 2, c[1] - 0.004]], 1.8, 1.5);
  }
  yield* p.wait(90);
  yield* p.dry();

  // 2. Montañas lejanas: agua donde irá la bruma, la cresta con pincel ancho y el color baja hacia lo mojado.
  yield* p.palette('marina');
  yield* p.color('Agua');
  yield* p.brushOptions({ Grosor: 0.055, Agua: 0.012 });
  yield* p.stroke(along(FAR, -0.02, 1.02, 0.085), 5);
  yield* p.color('Azul niebla');
  yield* p.brushOptions({ Grosor: 0.03, Agua: 0.014, Carga: 0.0055 });
  yield* p.stroke(along(FAR, 1.02, -0.02, 0.027), 3.2, 0.2);
  yield* p.brushOptions({ Grosor: 0.045, Carga: 0.002 });
  yield* p.stroke(along(FAR, -0.02, 1.02, 0.055), 4);
  yield* p.wait(70);
  yield* p.dry();

  // 3. Segunda fila, en índigo suave.
  yield* p.color('Agua');
  yield* p.brushOptions({ Grosor: 0.055, Agua: 0.012 });
  yield* p.stroke(along(MID, 1.02, -0.02, 0.085), 5);
  yield* p.color('Índigo');
  yield* p.brushOptions({ Grosor: 0.026, Agua: 0.014, Carga: 0.0042 });
  yield* p.stroke(along(MID, -0.02, 1.02, 0.023), 3, 0.2);
  yield* p.brushOptions({ Grosor: 0.045, Carga: 0.002 });
  yield* p.stroke(along(MID, 1.02, -0.02, 0.052), 4);
  yield* p.wait(70);
  yield* p.dry();

  // 4. Bosque cercano: la mancha en pasadas anchas hasta la orilla y, encima, pinos a golpes finos.
  yield* p.brushOptions({ Grosor: 0.03, Agua: 0.025, Carga: 0.006 });
  let dir = 1;
  for (let dv = 0.028; dv < 0.2; dv += 0.024) {
    let end = 0;
    while (end < 0.5 && NEAR(end) + dv < SHORE - 0.018) end += 0.01;
    if (end < 0.03) break;
    yield* p.stroke(dir > 0 ? along(NEAR, -0.03, end, dv) : along(NEAR, end, -0.03, dv), 3.4);
    dir = -dir;
  }
  yield* p.brushOptions({ Grosor: 0.014, Carga: 0.009 });
  yield* p.stroke([[-0.02, SHORE - 0.008], [0.44, SHORE - 0.006]], 3, 0.3);
  yield* p.brushOptions({ Grosor: 0.0065, Agua: 0.006, Carga: 0.02 });
  for (let u = 0.004; u < 0.47; u += 0.009 + 0.013 * p.rand()) {
    const h = 0.006 + 0.02 * p.rand() * p.rand();
    yield* p.stroke([[u, NEAR(u) - h], [u + 0.003 * (p.rand() - 0.5), NEAR(u) + 0.016 + 0.02 * p.rand()]], 2.6, 0.2);
  }
  yield* p.wait(40);
  yield* p.dry();

  // 5. Reflejos. Bosque: agua y color más flojo, estirado hacia abajo. Sol: rojo aguado en vaivén.
  yield* p.color('Agua');
  yield* p.brushOptions({ Grosor: 0.05, Agua: 0.014 });
  yield* p.stroke([[-0.02, 0.77], [0.4, 0.765], [0.28, 0.8], [-0.02, 0.815], [-0.02, 0.85], [0.1, 0.84]], 5);
  yield* p.color('Índigo');
  yield* p.brushOptions({ Grosor: 0.024, Agua: 0.01, Carga: 0.0042 });
  yield* p.stroke([[-0.02, 0.751], [0.45, 0.747], [0.34, 0.767], [-0.02, 0.772]], 3.4);
  yield* p.brushOptions({ Grosor: 0.01, Agua: 0.004, Carga: 0.0065 });
  for (let u = 0.01; u < 0.43; u += 0.016 + 0.02 * p.rand()) {
    const depth = (SHORE - NEAR(u)) * (0.25 + 0.35 * p.rand());
    yield* p.stroke([[u, 0.755], [u + 0.004 * (p.rand() - 0.5), 0.76 + depth]], 3.2, 0.5);
  }
  yield* p.palette('clasica');
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.034, Agua: 0.016, Carga: 0.002 });
  const glow: Pt[] = [];
  for (let i = 0; i <= 5; i++) {
    const half = 0.17 * Math.sqrt(1 - ((i - 2.5) / 3.2) ** 2), v = 0.81 + i * 0.019, s = i % 2 ? -1 : 1;
    glow.push([0.5 - s * half, v], [0.5, v + 0.004], [0.5 + s * half, v + 0.003]);
  }
  yield* p.stroke(glow, 3, 1.2);
  yield* p.brushOptions({ Grosor: 0.02, Agua: 0.003, Carga: 0.0035 });
  yield* p.stroke([[0.42, 0.84], [0.56, 0.838]], 2, 1.2);
  yield* p.stroke([[0.44, 0.878], [0.6, 0.88]], 2, 1.2);
  yield* p.wait(60);
  yield* p.dry();

  // 6. Isla, tronco y ramas.
  yield* p.palette('marina');
  yield* p.color('Índigo');
  yield* p.brushOptions({ Grosor: 0.026, Agua: 0.022, Carga: 0.0095 });
  dir = 1;
  for (let dv = 0.024; dv < 0.14; dv += 0.021) {
    let start = 0.79;
    while (start < 1 && ISLE(start) + dv > 0.775) start += 0.01;
    if (start > 0.97) break;
    yield* p.stroke(dir > 0 ? along(ISLE, start, 1.03, dv) : along(ISLE, 1.03, start, dv), 3);
    dir = -dir;
  }
  yield* p.brushOptions({ Grosor: 0.0065, Agua: 0.006, Carga: 0.025 });
  for (let u = 0.785; u < 0.995; u += 0.012 + 0.014 * p.rand()) {
    yield* p.stroke([[u - 0.004, ISLE(u) - 0.003 - 0.01 * p.rand()], [u, ISLE(u) + 0.02]], 2.4, 0.3);
  }
  yield* p.wait(20);
  yield* p.dry();
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: 0.0075, Agua: 0.004, Carga: 0.04 });
  yield* p.stroke([[0.95, 0.69], [0.957, 0.63], [0.95, 0.57], [0.935, 0.51]], 1.8, 0.4);
  yield* p.brushOptions({ Grosor: 0.005 });
  const branches: Pt[][] = [
    [[0.955, 0.625], [0.91, 0.595], [0.86, 0.585], [0.81, 0.565]],
    [[0.952, 0.58], [0.975, 0.54], [0.985, 0.49]],
    [[0.94, 0.53], [0.9, 0.505], [0.875, 0.47]],
    [[0.9, 0.592], [0.87, 0.56], [0.85, 0.53]],
    [[0.955, 0.645], [0.9, 0.64], [0.85, 0.625]],
  ];
  for (const b of branches) yield* p.stroke(b, 1.8, 0.5);

  // 7. Muelle con la pluma: largueros, postes y sus reflejos; después, los pájaros.
  yield* p.dock('Pluma');
  yield* p.dock('Pluma'); // el segundo clic cierra su tarjeta
  for (const [u0, u1, v] of [[0.47, 0.86, 0.65], [0.84, 0.45, 0.675], [0.47, 0.81, 0.705]]) {
    yield* p.stroke([[u0, v], [(u0 + u1) / 2, v + 0.001], [u1, v]], 3, 0.2);
  }
  for (const u of [0.5, 0.545, 0.69, 0.74]) yield* p.stroke([[u, 0.64], [u + 0.001, 0.742]], 2.2, 0.2);
  for (const [u0, u1, v] of [[0.47, 0.56, 0.757], [0.54, 0.7, 0.768], [0.66, 0.79, 0.759]]) {
    yield* p.stroke([[u0, v], [u1, v + 0.001]], 3.4, 0.3);
  }
  for (const [u, v] of [[0.2, 0.39], [0.235, 0.397], [0.262, 0.383], [0.292, 0.391], [0.217, 0.413], [0.268, 0.409]]) {
    yield* p.stroke([[u - 0.011, v - 0.005], [u - 0.004, v - 0.004], [u, v], [u + 0.005, v - 0.005], [u + 0.012, v - 0.004]], 1.2, 0);
  }

  // 8. Hojas: toques cortos de pincel y gotas con el gotero, en la copa y en su reflejo.
  yield* p.palette('clasica');
  yield* p.dock('Pincel');
  yield* p.dock('Pincel');
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.0075, Agua: 0.008, Carga: 0.014 });
  const clusters: number[][] = [
    [0.87, 0.48, 0.055, 0.024, 12], [0.95, 0.5, 0.04, 0.035, 12], [0.8, 0.562, 0.055, 0.018, 9], [0.9, 0.565, 0.055, 0.022, 8],
    [0.86, 0.622, 0.045, 0.012, 5], [0.97, 0.44, 0.03, 0.02, 4],
  ];
  const spot = ([cu, cv, su, sv]: number[]): Pt => {
    const a = p.rand() * 2 * Math.PI, r = Math.sqrt(p.rand());
    return [cu + r * su * Math.cos(a), cv + r * sv * Math.sin(a)];
  };
  // Follaje: garabatos cortos e irregulares, no puntos sueltos.
  const scribble = (c: number[], size: number, flat: number): Pt[] => {
    let [u, v] = spot(c);
    const pts: Pt[] = [[u, v]];
    const n = 1 + Math.floor(4 * p.rand());
    for (let i = 0; i < n; i++) {
      u += size * (p.rand() - 0.5);
      v += size * flat * (p.rand() - 0.5);
      pts.push([u, v]);
    }
    return pts;
  };
  for (const c of clusters) for (let i = 0; i < c[4]; i++) yield* p.stroke(scribble(c, 0.045, 0.6), 1.7, 0.8);
  for (let i = 0; i < 11; i++) yield* p.stroke(scribble([0.9, 0.85, 0.085, 0.028], 0.06, 0.35), 1.9, 0.8);
  yield* p.brushOptions({ Grosor: 0.005, Carga: 0.01 });
  yield* p.dock('Gotero');
  for (const c of [clusters[0], clusters[2], clusters[1], clusters[3]]) {
    for (let i = 0; i < 2; i++) yield* p.dab(spot(c), 12);
  }
  yield* p.dab([0.87, 0.865], 12);
  yield* p.wait(80);
  yield* p.dry();
  yield* p.wait(60);
}
