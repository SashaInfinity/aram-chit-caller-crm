import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ command, mode }) => ({
  base: './',
  plugins: [
    react(),
    // The strict CSP ships in every build. The dev server needs inline scripts for hot reload, so it is dropped there.
    { name: 'dev-csp', transformIndexHtml: (html: string) => (command === 'serve' ? html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '') : html) },
  ],
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:8787' } },
  // `--mode server` builds the self-hosted client; every other build is the browser-only demo.
  define: { 'import.meta.env.VITE_BACKEND': JSON.stringify(mode === 'server' ? 'server' : 'local') },
  build: { target: 'es2023', chunkSizeWarningLimit: 700, outDir: mode === 'server' ? 'dist-server' : 'dist' },
  test: { include: ['tests/unit/**/*.test.ts'] },
}))
