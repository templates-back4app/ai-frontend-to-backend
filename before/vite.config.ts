import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Relative asset paths + hash routing: the built site works from any folder on any static host.
  base: './',
  plugins: [react()],
  test: {
    environment: 'jsdom',
  },
})
