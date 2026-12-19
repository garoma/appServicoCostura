
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/appServicoCostura/',

  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',

      manifest: {
        name: 'App Serviços de Costura',
        short_name: 'Serviços Costura',
        description: 'Conectando clientes e profissionais de serviços de costura.',
        theme_color: '#0f172a',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/appServicoCostura/',
        scope: '/appServicoCostura/',
        icons: [
          {
            src: '/appServicoCostura/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: '/appServicoCostura/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      },

      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}']
      }
    })
  ]
});
