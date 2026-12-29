import type { Metadata, Viewport } from 'next';
import { ThemeHydrator } from '@/components/ThemeHydrator';
import PwaRegistrar from '@/components/PwaRegistrar';
import './globals.css';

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

const SITE_TITLE = "HydCircle — Hyderabad's Live Community";
const SITE_DESCRIPTION =
  "Hyderabad's Live Community — Food, Tech, AI Builders, Startups & Meetups. Connect by @username with 24h stories, topic channels, and custom anime avatars.";

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: 'HydCircle',
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: '/',
    siteName: 'HydCircle',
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
    title: 'HydCircle',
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
    { media: '(prefers-color-scheme: dark)', color: '#0c1014' },
  ],
};

const PRE_HYDRATION_THEME_SCRIPT = `(function(){try{var p=localStorage.getItem('hydcircle_palette_v2');var m=localStorage.getItem('hydcircle_mode');var vp={mono:1,violet:1,coral:1,gold:1,mint:1};var palette=(p&&vp[p])?p:'mono';var mode=(m==='light'||m==='dark')?m:(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.dataset.palette=palette;document.documentElement.dataset.mode=mode;}catch(e){document.documentElement.dataset.palette='mono';document.documentElement.dataset.mode='light';}})();`;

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
      data-mode="light"
      className="h-full antialiased"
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
      <body className="min-h-full flex flex-col bg-[var(--bg)] text-[var(--text)]">
        <ThemeHydrator />
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}
