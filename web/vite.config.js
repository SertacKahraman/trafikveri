import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Offline sunum: her şey (font, veri, GeoJSON, görseller) build'e gömülür; CDN yok.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    chunkSizeWarningLimit: 4000,
  },
})
