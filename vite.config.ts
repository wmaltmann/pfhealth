import { readFile, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const certificateDirectory = join(homedir(), '.pfhealth', 'lan-https')

export default defineConfig(({ mode }) => ({
  preview: {
    https: mode === 'lan-https'
      ? {
          cert: readFileSync(join(certificateDirectory, 'server-cert.pem')),
          key: readFileSync(join(certificateDirectory, 'server-key.pem')),
        }
      : undefined,
  },
  plugins: [
    react(),
    {
      name: 'lan-certificate',
      configurePreviewServer(server) {
        if (mode !== 'lan-https') return
        server.middlewares.use((request, response, next) => {
          if (
            !['GET', 'HEAD'].includes(request.method ?? '') ||
            request.url?.split('?')[0] !== '/pfhealth-root-ca.crt'
          ) {
            next()
            return
          }
          const path = resolve(server.config.root, server.config.build.outDir, 'pfhealth-root-ca.crt')
          readFile(path, (error, certificate) => {
            if (error) {
              server.config.logger.error(`Could not read the LAN certificate: ${error.message}`)
              response.writeHead(500, { 'Content-Type': 'text/plain' })
              response.end('Could not read the LAN certificate.')
              return
            }
            response.writeHead(200, {
              'Content-Type': 'application/x-x509-ca-cert',
              'Content-Length': certificate.length,
              'Cache-Control': 'no-store',
            })
            response.end(request.method === 'HEAD' ? undefined : certificate)
          })
        })
      },
    },
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'pfHealth',
        short_name: 'pfHealth',
        description: 'An offline hit point tracker for your party.',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#101110',
        theme_color: '#f4cf4e',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{html,js,css,png,svg,webmanifest}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/pfhealth-root-ca\.crt(?:\?.*)?$/],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
}))
