# Product Context

## Decisiones de diseño fijadas
- MVP = núcleo húmedo. Fuera: esponja, secador, glazing multicapa, chorreados verticales, deshacer, cuentas/galería, móvil.
- Herramientas MVP: pincel fino/redondo (ancho por velocidad/presión), gotero (impulso radial), salpicadura.
- Controles: carga de agua, concentración, evaporación (con pausa), papel (Hot/Cold/Rough), paleta, brillo de humedad (se omite al exportar), limpiar lienzo, exportar PNG.
- Máximo 3 pigmentos activos: uno pesado granulante (tipo ultramarino), uno ligero tintante (tipo ftalo), uno cálido (tipo siena).
- Color: Kubelka-Munk espectral 6-8 bandas. K/S constantes por pigmento; la simulación solo mueve concentraciones escalares.
- Datos K/S aproximados a ojo y ajustados visualmente.

## Escenas de aceptación (referencias en docs/referencias/)
- **A** (ref-3): lavado con degradado, borde duro oscuro, línea blanca de reserva, papel cold-press visible.
- **B** (ref-4): gota densa en agua profunda con filamentos y contornos oscuros.
- **C** (ref-2): blooms de borde dentado y salpicaduras sobre fondo húmedo.
- ref-1 (bosque) es meta futura. Las imágenes son en parte generadas por IA: meta estética, no calco.

## Rendimiento
30+ FPS en portátil medio. Simulación a 512² por defecto, 4 sub-pasos, calidad adaptativa hasta 1024².
