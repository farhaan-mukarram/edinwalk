import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Vercel serves api/ in production; this runs the same handler under `npm run dev`.
const devApi = (): Plugin => ({
  name: 'dev-api',
  configureServer(server) {
    Object.assign(process.env, loadEnv(server.config.mode, server.config.root, 'ANTHROPIC_'))

    server.middlewares.use('/api/tour', async (req, res, next) => {
      if (req.method !== 'POST') return next()
      try {
        const chunks: Buffer[] = []
        for await (const chunk of req) chunks.push(chunk)
        const { POST } = await server.ssrLoadModule('/api/tour.ts')
        const response: Response = await POST(
          new Request('http://localhost/api/tour', { method: 'POST', body: Buffer.concat(chunks) }),
        )
        res.statusCode = response.status
        res.setHeader('Content-Type', 'application/json')
        res.end(await response.text())
      } catch (error) {
        next(error)
      }
    })
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), devApi()],
})
