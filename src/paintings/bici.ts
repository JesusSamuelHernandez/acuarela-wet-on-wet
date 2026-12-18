import { brushwork, framing, nearby, type Knot, type Shape } from './brushwork';
import type { Performer, Pt, Script } from './performer';

/** La referencia es cuadrada (236×236): arriba sigue la enredadera y abajo, el suelo. */
const TOP = -52, W = 236, BOTTOM = TOP + (W * 4) / 3;
const { at, shape, limb } = framing(0, TOP, W);
type XY = [number, number];

const FRONT = { x: 54.5, y: 173, rx: 32, ry: 37 }, REAR = { x: 178.5, y: 181, rx: 35.5, ry: 38 };
const arc = ({ x, y, rx, ry }: typeof FRONT, from: number, to: number, n: number, d: number, grow = 0): Knot[] => Array.from({ length: n + 1 }, (_, i): Knot => {
  const a = from + ((to - from) * i) / n;
  return [x + (rx + grow) * Math.cos(a), y + (ry + grow) * Math.sin(a), d];
});

/** Cuadro, horquilla y guardabarros (verdes), con su grosor en píxeles. */
const FRAME: Knot[][] = [
  [[82, 117, 4.5], [78, 130, 4.8], [73, 142, 5]],
  [[73, 139, 5], [70, 153, 4.6], [66, 164, 4], [59, 171, 3.2], [53, 175, 2.6]],
  [[82, 120, 3.4], [95, 139, 3.4], [106, 156, 3.4], [114, 163.5, 3.4], [121, 165.5, 3.4], [131, 165.5, 3.2]],
  [[76, 131, 4.2], [97, 154, 4.2], [112, 171, 4], [123, 184, 3.6]],
  [[146, 131, 3.8], [137, 155, 3.8], [127, 183, 3.8]],
  [[146, 133, 3], [160, 157, 3], [175, 183, 3]],
  [[126, 185.5, 3.4], [150, 186.5, 3], [175, 184, 2.8]],
  [[52, 132.5, 2], [60, 133, 4], [69, 137.5, 4]],
  [[75, 142, 3.4], [83, 151, 3.8], [89.5, 166, 3.8], [91, 187, 1.6]],
  [[141, 170, 2], [145, 157, 3.4], [155, 146, 4], [170, 140.5, 4.4], [185, 140.5, 4.4], [198, 145, 4.4], [208, 153, 4.2], [213, 162, 3]],
];
const CHROME: Knot[][] = [
  [[88, 95, 2.6], [82, 92, 2.6], [76, 92, 2.4], [73.5, 96, 2.4], [78, 101, 2.2], [87, 102, 2.2], [95, 99, 2.2], [104, 95.5, 2.4], [117, 99, 2.2]],
  [[87, 103, 2.4], [82.5, 116, 2.4]], [[155, 137, 1.6], [175, 135.2, 1.8], [195, 134, 1.8], [199.5, 138, 1.6], [199, 144, 1.4]], [[125, 185, 2.4], [112, 199, 2]],
];
const SADDLE: Shape = shape([[131, 112], [138, 110.5], [150, 113], [160, 111], [163.5, 114], [159, 119], [150, 120.5], [140, 119], [132, 116]]);
const LAMP: Knot[] = [[214, 163, 3], [217, 170, 5], [221, 181, 2.5]];

/** Racimos de la enredadera que cuelga: centro, medias anchuras y cuántas matas. */
const VINES: [number, number, number, number, number][] = [
  [60, -28, 64, 20, 40], [178, -28, 60, 20, 36], [20, 4, 16, 10, 7], [110, 2, 14, 9, 7], [218, 30, 14, 26, 14], [55, 8, 34, 16, 26], [38, 28, 12, 12, 9], [76, 32, 10, 18, 13], [79, 58, 5, 12, 5], [46, 52, 4, 7, 3], [138, 16, 16, 16, 15], [140, 38, 10, 8, 5], [140, 55, 3, 6, 2],
  [183, 18, 22, 18, 24], [172, 38, 10, 10, 8], [188, 55, 18, 14, 15], [192, 82, 12, 14, 10], [196, 104, 6, 12, 6],
];

/** «Bicicleta en el muro naranja»: cuadro y hojas claras reservados con máscara; muro por veladuras. */
export function* paintBicycle(p: Performer): Script {
  const { jit, pick, rows, blots, leaf, tuft } = brushwork(p);
  const box = (x0: number, y0: number, x1: number, y1: number): Shape => shape([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
  const line = (pts: XY[]): Pt[] => pts.map(([x, y]) => at(x, y));

  yield* p.wait(60);

  // 1. Reserva: cuadro, manillar, sillín, faro y las hojas claras de la enredadera.
  const passes = (k: Knot[], g: number): Pt[][] => { // la máscara no tiene presión: se repasa según el grosor
    const d = k.reduce((s, q) => s + q[2], 0) / k.length, off = Math.max(0, d / 2 - g * W);
    return off < 0.3 ? [line(k.map(([x, y]): XY => [x, y]))] : [-off, off].map((o) => k.map(([x, y], i) => {
      const a = k[Math.max(0, i - 1)], b = k[Math.min(k.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return at(x - ((b[1] - a[1]) / l) * o, y + ((b[0] - a[0]) / l) * o);
    }));
  };
  yield* p.options('Enmascarar', { Grosor: 0.0055 });
  for (const k of FRAME.slice(0, 5)) for (const s of passes(k, 0.0055)) yield* p.stroke(s, 3.4, 0);
  yield* p.burst(FRAME.slice(5).flatMap((k) => passes(k, 0.0055)), { rate: 0.15 });
  yield* p.options('Enmascarar', { Grosor: 0.0042 });
  for (const k of CHROME) yield* p.stroke(line(k.map(([x, y]): XY => [x, y])), 3.4, 0);
  yield* p.burst([line(LAMP.map(([x, y]): XY => [x - 0.6, y])), line(LAMP.map(([x, y]): XY => [x + 0.8, y]))], { rate: 0.2 });
  const foliage = (k: number): [number, number][] => VINES.flatMap(([cx, cy, rx, ry, n]) => Array.from({ length: Math.round(n * k) }, (): XY => {
    const a = p.rand() * 6.28, r = Math.sqrt(p.rand());
    return at(cx + rx * r * Math.cos(a), cy + ry * r * Math.sin(a));
  }));
  const light = foliage(1.5);
  yield* p.options('Enmascarar', { Grosor: 0.006 });
  yield* p.burst(nearby(light.flatMap(([u, v]) => Array.from({ length: 2 }, (): Pt[] => { const x = u + jit(0.026), y = v + jit(0.02); return [[x, y], [x + jit(0.014), y + jit(0.012)]]; })), [0.1, 0.1]), { rate: 1.2 });

  // 2. Muro: gutagamba en todo, rojo que entra en húmedo y manda hacia la derecha.
  const wall = box(-6, TOP - 4, W + 6, 206);
  yield* p.palette('clasica');
  yield* p.color('Gutagamba');
  yield* p.brushOptions({ Grosor: 0.06, Agua: 0.016, Carga: 0.011, Punta: false });
  yield* p.stroke(rows(wall, 0.055, 0.03), 8, 1);
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.055, Agua: 0.006, Carga: 0.0052 });
  yield* p.stroke(line([[-4, 20], [60, 0], [240, 10], [240, 40], [70, 35], [60, 75], [240, 70], [240, 105], [110, 105], [0, 110], [60, 130], [240, 135], [240, 170], [100, 165], [130, 195], [240, 198]]), 8, 1.5);
  yield* p.brushOptions({ Grosor: 0.04, Agua: 0.004, Carga: 0.0085 });
  yield* p.burst(nearby([...blots(box(95, 10, 160, 60), 8, 0.12), ...blots(box(160, 50, W, 195), 18, 0.12), ...blots(box(40, 20, 95, 60), 3, 0.1)], at(100, 30)), { hands: 2, speed: 4 });
  // 3. Pinceladas sueltas sobre el muro aún húmedo: textura de pared vieja, sin bordes.
  const daubs = (b: Shape, n: number): Pt[][] => nearby(blots(b, n, 0.01).map(([q]): Pt[] => { const l = pick(0.02, 0.06), a = jit(1.6); return [q, [q[0] + Math.cos(a) * l, q[1] + Math.sin(a) * l]]; }), b[0] as Pt);
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.026, Agua: 0.003, Carga: 0.007 });
  yield* p.burst([...daubs(box(160, 30, W, 195), 46), ...daubs(box(90, 15, 160, 120), 22)], { hands: 4, speed: 4 });
  yield* p.color('Gutagamba');
  yield* p.brushOptions({ Grosor: 0.024, Carga: 0.014 });
  yield* p.burst(daubs(box(0, 40, 110, 200), 34), { hands: 4, speed: 4 });
  yield* p.color('Siena tostada');
  yield* p.brushOptions({ Grosor: 0.03, Agua: 0.003, Carga: 0.008 });
  yield* p.burst([...daubs(box(150, 160, 208, 205), 9), ...daubs(box(195, 60, W, 190), 8), ...daubs(box(100, 98, 112, 130), 3), ...daubs(box(60, 180, 140, 204), 8)], { hands: 3, speed: 4 });
  yield* p.wait(12);
  yield* p.dry();

  // 4. Suelo: ocre claro, más cálido al fondo, y la sombra de la bicicleta.
  const ground = box(-6, 203, W + 6, BOTTOM + 6);
  yield* p.color('Ocre amarillo');
  yield* p.brushOptions({ Grosor: 0.034, Agua: 0.016, Carga: 0.0065 });
  yield* p.stroke(rows(ground, 0.034, 0.02), 7, 1);
  yield* p.color('Siena tostada');
  yield* p.brushOptions({ Grosor: 0.026, Agua: 0.004, Carga: 0.0026 });
  yield* p.stroke(line([[-4, 205], [80, 207], [160, 206], [240, 208]]), 6, 1);
  yield* p.burst(nearby(Array.from({ length: 16 }, (): Pt[] => { const x = pick(0, 220), y = pick(215, BOTTOM - 4); return line([[x, y], [x + pick(15, 40), y + jit(3)]]); }), at(0, 220)), { hands: 2, speed: 4 });
  yield* p.wait(10);
  yield* p.dry();
  yield* p.color('Sombra tostada');
  yield* p.brushOptions({ Grosor: 0.013, Agua: 0.013, Carga: 0.0095 });
  yield* p.burst([[[28, 209], [60, 212.5], [95, 208]], [[90, 206], [130, 205], [140, 209]], [[108, 213], [128, 214]], [[130, 208], [165, 214], [200, 219], [238, 219]], [[160, 220], [205, 222], [225, 222]], [[60, 214], [82, 214]]].map((s) => line(s as XY[])), { hands: 2, speed: 3 });
  yield* p.color('Violeta dioxazina');
  yield* p.brushOptions({ Grosor: 0.01, Agua: 0.004, Carga: 0.005 });
  yield* p.burst([line([[45, 211], [80, 211]]), line([[150, 213], [215, 220]]), line([[108, 207], [135, 208]])], { hands: 2, speed: 3 });
  yield* p.wait(10);
  yield* p.dry();
  yield* p.unmask();
  yield* p.wait(30);

  // 5. Enredadera: amarillo en los blancos reservados, verde encima y sombra en el fondo.
  yield* p.color('Amarillo hansa');
  yield* p.brushOptions({ Grosor: 0.012, Agua: 0.008, Carga: 0.022, Punta: true });
  yield* p.burst(nearby(light.map(([u, v]) => leaf(u, v, 0.05)), at(40, 0)), { rate: 0.8 });
  yield* p.wait(10);
  yield* p.dry();
  yield* p.color('Verde savia');
  yield* p.brushOptions({ Grosor: 0.024, Agua: 0.012, Carga: 0.016, Punta: false });
  yield* p.burst(nearby([...blots(box(-4, TOP, W + 4, -14), 58, 0.12), ...blots(box(20, -16, 90, 4), 10, 0.08), ...blots(box(118, -16, W, 8), 16, 0.08)], at(0, -40)), { hands: 4, speed: 5 });
  yield* p.brushOptions({ Grosor: 0.016, Agua: 0.009, Carga: 0.018 });
  yield* p.burst(nearby([...daubs(box(84, -6, 108, 14), 7), ...daubs(box(120, -10, 160, 30), 13), ...daubs(box(200, -10, W, 45), 22), ...daubs(box(0, -10, 30, 18), 9), ...daubs(box(185, 60, 205, 100), 5)], at(0, 0)), { hands: 4, speed: 3 });
  yield* p.brushOptions({ Grosor: 0.0095, Agua: 0.006, Carga: 0.014, Punta: true });
  yield* p.burst(nearby(foliage(0.7).map((q): Pt[] => [q]), at(20, 0)).flatMap(([q]) => tuft(q[0], q[1], 0.014, 3, 0.02)), { rate: 0.8 });
  yield* p.wait(10);
  yield* p.dry();
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: 0.016, Agua: 0.009, Carga: 0.02, Punta: false });
  yield* p.burst([...daubs(box(202, -8, W, 40), 16), ...nearby(blots(box(120, TOP, W, -14), 13, 0.07), at(120, -40)), ...nearby(blots(box(10, TOP, 120, -26), 8, 0.07), at(10, -40)), ...daubs(box(145, -4, 165, 22), 5), ...daubs(box(216, 40, W, 62), 4)], { hands: 4, speed: 3 });
  yield* p.color('Sombra tostada');
  yield* p.brushOptions({ Grosor: 0.0065, Agua: 0.004, Carga: 0.026, Punta: true });
  yield* p.burst(nearby(foliage(0.75).map(([u, v]) => leaf(u, v, pick(0.012, 0.026))), at(20, 0)), { rate: 0.6 });
  yield* p.color('Gutagamba');
  yield* p.brushOptions({ Grosor: 0.0085, Carga: 0.026 });
  yield* p.burst(nearby(light.filter((_, i) => i % 2 === 0).map(([u, v]) => leaf(u + jit(0.01), v + jit(0.01), 0.02)), at(20, 0)), { rate: 0.6 });
  yield* p.burst([leaf(...at(93, 43), 0.02), leaf(...at(214, 130), 0.022), leaf(...at(150, 128), 0.016), leaf(...at(30, 70), 0.02)], { rate: 0.2 });
  yield* p.wait(10);
  yield* p.dry();

  // 6. Ruedas: cubierta oscura de una vuelta, llanta clara y radios a pluma.
  yield* p.color('Gris de Payne');
  const t = 0.0125;
  yield* p.brushOptions({ Grosor: t, Agua: 0.003, Carga: 0.026 });
  yield* p.stroke(limb(arc(FRONT, -1.9, 4.45, 44, 3.5), t), 3.4, 0.2);
  yield* p.stroke(limb(arc(REAR, -2.2, 4.15, 44, 4.6), t), 3.4, 0.2);
  yield* p.color('Sombra tostada');
  yield* p.brushOptions({ Grosor: 0.005, Agua: 0.004, Carga: 0.02 });
  yield* p.burst([limb(arc(FRONT, -1.9, 4.45, 44, 1.2, -3.6), 0.005), limb(arc(REAR, -2.2, 4.15, 44, 1.4, -4.4), 0.005)], { rate: 0.1 });
  yield* p.brushOptions({ Grosor: 0.004, Carga: 0.011 });
  const spokes = (w: typeof FRONT, n: number): Pt[][] => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283 + 0.1; return limb([[w.x, w.y, 0.9], [w.x + (w.rx - 4) * Math.cos(a), w.y + (w.ry - 4) * Math.sin(a), 0.5]], 0.004); });
  yield* p.burst([...spokes(FRONT, 14), ...spokes(REAR, 16)], { rate: 0.2 });

  // 7. Transmisión: plato, cadena y pedal.
  yield* p.brushOptions({ Grosor: 0.0105, Agua: 0.005, Carga: 0.034 });
  yield* p.color('Gris de Payne');
  const g = 0.0105;
  const gear = { x: 128, y: 184.5, rx: 11, ry: 11 };
  yield* p.stroke(limb(arc(gear, 0, 6.4, 22, 4.2), g), 2.6, 0);
  yield* p.stroke(limb([[134, 176, 4], [155, 177, 5.4], [180, 180.5, 5]], g), 3, 0.2);
  yield* p.stroke(limb([[130, 196, 2.6], [155, 193, 2.4], [186, 190, 3]], g), 3, 0.2);
  yield* p.burst([limb(arc({ x: 178.5, y: 184, rx: 5, ry: 4.4 }, 0, 6.3, 14, 4), g), limb([[106, 201, 2.5], [109, 200, 4], [112, 200, 2]], g), limb([[52, 175, 3], [55, 177, 3.4]], g)], { rate: 0.15 });
  yield* p.options('Pluma', { Grosor: 0.002, Punta: false });
  yield* p.burst(Array.from({ length: 10 }, (_, i) => line([[128 + 3 * Math.cos(i * 0.63), 184.5 + 3 * Math.sin(i * 0.63)], [128 + 9 * Math.cos(i * 0.63), 184.5 + 9 * Math.sin(i * 0.63)]])), { rate: 0.3 });
  yield* p.wait(10);
  yield* p.dry();

  // 8. Cuadro: verde sobre el blanco reservado; el brillo queda arriba y la sombra, abajo.
  const f = 0.013;
  yield* p.color('Gutagamba');
  yield* p.brushOptions({ Grosor: f, Agua: 0.006, Carga: 0.0075 });
  yield* p.burst(FRAME.map((k) => limb(k.map(([x, y, d]): Knot => [x, y, d * 1.4]), f)), { rate: 0.12 });
  yield* p.color('Verde savia');
  yield* p.brushOptions({ Grosor: f, Agua: 0.006, Carga: 0.022 });
  for (const k of FRAME.slice(0, 5)) yield* p.stroke(limb(k.map(([x, y, d]): Knot => [x, y, d * 1.25]), f), 2.8, 0);
  yield* p.burst(FRAME.slice(5).map((k) => limb(k.map(([x, y, d]): Knot => [x, y, d * 1.25]), f)), { rate: 0.12 });
  yield* p.wait(10);
  yield* p.dry();
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: 0.0062, Agua: 0.004, Carga: 0.02 });
  const under = (k: Knot[], side: number): Pt[] => limb(k.map(([x, y, d], i): Knot => {
    const a = k[Math.max(0, i - 1)], b = k[Math.min(k.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [x - ((b[1] - a[1]) / l) * d * 0.45 * side, y + ((b[0] - a[0]) / l) * d * 0.45 * side, d * 0.28];
  }), 0.0062);
  yield* p.burst([...[0, 1, 2, 3, 6, 7, 9].map((i) => under(FRAME[i], 1)), ...[2, 3, 4, 5, 8].map((i) => under(FRAME[i], -1))], { rate: 0.12 });

  // 9. Manillar, sillín, portabultos y faro.
  yield* p.color('Sombra tostada');
  yield* p.brushOptions({ Grosor: 0.0075, Agua: 0.004, Carga: 0.02 });
  for (const k of CHROME) yield* p.stroke(limb(k.map(([x, y, d]): Knot => [x, y + 0.7, d * 0.6]), 0.0075), 2.6, 0);
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Carga: 0.036 });
  yield* p.burst([limb([[90, 95.5, 2], [85, 93.5, 3], [78, 92, 2]], 0.0075), limb([[106, 96, 2], [112, 97.6, 3], [118, 99.4, 2]], 0.0075), limb([[149.5, 120, 3], [146, 131, 2.6]], 0.0075)], { rate: 0.1 });
  yield* p.brushOptions({ Grosor: 0.0115, Agua: 0.006, Carga: 0.04, Punta: false });
  yield* p.stroke(rows(SADDLE, 0.009, 0.011), 2, 0);
  yield* p.stroke([...SADDLE, SADDLE[0]].map(([u, v]): Pt => [0.623 + (u - 0.623) * 0.88, 0.5302 + (v - 0.5302) * 0.8]), 2, 0);
  yield* p.color('Gutagamba');
  yield* p.brushOptions({ Grosor: 0.011, Agua: 0.006, Carga: 0.018, Punta: true });
  yield* p.stroke(limb([[216, 169, 3], [218.5, 175, 4.4], [221, 181, 2]], 0.011), 2, 0);
  yield* p.wait(10);
  yield* p.dry();

  // 10. Hojas caídas.
  yield* p.color('Siena tostada');
  yield* p.brushOptions({ Grosor: 0.0065, Agua: 0.003, Carga: 0.018 });
  yield* p.burst(nearby(Array.from({ length: 22 }, () => leaf(...at(pick(4, 232), pick(216, BOTTOM - 6)), pick(0.01, 0.02), true)), at(0, 230)), { rate: 0.25 });
  yield* p.wait(40);
  yield* p.dry();
  yield* p.wait(60);
}
