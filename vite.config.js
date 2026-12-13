import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'
import { ntripProxyPlugin } from './vite-ntrip-proxy.js'

// https://vite.dev/config/
export default defineConfig({
  // Relative asset URLs, so the build also works under a subpath like https://<user>.github.io/<repo>/
  base: './',
  plugins: [svelte(), ntripProxyPlugin()],
  // MapLibre starts its worker as a module worker, so build workers as ES modules.
  worker: {
    format: 'es',
  },
  build: {
    // MapLibre alone is ~1.1 MB; it's loaded on demand when the map is first shown.
    chunkSizeWarningLimit: 1200,
  },
})
