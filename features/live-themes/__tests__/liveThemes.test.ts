// @ts-expect-error bun:test is provided by the Bun test runner at runtime.
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { act, createElement as h, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import {
  DEFAULT_LIVE_THEME_OPACITY,
  DEFAULT_LIVE_THEME_PREFERENCES,
  LIVE_THEME_IDS,
  LIVE_THEME_METADATA,
  LIVE_THEME_META,
  LIVE_THEME_REGISTRY,
  LIVE_THEME_STORAGE_KEY,
  LiveThemeCanvas,
  LiveThemePicker,
  LiveThemeProvider,
  MAX_CANVAS_DPR,
  MAX_LIGHTNING_FLASH_ALPHA,
  MAX_LIVE_THEME_OPACITY,
  MIN_LIVE_THEME_OPACITY,
  clearLiveThemePreferences,
  clampLiveThemeOpacity,
  createLiveThemeRenderer,
  getLightningFlashAlpha,
  getLiveThemeMeta,
  isLiveThemeId,
  loadLiveThemePreferences,
  normalizeLiveThemePreferences,
  saveLiveThemePreferences,
  setLiveTheme,
  useLiveTheme,
  type LiveThemeCanvasProps,
  type LiveThemePreferences,
  type LiveThemeRenderer,
  type LiveThemeRendererId,
  type LiveThemeStorageLike,
} from '../index';
import type { ComponentType } from 'react';

const EXPECTED_IDS: LiveThemeRendererId[] = [
  'bike-riders',
  'anime-clash',
  'pixel-butterflies',
  'laser-cat',
  'pixel-buddies',
  'chai-rain',
  'it-hustle',
  'thunderstorm',
];

interface MockContextStats {
  operations: number;
  fillRects: number;
  strokes: number;
  clears: number;
  setTransforms: number;
}

function createMockContext() {
  const stats: MockContextStats = {
    operations: 0,
    fillRects: 0,
    strokes: 0,
    clears: 0,
    setTransforms: 0,
  };
  const draw = (kind?: keyof MockContextStats) => {
    stats.operations += 1;
    if (kind) stats[kind] += 1;
  };
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    save() {
      draw();
    },
    restore() {
      draw();
    },
    beginPath() {
      draw();
    },
    closePath() {
      draw();
    },
    moveTo() {
      draw();
    },
    lineTo() {
      draw();
    },
    quadraticCurveTo() {
      draw();
    },
    bezierCurveTo() {
      draw();
    },
    arc() {
      draw();
    },
    fill() {
      draw();
    },
    stroke() {
      draw('strokes');
    },
    fillRect() {
      draw('fillRects');
    },
    clearRect() {
      draw('clears');
    },
    setTransform() {
      draw('setTransforms');
    },
    translate() {
      draw();
    },
    rotate() {
      draw();
    },
    scale() {
      draw();
    },
  } as unknown as CanvasRenderingContext2D;
  return { ctx, stats };
}

let happyWindow: Window;
let root: ReturnType<typeof createRoot>;
let mockContext: ReturnType<typeof createMockContext>;
let rafCallbacks: Map<number, FrameRequestCallback>;
let nextRafId: number;
let rafRequests: number;
let rafCancels: number;

function installCanvasMock() {
  (
    happyWindow.HTMLCanvasElement.prototype as unknown as {
      getContext: () => unknown;
    }
  ).getContext = function getContext() {
    return mockContext.ctx;
  };
  (
    happyWindow as unknown as {
      requestAnimationFrame: (callback: FrameRequestCallback) => number;
    }
  ).requestAnimationFrame = (callback: FrameRequestCallback) => {
    rafRequests += 1;
    const id = nextRafId;
    nextRafId += 1;
    rafCallbacks.set(id, callback);
    return id;
  };
  (
    happyWindow as unknown as {
      cancelAnimationFrame: (id: number) => void;
    }
  ).cancelAnimationFrame = (id: number) => {
    rafCancels += 1;
    rafCallbacks.delete(id);
  };
  Object.defineProperty(happyWindow, 'innerWidth', {
    configurable: true,
    writable: true,
    value: 1024,
  });
  Object.defineProperty(happyWindow, 'innerHeight', {
    configurable: true,
    writable: true,
    value: 768,
  });
  Object.defineProperty(happyWindow, 'devicePixelRatio', {
    configurable: true,
    writable: true,
    value: 1,
  });
  happyWindow.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent() {
      return true;
    },
  })) as unknown as Window['matchMedia'];
}

beforeEach(() => {
  happyWindow = new Window({ url: 'https://example.org/' });
  happyWindow.localStorage.clear();
  mockContext = createMockContext();
  rafCallbacks = new Map();
  nextRafId = 1;
  rafRequests = 0;
  rafCancels = 0;
  installCanvasMock();
  const globals = globalThis as Record<string, unknown>;
  globals.window = happyWindow;
  globals.document = happyWindow.document;
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(happyWindow.document.body as unknown as Document);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  happyWindow.close();
  const globals = globalThis as Record<string, unknown>;
  delete globals.window;
  delete globals.document;
  delete globals.IS_REACT_ACT_ENVIRONMENT;
});

function renderElement(element: ReactElement) {
  return act(async () => {
    root.render(element);
  });
}

function renderCanvas(props: LiveThemeCanvasProps) {
  return renderElement(
    h(LiveThemeCanvas as ComponentType<LiveThemeCanvasProps>, props)
  );
}

const find = (selector: string) =>
  document.querySelector(selector) as HTMLElement | null;
const all = (selector: string) =>
  Array.from(document.querySelectorAll(selector)) as HTMLElement[];

function flushRaf(timestamp: number) {
  const pending = Array.from(rafCallbacks.entries());
  rafCallbacks.clear();
  for (const [, callback] of pending) {
    callback(timestamp);
  }
}

function makeFixtureStorage(): LiveThemeStorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem(key: string) {
      return data.has(key) ? (data.get(key) as string) : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
    removeItem(key: string) {
      data.delete(key);
    },
  };
}

describe('live theme registry', () => {
  test('registers all 8 exact renderer IDs with unique metadata', () => {
    expect(LIVE_THEME_IDS).toEqual(EXPECTED_IDS);
    expect(Object.keys(LIVE_THEME_REGISTRY).sort()).toEqual(
      [...EXPECTED_IDS].sort()
    );
    expect(LIVE_THEME_METADATA).toHaveLength(8);
    expect(new Set(LIVE_THEME_METADATA.map((meta) => meta.id)).size).toBe(8);
    expect(new Set(LIVE_THEME_METADATA.map((meta) => meta.name)).size).toBe(8);
    expect(new Set(LIVE_THEME_METADATA.map((meta) => meta.tagline)).size).toBe(8);

    for (const id of EXPECTED_IDS) {
      const meta = LIVE_THEME_META[id];
      expect(meta.id).toBe(id);
      expect(meta.name.length).toBeGreaterThan(0);
      expect(meta.tagline.length).toBeGreaterThan(0);

      const renderer = createLiveThemeRenderer(id);
      expect(renderer).not.toBeNull();
      expect(renderer?.id).toBe(id);
      expect(renderer?.name).toBe(meta.name);
      expect(renderer?.tagline).toBe(meta.tagline);
      expect(typeof renderer?.init).toBe('function');
      expect(typeof renderer?.resize).toBe('function');
      expect(typeof renderer?.render).toBe('function');
    }

    expect(isLiveThemeId('none')).toBe(true);
    expect(isLiveThemeId('laser-cat')).toBe(true);
    expect(isLiveThemeId('not-a-theme')).toBe(false);
    expect(createLiveThemeRenderer('none')).toBeNull();
    expect(createLiveThemeRenderer('not-a-theme')).toBeNull();
    expect(getLiveThemeMeta('none').name).toBe('Off (Pure Static)');
    expect(getLiveThemeMeta('unknown').id).toBe('none');
  });
});

describe('renderer smoke tests', () => {
  test('every renderer renders multiple frames in dark and light mode with pointer input', () => {
    for (const id of EXPECTED_IDS) {
      const renderer = LIVE_THEME_REGISTRY[id]() as LiveThemeRenderer;
      const { ctx, stats } = createMockContext();
      renderer.init(1280, 720, 2);
      renderer.onPointer?.(900, 240, true);

      for (let frame = 0; frame < 90; frame += 1) {
        renderer.render(ctx, 16.67, frame * 16.67, {
          colorScheme: 'dark',
          opacity: 0.55,
        });
      }
      renderer.onPointer?.(120, 520, false);
      for (let frame = 90; frame < 150; frame += 1) {
        renderer.render(ctx, 50, frame * 33.33, {
          colorScheme: 'light',
          opacity: 0.8,
        });
      }
      renderer.resize(390, 844, 1);
      for (let frame = 0; frame < 30; frame += 1) {
        renderer.render(ctx, 16.67, frame * 16.67, {
          colorScheme: 'dark',
          opacity: 0.3,
        });
      }

      expect(stats.operations).toBeGreaterThan(100);
      expect(stats.fillRects + stats.strokes).toBeGreaterThan(50);

      // Operations per frame remain bounded and do not grow with elapsed time.
      const before = stats.operations;
      renderer.render(ctx, 16.67, 100_000, {
        colorScheme: 'dark',
        opacity: 0.55,
      });
      const perFrame = stats.operations - before;
      expect(perFrame).toBeLessThan(1400);
    }
  });

  test('thunderstorm lightning flash stays capped for eye safety', () => {
    for (let t = 0; t < 30_000; t += 37) {
      const alpha = getLightningFlashAlpha(t);
      expect(alpha).toBeGreaterThanOrEqual(0);
      expect(alpha).toBeLessThanOrEqual(MAX_LIGHTNING_FLASH_ALPHA);
    }
    expect(MAX_LIGHTNING_FLASH_ALPHA).toBeLessThanOrEqual(0.2);
    expect(getLightningFlashAlpha(5600)).toBeGreaterThan(0);
  });

  test('every renderer draws high-contrast visible motifs in both upper and lower halves on mobile viewports', () => {
    const parseAlpha = (style: unknown): number => {
      if (typeof style !== 'string') return 0;
      const match = style.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\)/);
      return match ? Number(match[1]) : style.startsWith('rgb(') || style.startsWith('#') ? 1 : 0;
    };

    for (const id of EXPECTED_IDS) {
      for (const scheme of ['dark', 'light'] as const) {
        const renderer = LIVE_THEME_REGISTRY[id]() as LiveThemeRenderer;
        renderer.init(390, 844, 1);

        let maxAlpha = 0;
        let upperDraws = 0;
        let lowerDraws = 0;
        const recordCoord = (y: number, style: unknown) => {
          const alpha = parseAlpha(style);
          if (alpha > maxAlpha) maxAlpha = alpha;
          if (alpha >= 0.25) {
            if (y < 422) upperDraws += 1;
            if (y >= 422 && y < 740) lowerDraws += 1;
          }
        };

        let lastPathY = 0;
        const probeCtx: {
          fillStyle: unknown;
          strokeStyle: unknown;
          [key: string]: unknown;
        } = {
          fillStyle: '',
          strokeStyle: '',
          lineWidth: 1,
          lineCap: 'butt',
          lineJoin: 'miter',
          globalAlpha: 1,
          save() {},
          restore() {},
          beginPath() {},
          closePath() {},
          moveTo(_x: number, y: number) {
            lastPathY = y;
          },
          lineTo(_x: number, y: number) {
            lastPathY = y;
          },
          quadraticCurveTo(_cpx: number, _cpy: number, _x: number, y: number) {
            lastPathY = y;
          },
          bezierCurveTo(_cp1x: number, _cp1y: number, _cp2x: number, _cp2y: number, _x: number, y: number) {
            lastPathY = y;
          },
          arc(_x: number, y: number) {
            lastPathY = y;
          },
          fill() {
            recordCoord(lastPathY, probeCtx.fillStyle);
          },
          stroke() {
            recordCoord(lastPathY, probeCtx.strokeStyle);
          },
          fillRect(_x: number, y: number, w: number, h: number) {
            if (w >= 380 && h >= 800) return; // ignore full-bleed background washes
            recordCoord(y, probeCtx.fillStyle);
          },
          clearRect() {},
          setTransform() {},
          translate() {},
          rotate() {},
          scale() {},
        };

        for (let f = 0; f < 24; f += 1) {
          renderer.render(probeCtx as unknown as CanvasRenderingContext2D, 33, f * 350, {
            colorScheme: scheme,
            opacity: 0.25,
          });
        }

        // Even at minimum slider opacity (0.25, applied once by CSS canvas.style.opacity),
        // internal stroke/fill alpha must stay vivid (>= 0.65) and cover both halves of 390x844.
        expect(maxAlpha).toBeGreaterThanOrEqual(0.65);
        expect(upperDraws).toBeGreaterThan(0);
        expect(lowerDraws).toBeGreaterThan(0);
      }
    }
  });
});

describe('live theme storage', () => {
  test('loads defaults safely when storage is empty, corrupt, or unavailable', () => {
    const storage = makeFixtureStorage();
    expect(loadLiveThemePreferences(storage)).toEqual(
      DEFAULT_LIVE_THEME_PREFERENCES
    );
    expect(loadLiveThemePreferences(null)).toEqual(DEFAULT_LIVE_THEME_PREFERENCES);

    storage.setItem(LIVE_THEME_STORAGE_KEY, '{broken json');
    expect(loadLiveThemePreferences(storage)).toEqual(
      DEFAULT_LIVE_THEME_PREFERENCES
    );

    storage.setItem(LIVE_THEME_STORAGE_KEY, '"just a string"');
    expect(loadLiveThemePreferences(storage)).toEqual(
      DEFAULT_LIVE_THEME_PREFERENCES
    );

    const throwingStorage: LiveThemeStorageLike = {
      getItem() {
        throw new Error('denied');
      },
      setItem() {
        throw new Error('denied');
      },
      removeItem() {
        throw new Error('denied');
      },
    };
    expect(loadLiveThemePreferences(throwingStorage)).toEqual(
      DEFAULT_LIVE_THEME_PREFERENCES
    );
    expect(() =>
      saveLiveThemePreferences(
        { enabled: true, themeId: 'laser-cat', opacity: 0.7 },
        throwingStorage
      )
    ).not.toThrow();
    expect(() => clearLiveThemePreferences(throwingStorage)).not.toThrow();
  });

  test('persists valid preferences under the exact storage key and validates fields', () => {
    const storage = makeFixtureStorage();
    const saved = saveLiveThemePreferences(
      { enabled: true, themeId: 'chai-rain', opacity: 0.65 },
      storage
    );
    expect(saved).toEqual({
      enabled: true,
      themeId: 'chai-rain',
      opacity: 0.65,
    });
    expect(storage.data.has(LIVE_THEME_STORAGE_KEY)).toBe(true);
    expect(LIVE_THEME_STORAGE_KEY).toBe('citycircle_live_theme_v1');
    expect(JSON.parse(storage.data.get(LIVE_THEME_STORAGE_KEY) as string)).toEqual(
      saved
    );
    expect(loadLiveThemePreferences(storage)).toEqual(saved);

    storage.setItem(
      LIVE_THEME_STORAGE_KEY,
      JSON.stringify({ enabled: true, themeId: 'invalid-theme', opacity: 0.6 })
    );
    expect(loadLiveThemePreferences(storage)).toEqual({
      enabled: false,
      themeId: 'none',
      opacity: 0.6,
    });

    storage.setItem(
      LIVE_THEME_STORAGE_KEY,
      JSON.stringify({ enabled: true, themeId: 'none', opacity: 0.6 })
    );
    expect(loadLiveThemePreferences(storage).enabled).toBe(false);

    clearLiveThemePreferences(storage);
    expect(storage.data.has(LIVE_THEME_STORAGE_KEY)).toBe(false);
  });

  test('clamps opacity into the supported range with safe numeric fallbacks', () => {
    expect(DEFAULT_LIVE_THEME_OPACITY).toBe(0.55);
    expect(MIN_LIVE_THEME_OPACITY).toBe(0.25);
    expect(MAX_LIVE_THEME_OPACITY).toBe(0.85);
    expect(clampLiveThemeOpacity(0)).toBe(0.25);
    expect(clampLiveThemeOpacity(-3)).toBe(0.25);
    expect(clampLiveThemeOpacity(0.55)).toBe(0.55);
    expect(clampLiveThemeOpacity(1)).toBe(0.85);
    expect(clampLiveThemeOpacity(99)).toBe(0.85);
    expect(clampLiveThemeOpacity(Number.NaN)).toBe(0.55);
    expect(clampLiveThemeOpacity(Number.POSITIVE_INFINITY)).toBe(0.55);
    expect(clampLiveThemeOpacity('0.5')).toBe(0.55);
    expect(
      normalizeLiveThemePreferences({
        enabled: true,
        themeId: 'it-hustle',
        opacity: 0.01,
      })
    ).toEqual({ enabled: true, themeId: 'it-hustle', opacity: 0.25 });
    expect(
      normalizeLiveThemePreferences({
        enabled: true,
        themeId: 'it-hustle',
        opacity: 10,
      })
    ).toEqual({ enabled: true, themeId: 'it-hustle', opacity: 0.85 });
  });
});

describe('LiveThemeCanvas behavior', () => {
  test('does not mount a canvas or schedule RAF when disabled or set to none', async () => {
    await renderCanvas({
      enabled: false,
      themeId: 'laser-cat',
    });
    expect(find('[data-testid="live-theme-canvas"]')).toBeNull();
    expect(rafRequests).toBe(0);
    expect(mockContext.stats.operations).toBe(0);

    await renderCanvas({ enabled: true, themeId: 'none' });
    expect(find('[data-testid="live-theme-canvas"]')).toBeNull();
    expect(rafRequests).toBe(0);
  });

  test('mounts a passive fixed canvas with capped DPR and runs a RAF loop', async () => {
    Object.defineProperty(happyWindow, 'devicePixelRatio', {
      configurable: true,
      writable: true,
      value: 3,
    });
    await renderCanvas({
      enabled: true,
      themeId: 'pixel-butterflies',
      opacity: 0.7,
      colorScheme: 'dark',
    });

    const canvas = find(
      '[data-testid="live-theme-canvas"]'
    ) as HTMLCanvasElement | null;
    expect(canvas).not.toBeNull();
    expect(canvas?.className).toContain('pointer-events-none');
    expect(canvas?.className).toContain('fixed');
    expect(canvas?.className).toContain('inset-0');
    expect(canvas?.className).toContain('z-0');
    expect(canvas?.getAttribute('aria-hidden')).toBe('true');
    expect(canvas?.style.opacity).toBe('0.7');
    expect(canvas?.width).toBe(1024 * MAX_CANVAS_DPR);
    expect(canvas?.height).toBe(768 * MAX_CANVAS_DPR);
    expect(rafRequests).toBe(1);

    await act(async () => {
      flushRaf(100);
    });
    expect(mockContext.stats.operations).toBeGreaterThan(0);
    expect(mockContext.stats.setTransforms).toBeGreaterThan(0);
    expect(rafCallbacks.size).toBe(1);

    // Huge frame gaps are clamped by the engine and keep rendering stable.
    await act(async () => {
      flushRaf(60_000);
    });
    expect(rafCallbacks.size).toBe(1);
  });

  test('pauses on visibilitychange hidden and resumes when visible', async () => {
    await renderCanvas({
      enabled: true,
      themeId: 'laser-cat',
      opacity: 0.55,
    });
    expect(rafRequests).toBe(1);
    expect(rafCallbacks.size).toBe(1);

    const doc = happyWindow.document;
    Object.defineProperty(doc, 'hidden', {
      configurable: true,
      get: () => true,
    });
    Object.defineProperty(doc, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    await act(async () => {
      doc.dispatchEvent(new happyWindow.Event('visibilitychange'));
    });
    expect(rafCancels).toBeGreaterThanOrEqual(1);
    expect(rafCallbacks.size).toBe(0);

    Object.defineProperty(doc, 'hidden', {
      configurable: true,
      get: () => false,
    });
    Object.defineProperty(doc, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    await act(async () => {
      doc.dispatchEvent(new happyWindow.Event('visibilitychange'));
    });
    expect(rafCallbacks.size).toBe(1);
  });

  test('renders one calm static frame and skips RAF under prefers-reduced-motion', async () => {
    happyWindow.matchMedia = ((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent() {
        return true;
      },
    })) as unknown as Window['matchMedia'];

    await renderCanvas({
      enabled: true,
      themeId: 'thunderstorm',
      opacity: 0.55,
    });

    expect(find('[data-testid="live-theme-canvas"]')).not.toBeNull();
    expect(rafRequests).toBe(0);
    expect(rafCallbacks.size).toBe(0);
    expect(mockContext.stats.operations).toBeGreaterThan(0);
    expect(mockContext.stats.clears).toBe(1);

    const operationsAfterStatic = mockContext.stats.operations;
    await act(async () => {
      happyWindow.dispatchEvent(
        new happyWindow.Event('pointermove', {
          bubbles: true,
        })
      );
    });
    expect(rafRequests).toBe(0);
    expect(mockContext.stats.operations).toBeGreaterThan(operationsAfterStatic);
  });
});

describe('LiveThemeProvider and LiveThemePicker integration', () => {
  test('keeps canvas and picker synced while persisting changes', async () => {
    happyWindow.localStorage.setItem(
      LIVE_THEME_STORAGE_KEY,
      JSON.stringify({
        enabled: false,
        themeId: 'none',
        opacity: 0.55,
      } satisfies LiveThemePreferences)
    );

    function Probe() {
      const theme = useLiveTheme();
      return h(
        'span',
        { 'data-testid': 'live-theme-probe' },
        `${theme.themeId}:${theme.enabled ? 'on' : 'off'}:${theme.opacity}`
      );
    }

    await renderElement(
      h(LiveThemeProvider, {
        children: [
          h(Probe, { key: 'probe' }),
          h(LiveThemeCanvas, { key: 'canvas' }),
          h(LiveThemePicker, { key: 'picker' }),
        ],
      })
    );

    expect(find('[data-testid="live-theme-picker"]')).not.toBeNull();
    expect(all('[role="radio"]')).toHaveLength(9);
    const offButton = find('[data-testid="live-theme-option-none"]');
    expect(offButton?.getAttribute('aria-checked')).toBe('true');
    expect(offButton?.textContent).toContain('Off (Pure Static)');
    expect(find('[data-testid="live-theme-canvas"]')).toBeNull();
    expect(find('[data-testid="live-theme-probe"]')?.textContent).toBe(
      'none:off:0.55'
    );
    expect(all('[data-live-preview]')).toHaveLength(8);

    await act(async () => {
      find('[data-testid="live-theme-option-laser-cat"]')?.click();
    });
    expect(find('[data-testid="live-theme-option-laser-cat"]')?.getAttribute('aria-checked')).toBe('true');
    expect(find('[data-testid="live-theme-probe"]')?.textContent).toBe(
      'laser-cat:on:0.55'
    );
    const canvas = find('[data-testid="live-theme-canvas"]');
    expect(canvas).not.toBeNull();
    expect(canvas?.getAttribute('data-live-theme')).toBe('laser-cat');
    expect(canvas?.style.opacity).toBe('0.55');
    expect(
      JSON.parse(
        happyWindow.localStorage.getItem(LIVE_THEME_STORAGE_KEY) as string
      )
    ).toEqual({ enabled: true, themeId: 'laser-cat', opacity: 0.55 });

    const slider = find('[data-testid="live-theme-opacity"]') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        happyWindow.HTMLInputElement.prototype,
        'value'
      )?.set;
      if (setter) setter.call(slider, '0.8');
      else slider.value = '0.8';
      slider.dispatchEvent(
        new happyWindow.Event('input', { bubbles: true }) as unknown as Event
      );
    });
    expect(find('[data-testid="live-theme-probe"]')?.textContent).toBe(
      'laser-cat:on:0.8'
    );
    expect(find('[data-testid="live-theme-canvas"]')?.style.opacity).toBe('0.8');
    expect(
      JSON.parse(
        happyWindow.localStorage.getItem(LIVE_THEME_STORAGE_KEY) as string
      )
    ).toEqual({ enabled: true, themeId: 'laser-cat', opacity: 0.8 });

    await act(async () => {
      find('[data-testid="live-theme-option-none"]')?.click();
    });
    expect(find('[data-testid="live-theme-canvas"]')).toBeNull();
    expect(find('[data-testid="live-theme-probe"]')?.textContent).toBe(
      'none:off:0.8'
    );
    expect(
      JSON.parse(
        happyWindow.localStorage.getItem(LIVE_THEME_STORAGE_KEY) as string
      )
    ).toEqual({ enabled: false, themeId: 'none', opacity: 0.8 });
  });

  test('external store setter updates persisted preferences and clamps opacity', () => {
    const updated = setLiveTheme('anime-clash');
    expect(updated.enabled).toBe(true);
    expect(updated.themeId).toBe('anime-clash');
    expect(
      JSON.parse(
        happyWindow.localStorage.getItem(LIVE_THEME_STORAGE_KEY) as string
      )
    ).toEqual(updated);

    saveLiveThemePreferences(
      { enabled: true, themeId: 'anime-clash', opacity: 0.9 },
      happyWindow.localStorage
    );
    expect(loadLiveThemePreferences(happyWindow.localStorage).opacity).toBe(0.85);
  });
});
