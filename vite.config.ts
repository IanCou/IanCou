import { defineConfig } from 'vite'

// The public metrics endpoint only allows the production origins,
// so local dev and preview reach it through this proxy.
const proxy = {
  '/__metrics': {
    target: 'https://metrics.iancoutinho.net',
    changeOrigin: true,
    rewrite: () => '/v1/overview.json',
  },
}

// https://vite.dev/config/
export default defineConfig({
  server: { proxy },
  preview: { proxy },
})
