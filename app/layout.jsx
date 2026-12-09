import './globals.css';

export const metadata = {
  title: 'اقرأ — رحلتك نحو مذاكرة أذكى',
  description: 'مساحة تعليمية عربية لتنظيم المذاكرة، إنشاء الامتحانات، ومراجعة البطاقات التعليمية.',
  applicationName: 'اقرأ',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/favicon.svg', apple: '/icon-192.png' },
  appleWebApp: { capable: true, title: 'اقرأ', statusBarStyle: 'default' },
};

export const viewport = { themeColor: '#5b43c4', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  return <html lang="ar" dir="rtl"><head><link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" /><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800&family=Playpen+Sans+Arabic:wght@400;700&display=swap" rel="stylesheet" /></head><body>{children}</body></html>;
}
