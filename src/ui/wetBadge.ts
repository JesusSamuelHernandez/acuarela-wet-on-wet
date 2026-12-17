import type { Wetness } from '../sim/wetness';

/**
 * Indicador de humedad de la hoja: una gota de vidrio que se llena según la parte mojada de la hoja, el
 * estado (mojada / húmeda / zonas mojadas / seca) y cuánta agua tiene: 100% = una pasada de «Mojar la
 * hoja», 200% = dos, etc. La gota se oscurece al acumular agua.
 */
export class WetBadge {
  private readonly el: HTMLElement;
  private readonly level: SVGRectElement;
  private readonly title: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly amount: HTMLElement;
  private lastPct = -1;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'wet-badge';
    this.el.title = 'Humedad de la hoja (W muestra el agua en falso color)';
    this.el.innerHTML = `<svg viewBox="0 0 32 40" aria-hidden="true">
  <defs>
    <linearGradient id="wbFill" x1="0" y1="0" x2="1" y2="1">
      <stop class="wb-s0" offset="0" stop-color="#7ee8fa"/><stop class="wb-s1" offset="1" stop-color="#2f6bff"/>
    </linearGradient>
    <clipPath id="wbDrop"><path d="M16 2 C16 2 29 17 29 25 A13 13 0 0 1 3 25 C3 17 16 2 16 2Z"/></clipPath>
  </defs>
  <path d="M16 2 C16 2 29 17 29 25 A13 13 0 0 1 3 25 C3 17 16 2 16 2Z" fill="rgba(255,255,255,0.55)"/>
  <g clip-path="url(#wbDrop)"><rect class="wb-level" x="0" y="40" width="32" height="40" fill="url(#wbFill)"/></g>
  <path d="M16 2 C16 2 29 17 29 25 A13 13 0 0 1 3 25 C3 17 16 2 16 2Z" fill="none" stroke="#fff" stroke-opacity="0.9" stroke-width="1.2"/>
  <path d="M9 26 a7 7 0 0 0 4 6" fill="none" stroke="#fff" stroke-opacity="0.8" stroke-width="1.6" stroke-linecap="round"/>
</svg><div class="wb-text"><b></b><span></span></div><div class="wb-amount" title="Agua en la hoja: 100% = una pasada de Mojar la hoja"></div>`;
    parent.appendChild(this.el);
    this.level = this.el.querySelector('.wb-level') as SVGRectElement;
    this.title = this.el.querySelector('b') as HTMLElement;
    this.detail = this.el.querySelector('span') as HTMLElement;
    this.amount = this.el.querySelector('.wb-amount') as HTMLElement;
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
    this.detail.textContent = wet < 0.01 ? 'el pigmento ya no se mueve' : `cubre ${Math.round(wet * 100)}% de la hoja`;
    this.el.dataset.state = wet < 0.01 ? 'dry' : w.shine > 0.5 ? 'wet' : 'damp';
    // Agua acumulada, en pasos de 10% (por encima de 100%, a la centena más cercana si está cerca: así
    // dos pasadas se leen «200%» aunque una parte ya haya empapado el papel).
    let pct = Math.round(w.amount * 10) * 10;
    if (pct >= 100 && Math.abs(pct - Math.round(pct / 100) * 100) <= 10) pct = Math.round(pct / 100) * 100;
    if (wet < 0.01) pct = 0;
    else pct = Math.max(pct, 10);
    if (pct !== this.lastPct) {
      // Al subir el agua (otra pasada de Mojar) el número late un instante para que se note.
      if (pct > this.lastPct && this.lastPct >= 0) {
        this.amount.classList.remove('pulse');
        void this.amount.offsetWidth;
        this.amount.classList.add('pulse');
      }
      this.lastPct = pct;
      this.amount.textContent = pct > 0 ? `${pct}%` : '';
      const k = Math.min(Math.max(w.amount, 1), 4);
      // Más agua, gota más honda: el degradado se oscurece.
      const t = (k - 1) / 3;
      (this.el.querySelector('.wb-s0') as SVGStopElement).setAttribute('stop-color', mix('#7ee8fa', '#3fa9f5', t));
      (this.el.querySelector('.wb-s1') as SVGStopElement).setAttribute('stop-color', mix('#2f6bff', '#1a2fb8', t));
    }
  }
}

function mix(a: string, b: string, t: number): string {
  const p = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return `#${A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}
