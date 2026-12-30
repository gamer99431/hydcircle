export type InstallGuidePlatform = 'ios' | 'android';

export const LANDING_CONTENT = {
  brandName: 'CityCircle',
  tagline: 'Your City. Your Circle.',
  liveBadge: 'Hyderabad · Live',
  subheadline:
    'Discover bike rides, open hangouts, hiring events, and real people in your city—crafted in pure OLED black with zero algorithmic noise.',
  downloadGuideAnchor: '#download-guide',
  downloadGuideId: 'download-guide',
  reassuranceStrip:
    '5-second install · Zero App Store bloat · Always up to date.',
} as const;

export function detectInstallPlatform(userAgent?: string | null): InstallGuidePlatform {
  if (!userAgent) return 'ios';
  return /android/i.test(userAgent) ? 'android' : 'ios';
}
