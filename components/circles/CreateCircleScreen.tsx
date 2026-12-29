'use client';

import { useState } from 'react';
import { ArrowLeft, Globe, Loader2, Lock } from 'lucide-react';
import { CircleCategoryIcon } from '@/components/circles/CircleCategoryMeta';
import {
  CIRCLE_CATEGORIES,
  DEFAULT_CIRCLE_JOIN_QUESTION,
  slugifyCircleName,
} from '@/lib/circles';
import { supabase } from '@/lib/supabase';
import type {
  Circle,
  CircleCategory,
  CircleMember,
  CircleVisibility,
} from '@/lib/types';

interface CreateCircleScreenProps {
  activeCity: string;
  cityName: string;
  currentUserId: string;
  existingSlugs: ReadonlySet<string>;
  isLocalPreview?: boolean;
  onBack: () => void;
  onCreated: (circle: Circle, creatorMember: CircleMember) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function CreateCircleScreen({
  activeCity,
  cityName,
  currentUserId,
  existingSlugs,
  isLocalPreview = false,
  onBack,
  onCreated,
  onNotify,
}: CreateCircleScreenProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<CircleCategory>('Bike Rides');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<CircleVisibility>('private');
  const [joinQuestion, setJoinQuestion] = useState(
    DEFAULT_CIRCLE_JOIN_QUESTION
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanDesc = description.trim();
    const cleanQuestion =
      joinQuestion.trim() || DEFAULT_CIRCLE_JOIN_QUESTION;

    if (cleanName.length < 2) {
      setErrorMsg('Circle name must be at least 2 characters.');
      return;
    }
    if (!cleanDesc) {
      setErrorMsg('Add a short 1-line description for your circle.');
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    const slug = slugifyCircleName(cleanName, existingSlugs);
    const nowIso = new Date().toISOString();

    if (isLocalPreview) {
      const localCircle: Circle = {
        id: `local-circle-${crypto.randomUUID()}`,
        city_slug: activeCity,
        name: cleanName,
        slug,
        category,
        description: cleanDesc,
        visibility,
        join_question: cleanQuestion,
        member_count: 1,
        created_by: currentUserId,
        created_at: nowIso,
        updated_at: nowIso,
      };
      const creatorMember: CircleMember = {
        circle_id: localCircle.id,
        user_id: currentUserId,
        role: 'admin',
        joined_at: nowIso,
      };
      setSubmitting(false);
      onCreated(localCircle, creatorMember);
      onNotify(`Created ${cleanName} in ${cityName}!`, 'success');
      return;
    }

    const { data, error } = await supabase
      .from('circles')
      .insert({
        city_slug: activeCity,
        name: cleanName,
        slug,
        category,
        description: cleanDesc,
        visibility,
        join_question: cleanQuestion,
        created_by: currentUserId,
      })
      .select('*')
      .single();

    if (error || !data) {
      setSubmitting(false);
      const message = error?.message || 'Could not create circle.';
      setErrorMsg(message);
      onNotify(message, 'error');
      return;
    }

    const createdCircle = {
      ...(data as Circle),
      member_count: Math.max(1, (data as Circle).member_count || 1),
    };

    // Trigger `trg_circles_add_creator_admin` enrolls creator as admin atomically;
    // keep client state synchronized immediately.
    const creatorMember: CircleMember = {
      circle_id: createdCircle.id,
      user_id: currentUserId,
      role: 'admin',
      joined_at: nowIso,
    };

    setSubmitting(false);
    onCreated(createdCircle, creatorMember);
    onNotify(`Created ${createdCircle.name}!`, 'success');
  }

  return (
    <section
      aria-label="Create Circle"
      data-testid="create-circle-screen"
      className="space-y-4"
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Circles"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-base font-extrabold tracking-tight text-[var(--text)]">
            Create Circle
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Launch a {cityName} circle with isolated discussions
          </p>
        </div>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-4"
      >
        <div className="space-y-1.5">
          <label
            htmlFor="create-circle-name"
            className="block text-xs font-bold text-[var(--text)]"
          >
            Circle Name
          </label>
          <input
            id="create-circle-name"
            data-testid="create-circle-name-input"
            type="text"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={`e.g. ${cityName} Midnight Riders`}
            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text)]"
          />
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-bold text-[var(--text)]">
            Category
          </span>
          <div className="flex flex-wrap gap-2">
            {CIRCLE_CATEGORIES.map((cat) => {
              const selected = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  aria-pressed={selected}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition cursor-pointer ${
                    selected
                      ? 'border-[var(--text)] bg-[var(--text)] text-[var(--bg)]'
                      : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <CircleCategoryIcon category={cat} className="h-3.5 w-3.5" />
                  <span>{cat}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="create-circle-desc"
            className="block text-xs font-bold text-[var(--text)]"
          >
            Short Description
          </label>
          <textarea
            id="create-circle-desc"
            data-testid="create-circle-description-input"
            rows={2}
            maxLength={240}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="One crisp line explaining who this circle is for…"
            className="w-full resize-none rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text)]"
          />
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-bold text-[var(--text)]">
            Visibility
          </span>
          <div
            role="group"
            aria-label="Circle visibility"
            className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-1"
          >
            <button
              type="button"
              data-testid="create-circle-vis-public"
              aria-pressed={visibility === 'public'}
              onClick={() => setVisibility('public')}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                visibility === 'public'
                  ? 'bg-[var(--text)] text-[var(--bg)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Public</span>
            </button>
            <button
              type="button"
              data-testid="create-circle-vis-private"
              aria-pressed={visibility === 'private'}
              onClick={() => setVisibility('private')}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                visibility === 'private'
                  ? 'bg-[var(--text)] text-[var(--bg)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Private</span>
            </button>
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            {visibility === 'private'
              ? 'Applicants answer your join question and wait for Admin approval. Discussions stay locked until approved.'
              : 'Anyone in the city can read discussions and join with one tap.'}
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="create-circle-question"
            className="block text-xs font-bold text-[var(--text)]"
          >
            Join Question {visibility === 'public' ? '(used if switched to Private)' : ''}
          </label>
          <input
            id="create-circle-question"
            data-testid="create-circle-question-input"
            type="text"
            maxLength={200}
            value={joinQuestion}
            onChange={(e) => setJoinQuestion(e.target.value)}
            placeholder={DEFAULT_CIRCLE_JOIN_QUESTION}
            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text)]"
          />
        </div>

        {errorMsg && (
          <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-[var(--danger)]">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          data-testid="create-circle-submit-btn"
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[var(--text)] px-5 text-sm font-extrabold text-[var(--bg)] transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Creating Circle…</span>
            </>
          ) : (
            <span>Create Circle</span>
          )}
        </button>
      </form>
    </section>
  );
}
