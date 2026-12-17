import type { Spectrum } from '../color/km';
import { FullscreenQuad, PingPong, type RenderTarget, type TextureFormat } from '../gl/framebuffer';
import { Program } from '../gl/program';

const HEADER = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;
out vec4 outColor;
`;

/** prev + (canal uChan de uD) · uCoef: hornea la masa fijada de un pigmento en absorción/dispersión. */
const BAKE_ADD_FRAG = HEADER + /* glsl */ `
uniform sampler2D uSrc;
uniform sampler2D uD;
uniform vec4 uChan;
uniform vec4 uCoef;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  outColor = texelFetch(uSrc, p, 0) + dot(texelFetch(uD, p, 0), uChan) * uCoef;
}
`;

/** Pone a 0 el canal uChan (los demás, y la goma en a, quedan igual). */
export const ZERO_CHANNEL_FRAG = HEADER + /* glsl */ `
uniform sampler2D uSrc;
uniform vec4 uChan;
void main() {
  outColor = texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0) * (1.0 - uChan);
}
`;

/**
 * Capa seca horneada: pigmento ya fijado cuyo canal se liberó para otro color. Guarda directamente
 * la absorción y la dispersión de Kubelka-Munk acumuladas (en unidades de fuerza completa):
 * lo = K de las bandas 0-3, hi = K de las bandas 4-7, s.r = S. Como K y S se suman con la masa,
 * el render la junta con la capa fijada D en una sola capa seca, sin cambiar el color.
 * Lo horneado ya no se levanta al volver a mojar (es pintura vieja, bien seca).
 */
export class BakedLayer {
  readonly lo: PingPong;
  readonly hi: PingPong;
  readonly s: PingPong;
  private readonly add: Program;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly quad: FullscreenQuad,
    width: number,
    height: number,
    fmt: TextureFormat,
    filter: number,
  ) {
    this.lo = new PingPong(gl, width, height, fmt, filter);
    this.hi = new PingPong(gl, width, height, fmt, filter);
    this.s = new PingPong(gl, width, height, fmt, filter);
    this.add = new Program(gl, BAKE_ADD_FRAG);
    this.clear();
  }

  clear(): void {
    const { gl } = this;
    for (const pp of [this.lo, this.hi, this.s]) {
      for (const t of [pp.read, pp.write]) {
        t.bindFramebuffer();
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Suma a la capa el canal `channel` de `d` (masa) con K y S por unidad de fuerza completa. */
  bake(d: RenderTarget, channel: number, K: Spectrum, S: number, massScale: number): void {
    const chan = [0, 0, 0, 0];
    chan[channel] = 1;
    const coefs: [PingPong, number[]][] = [
      [this.lo, K.slice(0, 4)],
      [this.hi, K.slice(4, 8)],
      [this.s, [S, 0, 0, 0]],
    ];
    for (const [pp, c] of coefs) {
      this.add.use().set1i('uD', d.bindTexture(1));
      this.gl.uniform4fv(this.add.loc('uChan'), chan);
      this.gl.uniform4fv(this.add.loc('uCoef'), c.map((v) => v * massScale));
      this.quad.pass(this.add, pp.write, pp.read);
      pp.swap();
    }
  }
}
