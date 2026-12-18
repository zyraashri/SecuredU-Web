import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      // Content Security Policy, added to the built site only (the dev server needs inline scripts)
      name: 'csp',
      apply: 'build',
      transformIndexHtml: () => [{
        tag: 'meta',
        injectTo: 'head-prepend',
        attrs: {
          'http-equiv': 'Content-Security-Policy',
          content: "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https://*.basemaps.cartocdn.com https://api.mapbox.com; connect-src 'self' https://*.supabase.co; frame-src https://app.powerbi.com; object-src 'none'; base-uri 'self'",
        },
      }],
    },
  ],
})
