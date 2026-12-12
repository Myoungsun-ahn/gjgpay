import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = { title: '규장각 급여명세서', description: '규장각 학원 급여명세서 조회', robots: { index: false, follow: false }, applicationName: '규장각 급여', appleWebApp: { capable: true, title: '규장각 급여', statusBarStyle: 'default' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#123d6a' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;900&family=Nanum+Myeongjo:wght@400;800&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
