import { brushwork, framing, inside, nearby, type Knot, type Shape } from './brushwork';
import type { Performer, Pt, Script } from './performer';

/** La referencia mide 736×1104: se añade papel a los lados. */
const { at, shape, limb } = framing(-29, -4, 834);
type XY = [number, number];

// Trazado sobre dos ampliaciones de la referencia (2,2×): `A`, la hoja y la cabeza; `B`, el cuerpo.
const A = (pts: XY[]): XY[] => pts.map(([x, y]): XY => [x / 2.2 + 100, y / 2.2 + 70]);
const B = (pts: XY[]): XY[] => pts.map(([x, y]): XY => [x / 2.2 + 100, y / 2.2 + 560]);
const knots = (pts: XY[], d: number[]): Knot[] => pts.map(([x, y], i): Knot => [x, y, d[Math.min(i, d.length - 1)]]);

const LEAF: Shape = shape(A([[425, 570], [400, 590], [330, 603], [230, 592], [150, 555], [122, 535], [205, 515], [255, 510], [262, 490], [190, 455], [125, 405], [145, 375], [150, 330], [110, 245],
  [165, 275], [235, 300], [280, 310], [298, 285], [250, 210], [240, 180], [300, 145], [297, 100], [325, 75], [345, 35], [365, 55], [385, 85], [440, 85], [450, 165], [480, 220], [530, 235], [575, 190],
  [610, 120], [632, 70], [665, 100], [720, 110], [750, 80], [810, 70], [880, 30], [845, 120], [848, 180], [865, 200], [770, 265], [738, 310], [735, 355], [780, 385], [860, 370], [968, 328], [960, 360],
  [1010, 395], [1040, 440], [1130, 452], [1060, 480], [960, 548], [830, 540], [810, 565], [830, 590], [950, 610], [905, 660], [895, 700], [940, 770], [870, 755], [770, 768], [720, 740], [660, 770],
  [610, 700], [610, 760], [540, 735], [455, 738], [425, 690], [412, 620]]));
/** Sectores de la hoja entre nervios, de claro a oscuro. */
const AMBER: Shape[] = ([
  [[430, 560], [530, 240], [575, 190], [632, 75], [640, 120], [610, 290], [510, 410]],
  [[420, 568], [400, 590], [330, 600], [230, 590], [135, 540], [205, 518], [300, 512]],
  [[438, 600], [415, 622], [428, 690], [457, 735], [540, 732], [600, 750], [520, 650]],
] as XY[][]).map((s) => shape(A(s)));
const RUST: Shape = shape(A([[432, 568], [600, 512], [780, 475], [1000, 455], [1110, 454], [1060, 478], [960, 545], [830, 538], [806, 565], [828, 592], [945, 611], [900, 660], [890, 700], [935, 766], [870, 715], [700, 620]]));
const UMBER: Shape[] = ([
  [[422, 555], [352, 65], [385, 88], [438, 88], [448, 165], [480, 222], [528, 242], [500, 400]],
  [[612, 700], [660, 690], [725, 712], [780, 685], [870, 712], [930, 764], [870, 752], [770, 764], [720, 737], [660, 766]],
] as XY[][]).map((s) => shape(A(s)));

const SCARF = B([[215, 60], [270, 22], [320, 60], [370, 110], [450, 140], [540, 140], [640, 110], [750, 65], [820, 45], [890, 90], [930, 150], [935, 200], [900, 240], [830, 270], [760, 320], [680, 350], [580, 365],
  [470, 365], [380, 330], [300, 270], [235, 210], [205, 140]]);
const TAILS: XY[][] = [
  B([[690, 362], [760, 322], [880, 275], [940, 350], [1000, 430], [1080, 500], [1060, 550], [1040, 610], [1005, 668], [940, 600], [850, 540], [760, 460], [705, 405]]),
  B([[890, 258], [940, 290], [1010, 320], [1080, 325], [1190, 300], [1183, 360], [1190, 410], [1155, 430], [1150, 490], [1120, 520], [1080, 480], [1000, 430], [940, 370]]),
];
const ARM = B([[140, 75], [160, 48], [190, 50], [202, 80], [205, 150], [238, 220], [258, 272], [205, 262], [165, 190], [140, 115]]);
const PAW = B([[670, 385], [640, 402], [615, 470], [625, 520], [660, 530], [700, 526], [702, 450], [690, 400]]);
const FEET: XY[][] = [
  B([[425, 818], [500, 822], [498, 880], [500, 928], [440, 943], [375, 930], [382, 900], [420, 878]]),
  B([[615, 818], [694, 822], [692, 880], [708, 928], [640, 943], [592, 922], [606, 880]]),
];
const EAR = A([[745, 935], [790, 930], [825, 955], [828, 1000], [800, 1035], [765, 1045], [745, 1010], [735, 965]]);

/** Púas: pares de bordes (por fuera, por dentro) que recorren cabeza y cuerpo. */
const QUILLS: { outer: XY[]; inner: XY[]; n: number; lean: number }[] = [
  { n: 150, lean: 0.35, outer: A([[208, 1118], [228, 1050], [242, 965], [268, 880], [325, 790], [430, 762], [520, 748], [610, 760], [720, 798], [800, 850], [860, 915]]),
    inner: A([[285, 1075], [300, 1010], [318, 950], [345, 905], [385, 885], [440, 888], [520, 900], [600, 905], [680, 935], [725, 965], [750, 985]]) },
  { n: 46, lean: 0.3, outer: A([[870, 940], [900, 990], [912, 1050], [920, 1100], [930, 1160]]), inner: A([[790, 1010], [760, 1050], [765, 1090], [800, 1120], [860, 1150]]) },
  { n: 92, lean: 0.5, outer: B([[158, 232], [138, 330], [143, 430], [160, 510], [178, 590], [215, 670], [258, 748], [330, 802], [410, 825]]),
    inner: B([[215, 270], [226, 350], [216, 440], [222, 520], [245, 600], [285, 680], [330, 735], [380, 780], [420, 800]]) },
  { n: 70, lean: 0.5, outer: B([[935, 590], [938, 640], [925, 705], [890, 760], [830, 802], [770, 825], [715, 840]]), inner: B([[845, 560], [845, 620], [825, 680], [795, 735], [755, 780], [725, 800], [700, 812]]) },
];

/** «Erizo con hoja de otoño»: veladuras cálidas y, encima, rayitas de punta afinada como de lápiz. */
export function* paintHedgehog(p: Performer): Script {
  const { jit, pick, rows, bumps, blots } = brushwork(p);
  const fill = (m: Shape, dv: number, inset: number): Pt[][] => [...bumps(m, dv, inset), rows(m, dv, inset)].filter((s) => s.length);
  const line = (pts: XY[], d: number[], g: number): Pt[] => limb(knots(pts, d), g);
  const shrink = (m: Shape, k: number): Shape => {
    const cu = m.reduce((a, q) => a + q[0], 0) / m.length, cv = m.reduce((a, q) => a + q[1], 0) / m.length;
    return m.map(([u, v]) => [cu + (u - cu) * k, cv + (v - cv) * k]);
  };
  /** Rayitas paralelas (ángulo en radianes) dentro de una figura. */
  const hatch = (m: Shape, n: number, len: number, angle: number, d: number, g: number): Pt[][] => nearby(blots(m, n, 0.001), m[0]).map(([q]) => {
    const a = angle + jit(0.25), l = (len * pick(0.6, 1.3)) / 2, w = (d * pick(0.7, 1.3)) / 2 / 834 / g, pr = Math.max(0.05, (w - 0.12) / 1.32);
    return [[q[0] - Math.cos(a) * l, q[1] - Math.sin(a) * l * 0.75, 0.02], [q[0], q[1], pr], [q[0] + Math.cos(a) * l, q[1] + Math.sin(a) * l * 0.75, 0.02]];
  });
  const along = (path: XY[], t: number): XY => {
    const s = t * (path.length - 1), i = Math.min(Math.floor(s), path.length - 2), f = s - i;
    return [path[i][0] + (path[i + 1][0] - path[i][0]) * f, path[i][1] + (path[i + 1][1] - path[i][1]) * f];
  };

  yield* p.wait(60);

  // 1. Reserva: el brillo de los ojos.
  yield* p.options('Enmascarar', { Grosor: 0.003 });
  yield* p.stroke([at(364.5, 536), at(365.5, 537)], 0.6, 0);
  yield* p.stroke([at(268, 524), at(268.5, 525)], 0.6, 0);

  // 2. Hoja: amarillo por toda la figura, con gutagamba entrando en húmedo.
  yield* p.palette('clasica');
  yield* p.color('Gutagamba');
  yield* p.brushOptions({ Grosor: 0.016, Agua: 0.016, Carga: 0.017, Punta: false });
  const whole = fill(LEAF, 0.018, 0.016);
  yield* p.stroke(whole[whole.length - 1], 4);
  yield* p.burst(whole.slice(0, -1), { hands: 4, speed: 4 });
  // Contorno con puntas nítidas.
  yield* p.brushOptions({ Grosor: 0.009, Agua: 0.011, Carga: 0.02, Punta: true });
  const rim: Pt[][] = LEAF.map(([u, v], i) => {
    const [u1, v1] = LEAF[(i + 1) % LEAF.length], cu = 0.45, cv = 0.22, k = 0.02;
    const to = (x: number, y: number): XY => { const d = Math.hypot(cu - x, cv - y); return [x + ((cu - x) / d) * k * 0.45, y + ((cv - y) / d) * k * 0.35]; };
    return [[u, v, 0.05], [...to(u + (u1 - u) * 0.3, v + (v1 - v) * 0.3), 0.45], [...to(u + (u1 - u) * 0.7, v + (v1 - v) * 0.7), 0.45], [u1, v1, 0.05]];
  });
  yield* p.burst(rim, { rate: 0.6 });
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.014, Agua: 0.004, Carga: 0.0024, Punta: false });
  yield* p.burst(nearby(blots(LEAF, 16, 0.04), at(170, 200)), { hands: 3, speed: 3 });
  yield* p.wait(10);
  yield* p.dry();

  // 3. Sectores: ámbar, rojizo y tierra, cada uno con su capa y el borde en los nervios.
  yield* p.color('Siena tostada');
  yield* p.brushOptions({ Grosor: 0.011, Agua: 0.012, Carga: 0.007, Punta: false });
  yield* p.burst(AMBER.flatMap((m) => fill(m, 0.013, 0.01)), { hands: 3, speed: 3.5 });
  yield* p.brushOptions({ Carga: 0.0115 });
  yield* p.burst(fill(RUST, 0.013, 0.01), { hands: 2, speed: 3.5 });
  yield* p.color('Sombra tostada');
  yield* p.brushOptions({ Carga: 0.0055 });
  yield* p.burst(UMBER.flatMap((m) => fill(m, 0.013, 0.01)), { hands: 2, speed: 3.5 });
  yield* p.wait(10);
  yield* p.dry();

  // 4. Rayado de la hoja, como de lápiz, siguiendo los nervios.
  yield* p.color('Siena tostada');
  yield* p.brushOptions({ Grosor: 0.004, Agua: 0.003, Carga: 0.011, Punta: true });
  yield* p.burst([...hatch(AMBER[0], 26, 0.06, -1.15, 3, 0.004), ...hatch(AMBER[1], 22, 0.035, 0.1, 3, 0.004), ...hatch(AMBER[2], 20, 0.05, 0.8, 3, 0.004), ...hatch(RUST, 70, 0.045, 0.1, 3.5, 0.004)], { rate: 0.5 });
  yield* p.color('Sombra tostada');
  yield* p.brushOptions({ Carga: 0.011 });
  yield* p.burst([...hatch(UMBER[0], 60, 0.04, 1.35, 3, 0.004), ...hatch(UMBER[1], 34, 0.03, 0.9, 3, 0.004), ...hatch(RUST, 34, 0.05, 0.12, 2.5, 0.004)], { rate: 0.5 });
  yield* p.color('Gutagamba');
  yield* p.brushOptions({ Carga: 0.03 });
  yield* p.burst([...hatch(shape(A([[560, 480], [700, 270], [860, 60], [830, 180], [730, 300], [780, 390], [960, 350], [1000, 430], [700, 470]])), 46, 0.06, -0.6, 3, 0.004),
    ...hatch(shape(A([[130, 270], [270, 320], [330, 100], [400, 540], [280, 490], [140, 400]])), 40, 0.05, 1.3, 3, 0.004)], { rate: 0.5 });

  // Nervios y pecíolo, a mano.
  yield* p.color('Siena tostada');
  yield* p.brushOptions({ Grosor: 0.006, Agua: 0.004, Carga: 0.034 });
  const g = 0.006;
  const veins: [XY[], number[]][] = [
    [A([[425, 568], [395, 380], [365, 190], [345, 45]]), [7, 5, 4, 1]], [A([[428, 566], [520, 400], [640, 265], [780, 125], [878, 35]]), [6, 5, 4, 3, 1]],
    [A([[430, 568], [600, 512], [780, 476], [960, 460], [1115, 453]]), [6, 5, 5, 4, 1]], [A([[424, 568], [330, 500], [240, 420], [135, 290]]), [5, 3, 2, 1]], [A([[424, 572], [300, 565], [130, 537]]), [5, 4, 1]],
    [A([[432, 576], [560, 640], [720, 680], [880, 730]]), [5, 4, 3, 1]],
  ];
  for (const [pts, d] of veins) yield* p.stroke(line(pts, d, g), 3, 0.5);
  yield* p.burst(([[[395, 375], [350, 355], [320, 340]], [[380, 270], [335, 250], [300, 215]], [[520, 410], [590, 418], [690, 400]], [[610, 300], [650, 300], [690, 295]], [[615, 285], [625, 180], [632, 90]],
    [[690, 215], [760, 222], [840, 205]], [[770, 450], [800, 410], [840, 390]], [[860, 470], [900, 475], [925, 500]], [[720, 690], [745, 660], [750, 640]], [[600, 535], [700, 550], [800, 560]]] as XY[][])
    .map((v) => line(A(v), [3.5, 3, 0.8], g)), { rate: 0.15 });
  yield* p.color('Gutagamba');
  yield* p.brushOptions({ Grosor: 0.0075, Agua: 0.005, Carga: 0.03 });
  yield* p.stroke(line(A([[425, 568], [370, 650], [310, 760], [250, 900], [215, 1030], [185, 1130]]), [8, 9, 8, 8, 9, 10], 0.0075), 3, 0.4);
  yield* p.color('Siena tostada');
  yield* p.brushOptions({ Grosor: 0.006, Carga: 0.026 });
  yield* p.stroke(line(A([[428, 570], [377, 653], [317, 763], [257, 903], [222, 1033], [196, 1125]]), [8, 6, 4, 3, 3, 2], 0.006), 3, 0.4);

  // 5. Cuerpo: sombras cálidas muy aguadas, sobre papel húmedo para que no tengan borde.
  yield* p.color('Agua');
  yield* p.brushOptions({ Grosor: 0.035, Agua: 0.011, Punta: false });
  yield* p.stroke(rows(shape(B([[230, 290], [400, 360], [680, 370], [830, 560], [820, 680], [690, 790], [420, 790], [270, 640], [225, 450]])), 0.034, 0.03), 6);
  yield* p.color('Siena tostada');
  yield* p.brushOptions({ Grosor: 0.022, Agua: 0.004, Carga: 0.0022 });
  yield* p.burst([B([[240, 480], [260, 600]]), B([[480, 560], [500, 780]]), B([[780, 640], [740, 750]]), B([[320, 740], [400, 780]])].map((s) => s.map(([x, y]) => at(x, y))), { hands: 2, speed: 3 });
  yield* p.brushOptions({ Grosor: 0.016, Agua: 0.004, Carga: 0.006 });
  yield* p.stroke(B([[245, 290], [330, 345], [460, 388], [580, 388], [660, 372]]).map(([x, y]) => at(x, y)), 3, 0.6);
  yield* p.color('Sombra tostada');
  yield* p.brushOptions({ Grosor: 0.016, Agua: 0.003, Carga: 0.0032 });
  yield* p.stroke(B([[250, 285], [350, 345], [470, 382], [640, 368]]).map(([x, y]) => at(x, y)), 3, 0.6);
  yield* p.stroke(B([[715, 445], [740, 500], [790, 530], [700, 560]]).map(([x, y]) => at(x, y)), 3, 0.6);
  yield* p.wait(10);
  yield* p.dry();
  // Cara: hocico, mejillas y frente.
  yield* p.color('Siena tostada');
  yield* p.brushOptions({ Grosor: 0.02, Agua: 0.014, Carga: 0.002 });
  yield* p.stroke(A([[430, 985], [500, 975], [530, 1020], [460, 1060], [410, 1080], [470, 1100]]).map(([x, y]) => at(x, y)), 3, 1);
  yield* p.color('Siena tostada');
  yield* p.brushOptions({ Grosor: 0.022, Agua: 0.012, Carga: 0.0035 });
  yield* p.stroke(A([[575, 1088], [625, 1100]]).map(([x, y]) => at(x, y)), 2, 1);
  yield* p.stroke(A([[318, 1000], [312, 1040]]).map(([x, y]) => at(x, y)), 2, 1);
  yield* p.wait(10);
  yield* p.dry();

  // 6. Oreja, brazo, mano y patas: tierra rosada y contorno fino.
  yield* p.color('Siena tostada');
  yield* p.brushOptions({ Grosor: 0.01, Agua: 0.012, Carga: 0.0042 });
  yield* p.burst([EAR, ARM, PAW, ...FEET].flatMap((m) => fill(shape(m), 0.012, 0.0095)), { hands: 2, speed: 3 });
  yield* p.color('Sombra tostada');
  yield* p.brushOptions({ Grosor: 0.012, Agua: 0.003, Carga: 0.005 });
  yield* p.burst([B([[440, 835], [485, 840]]), B([[630, 835], [680, 840]]), A([[765, 940], [810, 955]]), B([[390, 928], [480, 932]]), B([[600, 928], [690, 930]])].map((s) => s.map(([x, y]) => at(x, y))), { hands: 2, speed: 2 });
  yield* p.wait(10);
  yield* p.dry();

  // 7. Bufanda: naranja luminoso, rojo en húmedo y sombras en los pliegues.
  const knit = [SCARF, ...TAILS].map(shape);
  yield* p.color('Gutagamba');
  yield* p.brushOptions({ Grosor: 0.0145, Agua: 0.016, Carga: 0.019 });
  yield* p.stroke(rows(knit[0], 0.016, 0.014), 4);
  yield* p.burst([...bumps(knit[0], 0.016, 0.014), ...knit.slice(1).flatMap((m) => fill(m, 0.016, 0.013))], { hands: 3, speed: 4 });
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.0135, Agua: 0.004, Carga: 0.0115 });
  yield* p.burst(knit.flatMap((m, i) => nearby(blots(shrink(m, [0.78, 0.6, 0.55][i]).map(([u, v]): [number, number] => [u, v + (i ? 0 : 0.014)]), [34, 18, 12][i], 0.025), m[0])), { hands: 3, speed: 3.5 });
  yield* p.wait(10);
  yield* p.dry();
  yield* p.brushOptions({ Grosor: 0.011, Agua: 0.011, Carga: 0.0075 });
  yield* p.burst([B([[225, 150], [300, 250], [390, 312], [480, 345], [590, 345], [690, 325], [800, 265], [900, 205]]), B([[895, 110], [918, 170]]), B([[720, 372], [800, 320], [890, 290]]), B([[725, 415], [800, 475], [880, 540]]),
    B([[940, 560], [985, 470], [1010, 430]]), B([[935, 310], [985, 380]])].map((s) => s.map(([x, y]) => at(x, y))), { hands: 2, speed: 3 });
  yield* p.wait(10);
  yield* p.dry();
  // Punto: columnas de «V» en rojo, y encima las sombras en tierra.
  const Vs = (m: XY[], dir: number, cw: number, ch: number, d: number, gr: number): Pt[][] => {
    const s = shape(m), xs = m.map((q) => q[0]), ys = m.map((q) => q[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const ca = Math.cos(dir), sa = Math.sin(dir), span = 260, out: Pt[][] = [];
    const ok = (q: XY): boolean => inside(s, ...at(...q));
    for (let i = -span; i < span; i += cw) for (let j = -span; j < span; j += ch) for (const h of [-1, 1]) {
      const P = (a: number, b: number): XY => [cx + (i + a) * ca - (j + b) * sa, cy + (i + a) * sa + (j + b) * ca];
      const q0 = P(h * cw * 0.46, -ch * 0.55), q1 = P(h * cw * 0.22, 0), q2 = P(h * 0.5, ch * 0.6);
      if (ok(q1) && ok(q0) && ok(q2)) out.push(limb([[q0[0] + jit(1.5), q0[1] + jit(1.5), 1], [...q1, d * pick(0.75, 1.25)], [...q2, 1]], gr));
    }
    return out;
  };
  yield* p.brushOptions({ Grosor: 0.0052, Agua: 0.004, Carga: 0.02, Punta: true });
  yield* p.burst([...Vs(SCARF, -0.06, 19, 14, 4.4, 0.0052), ...Vs(TAILS[0], -0.75, 18, 14, 4.2, 0.0052), ...Vs(TAILS[1], -1.2, 18, 14, 4, 0.0052)], { rate: 0.6 });
  yield* p.color('Sombra tostada');
  yield* p.brushOptions({ Grosor: 0.0048, Agua: 0.004, Carga: 0.024 });
  const folds: XY[][] = [B([[205, 130], [235, 210], [300, 272], [380, 332], [470, 366], [580, 366]]), B([[580, 366], [680, 350], [760, 318], [830, 272], [905, 238]]), B([[692, 365], [710, 410], [765, 464], [850, 542], [940, 602]]),
    B([[880, 272], [925, 345], [995, 425]]), B([[960, 600], [965, 530], [1000, 450]]), B([[1000, 432], [1060, 432], [1090, 460]]), B([[1100, 440], [1095, 380], [1110, 330]]), B([[270, 22], [320, 60], [370, 110], [450, 140], [540, 138], [640, 110], [750, 66], [820, 46]]),
    B([[205, 70], [203, 140], [235, 212]]), B([[700, 385], [760, 335], [850, 285]]), B([[705, 395], [790, 345], [870, 290]])];
  for (const f of folds.slice(0, 3)) yield* p.stroke(line(f, [2, 6, 7, 7, 5, 2], 0.0048), 2.8, 0.6);
  yield* p.burst(folds.slice(3).map((f) => line(f, [2, 5, 6, 5, 2], 0.0048)), { rate: 0.2 });
  yield* p.brushOptions({ Grosor: 0.004, Carga: 0.012 });
  yield* p.burst(Vs(SCARF, -0.06, 38, 28, 3, 0.004), { rate: 0.5 });
  // Flecos.
  const tassel = (from: XY[], to: XY[], n: number): Pt[][] => Array.from({ length: n }, (_, i) => {
    const a = along(from, i / (n - 1)), b = along(to, i / (n - 1));
    return limb([[a[0], a[1], 2.5], [(a[0] + b[0]) / 2 + 2, (a[1] + b[1]) / 2 - 2, 4.5], [b[0] + jit(5), b[1] + jit(5), 1.5]], 0.0048);
  });
  yield* p.color('Rojo pirrol');
  yield* p.brushOptions({ Grosor: 0.0048, Carga: 0.024 });
  yield* p.burst([...tassel(B([[1000, 440], [960, 530], [935, 595]]), B([[1080, 500], [1055, 575], [1008, 668]]), 13), ...tassel(B([[1110, 330], [1095, 390], [1070, 450]]), B([[1190, 305], [1188, 410], [1120, 518]]), 14)], { rate: 0.4 });
  yield* p.wait(10);
  yield* p.dry();

  // 8. Púas: rayas oscuras de fuera hacia dentro, por varias filas.
  yield* p.palette('otono');
  yield* p.color('Sepia');
  yield* p.brushOptions({ Grosor: 0.0046, Agua: 0.003, Carga: 0.036 });
  const ear = shape(EAR);
  const spines = QUILLS.flatMap(({ outer, inner, n, lean }) => Array.from({ length: n }, (_, i) => {
    const t = (i + p.rand()) / n, o = along(outer, t), q = along(inner, Math.min(1, t + lean * 0.06)), r = p.rand() < 0.62 ? 0 : pick(0.25, 0.5), e = r + pick(0.5, 0.75);
    const P = (f: number): XY => [o[0] + (q[0] - o[0]) * f, o[1] + (q[1] - o[1]) * f];
    const a = P(r - 0.05 + jit(0.12)), m = P((r + e) / 2), b = P(e);
    return limb([[...a, 0.8], [m[0] + jit(2), m[1] + jit(2), pick(2.2, 4)], [...b, 1.2]], 0.0046);
  })).filter((s) => !s.some(([u, v]) => inside(ear, u, v)));
  for (const s of spines.slice(0, 5)) yield* p.stroke(s, 1.6, 0);
  yield* p.burst(spines.slice(5), { rate: 0.45 });
  yield* p.burst(Array.from({ length: 34 }, (_, i) => { const x = 465 + i * 7 + jit(5), y = 800 + jit(14); return line(B([[x, y - 14], [x + jit(6), y + 12]]), [2.6, 1], 0.0046); }), { rate: 0.4 });

  // 9. Pelo de la barriga y de la frente: rayitas claras de siena.
  yield* p.palette('clasica');
  yield* p.color('Siena tostada');
  yield* p.brushOptions({ Grosor: 0.004, Agua: 0.003, Carga: 0.0065 });
  const fur = Array.from({ length: 120 }, (): Pt[] => {
    const t = p.rand(), y = pick(400, 770), x = 250 + t * 540 + (y > 620 ? (0.5 - t) * (y - 620) * 0.9 : 0), l = pick(25, 70), k = (t - 0.5) * -0.45;
    return line(B([[x, y - l / 2], [x + k * l * 0.5, y], [x + k * l, y + l / 2]]), [0.8, 2, 0.6], 0.004);
  }).filter(([a]) => a[0] < at(395, 0)[0] || a[1] > at(0, 860)[1]);
  yield* p.burst(nearby(fur, at(220, 750)), { rate: 0.5 });
  yield* p.burst(Array.from({ length: 22 }, (): Pt[] => { const x = pick(380, 560), y = pick(915, 950); return line(A([[x, y], [460 + (x - 460) * 0.75, y + 30]]), [0.6, 1.8], 0.004); }), { rate: 0.5 });
  yield* p.color('Sombra tostada');
  yield* p.brushOptions({ Grosor: 0.004, Carga: 0.008 });
  yield* p.burst([...hatch(shape(B([[250, 285], [330, 340], [470, 375], [660, 370], [650, 400], [460, 410], [330, 380]])), 70, 0.018, 1.45, 2, 0.004), ...hatch(shape(B([[705, 440], [830, 545], [810, 580], [700, 560], [660, 535]])), 44, 0.02, 0.2, 2, 0.004),
    ...hatch(shape(A([[400, 1000], [520, 975], [520, 1050], [450, 1070], [385, 1060], [430, 1110]])), 34, 0.014, 0.4, 1.5, 0.004)], { rate: 0.6 });

  // 10. Contornos, ojos y nariz.
  const g2 = 0.004;
  yield* p.brushOptions({ Grosor: g2, Carga: 0.022 });
  const ring = (m: XY[], d: number): Pt[] => line([...m, m[0]], [d], g2);
  for (const m of [EAR, ARM, PAW]) yield* p.stroke(ring(m, 2.4), 2.6, 0.3);
  yield* p.burst([...FEET.map((m) => ring(m, 2.4)), ...[410, 432, 455].map((x) => line(B([[x, 905], [x - 4, 930]]), [1.2, 2.4], g2)), ...[625, 648, 670].map((x) => line(B([[x, 905], [x - 2, 930]]), [1.2, 2.4], g2)),
    ...[642, 662, 682].map((x) => line(B([[x, 495], [x - 2, 522]]), [1.2, 2.2], g2)), line(B([[165, 70], [180, 85], [170, 100]]), [1, 2, 1], g2)], { rate: 0.2 });
  yield* p.stroke(line(A([[368, 1050], [385, 1100], [440, 1130], [490, 1126], [516, 1110]]), [1.5, 2.6, 3, 2.6, 1], g2), 2, 0.4);
  yield* p.dry();
  const eye = (x: number, y: number, rx: number, ry: number): Pt[] => Array.from({ length: 22 }, (_, i) => { const a = i * 0.65, k = 1 - (i / 22) * 0.9; return at(x + rx * k * Math.cos(a), y + ry * k * Math.sin(a)); });
  yield* p.options('Pluma', { Grosor: 0.0058, Punta: false });
  yield* p.stroke(eye(361, 541, 9.5, 11.5), 2, 0);
  yield* p.stroke(eye(266.5, 528, 6, 9.5), 2, 0);
  yield* p.stroke(eye(285, 538, 10.5, 7.5), 2, 0);

  yield* p.wait(12);
  yield* p.dry();
  yield* p.unmask();

  // 11. Suelo: rayado pardo, denso bajo las patas y suelto hacia fuera.
  yield* p.palette('clasica');
  yield* p.color('Sombra tostada');
  yield* p.brushOptions({ Grosor: 0.014, Agua: 0.012, Carga: 0.0024 });
  yield* p.stroke(B([[230, 895], [380, 960], [590, 950], [900, 900], [720, 890]]).map(([x, y]) => at(x, y)), 4, 0.8);
  yield* p.dry();
  yield* p.brushOptions({ Grosor: 0.0042, Agua: 0.003, Carga: 0.006, Punta: true });
  yield* p.burst([...hatch(shape(B([[505, 880], [595, 880], [585, 955], [510, 960]])), 34, 0.05, 0, 2.4, 0.0042), ...hatch(shape(B([[705, 880], [1000, 890], [880, 945], [710, 955]])), 70, 0.07, 0, 2.4, 0.0042),
    ...hatch(shape(B([[230, 890], [375, 885], [380, 965], [200, 960]])), 44, 0.07, 0, 2.2, 0.0042), ...hatch(shape(B([[240, 955], [900, 950], [850, 990], [260, 990]])), 56, 0.08, 0, 2.2, 0.0042)], { rate: 0.6 });
  yield* p.color('Siena tostada');
  yield* p.brushOptions({ Grosor: 0.004, Carga: 0.008 });
  yield* p.burst(hatch(shape(B([[220, 890], [1000, 890], [880, 975], [220, 975]])), 60, 0.07, 0, 2.2, 0.004), { rate: 0.6 });
  yield* p.burst(([[130, 440, 890], [60, 990, 967], [160, 470, 985], [300, 820, 1005], [130, 380, 1040], [230, 690, 1055], [420, 800, 1020], [660, 820, 1058], [760, 1040, 932], [170, 500, 950], [700, 980, 975]] as [number, number, number][])
    .flatMap(([a, b, y]) => [line(B([[a, y], [(a + b) / 2, y + jit(8)], [b, y - 4]]), [0.6, 2.4, 0.6], 0.004), line(B([[a + 40, y + 7], [(a + b) / 2, y + 5], [b - 60, y + 4]]), [0.6, 2, 0.6], 0.004)]), { rate: 0.2 });
  yield* p.wait(40);
  yield* p.dry();
  yield* p.wait(60);
}
