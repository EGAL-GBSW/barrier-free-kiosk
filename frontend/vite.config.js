import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '^/kiosk-tts$': {
        target: 'http://127.0.0.1:7788',
        rewrite: () => '/v1/tts',
      },
    },
  },
})
