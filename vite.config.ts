import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tsconfigPaths from "vite-tsconfig-paths";

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    proxy: {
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
    react({
      babel: {
        plugins: mode === 'development' ? ['react-dev-locator'] : [],
      },
    }),
    tsconfigPaths()
  ],
}))
