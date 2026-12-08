import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

/**
 * Genera `sw.js` al terminar el build con la lista exacta de ficheros a precachear,
 * así la app funciona sin conexión desde la primera visita.
 */
function serviceWorker(): Plugin {
  return {
    name: 'bookplay-sw',
    apply: 'build',
    generateBundle(_options, bundle) {
      // Solo woff2 (todos los navegadores que instalan webs lo entienden). El WASM del escáner
      // (casi 1 MB) no se precarga: el service worker lo guarda la primera vez que se usa.
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map') && !f.endsWith('.woff') && !f.endsWith('.wasm'));
      const statics = [
        './',
        'index.html',
        'manifest.webmanifest',
        'favicon.svg',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/maskable-512.png',
        'icons/apple-touch-icon.png',
      ];
      const precache = [...new Set([...statics, ...files])];
      const version = createHash('sha1').update(precache.join('|') + Date.now()).digest('hex').slice(0, 10);
      const template = readFileSync(new URL('./src/sw-template.js', import.meta.url), 'utf8');
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template.replace('__VERSION__', version).replace('__PRECACHE__', JSON.stringify(precache)),
      });
    },
  };
}

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  // Rutas relativas: funciona igual en local que en https://hersadev.github.io/BookPlay/
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [react(), serviceWorker()],
  server: { port: 5176 },
});
