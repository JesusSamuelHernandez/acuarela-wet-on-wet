import { PALETTE_SETS } from '../color/palettes';
import type { WaterBrush } from '../tools/waterBrush';

/** Una actuación avanza un frame por `yield`. */
export type Script = Generator<void, void, void>;
type Pt = [number, number];

const ARROW = `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c9b8ff"/><stop offset="1" stop-color="#5b6cff"/></linearGradient><filter id="s" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.6" flood-color="#5b6cff" flood-opacity="0.5"/></filter></defs><path d="M4 3 L4 27 L10.5 21.5 L15 31 L20 28.5 L15.5 19.5 L24 18.5 Z" fill="url(#g)" stroke="#fff" stroke-width="2.4" stroke-linejoin="round" filter="url(#s)"/></svg>`;
const ARROW_URL = `data:image/svg+xml,${encodeURIComponent(ARROW)}`;

/** Aceleración y frenado suaves, como el movimiento de una mano. */
const ease = (t: number): number => t * t * t * (10 + t * (6 * t - 15));

/**
 * Un pintor que usa la app como una persona: mueve un cursor visible, pulsa los botones reales, arrastra
 * los deslizadores y pinta con el pincel de verdad (`WaterBrush`), con los ajustes que haya elegido.
 * Los puntos de la hoja van en fracciones (u, v), con v desde arriba.
 */
export class Performer {
  private readonly cursor = document.createElement('img');
  /** Posición del cursor en la ventana (px CSS). */
  private x = window.innerWidth * 0.5;
  private y = window.innerHeight * 0.92;
  private src = '';
  private hovered: Element | null = null;
  private seed = 11;
  private script: Script | null = null;
  private frames = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly panel: HTMLElement,
    private readonly tray: HTMLElement,
    private readonly brush: WaterBrush,
    private readonly onEnd: () => void,
  ) {
    this.cursor.className = 'ghost-cursor';
    this.cursor.alt = '';
    document.body.appendChild(this.cursor);
    document.body.classList.add('performing');
    this.place();
  }

  play(script: Script): void {
    this.script = script;
  }

  /** Un frame de la actuación. */
  tick(): void {
    this.frames++;
    try {
      if (this.script?.next().done) this.stop();
    } catch (e) {
      console.error('[pintar]', e);
      this.stop();
    }
  }

  /** Termina (o interrumpe) la actuación y devuelve la hoja al usuario. */
  stop(): void {
    if (!this.script) return;
    this.script = null;
    console.info(`[pintar] ${this.frames} frames (${(this.frames / 3600).toFixed(1)} min a 60 por segundo)`);
    this.brush.release();
    this.hover(null);
    document.querySelector('.ghost-list')?.remove();
    this.cursor.remove();
    document.body.classList.remove('performing');
    this.onEnd();
  }

  rand(): number {
    return (this.seed = (this.seed * 16807) % 2147483647) / 2147483647;
  }

  *wait(frames: number): Script {
    for (let i = 0; i < frames; i++) yield;
  }

  // ---------- Interfaz ----------

  /** Lleva el cursor a un elemento y lo pulsa. */
  *click(el: Element): Script {
    yield* this.goTo(el);
    this.press(el);
    (el as HTMLElement).click();
    yield* this.wait(16);
  }

  private dockButton(label: string): HTMLElement {
    const b = this.panel.querySelector<HTMLElement>(`[aria-label^="${label}"]`);
    if (!b) throw new Error(`no hay botón «${label}»`);
    return b;
  }

  *dock(label: string): Script {
    yield* this.click(this.dockButton(label));
  }

  private popButton(text: string): HTMLElement {
    const b = [...document.querySelectorAll<HTMLElement>('.pop:not([hidden]) button')].find((e) => e.textContent?.startsWith(text));
    if (!b) throw new Error(`no hay opción «${text}»`);
    return b;
  }

  /** Abre la tarjeta del pincel, ajusta los deslizadores indicados y la cierra. */
  *brushOptions(values: { Grosor?: number; Agua?: number; Carga?: number }): Script {
    yield* this.dock('Pincel');
    yield* this.wait(14);
    for (const [name, value] of Object.entries(values)) {
      const label = [...document.querySelectorAll('.pop:not([hidden]) .slider')].find((e) => e.textContent === name);
      const input = label?.querySelector('input');
      if (input) yield* this.slide(input, Math.log(value));
    }
    yield* this.wait(10);
    yield* this.dock('Pincel');
  }

  /** Agarra el tirador de un deslizador y lo arrastra hasta `value` (en la escala del control). */
  private *slide(input: HTMLInputElement, value: number): Script {
    const r = input.getBoundingClientRect();
    const min = Number(input.min), max = Number(input.max), thumb = 8;
    const xOf = (v: number): number => r.left + thumb + ((v - min) / (max - min)) * (r.width - 2 * thumb);
    const from = Number(input.value);
    yield* this.travel(xOf(from), r.top + r.height / 2);
    yield* this.wait(5);
    const n = 24 + Math.round(Math.abs(xOf(value) - xOf(from)) / 4);
    for (let i = 1; i <= n; i++) {
      const v = from + (value - from) * ease(i / n);
      input.value = String(v);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      this.x = xOf(v);
      this.place();
      yield;
    }
    yield* this.wait(8);
  }

  /** Cambia de paleta: la lista nativa del navegador no se puede abrir por código, así que se dibuja una. */
  *palette(id: string): Script {
    const select = this.tray.querySelector('select')!;
    if (select.value === id) return;
    yield* this.goTo(select);
    this.press(select);
    const list = document.createElement('div');
    list.className = 'ghost-list';
    for (const set of PALETTE_SETS) {
      const o = document.createElement('div');
      o.textContent = set.name;
      o.dataset.id = set.id;
      list.appendChild(o);
    }
    document.body.appendChild(list);
    const r = select.getBoundingClientRect(), l = list.getBoundingClientRect();
    list.style.left = `${Math.max(8, Math.min(r.right - l.width, window.innerWidth - l.width - 8))}px`;
    list.style.top = `${Math.max(8, r.top - l.height - 6)}px`;
    yield* this.wait(26);
    const option = list.querySelector(`[data-id="${id}"]`)!;
    yield* this.goTo(option);
    this.press(option);
    yield* this.wait(10);
    list.remove();
    select.value = id;
    select.dispatchEvent(new Event('change'));
    yield* this.wait(24);
  }

  /** Elige un color de la paleta visible por su nombre, o «Agua». */
  *color(name: string): Script {
    const el = name === 'Agua'
      ? this.tray.querySelector('.tray-water')
      : [...this.tray.querySelectorAll<HTMLElement>('.chip')].find((c) => c.title === name);
    if (!el) throw new Error(`no hay color «${name}» en la paleta`);
    yield* this.click(el);
  }

  /** Secado → «Secar ya», cierra la tarjeta y espera a que se vaya el agua. */
  *dry(): Script {
    yield* this.dock('Secado');
    yield* this.wait(14);
    yield* this.click(this.popButton('Secar ya'));
    yield* this.dock('Secado');
    yield* this.wait(70);
  }

  // ---------- Hoja ----------

  /** Pincelada o trazo por los puntos dados, a `speed` texels por frame, con un leve pulso. */
  *stroke(points: Pt[], speed = 2.5, wobble = 0.6): Script {
    const pts = points.map(([u, v]): Pt => [u * this.brush.width, (1 - v) * this.brush.height]);
    const len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = len[len.length - 1];
    yield* this.toSheet(points[0]);
    this.brush.press(pts[0][0], pts[0][1]);
    const phase = this.rand() * 6;
    let s = 0, i = 1;
    while (s < total) {
      // Arranca y termina más despacio, como la mano.
      const k = Math.min(1, 0.35 + Math.min(s, total - s) / 14);
      s = Math.min(s + speed * k, total);
      while (i < len.length - 1 && len[i] < s) i++;
      const t = (s - len[i - 1]) / Math.max(len[i] - len[i - 1], 1e-6);
      const a = pts[i - 1], b = pts[i];
      const px = a[0] + (b[0] - a[0]) * t + wobble * Math.sin(s * 0.11 + phase);
      const py = a[1] + (b[1] - a[1]) * t + wobble * Math.sin(s * 0.083 + phase * 2);
      this.brush.drag(px, py);
      [this.x, this.y] = this.toClient(px, py);
      this.place();
      yield;
    }
    this.brush.release();
    yield;
  }

  /** Toque: apoya la herramienta `frames` frames (con el gotero, cae una gota). */
  *dab(p: Pt, frames = 3): Script {
    yield* this.toSheet(p);
    this.brush.press(p[0] * this.brush.width, (1 - p[1]) * this.brush.height);
    yield* this.wait(frames);
    this.brush.release();
    yield;
  }

  private *toSheet([u, v]: Pt): Script {
    const [x, y] = this.toClient(u * this.brush.width, (1 - v) * this.brush.height);
    yield* this.travel(x, y);
  }

  private toClient(tx: number, ty: number): Pt {
    const c = this.canvas.getBoundingClientRect();
    return [c.left + (tx / this.brush.width) * c.width, c.top + (1 - ty / this.brush.height) * c.height];
  }

  // ---------- Cursor ----------

  private *goTo(el: Element): Script {
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); // en pantallas estrechas las barras se deslizan
    const r = el.getBoundingClientRect();
    yield* this.travel(r.left + r.width * (0.5 + 0.1 * (this.rand() - 0.5)), r.top + r.height * 0.55);
    this.hover(el);
    yield* this.wait(9);
  }

  /** Mueve el cursor en una curva suave; los trayectos largos tardan más. */
  private *travel(x1: number, y1: number): Script {
    const x0 = this.x, y0 = this.y, d = Math.hypot(x1 - x0, y1 - y0);
    if (d < 1) return;
    const n = Math.round(6 + 2.1 * Math.sqrt(d));
    const bow = Math.min(d * 0.08, 36) * (this.rand() < 0.5 ? -1 : 1);
    for (let i = 1; i <= n; i++) {
      const t = ease(i / n), b = Math.sin(Math.PI * t) * bow;
      this.x = x0 + (x1 - x0) * t - ((y1 - y0) / d) * b;
      this.y = y0 + (y1 - y0) * t + ((x1 - x0) / d) * b;
      if (i === 3) this.hover(null);
      this.place();
      yield;
    }
  }

  private hover(el: Element | null): void {
    this.hovered?.classList.remove('ghost-hover');
    this.hovered = el;
    el?.classList.add('ghost-hover');
  }

  /** Onda del clic y aviso de «pointerdown» (con él se cierran las tarjetas abiertas, como al tocar fuera). */
  private press(el: Element): void {
    el.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    const r = document.createElement('i');
    r.className = 'ghost-ripple';
    r.style.left = `${this.x}px`;
    r.style.top = `${this.y}px`;
    r.addEventListener('animationend', () => r.remove());
    document.body.appendChild(r);
  }

  /** Dibuja el cursor: la herramienta sobre la hoja, una flecha fuera de ella. */
  private place(): void {
    const c = this.canvas.getBoundingClientRect();
    const over = !document.querySelector('.pop:not([hidden])') &&
      this.x >= c.left && this.x <= c.right && this.y >= c.top && this.y <= c.bottom;
    const css = over ? /url\("([^"]+)"\) (\d+) (\d+)/.exec(this.canvas.style.cursor) : null;
    const src = css ? css[1] : ARROW_URL;
    if (src !== this.src) this.cursor.src = this.src = src;
    this.cursor.style.transform = `translate(${this.x - (css ? Number(css[2]) : 4)}px, ${this.y - (css ? Number(css[3]) : 3)}px)`;
  }
}
