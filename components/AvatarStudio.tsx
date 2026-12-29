'use client';

import { useEffect, useState } from 'react';
import { Check, Dices, Sparkles, X } from 'lucide-react';
import { useAppBackLayer } from '@/lib/use-app-history';
import {
  ACCESSORIES,
  BEARD_STYLES,
  BG_COLORS,
  BODY_TYPES,
  DEFAULT_FEMALE_AVATAR_CONFIG,
  DEFAULT_MALE_AVATAR_CONFIG,
  getAvatarInlineDataUrl,
  getAvatarStudioUrl,
  getFallbackIconForConfig,
  HAIR_COLORS,
  HAIR_STYLES,
  OUTFIT_COLORS,
  OUTFIT_STYLES,
  randomAvatarConfig,
  SKIN_TONES,
  type AvatarAccessoryId,
  type AvatarBaseModel,
  type AvatarBeardStyleId,
  type AvatarBgColorId,
  type AvatarBodyType,
  type AvatarConfig,
  type AvatarHairColorId,
  type AvatarHairStyleId,
  type AvatarOutfitColorId,
  type AvatarOutfitStyleId,
  type AvatarSkinToneId,
} from '@/lib/avatar-studio';

type StudioCategoryTab = 'body' | 'hair' | 'beard' | 'outfit' | 'style';

interface AvatarStudioProps {
  initialConfig: AvatarConfig;
  onSave: (avatarUrl: string, fallbackIcon: string) => void;
  onClose: () => void;
}

export default function AvatarStudio({
  initialConfig,
  onSave,
  onClose,
}: AvatarStudioProps) {
  const [config, setConfig] = useState<AvatarConfig>(initialConfig);
  const [tab, setTab] = useState<StudioCategoryTab>('body');

  useAppBackLayer({
    kind: 'avatar-studio',
    active: true,
    onClose,
  });

  const livePreviewUrl = getAvatarInlineDataUrl(config);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  function switchBaseModel(nextBase: AvatarBaseModel) {
    if (nextBase === config.baseModel) return;
    const preset =
      nextBase === 'female'
        ? DEFAULT_FEMALE_AVATAR_CONFIG
        : DEFAULT_MALE_AVATAR_CONFIG;
    setConfig((prev) => ({
      ...prev,
      baseModel: nextBase,
      hairStyle: preset.hairStyle,
      beardStyle: nextBase === 'female' ? 'none' : prev.beardStyle,
    }));
  }

  function handleSave() {
    onSave(getAvatarStudioUrl(config), getFallbackIconForConfig(config));
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Modern Anime Avatar Studio"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-2xl space-y-4"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-text)]">
              <Sparkles className="h-3 w-3" />
              <span>Option 3 · Modern Anime Studio</span>
            </span>
            <h2 className="mt-1 text-base sm:text-lg font-extrabold text-[var(--text)]">
              Customize Your CityCircle Avatar
            </h2>
          </div>

          <button
            type="button"
            aria-label="Close Avatar Studio"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live Preview + Male/Female Switcher + Randomize */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 p-3.5">
          <div className="flex items-center gap-3">
            <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full border-2 border-[var(--accent)] bg-[var(--surface)] shadow-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                data-testid="avatar-studio-live-preview"
                src={livePreviewUrl}
                alt="Live custom anime avatar preview"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="hidden sm:block h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={livePreviewUrl}
                alt="Square crop preview"
                className="h-full w-full object-cover"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 flex-1 min-w-[170px]">
            <div
              role="group"
              aria-label="Avatar base model"
              className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1"
            >
              <button
                type="button"
                onClick={() => switchBaseModel('male')}
                className={`min-h-[38px] rounded-lg text-xs font-bold transition cursor-pointer ${
                  config.baseModel === 'male'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Male Base
              </button>
              <button
                type="button"
                onClick={() => switchBaseModel('female')}
                className={`min-h-[38px] rounded-lg text-xs font-bold transition cursor-pointer ${
                  config.baseModel === 'female'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Female Base
              </button>
            </div>

            <button
              type="button"
              onClick={() => setConfig(randomAvatarConfig(config.baseModel))}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
            >
              <Dices className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>Randomize Look</span>
            </button>
          </div>
        </div>

        {/* 5 Trait Category Tabs */}
        <div
          role="tablist"
          aria-label="Avatar trait categories"
          className="grid grid-cols-5 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1"
        >
          {(
            [
              { id: 'body', label: 'Body' },
              { id: 'hair', label: 'Hair' },
              { id: 'beard', label: 'Beard' },
              { id: 'outfit', label: 'Outfit' },
              { id: 'style', label: 'Style' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`min-h-[38px] rounded-lg px-1.5 text-xs font-bold transition cursor-pointer ${
                tab === item.id
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Body Type + Skin Tone */}
        {tab === 'body' && (
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                Body Type
              </p>
              <div className="grid grid-cols-3 gap-2">
                {BODY_TYPES.map((b) => {
                  const active = config.bodyType === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          bodyType: b.id as AvatarBodyType,
                        }))
                      }
                      className={`min-h-[52px] rounded-xl border p-2.5 text-left transition cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                      }`}
                    >
                      <p className="text-xs font-extrabold">{b.label}</p>
                      <p className="text-[11px] opacity-80">{b.subtitle}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                Skin Tone
              </p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {(Object.keys(SKIN_TONES) as AvatarSkinToneId[]).map((id) => {
                  const tone = SKIN_TONES[id];
                  const active = config.skinTone === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({ ...prev, skinTone: id }))
                      }
                      className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border p-2 text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                      }`}
                    >
                      <span
                        className="h-5 w-5 rounded-full border border-black/20"
                        style={{ backgroundColor: tone.base }}
                      />
                      <span className="truncate max-w-full">{tone.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Hairstyles + Hair Color */}
        {tab === 'hair' && (
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                Hairstyle (10 Styles)
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {HAIR_STYLES.map((h) => {
                  const active = config.hairStyle === h.id;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          hairStyle: h.id as AvatarHairStyleId,
                        }))
                      }
                      className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-xs font-bold transition cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                      }`}
                    >
                      {h.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                Hair Color
              </p>
              <div className="grid grid-cols-4 gap-2">
                {(Object.keys(HAIR_COLORS) as AvatarHairColorId[]).map((id) => {
                  const c = HAIR_COLORS[id];
                  const active = config.hairColor === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({ ...prev, hairColor: id }))
                      }
                      className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-2.5 text-xs font-bold transition cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                      }`}
                    >
                      <span
                        className="h-4 w-4 shrink-0 rounded-full border border-white/25"
                        style={{ backgroundColor: c.base }}
                      />
                      <span className="truncate">{c.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Beard & Facial Hair */}
        {tab === 'beard' && (
          <div className="space-y-3">
            <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
              Beard &amp; Facial Hair Style
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {BEARD_STYLES.map((b) => {
                const active = config.beardStyle === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        beardStyle: b.id as AvatarBeardStyleId,
                      }))
                    }
                    className={`flex min-h-[46px] items-center justify-between rounded-xl border px-3.5 text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                    }`}
                  >
                    <span>{b.label}</span>
                    {active && <Check className="h-3.5 w-3.5" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 4: Dressing / Outfit Styles + Color */}
        {tab === 'outfit' && (
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                Dressing Style
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {OUTFIT_STYLES.map((o) => {
                  const active = config.outfitStyle === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          outfitStyle: o.id as AvatarOutfitStyleId,
                        }))
                      }
                      className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold transition cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                      }`}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                Outfit Color
              </p>
              <div className="grid grid-cols-4 gap-2">
                {(Object.keys(OUTFIT_COLORS) as AvatarOutfitColorId[]).map(
                  (id) => {
                    const c = OUTFIT_COLORS[id];
                    const active = config.outfitColor === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() =>
                          setConfig((prev) => ({ ...prev, outfitColor: id }))
                        }
                        className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-2.5 text-xs font-bold transition cursor-pointer ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                            : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                        }`}
                      >
                        <span
                          className="h-4 w-4 shrink-0 rounded-full border border-black/20"
                          style={{ backgroundColor: c.primary }}
                        />
                        <span className="truncate">{c.label}</span>
                      </button>
                    );
                  }
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 5: Accessories & Backdrop Aura */}
        {tab === 'style' && (
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                Accessories
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {ACCESSORIES.map((acc) => {
                  const active = config.accessory === acc.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          accessory: acc.id as AvatarAccessoryId,
                        }))
                      }
                      className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold transition cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                      }`}
                    >
                      {acc.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                Backdrop Color
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(BG_COLORS) as AvatarBgColorId[]).map((id) => {
                  const b = BG_COLORS[id];
                  const active = config.bgColor === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({ ...prev, bgColor: id }))
                      }
                      className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-2.5 text-xs font-bold transition cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]'
                      }`}
                    >
                      <span
                        className="h-4 w-4 shrink-0 rounded-full"
                        style={{ backgroundColor: b.inner }}
                      />
                      <span className="truncate">{b.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-bold text-[var(--text)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="save-custom-avatar"
            onClick={handleSave}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-5 text-xs sm:text-sm font-extrabold text-[var(--accent-contrast)] hover:opacity-95 cursor-pointer"
          >
            <Check className="h-4 w-4" />
            <span>Save Avatar</span>
          </button>
        </div>
      </div>
    </div>
  );
}
