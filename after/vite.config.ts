import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Relative asset paths + hash routing: the built site works from any folder on any static host.
  base: './',
  plugins: [react()],
  test: {
    environment: 'jsdom',
    // Tests talk to an in-memory backend (src/test/fakeBackend.ts); these only need to be non-empty.
    env: { VITE_PARSE_APP_ID: 'test-app-id', VITE_PARSE_JS_KEY: 'test-js-key' },
  },
})
