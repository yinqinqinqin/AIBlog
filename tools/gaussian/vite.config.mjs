import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  root,
  base: '/ai-gaussian/',
  plugins: [{
    name: 'gaussian-third-party-notices',
    generateBundle() {
      const source = ['@sparkjsdev/spark', 'three', 'fflate'].map(name => (
        `${name}\n${readFileSync(new URL(`node_modules/${name}/LICENSE`, import.meta.url), 'utf8')}`
      )).join('\n\n')
      this.emitFile({ type: 'asset', fileName: 'third-party-notices.txt', source })
    },
  }],
  build: { outDir: '../../public/ai-gaussian', emptyOutDir: true },
})
