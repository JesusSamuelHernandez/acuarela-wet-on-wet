import { FULL_STRENGTH_MASS, INK, PIGMENTS, spectralOf, type PigmentDef } from '../color/pigments';
import { BakedLayer } from './baked';
import type { FullscreenQuad } from '../gl/framebuffer';
import type { Paper } from '../paper/paper';
import { PigmentField } from './pigments';
import { FilmWater } from './filmWater';
import { ShallowWater, type ShallowWaterOptions } from './shallowWater';
import type { WaterSim } from './water';

/** Ajustes del pigmento para el modelo de agua «película». */
export const FILM_PIGMENT_PARAMS = { kGran: 0.06, granFine: 0.3 };

/** Parámetros propios del campo de tinta (el resto, como los de los pigmentos). */
export const INK_PARAMS = { kStain: 4e-4, kSpread: 0.1, gumLife: 80, spreadGrain: 1 };

/** Agua + pigmento acoplados. Es lo que usan las herramientas y el bucle principal. */
export class Watercolor {
  readonly water: WaterSim;
  readonly pigments: PigmentField;
  /** Tinta china de la pluma fuente (campo propio, un solo pigmento en el canal r). */
  readonly ink: PigmentField;
  /** La tinta solo se simula si se ha usado desde el último `clear` (ahorra dos pasadas por sub-paso). */
  private inkUsed = false;
  /** Pigmento ya seco de colores cuyo canal se reutilizó (ver useColor). */
  readonly baked: BakedLayer;
  /** Último uso de cada canal (para reutilizar primero el que lleva más tiempo sin usarse). */
  private readonly lastUse = [0, 0, 0];
  private useClock = 0;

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
      /** Modelo de agua: 'film' (película, por defecto) o 'shallow' (aguas someras, ver docs/fisica). */
      water?: 'film' | 'shallow';
    } = {},
  ) {
    this.water = options.water === 'shallow'
      ? new ShallowWater(gl, quad, paper, options)
      : new FilmWater(gl, quad, paper, options);
    const pf = options.pigmentFormat ?? options.format ?? 'half';
    // Copia: los canales cambian de pigmento (useColor) y la lista original no debe cambiar.
    this.pigments = new PigmentField(gl, quad, paper, this.water, [...(options.pigments ?? PIGMENTS)], pf);
    // En la película el agua queda fina más tiempo (no se nivela) y la deriva a los valles actúa más:
    // la granulación calibrada con aguas someras salía exagerada (manchas celulares en los lavados).
    if (this.water.film) Object.assign(this.pigments.params, FILM_PIGMENT_PARAMS);
    this.baked = new BakedLayer(gl, quad, paper.width, paper.height, this.pigments.format, this.pigments.filter);
    this.ink = new PigmentField(gl, quad, paper, this.water, [INK], pf);
    // Tinta china: se agarra a las fibras enseguida (laca + negro de humo muy fino) y su apertura es
    // breve, así en lo mojado se abre en plumas cortas y oscuras en vez de diluirse por todo el charco.
    Object.assign(this.ink.params, INK_PARAMS);
    // El pigmento disuelto hace el agua más densa: todo pigmento pesa algo, los densos más.
    const defs = this.pigments.defs;
    const wt = (i: number): number => (defs[i] ? 0.3 + defs[i].density : 0);
    this.water.density = {
      texture: () => this.pigments.G.read,
      get weights(): [number, number, number] { return [wt(0), wt(1), wt(2)]; },
    };
  }

  get width(): number {
    return this.water.width;
  }

  get height(): number {
    return this.water.height;
  }

  /**
   * Canal en el que pintar con `def` (cualquier pigmento o color). Hay 3 canales de pigmento
   * con física propia; si `def` no está en ninguno se le da uno:
   *   1. uno vacío; 2. uno ya seco (sin pigmento en suspensión): lo fijado se hornea en la capa
   *   seca espectral, que conserva su color, y el canal queda libre.
   * Devuelve -1 si los 3 tienen pintura húmeda de otros colores (hay que esperar o secar).
   * Lee las masas a CPU: llamar solo al elegir color, no por frame.
   */
  useColor(def: PigmentDef): number {
    const defs = this.pigments.defs;
    const mark = (i: number): number => {
      this.lastUse[i] = ++this.useClock;
      return i;
    };
    const same = defs.findIndex((d) => d.id === def.id);
    if (same >= 0) return mark(same);
    const { g, d } = this.pigments.totals();
    // Masa total despreciable: menos de 1/8 de una celda a fuerza completa.
    const eps = FULL_STRENGTH_MASS / 8;
    const order = [0, 1, 2].sort((a, b) => this.lastUse[a] - this.lastUse[b]);
    let slot = order.find((i) => g[i] < eps && d[i] < eps);
    if (slot === undefined) slot = order.find((i) => g[i] < eps);
    if (slot === undefined) return -1;
    if (d[slot] >= eps) {
      const sp = spectralOf(defs[slot]);
      this.baked.bake(this.pigments.D.read, slot, sp.K, sp.S[0], 1 / FULL_STRENGTH_MASS);
    }
    this.pigments.zeroChannel(slot);
    defs[slot] = def;
    return mark(slot);
  }

  /** Marca el canal como usado ahora (al pintar con él). */
  touch(index: number): void {
    if (index >= 0) this.lastUse[index] = ++this.useClock;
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
   * Gotero: deja caer una gota de agua (con pigmento si `pigment` ≥ 0) que empuja hacia fuera el agua
   * que encuentra, y salpica unas gotitas alrededor. `r` = radio de la gota (texels).
   */
  drop(x: number, y: number, r: number, water: number, pigment = -1, load = 0, rand: () => number = Math.random): void {
    const umax = this.water.params.umax;
    if (pigment >= 0 && load > 0) this.pigments.inject(x, y, x, y, r, pigment, load);
    this.water.inject(x, y, x, y, r, water, [0, 0], 0.6 * umax);
    // Salpicadura: gotitas a 1.3-2.6 radios, más pequeñas cuanto más lejos.
    const n = 3 + Math.floor(rand() * 6);
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2;
      const dist = r * (1.3 + 1.3 * rand());
      const rr = Math.max(r * (0.06 + 0.14 * rand()) * (2.6 * r / (dist + r)), 0.7);
      const sx = x + Math.cos(a) * dist, sy = y + Math.sin(a) * dist;
      if (pigment >= 0 && load > 0) this.pigments.inject(sx, sy, sx, sy, rr, pigment, load * 0.6);
      this.water.inject(sx, sy, sx, sy, rr, water * 0.7);
    }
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
    this.baked.clear();
    this.inkUsed = false;
  }
}
