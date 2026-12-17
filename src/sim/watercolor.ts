import { INK, PIGMENTS, type PigmentDef } from '../color/pigments';
import type { FullscreenQuad } from '../gl/framebuffer';
import type { Paper } from '../paper/paper';
import { PigmentField } from './pigments';
import { ShallowWater, type ShallowWaterOptions } from './shallowWater';

/** Parámetros propios del campo de tinta (el resto, como los de los pigmentos). */
export const INK_PARAMS = { kStain: 4e-4, kSpread: 0.1, gumLife: 80, spreadGrain: 1 };

/** Agua + pigmento acoplados. Es lo que usan las herramientas y el bucle principal. */
export class Watercolor {
  readonly water: ShallowWater;
  readonly pigments: PigmentField;
  /** Tinta china de la pluma fuente (campo propio, un solo pigmento en el canal r). */
  readonly ink: PigmentField;
  /** La tinta solo se simula si se ha usado desde el último `clear` (ahorra dos pasadas por sub-paso). */
  private inkUsed = false;

  constructor(
    gl: WebGL2RenderingContext,
    quad: FullscreenQuad,
    paper: Paper,
    options: ShallowWaterOptions & {
      pigments?: PigmentDef[];
      /**
       * Formato de G y D. 'float' si la GPU puede renderizar a float32: el asentamiento por frame
       * (~1e-5) es del orden del ulp de half float para g ≈ 0.03 y el redondeo deja de cancelarse
       * (deriva de masa de varios %).
       */
      pigmentFormat?: 'half' | 'float';
    } = {},
  ) {
    this.water = new ShallowWater(gl, quad, paper, options);
    const pf = options.pigmentFormat ?? options.format ?? 'half';
    this.pigments = new PigmentField(gl, quad, paper, this.water, options.pigments ?? PIGMENTS, pf);
    this.ink = new PigmentField(gl, quad, paper, this.water, [INK], pf);
    // Tinta china: se agarra a las fibras enseguida (laca + negro de humo muy fino) y su apertura es
    // breve, así en lo mojado se abre en plumas cortas y oscuras en vez de diluirse por todo el charco.
    Object.assign(this.ink.params, INK_PARAMS);
    // El pigmento disuelto hace el agua más densa: todo pigmento pesa algo, los densos más.
    const defs = this.pigments.defs;
    const wt = (i: number): number => (defs[i] ? 0.3 + defs[i].density : 0);
    this.water.density = { texture: () => this.pigments.G.read, weights: [wt(0), wt(1), wt(2)] };
  }

  get width(): number {
    return this.water.width;
  }

  get height(): number {
    return this.water.height;
  }

  /**
   * `pigment` < 0 inyecta solo agua. `conc` = masa de pigmento por unidad de agua (q·conc en el centro).
   * Atajo de `paint` para cuando agua y pigmento van en proporción fija (escenas y pruebas).
   */
  inject(ax: number, ay: number, bx: number, by: number, r: number, q: number, pigment = -1, conc = 0): void {
    this.paint(ax, ay, bx, by, r, q, pigment, q * conc);
  }

  /**
   * Pincel con agua y pigmento independientes: `water` = profundidad añadida en el centro (satura en
   * wcap), `load` = masa de pigmento soltada en el centro. Con poca agua y mucha carga es "tocar":
   * el pigmento entra en el agua que ya hay y se abre dentro de la zona mojada. `drag` = velocidad
   * del pincel (texel/sub-paso): empuja el agua que toca.
   */
  paint(
    ax: number, ay: number, bx: number, by: number, r: number, water: number,
    pigment = -1, load = 0, drag: [number, number] = [0, 0],
  ): void {
    if (pigment >= 0 && load > 0) this.pigments.inject(ax, ay, bx, by, r, pigment, load);
    if (water > 0 || drag[0] !== 0 || drag[1] !== 0) this.water.inject(ax, ay, bx, by, r, water, drag);
  }

  /**
   * Pluma fuente: traza tinta sin añadir agua. Sobre papel seco se fija al instante (línea nítida);
   * sobre papel mojado queda en suspensión y se abre en plumas como la tinta china.
   */
  pen(ax: number, ay: number, bx: number, by: number, r: number, mass: number): void {
    this.ink.inject(ax, ay, bx, by, r, 0, mass);
    this.inkUsed = true;
  }

  /**
   * Relleno: un frame del avance de un lavado sobre el campo de distancias `field` (ver FillTool):
   * agua y pigmento entran donde el frente pasa de `from` a `to`.
   */
  fillStep(field: WebGLTexture, from: number, to: number, width: number, water: number, pigment = -1, load = 0): void {
    if (pigment >= 0 && load > 0) this.pigments.injectField(field, from, to, width, pigment, load);
    if (water > 0) this.water.injectField(field, from, to, width, water);
  }

  /**
   * Moja toda la hoja con agua limpia (como pasar una brocha ancha): añade `depth` de agua
   * uniforme, sin pasar de wcap. Una cápsula de radio enorme da un perfil prácticamente plano.
   */
  wetAll(depth = 0.02): void {
    const W = this.width, H = this.height;
    this.water.inject(W / 2, H / 2, W / 2, H / 2, 200 * Math.max(W, H), depth);
  }

  step(n: number = this.water.params.substeps): void {
    this.water.step(n, {
      afterVel: () => {
        this.pigments.advect();
        if (this.inkUsed) this.ink.advect();
      },
      afterDry: (k) => {
        this.pigments.settle(k);
        if (this.inkUsed) this.ink.settle(k);
      },
    });
  }

  clear(): void {
    this.water.clear();
    this.pigments.clear();
    this.ink.clear();
    this.inkUsed = false;
  }
}
