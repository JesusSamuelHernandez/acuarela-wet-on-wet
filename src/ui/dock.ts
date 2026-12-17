/**
 * Barra de iconos de vidrio: cada icono es una herramienta, una acción o un grupo de opciones que se
 * despliega en una tarjeta junto al icono. Solo hay una tarjeta abierta a la vez; se cierra al volver a
 * pulsar el icono, con Escape o al tocar fuera (incluida la hoja).
 */

export interface DockItemOptions {
  label: string;
  /** Tecla de atajo que se muestra en la etiqueta. */
  key?: string;
  icon: string;
  onClick?: () => void;
  /** Título de la tarjeta de opciones; sin él, el icono no despliega nada. */
  popover?: string;
}

export interface DockItem {
  button: HTMLButtonElement;
  /** Cuerpo de la tarjeta (null si no tiene). */
  body: HTMLElement | null;
  setIcon(svg: string): void;
  setActive(on: boolean): void;
}

export class Dock {
  private open: { button: HTMLButtonElement; pop: HTMLElement } | null = null;

  constructor(private readonly root: HTMLElement) {
    root.classList.add('dock');
    document.addEventListener('pointerdown', (e) => {
      if (!this.open) return;
      const t = e.target as Node;
      if (this.open.pop.contains(t) || this.open.button.contains(t)) return;
      this.close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.close();
    });
    window.addEventListener('resize', () => this.place());
    root.addEventListener('scroll', () => this.place());
  }

  separator(): void {
    const s = document.createElement('div');
    s.className = 'dock-sep';
    this.root.appendChild(s);
  }

  item(o: DockItemOptions): DockItem {
    const b = document.createElement('button');
    b.className = 'dock-btn';
    b.innerHTML = o.icon;
    b.setAttribute('aria-label', o.label);
    b.dataset.label = o.key ? `${o.label} · ${o.key}` : o.label;
    this.root.appendChild(b);

    let pop: HTMLElement | null = null;
    let body: HTMLElement | null = null;
    if (o.popover) {
      pop = document.createElement('div');
      pop.className = 'pop';
      pop.hidden = true;
      const h = document.createElement('h2');
      h.textContent = o.popover;
      body = document.createElement('div');
      body.className = 'pop-body';
      pop.append(h, body);
      document.body.appendChild(pop);
    }
    b.addEventListener('click', () => {
      const wasOpen = this.open?.button === b;
      o.onClick?.();
      if (!pop) {
        this.close();
        return;
      }
      if (wasOpen) this.close();
      else this.show(b, pop);
    });
    return {
      button: b,
      body,
      setIcon: (svg) => { b.innerHTML = svg; },
      setActive: (on) => b.classList.toggle('on', on),
    };
  }

  close(): void {
    if (!this.open) return;
    this.open.pop.hidden = true;
    this.open.button.classList.remove('open');
    this.open = null;
  }

  private show(button: HTMLButtonElement, pop: HTMLElement): void {
    this.close();
    pop.hidden = false;
    button.classList.add('open');
    this.open = { button, pop };
    this.place();
  }

  /** Coloca la tarjeta a la derecha del icono (o encima, si la barra está abajo), sin salirse. */
  private place(): void {
    if (!this.open) return;
    const { button, pop } = this.open;
    const r = button.getBoundingClientRect();
    const bar = this.root.getBoundingClientRect();
    const horizontal = bar.width > bar.height;
    const pw = pop.offsetWidth, ph = pop.offsetHeight;
    let x: number, y: number;
    if (horizontal) {
      x = Math.min(Math.max(8, r.left + r.width / 2 - pw / 2), window.innerWidth - pw - 8);
      y = bar.top - ph - 10;
    } else {
      x = bar.right + 12;
      y = Math.min(Math.max(8, r.top + r.height / 2 - ph / 2), window.innerHeight - ph - 8);
    }
    pop.style.left = `${Math.round(x)}px`;
    pop.style.top = `${Math.round(y)}px`;
  }
}
