import { describe, expect, test } from 'bun:test';
import {
  formatBytes,
  MAX_VIDEO_DURATION_SEC,
  validateMediaFile,
  validateVideoDuration,
} from './media';

describe('Unlimited upload byte size + 90-second video duration limit', () => {
  test('accepts images of any byte size (no 10MB or 25MB cap)', () => {
    const fiftyMbPng = { size: 50 * 1024 * 1024, type: 'image/png' };
    const fiveHundredMbHeic = { size: 500 * 1024 * 1024, type: 'image/heic' };
    const res1 = validateMediaFile(fiftyMbPng, 'panorama.png');
    const res2 = validateMediaFile(fiveHundredMbHeic, 'iphone-pro-raw.heic');

    expect(res1).toEqual({
      ok: true,
      contentType: 'image/png',
      maxBytes: null,
    });
    expect(res2).toEqual({
      ok: true,
      contentType: 'image/heic',
      maxBytes: null,
    });
  });

  test('accepts videos of any byte size (e.g. 800MB / 2GB 4K clip) with maxBytes: null', () => {
    const eightHundredMbMp4 = { size: 800 * 1024 * 1024, type: 'video/mp4' };
    const twoGbMov = {
      size: 2 * 1024 * 1024 * 1024,
      type: 'video/quicktime',
    };

    expect(validateMediaFile(eightHundredMbMp4, '4k-60fps.mp4')).toEqual({
      ok: true,
      contentType: 'video/mp4',
      maxBytes: null,
    });
    expect(validateMediaFile(twoGbMov, 'cinema.mov')).toEqual({
      ok: true,
      contentType: 'video/quicktime',
      maxBytes: null,
    });
  });

  test('still blocks empty files and unsafe script/SVG/HTML types', () => {
    expect(validateMediaFile({ size: 0, type: 'image/jpeg' }, 'empty.jpg').ok).toBe(
      false
    );
    expect(
      validateMediaFile({ size: 1024, type: 'image/svg+xml' }, 'xss.svg').ok
    ).toBe(false);
    expect(
      validateMediaFile({ size: 1024, type: 'text/html' }, 'exploit.html').ok
    ).toBe(false);
  });

  test('enforces strict 90-second max video duration regardless of file size', () => {
    expect(MAX_VIDEO_DURATION_SEC).toBe(90);

    expect(validateVideoDuration(1)).toEqual({
      ok: true,
      durationSec: 1,
      maxDurationSec: 90,
    });
    expect(validateVideoDuration(45.2)).toEqual({
      ok: true,
      durationSec: 46,
      maxDurationSec: 90,
    });
    expect(validateVideoDuration(90)).toEqual({
      ok: true,
      durationSec: 90,
      maxDurationSec: 90,
    });

    const over90 = validateVideoDuration(90.4);
    expect(over90.ok).toBe(false);
    expect(over90.error).toContain('up to 90 seconds');
    expect(over90.error).toContain('91s');

    const twoMinutes = validateVideoDuration(125);
    expect(twoMinutes.ok).toBe(false);
    expect(twoMinutes.error).toContain('125s');

    expect(validateVideoDuration(0).ok).toBe(false);
    expect(validateVideoDuration(Number.NaN).ok).toBe(false);
    expect(validateVideoDuration(Number.POSITIVE_INFINITY).ok).toBe(false);
  });

  test('formats byte labels cleanly across B, KB, MB, and GB', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(120 * 1024 * 1024)).toBe('120.0 MB');
    expect(formatBytes(1.5 * 1024 * 1024 * 1024)).toBe('1.50 GB');
  });
});
