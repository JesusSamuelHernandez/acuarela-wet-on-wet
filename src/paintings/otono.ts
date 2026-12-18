import type { Performer, Pt, Script } from './performer';

type Shape = [number, number][];

/** Contorno de la copa (u, v), en el sentido del reloj desde arriba. */
const CROWN: Shape = [[0.47, 0.115], [0.535, 0.12], [0.6, 0.148], [0.66, 0.175], [0.705, 0.2], [0.745, 0.215], [0.725, 0.255],
  [0.765, 0.29], [0.825, 0.325], [0.8, 0.385], [0.855, 0.435], [0.915, 0.465], [0.95, 0.525], [0.955, 0.585], [0.88, 0.64],
  [0.8, 0.655], [0.7, 0.672], [0.63, 0.678], [0.57, 0.662], [0.5, 0.675], [0.44, 0.66], [0.36, 0.665], [0.3, 0.642], [0.23, 0.615],
  [0.155, 0.618], [0.11, 0.6], [0.115, 0.555], [0.135, 0.52], [0.11, 0.475], [0.14, 0.435], [0.125, 0.38], [0.15, 0.335], [0.215, 0.305],
  [0.26, 0.26], [0.32, 0.22], [0.345, 0.175], [0.41, 0.145]];
/** Follaje naranja: deja ver el amarillo por arriba, con entrantes y salientes. */
const ORANGE: Shape = [[0.15, 0.37], [0.2, 0.315], [0.25, 0.27], [0.3, 0.3], [0.33, 0.345], [0.375, 0.335], [0.39, 0.275], [0.44, 0.245], [0.49, 0.262], [0.515, 0.31],
  [0.555, 0.3], [0.58, 0.245], [0.63, 0.232], [0.67, 0.27], [0.7, 0.34], [0.755, 0.36], [0.83, 0.415], [0.89, 0.46], [0.91, 0.53], [0.84, 0.605], [0.6, 0.62], [0.4, 0.62], [0.19, 0.595],
  [0.13, 0.53], [0.15, 0.47], [0.125, 0.42]];
/** Follaje rojo anaranjado: la mitad de abajo, hasta el borde derecho. */
const SCARLET: Shape = [[0.195, 0.385], [0.28, 0.37], [0.315, 0.42], [0.365, 0.43], [0.39, 0.365], [0.44, 0.335], [0.485, 0.365], [0.5, 0.42], [0.545, 0.425], [0.575, 0.37], [0.63, 0.345],
  [0.67, 0.385], [0.685, 0.44], [0.74, 0.43], [0.825, 0.46], [0.895, 0.475], [0.94, 0.525], [0.935, 0.613], [0.855, 0.653], [0.73, 0.678], [0.6, 0.673], [0.46, 0.673], [0.33, 0.668], [0.185, 0.628],
  [0.115, 0.613], [0.13, 0.53], [0.11, 0.48], [0.165, 0.44]];
/** Rojo profundo: una franja irregular en la parte baja. */
const DEEP: Shape = [[0.15, 0.49], [0.195, 0.445], [0.28, 0.46], [0.315, 0.51], [0.37, 0.515], [0.4, 0.465], [0.455, 0.45], [0.5, 0.49], [0.52, 0.53], [0.575, 0.52], [0.6, 0.46], [0.655, 0.45], [0.69, 0.5],
  [0.75, 0.51], [0.83, 0.49], [0.86, 0.54], [0.83, 0.615], [0.72, 0.675], [0.62, 0.67], [0.55, 0.645], [0.46, 0.665], [0.36, 0.67], [0.28, 0.65], [0.17, 0.615]];
/** Racimos de sombra, los más oscuros. */
const SHADE: Shape[] = [
  [[0.24, 0.56], [0.28, 0.54], [0.33, 0.555], [0.375, 0.595], [0.36, 0.645], [0.3, 0.64], [0.25, 0.61]],
  [[0.45, 0.6], [0.48, 0.565], [0.53, 0.57], [0.56, 0.6], [0.6, 0.585], [0.63, 0.62], [0.58, 0.65], [0.5, 0.65]],
  [[0.66, 0.59], [0.69, 0.555], [0.74, 0.55], [0.775, 0.58], [0.73, 0.64], [0.67, 0.645]],
];

/** Tramos [izquierda, derecha] de la figura a la altura v. */
function spans(shape: Shape, v: number): [number, number][] {
  const us: number[] = [];
  shape.forEach(([u0, v0], i) => {
    const [u1, v1] = shape[(i + 1) % shape.length];
    if (v0 > v !== v1 > v) us.push(u0 + ((u1 - u0) * (v - v0)) / (v1 - v0));
  });
  us.sort((x, y) => x - y);
  return Array.from({ length: us.length / 2 }, (_, i) => [us[2 * i], us[2 * i + 1]]);
}

function inside(shape: Shape, u: number, v: number): boolean {
  let odd = false;
  shape.forEach(([u0, v0], i) => {
    const [u1, v1] = shape[(i + 1) % shape.length];
    if (v0 > v !== v1 > v && u < u0 + ((u1 - u0) * (v - v0)) / (v1 - v0)) odd = !odd;
  });
  return odd;
}

/** Ordena los trazos como los recorrería una mano: cada uno, el más cercano al anterior. */
function nearby(strokes: Pt[][], from: Pt): Pt[][] {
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

/**
 * «Árboles de otoño con paraguas», pintado en vivo con la app. Los blancos se reservan con líquido de
 * enmascarar; la copa son veladuras de borde lobulado, de claro a oscuro y secando entre ellas; encima,
 * troncos, ramas y hojas con la punta afinada. Lo repetitivo va en cámara rápida (`burst`).
 */
export function* paintAutumn(p: Performer): Script {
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

  yield* p.wait(60);

  // 1. Reserva: motitas de papel blanco entre las hojas. Las primeras a mano, el resto en cámara rápida.
  const flecks: Pt[][] = [];
  while (flecks.length < 78) {
    const u = pick(0.12, 0.93), v = 0.2 + 0.46 * Math.sqrt(p.rand());
    if (!inside(CROWN, u, v) || flecks.some(([q]) => Math.hypot(q[0] - u, q[1] - v) < 0.028)) continue;
    const a = jit(1.2), l = pick(0.002, 0.013);
    flecks.push([[u, v], [u + Math.cos(a) * l, v + Math.sin(a) * l], [u + Math.cos(a) * l * 0.5, v + pick(0, 0.004)]]);
  }
  const path = nearby(flecks, [0.45, 0.2]);
  yield* p.options('Enmascarar', { Grosor: 0.0034 });
  for (const f of path.slice(0, 6)) yield* p.stroke(f, 0.6, 0);
  yield* p.burst(path.slice(6), { rate: 0.4 });

  // 2. Primera veladura: toda la copa, amarillo anaranjado muy claro que se calienta hacia abajo.
  yield* p.palette('otono');
  yield* p.color('Gutagamba');
  yield* p.brushOptions({ Grosor: 0.042, Agua: 0.02, Carga: 0.0026 });
  yield* p.stroke(rows(CROWN, 0.037, 0.05), 5.5);
  yield* p.brushOptions({ Grosor: 0.019, Agua: 0.016, Carga: 0.0032 });
  yield* p.burst(lobes(CROWN, 0.027), { hands: 3, speed: 3 });
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.045, Agua: 0.006, Carga: 0.002 });
  yield* p.stroke(rows(CROWN, 0.075, 0.06), 11);
  yield* p.brushOptions({ Grosor: 0.028 });
  yield* p.burst(nearby(blots(CROWN.map(([u, v]) => [0.5 + (u - 0.5) * 0.92, Math.max(v, 0.34)]), 20, 0.07), [0.2, 0.35]), { hands: 2, speed: 3.5 });
  yield* p.wait(12);
  yield* p.dry();

  // 3. Segunda: follaje naranja, con el borde de arriba recortado sobre el amarillo.
  yield* p.color('Gutagamba');
  yield* p.brushOptions({ Grosor: 0.03, Agua: 0.02, Carga: 0.0045 });
  yield* p.burst(bumps(ORANGE, 0.024, 0.03), { hands: 4, speed: 6 });
  yield* p.stroke(rows(ORANGE, 0.031, 0.04), 5.5);
  yield* p.brushOptions({ Grosor: 0.015, Agua: 0.016, Carga: 0.0055 });
  yield* p.burst(lobes(ORANGE, 0.024), { hands: 3, speed: 3 });
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.024, Agua: 0.004, Carga: 0.0038 });
  yield* p.burst(nearby(blots(ORANGE, 34, 0.06), [0.2, 0.3]), { hands: 3, speed: 3.5 });
  yield* p.wait(12);
  yield* p.dry();

  // 4. Tercera: rojo anaranjado, desigual, con claros donde el agua limpia empuja el color.
  yield* p.brushOptions({ Grosor: 0.028, Agua: 0.02, Carga: 0.0024 });
  yield* p.burst(bumps(SCARLET, 0.024, 0.028), { hands: 4, speed: 6 });
  yield* p.stroke(rows(SCARLET, 0.031, 0.038), 5.5);
  yield* p.brushOptions({ Grosor: 0.014, Agua: 0.016, Carga: 0.0034 });
  yield* p.burst(lobes(SCARLET, 0.024), { hands: 3, speed: 3 });
  yield* p.brushOptions({ Grosor: 0.022, Agua: 0.004, Carga: 0.0075 });
  yield* p.burst(nearby(blots(SCARLET, 14, 0.05), [0.2, 0.5]), { hands: 2, speed: 3 });
  yield* p.color('Agua');
  yield* p.brushOptions({ Grosor: 0.026, Agua: 0.045 });
  yield* p.burst(nearby(blots(SCARLET, 10, 0.04), [0.8, 0.45]), { hands: 2, speed: 2.5 });
  yield* p.wait(12);
  yield* p.dry();

  // 5. Cuarta: rojo profundo en la parte baja, con humo violáceo que se abre en lo húmedo.
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.026, Agua: 0.018, Carga: 0.0045 });
  yield* p.burst(bumps(DEEP, 0.024, 0.026), { hands: 4, speed: 6 });
  yield* p.stroke(rows(DEEP, 0.028, 0.035), 5);
  yield* p.brushOptions({ Grosor: 0.013, Carga: 0.006 });
  yield* p.burst(lobes(DEEP, 0.022), { hands: 3, speed: 2.8 });
  yield* p.brushOptions({ Grosor: 0.02, Agua: 0.004, Carga: 0.014 });
  yield* p.burst(nearby(blots(DEEP, 12, 0.05), [0.2, 0.5]), { hands: 2, speed: 3 });
  yield* p.color('Violeta dioxazina');
  yield* p.brushOptions({ Grosor: 0.024, Agua: 0.006, Carga: 0.0042 });
  const smoke: Shape = [[0.4, 0.565], [0.47, 0.545], [0.54, 0.56], [0.6, 0.55], [0.68, 0.56], [0.76, 0.58], [0.7, 0.64], [0.6, 0.65], [0.5, 0.645], [0.42, 0.635]];
  for (const m of nearby(blots(smoke, 7, 0.06), [0.4, 0.6])) yield* p.stroke(m, 2.5, 0.8);
  yield* p.wait(12);
  yield* p.dry();

  // 6. Quinta: racimos de sombra, rojo con tierra oscura.
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.015, Agua: 0.016, Carga: 0.006 });
  yield* p.burst(SHADE.flatMap((m) => [rows(m, 0.02, 0.02), ...lobes(m, 0.018)]), { hands: 3, speed: 3 });
  yield* p.color('Sepia');
  yield* p.brushOptions({ Grosor: 0.018, Agua: 0.004, Carga: 0.014 });
  yield* p.burst(SHADE.flatMap((m) => blots(m, 4, 0.035)), { hands: 2, speed: 2.5 });
  yield* p.wait(12);
  yield* p.dry();

  // 7. Racimos pequeños, casi secos, que rompen los bordes; y las hojas que se desprenden.
  yield* p.color('Gutagamba');
  yield* p.brushOptions({ Grosor: 0.01, Agua: 0.004, Carga: 0.01, Punta: true });
  const around = (n: number, from: number, to: number, spread: number): Pt[][] => {
    const rim = CROWN.filter(([, v]) => v >= from && v <= to), out: Pt[][] = [];
    while (out.length < n) {
      const [u, v] = rim[Math.floor(p.rand() * rim.length)], k = 1.02 + spread * p.rand() * p.rand();
      const x = 0.5 + (u - 0.5) * k + jit(0.05), y = 0.42 + (v - 0.42) * k + jit(0.035);
      if (x < 0.29 && y > 0.68) continue; // el sitio de la persona
      out.push(leaf(x, y, pick(0.007, 0.017)));
    }
    return out;
  };
  const fall = (n: number, from: number, to: number): Pt[][] => nearby(around(n, from, to, 0.42), [0.12, 0.4]);
  yield* p.burst([...fall(26, 0, 0.35), ...nearby(blots(ORANGE, 22, 0.02).map(([q]) => leaf(q[0], q[1], 0.017)), [0.7, 0.3])], { rate: 0.3 });
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.0095, Carga: 0.016 });
  yield* p.burst([...nearby(blots(SCARLET, 46, 0.02).map(([q]) => leaf(q[0], q[1], pick(0.01, 0.02))), [0.2, 0.45]), ...fall(44, 0.36, 1)], { rate: 0.35 });
  yield* p.wait(20);
  yield* p.dry();

  // 8. Se retira la máscara: aparecen los blancos.
  yield* p.unmask();
  yield* p.wait(50);

  // 9. Suelo y arbustos del fondo, casi transparentes, sobre papel húmedo.
  yield* p.palette('clasica');
  yield* p.color('Agua');
  yield* p.brushOptions({ Grosor: 0.034, Agua: 0.012, Punta: false });
  yield* p.stroke([[0.7, 0.79], [1, 0.78], [0.98, 0.75], [0.7, 0.755], [0.42, 0.785], [0.6, 0.78]], 5, 0.8);
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: 0.007, Agua: 0.002, Carga: 0.002, Punta: true });
  const grass = (n: number, a: number, b: number, h: number): Pt[][] => Array.from({ length: n }, (): Pt[] => {
    const u = pick(a, b), top = 0.795 - h * pick(0.4, 1);
    return [[u, 0.8, 0.5], [u + jit(0.012), (0.8 + top) / 2, 0.4], [u + jit(0.04), top, 0.1]];
  });
  yield* p.burst([...nearby(grass(26, 0.38, 0.64, 0.06), [0.38, 0.8]), ...nearby(grass(40, 0.7, 0.99, 0.11), [0.7, 0.8])], { rate: 0.5 });
  yield* p.dry();
  yield* p.brushOptions({ Grosor: 0.017, Agua: 0.016, Carga: 0.002, Punta: false });
  yield* p.stroke([[-0.02, 0.808], [0.15, 0.8], [0.35, 0.803], [0.55, 0.8], [0.72, 0.797], [0.86, 0.805], [1.03, 0.816]], 4, 0.8);
  yield* p.brushOptions({ Grosor: 0.007, Agua: 0.008, Carga: 0.011 });
  yield* p.stroke([[0.3, 0.813], [0.42, 0.818], [0.55, 0.813], [0.7, 0.816], [0.76, 0.812]], 2.6, 0.8);
  yield* p.stroke([[0.44, 0.812], [0.54, 0.809], [0.66, 0.812]], 2.6, 0.5);
  yield* p.wait(20);
  yield* p.dry();

  // 10. Troncos: de la base ancha a la punta fina, dentro de la copa.
  yield* p.brushOptions({ Grosor: 0.016, Agua: 0.003, Carga: 0.026, Punta: true });
  yield* p.stroke([[0.452, 0.814, 0.62], [0.452, 0.79, 0.4], [0.452, 0.72, 0.3], [0.449, 0.655, 0.24], [0.446, 0.56, 0.13], [0.443, 0.47, 0.07], [0.442, 0.4, 0.02]], 2.2, 0.3);
  yield* p.stroke([[0.559, 0.812, 0.6], [0.56, 0.79, 0.4], [0.562, 0.72, 0.31], [0.563, 0.65, 0.24], [0.566, 0.54, 0.14], [0.568, 0.44, 0.08], [0.57, 0.34, 0.02]], 2.2, 0.3);
  yield* p.brushOptions({ Grosor: 0.0135, Carga: 0.008 });
  yield* p.stroke([[0.338, 0.792, 0.55], [0.338, 0.775, 0.28], [0.337, 0.71, 0.18], [0.338, 0.65, 0.12], [0.341, 0.55, 0.04]], 2.2, 0.3);
  yield* p.stroke([[0.655, 0.81, 0.6], [0.654, 0.79, 0.35], [0.653, 0.725, 0.24], [0.664, 0.695, 0.2], [0.69, 0.66, 0.15], [0.735, 0.61, 0.08], [0.79, 0.565, 0.02]], 2.2, 0.3);

  // 11. Ramas con la pluma afinada: las primeras a mano; las más finas, en cámara rápida.
  yield* p.options('Pluma', { Grosor: 0.0042, Punta: true });
  const branches: Pt[][] = [
    [[0.452, 0.7, 0.6], [0.43, 0.675, 0.35], [0.412, 0.667, 0.1]], [[0.45, 0.69, 0.6], [0.472, 0.655, 0.35], [0.485, 0.645, 0.1]],
    [[0.449, 0.62, 0.6], [0.415, 0.56, 0.4], [0.385, 0.5, 0.25], [0.365, 0.445, 0.05]], [[0.447, 0.59, 0.6], [0.468, 0.52, 0.35], [0.485, 0.43, 0.05]],
    [[0.561, 0.71, 0.6], [0.545, 0.685, 0.35], [0.532, 0.67, 0.1]], [[0.562, 0.695, 0.6], [0.585, 0.675, 0.35], [0.598, 0.68, 0.1]],
    [[0.565, 0.57, 0.6], [0.6, 0.5, 0.4], [0.625, 0.43, 0.25], [0.648, 0.35, 0.05]], [[0.569, 0.4, 0.5], [0.6, 0.335, 0.3], [0.632, 0.29, 0.05]],
  ];
  for (const b of branches) yield* p.stroke(b, 2.4, 0.5);
  yield* p.options('Pluma', { Grosor: 0.0028 });
  const twigs: Pt[][] = [
    [[0.337, 0.7, 0.6], [0.31, 0.67, 0.35], [0.262, 0.645, 0.05]], [[0.337, 0.69, 0.6], [0.328, 0.66, 0.3], [0.318, 0.64, 0.05]], [[0.34, 0.65, 0.6], [0.36, 0.59, 0.35], [0.37, 0.53, 0.05]],
    [[0.34, 0.62, 0.5], [0.31, 0.56, 0.3], [0.285, 0.48, 0.05]], [[0.654, 0.72, 0.6], [0.643, 0.69, 0.35], [0.636, 0.665, 0.05]], [[0.672, 0.685, 0.6], [0.677, 0.62, 0.35], [0.68, 0.55, 0.05]],
    [[0.7, 0.65, 0.5], [0.72, 0.64, 0.3], [0.74, 0.6, 0.05]], [[0.442, 0.42, 0.5], [0.438, 0.34, 0.3], [0.434, 0.265, 0.05]], [[0.441, 0.39, 0.5], [0.46, 0.34, 0.3], [0.475, 0.3, 0.05]],
    [[0.443, 0.46, 0.5], [0.415, 0.42, 0.3], [0.405, 0.385, 0.05]], [[0.57, 0.36, 0.5], [0.568, 0.27, 0.3], [0.556, 0.18, 0.05]], [[0.569, 0.275, 0.5], [0.548, 0.24, 0.3], [0.535, 0.21, 0.05]],
    [[0.476, 0.245, 0.4], [0.468, 0.21, 0.3], [0.466, 0.19, 0.05]], [[0.476, 0.245, 0.4], [0.49, 0.215, 0.3], [0.495, 0.185, 0.05]], [[0.36, 0.34, 0.4], [0.34, 0.31, 0.3], [0.325, 0.285, 0.05]],
    [[0.357, 0.35, 0.4], [0.354, 0.325, 0.05]], [[0.625, 0.43, 0.4], [0.665, 0.39, 0.3], [0.69, 0.33, 0.05]], [[0.6, 0.5, 0.4], [0.595, 0.43, 0.05]],
    [[0.565, 0.6, 0.5], [0.61, 0.55, 0.3], [0.635, 0.48, 0.05]], [[0.563, 0.56, 0.4], [0.545, 0.47, 0.3], [0.54, 0.4, 0.05]], [[0.385, 0.5, 0.4], [0.36, 0.48, 0.05]],
    [[0.33, 0.47, 0.4], [0.32, 0.42, 0.3], [0.315, 0.39, 0.05]], [[0.735, 0.46, 0.4], [0.78, 0.41, 0.05]], [[0.735, 0.61, 0.4], [0.75, 0.57, 0.05]], [[0.49, 0.62, 0.4], [0.52, 0.56, 0.05]],
  ];
  yield* p.burst(nearby(twigs, [0.3, 0.65]), { rate: 0.12 });

  // 12. La persona: piernas a pluma, abrigo rojo, paraguas.
  yield* p.stroke([[0.215, 0.785, 0.6], [0.214, 0.806, 0.6]], 1.4, 0);
  yield* p.stroke([[0.222, 0.785, 0.6], [0.222, 0.807, 0.6]], 1.4, 0);
  yield* p.brushOptions({ Grosor: 0.0105, Agua: 0.003, Carga: 0.02 });
  yield* p.stroke([[0.205, 0.809, 0.2], [0.222, 0.81, 0.3], [0.234, 0.809, 0.1]], 1.6, 0);
  yield* p.stroke([[0.218, 0.744, 0.3], [0.218, 0.748, 0.3]], 1, 0);
  yield* p.color('Rojo pirrol');
  yield* p.stroke([[0.218, 0.752, 0.3], [0.215, 0.77, 0.45], [0.214, 0.785, 0.5]], 1.5, 0);
  yield* p.stroke([[0.22, 0.752, 0.3], [0.222, 0.77, 0.45], [0.223, 0.785, 0.5]], 1.5, 0);
  yield* p.stroke([[0.213, 0.755, 0.2], [0.207, 0.772, 0.25]], 1.5, 0);
  yield* p.stroke([[0.224, 0.755, 0.2], [0.23, 0.772, 0.25]], 1.5, 0);
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: 0.0105, Agua: 0.005, Carga: 0.011 });
  yield* p.stroke([[0.177, 0.742, 0.05], [0.192, 0.732, 0.4], [0.217, 0.727, 0.65], [0.242, 0.732, 0.4], [0.258, 0.742, 0.05]], 1.5, 0);
  yield* p.stroke([[0.182, 0.741, 0.1], [0.217, 0.737, 0.3], [0.253, 0.741, 0.1]], 1.7, 0);
  yield* p.stroke([[0.217, 0.725, 0.1], [0.217, 0.718, 0.05]], 1, 0);

  // 13. Reflejos en el suelo mojado: rayas que se afinan hacia abajo.
  yield* p.brushOptions({ Grosor: 0.012, Agua: 0.006, Carga: 0.004 });
  for (const [u, v] of [[0.453, 0.945], [0.559, 0.92], [0.653, 0.925]]) yield* p.stroke([[u, 0.83, 0.45], [u + 0.001, 0.87, 0.25], [u, v, 0.02]], 2.6, 0.5);
  yield* p.brushOptions({ Carga: 0.002 });
  yield* p.stroke([[0.338, 0.83, 0.3], [0.338, 0.91, 0.02]], 2.6, 0.5);
  yield* p.stroke([[0.222, 0.838, 0.4], [0.22, 0.86, 0.6], [0.223, 0.895, 0.05]], 2.2, 0.8);

  // 14. Hojas caídas: rojas y, unas pocas, oscuras.
  const ground = (n: number): Pt[][] => nearby(Array.from({ length: n }, () => {
    const v = 0.835 + 0.11 * p.rand() * p.rand();
    return leaf(pick(0.02, 0.97), v, pick(0.007, 0.012) + (v - 0.835) * 0.11, true);
  }), [0.02, 0.85]);
  yield* p.palette('otono');
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.0072, Agua: 0.003, Carga: 0.018 });
  for (const l of nearby([leaf(0.06, 0.865, 0.018, true), leaf(0.42, 0.885, 0.016, true), leaf(0.79, 0.845, 0.018, true)], [0, 0.86])) yield* p.stroke(l, 1, 0);
  yield* p.burst(ground(26), { rate: 0.25 });
  yield* p.color('Sombra tostada');
  yield* p.brushOptions({ Grosor: 0.0065, Carga: 0.013 });
  yield* p.burst([...ground(14), ...around(16, 0, 1, 0.45)], { rate: 0.22 });
  yield* p.wait(40);
  yield* p.dry();
  yield* p.wait(60);
}
