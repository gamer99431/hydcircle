import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'HydCircle — Hyderabad Community Network',
  description:
    'Connect with Hyderabad techies, AI builders, startups, foodies, gamers, and local circles.',
  applicationName: 'HydCircle',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'HydCircle',
  },
  icons: {
    icon: [
      { url: '/hydcircle-emblem.png', type: 'image/png' },
      { url: '/hydcircle-mark.svg', type: 'image/svg+xml' },
    ],
    apple: '/hydcircle-emblem.png',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#7c3aed' },
    { media: '(prefers-color-scheme: dark)', color: '#0c0f17' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      data-palette="violet"
      data-mode="light"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-[var(--hc-bg)] text-[var(--hc-text)]">
        {children}
      </body>
    </html>
  );
}
