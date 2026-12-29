import { describe, expect, test } from 'bun:test';
import {
  FALLBACK_GIPHY_GIFS,
  filterFallbackGifs,
  resolveGifUrl,
} from './gif-utils';

const ID = 'l3q2K5jinAlChoCLS';
const EXPECTED = `https://media.giphy.com/media/${ID}/giphy.gif`;

describe('GIF URL resolution and fallback grid', () => {
  test('resolves GIPHY share page URLs', () => {
    expect(resolveGifUrl(`https://giphy.com/gifs/mind-blown-${ID}`)).toBe(
      EXPECTED
    );
    expect(
      resolveGifUrl(`https://www.giphy.com/gifs/reaction-${ID}?cid=abc`)
    ).toBe(EXPECTED);
    expect(resolveGifUrl(`https://giphy.com/gifs/${ID}`)).toBe(EXPECTED);
  });

  test('resolves GIPHY embed, i.giphy.com and media links', () => {
    expect(resolveGifUrl(`https://giphy.com/embed/${ID}`)).toBe(EXPECTED);
    expect(resolveGifUrl(`https://i.giphy.com/${ID}.gif`)).toBe(EXPECTED);
    expect(resolveGifUrl(`https://media.giphy.com/media/${ID}/giphy.gif`)).toBe(
      EXPECTED
    );
    expect(
      resolveGifUrl(`https://media4.giphy.com/media/v1.token/${ID}/giphy.gif`)
    ).toBe(EXPECTED);
  });

  test('accepts direct safe https gif and webp URLs', () => {
    expect(resolveGifUrl('https://cdn.example.com/reaction.gif')).toBe(
      'https://cdn.example.com/reaction.gif'
    );
    expect(resolveGifUrl('https://cdn.example.com/reaction.webp?v=2')).toBe(
      'https://cdn.example.com/reaction.webp?v=2'
    );
  });

  test('rejects unsafe or invalid URLs', () => {
    expect(resolveGifUrl('')).toBeNull();
    expect(resolveGifUrl('http://cdn.example.com/reaction.gif')).toBeNull();
    expect(resolveGifUrl('javascript:alert(1)')).toBeNull();
    expect(resolveGifUrl('https://cdn.example.com/reaction.svg')).toBeNull();
    expect(resolveGifUrl('https://giphy.com/gifs/not-a-gif')).toBeNull();
    expect(resolveGifUrl('https://giphy.com/explore/free')).toBeNull();
    expect(resolveGifUrl('https://user:pass@cdn.example.com/a.gif')).toBeNull();
  });

  test('always exposes a rich verified fallback grid with moods', () => {
    expect(FALLBACK_GIPHY_GIFS.length).toBeGreaterThanOrEqual(24);
    for (const gif of FALLBACK_GIPHY_GIFS) {
      expect(gif.gifUrl).toMatch(
        /^https:\/\/media\.giphy\.com\/media\/[A-Za-z0-9]+\/giphy\.gif$/
      );
      expect(gif.previewUrl).toMatch(
        /^https:\/\/media\.giphy\.com\/media\/[A-Za-z0-9]+\/200w\.gif$/
      );
    }
    expect(filterFallbackGifs('')).toHaveLength(FALLBACK_GIPHY_GIFS.length);
    expect(filterFallbackGifs('fire').length).toBeGreaterThan(0);
    expect(filterFallbackGifs('chai').length).toBeGreaterThan(0);
    expect(filterFallbackGifs('gg').length).toBeGreaterThan(0);
    expect(filterFallbackGifs('love').length).toBeGreaterThan(0);
    expect(filterFallbackGifs('haha').length).toBeGreaterThan(0);
    expect(filterFallbackGifs('trending').length).toBeGreaterThan(0);
  });
});
