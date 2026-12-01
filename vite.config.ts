import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'manifest.json',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png'
        ],
        manifest: {
          id: '/',
          name: 'Dokya — Services à Domicile',
          short_name: 'Dokya',
          description:
            'Lavage auto mobile et nettoyage maison à domicile avec paiement sécurisé en ligne, séquestre et suivi en direct.',
          theme_color: '#0052D4',
          background_color: '#F5F7FA',
          display: 'standalone',
          display_override: ['standalone', 'minimal-ui'],
          prefer_related_applications: false,
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          lang: 'fr',
          categories: ['lifestyle', 'utilities', 'business'],
          shortcuts: [
            {
              name: 'Commander un service',
              short_name: 'Commander',
              description: 'Réserver un lavage auto mobile ou un nettoyage maison',
              url: '/app/client',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }]
            },
            {
              name: 'Espace Opérateur Auto',
              short_name: 'Opérateur',
              description: 'Accepter les missions Lavage Auto Mobile',
              url: '/app/operator',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }]
            },
            {
              name: 'Espace Agent Entretien',
              short_name: 'Entretien',
              description: 'Accepter les missions Nettoyage Maison',
              url: '/app/cleaner',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }]
            }
          ],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable'
            }
          ]
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365
                },
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365
                },
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            }
          ]
        },
        devOptions: {
          enabled: true,
          type: 'module'
        }
      }),
      {
        name: 'disable-vite-hmr-client',
        enforce: 'post' as const,
        transform(code: string, id: string) {
          if (id.includes('vite/dist/client/client.mjs') || id.includes('vite\\dist\\client\\client.mjs')) {
            return {
              code: code
                .replace('transport.connect(createHMRHandler(handleMessage));', '/* HMR disabled */')
                .replace('throw new Error("send was called before connect");', 'return;')
                .replace('throw new Error("invoke was called before connect");', 'return;')
                .replace('ws.send(JSON.stringify(data));', 'ws?.send(JSON.stringify(data));'),
              map: null
            };
          }
          if (id.includes('pwa-entry-point-loaded')) {
            return {
              code: 'export default function registerDevSW() {}',
              map: null
            };
          }
        }
      }
    ],
    define: {
      'import.meta.env.VITE_GOOGLE_MAPS_API_KEY': JSON.stringify(
        process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || ''
      )
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.')
      }
    },
    build: {
      target: 'esnext',
      outDir: 'dist',
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/three') || id.includes('node_modules/@react-three')) {
              return 'vendor-3d';
            }
            if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
              return 'vendor-firebase';
            }
          }
        }
      }
    },
    server: {
      hmr: false,
      ws: false,
      watch: null
    }
  };
});
