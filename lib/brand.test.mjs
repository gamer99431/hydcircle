import { expect, mock, test } from 'bun:test';
import manifest from '../app/manifest';
import { alt } from '../app/opengraph-image';

// next/font/google is compiled by Next.js and exports nothing at runtime,
// so provide a lightweight mock before loading the root layout in Bun tests.
mock.module('next/font/google', () => ({
  Plus_Jakarta_Sans: () => ({ variable: 'font-citycircle' }),
}));
const { metadata } = await import('../app/layout');

const title = 'CityCircle — Your City. Your Circle.';
const description = 'Your City. Your Circle. Connect with people, moments, and circles in your city — launching in Hyderabad.';

test('installed app keeps the standalone launch path and Radar Pulse icon set', () => {
  const app = manifest();
  expect(app).toMatchObject({
    name: 'CityCircle', short_name: 'CityCircle', description,
    display: 'standalone', start_url: '/', theme_color: '#000000', background_color: '#000000',
  });
  expect(app.icons.map(icon => icon.src)).toEqual([
    '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-512-maskable.png',
  ]);
});

test('CityCircle title and launch messaging match across web, Apple and social previews', () => {
  expect(metadata).toMatchObject({
    title, description, applicationName: 'CityCircle',
    appleWebApp: { title: 'CityCircle' },
    openGraph: { title, description, siteName: 'CityCircle' },
    twitter: { title, description, card: 'summary_large_image' },
  });
  expect(alt).toBe(title);
});
