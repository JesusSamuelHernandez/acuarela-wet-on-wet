import { defineConfig } from 'vite';

// Ruta base relativa: la web funciona igual en local, en GitHub Pages (usuario.github.io/<repo>/)
// o en cualquier subcarpeta, sin depender del nombre del repositorio.
export default defineConfig({
  base: './',
});
