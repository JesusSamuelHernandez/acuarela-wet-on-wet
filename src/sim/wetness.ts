import { RenderTarget, type FullscreenQuad } from '../gl/framebuffer';
import { Program } from '../gl/program';

/** Lado de la textura resumen; cada texel resume un bloque de 8×8 muestras del agua. */
const N = 16;
const SAMPLES = 8;
/** Agua máxima que se cuenta por muestra, en «mojadas» (veces la lámina de Mojar la hoja). */
const AMOUNT_MAX = 8;

const FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform highp sampler2D uState;
uniform float uWmin, uShine, uWcap, uUnit;
out vec4 outColor;
void main() {
  ivec2 sz = textureSize(uState, 0);
  vec2 cell = vec2(sz) / ${N}.0;
  ivec2 o = ivec2(gl_FragCoord.xy);
  float shine = 0.0, damp = 0.0, depth = 0.0, amount = 0.0;
  for (int j = 0; j < ${SAMPLES}; j++) {
    for (int i = 0; i < ${SAMPLES}; i++) {
      vec2 p = (vec2(o) + (vec2(i, j) + 0.5) / ${SAMPLES}.0) * cell;
      float w = texelFetch(uState, ivec2(p), 0).r;
      shine += w > uShine ? 1.0 : 0.0;
      damp += (w > uWmin && w <= uShine) ? 1.0 : 0.0;
      depth += min(w / uWcap, 1.0);
      amount += min(w / (uUnit * ${AMOUNT_MAX}.0), 1.0);
    }
  }
  float k = 1.0 / float(${SAMPLES * SAMPLES});
  outColor = vec4(shine * k, damp * k, depth * k, amount * k);
}
`;

export interface Wetness {
  /** Fracción de la hoja con agua en superficie (brilla). */
  shine: number;
  /** Fracción húmeda pero sin brillo (el pigmento aún se mueve un poco). */
  damp: number;
  /** Profundidad media relativa a wcap (0-1). */
  depth: number;
  /**
   * Agua media de la hoja en «mojadas»: 1 = una pasada de Mojar la hoja, 2 = dos, etc. (cada muestra
   * cuenta hasta 8, para que una gota del gotero no infle el total).
   */
  amount: number;
}

/** Mide cuánta hoja está mojada: una pasada a 16×16 en la GPU y una lectura de 1 KB. */
export class WetnessMeter {
  private readonly target: RenderTarget;
  private readonly program: Program;
  private readonly bytes = new Uint8Array(N * N * 4);

  constructor(private readonly gl: WebGL2RenderingContext, private readonly quad: FullscreenQuad) {
    this.target = new RenderTarget(gl, N, N, { internalFormat: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE }, gl.NEAREST);
    this.program = new Program(gl, FRAG);
  }

  measure(state: RenderTarget, wmin: number, wcap: number, unit: number): Wetness {
    const { gl } = this;
    const p = this.program.use();
    p.set1i('uState', state.bindTexture(0)).set1f('uWmin', wmin).set1f('uShine', 0.01).set1f('uWcap', wcap).set1f('uUnit', unit);
    this.quad.pass(p, this.target);
    gl.readPixels(0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, this.bytes);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    let shine = 0, damp = 0, depth = 0, amount = 0;
    for (let i = 0; i < this.bytes.length; i += 4) {
      shine += this.bytes[i];
      damp += this.bytes[i + 1];
      depth += this.bytes[i + 2];
      amount += this.bytes[i + 3];
    }
    const k = 1 / (255 * N * N);
    return { shine: shine * k, damp: damp * k, depth: depth * k, amount: amount * k * AMOUNT_MAX };
  }
}
