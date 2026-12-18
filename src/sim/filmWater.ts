import { FullscreenQuad, PingPong, readTarget, RenderTarget, rgba16f, rgba32f } from '../gl/framebuffer';
import { Program } from '../gl/program';
import type { Paper } from '../paper/paper';
import {
  F_CURL_FRAG, F_DIV_FRAG, F_GRAD_FRAG, F_JACOBI_FRAG, F_VEL_FRAG, F_VORT_FRAG, F_WATER_FRAG,
} from './filmShaders';
import type { GumMask } from './gumMask';
import { DEFAULT_WATER_PARAMS, flowScaled, type WaterParams } from './params';
import { FILL_WATER_FRAG, INJECT_FRAG, MASK_FRAG } from './shaders';
import { computeStats, type SimStats } from './stats';
import type { DensitySource, StepHooks, WaterSim } from './water';

/** dryRate mientras dura "secar ya". */
const DRY_BOOST = 30;
/** Pérdida relativa mínima por pasada de secado en half float (por debajo se redondearía a 0). */
const HALF_MIN_DECAY = 3e-3;

export interface FilmWaterOptions {
  format?: 'half' | 'float';
}

/**
 * Agua como película fina (ver filmShaders.ts): sin presión hidrostática ni nivelación. Una pasada de
 * velocidad (con proyección incompresible) y una de agua por frame; el pigmento se transporta en cada
 * sub-paso con esa velocidad. Mismas entradas que ShallowWater (inject, injectField, step, dryNow).
 */
export class FilmWater implements WaterSim {
  readonly film = true;
  readonly state: PingPong;
  readonly params: WaterParams = { ...DEFAULT_WATER_PARAMS };
  readonly width: number;
  readonly height: number;
  density: DensitySource | null = null;
  gum: GumMask | null = null;
  readonly mask: RenderTarget;

  private readonly maskTmp: RenderTarget;
  private readonly curl: RenderTarget;
  private readonly div: RenderTarget;
  private readonly pressure: PingPong;
  private readonly injectP: Program;
  private readonly fillP: Program;
  private readonly maskP: Program;
  private readonly velP: Program;
  private readonly curlP: Program;
  private readonly vortP: Program;
  private readonly divP: Program;
  private readonly jacP: Program;
  private readonly gradP: Program;
  private readonly waterP: Program;
  private readonly half: boolean;
  private dryAcc = 0;
  private boostGroups = 0;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly quad: FullscreenQuad,
    readonly paper: Paper,
    options: FilmWaterOptions = {},
  ) {
    this.width = paper.width;
    this.height = paper.height;
    this.half = options.format !== 'float';
    const fmt = this.half ? rgba16f(gl) : rgba32f(gl);
    const W = this.width, H = this.height;
    this.state = new PingPong(gl, W, H, fmt, gl.LINEAR);
    this.mask = new RenderTarget(gl, W, H, rgba16f(gl), gl.LINEAR);
    this.maskTmp = new RenderTarget(gl, W, H, rgba16f(gl), gl.LINEAR);
    this.curl = new RenderTarget(gl, W, H, rgba16f(gl), gl.NEAREST);
    this.div = new RenderTarget(gl, W, H, rgba16f(gl), gl.NEAREST);
    this.pressure = new PingPong(gl, W, H, rgba16f(gl), gl.NEAREST);
    this.injectP = new Program(gl, INJECT_FRAG);
    this.fillP = new Program(gl, FILL_WATER_FRAG);
    this.maskP = new Program(gl, MASK_FRAG);
    this.velP = new Program(gl, F_VEL_FRAG);
    this.curlP = new Program(gl, F_CURL_FRAG);
    this.vortP = new Program(gl, F_VORT_FRAG);
    this.divP = new Program(gl, F_DIV_FRAG);
    this.jacP = new Program(gl, F_JACOBI_FRAG);
    this.gradP = new Program(gl, F_GRAD_FRAG);
    this.waterP = new Program(gl, F_WATER_FRAG);
    this.clear();
  }

  clear(): void {
    const { gl } = this;
    const targets = [this.state.read, this.state.write, this.mask, this.maskTmp, this.curl, this.div,
      this.pressure.read, this.pressure.write];
    for (const t of targets) {
      t.bindFramebuffer();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.dryAcc = 0;
    this.boostGroups = 0;
  }

  /** Enlaza el papel (unidad 1) y activa el programa. */
  private run(program: Program): Program {
    this.paper.target.bindTexture(1);
    return program.use().set1i('uPaper', 1);
  }

  private toState(program: Program): void {
    this.quad.pass(program, this.state.write, this.state.read);
    this.state.swap();
  }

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
      .set1f('uFilm', 1)
      .set1f('uWmob', p.fWmob)
      .set1f('uTide', p.fTide);
  }

  inject(
    ax: number, ay: number, bx: number, by: number, r: number, q: number,
    drag: [number, number] = [0, 0], radial = 0, cap = this.params.wcap, rb = r, cont = 0,
  ): void {
    const p = this.params;
    const vmax = p.dragMax * p.umax;
    const m = Math.hypot(drag[0], drag[1]);
    const s = m > vmax ? vmax / m : 1;
    this.run(this.injectP)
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
    this.gum?.bind(this.injectP, 6);
    this.toState(this.injectP);
  }

  injectField(field: WebGLTexture, from: number, to: number, width: number, q: number): void {
    const { gl } = this;
    this.run(this.fillP);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, field);
    this.fillP
      .set1i('uField', 5)
      .set1f('uFrom', from)
      .set1f('uTo', to)
      .set1f('uWidth', width)
      .set1f('uQ', q)
      .set1f('uWcap', this.params.wcap);
    this.gum?.bind(this.fillP, 6);
    this.toState(this.fillP);
  }

  private updateMask(): void {
    const p = this.params;
    this.run(this.maskP).set1f('uWmin', p.wmin).set1f('uSigma', p.maskSigma).set1i('uAxis', 0);
    this.quad.pass(this.maskP, this.maskTmp, this.state.read);
    this.maskP.use().set1i('uAxis', 1);
    this.quad.pass(this.maskP, this.mask, this.maskTmp);
  }

  /** Velocidad de un frame de `k` sub-pasos: advección, densidad, remolinos y proyección. */
  private velocity(k: number): void {
    const { gl } = this;
    const p = this.params;
    const f = Math.min(Math.max(p.flow, 0), 1);
    this.run(this.velP);
    (this.density?.texture() ?? this.mask).bindTexture(3);
    const wts = this.density?.weights ?? [0, 0, 0];
    this.velP
      .set1i('uPig', 3)
      .set1f('uK', k)
      .set1f('uDamp', p.fDamp * (1 - 0.8 * f))
      .set1f('uThinDamp', p.mu1 * 0.2)
      .set1f('uWmin', p.wmin)
      .set1f('uWref', p.fWref)
      .set1f('uKDense', this.density ? p.kDense * 0.1 : 0);
    gl.uniform3f(this.velP.loc('uRhoW'), wts[0], wts[1], wts[2]);
    this.toState(this.velP);

    this.run(this.curlP);
    this.quad.pass(this.curlP, this.curl, this.state.read);
    this.run(this.vortP)
      .set1i('uCurl', this.curl.bindTexture(2))
      .set1f('uVortK', p.fVort * (1 + 5.5 * f) * k)
      .set1f('uWmin', p.wmin)
      .set1f('uWref', p.fWref);
    this.toState(this.vortP);

    this.run(this.divP);
    this.quad.pass(this.divP, this.div, this.state.read);
    for (let i = 0; i < p.fIters; i++) {
      this.jacP.use().set1i('uDiv', this.div.bindTexture(2)).set1f('uScale', i === 0 ? 0.8 : 1);
      this.quad.pass(this.jacP, this.pressure.write, this.pressure.read);
      this.pressure.swap();
    }
    this.run(this.gradP)
      .set1i('uP', this.pressure.read.bindTexture(2))
      .set1f('uWmin', p.wmin)
      .set1f('uWref', p.fWref)
      .set1f('uUmax', p.umax);
    this.toState(this.gradP);
  }

  /**
   * Avanza `n` sub-pasos en frames de `params.substeps`. Por frame: máscara, velocidad, `afterVel`
   * una vez por sub-paso (el pigmento se transporta con la velocidad del frame), agua y `afterDry`.
   */
  step(n: number = this.params.substeps, hooks: StepHooks = {}): void {
    const p = this.params;
    let left = n;
    while (left > 0) {
      const k = Math.min(left, Math.max(1, p.substeps));
      left -= k;
      this.updateMask();
      this.velocity(k);
      for (let i = 0; i < k; i++) hooks.afterVel?.();

      const rate = this.boostGroups > 0 ? Math.max(p.dryRate, DRY_BOOST) : p.dryRate;
      if (this.boostGroups > 0) this.boostGroups--;
      this.dryAcc += k * rate;
      // En half float el secado se aplaza hasta que la pérdida por pasada sea representable.
      const dry = !this.half || this.dryAcc / p.fTau >= HALF_MIN_DECAY;
      const dt = dry ? this.dryAcc : 0;
      if (dry) this.dryAcc = 0;
      this.run(this.waterP)
        .set1f('uK', k)
        .set1f('uAdv', p.fAdv)
        .set1f('uSpread', p.fSpread)
        .set1f('uWsp', p.fWsp)
        .set1f('uWpin', p.wmin)
        .set1f('uPinBreak', p.fPin)
        .set1f('uWcap', p.wcap)
        .set1f('uGrain', p.fGrain)
        .set1f('uDecay', Math.exp(-dt / p.fTau))
        .set1f('uLin', dt * p.e0)
        .set1f('uWcut', p.wmin * 0.2)
        .set1f('uSDecay', Math.exp(-dt * p.e0 * p.eS / Math.max(p.sCap, 1e-6)))
        .set1f('uSCap', p.sCap);
      this.gum?.bind(this.waterP, 6);
      this.toState(this.waterP);
      hooks.afterDry?.(k);
    }
  }

  /** "Secar ya": seca con dryRate = DRY_BOOST durante `frames` frames. */
  dryNow(frames = 120): void {
    this.boostGroups = frames;
  }

  readBack(): Float32Array {
    return readTarget(this.gl, this.state.read);
  }

  stats(): SimStats {
    return computeStats(this.readBack(), readTarget(this.gl, this.paper.target), this.width, this.height, this.params.wmin);
  }
}
