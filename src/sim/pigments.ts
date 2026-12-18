import type { PigmentDef } from '../color/pigments';
import { FullscreenQuad, PingPong, readTarget, rgba16f, rgba32f, type TextureFormat } from '../gl/framebuffer';
import { ZERO_CHANNEL_FRAG } from './baked';
import { Program } from '../gl/program';
import type { Paper } from '../paper/paper';
import { PIG_ADV_FRAG, PIG_FILL_FRAG, PIG_INJECT_FRAG, SETTLE_D_FRAG, SETTLE_G_FRAG } from './pigmentShaders';
import type { WaterSim } from './water';

export interface PigmentParams {
  /** Asentamiento base: flujo al papel por unidad de concentración (tasa fraccional = kS·…/w, por sub-paso). */
  kS: number;
  /** Adsorción de los tintantes en la fibra (× staining, mismo escalado 1/w). */
  kStain: number;
  /** Levantado al volver a mojar (por sub-paso). */
  kL: number;
  /** Refuerzo de la fijación en el borde del charco. */
  kEdge: number;
  /**
   * Oscurecimiento de borde ARTIFICIAL: factor extra (×(1+kDark·banda)) sobre el pigmento que se fija
   * en el borde. NO conserva masa. 0 por defecto: el borde oscuro sale ahora de la física (línea de
   * contacto anclada); se deja como ajuste estético opcional.
   */
  kDark: number;
  /** Deriva del pigmento denso hacia los valles del papel en capa fina (granulación). */
  kGran: number;
  /**
   * Peso del grano fino visible (frente al relieve físico suavizado) en la sedimentación, [0,1]:
   * más = granulación más moteada a escala del grano.
   */
  granFine: number;
  /**
   * Apertura del pigmento al tocar agua (Marangoni): velocidad del pigmento (texel/paso) desde el agua
   * con pigmento hacia el agua limpia, a diferencia de tensoactivo máxima. 0 = no se abre.
   */
  kSpread: number;
  /** Cuánto más rápido se abre por los valles que por las crestas (frente plumoso), [0,1]. */
  spreadGrain: number;
  /** Concentración de goma (goma/w) a la que el tensoactivo satura. */
  gamSat: number;
  /**
   * Vida de la goma (sub-pasos, e-folding): cuánto dura la capacidad de abrirse del pigmento fresco.
   * Corta = solo se abre al tocar; larga = un lavado viejo también se abre hacia agua nueva (sin bloom).
   */
  gumLife: number;
  /** Difusión de la goma entre celdas mojadas (como la del pigmento, ≤ 0.04). */
  diffGum: number;
  /** Velocidad máxima del pigmento por componente (texel/paso). */
  vmax: number;
  /**
   * Cuánto crece la difusión con el agua: ×(1 + diffDepth·k), k = 0 con una mano de agua (0.02) y 1
   * desde 0.12 (unas 6). Con tope 0.05 por cara para que las salidas nunca superen la masa de la celda.
   */
  diffDepth: number;
}

export const DEFAULT_PIGMENT_PARAMS: PigmentParams = {
  kS: 1e-5,
  kStain: 3e-5,
  kL: 5e-4,
  kEdge: 3,
  kDark: 0,
  kGran: 0.12,
  granFine: 0.5,
  kSpread: 0.12,
  spreadGrain: 0.8,
  gamSat: 0.5,
  gumLife: 300,
  diffGum: 0.02,
  vmax: 0.2, // con difusión ≤ 4·0.05 las salidas por celda nunca superan g
  diffDepth: 1.5,
};

export interface PigmentTotals {
  g: [number, number, number];
  d: [number, number, number];
}

/**
 * Pigmento sobre el agua: G (en suspensión) y D (fijado), un pigmento por canal rgb.
 * Se acopla a ShallowWater mediante los ganchos de `step` (ver Watercolor).
 */
export class PigmentField {
  readonly G: PingPong;
  readonly D: PingPong;
  readonly params: PigmentParams = { ...DEFAULT_PIGMENT_PARAMS };

  private readonly injectP: Program;
  private readonly fillP: Program;
  private readonly advP: Program;
  private readonly settleG: Program;
  private readonly settleD: Program;
  private readonly zeroP: Program;
  /** Formato y filtro de G y D (para crear capas compatibles, p. ej. la horneada). */
  readonly format: TextureFormat;
  readonly filter: number;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly quad: FullscreenQuad,
    private readonly paper: Paper,
    private readonly water: WaterSim,
    readonly defs: PigmentDef[],
    format: 'half' | 'float' = 'half',
  ) {
    const fmt = format === 'float' ? rgba32f(gl) : rgba16f(gl);
    // La simulación solo usa texelFetch; el filtro lineal es para el render (float32 lo necesita como extensión).
    const filter = format === 'half' || gl.getExtension('OES_texture_float_linear') ? gl.LINEAR : gl.NEAREST;
    this.format = fmt;
    this.filter = filter;
    this.G = new PingPong(gl, paper.width, paper.height, fmt, filter);
    this.D = new PingPong(gl, paper.width, paper.height, fmt, filter);
    this.injectP = new Program(gl, PIG_INJECT_FRAG);
    this.fillP = new Program(gl, PIG_FILL_FRAG);
    this.advP = new Program(gl, PIG_ADV_FRAG);
    this.settleG = new Program(gl, SETTLE_G_FRAG);
    this.settleD = new Program(gl, SETTLE_D_FRAG);
    this.zeroP = new Program(gl, ZERO_CHANNEL_FRAG);
    this.clear();
  }

  clear(): void {
    const { gl } = this;
    for (const t of [this.G.read, this.G.write, this.D.read, this.D.write]) {
      t.bindFramebuffer();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private prop(pick: (d: PigmentDef) => number): [number, number, number] {
    const v = this.defs.map(pick);
    return [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0];
  }

  /** Añade `mass` de pigmento `index` en el centro del pincel a lo largo de a→b (perfil como el del agua). */
  inject(ax: number, ay: number, bx: number, by: number, r: number, index: number, mass: number, rb = r, cont = 0): void {
    const m: [number, number, number] = [0, 0, 0];
    m[index] = mass;
    this.injectP.use();
    this.injectP
      .set2f('uA', ax, ay)
      .set2f('uB', bx, by)
      .set1f('uR', Math.max(r, 0.5))
      .set1f('uRb', Math.max(rb, 0.5)).set1f('uCont', cont);
    this.gl.uniform3f(this.injectP.loc('uMass'), m[0], m[1], m[2]);
    this.water.gum?.bind(this.injectP, 6);
    this.quad.pass(this.injectP, this.G.write, this.G.read);
    this.G.swap();
  }

  /** Relleno: añade `mass` de pigmento `index` donde avanza el frente (ver ShallowWater.injectField). */
  injectField(field: WebGLTexture, from: number, to: number, width: number, index: number, mass: number): void {
    const { gl } = this;
    const m: [number, number, number] = [0, 0, 0];
    m[index] = mass;
    this.fillP.use();
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, field);
    this.fillP.set1i('uField', 5).set1f('uFrom', from).set1f('uTo', to).set1f('uWidth', width);
    gl.uniform3f(this.fillP.loc('uMass'), m[0], m[1], m[2]);
    this.water.gum?.bind(this.fillP, 6);
    this.quad.pass(this.fillP, this.G.write, this.G.read);
    this.G.swap();
  }

  /** Transporte con el agua. Llamar justo tras la pasada de velocidad. */
  advect(): void {
    const gl = this.gl;
    const p = this.params;
    this.water.state.read.bindTexture(1);
    this.paper.target.bindTexture(2);
    this.advP.use().set1i('uState', 1).set1i('uPaper', 2);
    this.water.setContactUniforms(this.advP, 3);
    this.advP.set1f('uVmax', p.vmax).set1f('uKGran', p.kGran).set1f('uGranFine', p.granFine)
      .set1f('uKSpread', p.kSpread).set1f('uSpreadGrain', p.spreadGrain).set1f('uGamSat', p.gamSat)
      .set1f('uDiffGum', p.diffGum).set1f('uDiffDepth', p.diffDepth);
    const d = this.prop((x) => x.diffusion);
    const rho = this.prop((x) => x.density);
    gl.uniform3f(this.advP.loc('uDiff'), d[0], d[1], d[2]);
    gl.uniform3f(this.advP.loc('uRho'), rho[0], rho[1], rho[2]);
    this.quad.pass(this.advP, this.G.write, this.G.read);
    this.G.swap();
  }

  /** Asentamiento, levantado y fijación. Llamar tras el secado de cada frame. */
  settle(substeps: number): void {
    const gl = this.gl;
    const p = this.params;
    const rho = this.prop((x) => x.density);
    const sigma = this.prop((x) => x.staining);
    const setup = (prog: Program): void => {
      prog.use();
      this.D.read.bindTexture(1);
      this.water.state.read.bindTexture(2);
      this.paper.target.bindTexture(3);
      this.water.mask.bindTexture(4);
      prog.set1i('uD', 1).set1i('uState', 2).set1i('uPaper', 3).set1i('uMask', 4);
      prog
        .set1f('uWmin', this.water.params.wmin)
        .set1f('uDt', substeps)
        .set1f('uKS', p.kS)
        .set1f('uKStain', p.kStain)
        .set1f('uGranFine', p.granFine)
        .set1f('uKL', p.kL)
        .set1f('uKEdge', p.kEdge)
        .set1f('uKDark', p.kDark)
        .set1f('uGumLife', p.gumLife)
        .set1f('uFilm', this.water.film ? 1 : 0);
      gl.uniform3f(prog.loc('uRho'), rho[0], rho[1], rho[2]);
      gl.uniform3f(prog.loc('uSigma'), sigma[0], sigma[1], sigma[2]);
    };
    // Ambas pasadas leen G y D "viejos"; se intercambian al final.
    setup(this.settleG);
    this.quad.pass(this.settleG, this.G.write, this.G.read);
    setup(this.settleD);
    this.quad.pass(this.settleD, this.D.write, this.G.read);
    this.G.swap();
    this.D.swap();
  }

  /** Vacía el canal `index` en G y D (la goma, en G.a, se conserva). */
  zeroChannel(index: number): void {
    const chan = [0, 0, 0, 0];
    chan[index] = 1;
    for (const pp of [this.G, this.D]) {
      this.zeroP.use();
      this.gl.uniform4fv(this.zeroP.loc('uChan'), chan);
      this.quad.pass(this.zeroP, pp.write, pp.read);
      pp.swap();
    }
  }

  /** Lee G y D a CPU (lento; solo pruebas). */
  readBack(): { g: Float32Array; d: Float32Array } {
    return { g: readTarget(this.gl, this.G.read), d: readTarget(this.gl, this.D.read) };
  }

  totals(): PigmentTotals {
    const { g, d } = this.readBack();
    const sg: [number, number, number] = [0, 0, 0];
    const sd: [number, number, number] = [0, 0, 0];
    for (let i = 0; i < g.length; i += 4) {
      for (let k = 0; k < 3; k++) {
        sg[k] += g[i + k];
        sd[k] += d[i + k];
      }
    }
    return { g: sg, d: sd };
  }
}
