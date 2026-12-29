'use client';

import { Motion } from '@/components/Motion';

import { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Dices,
  Loader2,
  SlidersHorizontal,
  Smile,
} from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import AvatarStudio from '@/components/AvatarStudio';
import { ANIME_AVATARS, AVATAR_ICONS } from '@/lib/constants';
import {
  DEFAULT_FEMALE_AVATAR_CONFIG,
  DEFAULT_MALE_AVATAR_CONFIG,
  parseAvatarConfigFromUrl,
  type AvatarConfig,
} from '@/lib/avatar-studio';
import { compressImageFile, uploadHydCircleMedia } from '@/lib/media';

interface AvatarPickerProps {
  avatarUrl: string | null;
  avatarIcon: string;
  userId?: string | null;
  preferredGenderFilter?: 'all' | 'male' | 'female';
  isLocalPreview?: boolean;
  onChange: (nextUrl: string | null, nextIcon: string) => void;
  onError?: (message: string) => void;
}

export default function AvatarPicker({
  avatarUrl,
  avatarIcon,
  userId,
  preferredGenderFilter = 'all',
  isLocalPreview = false,
  onChange,
  onError,
}: AvatarPickerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [filterOverride, setFilterOverride] = useState<
    'all' | 'male' | 'female' | null
  >(null);
  const activeFilter = filterOverride ?? preferredGenderFilter;

  const [showEmojis, setShowEmojis] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [uploading, setUploading] = useState(false);

  const parsedCustomConfig = useMemo(
    () => parseAvatarConfigFromUrl(avatarUrl),
    [avatarUrl]
  );

  const filteredPresets = useMemo(() => {
    if (activeFilter === 'all') return ANIME_AVATARS;
    return ANIME_AVATARS.filter((item) => item.gender === activeFilter);
  }, [activeFilter]);

  function getInitialStudioConfig(): AvatarConfig {
    if (parsedCustomConfig) return parsedCustomConfig;
    const matchedPreset = ANIME_AVATARS.find((p) => p.src === avatarUrl);
    if (matchedPreset?.gender === 'female' || activeFilter === 'female') {
      return DEFAULT_FEMALE_AVATAR_CONFIG;
    }
    return DEFAULT_MALE_AVATAR_CONFIG;
  }

  function handleShufflePreset() {
    const pool = filteredPresets.length > 0 ? filteredPresets : ANIME_AVATARS;
    const others = pool.filter((p) => p.src !== avatarUrl);
    const chosen =
      (others.length > 0 ? others : pool)[
        Math.floor(Math.random() * (others.length > 0 ? others.length : pool.length))
      ];
    onChange(chosen.src, chosen.fallbackIcon);
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    onError?.('');
    setUploading(true);
    try {
      if (userId && !isLocalPreview) {
        const uploaded = await uploadHydCircleMedia({
          file,
          filename: file.name,
          folder: 'avatars',
          userId,
          compressMaxDim: 512,
        });
        onChange(uploaded.url, avatarIcon);
      } else {
        const compressed = await compressImageFile(file, 320);
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ''));
          reader.onerror = () => reject(new Error('Failed to read image.'));
          reader.readAsDataURL(compressed);
        });
        onChange(dataUrl, avatarIcon);
      }
    } catch (err) {
      onError?.(
        err instanceof Error ? err.message : 'Failed to upload profile photo.'
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/65 p-3.5 sm:p-4 space-y-3.5">
      {/* Top Preview + Customize / Edit Avatar CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <UserAvatar
            avatarUrl={avatarUrl}
            avatarIcon={avatarIcon}
            size="xl"
            className="ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--surface)]"
          />
          <div>
            <p className="text-xs sm:text-sm font-extrabold text-[var(--text)]">
              {parsedCustomConfig
                ? 'Custom Modern Anime Avatar'
                : avatarUrl?.startsWith('/avatars/anime/')
                  ? 'Modern Anime Preset'
                  : avatarUrl
                    ? 'Uploaded Photo'
                    : 'Classic Emoji Avatar'}
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Pick a Male/Female preset or customize hair, beard, outfit &amp;
              body type
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="open-avatar-studio"
          onClick={() => setStudioOpen(true)}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-extrabold text-[var(--accent-contrast)] transition hover:opacity-95 cursor-pointer"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>
            {parsedCustomConfig ? 'Edit Custom Avatar' : 'Customize Avatar'}
          </span>
        </button>
      </div>

      {/* Filter Tabs: All / Male / Female + Shuffle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Filter anime avatars"
          className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'male', label: 'Male' },
              { id: 'female', label: 'Female' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeFilter === tab.id}
              onClick={() => setFilterOverride(tab.id)}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition cursor-pointer ${
                activeFilter === tab.id
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleShufflePreset}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            <Dices className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>Shuffle</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handlePhotoUpload(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Camera className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            )}
            <span>{uploading ? 'Uploading…' : 'Photo'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowEmojis((prev) => !prev)}
            className={`inline-flex min-h-[36px] items-center gap-1 rounded-xl border px-2.5 text-xs font-bold cursor-pointer ${
              showEmojis
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
            }`}
          >
            <Smile className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>Emoji</span>
          </button>
        </div>
      </div>

      {/* 4-Column Responsive Modern Anime Preset Grid */}
      <div className="grid grid-cols-4 gap-2">
        {filteredPresets.map((preset) => {
          const selected = avatarUrl === preset.src;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChange(preset.src, preset.fallbackIcon)}
              className={`group relative flex flex-col items-center gap-1 rounded-xl border p-1.5 text-center transition cursor-pointer ${
                selected
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/70 ring-2 ring-[var(--accent)]/35'
                  : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/60'
              }`}
            >
              <span className="relative h-12 w-12 sm:h-14 sm:w-14 overflow-hidden rounded-full border border-[var(--border)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={preset.src}
                  alt={`${preset.label} (${preset.roleTag})`}
                  className="h-full w-full object-cover transition group-hover:scale-105"
                />
              </span>
              <span className="w-full truncate text-[10px] sm:text-[11px] font-bold text-[var(--text)]">
                {preset.roleTag}
              </span>
              {selected && (
                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-contrast)]">
                  <Check className="h-2.5 w-2.5" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Optional Classic Emoji Strip */}
      <Motion kind="modal">{showEmojis && (
        <div className="cc-panel flex flex-wrap gap-1.5 border-t border-[var(--border)] pt-3">
          {AVATAR_ICONS.map((icon) => {
            const active = !avatarUrl && avatarIcon === icon;
            return (
              <button
                key={icon}
                type="button"
                aria-label={`Choose ${icon} emoji`}
                onClick={() => onChange(null, icon)}
                className={`flex h-10 w-10 items-center justify-center rounded-xl border text-lg transition cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border)] bg-[var(--surface)]'
                }`}
              >
                {icon}
              </button>
            );
          })}
        </div>
      )}</Motion>

      {/* Interactive Modern Anime Avatar Studio Modal */}
      <Motion kind="modal">{studioOpen && (
        <AvatarStudio
          initialConfig={getInitialStudioConfig()}
          onClose={() => setStudioOpen(false)}
          onSave={(customUrl, fallbackIcon) => {
            onChange(customUrl, fallbackIcon);
            setStudioOpen(false);
          }}
        />
      )}</Motion>
    </div>
  );
}
