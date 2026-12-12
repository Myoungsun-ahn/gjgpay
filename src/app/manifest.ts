import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '규장각 급여',
    short_name: '규장각 급여',
    description: '규장각 학원 급여명세서 조회',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f5efe6',
    theme_color: '#4a2e1c',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
