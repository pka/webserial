import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'
import { ntripProxyPlugin } from './vite-ntrip-proxy.js'

// https://vite.dev/config/
export default defineConfig({
  // Relative asset URLs, so the build also works under a subpath like https://<user>.github.io/<repo>/
  base: './',
  plugins: [svelte(), ntripProxyPlugin()],
})
