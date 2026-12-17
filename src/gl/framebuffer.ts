import type { Program } from './program';

export interface TextureFormat {
  internalFormat: number;
  format: number;
  type: number;
}

export function rgba16f(gl: WebGL2RenderingContext): TextureFormat {
  return { internalFormat: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT };
}

export function rgba32f(gl: WebGL2RenderingContext): TextureFormat {
  return { internalFormat: gl.RGBA32F, format: gl.RGBA, type: gl.FLOAT };
}

/** Lee un target completo como Float32 (RGBA). Síncrono y lento: solo para depuración y pruebas. */
export function readTarget(gl: WebGL2RenderingContext, target: RenderTarget): Float32Array {
  const out = new Float32Array(target.width * target.height * 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
  gl.readPixels(0, 0, target.width, target.height, gl.RGBA, gl.FLOAT, out);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return out;
}

/** Textura + framebuffer asociado. */
export class RenderTarget {
  readonly texture: WebGLTexture;
  readonly fbo: WebGLFramebuffer;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    readonly width: number,
    readonly height: number,
    readonly fmt: TextureFormat,
    filter: number,
  ) {
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) throw new Error('No se pudo crear la textura o el framebuffer');

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, fmt.internalFormat, width, height, 0, fmt.format, fmt.type, null);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error(`Framebuffer incompleto (estado 0x${status.toString(16)}). Formato no renderizable.`);
    }
    this.texture = tex;
    this.fbo = fbo;
  }

  /** Enlaza la textura a una unidad para usarla como sampler. */
  bindTexture(unit: number): number {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, this.texture);
    return unit;
  }

  /** Activa este target como destino de dibujo. */
  bindFramebuffer(): void {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.fbo);
    this.gl.viewport(0, 0, this.width, this.height);
  }

  dispose(): void {
    this.gl.deleteTexture(this.texture);
    this.gl.deleteFramebuffer(this.fbo);
  }
}

/** Destino de dibujo: un target o un grupo de targets (MRT). */
export interface DrawTarget {
  bindFramebuffer(): void;
}

/**
 * Grupo de `n` texturas del mismo tamaño y formato escritas a la vez (MRT): el shader declara
 * `layout(location = i) out vec4` para cada una. Cada textura sigue teniendo su propio framebuffer
 * (para leerla a CPU o usarla sola).
 */
export class TargetSet implements DrawTarget {
  readonly targets: RenderTarget[];
  private readonly fbo: WebGLFramebuffer;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    readonly width: number,
    readonly height: number,
    fmt: TextureFormat,
    filter: number,
    n: number,
  ) {
    this.targets = Array.from({ length: n }, () => new RenderTarget(gl, width, height, fmt, filter));
    const fbo = gl.createFramebuffer();
    if (!fbo) throw new Error('No se pudo crear el framebuffer');
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const buffers = this.targets.map((t, i) => {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.texture, 0);
      return gl.COLOR_ATTACHMENT0 + i;
    });
    gl.drawBuffers(buffers);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`Framebuffer MRT incompleto (0x${status.toString(16)})`);
    this.fbo = fbo;
  }

  bindFramebuffer(): void {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.fbo);
    this.gl.viewport(0, 0, this.width, this.height);
  }

  /** Enlaza la textura i a la unidad `unit + i` y devuelve las unidades. */
  bindTextures(unit: number): number[] {
    return this.targets.map((t, i) => t.bindTexture(unit + i));
  }

  clear(): void {
    this.bindFramebuffer();
    this.gl.clearColor(0, 0, 0, 0);
    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
  }
}

/** Par de grupos MRT que se alternan. */
export class PingPongSet {
  private a: TargetSet;
  private b: TargetSet;

  constructor(gl: WebGL2RenderingContext, width: number, height: number, fmt: TextureFormat, filter: number, n: number) {
    this.a = new TargetSet(gl, width, height, fmt, filter, n);
    this.b = new TargetSet(gl, width, height, fmt, filter, n);
  }

  get read(): TargetSet {
    return this.a;
  }

  get write(): TargetSet {
    return this.b;
  }

  swap(): void {
    [this.a, this.b] = [this.b, this.a];
  }
}

/** Par de targets que se alternan: se lee de `read` y se escribe en `write`. */
export class PingPong {
  private a: RenderTarget;
  private b: RenderTarget;

  constructor(
    gl: WebGL2RenderingContext,
    readonly width: number,
    readonly height: number,
    fmt: TextureFormat,
    filter: number = gl.LINEAR,
  ) {
    this.a = new RenderTarget(gl, width, height, fmt, filter);
    this.b = new RenderTarget(gl, width, height, fmt, filter);
  }

  get read(): RenderTarget {
    return this.a;
  }

  get write(): RenderTarget {
    return this.b;
  }

  swap(): void {
    [this.a, this.b] = [this.b, this.a];
  }

  dispose(): void {
    this.a.dispose();
    this.b.dispose();
  }
}

/** Dibuja un triángulo a pantalla completa con el programa activo. */
export class FullscreenQuad {
  private readonly vao: WebGLVertexArrayObject;

  constructor(private readonly gl: WebGL2RenderingContext) {
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('No se pudo crear el VAO');
    this.vao = vao;
  }

  draw(): void {
    this.gl.bindVertexArray(this.vao);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }

  /** Ejecuta `program` leyendo de `src` (unidad 0, uniform uSrc) y escribiendo en `dst` (o pantalla si null). */
  pass(program: Program, dst: DrawTarget | null, src?: RenderTarget): void {
    program.use();
    if (src) program.set1i('uSrc', src.bindTexture(0));
    if (dst) {
      dst.bindFramebuffer();
    } else {
      this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
      this.gl.viewport(0, 0, this.gl.drawingBufferWidth, this.gl.drawingBufferHeight);
    }
    this.draw();
  }
}
