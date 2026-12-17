import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import localApiPlugin from './scripts/local-api-plugin.mjs'

const projectRoot = path.dirname(fileURLToPath(import.meta.url))
const remoteOrigin = process.env.MGMT_API_ORIGIN

// By default, `npm run dev` runs local /api/*.js routes directly inside Vite using .env,
// so you don't need `vercel dev` or a Vercel login. Set MGMT_API_ORIGIN to proxy to a
// live deployment instead.
const remoteProxy = remoteOrigin
  ? {
      '/api': { target: remoteOrigin, changeOrigin: true },
      '^/mgmt/(?!index\\.html)[^/]+\\.(html|js)$': { target: remoteOrigin, changeOrigin: true },
      '/mgmt/lib/': { target: remoteOrigin, changeOrigin: true },
    }
  : undefined

// The management dashboard is a React app in mgmt-ui/. `npm run build` writes it to
// public/mgmt/index.html and public/mgmt/assets/, next to the plain-HTML tool pages,
// so Vercel serves it at /mgmt/ without any project settings changes.
export default defineConfig({
  root: 'mgmt-ui',
  base: '/mgmt/',
  publicDir: false,
  plugins: [
    react(),
    ...(!remoteOrigin ? [localApiPlugin(projectRoot)] : []),
  ],
  build: {
    outDir: '../public/mgmt',
    // public/mgmt also holds the tool pages, so it must never be emptied
    emptyOutDir: false,
  },
  server: {
    proxy: remoteProxy,
  },
})
