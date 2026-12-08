import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'HydCircle — Hyderabad Live Community',
    short_name: 'HydCircle',
    description:
      'Connect with Hyderabad techies, AI builders, startups, foodies, gamers, and local circles.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0c0f17',
    theme_color: '#7c3aed',
    orientation: 'portrait',
    icons: [
      {
        src: '/hydcircle-emblem.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/hydcircle-mark.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
    ],
  };
}
