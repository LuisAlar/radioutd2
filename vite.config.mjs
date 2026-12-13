import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Where `npm run dev:mgmt` sends API requests and the plain-HTML tool pages: `vercel dev`
// by default, or another deployment if MGMT_API_ORIGIN is set (e.g. the production URL)
const API = { target: process.env.MGMT_API_ORIGIN || 'http://localhost:3000', changeOrigin: true }

// The management dashboard is a React app in mgmt-ui/. `npm run build` writes it to
// public/mgmt/index.html and public/mgmt/assets/, next to the plain-HTML tool pages,
// so Vercel serves it at /mgmt/ without any project settings changes.
export default defineConfig({
  root: 'mgmt-ui',
  base: '/mgmt/',
  publicDir: false,
  plugins: [react()],
  build: {
    outDir: '../public/mgmt',
    // public/mgmt also holds the tool pages, so it must never be emptied
    emptyOutDir: false,
  },
  server: {
    proxy: {
      '/api': API,
      // The tool pages the dashboard links to, and their scripts
      '^/mgmt/(?!index\\.html)[^/]+\\.(html|js)$': API,
      '/mgmt/lib/': API,
    },
  },
})
