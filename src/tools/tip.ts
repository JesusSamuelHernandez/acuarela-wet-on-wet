/** Grosor de la punta al apoyar, como fracción del grosor elegido. */
export const TIP_MIN = 0.12;
/** Recorrido (en radios) que tarda la punta en abrirse del todo. */
const ENTRY = 5;
/** Cuánto adelgaza el trazo a mano rápida. */
const SPEED_THIN = 0.45;
/** Apertura por frame con el pincel quieto: apoyar y esperar engrosa la marca. */
const HOLD = 0.03;
/** Tramos máximos del remate. */
const TAIL_STEPS = 12;

const smooth = (t: number): number => t * t * (3 - 2 * t);
const clamp = (v: number, a: number, b: number): number => Math.min(Math.max(v, a), b);

export interface TipSegment {
  ax: number; ay: number; bx: number; by: number;
  /** Grosor en cada extremo, como fracción del elegido. */
  wa: number; wb: number;
}

/**
 * Punta afinada: el trazo entra fino, se abre al avanzar, adelgaza cuando la mano va rápida y al
 * levantar remata en punta en la dirección que llevaba. Con lápiz óptico manda la presión.
 */
export class TaperedTip {
  /** Grosor actual (fracción). */
  width = TIP_MIN;
  private grow = 0;
  private speed = 0;
  private dir: [number, number] | null = null;

  start(): void {
    this.width = TIP_MIN;
    this.grow = 0;
    this.speed = 0;
    this.dir = null;
  }

  /** Frame con la punta quieta: se asienta y engorda poco a poco. */
  hold(pressure: number | null): void {
    this.speed *= 0.6;
    this.grow = Math.min(1, this.grow + HOLD);
    this.ease(pressure, 0.25);
  }

  /** Un frame recorriendo `dist` texels; `fast` = recorrido por frame de una mano rápida. */
  frame(dist: number, fast: number): void {
    this.speed += (clamp(dist / fast, 0, 1) - this.speed) * 0.35;
    this.last = dist;
  }
  private last = 0;
  private pressed = false;

  /** Avanza de a a b con radio `r` (texels) y devuelve el tramo con sus dos grosores. */
  move(ax: number, ay: number, bx: number, by: number, r: number, pressure: number | null): TipSegment {
    const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy);
    const wa = this.width;
    if (d > 0) {
      // Dirección promediada en ~1 radio: el temblor del último punto no tuerce el remate.
      const k = Math.min(1, d / Math.max(r, 1));
      const [ox, oy] = this.dir ?? [dx / d, dy / d];
      this.dir = [ox + (dx / d - ox) * k, oy + (dy / d - oy) * k];
      this.grow = Math.min(1, this.grow + d / (ENTRY * r));
      this.ease(pressure, Math.min(1, d / (0.5 * r)));
    }
    return { ax, ay, bx, by, wa, wb: this.width };
  }

  /** Remate al levantar en (x, y): tramos que se afinan hasta la punta. Vacío si no hubo recorrido. */
  lift(x: number, y: number, r: number): TipSegment[] {
    if (!this.dir) return [];
    const n0 = Math.hypot(this.dir[0], this.dir[1]);
    if (n0 < 1e-3) return [];
    const ux = this.dir[0] / n0, uy = this.dir[1] / n0;
    // Con presión el trazo ya se afina solo: basta cerrar la punta.
    const len = this.pressed ? 1.2 * r * this.width : clamp(this.last * 2.5, 1.5 * r * this.width, 4 * r * Math.max(this.width, 0.3));
    // Tramos tan seguidos como los del trazo, para que el remate no salga más claro que el cuerpo.
    const n = clamp(Math.ceil(len / Math.max(this.last, 0.3 * r, 0.5)), 3, TAIL_STEPS);
    const w = (t: number): number => this.width * (1 - t) ** 0.8;
    return Array.from({ length: n }, (_, i) => {
      const a = i / n, b = (i + 1) / n;
      return { ax: x + ux * len * a, ay: y + uy * len * a, bx: x + ux * len * b, by: y + uy * len * b, wa: w(a), wb: w(b) };
    });
  }

  /** Color que deja un trazo continuo, en inyecciones del pincel: más cargado cuanto más despacio. */
  get gain(): number {
    return 4 - 2.5 * smooth(this.speed);
  }

  get moved(): boolean {
    return this.dir !== null;
  }

  private ease(pressure: number | null, k: number): void {
    this.pressed = pressure !== null;
    const target = pressure === null
      ? (TIP_MIN + (1 - TIP_MIN) * smooth(this.grow)) * (1 - SPEED_THIN * smooth(this.speed))
      : TIP_MIN + (1 - TIP_MIN) * Math.min(1, pressure * 1.5);
    this.width += (target - this.width) * k;
  }
}
