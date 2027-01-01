import { DEFAULT_CITY } from '@/lib/constants';
import {
  CATEGORY_LIMIT_NOTICE,
  CATEGORY_SET,
  CIRCLE_CATEGORIES,
  DEFAULT_MATURE_CONTENT_PREFERENCES,
  MAX_CIRCLE_CATEGORIES,
  MAX_CIRCLE_DESCRIPTION_LENGTH,
  MAX_CIRCLE_NAME_LENGTH,
  MAX_CIRCLE_SLUG_LENGTH,
  MIN_CIRCLE_CATEGORIES,
  MIN_CIRCLE_NAME_LENGTH,
  type CircleCategoryName,
} from './constants';
import type {
  CreateCircleInput,
  CreateCircleValidationResult,
  MatureContentPreferences,
  MatureHardFilterOptions,
  NormalizedCreateCircleInput,
  SafeCircleRecord,
} from './types';

export interface FieldValidationResult<T = string> {
  valid: boolean;
  error: string | null;
  message: string | null;
  value: T;
}

function toText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function toBoolean(value: unknown): boolean {
  return value === true || value === 1 || value === 'true';
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : {};
}

function readString(
  record: Record<string, unknown>,
  keys: readonly string[]
): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
    }
  }
  return null;
}

function readNumber(
  record: Record<string, unknown>,
  keys: readonly string[]
): number | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim()) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

export function isSupportedCircleCategory(
  value: unknown
): value is CircleCategoryName {
  return typeof value === 'string' && CATEGORY_SET.has(value.trim());
}

export function validateCircleName(
  rawName: unknown
): FieldValidationResult<string> {
  const name = toText(rawName).trim();
  const valid =
    name.length >= MIN_CIRCLE_NAME_LENGTH &&
    name.length <= MAX_CIRCLE_NAME_LENGTH;
  const error = valid
    ? null
    : `Circle name must be between ${MIN_CIRCLE_NAME_LENGTH} and ${MAX_CIRCLE_NAME_LENGTH} characters.`;
  return { valid, error, message: error, value: name };
}

export function isValidCircleName(rawName: unknown): boolean {
  return validateCircleName(rawName).valid;
}

export function slugifyCircleName(
  rawName: unknown,
  existingSlugs?: ReadonlySet<string>
): string {
  const base =
    toText(rawName)
      .trim()
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, MAX_CIRCLE_SLUG_LENGTH) || 'circle';
  const normalizedBase =
    base.length >= 2 ? base : `${base}-circle`;

  if (!existingSlugs || !existingSlugs.has(normalizedBase)) {
    return normalizedBase;
  }

  let counter = 2;
  while (existingSlugs.has(`${normalizedBase}-${counter}`)) {
    counter += 1;
  }
  return `${normalizedBase}-${counter}`;
}

export const buildCircleSlugPreview = slugifyCircleName;
export const slugifyCircleNamePreview = slugifyCircleName;

export function validateCircleSlug(
  rawSlug: unknown
): FieldValidationResult<string> {
  const slug = toText(rawSlug).trim().toLowerCase();
  const valid =
    slug.length >= 2 &&
    slug.length <= MAX_CIRCLE_SLUG_LENGTH &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
  const error = valid
    ? null
    : 'Circle slug must use 2–60 lowercase letters, numbers, or single hyphens.';
  return { valid, error, message: error, value: slug };
}

export function isValidCircleSlug(rawSlug: unknown): boolean {
  return validateCircleSlug(rawSlug).valid;
}

export function clampCircleDescription(rawDescription: unknown): string {
  return Array.from(toText(rawDescription))
    .slice(0, MAX_CIRCLE_DESCRIPTION_LENGTH)
    .join('');
}

export function validateCircleDescription(
  rawDescription: unknown
): FieldValidationResult<string> & { length: number; remaining: number } {
  const description = toText(rawDescription);
  const length = description.length;
  const valid = length <= MAX_CIRCLE_DESCRIPTION_LENGTH;
  const error = valid
    ? null
    : `Description must be ${MAX_CIRCLE_DESCRIPTION_LENGTH} characters or fewer.`;
  return {
    valid,
    error,
    message: error,
    value: description,
    length,
    remaining: Math.max(0, MAX_CIRCLE_DESCRIPTION_LENGTH - length),
  };
}

export function isValidCircleDescription(rawDescription: unknown): boolean {
  return validateCircleDescription(rawDescription).valid;
}

export function filterCircleCategories(
  query: unknown
): CircleCategoryName[] {
  const term = toText(query).trim().toLowerCase().replace(/\s+/g, ' ');
  if (!term) return [...CIRCLE_CATEGORIES];
  return CIRCLE_CATEGORIES.filter((category) =>
    category.toLowerCase().includes(term)
  );
}

export const searchCircleCategories = filterCircleCategories;

export function validateCircleCategories(
  rawCategories: unknown
): FieldValidationResult<CircleCategoryName[]> & { errors: string[] } {
  const list = Array.isArray(rawCategories) ? rawCategories : [];
  const cleaned = list
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);

  if (cleaned.length > MAX_CIRCLE_CATEGORIES) {
    const error = CATEGORY_LIMIT_NOTICE;
    return {
      valid: false,
      error,
      message: error,
      value: [],
      errors: [error],
    };
  }

  const unique: string[] = [];
  for (const item of cleaned) {
    if (!unique.includes(item)) unique.push(item);
  }

  const invalid = unique.filter((item) => !isSupportedCircleCategory(item));
  if (invalid.length > 0) {
    const error = `Unsupported circle category: ${invalid[0]}.`;
    return {
      valid: false,
      error,
      message: error,
      value: [],
      errors: [error],
    };
  }

  if (unique.length < MIN_CIRCLE_CATEGORIES) {
    const error = 'Select at least 1 category.';
    return {
      valid: false,
      error,
      message: error,
      value: [],
      errors: [error],
    };
  }

  const value = unique as CircleCategoryName[];
  return {
    valid: true,
    error: null,
    message: null,
    value,
    errors: [],
  };
}

export function getCategoryLimitError(nextCategories: readonly string[]): string | null {
  const unique = new Set(
    nextCategories
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
  );
  return unique.size > MAX_CIRCLE_CATEGORIES ? CATEGORY_LIMIT_NOTICE : null;
}

export function normalizeMaturePreferences(
  raw: unknown
): MatureContentPreferences {
  const record = asRecord(raw);
  const showValue =
    record.showMatureContent ?? record.show_mature_content;
  const blurValue =
    record.blurMatureMedia ?? record.blur_mature_media;
  const confirmedValue =
    record.matureAgeConfirmedAt ?? record.mature_age_confirmed_at;

  const showMatureContent = toBoolean(showValue);
  const blurMatureMedia =
    typeof blurValue === 'boolean'
      ? blurValue
      : blurValue === undefined || blurValue === null
        ? DEFAULT_MATURE_CONTENT_PREFERENCES.blurMatureMedia
        : toBoolean(blurValue);
  const matureAgeConfirmedAt =
    typeof confirmedValue === 'string' && confirmedValue.trim()
      ? confirmedValue.trim()
      : null;

  return {
    showMatureContent,
    blurMatureMedia,
    matureAgeConfirmedAt,
  };
}

export function resolveMaturePreferencesFromProfile(
  rawProfile: unknown
): MatureContentPreferences {
  return normalizeMaturePreferences(rawProfile);
}

export function toMatureProfileFields(
  preferences: MatureContentPreferences
): {
  show_mature_content: boolean;
  blur_mature_media: boolean;
  mature_age_confirmed_at: string | null;
} {
  const normalized = normalizeMaturePreferences(preferences);
  return {
    show_mature_content: normalized.showMatureContent,
    blur_mature_media: normalized.blurMatureMedia,
    mature_age_confirmed_at: normalized.matureAgeConfirmedAt,
  };
}

export function isMatureCircleRecord(record: unknown): boolean {
  const raw = asRecord(record);
  return [
    'is_mature',
    'isMature',
    'is_18_plus',
    'is18Plus',
    'mature',
    'adult',
    'age_restricted',
  ].some((key) => {
    const value = raw[key];
    return value === true || value === 1 || value === 'true';
  });
}

export function normalizeSafeCircleRecord(raw: unknown): SafeCircleRecord {
  const record = asRecord(raw);
  const id = readString(record, ['id', 'slug']) ?? 'circle';
  const slug = readString(record, ['slug', 'id']) ?? id;
  const citySlug = readString(record, ['city_slug', 'citySlug']) ?? DEFAULT_CITY;
  const name = readString(record, ['name']) ?? slug;
  const category = readString(record, ['category']) ?? '';
  const rawCategories = normalizeCategoryArray(record.categories);
  const categories = rawCategories
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
  if (categories.length === 0 && category) categories.push(category);
  const description = toText(record.description);
  const visibilityValue = readString(record, ['visibility']);
  const visibility = visibilityValue === 'private' ? 'private' : 'public';
  const joinQuestion =
    readString(record, ['join_question', 'joinQuestion']) ?? '';
  const memberCount = Math.max(
    0,
    Math.floor(readNumber(record, ['member_count', 'memberCount']) ?? 0)
  );
  const createdBy = readString(record, ['created_by', 'createdBy']);
  const createdAt =
    readString(record, ['created_at', 'createdAt']) ??
    new Date(0).toISOString();
  const updatedAt = readString(record, ['updated_at', 'updatedAt']) ?? undefined;
  const isMature = isMatureCircleRecord(record);

  const normalized: SafeCircleRecord = {
    id,
    city_slug: citySlug,
    citySlug,
    name,
    slug,
    category,
    categories,
    description,
    visibility,
    join_question: joinQuestion,
    joinQuestion,
    member_count: memberCount,
    memberCount,
    created_by: createdBy,
    createdBy,
    created_at: createdAt,
    createdAt,
    is_mature: isMature,
    isMature,
  };
  if (updatedAt) {
    normalized.updated_at = updatedAt;
    normalized.updatedAt = updatedAt;
  }
  return normalized;
}

function normalizeCategoryArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    return value
      .replace(/^\{|\}$/g, '')
      .split(',')
      .map((part) => part.trim().replace(/^"|"$/g, ''))
      .filter(Boolean);
  }
  return [];
}

export function canAccessMatureContent(
  includeMature: boolean,
  userAllowsMature: boolean
): boolean {
  return includeMature === true && userAllowsMature === true;
}

export const canViewMatureCircles = canAccessMatureContent;

export function isCircleVisibleUnderMaturePolicy(
  circle: unknown,
  options: MatureHardFilterOptions = {}
): boolean {
  const record = normalizeSafeCircleRecord(circle);
  const targetCity = options.citySlug ?? options.city_slug;
  if (targetCity && record.city_slug !== targetCity) {
    return false;
  }
  if (!record.is_mature) return true;
  const includeMature =
    (options.includeMature ?? options.include_mature) === true;
  const userAllowsMature =
    (options.userAllowsMature ?? options.user_allows_mature) === true;
  return canAccessMatureContent(includeMature, userAllowsMature);
}

export function filterSafeCircles(
  circles: readonly unknown[],
  options: MatureHardFilterOptions = {}
): SafeCircleRecord[] {
  return (circles ?? [])
    .map(normalizeSafeCircleRecord)
    .filter((circle) => isCircleVisibleUnderMaturePolicy(circle, options));
}

export const enforceMatureHardFilter = filterSafeCircles;
export const applyMatureHardFilter = filterSafeCircles;
export const filterSafeCircleRecords = filterSafeCircles;

export function validateCreateCircleInput(
  input: Partial<CreateCircleInput>
): CreateCircleValidationResult {
  const nameResult = validateCircleName(input.name);
  const descriptionResult = validateCircleDescription(input.description);
  const categoriesResult = validateCircleCategories(input.categories);

  const previewSlug = slugifyCircleName(input.name);
  const requestedSlug =
    typeof input.slug === 'string' && input.slug.trim()
      ? validateCircleSlug(input.slug)
      : null;
  const slugResult = requestedSlug ?? validateCircleSlug(previewSlug);
  const slug = slugResult.value || previewSlug;

  const visibility =
    input.visibility === 'public' ? 'public' : 'private';
  const citySlug =
    toText(input.citySlug ?? input.city_slug).trim() || DEFAULT_CITY;
  const joinQuestion =
    toText(input.joinQuestion ?? input.join_question).trim() ||
    'Why do you want to join this circle?';
  const createdBy = toText(input.createdBy ?? input.created_by).trim();
  const isMature = (input.isMature ?? input.is_mature) === true;

  const fieldErrors: CreateCircleValidationResult['fieldErrors'] = {};
  if (!nameResult.valid && nameResult.error) {
    fieldErrors.name = nameResult.error;
  }
  if (!slugResult.valid && slugResult.error) {
    fieldErrors.slug = slugResult.error;
  }
  if (!descriptionResult.valid && descriptionResult.error) {
    fieldErrors.description = descriptionResult.error;
  }
  if (!categoriesResult.valid && categoriesResult.error) {
    fieldErrors.categories = categoriesResult.error;
  }
  if (joinQuestion.length < 3 || joinQuestion.length > 240) {
    fieldErrors.joinQuestion =
      'Join question must be between 3 and 240 characters.';
  }

  const errors = Object.values(fieldErrors).filter(
    (message): message is string => Boolean(message)
  );

  const normalized: NormalizedCreateCircleInput = {
    name: nameResult.value,
    slug,
    description: descriptionResult.value,
    categories: categoriesResult.valid ? categoriesResult.value : [],
    isMature,
    citySlug,
    visibility,
    joinQuestion,
    createdBy,
  };

  return {
    valid: errors.length === 0,
    errors,
    error: errors[0] ?? null,
    fieldErrors,
    normalized,
    slug,
  };
}

export const validateCreateCircle = validateCreateCircleInput;
