/**
 * Indicador de la herramienta activa (esquina superior izquierda de la mesa): el icono de vidrio de la
 * herramienta, su nombre y con qué pinta (agua limpia, el color cargado, tinta) y el modo.
 */
export class ToolBadge {
  private readonly el: HTMLElement;
  private readonly icon: HTMLElement;
  private readonly title: HTMLElement;
  private readonly dot: HTMLElement;
  private readonly detail: HTMLElement;
  private lastIcon = '';

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'tool-badge';
    this.el.setAttribute('role', 'status');
    this.el.innerHTML = '<div class="tb-icon"></div><div class="tb-text"><b></b><span><i></i><em></em></span></div>';
    parent.appendChild(this.el);
    this.icon = this.el.querySelector('.tb-icon') as HTMLElement;
    this.title = this.el.querySelector('b') as HTMLElement;
    this.dot = this.el.querySelector('i') as HTMLElement;
    this.detail = this.el.querySelector('em') as HTMLElement;
  }

  /** `color` null = agua limpia (gota azul clara). */
  update(icon: string, name: string, detail: string, color: string | null): void {
    if (icon !== this.lastIcon) {
      this.lastIcon = icon;
      this.icon.innerHTML = icon;
      this.el.classList.remove('bump');
      void this.el.offsetWidth; // reinicia la animación al cambiar de herramienta
      this.el.classList.add('bump');
    }
    this.title.textContent = name;
    this.detail.textContent = detail;
    this.dot.classList.toggle('water', color === null);
    this.dot.style.setProperty('--c', color ?? 'transparent');
  }
}
