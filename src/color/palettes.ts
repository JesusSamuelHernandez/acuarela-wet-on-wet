import { PALETTE, pigmentFromColor, type PigmentDef } from './pigments';

const byId = (id: string): PigmentDef => {
  const def = PALETTE.find((d) => d.id === id) ?? EXTRA.find((d) => d.id === id);
  if (!def) throw new Error(`pigmento desconocido: ${id}`);
  return def;
};

/** Pigmentos que solo aparecen en algunas paletas temáticas. */
const EXTRA: PigmentDef[] = [
  pigmentFromColor('#0b6e5a', { id: 'phthalogreen', name: 'Verde ftalo', scatter: 0.02, density: 0.1, staining: 0.95, diffusion: 0.035 }),
  pigmentFromColor('#1c4468', { id: 'prussian', name: 'Azul Prusia', scatter: 0.02, density: 0.2, staining: 0.8, diffusion: 0.025 }),
  pigmentFromColor('#2a3350', { id: 'indigo', name: 'Índigo', scatter: 0.03, density: 0.4, staining: 0.7, diffusion: 0.022 }),
  pigmentFromColor('#5a4632', { id: 'sepia', name: 'Sepia', scatter: 0.06, density: 0.6, staining: 0.5, diffusion: 0.02 }),
  pigmentFromColor('#e7a6b4', { id: 'rosepale', name: 'Rosa pálido', scatter: 0.04, density: 0.2, staining: 0.6, diffusion: 0.03 }),
  pigmentFromColor('#9fb7d9', { id: 'bluegrey', name: 'Azul niebla', scatter: 0.08, density: 0.5, staining: 0.3, diffusion: 0.02 }),
  pigmentFromColor('#c9b98c', { id: 'sand', name: 'Arena', scatter: 0.12, density: 0.6, staining: 0.2, diffusion: 0.02 }),
  // Monocromo: el mismo pigmento en tres fuerzas (más diluido = color de masa más claro).
  pigmentFromColor('#8a7560', { id: 'sepia2', name: 'Sepia media', scatter: 0.06, density: 0.6, staining: 0.5, diffusion: 0.02 }),
  pigmentFromColor('#bcae9c', { id: 'sepia3', name: 'Sepia clara', scatter: 0.06, density: 0.6, staining: 0.5, diffusion: 0.02 }),
  pigmentFromColor('#56607e', { id: 'indigo2', name: 'Índigo medio', scatter: 0.03, density: 0.4, staining: 0.7, diffusion: 0.022 }),
  pigmentFromColor('#98a0b8', { id: 'indigo3', name: 'Índigo claro', scatter: 0.03, density: 0.4, staining: 0.7, diffusion: 0.022 }),
];

export interface PaletteSet {
  id: string;
  name: string;
  /** Para qué sirve (se muestra como ayuda). */
  hint: string;
  colors: PigmentDef[];
}

/**
 * Paletas propuestas: combinaciones que armonizan. Un mismo pigmento es el mismo objeto en todas, así
 * que cambiar de paleta no ocupa un godete nuevo si el color ya estaba cargado.
 */
export const PALETTE_SETS: PaletteSet[] = [
  { id: 'clasica', name: 'Clásica', hint: 'Primarios cálidos y fríos, tierras y neutros', colors: PALETTE },
  {
    id: 'paisaje', name: 'Paisaje', hint: 'Cielos, vegetación y tierra',
    colors: ['hansa', 'ochre', 'sapgreen', 'phthalogreen', 'sienna', 'umber', 'cerulean', 'ultramarine', 'payne'].map(byId),
  },
  {
    id: 'marina', name: 'Marina', hint: 'Mar, cielo y arena',
    colors: ['cerulean', 'phthalo', 'ultramarine', 'phthalogreen', 'prussian', 'indigo', 'bluegrey', 'sand', 'ochre', 'payne'].map(byId),
  },
  {
    id: 'otono', name: 'Otoño', hint: 'Ocres, rojos y tierras cálidas',
    colors: ['gamboge', 'ochre', 'sienna', 'pyrrol', 'umber', 'sapgreen', 'dioxazine', 'sepia'].map(byId),
  },
  {
    id: 'flores', name: 'Flores', hint: 'Pétalos y hojas',
    colors: ['quinacridone', 'rosepale', 'pyrrol', 'dioxazine', 'hansa', 'gamboge', 'sapgreen', 'phthalogreen'].map(byId),
  },
  {
    id: 'triada', name: 'Tríada primaria', hint: 'Amarillo, rojo y azul limpios: para practicar mezclas',
    colors: ['hansa', 'quinacridone', 'phthalo'].map(byId),
  },
  {
    id: 'mono-sepia', name: 'Monocromo sepia', hint: 'Estudios de valor con un solo pigmento',
    colors: ['sepia', 'sepia2', 'sepia3'].map(byId),
  },
  {
    id: 'mono-indigo', name: 'Monocromo índigo', hint: 'Estudios de valor con un solo pigmento',
    colors: ['indigo', 'indigo2', 'indigo3'].map(byId),
  },
];
