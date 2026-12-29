import { ImageResponse } from 'next/og';

export const alt =
  "HydCircle — Hyderabad's Live Community — Food, Tech, AI Builders, Startups & Meetups";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background:
            'linear-gradient(135deg, #0c1014 0%, #14181d 55%, #25292e 100%)',
          color: '#f8fafc',
          fontFamily: 'sans-serif',
        }}
      >
        {/* Top Row: HC Brand Emblem + Live Pill */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '20px',
            }}
          >
            <div
              style={{
                width: '78px',
                height: '78px',
                borderRadius: '20px',
                background: '#000000',
                border: '2px solid rgba(255, 255, 255, 0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 14px 32px rgba(0, 0, 0, 0.5)',
              }}
            >
              <svg
                width="74"
                height="74"
                viewBox="0 0 128 128"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <rect width="128" height="128" rx="22" fill="#000000" />
                <path
                  d="M 103.5 55.2 A 40 40 0 1 1 72.8 24.5"
                  stroke="#FFFFFF"
                  strokeWidth="7.5"
                  strokeLinecap="round"
                />
                <path
                  d="M 90.2 58.6 A 27 27 0 1 1 69.4 37.8"
                  stroke="#FFFFFF"
                  strokeWidth="7.5"
                  strokeLinecap="round"
                />
                <path
                  d="M 77.1 61.9 A 14 14 0 1 1 66.1 50.9"
                  stroke="#FFFFFF"
                  strokeWidth="7.5"
                  strokeLinecap="round"
                />
                <circle cx="92" cy="36" r="9.5" fill="#2563EB" />
              </svg>
            </div>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <span
                style={{
                  fontSize: '38px',
                  fontWeight: 900,
                  letterSpacing: '-0.8px',
                  color: '#ffffff',
                }}
              >
                HydCircle
              </span>
              <span
                style={{
                  fontSize: '18px',
                  fontWeight: 600,
                  color: '#a8a8a8',
                }}
              >
                @username privacy-first community
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 22px',
              borderRadius: '999px',
              background: 'rgba(16, 185, 129, 0.16)',
              border: '2px solid rgba(16, 185, 129, 0.45)',
              color: '#6ee7b7',
              fontSize: '20px',
              fontWeight: 700,
            }}
          >
            <div
              style={{
                width: '12px',
                height: '12px',
                borderRadius: '999px',
                background: '#10b981',
                display: 'flex',
              }}
            />
            <span>Hyderabad Live</span>
          </div>
        </div>

        {/* Center Headline */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '20px',
            maxWidth: '980px',
          }}
        >
          <div
            style={{
              display: 'flex',
              fontSize: '58px',
              fontWeight: 900,
              lineHeight: 1.12,
              letterSpacing: '-1.4px',
              color: '#ffffff',
            }}
          >
            Hyderabad&apos;s Live Community — Food, Tech, AI Builders, Startups
            &amp; Meetups
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: '25px',
              fontWeight: 500,
              lineHeight: 1.4,
              color: '#cbd5e1',
            }}
          >
            24h City Stories · Topic Channels · Friends Circle · Custom Modern
            Anime Avatars
          </div>
        </div>

        {/* Bottom Topic Pills */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          {[
            '#biryani-hunt',
            '#hyd-builders',
            '#hitech-jobs',
            '#chai-and-cafes',
            '#hyd-gamers',
          ].map((tag) => (
            <div
              key={tag}
              style={{
                display: 'flex',
                padding: '10px 20px',
                borderRadius: '16px',
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                color: '#e2e8f0',
                fontSize: '20px',
                fontWeight: 700,
              }}
            >
              {tag}
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
