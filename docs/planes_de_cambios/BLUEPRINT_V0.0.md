# Blueprint v0.0: Acuarela Wet-on-Wet (simulador web en GPU)

> Generado con concilio · 2026-12-11 · Estado: borrador v0.0

## 1. Visión del Proyecto y Valor Principal
- **Descripción General:** Aplicación web de pintura que simula físicamente la acuarela con la técnica mojado sobre mojado. Agua, pigmento y papel se simulan en GPU (WebGL2) con el modelo de Curtis et al. y mezcla de color con Kubelka-Munk espectral. La especificación base está en `legacy/especificaci_n_t_cnica_motor_de_acuarela_wet_on_wet.md`.
- **Usuario Objetivo y Problema Central:** Artistas y curiosos en escritorio moderno que quieren sentir el comportamiento real de la acuarela (blooms, vetas, granulación, bordes duros) sin materiales ni instalar nada. Las apps existentes aproximan la acuarela con blur y texturas, y no con física.
- **Diferenciador Clave:** Física real y gratuita en el navegador, con papel cold-press visible, tiempo de secado controlable y pigmentos con personalidad propia (pesado/granulante, ligero/tintante).

## 2. Matriz de Viabilidad
| Dominio | Conclusiones Clave / Decisiones |
| :--- | :--- |
| **Fortalezas (Pros)** | • Núcleo físico bien documentado en la spec.<br>• Nicho poco cubierto en la web.<br>• Pieza de portafolio muy vistosa y compartible. |
| **Riesgos y Mitigación (Contras)** | • Alcance de la spec demasiado grande → MVP recortado al núcleo húmedo.<br>• Rendimiento (1024², varios sub-pasos) → simulación a 512² por defecto, calidad adaptativa, tope de 3 pigmentos.<br>• Compatibilidad de texturas float → `RGBA16F` por defecto, verificar extensiones al arrancar y mostrar aviso si faltan.<br>• Coste de K-M espectral → K y S son constantes por pigmento (uniforms/LUT); la simulación solo mueve concentraciones escalares y el color se resuelve solo en el shader de render.<br>• Física correcta pero fea → bucle de ajuste visual contra escenas de referencia.<br>• Imágenes de referencia parcialmente generadas por IA → se usan como meta estética, no como calco. |
| **Estándar de Industria** | • Curtis et al. 1997 como base; advección semi-Lagrangiana (MacCormack/BFECC opcional) y vorticity confinement.<br>• Esqueleto de bucle ping-pong inspirado en proyectos open source de fluidos WebGL (licencia MIT, a verificar).<br>• Conversión espectro→RGB con funciones CIE y XYZ→sRGB. |
| **Propuesta Creativa / UX** | • Control de tiempo de evaporación (pausa/reanudación).<br>• Brillo de humedad opcional (se omite al exportar).<br>• Paleta de pigmentos con nombres reales.<br>• Entrada sensible a velocidad y presión.<br>• Modo demo con gotas precolocadas.<br>• Relieve del papel visible con luz rasante. |

## 3. Stack Tecnológico Recomendado
- **Frontend / UI:** TypeScript + Vite, WebGL2 con shaders GLSL. Paneles HTML/CSS sencillos, sin framework pesado (Preact solo si hiciera falta).
- **Backend / API:** N/A. Aplicación 100 % estática.
- **Base de Datos / Almacenamiento:** IndexedDB para ajustes (y proyectos en una fase posterior). Exportación PNG.
- **Herramientas e Infraestructura:** Despliegue estático (GitHub Pages o Cloudflare Pages). Pruebas con Vitest para lógica pura (color, parámetros) y capturas de escenas de referencia para la simulación.
- **Justificación breve:** WebGL2 está exigido por la spec y es compatible con navegadores de escritorio actuales. Sin backend se reduce el alcance y el coste de publicar. Decisión fijada por el usuario.

## 4. Arquitectura Inicial y Flujo de Datos
- **Módulos Principales:**
  1. `src/gl/`: contexto WebGL2, verificación de extensiones, utilidades de programas, framebuffers y ping-pong.
  2. `src/paper/`: generación procedural del papel (fBm + ruido celular) en `[h, c]` para Hot-press, Cold-press y Rough.
  3. `src/sim/`: shaders de agua poco profunda (`w, u, v, s`), umbral de mojado, evaporación no uniforme, vorticity confinement, advección-difusión de pigmento, deposición y granulación.
  4. `src/color/`: datos de pigmentos (K/S por banda, densidad, poder de tinción), Kubelka-Munk espectral (6-8 bandas) y conversión a sRGB.
  5. `src/render/`: composición final (papel con relieve, capa seca, capa húmeda, brillo de humedad opcional) y exportación.
  6. `src/tools/`: pincel redondo fino, gotero y salpicadura.
  7. `src/ui/`: controles de agua, pigmento, evaporación, papel, paleta, limpiar lienzo y exportar.
  8. `src/perf/`: medición de frame y calidad adaptativa.
- **Flujo de datos:**
  1. Entrada de puntero → herramienta → inyección de agua y pigmento en texturas de estado.
  2. N sub-pasos de simulación: presión y velocidad → advección de agua → evaporación → transporte de pigmento → deposición.
  3. Render: capa seca `d` sobre el papel, capa húmeda `g/w` encima, ambas con K-M.
  4. Salida a pantalla, o a PNG sin brillo de humedad.
- **Modelo de datos base:**
  - Texturas: `paper [h, c]` (estática), `fluid [w, u, v, s]`, `pigmentG [g1, g2, g3, ·]`, `pigmentD [d1, d2, d3, ·]`.
  - Pigmento: `{ id, nombre, K[8], S[8], densidad, tinción, difusión }`.
  - Parámetros: carga de agua, concentración, velocidad de evaporación, tipo de papel.
- **Integraciones y APIs Externas:** Ninguna.

## 5. Decisiones Fijadas en la Mesa
- Alcance MVP: **núcleo húmedo**. Papel procedural, agua, 2-3 pigmentos con advección, deposición y granulación.
- Herramientas MVP: pincel fino/redondo, gotero y salpicadura. Sin esponja ni secador.
- Público: escritorio moderno, calidad adaptativa 512²↔1024².
- Color: Kubelka-Munk **espectral 6-8 bandas desde el inicio**, con datos de pigmento aproximados a ojo y ajustados visualmente.
- Stack: web estática, WebGL2 + TypeScript + Vite.
- Utilidades: solo exportar PNG. Sin deshacer.
- Criterio de éxito: escenas A, B y C (ver Tarea 8), a 30+ FPS en un portátil medio. La imagen 1 es meta futura.
- Chorreados verticales: backlog.

## 6. Plan de Ejecución para Claude Code (Alcance MVP)
- [ ] **Tarea 1: Setup del repositorio**
  - Crear proyecto Vite + TypeScript con la estructura `src/` de la sección 4. Copiar las imágenes de `legacy/ejmeplos/` a `docs/referencias/` y renombrarlas `ref-1-bosque.jpg`, `ref-2-abstracto.jpg`, `ref-3-gradiente.jpg` y `ref-4-marmol.jpg`.
  - Verificación: `npm run dev` abre una página con un canvas y `npm run build` termina sin errores.
- [ ] **Tarea 2: Infraestructura WebGL2**
  - Contexto WebGL2, comprobación de `EXT_color_buffer_float` / half-float, utilidades de shaders y framebuffers ping-pong `RGBA16F`. Mensaje claro si el navegador no es compatible.
  - Verificación: un shader de prueba que alterna dos texturas y muestra el resultado en pantalla; el aviso aparece al forzar la ausencia de la extensión.
- [ ] **Tarea 3: Papel procedural**
  - Generar `[h, c]` con fBm + ruido celular y tres presets (Hot-press, Cold-press, Rough). Render del relieve con luz rasante.
  - Verificación: se ve un papel texturizado; cambiar de preset cambia el grano visiblemente. Comparar a ojo con `ref-3-gradiente.jpg`.
- [ ] **Tarea 4: Agua poco profunda**
  - Pasos de gradiente de presión con topografía, fricción dependiente de `w`, evaporación no uniforme (mayor en el perímetro), umbral de mojado según `h`, condiciones de frontera de Neumann, clamping de velocidad y 4 sub-pasos. Herramienta mínima de pincel de agua.
  - Verificación: una mancha de agua se expande con borde irregular que sigue el grano, se seca desde el borde y no explota con clics rápidos. Mostrar el brillo de humedad como visualización de `w`.
- [ ] **Tarea 5: Pigmento y transporte**
  - Un pigmento: advección semi-Lagrangiana, difusión dependiente de `w`, deposición a `d` al evaporarse, granulación en valles (`1 - h`) según densidad, y oscurecimiento en el borde del lavado. Después, vorticity confinement.
  - Verificación: una gota en agua profunda produce filamentos que no se difuminan; un lavado seco muestra borde oscuro y granulación. Ajustar hasta que se aproxime a la escena A.
- [ ] **Tarea 5b: Correcciones tras revisar el avance** (añadida el 2026-12-11 a petición del usuario; va antes de la Tarea 6, en este orden)
  1. **Canales cuadrados:** el agua y el pigmento avanzan en escalones de 1 texel alineados con la rejilla. Separar el relieve visual del físico (la física solo ve un relieve limitado en banda, sin detalle de escala texel) y hacer isótropo el avance del frente.
     - Verificación: métricas de borde frente al estado actual (fracción de "dedos" de 1 texel, alineación de las normales del borde con los ejes) y capturas sin escalones.
  2. **Secado más lento y controlable + rugosidad controlable:** control de tiempo de secado (más botón "secar ya") y controles de rugosidad y tamaño de grano del papel.
  3. **"Mojar y tocar"** (técnica del video `legacy/ejmeplos/WhatsApp Video ...mp4`): el pincel carga agua y pigmento por separado; tocar zona mojada suelta pigmento sin apenas agua y este se abre como pluma dentro del agua, contenido por su borde.
  4. **Hoja de tamaño fijo** (p. ej. 3:4 vertical) centrada sobre fondo minimalista, con panel de herramientas aparte; la resolución de la física deja de depender de la ventana.
- [ ] **Tarea 6: Color Kubelka-Munk espectral**
  - Módulo `color/` con K/S por 8 bandas, mezcla ponderada por concentración, composición capa seca + capa húmeda sobre el papel y conversión a sRGB. Definir 3 pigmentos: uno pesado granulante (tipo ultramarino), uno ligero tintante (tipo ftalo) y uno cálido (tipo siena).
  - Verificación: pruebas unitarias con Vitest (reflectancia entre 0 y 1; azul + amarillo da verde y no gris; concentración baja da tono pálido). Prueba visual de mezcla en húmedo.
- [ ] **Tarea 7: Herramientas y UI**
  - Pincel fino con ancho por velocidad/presión, gotero con impulso radial y salpicadura de micro-gotas. Controles: carga de agua, concentración, evaporación (con pausa), papel, paleta, brillo de humedad, limpiar lienzo y exportar PNG sin brillo de humedad. Modo demo con gotas precolocadas.
  - Verificación: todos los controles actúan en vivo; el PNG exportado no contiene el brillo de humedad.
- [ ] **Tarea 8: Escenas de aceptación y rendimiento**
  - Registrar las escenas como pruebas visuales repetibles: **A** lavado con degradado, borde duro oscuro, línea de reserva y papel visible (ref-3); **B** gota densa en agua profunda con filamentos y contornos oscuros (ref-4); **C** blooms de borde dentado y salpicaduras sobre fondo húmedo (ref-2). Añadir medición de FPS y calidad adaptativa 512²↔1024².
  - Verificación: las tres escenas se pueden reproducir con un botón o ruta de demo y se parecen en comportamiento a sus referencias; 30+ FPS en un portátil medio. Documentar los parámetros finales.
- [ ] **Tarea 9: Publicación**
  - Configuración de despliegue estático, README con capturas y créditos de las referencias.
  - Verificación: la URL publicada carga y se puede pintar en Chrome y en un segundo navegador.

## 7. Fuera de Alcance / Backlog
- Glazing multicapa persistente (pintar sobre capa seca como flujo de trabajo guiado) y veladuras avanzadas. Meta de la imagen 1.
- Esponja/levantado, secador y herramienta de máscara (reservas de luz).
- Chorreados verticales con lienzo inclinable y término de gravedad (ref-2).
- Deshacer/rehacer.
- Cuentas, galería, guardado en la nube y compartir enlaces (requeriría backend).
- Soporte táctil/móvil.
- Timelapse del proceso de secado.
- WebGPU como motor alternativo.
- Derivar K/S desde reflectancias publicadas de pigmentos reales.
- MacCormack/BFECC si la advección semi-Lagrangiana resulta demasiado difusa.

## 8. Supuestos Abiertos
- Los datos K/S espectrales son aproximaciones propias; la fidelidad cromática depende del ajuste visual.
- Rendimiento objetivo (30+ FPS a 512² en GPU integrada) por confirmar con pruebas reales.
- Disponibilidad de `EXT_color_buffer_float` / half-float renderable en los navegadores objetivo, a verificar en la Tarea 2.
- Las imágenes de referencia son en parte generadas por IA y no son físicamente exactas.
- Licencia y condiciones de uso de las imágenes de referencia: son solo material de estudio local, no se deben redistribuir en el repositorio público sin revisar.
