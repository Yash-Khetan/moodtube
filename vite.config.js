import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { handler } from './server/engine.js'

// Runs the engine inside Vite's own server, so the API keys never reach the browser.
const mount = (server) => {
  process.loadEnvFile('.env')
  server.middlewares.use('/api/picks', handler)
}

export default defineConfig({
  // .cache.json holds moods people typed, so keep it as private as .env.
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '.cache.json'] } },
  plugins: [react(), { name: 'picks-api', configureServer: mount }],
})
