import { FullscreenQuad, RenderTarget } from '../gl/framebuffer';
import { Program } from '../gl/program';
import { GUM_STROKE_FRAG } from './gumShaders';

/**
 * Líquido de enmascarar: una película de goma sobre el papel. Donde está, ni el agua ni el pigmento
 * llegan a la hoja (las inyecciones se multiplican por 1 − goma y el agua de debajo es siempre 0, así
 * que el transporte, que exige agua a ambos lados de cada cara, queda cerrado). Lo que ya hubiera
 * debajo se conserva. Al retirarla aparece el papel tal como estaba.
 */
export class GumMask {
  readonly target: RenderTarget;
  /** true si hay líquido en la hoja desde el último `clear`. */
  used = false;
  private readonly strokeP: Program;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly quad: FullscreenQuad,
    width: number,
    height: number,
  ) {
    this.target = new RenderTarget(gl, width, height,
      { internalFormat: gl.R8, format: gl.RED, type: gl.UNSIGNED_BYTE }, gl.LINEAR);
    this.strokeP = new Program(gl, GUM_STROKE_FRAG);
    this.clear();
  }

  /** Retira todo el líquido. */
  clear(): void {
    const { gl } = this;
    this.target.bindFramebuffer();
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.used = false;
  }

  /** Pone líquido a lo largo de a→b (texels), con radio r. */
  stroke(ax: number, ay: number, bx: number, by: number, r: number): void {
    const { gl } = this;
    this.strokeP.use().set2f('uA', ax, ay).set2f('uB', bx, by).set1f('uR', Math.max(r, 0.75));
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    this.quad.pass(this.strokeP, this.target);
    gl.blendEquation(gl.FUNC_ADD);
    gl.disable(gl.BLEND);
    this.used = true;
  }

  /** Conecta la máscara a un programa con GUM_GLSL (ya activo). */
  bind(program: Program, unit: number): void {
    program.set1f('uGumOn', this.used ? 1 : 0);
    if (this.used) program.set1i('uGum', this.target.bindTexture(unit));
  }

  /** Cobertura 0..255 por celda (lento: relleno y pruebas). */
  readBack(): Uint8Array {
    const { gl, target } = this;
    const px = new Uint8Array(target.width * target.height * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    gl.readPixels(0, 0, target.width, target.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return Uint8Array.from({ length: px.length / 4 }, (_, i) => px[i * 4]);
  }
}
