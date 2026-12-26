
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/SecuredU-Web/',
  plugins: [
    react(),
    {
      // Content Security Policy, added to the built site only
      name: 'csp',
      apply: 'build',
      transformIndexHtml: () => [{
        tag: 'meta',
        injectTo: 'head-prepend',
        attrs: {
          'http-equiv': 'Content-Security-Policy',
          content: "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self' https://*.supabase.co; frame-src https://app.powerbi.com; object-src 'none'; base-uri 'self'",
        },
      }],
    },
  ],
})
