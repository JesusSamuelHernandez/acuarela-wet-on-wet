import { flowScaled } from '../sim/params';
import type { Watercolor } from '../sim/watercolor';
import { TaperedTip } from './tip';

interface Pt {
  x: number;
  y: number;
  /** Presión del lápiz óptico (0..1); null con ratón o dedo. */
  p: number | null;
}

/**
 * Pincel (agua y pigmento), pluma fuente (tinta china), gotero (una gota con salpicadura por toque),
 * relleno (bote: un toque llena la zona) o líquido de enmascarar (reserva el blanco del papel).
 */
export type ToolKind = 'brush' | 'pen' | 'drop' | 'fill' | 'mask';

export interface BrushSettings {
  tool: ToolKind;
  /** Radio como fracción del alto de la rejilla. */
  radius: number;
  /** Agua que suelta el pincel por inyección (profundidad en el centro). Casi 0 = pincel escurrido. */
  water: number;
  /** Índice del pigmento (0..2) o -1 para agua limpia. */
  pigment: number;
  /** Carga: masa de pigmento que suelta por inyección en el centro (independiente del agua). */
  load: number;
  /** Pluma: radio (fracción del alto) y tinta por inyección. */
  penRadius: number;
  penLoad: number;
  /** Punta afinada (entra fina y remata en punta) del pincel y de la pluma. */
  taper: boolean;
  penTaper: boolean;
  /** Líquido de enmascarar: radio (fracción del alto). */
  maskRadius: number;
}

/** Pincel normal (agua y pigmento en la proporción de siempre) y "tocar" (escurrido y cargado). */
export const BRUSH_PRESETS = {
  paint: { water: 0.03, load: 0.009 },
  touch: { water: 0.004, load: 0.03 },
} as const;

const MAX_SEGMENTS_PER_FRAME = 16;
/** Agua de una gota del gotero (profundidad en el centro). */
const DROP_WATER = 0.4;
/** Recorrido por frame de una mano rápida (fracción del alto). */
const FAST = 0.03;
/** Radio mínimo de un trazo (texels); más fino se imita con menos carga. */
const MIN_RADIUS = 0.75;
/** Tinta de una línea continua, en inyecciones de la pluma. */
const PEN_GAIN = 2.2;

/**
 * Pincel de agua y pigmento. Los eventos de puntero se acumulan como una trayectoria y se
 * inyectan una vez por frame como cápsulas entre puntos consecutivos, de modo que
 * los trazos rápidos no dejan huecos y el coste por frame está acotado.
 */
export class WaterBrush {
  settings: BrushSettings = {
    tool: 'brush', radius: 0.025, pigment: -1, ...BRUSH_PRESETS.paint, penRadius: 0.005, penLoad: 0.05, taper: false, penTaper: true, maskRadius: 0.01,
  };
  /** Con la herramienta de relleno, el toque (texels) se entrega aquí en vez de pintar. */
  onTap?: (x: number, y: number) => void;
  private path: Pt[] = [];
  private down = false;
  private readonly tip = new TaperedTip();
  /** Se ha levantado la herramienta y falta el remate en punta. */
  private lifting = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly sim: Watercolor,
  ) {
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => {
      const p = this.toTexel(e);
      this.press(p.x, p.y, p.p);
      if (this.down) canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.down) return;
      const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
      for (const ev of events.length ? events : [e]) this.path.push(this.toTexel(ev));
    });
    const up = (): void => this.release();
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
  }

  get width(): number {
    return this.sim.width;
  }

  get height(): number {
    return this.sim.height;
  }

  /** Apoya la herramienta en (x, y) (texels). La usan el puntero y la pintura en vivo. */
  press(x: number, y: number, p: number | null = null): void {
    // Trazos muy seguidos: lo pendiente del anterior (y su remate) se pinta antes de empezar otro.
    if (this.lifting) this.flush();
    if (this.settings.tool === 'fill') {
      this.onTap?.(x, y);
      return;
    }
    if (this.settings.tool === 'drop') {
      // Gotero: una gota por toque (más grande que el pincel y con más agua y pigmento).
      const { radius, pigment, load } = this.settings;
      this.sim.drop(x, y, radius * 1.3 * this.sim.height, DROP_WATER, pigment, load * 6);
      return;
    }
    this.down = true;
    this.lifting = false;
    this.tip.start();
    this.path = [{ x, y, p }];
  }

  /** Mueve la herramienta apoyada. */
  drag(x: number, y: number, p: number | null = null): void {
    if (this.down) this.path.push({ x, y, p });
  }

  release(): void {
    if (this.down) this.lifting = true;
    this.down = false;
  }

  private toTexel(e: PointerEvent): Pt {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * this.sim.width,
      y: (1 - (e.clientY - r.top) / r.height) * this.sim.height,
      p: e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : null,
    };
  }

  /** Inyecta lo acumulado desde el último frame. Llamar una vez por frame. */
  flush(): void {
    if (this.path.length === 0) return;
    let pts = this.path;
    if (pts.length > MAX_SEGMENTS_PER_FRAME + 1) {
      const n = MAX_SEGMENTS_PER_FRAME + 1;
      pts = Array.from({ length: n }, (_, i) => this.path[Math.round((i * (this.path.length - 1)) / (n - 1))]);
    }
    const { radius, water, pigment, load, tool, taper, maskRadius } = this.settings;
    if (tool === 'mask') {
      const rm = maskRadius * this.sim.height;
      const last = pts[pts.length - 1];
      for (let i = 0; i < pts.length; i++) {
        const b = pts[i + 1] ?? last;
        this.sim.gum.stroke(pts[i].x, pts[i].y, b.x, b.y, rm);
      }
      this.path = this.down ? [last] : [];
      return;
    }
    if (tool === 'pen' || (tool === 'brush' && taper)) {
      this.flushTapered(pts, tool === 'pen');
      return;
    }
    const r = radius * this.sim.height;
    if (pts.length === 1) {
      // Quieto: con Flujo alto remueve el agua bajo el pincel en una dirección al azar cada frame.
      const stir = flowScaled(this.sim.water.params).stir;
      const a = Math.random() * Math.PI * 2;
      const drag: [number, number] = [Math.cos(a) * stir, Math.sin(a) * stir];
      this.sim.paint(pts[0].x, pts[0].y, pts[0].x, pts[0].y, r, water, pigment, load, drag);
    } else {
      // Velocidad del pincel en texel/sub-paso: el trayecto de cada segmento dura 1/(n-1) del frame.
      const k = (pts.length - 1) / this.sim.water.params.substeps;
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1];
        this.sim.paint(a.x, a.y, b.x, b.y, r, water, pigment, load, [(b.x - a.x) * k, (b.y - a.y) * k]);
      }
    }
    // Con el botón pulsado se conserva el último punto: quieto, sigue mojando.
    this.path = this.down ? [this.path[this.path.length - 1]] : [];
  }

  /**
   * Trazo continuo (pluma y punta afinada): cada tramo es una cápsula con un radio en cada extremo que
   * solo añade lo que el anterior no cubrió, así la línea es pareja vaya la mano lenta o rápida.
   */
  private flushTapered(pts: Pt[], pen: boolean): void {
    const { tip, sim } = this;
    const { radius, water, pigment, load, penRadius, penLoad, penTaper } = this.settings;
    // Pluma de punta redonda: grosor fijo.
    const fixed = pen && !penTaper;
    const r = Math.max((pen ? penRadius : radius) * sim.height, MIN_RADIUS);
    const k = pts.length / sim.water.params.substeps;
    const put = (ax: number, ay: number, bx: number, by: number, wa: number, wb: number, moving: boolean): void => {
      const ra = r * (fixed ? 1 : wa), rb = r * (fixed ? 1 : wb);
      // Con pasos más largos que el grosor se descuenta todo (si no, quedan cuentas); con pasos cortos el
      // pincel recarga un poco lo ya pintado (si no, el frente de cada frame deja escamas).
      const step = Math.hypot(bx - ax, by - ay);
      const cont = !moving ? 0 : pen ? 1 : Math.min(Math.max((1.5 * step) / Math.max(ra, MIN_RADIUS), 0.3), 1);
      const gain = !moving ? 1 : pen ? PEN_GAIN : tip.gain * cont;
      const thin = Math.min(1, (ra + rb) / 2 / MIN_RADIUS);
      const a = Math.max(ra, MIN_RADIUS), b = Math.max(rb, MIN_RADIUS);
      if (pen) sim.pen(ax, ay, bx, by, a, penLoad * thin * gain, b, cont);
      else sim.paint(ax, ay, bx, by, a, water * thin * gain, pigment, load * thin * gain, moving ? [(bx - ax) * k, (by - ay) * k] : [0, 0], b, cont);
    };
    const last = pts[pts.length - 1];
    if (pts.length === 1) {
      // Al levantar solo queda el remate; quieto y apoyado, la marca engorda.
      if (this.down || !this.lifting) tip.hold(last.p);
      if (this.down) put(last.x, last.y, last.x, last.y, tip.width, tip.width, false);
    } else {
      let dist = 0;
      for (let i = 0; i + 1 < pts.length; i++) dist += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      tip.frame(dist, FAST * sim.height);
      for (let i = 0; i + 1 < pts.length; i++) {
        const s = tip.move(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, r, pts[i + 1].p);
        put(s.ax, s.ay, s.bx, s.by, s.wa, s.wb, true);
      }
    }
    if (this.lifting) {
      this.lifting = false;
      const tail = fixed ? [] : tip.lift(last.x, last.y, r);
      for (const s of tail) put(s.ax, s.ay, s.bx, s.by, s.wa, s.wb, true);
      // Toque instantáneo, sin recorrido: al menos un punto.
      if (!tip.moved) put(last.x, last.y, last.x, last.y, tip.width, tip.width, false);
    }
    this.path = this.down ? [last] : [];
  }
}
