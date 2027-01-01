import type { ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Circle,
  CircleMember,
  CircleVisibility,
} from '@/lib/types';
import type { CircleCategoryName } from './constants';

export interface CreateCircleInput {
  name: string;
  slug?: string;
  description: string;
  categories: readonly string[];
  isMature?: boolean;
  is_mature?: boolean;
  citySlug?: string;
  city_slug?: string;
  visibility?: CircleVisibility;
  joinQuestion?: string;
  join_question?: string;
  createdBy?: string;
  created_by?: string;
  isLocalPreview?: boolean;
  is_local_preview?: boolean;
}

export interface CreateCircleFieldErrors {
  name?: string;
  slug?: string;
  description?: string;
  categories?: string;
  joinQuestion?: string;
  isMature?: string;
}

export interface NormalizedCreateCircleInput {
  name: string;
  slug: string;
  description: string;
  categories: CircleCategoryName[];
  isMature: boolean;
  citySlug: string;
  visibility: CircleVisibility;
  joinQuestion: string;
  createdBy: string;
}

export interface CreateCircleValidationResult {
  valid: boolean;
  errors: string[];
  error: string | null;
  fieldErrors: CreateCircleFieldErrors;
  normalized: NormalizedCreateCircleInput;
  slug: string;
}

export interface MatureContentPreferences {
  showMatureContent: boolean;
  blurMatureMedia: boolean;
  matureAgeConfirmedAt: string | null;
}

export interface MatureProfileFields {
  show_mature_content?: boolean | null;
  blur_mature_media?: boolean | null;
  mature_age_confirmed_at?: string | null;
}

/**
 * A circle row that has passed through the mature-content hard filter.
 * Both snake_case (DB/RPC) and camelCase (UI) aliases are populated.
 */
export interface SafeCircleRecord {
  id: string;
  city_slug: string;
  citySlug: string;
  name: string;
  slug: string;
  category: string;
  categories: string[];
  description: string;
  visibility: CircleVisibility;
  join_question: string;
  joinQuestion: string;
  member_count: number;
  memberCount: number;
  created_by: string | null;
  createdBy: string | null;
  created_at: string;
  createdAt: string;
  updated_at?: string;
  updatedAt?: string;
  is_mature: boolean;
  isMature: boolean;
}

export type CreatedCircleRecord = Circle & {
  categories: string[];
  is_mature: boolean;
};

export interface CreatedCircleResult {
  circle: CreatedCircleRecord;
  creatorMember: CircleMember;
}

export interface MaturePreferencesStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LoadMaturePreferencesOptions {
  userId?: string;
  client?: SupabaseClient;
  isLocalPreview?: boolean;
  storage?: MaturePreferencesStorageLike;
}

export interface SaveMaturePreferencesOptions {
  userId?: string;
  client?: SupabaseClient;
  isLocalPreview?: boolean;
  storage?: MaturePreferencesStorageLike;
}

export interface CreateCircleOptions {
  isLocalPreview?: boolean;
  client?: SupabaseClient;
  existingSlugs?: ReadonlySet<string>;
  nowIso?: string;
  currentUserId?: string;
}

export interface GetSafeCirclesOptions {
  citySlug?: string;
  city_slug?: string;
  city?: string;
  activeCity?: string;
  includeMature?: boolean;
  include_mature?: boolean;
  userAllowsMature?: boolean;
  user_allows_mature?: boolean;
  isLocalPreview?: boolean;
  circles?: readonly unknown[];
  client?: SupabaseClient;
  storage?: MaturePreferencesStorageLike;
  userId?: string;
  signal?: AbortSignal;
}

export interface MatureHardFilterOptions {
  citySlug?: string;
  city_slug?: string;
  includeMature?: boolean;
  include_mature?: boolean;
  userAllowsMature?: boolean;
  user_allows_mature?: boolean;
}

export interface CreateCircleFormProps {
  activeCity?: string;
  cityName?: string;
  currentUserId?: string;
  existingSlugs?: ReadonlySet<string>;
  isLocalPreview?: boolean;
  onBack?: () => void;
  onCreated: (circle: CreatedCircleRecord, creatorMember: CircleMember) => void;
  onNotify?: (
    message: string,
    tone?: 'success' | 'error' | 'info'
  ) => void;
}

export interface MatureAgeGateModalProps {
  open: boolean;
  onConfirm: (confirmedAt: string) => void;
  onCancel: () => void;
  title?: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

export interface MatureMediaBlurProps {
  children?: ReactNode;
  isMature?: boolean;
  mature?: boolean;
  blurMatureMedia?: boolean;
  blur?: boolean;
  className?: string;
  label?: string;
  onReveal?: () => void;
}

export interface MatureContentSettingsProps {
  preferences?: MatureContentPreferences | null;
  onChange?: (next: MatureContentPreferences) => void;
  onSave?: (
    next: MatureContentPreferences
  ) => void | Promise<void>;
  userId?: string;
  isLocalPreview?: boolean;
  client?: SupabaseClient;
  storage?: MaturePreferencesStorageLike;
  persist?: boolean;
  className?: string;
  title?: string;
  showHeader?: boolean;
}
