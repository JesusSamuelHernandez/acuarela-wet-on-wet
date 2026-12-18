import { brushwork, nearby, type Shape } from './brushwork';
import type { Performer, Pt, Script } from './performer';

/** Alto/ancho de la hoja: convierte distancias horizontales en verticales (u, v son fracciones). */
const ASPECT = 4 / 3;

/** Perfil de una cordillera: une los puntos (u, v) y añade un serrado fino. */
const ridge = (pts: Shape, jag: number) => (u: number): number => {
  let i = 0;
  while (i < pts.length - 2 && u > pts[i + 1][0]) i++;
  const [u0, v0] = pts[i], [u1, v1] = pts[i + 1];
  const t = Math.min(Math.max((u - u0) / (u1 - u0), 0), 1);
  return v0 + (v1 - v0) * t + jag * (Math.sin(u * 97) * 0.5 + Math.sin(u * 211 + 1) * 0.3 + Math.sin(u * 53 + 2) * 0.4);
};

/** Recorre `f` de u0 a u1 (en cualquier sentido). */
const along = (f: (u: number) => number, u0: number, u1: number, dv = 0): Shape => {
  const n = Math.max(2, Math.ceil(Math.abs(u1 - u0) / 0.008));
  return Array.from({ length: n + 1 }, (_, i): [number, number] => {
    const u = u0 + ((u1 - u0) * i) / n;
    return [u, f(u) + dv];
  });
};

/** Sierras del fondo, con el pico a la derecha. */
const FAR = ridge([[-0.03, 0.475], [0.07, 0.455], [0.13, 0.434], [0.165, 0.443], [0.19, 0.46], [0.23, 0.476], [0.29, 0.475], [0.34, 0.49], [0.385, 0.497],
  [0.47, 0.47], [0.52, 0.472], [0.59, 0.45], [0.66, 0.455], [0.73, 0.42], [0.78, 0.41], [0.82, 0.385], [0.845, 0.368], [0.87, 0.373], [0.9, 0.395],
  [0.92, 0.405], [0.96, 0.404], [1.03, 0.415]], 0.003);
/** Loma baja y pálida de la derecha. */
const LOW = ridge([[0.5, 0.6], [0.57, 0.582], [0.66, 0.568], [0.74, 0.555], [0.85, 0.538], [1.03, 0.53]], 0.003);
/** Ladera media, que baja desde la izquierda. */
const MID = ridge([[-0.03, 0.45], [0.02, 0.445], [0.06, 0.456], [0.1, 0.47], [0.125, 0.485], [0.16, 0.48], [0.2, 0.495], [0.24, 0.515], [0.28, 0.518],
  [0.32, 0.512], [0.38, 0.526], [0.46, 0.545], [0.52, 0.565], [0.57, 0.583], [0.62, 0.605], [0.68, 0.635]], 0.004);
/** Bosque cercano. */
const NEAR = ridge([[-0.03, 0.53], [0.02, 0.545], [0.08, 0.56], [0.14, 0.578], [0.2, 0.592], [0.25, 0.598], [0.3, 0.608], [0.36, 0.614], [0.42, 0.632],
  [0.46, 0.66], [0.49, 0.7]], 0.006);
const SHORE = 0.712;
const ISLE: Shape = [[0.775, 0.752], [0.815, 0.733], [0.85, 0.715], [0.875, 0.688], [0.92, 0.668], [0.97, 0.66], [1.04, 0.65], [1.04, 0.825], [0.93, 0.812], [0.885, 0.79], [0.84, 0.768]];

/**
 * «Sol sobre el lago», pintado en vivo con la app: sol con manchas en húmedo, sierras que se deshacen en
 * bruma (color sobre papel mojado), bosque de pinos por capas, reflejos, muelle y arce rojo.
 */
export function* paintSunLake(p: Performer): Script {
  const { jit, pick, rows, lobes, blots, leaf } = brushwork(p);

  /** Pinos: golpes verticales finos con la base ancha, a lo largo de una cresta. */
  const pines = (f: (u: number) => number, u0: number, u1: number, gap: number, height: number, dv = 0, root = 0.018): Pt[][] => {
    const out: Pt[][] = [];
    for (let u = u0; u < u1; u += gap * pick(0.5, 1.5)) {
      const top = f(u) + dv - height * (0.25 + 0.75 * p.rand() * p.rand());
      out.push([[u, f(u) + dv + root, 0.5], [u + jit(0.003), (top + f(u) + dv) / 2, 0.4], [u + jit(0.002), top, 0.02]]);
    }
    return out;
  };
  /** Estrías verticales que bajan y se pierden: ladera en la bruma o reflejo en el agua. */
  const streaks = (top: (u: number) => number, u0: number, u1: number, gap: number, depth: (u: number) => number): Pt[][] => {
    const out: Pt[][] = [];
    for (let u = u0; u < u1; u += gap * pick(0.5, 1.5)) {
      const v = top(u), d = depth(u) * pick(0.4, 1);
      out.push([[u, v, 0.25], [u + jit(0.004), v + d * 0.5, 0.5], [u + jit(0.004), v + d, 0.04]]);
    }
    return out;
  };

  yield* p.wait(60);
  yield* p.palette('clasica');

  // 1. Sol: borde primero y relleno en espiral; en húmedo, una franja encendida y claros de agua.
  const sun = [0.515, 0.272], R = 0.2;
  const inSun = (r: number, a: number): [number, number] => [sun[0] + r * Math.cos(a), sun[1] + (r * Math.sin(a)) / ASPECT];
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.026, Agua: 0.026, Carga: 0.0034 });
  const spiral: Pt[] = [];
  for (let a = -1.6; a <= 60; a += 0.09) {
    // Entra en curva desde dentro (sin muesca), da una vuelta por el borde y se cierra hacia el centro.
    const r = R - 0.03 - 0.04 * Math.max(0, -a / 1.6) - Math.max(0, a / (2 * Math.PI) - 1) * 0.026;
    if (r < 0.006) break;
    spiral.push(inSun(r, a - 0.6));
  }
  yield* p.stroke(spiral, 4, 0.2);
  yield* p.brushOptions({ Grosor: 0.022, Agua: 0.004, Carga: 0.018 });
  for (const b of [[[0.37, 0.265], [0.42, 0.28], [0.47, 0.272]], [[0.5, 0.262], [0.56, 0.275], [0.62, 0.262]], [[0.42, 0.335], [0.51, 0.35], [0.6, 0.33]]] as Pt[][]) yield* p.stroke(b, 2.4, 1.5);
  const band: Shape = [[0.35, 0.24], [0.45, 0.225], [0.52, 0.2], [0.6, 0.215], [0.67, 0.25], [0.67, 0.29], [0.6, 0.31], [0.5, 0.295], [0.4, 0.31], [0.35, 0.29]];
  const base: Shape = [[0.4, 0.335], [0.5, 0.35], [0.62, 0.33], [0.58, 0.375], [0.5, 0.39], [0.44, 0.375]];
  yield* p.burst(nearby([...blots(band, 12, 0.05), ...blots(base, 7, 0.05)], [0.36, 0.25]), { hands: 2, speed: 3 });
  yield* p.color('Agua');
  yield* p.brushOptions({ Grosor: 0.024, Agua: 0.045 });
  for (const b of [[[0.46, 0.32], [0.52, 0.312]], [[0.45, 0.165], [0.55, 0.155]], [[0.6, 0.2], [0.63, 0.215]]] as Pt[][]) yield* p.stroke(b, 2, 1);
  yield* p.wait(12);
  yield* p.dry();

  // 2. Sierras del fondo: agua donde irá la bruma, la cresta pálida y, en el pico, azul más cargado que baja.
  yield* p.palette('marina');
  yield* p.color('Agua');
  yield* p.brushOptions({ Grosor: 0.05, Agua: 0.014 });
  yield* p.stroke(along(FAR, -0.02, 1.02, 0.075), 6);
  yield* p.color('Azul Prusia');
  yield* p.brushOptions({ Grosor: 0.02, Agua: 0.014, Carga: 0.002 });
  yield* p.stroke(along(FAR, 1.02, -0.02, 0.018), 5, 0.2);
  yield* p.brushOptions({ Grosor: 0.015, Agua: 0.006, Carga: 0.004 });
  yield* p.stroke(along(FAR, 0.46, 0.97, 0.015), 3, 0.4);
  yield* p.brushOptions({ Grosor: 0.016, Agua: 0.003, Carga: 0.0085 });
  const peak: Shape = [[0.8, 0.41], [0.845, 0.385], [0.88, 0.395], [0.93, 0.425], [0.94, 0.45], [0.86, 0.445], [0.78, 0.45], [0.7, 0.47], [0.64, 0.475], [0.72, 0.445]];
  yield* p.burst(nearby(blots(peak, 22, 0.03), [0.65, 0.47]), { hands: 2, speed: 3 });
  yield* p.wait(12);
  yield* p.dry();

  // 3. Loma baja y ladera media: cresta nítida arriba, bruma abajo y estrías que caen en lo húmedo.
  yield* p.color('Agua');
  yield* p.brushOptions({ Grosor: 0.05, Agua: 0.014 });
  yield* p.stroke([...along(LOW, 1.02, 0.6, 0.07), ...along(MID, 0.64, -0.02, 0.07), ...along(MID, -0.02, 0.5, 0.12)], 6);
  yield* p.color('Azul Prusia');
  yield* p.brushOptions({ Grosor: 0.02, Agua: 0.014, Carga: 0.002 });
  yield* p.stroke(along(LOW, 1.02, 0.56, 0.018), 4.5, 0.2);
  yield* p.brushOptions({ Grosor: 0.02, Carga: 0.0046 });
  yield* p.stroke(along(MID, 0.68, -0.02, 0.017), 3.4, 0.2);
  yield* p.brushOptions({ Grosor: 0.034, Agua: 0.008, Carga: 0.002 });
  yield* p.stroke(along(MID, -0.02, 0.62, 0.055), 6, 1);
  yield* p.color('Índigo');
  yield* p.brushOptions({ Grosor: 0.016, Agua: 0.003, Carga: 0.005 });
  yield* p.burst(nearby(blots([...along(MID, 0, 0.5, 0.02), ...along(MID, 0.5, 0, 0.045)], 18, 0.03), [0, 0.47]), { hands: 2, speed: 3 });
  yield* p.wait(12);
  yield* p.dry();
  yield* p.color('Azul Prusia');
  yield* p.brushOptions({ Grosor: 0.0065, Agua: 0.003, Carga: 0.0045, Punta: true });
  yield* p.burst(pines(MID, 0.01, 0.46, 0.0075, 0.03, 0.055, 0.016), { rate: 0.5 });

  // 4. Bosque cercano, primera capa: mancha húmeda que se oscurece hacia la orilla, erizada de pinos.
  const wood: Shape = [...along(NEAR, -0.04, 0.485), [0.49, SHORE], [-0.04, SHORE]];
  yield* p.brushOptions({ Grosor: 0.024, Agua: 0.022, Carga: 0.0048, Punta: false });
  yield* p.stroke(rows(wood, 0.024, 0.02), 5);
  yield* p.color('Índigo');
  yield* p.brushOptions({ Grosor: 0.026, Agua: 0.006, Carga: 0.014 });
  yield* p.stroke([[-0.02, 0.675], [0.15, 0.672], [0.3, 0.682], [0.44, 0.696], [0.25, 0.697], [-0.02, 0.695]], 3.4, 1);
  yield* p.brushOptions({ Grosor: 0.024, Agua: 0.004, Carga: 0.007 });
  yield* p.burst(nearby(blots(wood, 14, 0.06), [0, 0.6]), { hands: 2, speed: 3.5 });
  yield* p.color('Azul Prusia');
  yield* p.brushOptions({ Grosor: 0.0095, Agua: 0.006, Carga: 0.011, Punta: true });
  yield* p.burst(pines(NEAR, -0.01, 0.48, 0.006, 0.042), { rate: 0.5 });
  yield* p.wait(12);
  yield* p.dry();
  // Más pinos, de distinta altura y más oscuros cuanto más cerca de la orilla.
  yield* p.color('Índigo');
  yield* p.brushOptions({ Grosor: 0.01, Agua: 0.006, Carga: 0.007 });
  yield* p.burst(pines((u) => NEAR(u) * 0.75 + SHORE * 0.25 + 0.008 * Math.sin(u * 31), -0.01, 0.46, 0.009, 0.05, 0.006, 0.03), { rate: 0.5 });
  yield* p.brushOptions({ Carga: 0.015 });
  yield* p.burst(pines((u) => NEAR(u) * 0.4 + SHORE * 0.6 + 0.008 * Math.sin(u * 23 + 1), -0.01, 0.45, 0.0075, 0.05, 0.006, 0.034), { rate: 0.5 });
  yield* p.brushOptions({ Grosor: 0.013, Agua: 0.012, Carga: 0.014, Punta: false });
  yield* p.stroke([[-0.02, SHORE - 0.012], [0.2, SHORE - 0.011], [0.4, SHORE - 0.008], [0.485, SHORE - 0.006]], 3, 0.3);
  yield* p.wait(12);
  yield* p.dry();

  // 5. Reflejo del bosque: agua, color flojo y estrías que terminan deshilachadas.
  const deep = (u: number): number => Math.max(0.03, 0.135 - 0.25 * Math.max(0, u - 0.13));
  yield* p.color('Agua');
  yield* p.brushOptions({ Grosor: 0.03, Agua: 0.012 });
  yield* p.stroke([[-0.02, 0.745], [0.42, 0.74], [0.34, 0.77], [-0.02, 0.78], [-0.02, 0.815], [0.24, 0.8], [0.14, 0.835], [-0.02, 0.845]], 6);
  yield* p.color('Azul Prusia');
  yield* p.brushOptions({ Grosor: 0.02, Agua: 0.01, Carga: 0.0045 });
  yield* p.stroke([[-0.02, 0.73], [0.43, 0.731], [0.32, 0.752], [-0.02, 0.76], [-0.02, 0.79], [0.24, 0.78], [0.12, 0.81], [-0.02, 0.818]], 4.5);
  yield* p.color('Índigo');
  yield* p.brushOptions({ Grosor: 0.014, Agua: 0.004, Carga: 0.009 });
  yield* p.stroke([[-0.02, 0.726], [0.2, 0.727], [0.42, 0.724]], 3, 0.6);
  yield* p.brushOptions({ Grosor: 0.0115, Agua: 0.003, Carga: 0.0065, Punta: true });
  yield* p.burst(streaks(() => SHORE + 0.004, -0.01, 0.47, 0.0065, deep), { rate: 0.5 });

  // Reflejo del sol: rojo muy aguado sobre papel mojado, con toques más vivos.
  yield* p.palette('clasica');
  yield* p.color('Agua');
  yield* p.brushOptions({ Grosor: 0.04, Agua: 0.014, Punta: false });
  yield* p.stroke([[0.36, 0.79], [0.66, 0.785], [0.68, 0.82], [0.36, 0.825], [0.38, 0.86], [0.66, 0.86], [0.6, 0.89], [0.42, 0.885]], 6);
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.026, Agua: 0.01, Carga: 0.0026 });
  const glow: Shape = [[0.39, 0.78], [0.5, 0.765], [0.62, 0.775], [0.7, 0.805], [0.7, 0.85], [0.64, 0.895], [0.52, 0.91], [0.4, 0.895], [0.34, 0.85], [0.33, 0.81]];
  yield* p.stroke(rows(glow, 0.022, 0.035), 4.5, 1.5);
  yield* p.brushOptions({ Grosor: 0.014, Agua: 0.004, Carga: 0.006 });
  const ripples: Pt[][] = Array.from({ length: 16 }, (): Pt[] => {
    const v = pick(0.8, 0.9), u = pick(0.4, 0.62), l = pick(0.02, 0.07);
    return [[u - l, v], [u, v + jit(0.006)], [u + l, v + jit(0.004)]];
  });
  yield* p.burst(nearby(ripples, [0.4, 0.8]), { hands: 2, speed: 3 });
  yield* p.wait(20);
  yield* p.dry();

  // 6. Isla: silueta oscura con la orilla de matas.
  yield* p.palette('marina');
  yield* p.color('Índigo');
  yield* p.brushOptions({ Grosor: 0.02, Agua: 0.012, Carga: 0.026 });
  yield* p.stroke(rows(ISLE, 0.02, 0.02), 3.4);
  yield* p.brushOptions({ Grosor: 0.0075, Agua: 0.005, Carga: 0.032 });
  yield* p.burst(lobes(ISLE, 0.012, (u) => u < 1.01), { hands: 3, speed: 2.5 });
  yield* p.brushOptions({ Grosor: 0.007, Punta: true });
  yield* p.burst(Array.from({ length: 34 }, (_, i) => {
    const t = (i / 34) * 5.99, k = Math.floor(t), [a, b] = [ISLE[k], ISLE[k + 1]];
    return leaf(a[0] + (b[0] - a[0]) * (t - k) + jit(0.01), a[1] + (b[1] - a[1]) * (t - k) - pick(0, 0.012), pick(0.01, 0.018));
  }), { rate: 0.4 });
  yield* p.wait(12);
  yield* p.dry();

  // 7. Muelle: tablas y postes con la punta afinada; las rayas del agua y los reflejos, más finos.
  yield* p.brushOptions({ Grosor: 0.0085, Agua: 0.003, Carga: 0.028 });
  yield* p.stroke([[0.462, 0.67, 0.35], [0.7, 0.671, 0.42], [0.92, 0.67, 0.35]], 3.4, 0.2);
  yield* p.stroke([[1, 0.65, 0.2], [0.75, 0.649, 0.25], [0.475, 0.65, 0.2]], 3.4, 0.2);
  for (const [u, a, b, w] of [[0.495, 0.662, 0.735, 0.45], [0.535, 0.645, 0.75, 0.45], [0.62, 0.67, 0.755, 0.45], [0.705, 0.64, 0.76, 0.62], [0.748, 0.64, 0.755, 0.55], [0.81, 0.67, 0.73, 0.35]]) {
    yield* p.stroke([[u, a, w], [u + 0.0005, (a + b) / 2, w], [u + 0.001, b, w * 0.6]], 2.4, 0.2);
  }
  const thin: Pt[][] = [
    [[0.44, 0.685, 0.12], [0.88, 0.686, 0.15]], [[0.88, 0.695, 0.15], [0.42, 0.694, 0.1]], [[0.78, 0.705, 0.12], [0.86, 0.705, 0.12]],
    [[0.455, 0.744, 0.1], [0.62, 0.745, 0.2], [0.78, 0.746, 0.15]], [[0.8, 0.763, 0.1], [0.65, 0.762, 0.18], [0.515, 0.763, 0.08]], [[0.58, 0.778, 0.06], [0.7, 0.779, 0.1], [0.86, 0.779, 0.12]],
    [[0.75, 0.798, 0.06], [0.88, 0.8, 0.14]],
  ];
  for (const t of thin) yield* p.stroke(t, 4, 0.3);
  yield* p.brushOptions({ Carga: 0.006 });
  yield* p.burst([[0.535, 0.79], [0.62, 0.79], [0.706, 0.795], [0.749, 0.785]].map(([u, v]): Pt[] => [[u, 0.757, 0.4], [u + 0.001, v, 0.1]]), { rate: 0.2 });

  // 8. Arce: tronco que se abre y ramas finas.
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: 0.016, Agua: 0.003, Carga: 0.03 });
  yield* p.stroke([[0.957, 0.685, 0.6], [0.96, 0.65, 0.4], [0.968, 0.61, 0.26], [0.985, 0.57, 0.14], [1, 0.52, 0.04]], 1.8, 0.3);
  yield* p.stroke([[0.945, 0.675, 0.35], [0.915, 0.658, 0.24], [0.88, 0.635, 0.16], [0.868, 0.6, 0.1], [0.866, 0.555, 0.03]], 1.8, 0.3);
  yield* p.options('Pluma', { Grosor: 0.004, Punta: true });
  const branches: Pt[][] = [
    [[0.966, 0.615, 0.6], [0.955, 0.58, 0.35], [0.945, 0.545, 0.05]], [[0.975, 0.59, 0.5], [0.978, 0.53, 0.3], [0.972, 0.47, 0.05]],
    [[0.867, 0.575, 0.5], [0.83, 0.56, 0.3], [0.79, 0.555, 0.2], [0.73, 0.535, 0.05]], [[0.868, 0.59, 0.5], [0.89, 0.56, 0.3], [0.91, 0.535, 0.05]],
    [[0.88, 0.635, 0.5], [0.855, 0.62, 0.3], [0.82, 0.612, 0.05]], [[0.91, 0.655, 0.5], [0.885, 0.66, 0.3], [0.84, 0.66, 0.05]], [[0.905, 0.65, 0.4], [0.905, 0.6, 0.05]],
    [[0.985, 0.565, 0.4], [0.96, 0.53, 0.25], [0.93, 0.525, 0.05]],
  ];
  yield* p.burst(branches, { rate: 0.12 });

  // 9. Pájaros: dos alas por trazo.
  yield* p.options('Pluma', { Grosor: 0.0034 });
  for (const [u, v, s] of [[0.247, 0.388, 1], [0.275, 0.397, 0.9], [0.302, 0.392, -1], [0.327, 0.398, 1], [0.357, 0.387, -1], [0.348, 0.405, 1.1], [0.246, 0.417, -1.1], [0.297, 0.416, 1]]) {
    yield* p.stroke([[u - 0.011 * s, v - 0.001, 0.05], [u - 0.004 * s, v - 0.003, 0.4], [u, v + 0.001, 0.9], [u + 0.004 * s, v - 0.003, 0.5], [u + 0.008 * s, v - 0.007, 0.02]], 1.4, 0);
  }

  // 10. Follaje rojo: racimos de hojas menudas, primero claras y luego más cargadas, y su reflejo.
  yield* p.palette('clasica');
  yield* p.color('Rojo pirrol');
  const clusters: [number, number, number, number, number][] = [
    [0.715, 0.53, 0.035, 0.018, 13], [0.8, 0.548, 0.04, 0.026, 20], [0.905, 0.528, 0.05, 0.018, 20], [0.9, 0.573, 0.06, 0.018, 22],
    [0.98, 0.465, 0.025, 0.03, 13], [0.985, 0.515, 0.025, 0.025, 9], [0.83, 0.608, 0.038, 0.018, 15], [0.87, 0.66, 0.055, 0.011, 13],
  ];
  const tuft = ([cu, cv, su, sv, n]: number[], k: number, size: number): Pt[][] => nearby(Array.from({ length: Math.round(n * k) }, () => {
    const a = p.rand() * 6.28, r = Math.sqrt(p.rand());
    return leaf(cu + r * su * Math.cos(a), cv + r * sv * Math.sin(a), size * pick(0.6, 1.3), p.rand() < 0.5);
  }), [cu - su, cv]);
  yield* p.brushOptions({ Grosor: 0.0105, Agua: 0.003, Carga: 0.0065 });
  for (const l of tuft(clusters[0], 0.4, 0.02)) yield* p.stroke(l, 1.4, 0);
  yield* p.burst(clusters.flatMap((c) => tuft(c, 0.7, 0.021)), { rate: 0.3 });
  yield* p.brushOptions({ Grosor: 0.0068, Agua: 0.002, Carga: 0.018 });
  yield* p.burst(clusters.flatMap((c) => tuft(c, 1.5, 0.013)), { rate: 0.4 });
  // Reflejo: lo mismo, boca abajo y más suelto.
  const mirror = [[0.955, 0.86, 0.05, 0.024, 17], [0.9, 0.855, 0.03, 0.018, 12], [0.81, 0.885, 0.03, 0.013, 10], [0.85, 0.813, 0.02, 0.008, 6], [0.95, 0.9, 0.03, 0.012, 7]];
  yield* p.brushOptions({ Grosor: 0.0095, Agua: 0.003, Carga: 0.009 });
  yield* p.burst(mirror.flatMap((c) => tuft(c, 1.2, 0.019)), { rate: 0.3 });
  yield* p.brushOptions({ Grosor: 0.0055, Agua: 0.002, Carga: 0.018 });
  yield* p.burst([...mirror.flatMap((c) => tuft([c[0], c[1], c[2] * 1.5, c[3] * 1.5, c[4]], 0.6, 0.011)), ...clusters.flatMap((c) => tuft([c[0], c[1], c[2] * 1.5, c[3] * 1.6, c[4]], 0.5, 0.01))], { rate: 0.4 });
  yield* p.wait(40);
  yield* p.dry();
  yield* p.wait(60);
}
