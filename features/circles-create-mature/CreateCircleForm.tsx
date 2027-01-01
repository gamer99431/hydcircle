'use client';

import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Globe,
  Loader2,
  Lock,
  Search,
  X,
} from 'lucide-react';
import { DEFAULT_CIRCLE_JOIN_QUESTION } from '@/lib/circles';
import {
  CATEGORY_LIMIT_NOTICE,
  CIRCLE_CATEGORIES,
  MAX_CIRCLE_CATEGORIES,
  MAX_CIRCLE_DESCRIPTION_LENGTH,
  MAX_CIRCLE_NAME_LENGTH,
  MATURE_AGE_GATE_SUBTITLE,
  type CircleCategoryName,
} from './constants';
import { createCircleWithMetadata } from './matureService';
import type {
  CreateCircleFieldErrors,
  CreateCircleFormProps,
} from './types';
import {
  clampCircleDescription,
  filterCircleCategories,
  getCategoryLimitError,
  slugifyCircleName,
  validateCreateCircleInput,
  validateCircleName,
} from './validation';

function categoryTestId(category: string): string {
  return `create-circle-category-${category
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')}`;
}

export function CreateCircleForm({
  activeCity = 'hyderabad',
  cityName = 'Hyderabad',
  currentUserId = 'local-user',
  existingSlugs,
  isLocalPreview = false,
  onBack,
  onCreated,
  onNotify,
}: CreateCircleFormProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categories, setCategories] = useState<CircleCategoryName[]>([]);
  const [categorySearch, setCategorySearch] = useState('');
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [isMature, setIsMature] = useState(false);
  const [visibility, setVisibility] = useState<'public' | 'private'>('private');
  const [joinQuestion, setJoinQuestion] = useState(
    DEFAULT_CIRCLE_JOIN_QUESTION
  );
  const [fieldErrors, setFieldErrors] = useState<CreateCircleFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submitInFlight = useRef(false);

  const filteredCategories = useMemo(
    () => filterCircleCategories(categorySearch),
    [categorySearch]
  );

  const slugPreview = useMemo(
    () => slugifyCircleName(name, existingSlugs),
    [existingSlugs, name]
  );

  const descriptionLength = description.length;

  function clearFieldError(key: keyof CreateCircleFieldErrors) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function handleNameChange(nextName: string) {
    setName(nextName);
    clearFieldError('name');
    setSubmitError(null);
  }

  function handleDescriptionChange(nextDescription: string) {
    // Hard cap in the UI while validation still rejects >180 programmatically.
    const capped = clampCircleDescription(nextDescription);
    setDescription(capped);
    clearFieldError('description');
    setSubmitError(null);
  }

  function handleToggleCategory(category: CircleCategoryName) {
    setSubmitError(null);
    setCategories((prev) => {
      if (prev.includes(category)) {
        const next = prev.filter((item) => item !== category);
        setCategoryError(null);
        clearFieldError('categories');
        return next;
      }
      if (prev.length >= MAX_CIRCLE_CATEGORIES) {
        setCategoryError(CATEGORY_LIMIT_NOTICE);
        return prev;
      }
      const next = [...prev, category];
      setCategoryError(getCategoryLimitError(next));
      clearFieldError('categories');
      return next;
    });
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitInFlight.current) return;

    const validation = validateCreateCircleInput({
      name,
      description,
      categories,
      isMature,
      citySlug: activeCity,
      visibility,
      joinQuestion,
      createdBy: currentUserId,
    });

    const nextErrors = { ...validation.fieldErrors };
    if (description.length > MAX_CIRCLE_DESCRIPTION_LENGTH) {
      nextErrors.description = `Description must be ${MAX_CIRCLE_DESCRIPTION_LENGTH} characters or fewer.`;
    }
    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0 || !validation.valid) {
      const message =
        Object.values(nextErrors)[0] ??
        validation.error ??
        'Please fix the highlighted fields.';
      setSubmitError(message);
      return;
    }

    setCategoryError(null);

    submitInFlight.current = true;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const { circle, creatorMember } = await createCircleWithMetadata(
        {
          name: validation.normalized.name,
          slug: validation.normalized.slug,
          description: validation.normalized.description,
          categories: validation.normalized.categories,
          isMature: validation.normalized.isMature,
          citySlug: validation.normalized.citySlug,
          visibility: validation.normalized.visibility,
          joinQuestion: validation.normalized.joinQuestion,
          createdBy: validation.normalized.createdBy,
          isLocalPreview,
        },
        {
          isLocalPreview,
          existingSlugs,
          currentUserId,
        }
      );

      onCreated(circle, creatorMember);
      onNotify?.(
        isLocalPreview
          ? `Created ${circle.name} in ${cityName}!`
          : `Created ${circle.name}!`,
        'success'
      );
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'Could not create circle.';
      setSubmitError(message);
      onNotify?.(message, 'error');
    } finally {
      submitInFlight.current = false;
      setSubmitting(false);
    }
  }

  const nameHint =
    fieldErrors.name ??
    (name.length > 0 && !validateCircleName(name).valid
      ? validateCircleName(name).error
      : null);

  return (
    <section
      aria-label="Create Circle"
      data-testid="create-circle-screen"
      className="space-y-4"
    >
      <div className="flex items-center gap-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Circles"
            data-testid="create-circle-back-btn"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        )}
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
        noValidate
        data-testid="create-circle-form"
        className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
      >
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="create-circle-name"
              className="block text-xs font-bold text-[var(--text)]"
            >
              Circle Name
            </label>
            <span
              data-testid="create-circle-name-counter"
              className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]"
            >
              {name.length} / {MAX_CIRCLE_NAME_LENGTH}
            </span>
          </div>
          <input
            id="create-circle-name"
            data-testid="create-circle-name-input"
            type="text"
            maxLength={MAX_CIRCLE_NAME_LENGTH}
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            onInput={(e) => handleNameChange(e.currentTarget.value)}
            placeholder={`e.g. ${cityName} Midnight Riders`}
            aria-invalid={Boolean(nameHint)}
            aria-describedby="create-circle-slug-preview"
            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text)]"
          />
          <p
            id="create-circle-slug-preview"
            data-testid="create-circle-slug-preview"
            className="truncate text-[11px] font-medium text-[var(--text-muted)]"
          >
            Slug preview: <span className="text-[var(--text)]">/{slugPreview}</span>
          </p>
          {nameHint && (
            <p
              role="alert"
              data-testid="create-circle-name-error"
              className="text-[11px] font-medium text-[var(--text-muted)]"
            >
              {nameHint}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="create-circle-description"
            className="block text-xs font-bold text-[var(--text)]"
          >
            Description
          </label>
          <textarea
            id="create-circle-description"
            data-testid="create-circle-description-input"
            rows={3}
            maxLength={MAX_CIRCLE_DESCRIPTION_LENGTH}
            value={description}
            onChange={(e) => handleDescriptionChange(e.target.value)}
            onInput={(e) => handleDescriptionChange(e.currentTarget.value)}
            placeholder="Tell people who this circle is for…"
            aria-invalid={Boolean(fieldErrors.description)}
            aria-describedby="create-circle-description-counter"
            className="w-full resize-none rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text)]"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--text-muted)]">
              Optional · keep it crisp
            </span>
            <span
              id="create-circle-description-counter"
              data-testid="create-circle-description-counter"
              className={`text-[11px] font-medium tabular-nums ${
                descriptionLength >= MAX_CIRCLE_DESCRIPTION_LENGTH
                  ? 'text-[var(--text)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              {descriptionLength} / {MAX_CIRCLE_DESCRIPTION_LENGTH}
            </span>
          </div>
          {fieldErrors.description && (
            <p
              role="alert"
              data-testid="create-circle-description-error"
              className="text-[11px] font-medium text-[var(--text-muted)]"
            >
              {fieldErrors.description}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="block text-xs font-bold text-[var(--text)]">
              Categories
            </span>
            <span
              data-testid="create-circle-category-counter"
              className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]"
            >
              {categories.length} / {MAX_CIRCLE_CATEGORIES} selected
            </span>
          </div>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              id="create-circle-category-search"
              data-testid="create-circle-category-search"
              type="text"
              value={categorySearch}
              onChange={(e) => setCategorySearch(e.target.value)}
              onInput={(e) => setCategorySearch(e.currentTarget.value)}
              placeholder="Search categories"
              aria-label="Search categories"
              autoComplete="off"
              className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] pl-9 pr-9 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text)]"
            />
            {categorySearch && (
              <button
                type="button"
                aria-label="Clear category search"
                data-testid="create-circle-category-search-clear"
                onClick={() => setCategorySearch('')}
                className="absolute right-2.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {filteredCategories.length === 0 ? (
            <p
              data-testid="create-circle-category-empty"
              className="rounded-xl border border-dashed border-[var(--border)] px-3 py-4 text-center text-xs text-[var(--text-muted)]"
            >
              No categories match “{categorySearch.trim()}”.
            </p>
          ) : (
            <div
              role="group"
              aria-label="Circle categories"
              data-testid="create-circle-category-list"
              className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto pr-0.5"
            >
              {filteredCategories.map((category) => {
                const selected = categories.includes(category);
                return (
                  <button
                    key={category}
                    type="button"
                    data-testid={categoryTestId(category)}
                    aria-pressed={selected}
                    onClick={() => handleToggleCategory(category)}
                    className={`inline-flex min-h-[34px] items-center rounded-full border px-3 text-xs font-bold transition cursor-pointer ${
                      selected
                        ? 'border-[var(--text)] bg-[var(--text)] text-[var(--bg)]'
                        : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:border-[var(--text)] hover:text-[var(--text)]'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>
          )}
          <p className="text-[11px] text-[var(--text-muted)]">
            Pick 1–{MAX_CIRCLE_CATEGORIES} categories · {CIRCLE_CATEGORIES.length}{' '}
            available
          </p>
          {(categoryError || fieldErrors.categories) && (
            <p
              role="alert"
              data-testid="create-circle-category-error"
              className="text-[11px] font-semibold text-[var(--text)]"
            >
              {categoryError ?? fieldErrors.categories}
            </p>
          )}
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
            Join Question{' '}
            {visibility === 'public' ? '(used if switched to Private)' : ''}
          </label>
          <input
            id="create-circle-question"
            data-testid="create-circle-question-input"
            type="text"
            maxLength={240}
            value={joinQuestion}
            onChange={(e) => {
              setJoinQuestion(e.target.value);
              clearFieldError('joinQuestion');
              setSubmitError(null);
            }}
            onInput={(e) => {
              setJoinQuestion(e.currentTarget.value);
              clearFieldError('joinQuestion');
              setSubmitError(null);
            }}
            aria-invalid={Boolean(fieldErrors.joinQuestion)}
            placeholder={DEFAULT_CIRCLE_JOIN_QUESTION}
            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text)]"
          />
          {fieldErrors.joinQuestion && (
            <p
              role="alert"
              data-testid="create-circle-question-error"
              className="text-[11px] font-medium text-[var(--text-muted)]"
            >
              {fieldErrors.joinQuestion}
            </p>
          )}
        </div>

        <div
          data-testid="create-circle-mature-row"
          className="flex items-start justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5"
        >
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--text)]">
              Mature (18+)
            </p>
            <p
              data-testid="create-circle-mature-subtitle"
              className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]"
            >
              {MATURE_AGE_GATE_SUBTITLE}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isMature}
            aria-label="Mature (18+)"
            data-testid="create-circle-mature-toggle"
            onClick={() => setIsMature((prev) => !prev)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition ${
              isMature
                ? 'border-[var(--text)] bg-[var(--text)]'
                : 'border-[var(--border)] bg-[var(--surface)]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-block h-4 w-4 rounded-full transition-transform ${
                isMature
                  ? 'translate-x-6 bg-[var(--bg)]'
                  : 'translate-x-1 bg-[var(--text-muted)]'
              }`}
            />
          </button>
        </div>

        {submitError && (
          <p
            role="alert"
            data-testid="create-circle-error"
            className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-semibold text-[var(--text)]"
          >
            {submitError}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          data-testid="create-circle-submit-btn"
          className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--text)] px-5 text-sm font-extrabold text-[var(--bg)] transition hover:opacity-90 disabled:opacity-50"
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

export default CreateCircleForm;
