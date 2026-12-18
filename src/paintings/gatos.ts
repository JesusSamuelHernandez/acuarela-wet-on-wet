import { brushwork, framing, nearby, smooth, type Knot, type Shape } from './brushwork';
import type { Performer, Pt, Script } from './performer';

const W = 735;
/** La referencia mide 735×960: casi la proporción de la hoja, con un dedo de papel arriba y abajo. */
const { at, shape, limb } = framing(0, -10, W);
type XY = [number, number];

interface Cat {
  /** Centro y semiejes del cuerpo. */
  x: number; y: number; rx: number; ry: number;
  /** Orejas: base izquierda, punta, base derecha. */
  ears: [XY, XY, XY][];
  eyes: XY[];
  mouth: XY;
  /** Cola: línea central con grosor, y su color. */
  tail?: { line: Knot[]; color: string; load: number };
  /** Color del interior de las orejas. */
  pink: [string, number];
  /** Capas de color: color, carga, figura (en píxeles). La primera es la base, más aguada. */
  coat: [string, number, XY[]][];
  /** Rayas de la frente y el lomo: color, carga, trazos. */
  stripes?: [string, number, Knot[][]];
  blush?: XY[];
}

/** Elipse (o un arco de ella) en píxeles. */
const oval = (x: number, y: number, rx: number, ry: number, from = 0, to = 6.283, n = 26): XY[] =>
  Array.from({ length: n + 1 }, (_, i): XY => { const a = from + ((to - from) * i) / n; return [x + rx * Math.cos(a), y + ry * Math.sin(a)]; });
const body = (c: { x: number; y: number; rx: number; ry: number }, k = 0.97): XY[] => oval(c.x, c.y, c.rx * k, c.ry * k);
const brow = (x: number, y: number, gap: number, h: number, d: number): Knot[][] =>
  [0, 1, 2].map((i): Knot[] => [[x + i * gap + 5, y - (i === 1 ? 2 : 0), d], [x + i * gap + 2, y + h * 0.5, d], [x + i * gap - 2, y + h, d * 0.4]]);

const TABBY = { x: 579, y: 394, rx: 63, ry: 54 }, SNOW = { x: 568, y: 502, rx: 64, ry: 54 }, RUSTY = { x: 550, y: 605, rx: 64, ry: 53 }, GREY = { x: 512, y: 704, rx: 66, ry: 58 },
  ORANGE = { x: 435.5, y: 798, rx: 71.5, ry: 63 }, CALICO = { x: 312.5, y: 847, rx: 70.5, ry: 60 }, TUX = { x: 173.5, y: 853, rx: 68.5, ry: 59 };

/** De arriba abajo. */
const CATS: Cat[] = [
  { ...TABBY, ears: [[[530, 366], [534, 339], [554, 348]], [[587, 344], [605, 330], [617, 356]]], eyes: [[540, 386], [577.5, 384]], mouth: [557, 391],
    tail: { line: [[630, 431, 13], [650, 420, 13], [659, 403, 13]], color: 'Gutagamba', load: 0.013 }, pink: ['Rojo pirrol', 0.0026],
    coat: [['Gutagamba', 0.0085, body(TABBY)], ['Siena tostada', 0.0105, [[548, 346], [590, 342], [625, 362], [640, 392], [634, 428], [612, 444], [600, 436], [606, 412], [620, 396], [602, 380], [592, 362], [560, 358]]]],
    stripes: ['Siena tostada', 0.012, [...brow(552, 350, 11, 17, 5), [[604, 372, 8], [625, 366, 10], [632, 376, 4]], [[612, 392, 9], [630, 388, 12], [638, 396, 5]], [[606, 424, 10], [624, 418, 12], [632, 424, 5]]]], blush: [[529, 394], [588, 391]] },
  { ...SNOW, ears: [[[521, 468], [526, 442], [546, 451]], [[581, 453], [599, 440], [609, 464]]], eyes: [[531, 490.5], [569, 492.5]], mouth: [548, 496],
    tail: { line: [[632, 527, 12], [643, 516, 12], [648, 501, 12]], color: 'Gris de Payne', load: 0.0035 }, pink: ['Rojo pirrol', 0.0026],
    coat: [['Gris de Payne', 0.002, [[606, 462], [624, 480], [631, 505], [624, 530], [604, 550], [580, 555], [548, 551], [566, 538], [594, 528], [610, 508], [618, 486]]]],
    stripes: ['Gris de Payne', 0.008, [...brow(541, 456, 10, 15, 5), [[599, 487, 5], [612, 483, 9], [624, 486, 6]], [[609, 503, 8], [620, 502, 9], [628, 506, 5]]]], blush: [[518, 500], [581, 501]] },
  { ...RUSTY, ears: [[[505, 566], [511, 543], [532, 552]], [[565, 554], [584, 544], [593, 570]]], eyes: [[510, 592], [549, 597]], mouth: [527, 598],
    tail: { line: [[616, 637, 13], [628, 628, 13], [636, 616, 13]], color: 'Siena tostada', load: 0.018 }, pink: ['Rojo pirrol', 0.0026],
    coat: [['Gutagamba', 0.0085, body(RUSTY)], ['Rojo pirrol', 0.005, body(RUSTY)], ['Siena tostada', 0.017, [[520, 560], [560, 554], [594, 572], [612, 600], [608, 636], [584, 654], [560, 652], [572, 630], [590, 606], [570, 582], [530, 574], [498, 590], [500, 575]]]],
    stripes: ['Sombra tostada', 0.015, [...brow(525, 558, 10, 16, 5), [[585, 590, 8], [602, 588, 10], [610, 596, 5]], [[584, 628, 10], [600, 622, 12], [608, 628, 5]]]] },
  { ...GREY, ears: [[[468, 662], [474, 638], [493, 651]], [[528, 653], [550, 642], [557, 670]]], eyes: [[471, 689], [509.5, 694]], mouth: [488, 697], pink: ['Rojo pirrol', 0.0026],
    coat: [['Gris de Payne', 0.0085, [[462, 675], [478, 656], [510, 648], [545, 655], [572, 682], [577, 710], [566, 738], [540, 756], [514, 760], [512, 744], [534, 728], [538, 708], [514, 700], [498, 684], [482, 682], [470, 696], [450, 698]]], ['Violeta dioxazina', 0.002, [[540, 670], [570, 690], [572, 725], [545, 750], [550, 715]]]],
    stripes: ['Gris de Payne', 0.008, brow(487, 653, 10, 17, 5)] },
  { ...ORANGE, ears: [[[383, 758], [390, 731], [411, 739]], [[449, 737], [468, 728], [477, 757]]], eyes: [[390, 783], [429, 786]], mouth: [406, 790],
    tail: { line: [[496, 848, 14], [508, 842, 14], [516, 833, 12]], color: 'Siena tostada', load: 0.018 }, pink: ['Rojo pirrol', 0.0026],
    coat: [['Gutagamba', 0.0085, body(ORANGE)], ['Rojo pirrol', 0.005, [[372, 775], [392, 746], [435, 738], [475, 750], [500, 780], [505, 812], [492, 840], [460, 858], [420, 859], [385, 850], [396, 844], [440, 840], [462, 815], [450, 798], [420, 776], [395, 770], [376, 798]]]],
    stripes: ['Siena tostada', 0.012, [...brow(404, 742, 11, 18, 5.5), [[478, 815, 8], [494, 810, 9], [502, 815, 5]], [[480, 838, 7], [492, 834, 7]]]] },
  { ...CALICO, ears: [[[257, 811], [266, 782], [287, 790]], [[322, 790], [344, 777], [357, 806]]], eyes: [[275, 830.5], [319.5, 830.5]], mouth: [296, 838], pink: ['Rojo pirrol', 0.0026],
    coat: [['Gutagamba', 0.02, [[250, 826], [262, 806], [282, 792], [297, 790], [294, 806], [280, 820], [262, 832], [247, 840]]], ['Rojo pirrol', 0.005, [[252, 824], [262, 808], [282, 794], [294, 793], [290, 806], [276, 818], [258, 830]]],
      ['Amarillo hansa', 0.0075, [[300, 790], [330, 792], [358, 808], [377, 835], [380, 862], [366, 884], [340, 902], [300, 905], [268, 896], [254, 878], [290, 890], [330, 886], [352, 868], [350, 846], [326, 822], [304, 808]]],
      ['Verde savia', 0.0085, [[304, 792], [330, 794], [358, 812], [376, 838], [378, 862], [362, 884], [346, 890], [356, 866], [352, 842], [328, 818], [306, 806]]]], blush: [[262, 840], [335, 840]] },
  { ...TUX, ears: [[[135, 814], [147, 784], [163, 797]], [[197, 800], [218.6, 787], [223, 814]]], eyes: [], mouth: [208, 847],
    tail: { line: [[122, 896, 15], [96, 890, 16], [82, 874, 16]], color: 'Gris de Payne', load: 0.034 }, pink: ['Gris de Payne', 0.02],
    coat: [['Gris de Payne', 0.04, [[108, 830], [130, 806], [160, 796], [190, 795], [218, 806], [236, 832], [240, 853], [232, 850], [222, 850], [212, 832], [199, 843], [180, 849], [140, 856], [142, 878], [156, 894], [170, 909], [150, 911], [118, 893], [103, 864]]]] },
];

/** Hoja de loto: el limbo de atrás, los lóbulos que cuelgan y el pliegue; y la vaina de semillas. */
const PAD: Shape = shape(smooth([[292, 208], [284, 190], [294, 165], [322, 145], [350, 138], [378, 135], [400, 118], [440, 112], [462, 92], [490, 79], [522, 80], [538, 60], [556, 48], [585, 50], [610, 60], [628, 62], [642, 51], [660, 62], [676, 82], [680, 98], [664, 108], [661, 130],
  [656, 155], [630, 174], [600, 176], [560, 172], [520, 180], [486, 198], [462, 218], [430, 222], [390, 224], [350, 240], [330, 262], [300, 272]]));
const LOBE: Shape = shape(smooth([[248, 226], [275, 226], [310, 230], [345, 250], [318, 270], [300, 276], [292, 300], [284, 313], [268, 312], [252, 298], [248, 276], [237, 252]]));
const LIP: Shape = shape(smooth([[351, 292], [362, 262], [382, 246], [412, 238], [440, 236], [448, 258], [444, 280], [425, 298], [398, 305], [372, 300]]));
const FOLD: Shape = shape(smooth([[452, 266], [462, 236], [480, 208], [505, 185], [540, 173], [594, 177], [560, 203], [535, 220], [510, 238], [480, 252]]));
const PODTOP: Shape = shape(smooth([[376, 92], [380, 76], [396, 60], [418, 46], [440, 43], [446, 54], [436, 74], [416, 92], [394, 101]]));
const POD: Shape = shape(smooth([[378, 96], [394, 101], [416, 92], [436, 74], [446, 56], [454, 72], [452, 98], [438, 110], [415, 117], [396, 110]]));
const SEEDS: XY[] = [[388, 78], [398, 66], [413, 57], [427, 52], [388, 90], [400, 79], [412, 70], [424, 66], [434, 60], [401, 90], [414, 82], [426, 74]];

/** Tallos, de abajo arriba, con el grosor de cada tramo; donde hay un gato delante, se interrumpen. */
const STEMS: Knot[][] = [
  [[372, 897, 9], [412, 886, 11], [458, 869, 13], [505, 836, 13], [543, 789, 13], [576, 740, 13], [600, 682, 13], [613, 635, 12], [618, 600, 10], [622, 565, 11], [625, 540, 10]],
  [[630, 486, 5], [629, 462, 10], [625, 438, 11]],
  [[588, 338, 12], [576, 306, 12], [558, 276, 11], [528, 242, 11], [514, 232, 10]],
  [[565, 892, 15], [576, 830, 13], [590, 760, 12], [602, 700, 11], [612, 640, 10]],
  [[594, 332, 8], [582, 290, 9], [566, 256, 10], [540, 218, 10]],
  [[508, 180, 10], [480, 142, 10], [452, 110, 10]],
];
const PADS: { x: number; y: number; rx: number; ry: number; tone: 'teal' | 'lime'; stem?: Knot[] }[] = [
  { x: 563, y: 855, rx: 36, ry: 10, tone: 'teal', stem: [[549, 866, 3], [545, 878, 3], [540, 890, 2]] },
  { x: 622, y: 811, rx: 23, ry: 12, tone: 'lime', stem: [[645, 824, 5], [640, 846, 4], [632, 868, 3]] },
  { x: 668, y: 811, rx: 20, ry: 9, tone: 'lime' }, { x: 481, y: 892, rx: 25, ry: 8, tone: 'teal' },
  { x: 617, y: 880, rx: 31, ry: 11, tone: 'teal' }, { x: 651, y: 881, rx: 32, ry: 16, tone: 'teal' },
  { x: 543, y: 914, rx: 48, ry: 13, tone: 'lime', stem: [[552, 926, 4], [554, 934, 4], [559, 941, 3]] },
  { x: 510, y: 867, rx: 9, ry: 4, tone: 'lime' },
];

/** Contorno de un gato: de abajo hacia la izquierda, saltando a las orejas por el camino. */
function contour(c: Cat): XY[] {
  const ring: XY[] = [];
  for (let i = 0; i <= 60; i++) {
    const a = Math.PI / 2 + (i / 60) * 2 * Math.PI, q: XY = [c.x + c.rx * Math.cos(a), c.y + c.ry * Math.sin(a)];
    const ear = c.ears.find(([l, , r]) => q[1] < c.y && q[0] > l[0] && q[0] < r[0]);
    if (!ear) ring.push(q);
    else if (ring[ring.length - 1] !== ear[2]) {
      const [l, t, r] = ear;
      ring.push(l, [(l[0] + t[0]) / 2 - 1, (l[1] + t[1]) / 2], t, [(r[0] + t[0]) / 2, (r[1] + t[1]) / 2 - 1], r);
    }
  }
  return ring;
}

/** Línea paralela a otra: `side` en grosores hacia un lado, con `w` veces su grosor. */
const edge = (k: Knot[], side: number, w: number): Knot[] => k.map(([x, y, d], i): Knot => {
  const a = k[Math.max(0, i - 1)], b = k[Math.min(k.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [x - ((b[1] - a[1]) / l) * d * side, y + ((b[0] - a[0]) / l) * d * side, d * w];
});

/** «Torre de gatos en el loto»: cada gato, color en húmedo con sus blancos de papel y contorno fino. */
export function* paintCats(p: Performer): Script {
  const { rows, bumps, blots, tuft } = brushwork(p);
  const fill = (m: Shape, dv: number, inset: number): Pt[][] => [...bumps(m, dv, inset), rows(m, dv, inset)].filter((s) => s.length);
  const line = (pts: XY[]): Pt[] => pts.map(([x, y]) => at(x, y));
  const ink = (pts: XY[], d: number[], g: number): Pt[] => limb(pts.map(([x, y], i): Knot => [x, y, d[Math.min(i, d.length - 1)]]), g);
  const g = 0.004;

  yield* p.wait(60);

  // 1. Reserva: los ojos del gato negro y sus bigotes.
  yield* p.options('Enmascarar', { Grosor: 0.0042 });
  for (const [x, y] of [[183, 840], [223, 838]]) yield* p.stroke(line([[x, y - 2.5], [x, y + 2.5]]), 0.8, 0);
  yield* p.options('Enmascarar', { Grosor: 0.003 });
  yield* p.burst([line([[147, 847], [162, 847]]), line([[150, 857], [162, 853]])], { rate: 0.2 });

  // 2. Agua al pie: manchas grises deslavadas.
  yield* p.palette('clasica');
  yield* p.color('Agua');
  yield* p.brushOptions({ Grosor: 0.026, Agua: 0.012, Punta: false });
  yield* p.stroke(line([[90, 900], [260, 908], [480, 900], [540, 875], [470, 922], [290, 922], [300, 945], [440, 938]]), 6, 1);
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: 0.02, Agua: 0.008, Carga: 0.003 });
  yield* p.stroke(line([[75, 903], [170, 914], [300, 910], [400, 903], [470, 893], [550, 880]]), 4.5, 1);
  yield* p.stroke(line([[480, 920], [400, 922], [290, 925], [310, 942], [380, 946], [440, 936]]), 4.5, 1);
  yield* p.color('Sombra tostada');
  yield* p.brushOptions({ Carga: 0.0022 });
  yield* p.stroke(line([[300, 925], [370, 932], [430, 915]]), 3, 1);
  yield* p.wait(14);
  yield* p.dry();

  // 3. Hoja de loto: amarillo verdoso en todo el limbo; verde, azul y tierra entran en húmedo.
  yield* p.color('Amarillo hansa');
  yield* p.brushOptions({ Grosor: 0.026, Agua: 0.018, Carga: 0.0034 });
  const pad = fill(PAD, 0.026, 0.027);
  yield* p.stroke(pad[pad.length - 1], 5);
  yield* p.burst(pad.slice(0, -1), { hands: 3, speed: 5 });
  const drops = (sets: XY[][]): Pt[][] => sets.map(line);
  yield* p.color('Verde savia');
  yield* p.brushOptions({ Grosor: 0.022, Agua: 0.006, Carga: 0.0095 });
  yield* p.burst(drops([[[320, 185], [340, 190]], [[395, 180], [440, 150], [460, 170]], [[430, 130], [470, 115]], [[480, 100], [520, 110], [500, 140]], [[560, 90], [590, 75], [610, 80]], [[470, 195], [430, 208], [380, 215]], [[640, 85], [665, 92]]]), { hands: 2, speed: 3 });
  yield* p.color('Azul cerúleo');
  yield* p.brushOptions({ Grosor: 0.018, Agua: 0.004, Carga: 0.016 });
  yield* p.burst(drops([[[520, 90], [545, 70], [575, 58]], [[545, 95], [560, 110], [530, 130]], [[500, 150], [520, 160], [545, 150]], [[480, 190], [450, 205], [400, 212], [350, 222]], [[470, 160], [490, 130]]]), { hands: 2, speed: 3 });
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: 0.014, Agua: 0.004, Carga: 0.014 });
  yield* p.burst(drops([[[528, 82], [545, 62], [575, 52]], [[510, 160], [540, 152]], [[455, 212], [420, 216]], [[550, 105], [558, 88]]]), { hands: 2, speed: 2.6 });
  yield* p.color('Siena tostada');
  yield* p.brushOptions({ Grosor: 0.015, Agua: 0.004, Carga: 0.004 });
  yield* p.burst(drops([[[585, 62], [605, 66]], [[640, 110], [655, 125], [645, 150]], [[360, 150], [395, 145]]]), { hands: 2, speed: 2.6 });
  yield* p.wait(14);
  yield* p.dry();

  // 4. Lóbulos de la hoja, el pliegue y la vaina.
  yield* p.color('Verde savia');
  yield* p.brushOptions({ Grosor: 0.017, Agua: 0.014, Carga: 0.0085 });
  yield* p.burst(fill(LOBE, 0.02, 0.016), { hands: 1, speed: 4 });
  yield* p.color('Azul cerúleo');
  yield* p.brushOptions({ Grosor: 0.016, Agua: 0.005, Carga: 0.011 });
  yield* p.stroke(line([[265, 240], [300, 245], [325, 250], [290, 262], [275, 295]]), 3, 1);
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: 0.012, Agua: 0.004, Carga: 0.0095 });
  yield* p.burst(drops([[[268, 285], [278, 305]], [[300, 238], [325, 246]], [[250, 240], [246, 262]]]), { hands: 2, speed: 2.5 });
  yield* p.color('Amarillo hansa');
  yield* p.brushOptions({ Grosor: 0.017, Agua: 0.015, Carga: 0.0036 });
  yield* p.burst(fill(LIP, 0.02, 0.016), { hands: 1, speed: 4 });
  yield* p.color('Verde savia');
  yield* p.brushOptions({ Grosor: 0.015, Agua: 0.004, Carga: 0.004 });
  yield* p.stroke(line([[365, 280], [390, 260], [400, 285]]), 3, 1);
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Carga: 0.0024 });
  yield* p.stroke(line([[420, 255], [434, 262], [424, 280]]), 2.6, 1);
  yield* p.color('Ocre amarillo');
  yield* p.brushOptions({ Grosor: 0.016, Agua: 0.015, Carga: 0.013 });
  yield* p.burst([...fill(FOLD, 0.018, 0.015), ...fill(PODTOP, 0.015, 0.014)], { hands: 2, speed: 3.5 });
  yield* p.color('Verde savia');
  yield* p.brushOptions({ Grosor: 0.013, Agua: 0.005, Carga: 0.0085 });
  yield* p.burst([...drops([[[470, 250], [485, 225], [510, 195]], [[520, 215], [545, 195]]]), ...fill(POD, 0.014, 0.011)], { hands: 2, speed: 3 });
  yield* p.color('Siena tostada');
  yield* p.brushOptions({ Grosor: 0.01, Agua: 0.009, Carga: 0.013 });
  yield* p.burst(drops([[[294, 300], [300, 288], [314, 284], [328, 286], [306, 294]], [[670, 108], [676, 104]]]), { hands: 2, speed: 2.5 });
  yield* p.wait(12);
  yield* p.dry();

  // 5. Tallos: amarillo primero, verde a un lado y nudos oscuros.
  const ts = 0.0105, te = 0.0075;
  yield* p.color('Amarillo hansa');
  yield* p.brushOptions({ Grosor: ts, Agua: 0.01, Carga: 0.017, Punta: true });
  for (const k of STEMS) yield* p.stroke(limb(k, ts), 4, 0.2);
  yield* p.color('Verde savia');
  yield* p.brushOptions({ Grosor: te, Agua: 0.004, Carga: 0.021 });
  yield* p.burst(STEMS.map((k) => limb(edge(k, 0.2, 0.6), te)), { rate: 0.1 });
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Carga: 0.012 });
  const knotsDark: Knot[][] = [[[514, 232, 8], [528, 244, 8], [540, 256, 3]], [[626, 442, 8], [629, 462, 6], [630, 482, 2]], [[624, 543, 7], [621, 572, 3]], [[560, 766, 8], [576, 740, 8], [588, 712, 3]], [[566, 888, 9], [570, 860, 6], [576, 820, 2]], [[372, 895, 6], [400, 887, 5], [430, 876, 2]]];
  yield* p.burst(knotsDark.map((k) => limb(k, te)), { rate: 0.2 });
  yield* p.wait(12);
  yield* p.dry();

  // 6. Nervios y contorno de la hoja, y semillas de la vaina.
  yield* p.brushOptions({ Grosor: g, Agua: 0.003, Carga: 0.0075 });
  const hub: XY = [484, 192];
  const ribs: XY[][] = [[[440, 190], [370, 170], [330, 145]], [[440, 198], [360, 208], [300, 222]], [[470, 165], [445, 135], [418, 112]], [[490, 160], [492, 120], [505, 82]], [[510, 150], [535, 110], [548, 55]], [[520, 160], [570, 115], [640, 62]],
    [[535, 162], [600, 130], [672, 102]], [[550, 165], [600, 152], [655, 148]], [[450, 210], [400, 228], [345, 262]], [[450, 215], [420, 250], [402, 296]]];
  yield* p.burst(ribs.map((r) => ink(smooth([hub, ...r], false), [2.4, 2.4, 2.2, 2, 2, 1.8, 1.6, 1.4, 1.2, 1, 0.8, 0.6], g)), { rate: 0.15 });
  yield* p.color('Sombra tostada');
  yield* p.brushOptions({ Carga: 0.014 });
  const outline = (m: Shape, d: number): Pt[] => [...m, m[0]].map(([u, v]): Pt => [u, v, Math.max(0.02, (d / 2 / W / g - 0.12) / 1.32)]);
  yield* p.burst([outline(PAD, 1), outline(LOBE, 1.6), outline(LIP, 1), outline(FOLD, 1.8), outline(PODTOP, 1.8), outline(POD, 1.8), ink([[470, 248], [505, 215], [540, 178]], [1, 1.8, 0.6], g), ink([[480, 230], [520, 226]], [1.6, 0.5], g)], { rate: 0.1 });
  yield* p.brushOptions({ Grosor: 0.006, Carga: 0.02 });
  yield* p.burst(SEEDS.map(([x, y]) => limb([[x - 2.5, y + 0.6, 4], [x + 2.5, y - 0.6, 4]], 0.006)), { rate: 0.25 });
  yield* p.wait(8);
  yield* p.dry();

  // 7. Gatos: se pintan a la vez los que comparten color, como haría quien no quiere lavar el pincel.
  type Job = { color: string; load: number; strokes: Pt[][] };
  const pour = function* (jobs: Job[], brush: { Grosor: number; Agua: number; Punta: boolean }, rate: number, byHand = 0): Script {
    let first = true;
    for (const color of new Set(jobs.map((q) => q.color))) {
      yield* p.color(color);
      const mine = jobs.filter((q) => q.color === color);
      for (const load of new Set(mine.map((q) => q.load))) {
        yield* p.brushOptions(first ? { ...brush, Carga: load } : { Carga: load });
        const strokes = mine.filter((q) => q.load === load).flatMap((q) => q.strokes), hand = first ? byHand : 0;
        for (const s of strokes.slice(0, hand)) yield* p.stroke(s, 4, 0.3);
        yield* p.burst(strokes.slice(hand), { hands: 3, speed: 4, rate });
        first = false;
      }
    }
  };
  const order = ['Gutagamba', 'Rojo pirrol', 'Siena tostada', 'Amarillo hansa', 'Verde savia', 'Violeta dioxazina', 'Gris de Payne'];
  const coats = (base: boolean): Job[] => CATS.flatMap((c, n) => c.coat.filter((_, i) => (i === 0) === base).map(([color, load, m]): Job => {
    const f = fill(shape(smooth(m)), 0.0165, base && n < 5 ? 0.0145 : 0.01);
    return { color, load, strokes: base ? f.reverse() : [...f, ...nearby(blots(shape(m), 5, 0.03), at(...m[0]))] };
  })).sort((a, z) => order.indexOf(a.color) - order.indexOf(z.color));
  yield* pour(coats(true), { Grosor: 0.0155, Agua: 0.016, Punta: false }, 0.5, 1);
  yield* pour(coats(false), { Grosor: 0.0115, Agua: 0.007, Punta: false }, 0.5);
  yield* pour(CATS.flatMap((c) => (c.tail ? [{ color: c.tail.color, load: c.tail.load, strokes: [limb(c.tail.line, 0.0115)] }] : [])), { Grosor: 0.0115, Agua: 0.007, Punta: true }, 0.15);
  yield* p.wait(8);
  yield* p.dry();
  // Orejas, mejillas y rayas.
  const b = 0.0085;
  yield* pour(CATS.map((c): Job => ({
    color: c.pink[0], load: c.pink[1],
    strokes: [...c.ears.map(([l, t, r]) => limb([[(l[0] + r[0]) / 2, (l[1] + r[1]) / 2 + 2, 12], [(l[0] + r[0] + 4 * t[0]) / 6, (l[1] + r[1] + 4 * t[1]) / 6 + 1, 6], [t[0], t[1] + 2, 1.5]], b)),
      ...(c.blush ?? []).map(([x, y]) => limb([[x - 6, y, 8], [x, y, 11], [x + 6, y, 8]], b))],
  })), { Grosor: b, Agua: 0.008, Punta: true }, 0.2);
  yield* p.wait(8);
  yield* p.dry();
  yield* pour(CATS.flatMap((c) => (c.stripes ? [{ color: c.stripes[0], load: c.stripes[1], strokes: c.stripes[2].map((k) => limb(k, b)) }] : [])), { Grosor: b, Agua: 0.007, Punta: true }, 0.15);
  yield* p.wait(8);
  yield* p.dry();
  yield* p.unmask();

  // 8. Contornos: cada gato de un trazo; luego colas, patas y caras.
  const o = 0.006;
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: o, Agua: 0.004, Carga: 0.048, Punta: true });
  for (const c of CATS) yield* p.stroke(ink(contour(c), [3.8], o), 5, 0);
  const tail = (k: Knot[]): Pt[] => {
    const [q, e] = k.slice(-2), d = Math.hypot(e[0] - q[0], e[1] - q[1]), flat = (s: Knot[]): XY[] => s.map(([x, y]) => [x, y]);
    return ink(smooth([...flat(edge(k, 0.5, 0)), [e[0] + ((e[0] - q[0]) / d) * e[2] * 0.5, e[1] + ((e[1] - q[1]) / d) * e[2] * 0.5], ...flat(edge(k, -0.5, 0)).reverse()], false), [3], o);
  };
  const paw = (c: Cat, k: number): Pt[] => {
    const x = c.x + c.rx * k, y = c.y + c.ry;
    return ink([[x - 6, y - 2], [x - 3, y - 7], [x + 5, y - 7], [x + 8, y - 2]], [1.6, 2.2, 2.2, 1.4], o);
  };
  yield* p.burst([...CATS.flatMap((c) => (c.tail ? [tail(c.tail.line)] : [])), ...CATS.flatMap((c) => [paw(c, -0.42), paw(c, 0.22)])], { rate: 0.2 });
  yield* p.brushOptions({ Grosor: 0.0052, Agua: 0.003, Carga: 0.05, Punta: false });
  yield* p.burst(CATS.flatMap((c) => c.eyes.map(([x, y]) => line([[x, y - 1.6], [x, y + 1.6], [x, y - 1.6], [x, y + 1.6], [x, y - 1]]))), { rate: 0.12 });
  yield* p.brushOptions({ Grosor: g, Carga: 0.036, Punta: true });
  yield* p.burst(CATS.flatMap((c, n): Pt[][] => {
    const [x, y] = c.mouth, l = c.x - c.rx, r = c.x + c.rx, v = c.y - 1;
    return [ink([[x - 6, y], [x - 3, y + 2], [x, y - 1.5], [x + 3, y + 2], [x + 6, y]], [1, 2, 1.8, 2, 1], g),
      ...(n === 6 ? [ink([[r - 2, v - 6], [r + 9, v - 4]], [1, 1.8], g), ink([[r - 3, v], [r + 9, v + 3]], [1, 1.8], g)]
        : [ink([[l - 11, v - 6], [l + 5, v - 5]], [1, 1.8], g), ink([[l - 10, v + 5], [l + 4, v]], [1, 1.8], g), ink([[r - c.rx * 0.7, v - 3], [r - c.rx * 0.46, v - 4]], [1.8, 1], g), ink([[r - c.rx * 0.68, v + 4], [r - c.rx * 0.46, v + 8]], [1.8, 1], g)])];
  }), { rate: 0.25 });

  // 9. Peces: un toque con barriga, aletas transparentes y contorno.
  const fb = 0.013, ff = 0.0065;
  const fish = (x: number, y: number, l: number, a: number, color: string, load: number) => {
    const P = (f: number, s: number): XY => [x + l * (f * Math.cos(a) - s * Math.sin(a)), y + l * (f * Math.sin(a) + s * Math.cos(a))];
    const k = (f: number, s: number, d: number): Knot => [...P(f, s), d];
    return {
      color, load,
      body: limb([k(0.5, 0, 4), k(0.3, -0.02, l * 0.24), k(0.05, 0, l * 0.24), k(-0.25, 0, l * 0.1), k(-0.32, 0, 2)], fb),
      fins: [[k(-0.28, 0, 2), k(-0.45, -0.1, 6), k(-0.62, -0.14, 1)], [k(-0.28, 0, 2), k(-0.4, 0.12, 6), k(-0.5, 0.27, 1)], [k(0.12, -0.1, 3), k(-0.02, -0.2, 5), k(-0.12, -0.2, 1)], [k(0.12, 0.1, 2), k(0.06, 0.2, 4), k(0.02, 0.26, 1)]].map((q) => limb(q, ff)),
      marks: [ink([P(0.48, 0), P(0.3, -0.13), P(0.05, -0.12), P(-0.28, -0.03)], [1, 1.8, 1.6, 0.8], g), ink([P(0.48, 0.02), P(0.3, 0.11), P(0.05, 0.12), P(-0.28, 0.04)], [0.8, 1.4, 1.2, 0.6], g), ink([P(0.22, -0.08), P(0.19, 0), P(0.22, 0.08)], [0.8, 1.6, 0.8], g),
        limb([k(0.375, -0.03, 4), k(0.37, -0.025, 4)], g)],
    };
  };
  const school = [fish(232, 657, 58, -0.12, 'Gutagamba', 0.0075), fish(360, 579, 52, 2.75, 'Gutagamba', 0.016), fish(305, 708, 40, -0.2, 'Azul cerúleo', 0.01)];
  for (const s of school) {
    yield* p.color(s.color);
    yield* p.brushOptions({ Grosor: fb, Agua: 0.007, Carga: s.load });
    yield* p.stroke(s.body, 2, 0);
    yield* p.brushOptions({ Grosor: ff, Carga: s.load * 0.6 });
    yield* p.burst(s.fins, { rate: 0.3 });
  }
  // El lomo, más encendido, en húmedo.
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: ff, Agua: 0.003, Carga: 0.012 });
  yield* p.burst([limb([[258, 650, 4], [242, 650, 6], [222, 655, 2]], ff), limb([[340, 585, 4], [354, 577, 6], [374, 571, 2]], ff)], { rate: 0.2 });
  yield* p.wait(8);
  yield* p.dry();
  yield* p.color('Sombra tostada');
  yield* p.brushOptions({ Grosor: g, Agua: 0.003, Carga: 0.017 });
  yield* p.burst(school.flatMap((s) => s.marks), { rate: 0.25 });

  // 10. Nenúfares, hierbas y reflejos.
  for (const tone of ['lime', 'teal'] as const) {
    const set = PADS.filter((q) => q.tone === tone), lime = tone === 'lime';
    yield* p.color(lime ? 'Amarillo hansa' : 'Verde savia');
    yield* p.brushOptions({ Grosor: 0.0105, Agua: 0.012, Carga: lime ? 0.011 : 0.009, Punta: false });
    yield* p.burst(set.map((q) => line([...oval(q.x, q.y, Math.max(1, q.rx - 8), Math.max(0.5, q.ry - 7), 0, 6.5, 18), [q.x, q.y]])), { hands: 2, speed: 3 });
    yield* p.color(lime ? 'Verde savia' : 'Azul cerúleo');
    yield* p.brushOptions({ Grosor: 0.009, Agua: 0.004, Carga: lime ? 0.006 : 0.014 });
    yield* p.burst(set.map((q) => line([[q.x - q.rx * 0.4, q.y + 1], [q.x + q.rx * 0.2, q.y + 2]])), { hands: 2, speed: 2 });
  }
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: 0.009, Agua: 0.004, Carga: 0.011 });
  yield* p.burst(drops([[[625, 884], [600, 886]], [[660, 888], [638, 886]], [[470, 893], [490, 894]]]), { hands: 2, speed: 2 });
  yield* p.wait(8);
  yield* p.dry();
  yield* p.brushOptions({ Grosor: g, Agua: 0.003, Carga: 0.014, Punta: true });
  yield* p.burst(PADS.flatMap((q) => [ink(oval(q.x, q.y, q.rx, q.ry, 0.3, 6.5), [1.5], g), ...[0.4, 2.2, 3.6, 5.2].map((a) => ink([[q.x, q.y], [q.x + q.rx * 0.85 * Math.cos(a), q.y + q.ry * 0.85 * Math.sin(a)]], [1.4, 0.5], g))]), { rate: 0.4 });
  yield* p.color('Verde savia');
  yield* p.brushOptions({ Grosor: 0.006, Agua: 0.004, Carga: 0.014 });
  yield* p.burst(PADS.flatMap((q) => (q.stem ? [limb(q.stem, 0.006)] : [])), { rate: 0.2 });
  yield* p.brushOptions({ Carga: 0.0055 });
  const reeds: Knot[][] = [[[602, 880, 4], [612, 830, 4], [634, 762, 5], [660, 715, 5], [698, 692, 2]], [[586, 888, 4], [598, 840, 4], [612, 780, 2], [608, 752, 0.8]], [[614, 868, 5], [622, 835, 4], [632, 806, 1]], [[604, 862, 3], [606, 815, 2.4], [616, 775, 0.8]], [[668, 862, 3], [676, 852, 3], [684, 848, 0.8]]];
  for (const r of reeds.slice(0, 2)) yield* p.stroke(limb(r, 0.006), 3, 0.4);
  yield* p.burst(reeds.slice(2).map((r) => limb(r, 0.006)), { rate: 0.2 });

  // 11. Espinitas y bordes de los tallos, pistilos, ondas y motas del agua.
  yield* p.color('Sombra tostada');
  yield* p.brushOptions({ Grosor: g, Agua: 0.003, Carga: 0.026 });
  const thorns = [STEMS[0], STEMS[2], STEMS[3], STEMS[4]].flatMap((k) => k.slice(1).flatMap((to, i) => Array.from({ length: 3 }, (): Pt[] => {
    const from = k[i], t = p.rand(), s = p.rand() < 0.5 ? 1 : -1, l = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const nx = (-(to[1] - from[1]) / l) * s, ny = ((to[0] - from[0]) / l) * s, x = from[0] + (to[0] - from[0]) * t + nx * from[2] * 0.45, y = from[1] + (to[1] - from[1]) * t + ny * from[2] * 0.45;
    return ink([[x, y], [x + nx * 4, y + ny * 4 - 1]], [2, 0.6], g);
  })));
  yield* p.burst([...STEMS.flatMap((k) => [limb(edge(k, 0.5, 0.12), g), limb(edge(k, -0.5, 0.1), g)]), ...thorns], { rate: 0.5 });
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.0065, Carga: 0.022 });
  yield* p.stroke(limb([[440, 108, 7], [452, 108, 8]], 0.0065), 1.5, 0);
  yield* p.color('Siena tostada');
  yield* p.brushOptions({ Grosor: g, Carga: 0.018 });
  yield* p.burst([[462, 90], [468, 103], [466, 109], [431, 118], [436, 124], [442, 126], [449, 122]].map(([x, y]) => ink([[448, 108], [(448 + x) / 2, (108 + y) / 2 - 1], [x, y]], [1.4, 1.2, 0.5], g)), { rate: 0.3 });
  yield* p.color('Gris de Payne');
  yield* p.brushOptions({ Grosor: 0.005, Agua: 0.004, Carga: 0.0022 });
  yield* p.burst([...[[110, 745, 14, 3], [150, 719, 10, 2], [193, 718, 7, 2], [251, 940, 10, 3], [690, 890, 18, 5], [715, 895, 14, 5]].map(([x, y, rx, ry]) => ink(oval(x, y, rx, ry, 0, 5.6, 14), [2], 0.005)), ...tuft(...at(175, 702), 0.05, 12, 0.007)], { rate: 0.2 });
  yield* p.wait(40);
  yield* p.dry();
  yield* p.wait(60);
}
