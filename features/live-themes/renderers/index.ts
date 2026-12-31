import type {
  LiveThemeMeta,
  LiveThemeRenderer,
  LiveThemeRendererId,
  LiveThemeSelection,
} from '../types';
import createBikeRidersRenderer from './bikeRiders';
import createAnimeClashRenderer from './animeClash';
import createPixelButterfliesRenderer from './pixelButterflies';
import createLaserCatRenderer from './laserCat';
import createPixelBuddiesRenderer from './pixelBuddies';
import createChaiRainRenderer from './chaiRain';
import createItHustleRenderer from './itHustle';
import createThunderstormRenderer from './thunderstorm';

export type LiveThemeFactory = () => LiveThemeRenderer;

export const LIVE_THEME_IDS = [
  'bike-riders',
  'anime-clash',
  'pixel-butterflies',
  'laser-cat',
  'pixel-buddies',
  'chai-rain',
  'it-hustle',
  'thunderstorm',
] as const satisfies readonly LiveThemeRendererId[];

export const LIVE_THEME_REGISTRY: Record<LiveThemeRendererId, LiveThemeFactory> = {
  'bike-riders': createBikeRidersRenderer,
  'anime-clash': createAnimeClashRenderer,
  'pixel-butterflies': createPixelButterfliesRenderer,
  'laser-cat': createLaserCatRenderer,
  'pixel-buddies': createPixelBuddiesRenderer,
  'chai-rain': createChaiRainRenderer,
  'it-hustle': createItHustleRenderer,
  thunderstorm: createThunderstormRenderer,
};

export const LIVE_THEME_FACTORIES = LIVE_THEME_REGISTRY;
export const LIVE_THEME_RENDERERS = LIVE_THEME_REGISTRY;
export const renderers = LIVE_THEME_REGISTRY;

const INTERACTIVE_IDS = new Set<LiveThemeRendererId>([
  'bike-riders',
  'anime-clash',
  'pixel-butterflies',
  'laser-cat',
  'pixel-buddies',
  'chai-rain',
  'it-hustle',
  'thunderstorm',
]);

export const OFF_LIVE_THEME_META: LiveThemeMeta = {
  id: 'none',
  name: 'Off (Pure Static)',
  tagline: 'No canvas, no animation, zero GPU usage',
  interactive: false,
};

export const LIVE_THEME_METADATA: LiveThemeMeta[] = LIVE_THEME_IDS.map(
  (id) => {
    const renderer = LIVE_THEME_REGISTRY[id]();
    return {
      id,
      name: renderer.name,
      tagline: renderer.tagline,
      interactive: INTERACTIVE_IDS.has(id),
    };
  }
);

export const LIVE_THEME_META: Record<LiveThemeSelection, LiveThemeMeta> = {
  none: OFF_LIVE_THEME_META,
  ...Object.fromEntries(
    LIVE_THEME_METADATA.map((meta) => [meta.id, meta])
  ) as Record<LiveThemeRendererId, LiveThemeMeta>,
};

export const LIVE_THEMES = LIVE_THEME_METADATA;
export const LIVE_THEME_META_LIST = LIVE_THEME_METADATA;
export const LIVE_THEME_OPTIONS: LiveThemeMeta[] = [
  OFF_LIVE_THEME_META,
  ...LIVE_THEME_METADATA,
];

export default LIVE_THEME_REGISTRY;

export function isLiveThemeRendererId(
  value: unknown
): value is LiveThemeRendererId {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(LIVE_THEME_REGISTRY, value)
  );
}

export function isLiveThemeId(value: unknown): value is LiveThemeSelection {
  return value === 'none' || isLiveThemeRendererId(value);
}

export const isLiveThemeSelection = isLiveThemeId;

export function createLiveThemeRenderer(
  themeId: LiveThemeSelection | string | null | undefined
): LiveThemeRenderer | null {
  if (!isLiveThemeRendererId(themeId)) return null;
  return LIVE_THEME_REGISTRY[themeId]();
}

export const getLiveThemeRenderer = createLiveThemeRenderer;

export function getLiveThemeMeta(
  themeId: LiveThemeSelection | string
): LiveThemeMeta {
  if (isLiveThemeId(themeId)) return LIVE_THEME_META[themeId];
  return OFF_LIVE_THEME_META;
}

export {
  createBikeRidersRenderer,
  createAnimeClashRenderer,
  createPixelButterfliesRenderer,
  createLaserCatRenderer,
  createPixelBuddiesRenderer,
  createChaiRainRenderer,
  createItHustleRenderer,
  createThunderstormRenderer,
};

export {
  createBikeRidersRenderer as createBikeRiders,
  createAnimeClashRenderer as createAnimeClash,
  createPixelButterfliesRenderer as createPixelButterflies,
  createLaserCatRenderer as createLaserCat,
  createPixelBuddiesRenderer as createPixelBuddies,
  createChaiRainRenderer as createChaiRain,
  createItHustleRenderer as createItHustle,
  createThunderstormRenderer as createThunderstorm,
};

export {
  default as bikeRidersRenderer,
  createBikeRidersRenderer as bikeRidersRendererFactory,
} from './bikeRiders';
export {
  default as animeClashRenderer,
  createAnimeClashRenderer as animeClashRendererFactory,
} from './animeClash';
export {
  default as pixelButterfliesRenderer,
  createPixelButterfliesRenderer as pixelButterfliesRendererFactory,
} from './pixelButterflies';
export {
  default as laserCatRenderer,
  createLaserCatRenderer as laserCatRendererFactory,
} from './laserCat';
export {
  default as pixelBuddiesRenderer,
  createPixelBuddiesRenderer as pixelBuddiesRendererFactory,
} from './pixelBuddies';
export {
  default as chaiRainRenderer,
  createChaiRainRenderer as chaiRainRendererFactory,
} from './chaiRain';
export {
  default as itHustleRenderer,
  createItHustleRenderer as itHustleRendererFactory,
} from './itHustle';
export {
  default as thunderstormRenderer,
  createThunderstormRenderer as thunderstormRendererFactory,
} from './thunderstorm';

export { MAX_LIGHTNING_FLASH_ALPHA, getLightningFlashAlpha } from './thunderstorm';
