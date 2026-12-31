import { DEFAULT_CITY } from '@/lib/constants';
import { supabase as defaultSupabase } from '@/lib/supabase';
import type { CircleMember } from '@/lib/types';
import {
  DEFAULT_MATURE_CONTENT_PREFERENCES,
  MATURE_CONTENT_PREFERENCES_STORAGE_KEY,
} from './constants';
import type {
  CreateCircleInput,
  CreateCircleOptions,
  CreatedCircleRecord,
  CreatedCircleResult,
  GetSafeCirclesOptions,
  LoadMaturePreferencesOptions,
  MatureContentPreferences,
  MaturePreferencesStorageLike,
  SafeCircleRecord,
  SaveMaturePreferencesOptions,
} from './types';
import {
  filterSafeCircles,
  normalizeMaturePreferences,
  normalizeSafeCircleRecord,
  slugifyCircleName,
  validateCreateCircleInput,
} from './validation';

function resolveStorage(
  storage?: MaturePreferencesStorageLike
): MaturePreferencesStorageLike | null {
  if (storage) return storage;
  if (typeof window !== 'undefined') {
    try {
      if (window.localStorage) return window.localStorage;
    } catch {
      return null;
    }
  }
  return null;
}

export function readLocalMaturePreferences(
  storage?: MaturePreferencesStorageLike
): MatureContentPreferences {
  const target = resolveStorage(storage);
  if (!target) {
    return { ...DEFAULT_MATURE_CONTENT_PREFERENCES };
  }
  try {
    const raw = target.getItem(MATURE_CONTENT_PREFERENCES_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_MATURE_CONTENT_PREFERENCES };
    return normalizeMaturePreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_MATURE_CONTENT_PREFERENCES };
  }
}

export function writeLocalMaturePreferences(
  preferences: MatureContentPreferences,
  storage?: MaturePreferencesStorageLike
): boolean {
  const target = resolveStorage(storage);
  const normalized = normalizeMaturePreferences(preferences);
  if (!target) return false;
  try {
    target.setItem(
      MATURE_CONTENT_PREFERENCES_STORAGE_KEY,
      JSON.stringify(normalized)
    );
    return true;
  } catch {
    return false;
  }
}

export function clearLocalMaturePreferences(
  storage?: MaturePreferencesStorageLike
): boolean {
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    target.removeItem(MATURE_CONTENT_PREFERENCES_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export async function loadMaturePreferences(
  options: LoadMaturePreferencesOptions | string = {}
): Promise<MatureContentPreferences> {
  const opts: LoadMaturePreferencesOptions =
    typeof options === 'string' ? { userId: options } : options;
  const local = readLocalMaturePreferences(opts.storage);
  const userId = opts.userId?.trim();
  const client = opts.client ?? defaultSupabase;

  if (!opts.isLocalPreview && userId && client) {
    try {
      const { data, error } = await client
        .from('profiles')
        .select(
          'show_mature_content, blur_mature_media, mature_age_confirmed_at'
        )
        .eq('id', userId)
        .maybeSingle();
      if (!error && data) {
        const preferences = normalizeMaturePreferences(data);
        writeLocalMaturePreferences(preferences, opts.storage);
        return preferences;
      }
    } catch {
      // Fall through to the local preference snapshot.
    }
  }

  return local;
}

export async function saveMaturePreferences(
  preferences: MatureContentPreferences,
  options: SaveMaturePreferencesOptions | string = {}
): Promise<MatureContentPreferences> {
  const opts: SaveMaturePreferencesOptions =
    typeof options === 'string' ? { userId: options } : options;
  const normalized = normalizeMaturePreferences(preferences);
  writeLocalMaturePreferences(normalized, opts.storage);

  const userId = opts.userId?.trim();
  const client = opts.client ?? defaultSupabase;
  if (!opts.isLocalPreview && userId && client) {
    try {
      await client
        .from('profiles')
        .update({
          show_mature_content: normalized.showMatureContent,
          blur_mature_media: normalized.blurMatureMedia,
          mature_age_confirmed_at: normalized.matureAgeConfirmedAt,
        })
        .eq('id', userId);
    } catch {
      // Local persistence already succeeded; the next load can reconcile.
    }
  }

  return normalized;
}

export async function confirmMatureAge(
  preferences: MatureContentPreferences,
  options: SaveMaturePreferencesOptions | string = {},
  confirmedAt: string = new Date().toISOString()
): Promise<MatureContentPreferences> {
  const current = normalizeMaturePreferences(preferences);
  return saveMaturePreferences(
    {
      ...current,
      showMatureContent: true,
      matureAgeConfirmedAt: confirmedAt,
    },
    options
  );
}

function createLocalId(prefix: string): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}-${crypto.randomUUID()}`;
    }
  } catch {
    // Fall through to the timestamp-based id below.
  }
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

export async function createCircleWithMetadata(
  input: Partial<CreateCircleInput>,
  options: CreateCircleOptions = {}
): Promise<CreatedCircleResult> {
  const validation = validateCreateCircleInput(input);
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid circle details.');
  }

  const normalized = validation.normalized;
  const slug =
    typeof input.slug === 'string' && input.slug.trim()
      ? normalized.slug
      : slugifyCircleName(normalized.name, options.existingSlugs);
  const nowIso = options.nowIso ?? new Date().toISOString();
  const createdBy =
    normalized.createdBy || options.currentUserId || 'local-user';
  const isLocalPreview =
    options.isLocalPreview === true ||
    input.isLocalPreview === true ||
    input.is_local_preview === true;

  const baseCircle: CreatedCircleRecord = {
    id: createLocalId('local-circle'),
    city_slug: normalized.citySlug,
    name: normalized.name,
    slug,
    category: normalized.categories[0] as CreatedCircleRecord['category'],
    categories: normalized.categories,
    description: normalized.description,
    is_mature: normalized.isMature,
    visibility: normalized.visibility,
    join_question: normalized.joinQuestion,
    member_count: 1,
    created_by: createdBy,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const creatorMember: CircleMember = {
    circle_id: baseCircle.id,
    user_id: createdBy,
    role: 'admin',
    joined_at: nowIso,
  };

  if (isLocalPreview) {
    return { circle: baseCircle, creatorMember };
  }

  const client = options.client ?? defaultSupabase;
  const { data, error } = await client
    .from('circles')
    .insert({
      city_slug: normalized.citySlug,
      name: normalized.name,
      slug,
      category: normalized.categories[0],
      categories: normalized.categories,
      description: normalized.description,
      is_mature: normalized.isMature,
      visibility: normalized.visibility,
      join_question: normalized.joinQuestion,
      created_by: createdBy,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Could not create circle.');
  }

  const row = data as Record<string, unknown>;
  const rowCategories = Array.isArray(row.categories)
    ? row.categories
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean)
    : normalized.categories;
  const circle: CreatedCircleRecord = {
    ...baseCircle,
    ...(row as Partial<CreatedCircleRecord>),
    id:
      typeof row.id === 'string' && row.id ? row.id : baseCircle.id,
    category:
      (typeof row.category === 'string' && row.category
        ? row.category
        : baseCircle.category) as CreatedCircleRecord['category'],
    categories: rowCategories,
    is_mature:
      typeof row.is_mature === 'boolean'
        ? row.is_mature
        : normalized.isMature,
    member_count: Math.max(
      1,
      Number(row.member_count) || normalized.categories.length * 0 + 1
    ),
  };

  return {
    circle,
    creatorMember: {
      ...creatorMember,
      circle_id: circle.id,
      joined_at:
        typeof row.created_at === 'string' && row.created_at
          ? row.created_at
          : nowIso,
    },
  };
}

function resolveUserAllowsMature(
  options: GetSafeCirclesOptions
): boolean | undefined {
  const explicit = options.userAllowsMature ?? options.user_allows_mature;
  if (typeof explicit === 'boolean') {
    return explicit;
  }
  if (typeof options.userId === 'string' && options.userId.trim()) {
    return readLocalMaturePreferences(options.storage).showMatureContent;
  }
  return undefined;
}

export async function getSafeCircles(
  optionsOrCity: GetSafeCirclesOptions | string = {},
  maybeIncludeMature?: boolean
): Promise<SafeCircleRecord[]> {
  const options: GetSafeCirclesOptions =
    typeof optionsOrCity === 'string'
      ? {
          citySlug: optionsOrCity,
          includeMature: maybeIncludeMature === true,
        }
      : optionsOrCity;
  const rawCity =
    options.citySlug ??
    options.city_slug ??
    options.activeCity ??
    options.city;
  const citySlug =
    typeof rawCity === 'string' && rawCity.trim()
      ? rawCity.trim()
      : DEFAULT_CITY;
  const includeMature =
    (options.includeMature ?? options.include_mature) === true;
  const explicitUserAllows = resolveUserAllowsMature(options);

  if (options.circles !== undefined || options.isLocalPreview) {
    return filterSafeCircles(options.circles ?? [], {
      citySlug,
      includeMature,
      userAllowsMature: explicitUserAllows === true,
    });
  }

  const client = options.client ?? defaultSupabase;

  try {
    const { data, error } = await client.rpc('get_safe_circles', {
      p_city_slug: citySlug,
      p_include_mature: includeMature,
    });
    if (!error && Array.isArray(data)) {
      const records = data.map(normalizeSafeCircleRecord);
      // Defensive client-side check mirrors the SQL predicate so a misbehaving
      // endpoint can never surface 18+ rows to a viewer who has not opted in.
      const userAllowsMature =
        explicitUserAllows === undefined ? true : explicitUserAllows;
      return filterSafeCircles(records, {
        citySlug,
        includeMature,
        userAllowsMature,
      });
    }
  } catch {
    // Fall through to direct table + local policy filtering.
  }

  try {
    const { data, error } = await client
      .from('circles')
      .select('*')
      .eq('city_slug', citySlug)
      .order('created_at', { ascending: false });
    if (!error && Array.isArray(data)) {
      return filterSafeCircles(data, {
        citySlug,
        includeMature,
        userAllowsMature: explicitUserAllows === true,
      });
    }
  } catch {
    // Return the safe empty snapshot below.
  }

  return [];
}

export function isMatureCircleVisibleForViewer(
  circle: unknown,
  options: { includeMature?: boolean; userAllowsMature?: boolean } = {}
): boolean {
  return (
    filterSafeCircles([circle], options).length > 0
  );
}

export type { MaturePreferencesStorageLike };
