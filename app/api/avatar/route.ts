import { NextResponse, type NextRequest } from 'next/server';
import {
  decodeAvatarConfig,
  DEFAULT_AVATAR_CONFIG,
  renderAnimeAvatarSvg,
} from '@/lib/avatar-studio';

const MAX_AVATAR_QUERY_LENGTH = 2048;
const AVATAR_SVG_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; sandbox";

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get('c');

  if (raw !== null && raw.length > MAX_AVATAR_QUERY_LENGTH) {
    return new NextResponse('Avatar configuration payload is too large.', {
      status: 400,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store, max-age=0',
        'Content-Security-Policy': AVATAR_SVG_CSP,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  const config = decodeAvatarConfig(raw) ?? DEFAULT_AVATAR_CONFIG;
  const svg = renderAnimeAvatarSvg(config);

  return new NextResponse(svg, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Security-Policy': AVATAR_SVG_CSP,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
