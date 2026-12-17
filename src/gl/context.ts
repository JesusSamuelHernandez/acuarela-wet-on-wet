export interface GLCaps {
  /** Se puede renderizar a texturas RGBA16F (siempre true si el contexto se creó). */
  halfFloatRenderable: boolean;
  /** Se puede renderizar a RGBA32F. */
  floatRenderable: boolean;
  /** RGBA32F con filtrado lineal (OES_texture_float_linear). */
  floatLinear: boolean;
  maxTextureSize: number;
  renderer: string;
}

export class UnsupportedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsupportedError';
  }
}

export interface GLContext {
  gl: WebGL2RenderingContext;
  caps: GLCaps;
}

/**
 * Crea el contexto WebGL2 y comprueba lo necesario para simular en GPU.
 * Lanza UnsupportedError con un mensaje legible si falta algo.
 *
 * `simulateMissingFloat` permite probar el aviso (parámetro ?noext=1 en la URL).
 */
export function createGL(
  canvas: HTMLCanvasElement,
  options: { simulateMissingFloat?: boolean } = {},
): GLContext {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: true, // necesario para exportar PNG más adelante
  });
  if (!gl) {
    throw new UnsupportedError(
      'Tu navegador no soporta WebGL2, que este simulador necesita. Prueba con una versión reciente de Chrome, Edge, Firefox o Safari.',
    );
  }

  const hasColorFloat = !options.simulateMissingFloat && !!gl.getExtension('EXT_color_buffer_float');
  const hasColorHalf =
    !options.simulateMissingFloat && !!gl.getExtension('EXT_color_buffer_half_float');

  if (!hasColorFloat && !hasColorHalf) {
    throw new UnsupportedError(
      'Tu GPU o navegador no permite renderizar en texturas de punto flotante (EXT_color_buffer_float), necesarias para la simulación física. Prueba en otro navegador o con la aceleración por hardware activada.',
    );
  }

  const floatLinear = !options.simulateMissingFloat && !!gl.getExtension('OES_texture_float_linear');
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'desconocido';

  return {
    gl,
    caps: {
      halfFloatRenderable: true,
      floatRenderable: hasColorFloat,
      floatLinear,
      maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
      renderer,
    },
  };
}

/** Muestra un aviso a pantalla completa cuando el navegador no es compatible. */
export function showUnsupported(message: string): void {
  const box = document.createElement('div');
  box.setAttribute('role', 'alert');
  box.style.cssText =
    'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;' +
    'background:#f4f1ea;color:#3a3a3a;font:18px/1.5 system-ui,sans-serif;padding:2rem;text-align:center;';
  const p = document.createElement('p');
  p.style.maxWidth = '36rem';
  p.textContent = message;
  box.appendChild(p);
  document.body.appendChild(box);
}
