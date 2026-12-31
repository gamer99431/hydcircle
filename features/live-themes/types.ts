export type LiveThemeId =
  | 'bike-riders'
  | 'anime-clash'
  | 'pixel-butterflies'
  | 'laser-cat'
  | 'pixel-buddies'
  | 'chai-rain'
  | 'it-hustle'
  | 'thunderstorm';

export type LiveThemeRendererId = LiveThemeId;
export type LiveThemeSelection = LiveThemeId | 'none';

export type LiveThemeColorScheme = 'dark' | 'light';

export interface LiveThemeMeta {
  id: LiveThemeSelection;
  name: string;
  tagline: string;
  interactive?: boolean;
}

export interface LiveThemeRenderOptions {
  colorScheme?: LiveThemeColorScheme;
  opacity?: number;
  width?: number;
  height?: number;
  dpr?: number;
  reducedMotion?: boolean;
}

export interface LiveThemeRenderer {
  id: LiveThemeId;
  name: string;
  tagline: string;
  init(width: number, height: number, dpr: number): void;
  resize(width: number, height: number, dpr: number): void;
  onPointer?(x: number, y: number, pressed: boolean): void;
  render(
    ctx: CanvasRenderingContext2D,
    dtMs: number,
    elapsedMs: number,
    options: LiveThemeRenderOptions
  ): void;
}

export interface LiveThemePreferences {
  enabled: boolean;
  themeId: LiveThemeSelection;
  opacity: number;
}

export interface LiveThemeCanvasProps {
  enabled?: boolean;
  themeId?: LiveThemeSelection;
  opacity?: number;
  colorScheme?: LiveThemeColorScheme;
  className?: string;
}

export interface LiveThemeContextValue {
  preferences: LiveThemePreferences;
  enabled: boolean;
  themeId: LiveThemeSelection;
  opacity: number;
  isActive: boolean;
  setTheme: (themeId: LiveThemeSelection) => void;
  selectTheme: (themeId: LiveThemeSelection) => void;
  setThemeId: (themeId: LiveThemeSelection) => void;
  setEnabled: (enabled: boolean) => void;
  setOpacity: (opacity: number) => void;
  updatePreferences: (patch: Partial<LiveThemePreferences>) => void;
  setPreferences: (patch: Partial<LiveThemePreferences>) => void;
  resetPreferences: () => void;
}
