import { PALETTE } from '../color/pigments';
import type { Watercolor } from '../sim/watercolor';

/**
 * Escenas reproducibles (coordenadas relativas al tamaño de la rejilla). Las usan `?demo=<nombre>`
 * para verlas y las pruebas para medirlas, así ambas miran exactamente lo mismo.
 */
export type Scene = (wc: Watercolor) => void;

const ULTRA = 0;
const PHTHALO = 1;
const SIENNA = 2;
/** Sub-pasos que espera el lavado del bloom antes de la gota (?bloomwait=N para probar otros). */
const BLOOM_WAIT = Number(new URLSearchParams(globalThis.location?.search ?? '').get('bloomwait')) || 900;

function stroke(
  wc: Watercolor,
  pig: number,
  conc: number,
  r: number,
  f: (t: number) => [number, number],
  n = 60,
  passes = 4,
): void {
  let prev: [number, number] | null = null;
  for (let i = 0; i <= n; i++) {
    const [x, y] = f(i / n);
    if (prev) for (let k = 0; k < passes; k++) wc.inject(prev[0], prev[1], x, y, r, 0.03, pig, conc);
    prev = [x, y];
  }
}

function dab(wc: Watercolor, x: number, y: number, r: number, times: number, pig = -1, conc = 0): void {
  for (let i = 0; i < times; i++) wc.inject(x, y, x, y, r, 0.03, pig, conc);
}

/** Pincel casi seco y cargado: toca el agua que ya hay y suelta el pigmento (mojar y tocar). */
export function touch(wc: Watercolor, x: number, y: number, pig: number, r = 0.03 * wc.height, times = 20): void {
  for (let i = 0; i < times; i++) wc.paint(x, y, x, y, r, 0.004, pig, 0.03);
}

/** Círculo de agua limpia (radio relativo al alto). */
export function wetCircle(wc: Watercolor, x: number, y: number, r = 0.13 * wc.height): void {
  dab(wc, x, y, r, 6);
}

export const SCENES: Record<string, Scene> = {
  /**
   * Mojar y tocar (vídeo de referencia): tres círculos de agua limpia y, cuando ya se han asentado,
   * se toca el centro de cada uno con el pincel cargado. El pigmento se abre dentro del agua.
   */
  touch: (wc) => {
    // En fila a lo largo del lado largo de la hoja, sin solaparse sea cual sea la proporción.
    const W = wc.width, H = wc.height, L = Math.max(W, H), r = 0.1 * L;
    const pos = [0.22, 0.5, 0.78].map((t): [number, number] => (H >= W ? [W / 2, H * t] : [W * t, H / 2]));
    for (const [x, y] of pos) wetCircle(wc, x, y, r);
    wc.step(300);
    [ULTRA, PHTHALO, SIENNA].forEach((pig, i) => touch(wc, pos[i][0], pos[i][1], pig, 0.23 * r));
  },

  /**
   * Pluma fuente: arriba, una línea de tinta que cruza un círculo mojado (nítida en seco, se abre en
   * lo mojado); abajo, un cuadrado de tinta sobre papel seco (para probar el relleno: ?fillat=0.5,0.3).
   */
  ink: (wc) => {
    const W = wc.width, H = wc.height, r = 0.0035 * H;
    wetCircle(wc, W * 0.5, H * 0.72, 0.14 * H);
    wc.step(200);
    const line = (ax: number, ay: number, bx: number, by: number): void => {
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2);
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n;
        wc.pen(ax + (bx - ax) * t0, ay + (by - ay) * t0, ax + (bx - ax) * t1, ay + (by - ay) * t1, r, 0.05);
      }
    };
    line(W * 0.1, H * 0.7, W * 0.9, H * 0.76);
    const x0 = W * 0.3, x1 = W * 0.7, y0 = H * 0.15, y1 = H * 0.45;
    line(x0, y0, x1, y0);
    line(x1, y0, x1, y1);
    line(x1, y1, x0, y1);
    line(x0, y1, x0, y0);
  },

  /**
   * Paleta: una pincelada de cada color (cada uno entra en un godete libre; los ya secos se hornean)
   * y abajo tres colores mojado sobre mojado que se mezclan como pigmento.
   */
  palette: (wc) => {
    const W = wc.width, H = wc.height, r = 0.022 * H;
    const dry = (): void => {
      wc.water.dryNow();
      for (let i = 0; i < 400 && wc.pigments.totals().g.some((v) => v > 1e-6); i += 20) wc.step(80);
    };
    PALETTE.forEach((def, i) => {
      const slot = wc.useColor(def);
      const col = i % 4, row = Math.floor(i / 4);
      const x0 = W * (0.08 + 0.225 * col), y = H * (0.08 + 0.12 * row);
      stroke(wc, slot, 0.3, r, (t) => [x0 + W * 0.17 * t, y + H * 0.02 * Math.sin(t * 6.28)]);
      if (i % 3 === 2) dry();
    });
    dry();
    wc.water.dryNow(0); // sin el secado rápido, el círculo de agua debe seguir mojado al tocarlo
    wetCircle(wc, W * 0.5, H * 0.8, 0.15 * H);
    wc.step(200);
    const pick = (id: string): number => wc.useColor(PALETTE.find((d) => d.id === id)!);
    touch(wc, W * 0.4, H * 0.76, pick('hansa'));
    touch(wc, W * 0.6, H * 0.78, pick('phthalo'));
    touch(wc, W * 0.5, H * 0.87, pick('quinacridone'));
  },

  /** Gotero: gotas de color sobre papel mojado (abajo) y seco (arriba), con salpicadura. */
  drops: (wc) => {
    const W = wc.width, H = wc.height, r = 0.035 * H;
    let seed = 7;
    const rand = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    wetCircle(wc, W * 0.5, H * 0.3, 0.3 * H);
    wc.step(100);
    wc.drop(W * 0.35, H * 0.3, r, 0.15, ULTRA, 0.06, rand);
    wc.step(60);
    wc.drop(W * 0.62, H * 0.25, r, 0.15, SIENNA, 0.06, rand);
    wc.drop(W * 0.3, H * 0.75, r, 0.15, PHTHALO, 0.06, rand);
    wc.drop(W * 0.7, H * 0.72, r, 0.15, -1, 0, rand);
  },

  /** Tres trazos que se tocan en húmedo. */
  strokes: (wc) => {
    const W = wc.width, H = wc.height, r = 0.025 * H;
    stroke(wc, ULTRA, 0.3, r, (t) => [W * (0.15 + 0.7 * t), H * (0.62 + 0.14 * Math.sin(t * 6.28))]);
    stroke(wc, PHTHALO, 0.25, r, (t) => [W * (0.2 + 0.6 * t), H * (0.4 + 0.05 * Math.sin(t * 9))]);
    stroke(wc, SIENNA, 0.3, r, (t) => [W * (0.3 + 0.4 * t), H * 0.22]);
  },

  /** Mojado sobre mojado: una zona de agua limpia y trazos de pigmento encima (uso típico en vivo). */
  wetinwet: (wc) => {
    const W = wc.width, H = wc.height;
    stroke(wc, -1, 0, 0.12 * H, (t) => [W * (0.2 + 0.6 * t), H * 0.5], 40, 3);
    stroke(wc, ULTRA, 0.4, 0.03 * H, (t) => [W * (0.25 + 0.5 * t), H * (0.55 + 0.06 * Math.sin(t * 7))]);
    stroke(wc, PHTHALO, 0.3, 0.03 * H, (t) => [W * (0.3 + 0.45 * t), H * (0.43 + 0.05 * Math.sin(t * 5))]);
  },

  /** Escena A (ref-3): banda azul con borde inferior duro, línea de reserva y banda verde-azul debajo. */
  wash: (wc) => {
    const W = wc.width, H = wc.height, r = 0.07 * H;
    for (const y of [0.82, 0.72, 0.62]) {
      stroke(wc, ULTRA, y < 0.65 ? 0.4 : 0.15, r, (t) => [W * (0.2 + 0.6 * t), H * y], 40, 3);
    }
    for (const y of [0.42, 0.3, 0.18]) {
      stroke(wc, PHTHALO, y > 0.4 ? 0.3 : 0.12, r, (t) => [W * (0.2 + 0.6 * t), H * y], 40, 3);
    }
  },

  /** Bloom: lavado que empieza a secarse + gota de agua limpia en el centro. */
  bloom: (wc) => {
    SCENES.bloomBase(wc);
    dab(wc, wc.width / 2, wc.height / 2, 0.06 * wc.height, 5);
  },

  /**
   * El mismo lavado sin la gota (control para medir el bloom). La gota cae cuando el lavado ya está
   * húmedo-mate (pasada ~la mitad del secado), que es cuando se forman los blooms reales.
   */
  bloomBase: (wc) => {
    dab(wc, wc.width / 2, wc.height / 2, 0.18 * wc.height, 8, ULTRA, 0.3);
    wc.step(BLOOM_WAIT);
  },

  /** Gotas de pigmento concentrado en agua limpia profunda (vetas, ref-4). */
  drop: (wc) => {
    const cx = wc.width / 2, cy = wc.height / 2, H = wc.height;
    dab(wc, cx, cy, 0.32 * H, 10);
    wc.step(300); // el charco se asienta antes de las gotas (si no, su propio desplome las reparte)
    dab(wc, cx - 0.06 * H, cy, 0.03 * H, 3, ULTRA, 0.5);
    dab(wc, cx + 0.06 * H, cy + 0.03 * H, 0.03 * H, 3, SIENNA, 0.5);
    dab(wc, cx, cy - 0.06 * H, 0.03 * H, 3, PHTHALO, 0.5);
  },
};
