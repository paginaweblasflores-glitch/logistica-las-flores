import type { MetadataRoute } from 'next'

/** Logística como aplicación instalable (celular Android y escritorio): «Mi cuenta» → «Instalar app». */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Las Flores · Logística',
    short_name: 'Logística',
    description: 'Sistema de logística de Restaurante Las Flores y Hotel Umaru',
    lang: 'es-PE',
    // «/» lleva a cada uno a su pantalla según su panel (o al inicio de sesión)
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#1c1917',
    icons: [
      { src: '/app-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/app-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/app-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
