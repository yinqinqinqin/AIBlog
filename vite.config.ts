import { randomUUID } from 'node:crypto'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tsconfigPaths from "vite-tsconfig-paths";
import { createElevenLabsHandler } from './scripts/elevenlabs-local.mjs'

const elevenLabsLocal = () => ({
  name: 'elevenlabs-local',
  configureServer(server: import('vite').ViteDevServer) { server.middlewares.use(createElevenLabsHandler()) },
  configurePreviewServer(server: import('vite').PreviewServer) { server.middlewares.use(createElevenLabsHandler()) },
})

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    proxy: {
      '^/api/voice/tts$': {
        target: 'https://openspeech.bytedance.com',
        changeOrigin: true,
        proxyTimeout: 120_000,
        rewrite: () => '/api/v3/plan/tts/unidirectional',
        bypass(req) {
          const origin = req.headers.origin
          const key = req.headers['x-api-key']
          if (req.method !== 'POST' || !origin ||
            !/^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):(5173|4173)$/.test(origin) ||
            origin !== 'http://' + req.headers.host || typeof key !== 'string' || !/^\S{1,256}$/u.test(key) ||
            req.headers['content-type']?.split(';')[0] !== 'application/json' || Number(req.headers['content-length'] || 0) > 65536) return false
        },
        configure(proxy) {
          proxy.on('proxyReq', upstream => {
            for (const name of ['cookie','origin','referer','authorization','x-target-url','x-api-app-id','x-api-access-key']) upstream.removeHeader(name)
            upstream.setHeader('X-Api-Resource-Id', 'seed-tts-2.0')
            upstream.setHeader('X-Api-Request-Id', randomUUID())
          })
          proxy.on('proxyRes', response => { response.headers['cache-control']='no-store' })
        },
      },
      '^/api/proxy$': {
        target: 'https://ark.cn-beijing.volces.com',
        changeOrigin: true,
        rewrite: () => '/api/plan/v3/images/generations',
        bypass(req) {
          const origin = req.headers.origin
          if (req.method !== 'POST' || !origin ||
              !/^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):(5173|4173)$/.test(origin) ||
              origin !== 'http://' + req.headers.host ||
              req.headers['x-target-url'] !== 'https://ark.cn-beijing.volces.com/api/plan/v3/images/generations' ||
              !req.headers.authorization?.startsWith('Bearer ') ||
              !req.headers['content-type']?.startsWith('application/json')) {
            return false
          }
        },
        configure(proxy) {
          proxy.on('proxyReq', upstream => {
            for (const name of ['cookie', 'origin', 'referer', 'x-target-url']) upstream.removeHeader(name)
          })
        },
      },
    },
  },
  build: {
    sourcemap: 'hidden',
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
  plugins: [
    elevenLabsLocal(),
    react({
      babel: {
        plugins: mode === 'development' ? ['react-dev-locator'] : [],
      },
    }),
    tsconfigPaths()
  ],
}))
