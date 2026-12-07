import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173 },
  build: {
    rollupOptions: {
      input: {
        pagina: resolve('index.html'),
        login: resolve('login.html'),
        onboarding: resolve('onboarding.html'),
        aviso: resolve('aviso-de-privacidad.html'),
        app: resolve('app.html'),
      },
    },
  },
})
