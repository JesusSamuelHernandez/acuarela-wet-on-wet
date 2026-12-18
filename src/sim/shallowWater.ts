import { FullscreenQuad, PingPong, readTarget, RenderTarget, rgba16f, rgba32f } from '../gl/framebuffer';
import { Program } from '../gl/program';
import type { Paper } from '../paper/paper';
import type { GumMask } from './gumMask';
import { DEFAULT_WATER_PARAMS, flowScaled, type WaterParams } from './params';
import { ADV_FRAG, DRY_FRAG, FILL_WATER_FRAG, INJECT_FRAG, MASK_FRAG, VEL_FRAG } from './shaders';
import { computeStats, type SimStats } from './stats';

/** dryRate mientras dura "secar ya" (30× la calibración física). */
const DRY_BOOST = 30;

import type { DensitySource, StepHooks, WaterSim } from './water';
export type { DensitySource, StepHooks } from './water';

export interface ShallowWaterOptions {
  /** 'half' (RGBA16F, por defecto) o 'float' (RGBA32F; requiere OES_texture_float_linear). */
  format?: 'half' | 'float';
}


/**
 * Agua poco profunda sobre el papel. El estado vive en un único ping-pong:
 * r = w, g = u, b = v, a = s. Unidades de textura: 0 = estado, 1 = papel, 2 = máscara, 3 = pigmento.
 */
export class ShallowWater implements WaterSim {
  readonly film = false;
  readonly state: PingPong;
  readonly params: WaterParams = { ...DEFAULT_WATER_PARAMS };
  readonly width: number;
  readonly height: number;
  /** Si se asigna, el pigmento disuelto hace el agua más densa (ver VEL_FRAG). */
  density: DensitySource | null = null;
  gum: GumMask | null = null;

  private readonly inject_: Program;
  private readonly fill_: Program;
  private readonly vel: Program;
  private readonly adv: Program;
  private readonly dry: Program;
  private readonly maskP: Program;
  /** Humedad suavizada (r), recalculada al inicio de cada frame. Sin retroalimentación. */
  readonly mask: RenderTarget;
  private readonly maskTmp: RenderTarget;
  private readonly half: boolean;
  /** Sub-pasos de secado (× dryRate) pendientes de aplicar. */
  private dryAcc = 0;
  /** Frames que quedan de secado acelerado ("secar ya"). */
  private boostGroups = 0;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly quad: FullscreenQuad,
    readonly paper: Paper,
    options: ShallowWaterOptions = {},
  ) {
    this.width = paper.width;
    this.height = paper.height;
    this.half = options.format !== 'float';
    const fmt = this.half ? rgba16f(gl) : rgba32f(gl);
    this.state = new PingPong(gl, this.width, this.height, fmt, gl.LINEAR);
    this.inject_ = new Program(gl, INJECT_FRAG);
    this.fill_ = new Program(gl, FILL_WATER_FRAG);
    this.vel = new Program(gl, VEL_FRAG);
    this.adv = new Program(gl, ADV_FRAG);
    this.dry = new Program(gl, DRY_FRAG);
    this.maskP = new Program(gl, MASK_FRAG);
    this.mask = new RenderTarget(gl, this.width, this.height, rgba16f(gl), gl.LINEAR);
    this.maskTmp = new RenderTarget(gl, this.width, this.height, rgba16f(gl), gl.LINEAR);
    this.clear();
  }

  clear(): void {
    const { gl } = this;
    for (const t of [this.state.read, this.state.write, this.mask, this.maskTmp]) {
      t.bindFramebuffer();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.dryAcc = 0;
    this.boostGroups = 0;
  }

  /** Enlaza el papel (unidad 1) y activa el programa. */
  private run(program: Program): void {
    this.paper.target.bindTexture(1);
    program.use().set1i('uPaper', 1);
  }

  private finish(program: Program): void {
    this.quad.pass(program, this.state.write, this.state.read);
    this.state.swap();
  }

  /**
   * Uniforms de la línea de contacto (CONTACT_GLSL). Público porque el pigmento usa la misma
   * apertura de caras para no entrar donde el agua no entra.
   */
  setContactUniforms(program: Program, maskUnit: number): void {
    const p = this.params;
    this.mask.bindTexture(maskUnit);
    program
      .set1i('uMask', maskUnit)
      .set1f('uWmin', p.wmin)
      .set1f('uAlpha', p.alpha)
      .set1f('uWadv', p.wadv)
      .set1f('uTension', p.tension)
      .set1f('uSRef', p.sCap * 0.5)
      .set1f('uFilm', 0);
  }

  /**
   * Inyecta agua a lo largo del segmento a→b (coordenadas en texeles, origen abajo-izquierda).
   * `r` es el radio en texeles y `q` la profundidad añadida en el centro. `drag` = velocidad del
   * pincel en texel/sub-paso: el agua que ya había bajo él la adopta en parte (kDrag), con tope.
   */
  inject(
    ax: number, ay: number, bx: number, by: number, r: number, q: number,
    drag: [number, number] = [0, 0], radial = 0, cap = this.params.wcap, rb = r, cont = 0,
  ): void {
    const p = this.params;
    const vmax = p.dragMax * p.umax;
    const m = Math.hypot(drag[0], drag[1]);
    const s = m > vmax ? vmax / m : 1;
    this.run(this.inject_);
    this.inject_
      .set2f('uA', ax, ay)
      .set2f('uB', bx, by)
      .set1f('uR', Math.max(r, 0.5))
      .set1f('uRb', Math.max(rb, 0.5)).set1f('uCont', cont)
      .set1f('uQ', q)
      .set1f('uWcap', cap)
      .set2f('uDrag', drag[0] * s, drag[1] * s)
      .set1f('uKDrag', m > 0 ? flowScaled(p).kDrag : 0)
      .set1f('uWmin', p.wmin)
      .set1f('uRadial', Math.min(radial, p.umax));
    this.finish(this.inject_);
  }

  /**
   * Relleno: añade `q` de agua donde el frente avanza de `from` a `to` sobre el campo de distancias
   * `field` (textura R32F, −1 fuera de la zona), con una rampa de `width` texels.
   */
  injectField(field: WebGLTexture, from: number, to: number, width: number, q: number): void {
    const { gl } = this;
    this.run(this.fill_);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, field);
    this.fill_
      .set1i('uField', 5)
      .set1f('uFrom', from)
      .set1f('uTo', to)
      .set1f('uWidth', width)
      .set1f('uQ', q)
      .set1f('uWcap', this.params.wcap);
    this.finish(this.fill_);
  }

  /** Recalcula la humedad suavizada (gaussiana separable, dos pasadas). */
  private updateMask(): void {
    const p = this.params;
    this.run(this.maskP);
    this.maskP.set1f('uWmin', p.wmin).set1f('uSigma', p.maskSigma).set1i('uAxis', 0);
    this.quad.pass(this.maskP, this.maskTmp, this.state.read);
    this.maskP.use().set1i('uAxis', 1);
    this.quad.pass(this.maskP, this.mask, this.maskTmp);
  }

  /**
   * Avanza `n` sub-pasos, agrupados en "frames" de `params.substeps`: cada grupo recalcula la
   * máscara de humedad, hace sus pasadas de velocidad y advección y una sola de secado.
   *
   * Ganchos para acoplar el pigmento:
   *  - afterVel: tras la velocidad y antes de la advección (state.read = u,v actuales y w previo)
   *  - afterDry: tras el secado de cada grupo, con k = sub-pasos del grupo
   */
  step(n: number = this.params.substeps, hooks: StepHooks = {}): void {
    const { gl } = this;
    const p = this.params;
    let left = n;
    while (left > 0) {
      const k = Math.min(left, Math.max(1, p.substeps));
      left -= k;
      this.updateMask();
      const fs = flowScaled(p);
      for (let i = 0; i < k; i++) {
        this.run(this.vel);
        // Sin fuente de densidad se enlaza la máscara como relleno (con kDense = 0 no se usa).
        (this.density?.texture() ?? this.mask).bindTexture(3);
        const wts = this.density?.weights ?? [0, 0, 0];
        this.vel
          .set1i('uPig', 3)
          .set1f('uKDense', this.density ? p.kDense : 0)
          .set1f('uKcap', p.kcap)
          .set1f('uVort', p.vort)
          .set1f('uG', p.g)
          .set1f('uW0', p.w0)
          .set1f('uMu0', fs.mu0)
          .set1f('uMu1', p.mu1)
          .set1f('uUmax', p.umax);
        gl.uniform3f(this.vel.loc('uRhoW'), wts[0], wts[1], wts[2]);
        this.setContactUniforms(this.vel, 2);
        this.finish(this.vel);
        hooks.afterVel?.();

        this.run(this.adv);
        this.setContactUniforms(this.adv, 2);
        this.finish(this.adv);
      }
      // Tiempo de secado acumulado. En half float la pasada se aplaza hasta que la pérdida por
      // pasada iguala a la de dryRate = 1 (si no, el redondeo la anularía con secado lento).
      const rate = this.boostGroups > 0 ? Math.max(p.dryRate, DRY_BOOST) : p.dryRate;
      if (this.boostGroups > 0) this.boostGroups--;
      this.dryAcc += k * rate;
      if (this.dryAcc >= (this.half ? k : 0)) {
        this.run(this.dry);
        this.mask.bindTexture(2);
        this.dry
          .set1i('uMask', 2)
          .set1f('uWmin', p.wmin)
          .set1f('uE0', p.e0)
          .set1f('uE1', p.e1)
          .set1f('uE2', p.e2)
          .set1f('uKA', p.kA)
          .set1f('uSCap', p.sCap)
          .set1f('uES', p.eS)
          .set1f('uDt', this.dryAcc);
        this.finish(this.dry);
        this.dryAcc = 0;
      }
      hooks.afterDry?.(k);
    }
  }

  /**
   * "Secar ya": seca con dryRate = DRY_BOOST durante `frames` frames (como un secador; el pigmento
   * se fija donde esté). 120 frames (~2 s) bastan para el agua más profunda (wcap).
   */
  dryNow(frames = 120): void {
    this.boostGroups = frames;
  }

  /** Lee el estado a CPU. Síncrono y lento: solo depuración y pruebas. */
  readBack(): Float32Array {
    return readTarget(this.gl, this.state.read);
  }

  stats(): SimStats {
    return computeStats(
      this.readBack(),
      readTarget(this.gl, this.paper.target),
      this.width,
      this.height,
      this.params.wmin,
    );
  }
}
