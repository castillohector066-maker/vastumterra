import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteStaticCopy } from 'vite-plugin-static-copy'

export default defineConfig({
  // En GitHub Pages la app vive en /<repositorio>/; el flujo de despliegue define VITE_BASE
  base: process.env.VITE_BASE ?? '/',
  plugins: [
    react(),
    viteStaticCopy({
      targets: [
        {
          src: 'node_modules/onnxruntime-web/dist/ort-wasm*.wasm',
          dest: '.',
        },
      ],
    }),
  ],
  server: {
    headers: {
      'Cross-Origin-Resource-Policy': 'cross-origin',
    },
  },
  optimizeDeps: {
    exclude: ['onnxruntime-web', 'onnxruntime-web/wasm'],
  },
})
