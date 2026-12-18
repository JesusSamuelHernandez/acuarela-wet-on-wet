import { FULL_STRENGTH_MASS, spectralOf, type PigmentDef } from '../color/pigments';
import { FullscreenQuad, PingPongSet, readTarget, rgba16f, rgba32f, type TextureFormat } from '../gl/framebuffer';
import { Program } from '../gl/program';
import type { Paper } from '../paper/paper';
import { DEFAULT_PIGMENT_PARAMS, type PigmentParams, type PigmentTotals } from './pigments';
import { SP_ADV_FRAG, SP_FILL_FRAG, SP_INJECT_FRAG, SP_SETTLE_D_FRAG, SP_SETTLE_G_FRAG } from './spectralShaders';
import type { WaterSim } from './water';

export interface SpectralPigmentParams extends PigmentParams {
  /** Difusión del pigmento en el agua (la misma para toda mezcla; texel²/paso, ≤ 0.04). */
  diff: number;
}

/** Las 3 magnitudes de un pigmento por unidad de masa (Q0, Q1, Q2 de spectralShaders). */
function perMass(def: PigmentDef): [number[], number[], number[]] {
  const sp = spectralOf(def);
  const k = 1 / FULL_STRENGTH_MASS;
  return [
    sp.K.slice(0, 4).map((v) => v * k),
    sp.K.slice(4, 8).map((v) => v * k),
    [1, sp.S[0] * k, def.density, def.staining],
  ];
}

/**
 * Pigmento como mezcla espectral por celda (ver spectralShaders.ts): colores ilimitados. G = en
 * suspensión (4 texturas), D = fijado (3 texturas). Mismos ganchos que PigmentField.
 */
export class SpectralPigmentField {
  readonly G: PingPongSet;
  readonly D: PingPongSet;
  readonly params: SpectralPigmentParams = { ...DEFAULT_PIGMENT_PARAMS, diff: 0.022 };
  readonly format: TextureFormat;

  private readonly injectP: Program;
  private readonly fillP: Program;
  private readonly advP: Program;
  private readonly settleG: Program;
  private readonly settleD: Program;
  private readonly cache = new Map<PigmentDef, [number[], number[], number[]]>();

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly quad: FullscreenQuad,
    private readonly paper: Paper,
    private readonly water: WaterSim,
    format: 'half' | 'float' = 'half',
  ) {
    const fmt = format === 'float' ? rgba32f(gl) : rgba16f(gl);
    const filter = format === 'half' || gl.getExtension('OES_texture_float_linear') ? gl.LINEAR : gl.NEAREST;
    this.format = fmt;
    this.G = new PingPongSet(gl, paper.width, paper.height, fmt, filter, 4);
    this.D = new PingPongSet(gl, paper.width, paper.height, fmt, filter, 3);
    this.injectP = new Program(gl, SP_INJECT_FRAG);
    this.fillP = new Program(gl, SP_FILL_FRAG);
    this.advP = new Program(gl, SP_ADV_FRAG);
    this.settleG = new Program(gl, SP_SETTLE_G_FRAG);
    this.settleD = new Program(gl, SP_SETTLE_D_FRAG);
    this.clear();
  }

  clear(): void {
    for (const s of [this.G.read, this.G.write, this.D.read, this.D.write]) s.clear();
  }

  private q(def: PigmentDef): [number[], number[], number[]] {
    let v = this.cache.get(def);
    if (!v) {
      v = perMass(def);
      this.cache.set(def, v);
    }
    return v;
  }

  private bindG(prog: Program, unit: number): void {
    const u = this.G.read.bindTextures(unit);
    prog.set1i('uG0', u[0]).set1i('uG1', u[1]).set1i('uG2', u[2]).set1i('uG3', u[3]);
  }

  private setMix(prog: Program, def: PigmentDef, mass: number): void {
    const [q0, q1, q2] = this.q(def);
    this.gl.uniform4fv(prog.loc('uQ0'), q0.map((v) => v * mass));
    this.gl.uniform4fv(prog.loc('uQ1'), q1.map((v) => v * mass));
    this.gl.uniform4fv(prog.loc('uQ2'), q2.map((v) => v * mass));
  }

  /** Añade `mass` del pigmento `def` a lo largo de a→b (perfil de cápsula de radio r). */
  inject(ax: number, ay: number, bx: number, by: number, r: number, def: PigmentDef, mass: number, rb = r, cont = 0): void {
    const p = this.injectP.use();
    this.bindG(p, 0);
    p.set2f('uA', ax, ay).set2f('uB', bx, by).set1f('uR', Math.max(r, 0.5)).set1f('uRb', Math.max(rb, 0.5)).set1f('uCont', cont);
    this.setMix(p, def, mass);
    this.water.gum?.bind(p, 6);
    this.quad.pass(p, this.G.write);
    this.G.swap();
  }

  /** Relleno: añade `mass` de `def` donde avanza el frente (ver FillTool). */
  injectField(field: WebGLTexture, from: number, to: number, width: number, def: PigmentDef, mass: number): void {
    const { gl } = this;
    const p = this.fillP.use();
    this.bindG(p, 0);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, field);
    p.set1i('uField', 5).set1f('uFrom', from).set1f('uTo', to).set1f('uWidth', width);
    this.setMix(p, def, mass);
    this.water.gum?.bind(p, 6);
    this.quad.pass(p, this.G.write);
    this.G.swap();
  }

  advect(): void {
    const p = this.params;
    const prog = this.advP.use();
    this.bindG(prog, 0);
    this.water.state.read.bindTexture(4);
    this.paper.target.bindTexture(5);
    prog.set1i('uState', 4).set1i('uPaper', 5);
    this.water.setContactUniforms(prog, 6);
    prog.set1f('uVmax', p.vmax).set1f('uKGran', p.kGran).set1f('uGranFine', p.granFine)
      .set1f('uKSpread', p.kSpread).set1f('uSpreadGrain', p.spreadGrain).set1f('uGamSat', p.gamSat)
      .set1f('uDiff', p.diff).set1f('uDiffGum', p.diffGum).set1f('uDiffDepth', p.diffDepth);
    this.quad.pass(prog, this.G.write);
    this.G.swap();
  }

  settle(substeps: number): void {
    const p = this.params;
    const setup = (prog: Program): void => {
      prog.use();
      this.bindG(prog, 0);
      const d = this.D.read.bindTextures(4);
      prog.set1i('uD0', d[0]).set1i('uD1', d[1]).set1i('uD2', d[2]);
      this.water.state.read.bindTexture(7);
      this.paper.target.bindTexture(8);
      this.water.mask.bindTexture(9);
      prog.set1i('uState', 7).set1i('uPaper', 8).set1i('uMask', 9)
        .set1f('uWmin', this.water.params.wmin)
        .set1f('uDt', substeps)
        .set1f('uKS', p.kS)
        .set1f('uKStain', p.kStain)
        .set1f('uKL', p.kL)
        .set1f('uKEdge', p.kEdge)
        .set1f('uGranFine', p.granFine)
        .set1f('uGumLife', p.gumLife)
        .set1f('uFilm', this.water.film ? 1 : 0);
    };
    setup(this.settleG);
    this.quad.pass(this.settleG, this.G.write);
    setup(this.settleD);
    this.quad.pass(this.settleD, this.D.write);
    this.G.swap();
    this.D.swap();
  }

  /** Q2 (m, S, ρm, σm) de G y D a CPU (lento; pruebas y relleno). */
  readBack(): { g: Float32Array; d: Float32Array } {
    return { g: readTarget(this.gl, this.G.read.targets[2]), d: readTarget(this.gl, this.D.read.targets[2]) };
  }

  /** Masa total en suspensión y fijada (en el primer componente; la mezcla no tiene canales). */
  totals(): PigmentTotals {
    const { g, d } = this.readBack();
    let sg = 0, sd = 0;
    for (let i = 0; i < g.length; i += 4) {
      sg += g[i];
      sd += d[i];
    }
    return { g: [sg, 0, 0], d: [sd, 0, 0] };
  }

  /** Masa de pigmento por celda (suspendido + fijado). */
  massPerCell(): Float32Array {
    const { g, d } = this.readBack();
    const out = new Float32Array(g.length / 4);
    for (let i = 0; i < out.length; i++) out[i] = g[i * 4] + d[i * 4];
    return out;
  }
}
