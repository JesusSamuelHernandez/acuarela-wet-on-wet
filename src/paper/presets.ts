export type PaperKind = 'hot' | 'cold' | 'rough';

export interface PaperPreset {
  label: string;
  /** Celdas de textura a lo largo del lado corto del lienzo. Más alto = grano más fino. */
  scale: number;
  /** Mezcla ruido fBm (0) ↔ ruido celular tipo fibra/hueco (1). */
  cellular: number;
  /** Peso del grano fino superpuesto. */
  fine: number;
  /** Contraste de la altura h alrededor de 0.5. */
  contrast: number;
  /** Intensidad del relieve en el render (luz rasante). */
  relief: number;
}

export const PAPER_PRESETS: Record<PaperKind, PaperPreset> = {
  // Liso: bordes muy fluidos, grano casi imperceptible.
  hot: { label: 'Hot-press', scale: 100, cellular: 0.15, fine: 0.35, contrast: 0.9, relief: 0.35 },
  // Textura media equilibrada.
  cold: { label: 'Cold-press', scale: 42, cellular: 0.45, fine: 0.25, contrast: 1.5, relief: 1.0 },
  // Granulación intensa, bordes dentados.
  rough: { label: 'Rough', scale: 24, cellular: 0.7, fine: 0.2, contrast: 2.1, relief: 1.8 },
};
