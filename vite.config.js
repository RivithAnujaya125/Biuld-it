import path from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  Object.assign(process.env, env)

  return {
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
      fs: {
        deny: [
          '.env',
          '.env.*',
          '*.{crt,pem}',
          '**/.git/**',
          'server.js',
          'package.json',
          'package-lock.json',
          'bun.lock',
          'bun.lockb',
          'firestore.rules',
          'api/**',
        ],
      },
    },
    preview: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
    },
    plugins: [
      react(),
      {
        name: 'api-serverless-routes',
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            const rawPath = (req.url || '/').split('?')[0]
            if (
              /^\/(\.env|\.git(\/|$)|server\.js$|package\.json$|package-lock\.json$|bun\.lockb?$|firestore\.rules$|api\/_)/.test(
                rawPath
              )
            ) {
              res.statusCode = 403
              res.setHeader('Content-Type', 'text/plain; charset=utf-8')
              res.end('Forbidden')
              return
            }
            if (
              rawPath.startsWith('/api/verify') ||
              rawPath.startsWith('/api/generate') ||
              rawPath.startsWith('/api/milestone')
            ) {
              try {
                const route = rawPath.startsWith('/api/generate')
                  ? '/api/generate.js'
                  : rawPath.startsWith('/api/milestone')
                    ? '/api/milestone.js'
                    : '/api/verify.js'
                const { default: handler } = await server.ssrLoadModule(route)
                return await handler(req, res)
              } catch (err) {
                console.error('API Error in dev server:', err)
                res.statusCode = 500
                res.setHeader('Content-Type', 'application/json')
                res.end(JSON.stringify({ error: err.message }))
                return
              }
            }
            next()
          })
        },
      },
    ],
    resolve: {
      // shadcn-style `@/` imports (e.g. `@/components/ui/button`)
      alias: {
        '@': path.resolve(process.cwd(), './src'),
      },
    },
    build: {
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom'],
            'vendor-firebase': ['firebase/app', 'firebase/auth', 'firebase/firestore'],
            'vendor-animations': ['gsap', 'animejs', 'motion'],
            'vendor-radix': [
              '@radix-ui/react-avatar',
              '@radix-ui/react-checkbox',
              '@radix-ui/react-label',
              '@radix-ui/react-progress',
              '@radix-ui/react-separator',
              '@radix-ui/react-slot',
              '@radix-ui/react-tabs',
            ],
          },
        },
      },
    },
  }
})
