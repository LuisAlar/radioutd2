import fs from 'node:fs'
import path from 'node:path'
import { loadEnv } from 'vite'

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
}

function readRawBody (req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', chunk => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function enhanceResponse (res) {
  res.status = (code) => {
    res.statusCode = code
    return res
  }
  res.json = (data) => {
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
    }
    res.end(JSON.stringify(data))
    return res
  }
  res.send = (data) => {
    if (data == null) {
      res.end('')
      return res
    }
    if (Buffer.isBuffer(data)) {
      res.end(data)
      return res
    }
    if (typeof data === 'object') {
      return res.json(data)
    }
    if (!res.headersSent && !res.getHeader('Content-Type')) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    }
    res.end(String(data))
    return res
  }
  return res
}

function serveStaticFile (filePath, res) {
  const ext = path.extname(filePath).toLowerCase()
  res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream')
  fs.createReadStream(filePath).pipe(res)
}

// Runs local Vercel-style /api/*.js routes and serves legacy public/ pages inside Vite,
// so developers can run `npm run dev` without Vercel CLI or logging into Vercel.
export default function localApiPlugin (projectRoot) {
  const normalizedUtilsDir = path.join(projectRoot, 'utils').replace(/\\/g, '/')

  return {
    name: 'radioutd-local-api',
    // Older utils/*.js files mix ESM `import` with `module.exports = ...`.
    // Convert those to `export default` during Vite SSR loading so they work locally like on Vercel.
    transform (code, id) {
      const normalizedId = id.replace(/\\/g, '/')
      if (normalizedId.startsWith(normalizedUtilsDir + '/') && /\bmodule\.exports\s*=/.test(code)) {
        return {
          code: code.replace(/\bmodule\.exports\s*=/g, 'export default'),
          map: null,
        }
      }
      return null
    },
    configureServer (server) {
      // Load .env and .env.local (including non-VITE_ variables like MONGODB_URI) into process.env
      const loaded = loadEnv('development', projectRoot, '')
      for (const [key, value] of Object.entries(loaded)) {
        if (process.env[key] === undefined) {
          process.env[key] = value
        }
      }

      const apiDir = path.join(projectRoot, 'api')
      const publicDir = path.join(projectRoot, 'public')

      server.middlewares.use(async (req, res, next) => {
        const parsed = new URL(req.url || '/', 'http://localhost')
        const pathname = parsed.pathname

        // 1. Handle /api/<handler>
        if (pathname.startsWith('/api/')) {
          const name = pathname.slice('/api/'.length).replace(/\.js$/, '')
          if (!/^[a-z0-9-]+$/i.test(name)) {
            res.statusCode = 404
            res.end('Not found')
            return
          }

          const handlerPath = path.join(apiDir, `${name}.js`)
          if (!fs.existsSync(handlerPath)) {
            res.statusCode = 404
            res.end(`API route not found: /api/${name}`)
            return
          }

          try {
            const query = {}
            for (const [k, v] of parsed.searchParams.entries()) {
              query[k] = v
            }
            req.query = query

            if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
              const raw = await readRawBody(req)
              const contentType = String(req.headers['content-type'] || '')
              if (contentType.includes('application/json') && raw) {
                try {
                  req.body = JSON.parse(raw)
                } catch {
                  req.body = raw
                }
              } else {
                req.body = raw
              }
            }

            enhanceResponse(res)
            const mod = await server.ssrLoadModule(handlerPath)
            const handler = mod.default || mod
            await handler(req, res)
            if (!res.writableEnded) res.end()
          } catch (err) {
            console.error(`[local-api] Error in /api/${name}:`, err)
            if (!res.headersSent) {
              res.statusCode = 500
              res.setHeader('Content-Type', 'text/plain; charset=utf-8')
              res.end(`Local API error: ${err.message}`)
            } else if (!res.writableEnded) {
              res.end()
            }
          }
          return
        }

        // 2. Serve legacy static pages from public/ (except /mgmt/ React app entry)
        if (pathname === '/' || pathname === '/index.html') {
          const indexFile = path.join(publicDir, 'index.html')
          if (fs.existsSync(indexFile)) {
            serveStaticFile(indexFile, res)
            return
          }
        }

        if (pathname === '/playlists.html' || pathname === '/playlists.js') {
          const file = path.join(publicDir, pathname.slice(1))
          if (fs.existsSync(file)) {
            serveStaticFile(file, res)
            return
          }
        }

        if (/^\/mgmt\/(?!index\.html$)[^/]+\.(html|js)$/.test(pathname) || pathname.startsWith('/mgmt/lib/')) {
          const file = path.join(publicDir, pathname.slice(1))
          if (fs.existsSync(file) && fs.statSync(file).isFile()) {
            serveStaticFile(file, res)
            return
          }
        }

        next()
      })
    },
  }
}
