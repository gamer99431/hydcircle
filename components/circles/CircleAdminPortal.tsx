'use client';

import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Globe,
  Loader2,
  Lock,
  Shield,
  UserMinus,
  X,
} from 'lucide-react';
import { CircleCategoryIcon } from '@/components/circles/CircleCategoryMeta';
import UserAvatar from '@/components/UserAvatar';
import {
  CircleAdminManager,
  getCircleMemberRoleBadge,
  isPlatformFounderRole,
  RoleBadge,
} from '@/features/admin-roles';
import {
  DEFAULT_CIRCLE_JOIN_QUESTION,
} from '@/lib/circles';
import {
  CATEGORY_LIMIT_NOTICE,
  CIRCLE_CATEGORIES as MATURE_CIRCLE_CATEGORIES,
  MAX_CIRCLE_CATEGORIES,
  MAX_CIRCLE_DESCRIPTION_LENGTH,
  MATURE_AGE_GATE_SUBTITLE,
  clampCircleDescription,
  isMatureCircleRecord,
} from '@/features/circles-create-mature';
import { formatRelativeTime } from '@/lib/feed-utils';
import { supabase } from '@/lib/supabase';
import type {
  Circle,
  CircleAdmin,
  CircleCategory,
  CircleJoinRequest,
  CircleMember,
  CircleVisibility,
  PublicProfile,
} from '@/lib/types';

interface CircleAdminPortalProps {
  circle: Circle;
  currentUserId: string;
  currentUsername?: string;
  members: readonly CircleMember[];
  circleAdmins: readonly CircleAdmin[];
  joinRequests: readonly CircleJoinRequest[];
  profilesById: Record<string, PublicProfile>;
  nowMs: number;
  isLocalPreview?: boolean;
  onBack: () => void;
  onOpenUserPopup: (userId: string) => void;
  onCircleUpdated: (updated: Circle) => void;
  onCircleAdminsChanged: (
    circleId: string,
    nextAdmins: CircleAdmin[]
  ) => void;
  onVisibilityChanged: (
    circleId: string,
    nextVisibility: CircleVisibility
  ) => void;
  onRequestApproved: (requestId: string) => void;
  onRequestDeclined: (requestId: string) => void;
  onMemberRemoved: (circleId: string, targetUserId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function CircleAdminPortal({
  circle,
  currentUserId,
  currentUsername,
  members,
  circleAdmins,
  joinRequests,
  profilesById,
  nowMs,
  isLocalPreview = false,
  onBack,
  onOpenUserPopup,
  onCircleUpdated,
  onCircleAdminsChanged,
  onVisibilityChanged,
  onRequestApproved,
  onRequestDeclined,
  onMemberRemoved,
  onNotify,
}: CircleAdminPortalProps) {
  const [titleDraft, setTitleDraft] = useState(circle.name);
  const [categoriesDraft, setCategoriesDraft] = useState<string[]>(() => {
    const existing = Array.isArray(circle.categories)
      ? circle.categories
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter(Boolean)
      : [];
    if (existing.length > 0) return existing.slice(0, MAX_CIRCLE_CATEGORIES);
    return circle.category ? [circle.category] : [];
  });
  const [categoryNotice, setCategoryNotice] = useState<string | null>(null);
  const [descDraft, setDescDraft] = useState(() =>
    clampCircleDescription(circle.description)
  );
  const [isMatureDraft, setIsMatureDraft] = useState(() =>
    isMatureCircleRecord(circle)
  );
  const [questionDraft, setQuestionDraft] = useState(
    circle.join_question || DEFAULT_CIRCLE_JOIN_QUESTION
  );

  const selectableCategories = useMemo(() => {
    const set = new Set<string>(MATURE_CIRCLE_CATEGORIES);
    for (const item of categoriesDraft) {
      if (item) set.add(item);
    }
    return [...set];
  }, [categoriesDraft]);

  function handleToggleAdminCategory(cat: string) {
    setCategoriesDraft((prev) => {
      if (prev.includes(cat)) {
        setCategoryNotice(null);
        return prev.filter((item) => item !== cat);
      }
      if (prev.length >= MAX_CIRCLE_CATEGORIES) {
        setCategoryNotice(CATEGORY_LIMIT_NOTICE);
        return prev;
      }
      setCategoryNotice(null);
      return [...prev, cat];
    });
  }

  const [savingVisibility, setSavingVisibility] = useState(false);
  const [savingQuestion, setSavingQuestion] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);
  const [workingRequestId, setWorkingRequestId] = useState<string | null>(null);
  const [confirmRemoveUserId, setConfirmRemoveUserId] = useState<string | null>(
    null
  );
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);

  const circleMembers = useMemo(() => {
    const adminIds = new Set(
      circleAdmins
        .filter((admin) => admin.circle_id === circle.id)
        .map((admin) => admin.user_id)
    );
    const rank = (member: CircleMember) => {
      if (circle.created_by === member.user_id) return 0;
      if (adminIds.has(member.user_id) || member.role === 'admin') return 1;
      return 2;
    };
    return members
      .filter((m) => m.circle_id === circle.id)
      .sort((a, b) => {
        const rankDiff = rank(a) - rank(b);
        if (rankDiff !== 0) return rankDiff;
        return Date.parse(a.joined_at) - Date.parse(b.joined_at);
      });
  }, [circle.created_by, circle.id, circleAdmins, members]);

  const scopedCircleAdmins = useMemo(
    () => circleAdmins.filter((admin) => admin.circle_id === circle.id),
    [circle.id, circleAdmins]
  );

  const pendingRequests = useMemo(
    () =>
      joinRequests
        .filter((r) => r.circle_id === circle.id && r.status === 'pending')
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)),
    [circle.id, joinRequests]
  );

  async function handleSwitchVisibility(nextVisibility: CircleVisibility) {
    if (nextVisibility === circle.visibility || savingVisibility) return;
    setSavingVisibility(true);

    if (!isLocalPreview) {
      const { error } = await supabase
        .from('circles')
        .update({ visibility: nextVisibility })
        .eq('id', circle.id);

      if (error) {
        setSavingVisibility(false);
        onNotify(error.message, 'error');
        return;
      }
    }

    const autoApprovedCount =
      circle.visibility === 'private' && nextVisibility === 'public'
        ? pendingRequests.length
        : 0;
    onVisibilityChanged(circle.id, nextVisibility);
    setSavingVisibility(false);
    onNotify(
      nextVisibility === 'public'
        ? autoApprovedCount > 0
          ? `Circle is now Public (${autoApprovedCount} pending request${autoApprovedCount === 1 ? '' : 's'} approved).`
          : 'Circle is now Public.'
        : 'Circle is now Private.',
      'success'
    );
  }

  async function handleSaveQuestion(event: React.FormEvent) {
    event.preventDefault();
    const clean =
      questionDraft.trim() || DEFAULT_CIRCLE_JOIN_QUESTION;
    if (clean.length < 3 || clean.length > 240) {
      onNotify('Join question must be between 3 and 240 characters.', 'error');
      return;
    }
    setSavingQuestion(true);

    if (!isLocalPreview) {
      const { data, error } = await supabase
        .from('circles')
        .update({ join_question: clean })
        .eq('id', circle.id)
        .select('*')
        .single();

      if (error || !data) {
        setSavingQuestion(false);
        onNotify(error?.message || 'Could not update join question.', 'error');
        return;
      }
      onCircleUpdated(data as Circle);
    } else {
      onCircleUpdated({ ...circle, join_question: clean });
    }

    setQuestionDraft(clean);
    setSavingQuestion(false);
    onNotify('Join question saved.', 'success');
  }

  async function handleSaveDetails(event: React.FormEvent) {
    event.preventDefault();
    const cleanName = titleDraft.trim();
    const cleanDesc = clampCircleDescription(descDraft.trim());
    if (cleanName.length < 2) {
      onNotify('Circle name must be at least 2 characters.', 'error');
      return;
    }
    if (categoriesDraft.length === 0) {
      setCategoryNotice('Select at least 1 category.');
      onNotify('Select at least 1 category.', 'error');
      return;
    }
    if (categoriesDraft.length > MAX_CIRCLE_CATEGORIES) {
      setCategoryNotice(CATEGORY_LIMIT_NOTICE);
      onNotify(CATEGORY_LIMIT_NOTICE, 'error');
      return;
    }

    const primaryCategory = categoriesDraft[0] as CircleCategory;
    setSavingDetails(true);
    if (!isLocalPreview) {
      const { data, error } = await supabase
        .from('circles')
        .update({
          name: cleanName,
          category: primaryCategory,
          categories: categoriesDraft,
          description: cleanDesc,
          is_mature: isMatureDraft,
        })
        .eq('id', circle.id)
        .select('*')
        .single();

      if (error || !data) {
        setSavingDetails(false);
        onNotify(error?.message || 'Could not update circle details.', 'error');
        return;
      }
      onCircleUpdated(data as Circle);
    } else {
      onCircleUpdated({
        ...circle,
        name: cleanName,
        category: primaryCategory,
        categories: categoriesDraft,
        description: cleanDesc,
        is_mature: isMatureDraft,
      });
    }

    setCategoryNotice(null);
    setSavingDetails(false);
    onNotify('Circle details updated.', 'success');
  }

  async function handleApprove(req: CircleJoinRequest) {
    setWorkingRequestId(req.id);
    const applicantHandle =
      profilesById[req.user_id]?.username || 'member';

    if (!isLocalPreview) {
      const { error } = await supabase.rpc('approve_circle_join_request', {
        target_request_id: req.id,
      });
      if (error) {
        setWorkingRequestId(null);
        onNotify(error.message, 'error');
        return;
      }
    }

    onRequestApproved(req.id);
    setWorkingRequestId(null);
    onNotify(`Approved @${applicantHandle} to join ${circle.name}.`, 'success');
  }

  async function handleDecline(req: CircleJoinRequest) {
    setWorkingRequestId(req.id);
    const applicantHandle =
      profilesById[req.user_id]?.username || 'member';

    if (!isLocalPreview) {
      const { error } = await supabase.rpc('decline_circle_join_request', {
        target_request_id: req.id,
      });
      if (error) {
        setWorkingRequestId(null);
        onNotify(error.message, 'error');
        return;
      }
    }

    onRequestDeclined(req.id);
    setWorkingRequestId(null);
    onNotify(`Declined @${applicantHandle}’s request.`, 'info');
  }

  async function handleRemoveMember(targetUserId: string) {
    setRemovingUserId(targetUserId);
    const handle = profilesById[targetUserId]?.username || 'member';

    if (!isLocalPreview) {
      const { error } = await supabase
        .from('circle_members')
        .delete()
        .eq('circle_id', circle.id)
        .eq('user_id', targetUserId);
      if (error) {
        setRemovingUserId(null);
        onNotify(error.message, 'error');
        return;
      }
      if (
        circleAdmins.some(
          (admin) =>
            admin.circle_id === circle.id && admin.user_id === targetUserId
        )
      ) {
        const { error: revokeError } = await supabase
          .from('circle_admins')
          .delete()
          .eq('circle_id', circle.id)
          .eq('user_id', targetUserId);
        if (revokeError) {
          onNotify(revokeError.message, 'error');
        }
      }
    }

    onMemberRemoved(circle.id, targetUserId);
    setRemovingUserId(null);
    setConfirmRemoveUserId(null);
    onNotify(`Removed @${handle} from ${circle.name}.`, 'info');
  }

  return (
    <section
      aria-label="Circle Admin Portal"
      data-testid="circle-admin-portal"
      className="space-y-4"
    >
      {/* Header: <- Circle Admin */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Circle"
            data-testid="circle-admin-back-btn"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Shield className="h-4 w-4 shrink-0 text-[var(--text)]" />
              <h1 className="truncate text-base font-extrabold tracking-tight text-[var(--text)]">
                Circle Admin
              </h1>
            </div>
            <p className="truncate text-xs text-[var(--text-muted)]">
              {circle.name}
            </p>
          </div>
        </div>

        <span className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-[11px] font-bold text-[var(--text)]">
          {pendingRequests.length} pending
        </span>
      </div>

      {/* 1. Join Requests Queue */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-[var(--text)]">
            Join Requests
          </h2>
          <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[var(--text-muted)]">
            {pendingRequests.length}
          </span>
        </div>

        {pendingRequests.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-4 text-center text-xs text-[var(--text-muted)]">
            No pending join applications right now.
          </p>
        ) : (
          <div className="space-y-3" data-testid="circle-admin-requests-list">
            {pendingRequests.map((req) => {
              const applicant = profilesById[req.user_id];
              const handle = applicant?.username || 'member';
              const busy = workingRequestId === req.id;

              return (
                <div
                  key={req.id}
                  data-testid={`join-request-card-${handle}`}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenUserPopup(req.user_id)}
                      className="flex min-w-0 items-center gap-2.5 text-left cursor-pointer"
                    >
                      <UserAvatar
                        avatarUrl={applicant?.avatar_url}
                        avatarIcon={applicant?.avatar_icon}
                        username={handle}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-[var(--text)]">
                          @{handle}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {formatRelativeTime(req.created_at, nowMs)}
                        </p>
                      </div>
                    </button>
                  </div>

                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      {circle.join_question || DEFAULT_CIRCLE_JOIN_QUESTION}
                    </p>
                    <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--text)]">
                      {req.answer}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={busy}
                      data-testid={`approve-request-${handle}`}
                      onClick={() => void handleApprove(req)}
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--text)] px-3.5 text-xs font-extrabold text-[var(--bg)] transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      <span>Approve</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      data-testid={`decline-request-${handle}`}
                      onClick={() => void handleDecline(req)}
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-extrabold text-[var(--text)] transition hover:border-rose-500/50 hover:text-[var(--danger)] disabled:opacity-50 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Decline</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Scoped Circle Admins */}
      <CircleAdminManager
        circle={circle}
        currentUserId={currentUserId}
        currentUserRole={profilesById[currentUserId]?.role ?? null}
        currentUsername={
          currentUsername ?? profilesById[currentUserId]?.username ?? null
        }
        members={members}
        admins={scopedCircleAdmins}
        profilesById={profilesById}
        isLocalPreview={isLocalPreview}
        onAdminsChange={onCircleAdminsChanged}
        onNotify={onNotify}
      />

      {/* 3. Visibility Switch */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5">
        <div className="space-y-0.5">
          <h2 className="text-sm font-extrabold text-[var(--text)]">
            Circle Visibility
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Switching to Public automatically approves any pending applications.
          </p>
        </div>

        <div
          role="group"
          aria-label="Circle privacy setting"
          data-testid="circle-admin-visibility-toggle"
          className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-1"
        >
          <button
            type="button"
            disabled={savingVisibility}
            aria-pressed={circle.visibility === 'public'}
            data-testid="circle-admin-set-public"
            onClick={() => void handleSwitchVisibility('public')}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              circle.visibility === 'public'
                ? 'bg-[var(--text)] text-[var(--bg)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>Public</span>
          </button>

          <button
            type="button"
            disabled={savingVisibility}
            aria-pressed={circle.visibility === 'private'}
            data-testid="circle-admin-set-private"
            onClick={() => void handleSwitchVisibility('private')}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              circle.visibility === 'private'
                ? 'bg-[var(--text)] text-[var(--bg)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Private</span>
          </button>
        </div>
      </div>

      {/* 3. Join Question Editor */}
      <form
        onSubmit={(e) => void handleSaveQuestion(e)}
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5"
      >
        <label
          htmlFor="admin-join-question"
          className="block text-sm font-extrabold text-[var(--text)]"
        >
          Join Application Question
        </label>
        <input
          id="admin-join-question"
          data-testid="circle-admin-question-input"
          type="text"
          maxLength={200}
          value={questionDraft}
          onChange={(e) => setQuestionDraft(e.target.value)}
          placeholder={DEFAULT_CIRCLE_JOIN_QUESTION}
          className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--text)]"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingQuestion}
            className="inline-flex min-h-[36px] items-center justify-center rounded-full bg-[var(--text)] px-4 text-xs font-extrabold text-[var(--bg)] transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {savingQuestion ? 'Saving…' : 'Save Question'}
          </button>
        </div>
      </form>

      {/* 4. Edit Circle Details */}
      <form
        onSubmit={(e) => void handleSaveDetails(e)}
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3"
      >
        <h2 className="text-sm font-extrabold text-[var(--text)]">
          Circle Details
        </h2>

        <div className="space-y-1">
          <label
            htmlFor="admin-circle-title"
            className="block text-xs font-bold text-[var(--text-muted)]"
          >
            Title
          </label>
          <input
            id="admin-circle-title"
            type="text"
            maxLength={80}
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--text)]"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="block text-xs font-bold text-[var(--text-muted)]">
              Categories
            </span>
            <span className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
              {categoriesDraft.length} / {MAX_CIRCLE_CATEGORIES} selected
            </span>
          </div>
          <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto pr-0.5">
            {selectableCategories.map((cat) => {
              const active = categoriesDraft.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleToggleAdminCategory(cat)}
                  className={`inline-flex min-h-[34px] items-center gap-1 rounded-full border px-3 text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'border-[var(--text)] bg-[var(--text)] text-[var(--bg)]'
                      : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <CircleCategoryIcon
                    category={cat as CircleCategory}
                    className="h-3.5 w-3.5"
                  />
                  <span>{cat}</span>
                </button>
              );
            })}
          </div>
          {categoryNotice && (
            <p role="alert" className="text-[11px] font-semibold text-[var(--text)]">
              {categoryNotice}
            </p>
          )}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="admin-circle-desc"
              className="block text-xs font-bold text-[var(--text-muted)]"
            >
              Short Description
            </label>
            <span className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
              {descDraft.length} / {MAX_CIRCLE_DESCRIPTION_LENGTH}
            </span>
          </div>
          <textarea
            id="admin-circle-desc"
            rows={3}
            maxLength={MAX_CIRCLE_DESCRIPTION_LENGTH}
            value={descDraft}
            onChange={(e) =>
              setDescDraft(clampCircleDescription(e.target.value))
            }
            className="w-full resize-none rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm text-[var(--text)] outline-none focus:border-[var(--text)]"
          />
        </div>

        <div className="flex items-start justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--text)]">Mature (18+)</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
              {MATURE_AGE_GATE_SUBTITLE}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isMatureDraft}
            aria-label="Mature (18+)"
            data-testid="circle-admin-mature-toggle"
            onClick={() => setIsMatureDraft((prev) => !prev)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition ${
              isMatureDraft
                ? 'border-[var(--text)] bg-[var(--text)]'
                : 'border-[var(--border)] bg-[var(--surface)]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-block h-4 w-4 rounded-full transition-transform ${
                isMatureDraft
                  ? 'translate-x-6 bg-[var(--bg)]'
                  : 'translate-x-1 bg-[var(--text-muted)]'
              }`}
            />
          </button>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingDetails}
            className="inline-flex min-h-[36px] items-center justify-center rounded-full bg-[var(--text)] px-4 text-xs font-extrabold text-[var(--bg)] transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {savingDetails ? 'Saving…' : 'Save Details'}
          </button>
        </div>
      </form>

      {/* 5. Manage Members (People in Circle) */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-[var(--text)]">
            People in Circle
          </h2>
          <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[var(--text-muted)]">
            {circleMembers.length}
          </span>
        </div>

        <div className="space-y-2">
          {circleMembers.map((member) => {
            const person = profilesById[member.user_id];
            const handle = person?.username || 'member';
            const isSelf = member.user_id === currentUserId;
            const confirming = confirmRemoveUserId === member.user_id;
            const isProtected =
              member.user_id === circle.created_by ||
              isPlatformFounderRole(person?.role, person?.username);
            const roleBadge = getCircleMemberRoleBadge({
              circle,
              memberUserId: member.user_id,
              profile: person,
              circleAdmins,
            });

            return (
              <div
                key={member.user_id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5"
              >
                <button
                  type="button"
                  onClick={() => onOpenUserPopup(member.user_id)}
                  className="flex min-w-0 items-center gap-2.5 text-left cursor-pointer"
                >
                  <UserAvatar
                    avatarUrl={person?.avatar_url}
                    avatarIcon={person?.avatar_icon}
                    username={handle}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-extrabold text-[var(--text)]">
                        @{handle}
                      </span>
                      <RoleBadge role={roleBadge} />
                    </div>
                  </div>
                </button>

                {!isSelf && !isProtected && (
                  <div className="shrink-0">
                    {confirming ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={removingUserId === member.user_id}
                          onClick={() => void handleRemoveMember(member.user_id)}
                          className="min-h-[30px] rounded-full bg-rose-600 px-3 text-[11px] font-bold text-white cursor-pointer"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveUserId(null)}
                          className="min-h-[30px] rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[11px] font-semibold text-[var(--text)] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Remove @${handle}`}
                        onClick={() => setConfirmRemoveUserId(member.user_id)}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[11px] font-bold text-[var(--text-muted)] hover:border-rose-500/40 hover:text-[var(--danger)] cursor-pointer"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
