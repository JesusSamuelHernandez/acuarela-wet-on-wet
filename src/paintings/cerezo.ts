import { brushwork, framing, nearby, type Knot, type Shape } from './brushwork';
import type { Performer, Pt, Script } from './performer';

/** La referencia mide 675×1200: más alta que la hoja, así que lleva margen a los lados. */
const { at, shape, limb } = framing(-122, -25, 937.5);

/** Masas de flores, en el rosa más claro. */
const PALE: Shape[] = [
  [[110, 160], [170, 142], [185, 95], [215, 98], [240, 125], [280, 115], [310, 135], [335, 190], [325, 250], [250, 248], [200, 228], [172, 245], [155, 220], [108, 205], [130, 185]],
  [[305, 88], [335, 80], [350, 40], [385, 35], [410, 70], [430, 115], [470, 60], [505, 48], [525, 80], [570, 102], [575, 150], [588, 190], [578, 213], [540, 195], [485, 203], [450, 240], [500, 248], [528, 290], [492, 315], [440, 298], [400, 275], [330, 290], [285, 250], [300, 150], [345, 130]],
  [[30, 268], [70, 258], [95, 292], [150, 300], [165, 275], [230, 250], [335, 265], [360, 330], [330, 385], [290, 455], [210, 465], [150, 480], [90, 462], [98, 430], [30, 398], [52, 350], [28, 330]],
  [[240, 450], [330, 385], [352, 345], [400, 325], [430, 350], [490, 340], [540, 355], [590, 392], [565, 425], [600, 462], [643, 445], [640, 490], [612, 505], [648, 550], [662, 618], [600, 630], [540, 595], [480, 600], [430, 575], [390, 585], [345, 570], [300, 605], [240, 575], [215, 520]],
  [[105, 490], [215, 465], [255, 560], [300, 620], [345, 680], [290, 692], [240, 732], [200, 785], [178, 838], [145, 822], [140, 770], [105, 768], [35, 798], [22, 780], [50, 745], [25, 718], [90, 705], [132, 680], [98, 630], [150, 592], [112, 570]],
  [[368, 735], [400, 705], [450, 702], [490, 745], [520, 766], [470, 800], [430, 838], [390, 820], [400, 782], [352, 765]],
  [[345, 590], [480, 595], [590, 615], [605, 690], [550, 720], [520, 685], [480, 640], [420, 625], [385, 655], [345, 680]],
].map((m) => shape(m as [number, number][]));
/** Segunda capa: rosa vivo, más recogida. */
const PINK: Shape[] = [
  [[165, 175], [215, 160], [250, 150], [290, 165], [325, 205], [310, 245], [255, 235], [205, 222], [170, 232]],
  [[300, 190], [345, 150], [400, 165], [430, 130], [470, 115], [520, 110], [550, 155], [575, 190], [535, 190], [480, 198], [430, 240], [490, 255], [510, 290], [450, 290], [390, 270], [330, 282], [295, 250]],
  [[55, 335], [110, 315], [170, 320], [230, 300], [290, 290], [335, 320], [330, 370], [285, 430], [215, 450], [150, 450], [105, 430], [60, 395], [75, 365]],
  [[300, 470], [370, 420], [420, 400], [470, 410], [520, 400], [560, 440], [585, 480], [625, 520], [640, 590], [590, 605], [530, 580], [470, 590], [420, 565], [370, 575], [330, 540], [270, 575], [235, 530]],
  [[160, 640], [225, 600], [280, 610], [335, 660], [285, 680], [235, 700], [205, 760], [170, 770], [100, 750], [60, 755], [110, 715], [165, 690]],
  [[400, 745], [450, 730], [490, 760], [450, 795], [420, 812], [405, 785]],
  [[510, 630], [570, 630], [585, 680], [550, 705], [525, 675]],
].map((m) => shape(m as [number, number][]));
/** Tercera: magenta profundo, donde la copa se cierra. */
const DEEP: Shape[] = [
  [[285, 245], [310, 205], [350, 190], [395, 205], [430, 190], [445, 225], [420, 265], [370, 265], [335, 300], [300, 310], [265, 285]],
  [[455, 130], [500, 140], [530, 165], [510, 190], [470, 185], [445, 165]],
  [[85, 420], [140, 400], [190, 405], [240, 385], [270, 410], [260, 445], [205, 435], [150, 445], [100, 440]],
  [[385, 520], [420, 480], [470, 450], [520, 455], [555, 480], [575, 530], [560, 570], [500, 565], [450, 575], [405, 560]],
  [[250, 605], [290, 600], [325, 640], [330, 680], [280, 675], [255, 640]],
  [[150, 745], [200, 735], [225, 750], [190, 775], [160, 770]],
].map((m) => shape(m as [number, number][]));

const SAGE: Shape = shape([[215, 850], [255, 840], [300, 720], [345, 690], [400, 660], [455, 680], [490, 780], [505, 860], [500, 960], [480, 1035], [400, 1040], [240, 1045], [160, 1005], [205, 960], [195, 890]]);
const BUSHES: Shape[] = [
  [[272, 1000], [290, 975], [325, 962], [362, 975], [375, 1010], [370, 1045], [300, 1045], [275, 1030]],
  [[410, 1010], [440, 970], [485, 950], [535, 948], [580, 972], [615, 1000], [618, 1045], [560, 1065], [480, 1070], [425, 1052]],
].map((m) => shape(m as [number, number][]));

/** «Cerezo en flor»: masas de flores por veladuras, tronco retorcido de corteza oscura y matas al pie. */
export function* paintCherry(p: Performer): Script {
  const { jit, pick, rows, bumps, blots, leaf, tuft, fringe } = brushwork(p);
  const fill = (m: Shape, dv: number, inset: number): Pt[][] => [...bumps(m, dv, inset), rows(m, dv, inset)].filter((s) => s.length);

  yield* p.wait(60);

  // 1. Aire del fondo: grises verdosos, casi agua, que respiran detrás del tronco.
  yield* p.palette('clasica');
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: 0.04, Agua: 0.022, Carga: 0.002 });
  yield* p.stroke(rows(SAGE, 0.034, 0.04), 5);
  yield* p.color('Verde savia');
  yield* p.brushOptions({ Grosor: 0.036, Agua: 0.006, Carga: 0.002 });
  yield* p.stroke(rows(SAGE, 0.07, 0.05), 6);
  yield* p.color('Azul cerúleo');
  yield* p.brushOptions({ Grosor: 0.03, Carga: 0.002 });
  for (const s of [[[385, 690], [430, 660], [445, 690]], [[360, 780], [390, 800], [350, 830]]]) yield* p.stroke(s.map(([x, y]) => at(x, y)), 3, 1);
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: 0.012, Agua: 0.014, Carga: 0.002, Punta: true });
  yield* p.burst(fringe(SAGE, 0.03, 0.02, 3, 0.03), { rate: 0.5 });
  yield* p.wait(16);
  yield* p.dry();

  // 2. Primera veladura: rosa clarísimo con el borde deshojado, y coral que entra en húmedo.
  yield* p.color('Rosa quinacridona');
  yield* p.brushOptions({ Grosor: 0.024, Agua: 0.02, Carga: 0.002, Punta: false });
  yield* p.stroke(rows(PALE[3], 0.028, 0.03), 5.5);
  yield* p.burst(PALE.flatMap((m, i) => (i === 3 ? bumps(m, 0.026, 0.028) : fill(m, 0.026, 0.028))), { hands: 4, speed: 6 });
  yield* p.brushOptions({ Grosor: 0.0105, Agua: 0.011, Carga: 0.0021, Punta: true });
  yield* p.burst(PALE.flatMap((m) => fringe(m, 0.019, 0.016, 5, 0.022)), { rate: 1.2 });
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.02, Agua: 0.005, Carga: 0.0036, Punta: false });
  yield* p.burst(PALE.flatMap((m, i) => nearby(blots(m, [7, 12, 11, 13, 12, 4, 4][i], 0.05), m[0])), { hands: 3, speed: 3.5 });
  yield* p.wait(12);
  yield* p.dry();

  // 3. Segunda: rosa vivo, con claros que abre el agua limpia.
  yield* p.color('Rosa quinacridona');
  yield* p.brushOptions({ Grosor: 0.019, Agua: 0.017, Carga: 0.0028 });
  yield* p.stroke(rows(PINK[3], 0.023, 0.026), 5);
  yield* p.burst(PINK.flatMap((m, i) => (i === 3 ? bumps(m, 0.02, 0.022) : fill(m, 0.022, 0.022))), { hands: 4, speed: 5 });
  yield* p.color('Rosa quinacridona');
  yield* p.brushOptions({ Grosor: 0.0095, Agua: 0.012, Carga: 0.0032, Punta: true });
  yield* p.burst(PINK.flatMap((m) => fringe(m, 0.018, 0.018, 5, 0.02)), { rate: 1.2 });
  yield* p.brushOptions({ Grosor: 0.018, Agua: 0.004, Carga: 0.0055, Punta: false });
  yield* p.burst(PINK.flatMap((m, i) => nearby(blots(m, [6, 12, 12, 14, 9, 3, 3][i], 0.04), m[0])), { hands: 3, speed: 3 });
  yield* p.color('Agua');
  yield* p.brushOptions({ Grosor: 0.016, Agua: 0.035 });
  yield* p.burst(PINK.flatMap((m, i) => nearby(blots(m, [1, 3, 2, 4, 2, 0, 0][i], 0.03), m[0])), { hands: 2, speed: 2.5 });
  yield* p.wait(12);
  yield* p.dry();

  // 4. Racimos medianos por toda la copa: se funden entre sí y dejan huecos claros.
  const clumps = (set: Shape[], counts: number[], r: number, n: number, size: number): Pt[][] =>
    set.flatMap((m, i) => nearby(blots(m, counts[i], 0.01), m[0]).flatMap(([q]) => tuft(q[0], q[1], r * pick(0.6, 1.2), n, size)));
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.0095, Agua: 0.008, Carga: 0.0028, Punta: true });
  yield* p.burst(clumps(PALE, [7, 11, 13, 10, 11, 3, 2], 0.024, 8, 0.02), { rate: 1.2 });
  yield* p.color('Rosa quinacridona');
  yield* p.brushOptions({ Carga: 0.0048 });
  yield* p.burst(clumps(PINK, [5, 12, 10, 14, 9, 3, 3], 0.024, 8, 0.02), { rate: 1.2 });
  yield* p.wait(12);
  yield* p.dry();

  // 5. Carmín profundo donde la copa se cierra, y el corazón rojo anaranjado junto al tronco.
  yield* p.color('Rosa quinacridona');
  yield* p.brushOptions({ Grosor: 0.0145, Agua: 0.015, Carga: 0.0058, Punta: false });
  yield* p.burst(DEEP.flatMap((m) => fill(m, 0.018, 0.018)), { hands: 3, speed: 4.5 });
  yield* p.brushOptions({ Grosor: 0.0085, Agua: 0.008, Carga: 0.006, Punta: true });
  yield* p.burst(DEEP.flatMap((m) => fringe(m, 0.015, 0.016, 5, 0.018)), { rate: 1 });
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.016, Agua: 0.004, Carga: 0.0035, Punta: false });
  yield* p.burst(DEEP.flatMap((m, i) => nearby(blots(m, [5, 4, 6, 9, 4, 1][i], 0.03), m[0])), { hands: 2, speed: 3 });
  const heart: Shape = shape([[228, 525], [250, 505], [280, 515], [292, 545], [280, 572], [255, 578], [235, 555]]);
  yield* p.color('Gutagamba');
  yield* p.brushOptions({ Grosor: 0.016, Agua: 0.014, Carga: 0.005 });
  yield* p.stroke(rows(heart, 0.02, 0.02), 3);
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.0095, Agua: 0.009, Carga: 0.006, Punta: true });
  yield* p.burst([...fringe(heart, 0.02, 0.022, 5, 0.02), ...tuft(...at(262, 545), 0.02, 9, 0.02)], { rate: 0.5 });
  yield* p.wait(12);
  yield* p.dry();
  yield* p.color('Rosa quinacridona');
  yield* p.brushOptions({ Grosor: 0.0085, Agua: 0.008, Carga: 0.0085 });
  yield* p.burst(clumps(DEEP, [7, 3, 7, 11, 4, 2], 0.02, 7, 0.018), { rate: 1 });
  yield* p.color('Violeta dioxazina');
  yield* p.brushOptions({ Grosor: 0.01, Agua: 0.004, Carga: 0.0028 });
  yield* p.burst(clumps([DEEP[0], DEEP[3]], [3, 6], 0.02, 5, 0.02), { rate: 0.8 });
  // Hojitas casi secas que se sueltan del borde.
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.0065, Agua: 0.004, Carga: 0.0045 });
  yield* p.burst(PALE.flatMap((m) => fringe(m, 0.03, 0.034, 3, 0.011)), { rate: 1 });
  yield* p.color('Rosa quinacridona');
  yield* p.brushOptions({ Grosor: 0.0055, Carga: 0.009 });
  yield* p.burst(clumps(PINK, [5, 12, 11, 14, 9, 3, 3], 0.02, 5, 0.01), { rate: 1 });
  yield* p.wait(12);
  yield* p.dry();

  // 6. Tronco: tierra cálida primero; luego, corteza oscura a los lados y en las grietas.
  yield* p.palette('otono');
  yield* p.color('Sombra tostada');
  const T = 0.034;
  yield* p.brushOptions({ Grosor: T, Agua: 0.006, Carga: 0.012 });
  const trunk: Knot[] = [[400, 1048, 62], [388, 990, 48], [362, 920, 44], [325, 872, 42], [288, 852, 42], [264, 822, 32], [266, 780, 30], [276, 735, 34], [298, 695, 36], [312, 640, 30], [310, 575, 20]];
  yield* p.stroke(limb(trunk, T), 2.4, 0.3);
  yield* p.wait(14);
  yield* p.dry();
  yield* p.color('Sepia');
  const B = 0.014;
  yield* p.brushOptions({ Grosor: B, Agua: 0.004, Carga: 0.034 });
  const side = (k: number, w: number): Knot[] => trunk.map(([x, y, d], i) => {
    const a = trunk[Math.max(0, i - 1)], b = trunk[Math.min(trunk.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [x - ((b[1] - a[1]) / l) * d * k, y + ((b[0] - a[0]) / l) * d * k, d * w];
  });
  yield* p.stroke(limb(side(0.34, 0.46), B), 2.4, 0.8);
  yield* p.stroke(limb(side(-0.38, 0.32), B), 2.4, 0.8);
  const bark: Pt[][] = Array.from({ length: 110 }, () => {
    const t = p.rand() * (trunk.length - 1.01), i = Math.floor(t), f = t - i, [a, b] = [trunk[i], trunk[i + 1]];
    const d = a[2] + (b[2] - a[2]) * f, off = jit(0.75) * d, l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dy = (b[1] - a[1]) / l;
    const x = a[0] + (b[0] - a[0]) * f - dy * off, y = a[1] + (b[1] - a[1]) * f + dx * off, s = pick(5, 14);
    return limb([[x - dx * s, y - dy * s, 1], [x + jit(4), y + jit(4), pick(4, 8)], [x + dx * s, y + dy * s, 1]], B);
  });
  yield* p.burst(nearby(bark, at(400, 1040)), { rate: 0.4 });

  // 7. Ramas: las gruesas a mano, las finas en cámara rápida.
  const boughs: Knot[][] = [
    [[314, 655, 22], [345, 602, 15], [375, 572, 14], [420, 542, 11], [450, 497, 8], [472, 484, 3]],
    [[306, 645, 13], [278, 602, 8], [262, 595, 4]],
    [[252, 595, 8], [244, 568, 8], [222, 576, 9], [192, 596, 8], [180, 650, 6], [160, 708, 4], [102, 740, 1.5]],
    [[312, 585, 20], [308, 572, 24], [318, 572, 10]], [[325, 556, 6], [338, 548, 14], [352, 543, 5]],
    [[360, 362, 14], [362, 342, 18], [357, 305, 9], [330, 262, 4], [318, 235, 1.5]],
    [[366, 342, 14], [384, 290, 8], [370, 272, 3]],
    [[250, 442, 11], [232, 420, 8], [180, 400, 5], [110, 385, 3], [60, 370, 1.2]],
    [[330, 862, 14], [342, 822, 12], [324, 790, 9], [340, 757, 8], [324, 718, 5], [312, 702, 2]],
    [[440, 224, 4], [470, 197, 7], [500, 190, 4], [548, 160, 1.2]],
  ];
  for (const b of boughs) yield* p.stroke(limb(b, B), 2.6, 0.5);
  const twigs: Knot[][] = [
    [[362, 590, 6], [420, 602, 7], [480, 612, 5], [540, 655, 1]], [[425, 602, 5], [480, 575, 3], [550, 562, 1]], [[478, 612, 3], [560, 622, 1]],
    [[402, 552, 5], [411, 500, 5], [416, 430, 3], [432, 350, 1]], [[413, 450, 3], [435, 430, 2], [460, 400, 1]], [[385, 565, 4], [382, 530, 3], [355, 515, 1]], [[405, 520, 3], [385, 495, 1]],
    [[250, 438, 7], [240, 395, 4], [205, 370, 3], [130, 318, 1]], [[244, 442, 6], [200, 438, 5], [150, 452, 3], [95, 455, 2], [38, 434, 0.8]], [[215, 375, 2], [208, 340, 1]],
    [[190, 600, 4], [165, 590, 3], [140, 580, 1]], [[182, 615, 3], [150, 630, 2], [118, 640, 1]], [[165, 695, 3], [155, 750, 1]], [[243, 572, 4], [238, 535, 1]],
    [[340, 752, 5], [366, 712, 4], [370, 670, 3], [425, 638, 1]], [[342, 758, 3], [400, 762, 2], [440, 735, 1]], [[280, 700, 4], [240, 688, 3], [190, 675, 1]],
    [[266, 230, 5], [250, 216, 3], [208, 216, 1]], [[262, 225, 3], [264, 200, 1]], [[226, 160, 3], [210, 132, 2], [200, 100, 0.8]], [[222, 145, 2], [236, 125, 0.8]],
    [[470, 197, 4], [476, 160, 2], [458, 128, 0.8]], [[440, 222, 2], [430, 185, 0.8]], [[360, 305, 4], [362, 250, 3], [346, 188, 1]], [[363, 260, 2], [385, 215, 0.8]],
    [[350, 340, 5], [310, 312, 3], [250, 288, 1]], [[380, 132, 3], [360, 110, 2], [325, 85, 0.8]], [[500, 425, 2], [515, 403, 2], [550, 395, 0.8]], [[512, 190, 2], [535, 175, 0.8]],
    [[330, 530, 3], [325, 480, 2], [330, 445, 0.8]], [[452, 498, 3], [455, 465, 1]],
  ];
  yield* p.brushOptions({ Grosor: 0.005 });
  yield* p.burst(nearby(twigs.map((t) => limb(t.map(([x, y, d]): Knot => [x, y, d * 0.95]), 0.005)), at(360, 590)), { rate: 0.12 });
  yield* p.wait(12);
  yield* p.dry();

  // 8. Suelo: franjas horizontales de verde, ocre y un destello amarillo.
  yield* p.palette('clasica');
  const strip = (x0: number, x1: number, y: number, d = 4): Pt[] => [at(x0, y), at((x0 + x1) / 2, y + d), at(x1, y)];
  yield* p.color('Ocre amarillo');
  yield* p.brushOptions({ Grosor: 0.014, Agua: 0.014, Carga: 0.0045, Punta: false });
  yield* p.stroke([...strip(150, 520, 1098), ...strip(480, 190, 1112), ...strip(230, 420, 1126)], 4.5, 0.8);
  yield* p.color('Verde savia');
  yield* p.brushOptions({ Grosor: 0.013, Agua: 0.013, Carga: 0.0095 });
  yield* p.stroke([...strip(110, 660, 1052), ...strip(670, 130, 1068), ...strip(30, 400, 1084, 0)], 4.5, 0.8);
  yield* p.stroke([...strip(670, 440, 1112), ...strip(430, 670, 1130), ...strip(670, 500, 1148)], 4.5, 0.8);
  yield* p.color('Amarillo hansa');
  yield* p.brushOptions({ Grosor: 0.0105, Agua: 0.006, Carga: 0.032 });
  yield* p.stroke(strip(300, 570, 1094, 2), 3, 0.6);
  yield* p.color('Verde savia');
  yield* p.brushOptions({ Grosor: 0.007, Agua: 0.004, Carga: 0.013, Punta: true });
  const dash = (n: number, x0: number, x1: number, y0: number, y1: number): Pt[][] => nearby(Array.from({ length: n }, (): Pt[] => {
    const x = pick(x0, x1), y = pick(y0, y1), l = pick(15, 60);
    return [[...at(x - l, y), 0.05], [...at(x, y + jit(3)), 0.4], [...at(x + l, y), 0.03]];
  }), at(x0, y0));
  yield* p.burst([...dash(30, 160, 600, 1048, 1082), ...dash(26, 440, 620, 1105, 1152)], { rate: 0.3 });
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: 0.005, Carga: 0.005 });
  yield* p.burst([...dash(10, 180, 460, 1105, 1135), ...dash(7, 300, 560, 1148, 1160), ...dash(3, 70, 130, 1042, 1048)], { rate: 0.3 });
  yield* p.wait(12);
  yield* p.dry();

  // 9. Matas: amarillo verdoso arriba, sombra en húmedo abajo y briznas de hierba.
  yield* p.color('Amarillo hansa');
  yield* p.brushOptions({ Grosor: 0.016, Agua: 0.016, Carga: 0.011, Punta: false });
  yield* p.burst(BUSHES.flatMap((m) => fill(m, 0.018, 0.018)), { hands: 2, speed: 4 });
  yield* p.color('Verde savia');
  yield* p.brushOptions({ Grosor: 0.0085, Agua: 0.009, Carga: 0.0075, Punta: true });
  yield* p.burst(BUSHES.flatMap((m) => [...fringe(m, 0.014, 0.014, 5, 0.016), ...nearby(blots(m, 14, 0.01), m[0]).flatMap(([q]) => tuft(q[0], q[1], 0.016, 4, 0.016))]), { rate: 1 });
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: 0.013, Agua: 0.004, Carga: 0.012, Punta: false });
  yield* p.burst([[[295, 1035], [365, 1035]], [[430, 1045], [500, 1055], [600, 1042]], [[490, 1035], [560, 1038]], [[350, 1010], [362, 1020]], [[540, 1015], [590, 1020]]].map((s) => s.map(([x, y]) => at(x, y))), { hands: 2, speed: 2.5 });
  yield* p.wait(12);
  yield* p.dry();
  yield* p.color('Verde savia');
  yield* p.brushOptions({ Grosor: 0.0065, Agua: 0.005, Carga: 0.011, Punta: true });
  yield* p.burst(BUSHES.flatMap((m, i) => nearby(blots(m, i ? 26 : 11, 0.01), m[0]).flatMap(([q]) => tuft(q[0], q[1], 0.011, 4, 0.011))), { rate: 1 });
  const blade = (x: number, y: number, h: number, lean: number, d: number): Pt[] => limb([[x, y, d], [x + lean * 0.35, y - h * 0.55, d * 0.8], [x + lean, y - h, 0.5]], 0.005);
  const tufts = (n: number, x0: number, x1: number, y: number, h: number): Pt[][] => Array.from({ length: n }, (_, i) => {
    const x = x0 + ((x1 - x0) * i) / n + jit(6);
    return blade(x, y + jit(10), h * pick(0.5, 1.1), jit(40) + ((x - (x0 + x1) / 2) / (x1 - x0)) * 40, pick(2, 4));
  });
  yield* p.brushOptions({ Grosor: 0.005, Carga: 0.013 });
  yield* p.burst(tufts(16, 440, 600, 975, 60), { rate: 0.4 });
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Carga: 0.026 });
  yield* p.burst([...tufts(26, 285, 400, 1052, 32), ...tufts(46, 410, 630, 1072, 42)], { rate: 0.5 });

  // 10. Pétalos sueltos en el aire y al pie.
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.0085, Agua: 0.006, Carga: 0.006 });
  for (const [x, y, s] of [[52, 545, 22], [530, 812, 18], [448, 878, 12], [118, 510, 12]]) yield* p.stroke(leaf(...at(x, y), s / 937), 1.2, 0);
  const loose = Array.from({ length: 26 }, () => leaf(...at(pick(60, 620), pick(720, 1110)), pick(0.006, 0.011), true));
  yield* p.burst(nearby(loose, at(448, 878)), { rate: 0.2 });
  yield* p.wait(40);
  yield* p.dry();
  yield* p.wait(60);
}
