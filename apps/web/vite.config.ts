import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig(({ mode }) => {
  // The repo-root .env holds VITE_* values shared with the API.
  const env = loadEnv(mode, path.resolve(__dirname, '../..'), 'VITE_')
  return {
    envDir: path.resolve(__dirname, '../..'),
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
    server: {
      port: 5173,
      proxy: { '/api': { target: process.env.VITE_API_PROXY_TARGET ?? env.VITE_API_PROXY_TARGET ?? 'http://localhost:3000', changeOrigin: true } },
    },
    test: { environment: 'node', include: ['src/**/*.test.ts'] },
  }
})
