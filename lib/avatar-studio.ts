// Pure, XSS-safe Option 3 (Modern Anime / Cel-Shaded Webtoon) Avatar Studio Engine

export type AvatarBaseModel = 'male' | 'female';
export type AvatarBodyType = 'slim' | 'athletic' | 'broad';
export type AvatarSkinToneId =
  | 'ivory'
  | 'honey'
  | 'tan'
  | 'caramel'
  | 'bronze'
  | 'espresso';
export type AvatarHairStyleId =
  | 'spiky'
  | 'side_part'
  | 'curtains'
  | 'curly_fade'
  | 'top_bun'
  | 'long_straight'
  | 'bob_cut'
  | 'high_ponytail'
  | 'wavy_layers'
  | 'twin_braids';
export type AvatarHairColorId =
  | 'jet_black'
  | 'espresso'
  | 'chestnut'
  | 'auburn'
  | 'slate'
  | 'indigo'
  | 'burgundy'
  | 'platinum';
export type AvatarBeardStyleId =
  | 'none'
  | 'stubble'
  | 'mustache'
  | 'goatee'
  | 'full_beard';
export type AvatarOutfitStyleId =
  | 'tech_hoodie'
  | 'chai_tee'
  | 'gamer_jacket'
  | 'kurta_kurti'
  | 'blazer'
  | 'streetwear';
export type AvatarOutfitColorId =
  | 'violet'
  | 'charcoal'
  | 'coral'
  | 'gold'
  | 'mint'
  | 'navy'
  | 'crimson'
  | 'cream';
export type AvatarAccessoryId =
  | 'none'
  | 'glasses'
  | 'headset'
  | 'headphones';
export type AvatarBgColorId =
  | 'violet'
  | 'gold'
  | 'coral'
  | 'mint'
  | 'indigo'
  | 'plum';

export interface AvatarConfig {
  v: 1;
  baseModel: AvatarBaseModel;
  bodyType: AvatarBodyType;
  skinTone: AvatarSkinToneId;
  hairStyle: AvatarHairStyleId;
  hairColor: AvatarHairColorId;
  beardStyle: AvatarBeardStyleId;
  outfitStyle: AvatarOutfitStyleId;
  outfitColor: AvatarOutfitColorId;
  accessory: AvatarAccessoryId;
  bgColor: AvatarBgColorId;
}

export const BODY_TYPES: readonly {
  id: AvatarBodyType;
  label: string;
  subtitle: string;
}[] = [
  { id: 'slim', label: 'Slim', subtitle: 'Lean frame' },
  { id: 'athletic', label: 'Athletic', subtitle: 'Balanced build' },
  { id: 'broad', label: 'Broad / Curvy', subtitle: 'Fuller silhouette' },
] as const;

export const SKIN_TONES: Record<
  AvatarSkinToneId,
  { label: string; base: string; shadow: string; deep: string; blush: string }
> = {
  ivory: {
    label: 'Warm Ivory',
    base: '#f6d8c0',
    shadow: '#e2b696',
    deep: '#b88564',
    blush: '#ee958b',
  },
  honey: {
    label: 'Golden Honey',
    base: '#eab993',
    shadow: '#cf956b',
    deep: '#9f6843',
    blush: '#e37e73',
  },
  tan: {
    label: 'Deccan Tan',
    base: '#d89d72',
    shadow: '#b8794d',
    deep: '#87512d',
    blush: '#cf6b60',
  },
  caramel: {
    label: 'Warm Caramel',
    base: '#c18053',
    shadow: '#9d5f36',
    deep: '#6e3d1c',
    blush: '#b8564f',
  },
  bronze: {
    label: 'Rich Bronze',
    base: '#9f623c',
    shadow: '#7c4726',
    deep: '#532b13',
    blush: '#9c4542',
  },
  espresso: {
    label: 'Deep Espresso',
    base: '#754429',
    shadow: '#572f19',
    deep: '#381c0c',
    blush: '#7d3435',
  },
};

export const HAIR_STYLES: readonly {
  id: AvatarHairStyleId;
  label: string;
  recommendedFor?: AvatarBaseModel;
}[] = [
  { id: 'spiky', label: 'Anime Spikes', recommendedFor: 'male' },
  { id: 'side_part', label: 'Side Part', recommendedFor: 'male' },
  { id: 'curtains', label: 'Curtain Bangs', recommendedFor: 'male' },
  { id: 'curly_fade', label: 'Curly Fade', recommendedFor: 'male' },
  { id: 'top_bun', label: 'Top Bun', recommendedFor: 'male' },
  { id: 'long_straight', label: 'Long Straight', recommendedFor: 'female' },
  { id: 'bob_cut', label: 'Layered Bob', recommendedFor: 'female' },
  { id: 'high_ponytail', label: 'High Ponytail', recommendedFor: 'female' },
  { id: 'wavy_layers', label: 'Wavy Wolf Cut', recommendedFor: 'female' },
  { id: 'twin_braids', label: 'Side Braids', recommendedFor: 'female' },
] as const;

export const HAIR_COLORS: Record<
  AvatarHairColorId,
  { label: string; base: string; shadow: string; highlight: string }
> = {
  jet_black: {
    label: 'Jet Black',
    base: '#1f2028',
    shadow: '#111218',
    highlight: '#46495c',
  },
  espresso: {
    label: 'Espresso',
    base: '#33221b',
    shadow: '#1e130e',
    highlight: '#5e4236',
  },
  chestnut: {
    label: 'Chestnut',
    base: '#5a3625',
    shadow: '#3b2115',
    highlight: '#87573f',
  },
  auburn: {
    label: 'Auburn',
    base: '#8c3b2b',
    shadow: '#5e2318',
    highlight: '#bd5c48',
  },
  slate: {
    label: 'Silver Slate',
    base: '#5c667a',
    shadow: '#3d4554',
    highlight: '#8e9ab0',
  },
  indigo: {
    label: 'Anime Indigo',
    base: '#3730a3',
    shadow: '#1e1b4b',
    highlight: '#6366f1',
  },
  burgundy: {
    label: 'Burgundy',
    base: '#701a45',
    shadow: '#470d2a',
    highlight: '#a8326d',
  },
  platinum: {
    label: 'Platinum',
    base: '#cbd5e1',
    shadow: '#94a3b8',
    highlight: '#f8fafc',
  },
};

export const BEARD_STYLES: readonly {
  id: AvatarBeardStyleId;
  label: string;
}[] = [
  { id: 'none', label: 'Clean Shaven' },
  { id: 'stubble', label: 'Light Stubble' },
  { id: 'mustache', label: 'Mustache' },
  { id: 'goatee', label: 'Goatee' },
  { id: 'full_beard', label: 'Full Beard' },
] as const;

export const OUTFIT_STYLES: readonly {
  id: AvatarOutfitStyleId;
  label: string;
}[] = [
  { id: 'tech_hoodie', label: 'Tech Hoodie' },
  { id: 'chai_tee', label: 'Irani Chai Tee' },
  { id: 'gamer_jacket', label: 'Gamer Jacket' },
  { id: 'kurta_kurti', label: 'Kurta / Kurti' },
  { id: 'blazer', label: 'Founder Blazer' },
  { id: 'streetwear', label: 'Streetwear Shirt' },
] as const;

export const OUTFIT_COLORS: Record<
  AvatarOutfitColorId,
  { label: string; primary: string; secondary: string; accent: string }
> = {
  violet: {
    label: 'Royal Violet',
    primary: '#5b21b6',
    secondary: '#3b0764',
    accent: '#c4b5fd',
  },
  charcoal: {
    label: 'Obsidian',
    primary: '#272935',
    secondary: '#161821',
    accent: '#94a3b8',
  },
  coral: {
    label: 'Terracotta',
    primary: '#c2410c',
    secondary: '#7c2d12',
    accent: '#fdba74',
  },
  gold: {
    label: 'Deccan Gold',
    primary: '#b45309',
    secondary: '#78350f',
    accent: '#fde68a',
  },
  mint: {
    label: 'Emerald Pine',
    primary: '#047857',
    secondary: '#064e3b',
    accent: '#6ee7b7',
  },
  navy: {
    label: 'Cyber Navy',
    primary: '#1d4ed8',
    secondary: '#1e3a8a',
    accent: '#93c5fd',
  },
  crimson: {
    label: 'Berry Crimson',
    primary: '#be123c',
    secondary: '#881337',
    accent: '#fda4af',
  },
  cream: {
    label: 'Sandstone',
    primary: '#e7dccb',
    secondary: '#c5b49a',
    accent: '#78350f',
  },
};

export const ACCESSORIES: readonly {
  id: AvatarAccessoryId;
  label: string;
}[] = [
  { id: 'none', label: 'None' },
  { id: 'glasses', label: 'Tech Glasses' },
  { id: 'headset', label: 'Gaming Headset' },
  { id: 'headphones', label: 'Neck Headphones' },
] as const;

export const BG_COLORS: Record<
  AvatarBgColorId,
  { label: string; inner: string; outer: string }
> = {
  violet: { label: 'Midnight Violet', inner: '#6d28d9', outer: '#2e1065' },
  gold: { label: 'Deccan Gold', inner: '#eab308', outer: '#854d0e' },
  coral: { label: 'Warm Coral', inner: '#f97352', outer: '#9a3412' },
  mint: { label: 'Pine Mint', inner: '#10b981', outer: '#065f46' },
  indigo: { label: 'Cyber Indigo', inner: '#4f46e5', outer: '#1e1b4b' },
  plum: { label: 'Sunset Plum', inner: '#db2777', outer: '#500724' },
};

export const DEFAULT_MALE_AVATAR_CONFIG: AvatarConfig = {
  v: 1,
  baseModel: 'male',
  bodyType: 'athletic',
  skinTone: 'tan',
  hairStyle: 'spiky',
  hairColor: 'jet_black',
  beardStyle: 'stubble',
  outfitStyle: 'tech_hoodie',
  outfitColor: 'violet',
  accessory: 'glasses',
  bgColor: 'violet',
};

export const DEFAULT_FEMALE_AVATAR_CONFIG: AvatarConfig = {
  v: 1,
  baseModel: 'female',
  bodyType: 'athletic',
  skinTone: 'honey',
  hairStyle: 'wavy_layers',
  hairColor: 'espresso',
  beardStyle: 'none',
  outfitStyle: 'kurta_kurti',
  outfitColor: 'coral',
  accessory: 'headphones',
  bgColor: 'gold',
};

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = DEFAULT_MALE_AVATAR_CONFIG;

function isKey<T extends Record<string, unknown>>(
  obj: T,
  key: unknown
): key is keyof T {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);
}

const VALID_BASE_MODELS = new Set<AvatarBaseModel>(['male', 'female']);
const VALID_BODY_TYPES = new Set<AvatarBodyType>(['slim', 'athletic', 'broad']);
const VALID_HAIR_STYLES = new Set<AvatarHairStyleId>(
  HAIR_STYLES.map((h) => h.id)
);
const VALID_BEARD_STYLES = new Set<AvatarBeardStyleId>(
  BEARD_STYLES.map((b) => b.id)
);
const VALID_OUTFIT_STYLES = new Set<AvatarOutfitStyleId>(
  OUTFIT_STYLES.map((o) => o.id)
);
const VALID_ACCESSORIES = new Set<AvatarAccessoryId>(
  ACCESSORIES.map((a) => a.id)
);

export function sanitizeAvatarConfig(input: unknown): AvatarConfig {
  const raw =
    input && typeof input === 'object'
      ? (input as Record<string, unknown>)
      : {};

  const baseModel: AvatarBaseModel = VALID_BASE_MODELS.has(
    raw.baseModel as AvatarBaseModel
  )
    ? (raw.baseModel as AvatarBaseModel)
    : 'male';

  const fallback =
    baseModel === 'female'
      ? DEFAULT_FEMALE_AVATAR_CONFIG
      : DEFAULT_MALE_AVATAR_CONFIG;

  return {
    v: 1,
    baseModel,
    bodyType: VALID_BODY_TYPES.has(raw.bodyType as AvatarBodyType)
      ? (raw.bodyType as AvatarBodyType)
      : fallback.bodyType,
    skinTone: isKey(SKIN_TONES, raw.skinTone)
      ? raw.skinTone
      : fallback.skinTone,
    hairStyle: VALID_HAIR_STYLES.has(raw.hairStyle as AvatarHairStyleId)
      ? (raw.hairStyle as AvatarHairStyleId)
      : fallback.hairStyle,
    hairColor: isKey(HAIR_COLORS, raw.hairColor)
      ? raw.hairColor
      : fallback.hairColor,
    beardStyle: VALID_BEARD_STYLES.has(raw.beardStyle as AvatarBeardStyleId)
      ? (raw.beardStyle as AvatarBeardStyleId)
      : fallback.beardStyle,
    outfitStyle: VALID_OUTFIT_STYLES.has(raw.outfitStyle as AvatarOutfitStyleId)
      ? (raw.outfitStyle as AvatarOutfitStyleId)
      : fallback.outfitStyle,
    outfitColor: isKey(OUTFIT_COLORS, raw.outfitColor)
      ? raw.outfitColor
      : fallback.outfitColor,
    accessory: VALID_ACCESSORIES.has(raw.accessory as AvatarAccessoryId)
      ? (raw.accessory as AvatarAccessoryId)
      : fallback.accessory,
    bgColor: isKey(BG_COLORS, raw.bgColor) ? raw.bgColor : fallback.bgColor,
  };
}

function toBase64Url(json: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(json, 'utf8')
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
  }
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded: string): string {
  const padded =
    encoded.replace(/-/g, '+').replace(/_/g, '/') +
    '==='.slice((encoded.length + 3) % 4);
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(padded, 'base64').toString('utf8');
  }
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeAvatarConfig(config: AvatarConfig): string {
  const clean = sanitizeAvatarConfig(config);
  return toBase64Url(JSON.stringify(clean));
}

export function decodeAvatarConfig(
  raw: string | null | undefined
): AvatarConfig | null {
  if (!raw || typeof raw !== 'string' || raw.length > 1200) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(raw)) return null;
  try {
    const parsed = JSON.parse(fromBase64Url(raw)) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    return sanitizeAvatarConfig(parsed);
  } catch {
    return null;
  }
}

export function getAvatarStudioUrl(config: AvatarConfig): string {
  return `/api/avatar?c=${encodeAvatarConfig(config)}`;
}

export function getAvatarInlineDataUrl(config: AvatarConfig): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    renderAnimeAvatarSvg(config)
  )}`;
}

export function parseAvatarConfigFromUrl(
  url: string | null | undefined
): AvatarConfig | null {
  if (!url) return null;
  const idx = url.indexOf('/api/avatar?');
  if (idx === -1) return null;
  const queryStr = url.slice(idx + '/api/avatar?'.length);
  const params = new URLSearchParams(queryStr);
  return decodeAvatarConfig(params.get('c'));
}

export function randomAvatarConfig(
  preferredModel?: AvatarBaseModel
): AvatarConfig {
  const pick = <T,>(arr: readonly T[]): T =>
    arr[Math.floor(Math.random() * arr.length)];

  const baseModel: AvatarBaseModel =
    preferredModel ?? (Math.random() < 0.5 ? 'male' : 'female');

  const modelHairPool = HAIR_STYLES.filter(
    (h) => !h.recommendedFor || h.recommendedFor === baseModel
  );
  const beardPool: readonly AvatarBeardStyleId[] =
    baseModel === 'male'
      ? ['none', 'stubble', 'mustache', 'goatee', 'full_beard']
      : ['none'];

  return {
    v: 1,
    baseModel,
    bodyType: pick(['slim', 'athletic', 'broad'] as const),
    skinTone: pick(Object.keys(SKIN_TONES) as AvatarSkinToneId[]),
    hairStyle: pick(modelHairPool).id,
    hairColor: pick(Object.keys(HAIR_COLORS) as AvatarHairColorId[]),
    beardStyle: pick(beardPool),
    outfitStyle: pick(OUTFIT_STYLES).id,
    outfitColor: pick(Object.keys(OUTFIT_COLORS) as AvatarOutfitColorId[]),
    accessory: pick(ACCESSORIES).id,
    bgColor: pick(Object.keys(BG_COLORS) as AvatarBgColorId[]),
  };
}

export function getFallbackIconForConfig(config: AvatarConfig): string {
  if (config.accessory === 'headset' || config.outfitStyle === 'gamer_jacket') {
    return '🎮';
  }
  if (config.outfitStyle === 'chai_tee') return '☕';
  if (config.outfitStyle === 'tech_hoodie' || config.accessory === 'glasses') {
    return '💻';
  }
  return config.baseModel === 'female' ? '🦉' : '🚀';
}

/**
 * Pure, deterministic cel-shaded Modern Anime SVG character renderer (`256x256`).
 * Zero unvalidated strings ever enter SVG output.
 */
export function renderAnimeAvatarSvg(input: AvatarConfig): string {
  const cfg = sanitizeAvatarConfig(input);
  const skin = SKIN_TONES[cfg.skinTone];
  const hair = HAIR_COLORS[cfg.hairColor];
  const outfit = OUTFIT_COLORS[cfg.outfitColor];
  const bg = BG_COLORS[cfg.bgColor];
  const ink = '#191724';

  // Body-type silhouette proportions
  const shoulderHalf =
    cfg.bodyType === 'slim' ? 66 : cfg.bodyType === 'broad' ? 94 : 80;
  const neckHalf =
    cfg.bodyType === 'slim' ? 16 : cfg.bodyType === 'broad' ? 22 : 19;
  const torsoTopY = cfg.bodyType === 'broad' ? 182 : 185;
  const leftShoulderX = 128 - shoulderHalf;
  const rightShoulderX = 128 + shoulderHalf;

  // Base model facial contour
  const jawPath =
    cfg.baseModel === 'female'
      ? 'M 83 102 C 83 142 103 166 128 168 C 153 166 173 142 173 102 C 173 67 154 54 128 54 C 102 54 83 67 83 102 Z'
      : 'M 81 100 C 81 138 97 166 128 170 C 159 166 175 138 175 100 C 175 66 155 53 128 53 C 101 53 81 66 81 100 Z';

  // Back hair layer (behind head & shoulders)
  let backHairSvg = '';
  if (cfg.hairStyle === 'long_straight') {
    backHairSvg = `
      <path d="M 72 95 C 68 150 68 215 76 248 L 180 248 C 188 215 188 150 184 95 C 180 54 156 42 128 42 C 100 42 76 54 72 95 Z" fill="${hair.shadow}" stroke="${ink}" stroke-width="3.5"/>
      <path d="M 77 96 C 75 148 76 210 82 244 L 174 244 C 180 210 181 148 179 96 Z" fill="${hair.base}"/>
    `;
  } else if (cfg.hairStyle === 'wavy_layers') {
    backHairSvg = `
      <path d="M 70 98 C 60 135 66 168 58 196 C 68 205 78 215 84 226 L 172 226 C 178 215 188 205 198 196 C 190 168 196 135 186 98 C 180 52 155 42 128 42 C 101 42 76 52 70 98 Z" fill="${hair.base}" stroke="${ink}" stroke-width="3.5" stroke-linejoin="round"/>
    `;
  } else if (cfg.hairStyle === 'bob_cut') {
    backHairSvg = `
      <path d="M 73 96 C 67 136 71 168 85 180 L 171 180 C 185 168 189 136 183 96 C 178 54 155 43 128 43 C 101 43 78 54 73 96 Z" fill="${hair.base}" stroke="${ink}" stroke-width="3.5"/>
    `;
  } else if (cfg.hairStyle === 'high_ponytail') {
    backHairSvg = `
      <path d="M 148 44 C 182 34 206 64 198 116 C 194 142 184 162 173 175 C 175 146 176 118 166 94 Z" fill="${hair.base}" stroke="${ink}" stroke-width="3.5" stroke-linejoin="round"/>
      <circle cx="152" cy="52" r="10" fill="${outfit.primary}" stroke="${ink}" stroke-width="3"/>
    `;
  } else if (cfg.hairStyle === 'top_bun') {
    backHairSvg = `
      <circle cx="128" cy="34" r="20" fill="${hair.base}" stroke="${ink}" stroke-width="3.5"/>
      <path d="M 114 38 C 122 30 134 30 142 38" fill="none" stroke="${hair.highlight}" stroke-width="3" stroke-linecap="round"/>
    `;
  } else if (cfg.hairStyle === 'twin_braids') {
    backHairSvg = `
      <g fill="${hair.base}" stroke="${ink}" stroke-width="3.2">
        <ellipse cx="78" cy="156" rx="11" ry="14"/>
        <ellipse cx="75" cy="178" rx="10" ry="13"/>
        <ellipse cx="73" cy="198" rx="9" ry="12"/>
        <ellipse cx="178" cy="156" rx="11" ry="14"/>
        <ellipse cx="181" cy="178" rx="10" ry="13"/>
        <ellipse cx="183" cy="198" rx="9" ry="12"/>
      </g>
      <circle cx="72" cy="212" r="5" fill="${outfit.primary}" stroke="${ink}" stroke-width="2.5"/>
      <circle cx="184" cy="212" r="5" fill="${outfit.primary}" stroke="${ink}" stroke-width="2.5"/>
    `;
  }

  // Torso & Outfit Layers
  const baseTorsoPath = `M ${leftShoulderX} 256 L ${leftShoulderX + 8} ${
    torsoTopY + 18
  } C ${leftShoulderX + 18} ${torsoTopY + 2} ${128 - neckHalf - 10} ${torsoTopY} ${
    128 - neckHalf
  } ${torsoTopY} L ${128 + neckHalf} ${torsoTopY} C ${
    128 + neckHalf + 10
  } ${torsoTopY} ${rightShoulderX - 18} ${torsoTopY + 2} ${
    rightShoulderX - 8
  } ${torsoTopY + 18} L ${rightShoulderX} 256 Z`;

  let outfitDetailSvg = '';
  if (cfg.outfitStyle === 'tech_hoodie') {
    outfitDetailSvg = `
      <path d="${baseTorsoPath}" fill="${outfit.primary}" stroke="${ink}" stroke-width="3.5"/>
      <path d="M ${128 - neckHalf - 16} ${torsoTopY + 4} C ${128 - 28} ${
      torsoTopY + 34
    } ${128 + 28} ${torsoTopY + 34} ${128 + neckHalf + 16} ${
      torsoTopY + 4
    } L ${128 + neckHalf + 26} ${torsoTopY + 22} C ${128 + 30} ${
      torsoTopY + 48
    } ${128 - 30} ${torsoTopY + 48} ${128 - neckHalf - 26} ${
      torsoTopY + 22
    } Z" fill="${outfit.secondary}" stroke="${ink}" stroke-width="3"/>
      <line x1="114" y1="${torsoTopY + 26}" x2="112" y2="250" stroke="${
      outfit.accent
    }" stroke-width="3.2" stroke-linecap="round"/>
      <line x1="142" y1="${torsoTopY + 26}" x2="144" y2="250" stroke="${
      outfit.accent
    }" stroke-width="3.2" stroke-linecap="round"/>
    `;
  } else if (cfg.outfitStyle === 'chai_tee') {
    outfitDetailSvg = `
      <path d="${baseTorsoPath}" fill="${outfit.primary}" stroke="${ink}" stroke-width="3.5"/>
      <path d="M ${128 - neckHalf - 4} ${torsoTopY} Q 128 ${
      torsoTopY + 28
    } ${128 + neckHalf + 4} ${torsoTopY}" fill="none" stroke="${
      outfit.secondary
    }" stroke-width="6" stroke-linecap="round"/>
      <g transform="translate(115, 214)">
        <path d="M 4 6 L 22 6 L 19 24 L 7 24 Z" fill="#fde68a" stroke="${ink}" stroke-width="2.4"/>
        <path d="M 22 9 C 27 9 27 18 21 18" fill="none" stroke="#fde68a" stroke-width="2.4"/>
        <path d="M 10 2 Q 12 -3 10 -6 M 16 2 Q 18 -3 16 -6" fill="none" stroke="${
          outfit.accent
        }" stroke-width="2" stroke-linecap="round"/>
      </g>
    `;
  } else if (cfg.outfitStyle === 'gamer_jacket') {
    outfitDetailSvg = `
      <path d="${baseTorsoPath}" fill="${outfit.secondary}" stroke="${ink}" stroke-width="3.5"/>
      <path d="M ${leftShoulderX + 14} ${torsoTopY + 14} L ${
      128 - 18
    } 256 L ${leftShoulderX} 256 Z" fill="${outfit.primary}"/>
      <path d="M ${rightShoulderX - 14} ${torsoTopY + 14} L ${
      128 + 18
    } 256 L ${rightShoulderX} 256 Z" fill="${outfit.primary}"/>
      <path d="M ${128 - neckHalf - 8} ${torsoTopY - 6} L ${
      128 - 10
    } 256 L ${128 + 10} 256 L ${128 + neckHalf + 8} ${
      torsoTopY - 6
    } Z" fill="${outfit.primary}" stroke="${ink}" stroke-width="3"/>
      <line x1="128" y1="${torsoTopY + 12}" x2="128" y2="256" stroke="${
      outfit.accent
    }" stroke-width="3"/>
    `;
  } else if (cfg.outfitStyle === 'kurta_kurti') {
    outfitDetailSvg = `
      <path d="${baseTorsoPath}" fill="${outfit.primary}" stroke="${ink}" stroke-width="3.5"/>
      <path d="M ${128 - neckHalf - 5} ${torsoTopY - 4} L 128 ${
      torsoTopY + 22
    } L ${128 + neckHalf + 5} ${torsoTopY - 4}" fill="${
      outfit.secondary
    }" stroke="${ink}" stroke-width="3"/>
      <rect x="122" y="${torsoTopY + 18}" width="12" height="38" rx="4" fill="${
      outfit.secondary
    }" stroke="${outfit.accent}" stroke-width="2"/>
      <circle cx="128" cy="${torsoTopY + 28}" r="2.2" fill="${outfit.accent}"/>
      <circle cx="128" cy="${torsoTopY + 40}" r="2.2" fill="${outfit.accent}"/>
    `;
  } else if (cfg.outfitStyle === 'blazer') {
    outfitDetailSvg = `
      <path d="${baseTorsoPath}" fill="${outfit.secondary}" stroke="${ink}" stroke-width="3.5"/>
      <polygon points="${128 - neckHalf},${torsoTopY} 128,252 ${
      128 + neckHalf
    },${torsoTopY}" fill="#f8fafc" stroke="${ink}" stroke-width="2.5"/>
      <polygon points="${128 - neckHalf - 12},${torsoTopY + 2} ${
      128 - neckHalf
    },${torsoTopY} 122,252 104,226" fill="${outfit.primary}" stroke="${ink}" stroke-width="2.8"/>
      <polygon points="${128 + neckHalf + 12},${torsoTopY + 2} ${
      128 + neckHalf
    },${torsoTopY} 134,252 152,226" fill="${outfit.primary}" stroke="${ink}" stroke-width="2.8"/>
    `;
  } else {
    // streetwear layered overshirt
    outfitDetailSvg = `
      <path d="${baseTorsoPath}" fill="${outfit.primary}" stroke="${ink}" stroke-width="3.5"/>
      <polygon points="${128 - neckHalf + 2},${torsoTopY} 112,256 144,256 ${
      128 + neckHalf - 2
    },${torsoTopY}" fill="#f1f5f9" stroke="${ink}" stroke-width="2.5"/>
      <rect x="${128 + 20}" y="218" width="22" height="22" rx="4" fill="${
      outfit.secondary
    }" stroke="${ink}" stroke-width="2.4"/>
    `;
  }

  // Neck headphones accessory (sits over collar)
  let neckAccessorySvg = '';
  if (cfg.accessory === 'headphones') {
    neckAccessorySvg = `
      <path d="M 96 ${torsoTopY + 4} C 96 ${torsoTopY + 30} 160 ${
      torsoTopY + 30
    } 160 ${torsoTopY + 4}" fill="none" stroke="#1e293b" stroke-width="7" stroke-linecap="round"/>
      <ellipse cx="99" cy="${torsoTopY + 12}" rx="12" ry="15" fill="${
      outfit.accent
    }" stroke="${ink}" stroke-width="3"/>
      <ellipse cx="157" cy="${torsoTopY + 12}" rx="12" ry="15" fill="${
      outfit.accent
    }" stroke="${ink}" stroke-width="3"/>
    `;
  }

  // Beard / facial hair layer
  let beardSvg = '';
  if (cfg.beardStyle === 'stubble') {
    beardSvg = `
      <path d="M 88 126 C 92 154 108 167 128 169 C 148 167 164 154 168 126 C 162 146 148 156 128 157 C 108 156 94 146 88 126 Z" fill="${hair.base}" fill-opacity="0.32"/>
      <path d="M 111 140 Q 128 134 145 140" fill="none" stroke="${hair.base}" stroke-opacity="0.4" stroke-width="3.5" stroke-linecap="round"/>
    `;
  } else if (cfg.beardStyle === 'mustache') {
    beardSvg = `
      <path d="M 109 140 C 115 133 123 134 128 137 C 133 134 141 133 147 140 C 141 142 133 141 128 139 C 123 141 115 142 109 140 Z" fill="${hair.base}" stroke="${ink}" stroke-width="2"/>
    `;
  } else if (cfg.beardStyle === 'goatee') {
    beardSvg = `
      <path d="M 110 140 C 116 133 123 134 128 137 C 133 134 140 133 146 140 C 140 142 133 141 128 139 C 123 141 116 142 110 140 Z" fill="${hair.base}" stroke="${ink}" stroke-width="1.8"/>
      <path d="M 114 156 C 118 168 138 168 142 156 C 137 161 119 161 114 156 Z" fill="${hair.base}" stroke="${ink}" stroke-width="2"/>
    `;
  } else if (cfg.beardStyle === 'full_beard') {
    beardSvg = `
      <path d="M 83 116 C 85 152 103 172 128 173 C 153 172 171 152 173 116 L 166 116 C 162 140 149 152 142 149 C 138 140 118 140 114 149 C 107 152 94 140 90 116 Z" fill="${hair.base}" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M 109 140 C 116 133 123 134 128 137 C 133 134 140 133 147 140" fill="none" stroke="${hair.shadow}" stroke-width="4" stroke-linecap="round"/>
    `;
  }

  // Front hair / bangs layer
  let frontHairSvg = '';
  if (cfg.hairStyle === 'spiky') {
    frontHairSvg = `
      <path d="M 76 108 C 72 80 82 52 104 42 L 98 32 L 118 39 L 130 26 L 142 38 L 164 31 L 157 44 C 176 55 183 80 179 108 C 174 90 168 78 160 72 L 154 90 L 144 71 L 129 93 L 120 71 L 105 90 L 98 73 C 88 79 81 92 76 108 Z" fill="${hair.base}" stroke="${ink}" stroke-width="3.4" stroke-linejoin="round"/>
    `;
  } else if (cfg.hairStyle === 'side_part') {
    frontHairSvg = `
      <path d="M 77 106 C 74 72 92 43 128 42 C 162 42 181 68 178 106 C 173 86 165 75 150 71 C 134 84 112 91 88 89 C 82 94 79 100 77 106 Z" fill="${hair.base}" stroke="${ink}" stroke-width="3.4" stroke-linejoin="round"/>
    `;
  } else if (cfg.hairStyle === 'curtains') {
    frontHairSvg = `
      <path d="M 76 112 C 72 72 92 42 128 42 C 164 42 184 72 180 112 C 170 96 154 78 128 66 C 102 78 86 96 76 112 Z" fill="${hair.base}" stroke="${ink}" stroke-width="3.4" stroke-linejoin="round"/>
    `;
  } else if (cfg.hairStyle === 'curly_fade') {
    frontHairSvg = `
      <path d="M 81 98 C 77 84 82 70 90 64 C 89 51 103 41 116 45 C 124 35 140 36 146 46 C 160 43 171 54 167 66 C 176 74 178 86 175 98 C 167 82 154 73 128 73 C 102 73 89 82 81 98 Z" fill="${hair.base}" stroke="${ink}" stroke-width="3.4" stroke-linejoin="round"/>
    `;
  } else {
    // Smooth anime bangs with parted strands for bun / long / bob / ponytail / wavy / braids
    frontHairSvg = `
      <path d="M 76 110 C 73 70 94 42 128 42 C 162 42 183 70 180 110 C 173 88 164 76 153 72 L 146 92 L 136 73 L 124 94 L 114 73 L 101 90 C 90 80 82 92 76 110 Z" fill="${hair.base}" stroke="${ink}" stroke-width="3.4" stroke-linejoin="round"/>
    `;
  }

  // Head/face accessories (glasses or over-ear gaming headset)
  let headAccessorySvg = '';
  if (cfg.accessory === 'glasses') {
    headAccessorySvg = `
      <g fill="#ffffff" fill-opacity="0.16" stroke="${ink}" stroke-width="3">
        <rect x="91" y="99" width="30" height="21" rx="6"/>
        <rect x="135" y="99" width="30" height="21" rx="6"/>
        <line x1="121" y1="108" x2="135" y2="108"/>
        <line x1="82" y1="106" x2="91" y2="107"/>
        <line x1="165" y1="107" x2="174" y2="106"/>
      </g>
    `;
  } else if (cfg.accessory === 'headset') {
    headAccessorySvg = `
      <path d="M 72 112 C 70 60 94 34 128 34 C 162 34 186 60 184 112" fill="none" stroke="#1e1b4b" stroke-width="9" stroke-linecap="round"/>
      <path d="M 76 106 C 75 62 97 38 128 38 C 159 38 181 62 180 106" fill="none" stroke="#a855f7" stroke-width="3.5" stroke-linecap="round"/>
      <rect x="63" y="96" width="16" height="36" rx="8" fill="#1e1b4b" stroke="${ink}" stroke-width="3"/>
      <rect x="67" y="102" width="6" height="24" rx="3" fill="#c084fc"/>
      <rect x="177" y="96" width="16" height="36" rx="8" fill="#1e1b4b" stroke="${ink}" stroke-width="3"/>
      <rect x="183" y="102" width="6" height="24" rx="3" fill="#c084fc"/>
    `;
  }

  const eyelashStroke = cfg.baseModel === 'female' ? '4.2' : '3.4';
  const lashWingLeft =
    cfg.baseModel === 'female' ? 'M 94 106 L 89 102' : '';
  const lashWingRight =
    cfg.baseModel === 'female' ? 'M 162 106 L 167 102' : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" role="img" aria-label="CityCircle Modern Anime Avatar">
  <defs>
    <radialGradient id="bgGrad" cx="50%" cy="38%" r="70%">
      <stop offset="0%" stop-color="${bg.inner}"/>
      <stop offset="100%" stop-color="${bg.outer}"/>
    </radialGradient>
  </defs>

  <rect width="256" height="256" fill="url(#bgGrad)"/>
  <circle cx="128" cy="116" r="96" fill="#ffffff" fill-opacity="0.07"/>

  ${backHairSvg}

  <!-- Neck & Cel Shadow -->
  <path d="M ${128 - neckHalf} 154 L ${128 - neckHalf} ${
    torsoTopY + 8
  } Q 128 ${torsoTopY + 20} ${128 + neckHalf} ${torsoTopY + 8} L ${
    128 + neckHalf
  } 154 Z" fill="${skin.base}" stroke="${ink}" stroke-width="3.2"/>
  <path d="M ${128 - neckHalf + 2} 158 Q 128 178 ${
    128 + neckHalf - 2
  } 166 L ${128 + neckHalf - 2} 154 L ${128 - neckHalf + 2} 154 Z" fill="${
    skin.shadow
  }"/>

  <!-- Outfit & Body Silhouette -->
  ${outfitDetailSvg}
  ${neckAccessorySvg}

  <!-- Ears -->
  <ellipse cx="80" cy="115" rx="8" ry="13" fill="${skin.base}" stroke="${ink}" stroke-width="3"/>
  <ellipse cx="176" cy="115" rx="8" ry="13" fill="${skin.base}" stroke="${ink}" stroke-width="3"/>

  <!-- Head & Anime Cel Shadow -->
  <path d="${jawPath}" fill="${skin.base}" stroke="${ink}" stroke-width="3.4"/>
  <path d="M 85 112 C 87 144 103 163 126 167 C 107 159 95 140 93 112 Z" fill="${skin.shadow}" fill-opacity="0.55"/>

  <!-- Anime Blush -->
  <ellipse cx="99" cy="126" rx="9" ry="4.5" fill="${skin.blush}" fill-opacity="0.38"/>
  <ellipse cx="157" cy="126" rx="9" ry="4.5" fill="${skin.blush}" fill-opacity="0.38"/>

  <!-- Expressive Anime Eyes & Brows -->
  <path d="M 94 94 Q 106 89 117 93" fill="none" stroke="${hair.shadow}" stroke-width="3.6" stroke-linecap="round"/>
  <path d="M 139 93 Q 150 89 162 94" fill="none" stroke="${hair.shadow}" stroke-width="3.6" stroke-linecap="round"/>

  <ellipse cx="106" cy="109" rx="11" ry="9.5" fill="#ffffff"/>
  <ellipse cx="150" cy="109" rx="11" ry="9.5" fill="#ffffff"/>
  <circle cx="107" cy="109" r="6.8" fill="#3b2318"/>
  <circle cx="151" cy="109" r="6.8" fill="#3b2318"/>
  <circle cx="107" cy="110" r="3.4" fill="#140c08"/>
  <circle cx="151" cy="110" r="3.4" fill="#140c08"/>
  <circle cx="104" cy="106" r="2.3" fill="#ffffff"/>
  <circle cx="148" cy="106" r="2.3" fill="#ffffff"/>

  <path d="M 94 107 Q 106 98 117 107 ${lashWingLeft}" fill="none" stroke="${ink}" stroke-width="${eyelashStroke}" stroke-linecap="round"/>
  <path d="M 139 107 Q 150 98 162 107 ${lashWingRight}" fill="none" stroke="${ink}" stroke-width="${eyelashStroke}" stroke-linecap="round"/>

  <!-- Nose & Warm Smile -->
  <path d="M 127 116 L 125 126 L 129 127" fill="none" stroke="${skin.deep}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  ${beardSvg}
  <path d="M 116 143 Q 128 152 140 143" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>

  <!-- Front Hair & Anime Specular Highlight -->
  ${frontHairSvg}
  <path d="M 98 62 Q 128 53 156 62" fill="none" stroke="${hair.highlight}" stroke-width="4" stroke-linecap="round" stroke-opacity="0.72"/>

  ${headAccessorySvg}
</svg>`;
}
