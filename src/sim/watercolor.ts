import { INK, PIGMENTS, type PigmentDef } from '../color/pigments';
import type { FullscreenQuad } from '../gl/framebuffer';
import type { Paper } from '../paper/paper';
import { GumMask } from './gumMask';
import { PigmentField } from './pigments';
import { SpectralPigmentField } from './spectralPigments';
import { FilmWater } from './filmWater';
import { ShallowWater, type ShallowWaterOptions } from './shallowWater';
import type { WaterSim } from './water';

/** Ajustes del pigmento para el modelo de agua «película». */
export const FILM_PIGMENT_PARAMS = { kGran: 0.06, granFine: 0.3 };

/** Parámetros propios del campo de tinta (el resto, como los de los pigmentos). */
export const INK_PARAMS = { kStain: 4e-4, kSpread: 0.1, gumLife: 80, spreadGrain: 1 };

/** Lámina de agua que deja «Mojar la hoja» en cada pasada. */
export const WET_ALL_DEPTH = 0.02;

/** Agua + pigmento acoplados. Es lo que usan las herramientas y el bucle principal. */
export class Watercolor {
  readonly water: WaterSim;
  /** Pigmento como mezcla espectral por celda: cualquier color, en cualquier momento. */
  readonly pigments: SpectralPigmentField;
  /** Tinta china de la pluma fuente (campo propio, un solo pigmento en el canal r). */
  readonly ink: PigmentField;
  /** Líquido de enmascarar: reserva el papel donde está. */
  readonly gum: GumMask;
  /** La tinta solo se simula si se ha usado desde el último `clear` (ahorra dos pasadas por sub-paso). */
  private inkUsed = false;
  /**
   * Colores usados, por índice (el que reciben paint, drop y fillStep). Crece sin límite: el índice
   * solo identifica el color; en la hoja cada celda guarda su mezcla espectral.
   */
  readonly colors: PigmentDef[];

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
    this.gum = new GumMask(gl, quad, paper.width, paper.height);
    this.water.gum = this.gum;
    const pf = options.pigmentFormat ?? options.format ?? 'half';
    this.colors = [...(options.pigments ?? PIGMENTS)];
    this.pigments = new SpectralPigmentField(gl, quad, paper, this.water, pf);
    // En la película el agua queda fina más tiempo (no se nivela) y la deriva a los valles actúa más:
    // la granulación calibrada con aguas someras salía exagerada (manchas celulares en los lavados).
    if (this.water.film) Object.assign(this.pigments.params, FILM_PIGMENT_PARAMS);
    this.ink = new PigmentField(gl, quad, paper, this.water, [INK], pf);
    // Tinta china: se agarra a las fibras enseguida (laca + negro de humo muy fino) y su apertura es
    // breve, así en lo mojado se abre en plumas cortas y oscuras en vez de diluirse por todo el charco.
    Object.assign(this.ink.params, INK_PARAMS);
    // El pigmento disuelto hace el agua más densa: todo pigmento pesa algo (0.3·m), los densos más (ρ·m).
    // Q2 = (m, S, ρm, σm): pesos sobre rgb.
    this.water.density = { texture: () => this.pigments.G.read.targets[2], weights: [0.3, 0, 1] };
  }

  get width(): number {
    return this.water.width;
  }

  get height(): number {
    return this.water.height;
  }

  /** Índice con el que pintar con `def` (lo añade a `colors` si es nuevo). Nunca falla. */
  useColor(def: PigmentDef): number {
    const i = this.colors.findIndex((d) => d.id === def.id);
    if (i >= 0) return i;
    this.colors.push(def);
    return this.colors.length - 1;
  }

  /** Masa de pigmento y tinta por celda (para las paredes del relleno). `inkWeight` pondera la tinta. */
  massPerCell(inkWeight: number): Float32Array {
    const m = this.pigments.massPerCell();
    const k = this.ink.readBack();
    for (let i = 0; i < m.length; i++) m[i] += inkWeight * (k.g[i * 4] + k.d[i * 4]);
    return m;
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
   * del pincel (texel/sub-paso): empuja el agua que toca. `rb` = radio en b (punta afinada).
   * `cont` (0..1) = el tramo sigue a otro que acaba en a: cuánto se descuenta de lo que aquel cubrió (evita cuentas).
   */
  paint(
    ax: number, ay: number, bx: number, by: number, r: number, water: number,
    pigment = -1, load = 0, drag: [number, number] = [0, 0], rb = r, cont = 0,
  ): void {
    if (pigment >= 0 && load > 0) this.pigments.inject(ax, ay, bx, by, r, this.colors[pigment], load, rb, cont);
    if (water > 0 || drag[0] !== 0 || drag[1] !== 0) this.water.inject(ax, ay, bx, by, r, water, drag, 0, undefined, rb, cont);
  }

  /**
   * Gotero: deja caer una gota de agua (con pigmento si `pigment` ≥ 0) que empuja hacia fuera el agua
   * que encuentra, y salpica unas gotitas alrededor. `r` = radio de la gota (texels).
   */
  drop(x: number, y: number, r: number, water: number, pigment = -1, load = 0, rand: () => number = Math.random): void {
    const umax = this.water.params.umax;
    if (pigment >= 0 && load > 0) this.pigments.inject(x, y, x, y, r, this.colors[pigment], load);
    // La gota puede ser más alta que wcap (un charco de pincel no llega a tanto).
    this.water.inject(x, y, x, y, r, water, [0, 0], 0.6 * umax, Math.max(water * 1.1, this.water.params.wcap));
    // Salpicadura: gotitas a 1.3-2.6 radios, más pequeñas cuanto más lejos.
    const n = 3 + Math.floor(rand() * 6);
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2;
      const dist = r * (1.3 + 1.3 * rand());
      const rr = Math.max(r * (0.06 + 0.14 * rand()) * (2.6 * r / (dist + r)), 0.7);
      const sx = x + Math.cos(a) * dist, sy = y + Math.sin(a) * dist;
      if (pigment >= 0 && load > 0) this.pigments.inject(sx, sy, sx, sy, rr, this.colors[pigment], load * 0.6);
      this.water.inject(sx, sy, sx, sy, rr, Math.min(water * 0.7, this.water.params.wcap));
    }
  }

  /**
   * Pluma fuente: traza tinta sin añadir agua. Sobre papel seco se fija al instante (línea nítida);
   * sobre papel mojado queda en suspensión y se abre en plumas como la tinta china.
   */
  pen(ax: number, ay: number, bx: number, by: number, r: number, mass: number, rb = r, cont = 0): void {
    this.ink.inject(ax, ay, bx, by, r, 0, mass, rb, cont);
    this.inkUsed = true;
  }

  /**
   * Relleno: un frame del avance de un lavado sobre el campo de distancias `field` (ver FillTool):
   * agua y pigmento entran donde el frente pasa de `from` a `to`.
   */
  fillStep(field: WebGLTexture, from: number, to: number, width: number, water: number, pigment = -1, load = 0): void {
    if (pigment >= 0 && load > 0) this.pigments.injectField(field, from, to, width, this.colors[pigment], load);
    if (water > 0) this.water.injectField(field, from, to, width, water);
  }

  /**
   * Moja toda la hoja con agua limpia (como pasar una brocha ancha): añade `depth` de agua
   * uniforme, sin pasar de wcap. Una cápsula de radio enorme da un perfil prácticamente plano.
   */
  wetAll(depth = WET_ALL_DEPTH): void {
    const W = this.width, H = this.height;
    this.water.dryNow(0); // mojar de nuevo cancela un «secar ya» en curso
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
    this.gum.clear();
    this.inkUsed = false;
  }
}
