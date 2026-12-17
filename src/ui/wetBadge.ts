import type { Wetness } from '../sim/wetness';

/**
 * Indicador de humedad de la hoja: una gota de vidrio que se llena según la parte mojada de la hoja y
 * un texto (mojada / húmeda / zonas mojadas / seca) con el porcentaje.
 */
export class WetBadge {
  private readonly el: HTMLElement;
  private readonly level: SVGRectElement;
  private readonly title: HTMLElement;
  private readonly detail: HTMLElement;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'wet-badge';
    this.el.title = 'Humedad de la hoja (W muestra el agua en falso color)';
    this.el.innerHTML = `<svg viewBox="0 0 32 40" aria-hidden="true">
  <defs>
    <linearGradient id="wbFill" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#7ee8fa"/><stop offset="1" stop-color="#2f6bff"/>
    </linearGradient>
    <clipPath id="wbDrop"><path d="M16 2 C16 2 29 17 29 25 A13 13 0 0 1 3 25 C3 17 16 2 16 2Z"/></clipPath>
  </defs>
  <path d="M16 2 C16 2 29 17 29 25 A13 13 0 0 1 3 25 C3 17 16 2 16 2Z" fill="rgba(255,255,255,0.55)"/>
  <g clip-path="url(#wbDrop)"><rect class="wb-level" x="0" y="40" width="32" height="40" fill="url(#wbFill)"/></g>
  <path d="M16 2 C16 2 29 17 29 25 A13 13 0 0 1 3 25 C3 17 16 2 16 2Z" fill="none" stroke="#fff" stroke-opacity="0.9" stroke-width="1.2"/>
  <path d="M9 26 a7 7 0 0 0 4 6" fill="none" stroke="#fff" stroke-opacity="0.8" stroke-width="1.6" stroke-linecap="round"/>
</svg><div class="wb-text"><b></b><span></span></div>`;
    parent.appendChild(this.el);
    this.level = this.el.querySelector('.wb-level') as SVGRectElement;
    this.title = this.el.querySelector('b') as HTMLElement;
    this.detail = this.el.querySelector('span') as HTMLElement;
  }

  update(w: Wetness): void {
    const wet = w.shine + w.damp;
    // La gota se llena con la parte mojada; la superficie empieza en y = 40 (vacía) y sube hasta 2.
    const y = 40 - 38 * Math.min(wet, 1);
    this.level.setAttribute('y', y.toFixed(1));
    let state: string;
    if (wet < 0.01) state = 'Hoja seca';
    else if (w.shine > 0.5) state = 'Hoja mojada';
    else if (wet > 0.5) state = 'Hoja húmeda';
    else state = 'Zonas mojadas';
    this.title.textContent = state;
    this.detail.textContent = wet < 0.01 ? 'el pigmento ya no se mueve' : `${Math.round(wet * 100)}% de la hoja con agua`;
    this.el.dataset.state = wet < 0.01 ? 'dry' : w.shine > 0.5 ? 'wet' : 'damp';
  }
}
