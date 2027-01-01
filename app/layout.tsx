import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { ThemeHydrator } from '@/components/ThemeHydrator';
import PwaRegistrar from '@/components/PwaRegistrar';
import { BRAND, SITE_DESCRIPTION, SITE_TITLE } from '@/lib/brand';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  style: ['normal', 'italic'],
  variable: '--font-citycircle',
  display: 'swap',
});

function resolveMetadataBase(): URL {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    try {
      return new URL(configured);
    } catch {
      // fall back to production domain below
    }
  }
  return new URL('https://hydcircle-nine.vercel.app');
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: BRAND,
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: '/',
    siteName: BRAND,
    locale: 'en_IN',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: BRAND,
  },
  icons: {
    icon: [
      { url: '/hydcircle-mark.svg', type: 'image/svg+xml' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      {
        url: '/icons/apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
};

const PRE_HYDRATION_THEME_SCRIPT = `(function(){try{var p=localStorage.getItem('hydcircle_palette_v2');var m=localStorage.getItem('hydcircle_mode');var vp={mono:1,violet:1,coral:1,gold:1,mint:1};var palette=(p&&vp[p])?p:'mono';var mode=(m==='light'||m==='dark')?m:'dark';document.documentElement.dataset.palette=palette;document.documentElement.dataset.mode=mode;}catch(e){document.documentElement.dataset.palette='mono';document.documentElement.dataset.mode='dark';}})();`;

const PRE_HYDRATION_PWA_PROMPT_SCRIPT = `(function(){window.__hydcircleInstallPrompt=null;window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__hydcircleInstallPrompt=e;});window.addEventListener('appinstalled',function(){window.__hydcircleInstallPrompt=null;});})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-palette="mono"
      data-mode="dark"
      className={`${plusJakartaSans.variable} h-full`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: PRE_HYDRATION_THEME_SCRIPT }}
        />
        <script
          dangerouslySetInnerHTML={{ __html: PRE_HYDRATION_PWA_PROMPT_SCRIPT }}
        />
      </head>
      <body className="min-h-full flex flex-col font-sans antialiased bg-[var(--bg)] text-[var(--text)]">
        <ThemeHydrator />
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}
