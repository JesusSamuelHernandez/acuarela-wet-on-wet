# Tech Context

- **Stack:** TypeScript + Vite, WebGL2 con GLSL. App 100 % estática, sin backend.
- **Texturas de estado:** `paper [h,c]` (estática), `fluid [w,u,v,s]`, `pigmentG [g1,g2,g3]`, `pigmentD [d1,d2,d3]`. Formato `RGBA16F` por defecto, `RGBA32F` si está disponible.
- **Almacenamiento:** IndexedDB para ajustes. Exportación PNG.
- **Pruebas:** Vitest para lógica pura (color, parámetros); capturas de escenas de referencia para la simulación.
- **Despliegue previsto:** GitHub Pages o Cloudflare Pages.
- **Entorno:** Windows 11, Node 22, npm 10. No es repositorio git todavía.
- **Estructura `src/`:** gl, paper, sim, color, render, tools, ui, perf.
