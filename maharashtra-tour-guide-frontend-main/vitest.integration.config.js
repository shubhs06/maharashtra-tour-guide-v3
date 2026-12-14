// Integration tests: render the real pages against a REAL running backend (never production).
//   1. start the backend locally with a throw-away database and `npm run seed`
//   2. INTEGRATION_API_URL=http://localhost:5000/api ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run test:integration
// Optional: INTEGRATION_CLOUD_NAME=<backend's CLOUDINARY_CLOUD_NAME> also checks media rendering.
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.js'],
    include: ['tests/integration/**/*.test.{js,jsx}'],
    environmentOptions: { jsdom: { url: 'http://localhost:5173' } },
    testTimeout: 20000,
    env: { VITE_API_URL: process.env.INTEGRATION_API_URL || '' },
  },
})
