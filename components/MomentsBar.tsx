'use client';

import { useState, useRef } from 'react';
import { Plus, X, Upload, Trash2 } from 'lucide-react';
import type { Moment, Profile } from '@/lib/types';
import { MOMENT_GRADIENTS, QUICK_EMOJIS, timeAgo } from '@/lib/constants';
import { uploadMediaFile } from '@/lib/media';
import { Avatar } from './Avatar';

interface MomentsBarProps {
  currentUser: Profile;
  moments: Moment[];
  profilesById: Record<string, Profile>;
  onCreateMoment: (data: {
    caption: string;
    emoji: string;
    bg_gradient: string;
    image_url?: string | null;
  }) => Promise<void>;
  onDeleteMoment: (id: string) => Promise<void>;
  onSelectUser: (profile: Profile) => void;
}

export function MomentsBar({
  currentUser,
  moments,
  profilesById,
  onCreateMoment,
  onDeleteMoment,
  onSelectUser,
}: MomentsBarProps) {
  const [viewing, setViewing] = useState<Moment | null>(null);
  const [creating, setCreating] = useState(false);
  const [caption, setCaption] = useState('');
  const [emoji, setEmoji] = useState('☕');
  const [gradient, setGradient] = useState(MOMENT_GRADIENTS[0]);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handlePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await uploadMediaFile({
      file,
      filename: file.name,
      folder: 'moments',
      userId: currentUser.id,
      compressImageMaxDim: 1080,
    });
    setImageUrl(url);
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!caption.trim() && !imageUrl) return;
    setSaving(true);
    await onCreateMoment({
      caption: caption.trim(),
      emoji,
      bg_gradient: gradient,
      image_url: imageUrl,
    });
    setSaving(false);
    setCaption('');
    setImageUrl(null);
    setCreating(false);
  }

  return (
    <>
      <section className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-3.5">
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--hc-muted)]">
            Hyderabad Moments
          </h2>
          <span className="text-[11px] text-[var(--hc-muted)]">
            {moments.length} active
          </span>
        </div>

        <div className="flex items-center gap-3 overflow-x-auto pb-1">
          {/* Add Moment button */}
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex flex-col items-center gap-1.5 shrink-0 group cursor-pointer"
          >
            <div className="w-14 h-14 rounded-2xl border-2 border-dashed border-[var(--hc-accent-border)] bg-[var(--hc-accent-soft)] flex items-center justify-center text-[var(--hc-accent)] group-hover:scale-105 transition">
              <Plus className="w-6 h-6" />
            </div>
            <span className="text-[11px] font-medium text-[var(--hc-muted)] max-w-[64px] truncate">
              Your Moment
            </span>
          </button>

          {moments.map((m) => {
            const author = profilesById[m.author_id];
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewing(m)}
                className="flex flex-col items-center gap-1.5 shrink-0 group cursor-pointer"
              >
                <div
                  className={`w-14 h-14 rounded-2xl p-0.5 bg-gradient-to-tr ${m.bg_gradient} group-hover:scale-105 transition`}
                >
                  <div className="w-full h-full rounded-[14px] bg-[var(--hc-surface)] flex items-center justify-center overflow-hidden text-xl">
                    {m.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={m.image_url}
                        alt={m.caption || 'Moment'}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{m.emoji || author?.avatar_emoji || '✨'}</span>
                    )}
                  </div>
                </div>
                <span className="text-[11px] font-medium text-[var(--hc-text)] max-w-[68px] truncate">
                  @{author?.username || 'member'}
                </span>
              </button>
            );
          })}

          {moments.length === 0 && (
            <p className="text-xs text-[var(--hc-muted)] pl-1">
              Share what&apos;s happening around Hyderabad right now — chai runs, builds, or biryani finds!
            </p>
          )}
        </div>
      </section>

      {/* View Moment Modal */}
      {viewing && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setViewing(null)}
        >
          <div
            className={`relative w-full max-w-sm rounded-3xl overflow-hidden bg-gradient-to-br ${viewing.bg_gradient} text-white shadow-2xl min-h-[420px] flex flex-col justify-between p-5`}
            onClick={(e) => e.stopPropagation()}
          >
            {viewing.image_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={viewing.image_url}
                alt={viewing.caption}
                className="absolute inset-0 w-full h-full object-cover opacity-85"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/45" />

            <div className="relative z-10 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  const author = profilesById[viewing.author_id];
                  if (author) {
                    setViewing(null);
                    onSelectUser(author);
                  }
                }}
                className="flex items-center gap-2.5 cursor-pointer"
              >
                <Avatar profile={profilesById[viewing.author_id]} size="sm" />
                <div className="text-left">
                  <p className="text-sm font-bold leading-tight">
                    @{profilesById[viewing.author_id]?.username || 'member'}
                  </p>
                  <p className="text-[11px] text-white/80">
                    {timeAgo(viewing.created_at)}
                  </p>
                </div>
              </button>
              <div className="flex items-center gap-1.5">
                {viewing.author_id === currentUser.id && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteMoment(viewing.id);
                      setViewing(null);
                    }}
                    className="p-2 rounded-full bg-black/40 hover:bg-rose-600/80 transition cursor-pointer"
                    title="Delete moment"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewing(null)}
                  className="p-2 rounded-full bg-black/40 hover:bg-black/60 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative z-10 text-center my-auto py-8">
              {!viewing.image_url && (
                <div className="text-6xl mb-4">{viewing.emoji}</div>
              )}
              <p className="text-lg font-semibold leading-snug drop-shadow">
                {viewing.caption}
              </p>
            </div>

            <div className="relative z-10 text-[11px] text-white/75 text-center">
              Hyderabad Moments • Tap outside to close
            </div>
          </div>
        </div>
      )}

      {/* Create Moment Modal */}
      {creating && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCreating(false)}
        >
          <form
            onSubmit={handlePublish}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Post a Hyderabad Moment</h3>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="p-1.5 rounded-lg hover:bg-[var(--hc-surface-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`relative rounded-2xl bg-gradient-to-br ${gradient} text-white p-6 min-h-[180px] flex flex-col items-center justify-center text-center overflow-hidden`}
            >
              {imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={imageUrl}
                  alt="Moment preview"
                  className="absolute inset-0 w-full h-full object-cover opacity-80"
                />
              )}
              <div className="relative z-10 space-y-2">
                {!imageUrl && <div className="text-4xl">{emoji}</div>}
                <p className="text-sm font-semibold drop-shadow">
                  {caption || 'Evening Irani chai & Osmania biscuits!'}
                </p>
              </div>
            </div>

            <input
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={140}
              placeholder="What's happening in Hyderabad right now?"
              className="w-full rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-sm outline-none focus:border-[var(--hc-accent)]"
            />

            <div className="flex flex-wrap gap-1.5">
              {QUICK_EMOJIS.slice(0, 10).map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setEmoji(em)}
                  className={`w-8 h-8 rounded-lg text-base flex items-center justify-center border cursor-pointer ${
                    emoji === em
                      ? 'border-[var(--hc-accent)] bg-[var(--hc-accent-soft)]'
                      : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)]'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {MOMENT_GRADIENTS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGradient(g)}
                    className={`w-6 h-6 rounded-full bg-gradient-to-tr ${g} cursor-pointer ${
                      gradient === g ? 'ring-2 ring-[var(--hc-accent)] ring-offset-2 ring-offset-[var(--hc-surface)]' : ''
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-[var(--hc-border)] bg-[var(--hc-surface-2)] hover:border-[var(--hc-accent)] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {imageUrl ? 'Change Photo' : 'Add Photo'}
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhoto}
                  className="hidden"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving || (!caption.trim() && !imageUrl)}
              className="w-full py-2.5 rounded-xl bg-[var(--hc-accent)] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
            >
              {saving ? 'Sharing...' : 'Share Moment'}
            </button>
          </form>
        </div>
      )}
    </>
  );
}
