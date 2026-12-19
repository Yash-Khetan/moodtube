// The backend, for Render: npm start. In development Vite runs the same handler (see vite.config.js).
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { handler } from './engine.js'

try {
  process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)))
} catch {
  // Render sets these as real environment variables instead.
}
for (const key of ['GEMINI_API_KEY', 'YOUTUBE_API_KEY', 'ALLOWED_ORIGIN'])
  if (!process.env[key]) throw new Error(`${key} is not set`)

const origin = process.env.ALLOWED_ORIGIN.replace(/\/+$/, '') // the Vercel site, e.g. https://moodtube.vercel.app
const port = process.env.PORT || 3000

createServer((req, res) => {
  res.setHeader('access-control-allow-origin', origin)
  const path = req.url.split('?')[0]
  if (path === '/health') return res.end('ok')
  if (path !== '/api/picks') return res.writeHead(404).end('Not found')
  if (req.method === 'OPTIONS')
    return res.writeHead(204, {
      'access-control-allow-methods': 'POST',
      'access-control-allow-headers': 'content-type',
      'access-control-max-age': '86400',
    }).end()
  return handler(req, res)
}).listen(port, () => console.log(`MoodTube API on port ${port}, for ${origin}`))
