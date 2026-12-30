import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import generateHandler from './api/generate.js'
import verifyHandler from './api/verify.js'
import milestoneHandler from './api/milestone.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DIST_DIR = path.resolve(__dirname, 'dist')

// Load .env into process.env for local production runs (never overrides existing env)
function loadDotEnv() {
  try {
    const envPath = path.resolve(__dirname, '.env')
    if (!fs.existsSync(envPath)) return
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/)
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eq = trimmed.indexOf('=')
      if (eq === -1) continue
      const key = trimmed.slice(0, eq).trim()
      const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '')
      if (key && !(key in process.env)) {
        process.env[key] = value
      }
    }
  } catch (err) {
    console.warn('Could not load .env:', err.message)
  }
}

loadDotEnv()

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

function applySecurityHeaders(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('X-DNS-Prefetch-Control', 'off')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()')
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups')
  if (req?.headers?.['x-forwarded-proto'] === 'https' || process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains')
  }
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' https://apis.google.com https://www.gstatic.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' https: data: blob:",
      "connect-src 'self' https://api.github.com https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com wss://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com",
      "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
    ].join('; ')
  )
}

function sendJson(res, code, body) {
  res.statusCode = code
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

function serveStatic(req, res, pathname) {
  let decodedPath
  try {
    decodedPath = decodeURIComponent(pathname)
  } catch {
    res.statusCode = 400
    res.end('Bad Request')
    return
  }

  if (decodedPath.includes('\0') || /(^|\/)\.[^/]+/.test(decodedPath)) {
    res.statusCode = 403
    res.end('Forbidden')
    return
  }

  const candidate = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '')
  const resolved = path.resolve(DIST_DIR, candidate)

  // Confine resolved path strictly inside DIST_DIR
  if (resolved !== DIST_DIR && !resolved.startsWith(DIST_DIR + path.sep)) {
    res.statusCode = 403
    res.end('Forbidden')
    return
  }

  if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
    const ext = path.extname(resolved).toLowerCase()
    res.statusCode = 200
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream')
    if (decodedPath.startsWith('/assets/')) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
    } else {
      res.setHeader('Cache-Control', 'no-cache')
    }
    fs.createReadStream(resolved).pipe(res)
    return
  }

  // SPA fallback for client routes without file extensions
  const indexPath = path.resolve(DIST_DIR, 'index.html')
  if (!path.extname(decodedPath) && fs.existsSync(indexPath)) {
    res.statusCode = 200
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Cache-Control', 'no-cache')
    fs.createReadStream(indexPath).pipe(res)
    return
  }

  res.statusCode = 404
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.end('Not Found')
}

const server = http.createServer(async (req, res) => {
  applySecurityHeaders(req, res)
  const host = req.headers.host || 'localhost'
  let pathname
  try {
    pathname = new URL(req.url || '/', `http://${host}`).pathname
  } catch {
    res.statusCode = 400
    res.end('Bad Request')
    return
  }

  try {
    if (pathname === '/api/generate' || pathname === '/api/generate/') {
      return await generateHandler(req, res)
    }
    if (pathname === '/api/verify' || pathname === '/api/verify/') {
      return await verifyHandler(req, res)
    }
    if (pathname === '/api/milestone' || pathname === '/api/milestone/') {
      return await milestoneHandler(req, res)
    }
    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'API route not found.' })
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405
      res.end('Method Not Allowed')
      return
    }
    serveStatic(req, res, pathname)
  } catch (err) {
    console.error('Unhandled server error:', err)
    if (!res.headersSent) {
      sendJson(res, 500, { error: 'Internal server error.' })
    } else if (!res.writableEnded) {
      res.end()
    }
  }
})

server.requestTimeout = 30_000
server.headersTimeout = 15_000
server.keepAliveTimeout = 5_000

const PORT = Number.parseInt(process.env.PORT || '3000', 10)
const HOST = '0.0.0.0'

server.listen(PORT, HOST, () => {
  console.log(`build.it server listening on http://${HOST}:${PORT}`)
})
