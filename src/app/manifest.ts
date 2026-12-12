import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '규장각 급여',
    short_name: '규장각 급여',
    description: '규장각 학원 급여명세서 조회',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#4a2e1c',
    icons: [
      // 안드로이드: 홈 화면 아이콘은 maskable(갈색), 실행 화면(스플래시)은 any(흰 바탕 원본 로고)를 씀
      { src: '/splash-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/splash-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
