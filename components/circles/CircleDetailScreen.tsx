'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowUp,
  Clock,
  Globe,
  Loader2,
  Lock,
  MoreHorizontal,
  Reply,
  Shield,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { CircleCategoryIcon } from '@/components/circles/CircleCategoryMeta';
import GifPickerSheet from '@/components/GifPickerSheet';
import { Motion } from '@/components/Motion';
import UserAvatar from '@/components/UserAvatar';
import {
  DEFAULT_CIRCLE_JOIN_QUESTION,
  getCircleAccessState,
  groupCircleDiscussions,
} from '@/lib/circles';
import { formatRelativeTime } from '@/lib/feed-utils';
import { supabase } from '@/lib/supabase';
import { useAppBackLayer } from '@/lib/use-app-history';
import {
  getCircleMemberRoleBadge,
  RoleBadge,
} from '@/features/admin-roles';
import {
  MatureMediaBlur,
  isMatureCircleRecord,
} from '@/features/circles-create-mature';
import type {
  AppNotification,
  Circle,
  CircleAdmin,
  CircleDiscussion,
  CircleJoinRequest,
  CircleMember,
  PublicProfile,
} from '@/lib/types';

interface CircleDetailScreenProps {
  circle: Circle;
  currentUserId: string;
  currentUsername: string;
  members: readonly CircleMember[];
  circleAdmins: readonly CircleAdmin[];
  joinRequests: readonly CircleJoinRequest[];
  discussions: readonly CircleDiscussion[];
  profilesById: Record<string, PublicProfile>;
  blockedIds: ReadonlySet<string>;
  nowMs: number;
  isLocalPreview?: boolean;
  blurMatureMedia?: boolean;
  initialOpenJoinSheet?: boolean;
  onInitialJoinSheetHandled?: () => void;
  onBack: () => void;
  onOpenAdmin: () => void;
  onOpenUserPopup: (userId: string) => void;
  onJoinedPublic: (member: CircleMember) => void;
  onLeftCircle: (circleId: string, userId: string) => void;
  onApplicationSubmitted: (
    request: CircleJoinRequest,
    localAdminNotifications: AppNotification[]
  ) => void;
  onApplicationCancelled: (requestId: string) => void;
  onDiscussionCreated: (discussion: CircleDiscussion) => void;
  onDiscussionDeleted: (discussionId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function CircleDetailScreen({
  circle,
  currentUserId,
  currentUsername,
  members,
  circleAdmins,
  joinRequests,
  discussions,
  profilesById,
  blockedIds,
  nowMs,
  isLocalPreview = false,
  blurMatureMedia = true,
  initialOpenJoinSheet = false,
  onInitialJoinSheetHandled,
  onBack,
  onOpenAdmin,
  onOpenUserPopup,
  onJoinedPublic,
  onLeftCircle,
  onApplicationSubmitted,
  onApplicationCancelled,
  onDiscussionCreated,
  onDiscussionDeleted,
  onNotify,
}: CircleDetailScreenProps) {
  const [joinSheetOpen, setJoinSheetOpen] = useState(false);
  const [answerDraft, setAnswerDraft] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [submittingAction, setSubmittingAction] = useState(false);

  const [membersModalOpen, setMembersModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [confirmCancelReqOpen, setConfirmCancelReqOpen] = useState(false);

  // Circle-only Option B Discussion Composer state
  const [draft, setDraft] = useState('');
  const [gif, setGif] = useState<string | null>(null);
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [replyTarget, setReplyTarget] = useState<{
    parentId: string;
    username: string;
  } | null>(null);
  const [sendingPost, setSendingPost] = useState(false);
  const [confirmDeleteDiscId, setConfirmDeleteDiscId] = useState<string | null>(
    null
  );
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  useAppBackLayer({
    kind: 'circle-join-sheet',
    active: joinSheetOpen,
    onClose: () => setJoinSheetOpen(false),
  });
  useAppBackLayer({
    kind: 'circle-members-modal',
    active: membersModalOpen,
    onClose: () => setMembersModalOpen(false),
  });
  useAppBackLayer({
    kind: 'circle-leave-confirm',
    active: confirmLeaveOpen,
    onClose: () => setConfirmLeaveOpen(false),
  });
  useAppBackLayer({
    kind: 'circle-cancel-request-confirm',
    active: confirmCancelReqOpen,
    onClose: () => setConfirmCancelReqOpen(false),
  });

  useEffect(() => {
    if (!joinSheetOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submittingAction) {
        setJoinSheetOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [joinSheetOpen, submittingAction]);

  useLayoutEffect(() => {
    const field = composerRef.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }, [draft]);

  const access = useMemo(
    () =>
      getCircleAccessState({
        circle,
        userId: currentUserId,
        members,
        joinRequests,
        circleAdmins,
      }),
    [circle, circleAdmins, currentUserId, joinRequests, members]
  );

  useEffect(() => {
    if (!initialOpenJoinSheet) return;
    const timer = window.setTimeout(() => {
      if (access.ctaState === 'apply_private') {
        setJoinError(null);
        setJoinSheetOpen(true);
      }
      onInitialJoinSheetHandled?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [access.ctaState, initialOpenJoinSheet, onInitialJoinSheetHandled]);

  const visibleMembers = useMemo(
    () => {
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
        .filter(
          (m) => m.circle_id === circle.id && !blockedIds.has(m.user_id)
        )
        .sort((a, b) => {
          const rankDiff = rank(a) - rank(b);
          if (rankDiff !== 0) return rankDiff;
          return Date.parse(a.joined_at) - Date.parse(b.joined_at);
        });
    },
    [blockedIds, circle.created_by, circle.id, circleAdmins, members]
  );

  const totalMemberCount = Math.max(circle.member_count, visibleMembers.length);

  const pendingRequestCount = useMemo(
    () =>
      joinRequests.filter(
        (r) => r.circle_id === circle.id && r.status === 'pending'
      ).length,
    [circle.id, joinRequests]
  );

  const threads = useMemo(
    () =>
      access.canReadDiscussions
        ? groupCircleDiscussions(discussions, circle.id, blockedIds)
        : [],
    [access.canReadDiscussions, blockedIds, circle.id, discussions]
  );

  async function handleJoinPublicCircle() {
    if (submittingAction) return;
    setSubmittingAction(true);
    const nowIso = new Date().toISOString();

    if (!isLocalPreview) {
      const { error } = await supabase.from('circle_members').insert({
        circle_id: circle.id,
        user_id: currentUserId,
        role: 'member',
      });
      if (error) {
        setSubmittingAction(false);
        onNotify(error.message, 'error');
        return;
      }
    }

    onJoinedPublic({
      circle_id: circle.id,
      user_id: currentUserId,
      role: 'member',
      joined_at: nowIso,
    });
    setSubmittingAction(false);
    onNotify(`Joined ${circle.name}!`, 'success');
  }

  async function handleSubmitApplication(event: React.FormEvent) {
    event.preventDefault();
    const cleanAnswer = answerDraft.trim();
    if (!cleanAnswer) {
      setJoinError('Please share a short answer before submitting.');
      return;
    }

    setJoinError(null);
    setSubmittingAction(true);
    const nowIso = new Date().toISOString();

    if (isLocalPreview) {
      const createdReq: CircleJoinRequest = {
        id: `local-cjr-${crypto.randomUUID()}`,
        circle_id: circle.id,
        user_id: currentUserId,
        answer: cleanAnswer,
        status: 'pending',
        created_at: nowIso,
        reviewed_at: null,
      };
      const adminMemberIds = new Set<string>();
      if (circle.created_by) adminMemberIds.add(circle.created_by);
      for (const admin of circleAdmins) {
        if (admin.circle_id === circle.id) adminMemberIds.add(admin.user_id);
      }
      for (const member of members) {
        if (
          member.circle_id === circle.id &&
          member.role === 'admin'
        ) {
          adminMemberIds.add(member.user_id);
        }
      }
      adminMemberIds.delete(currentUserId);
      const adminNotifications: AppNotification[] = [
        ...adminMemberIds,
      ].map((recipientId) => ({
        id: `local-notif-${crypto.randomUUID()}`,
        recipient_id: recipientId,
        actor_id: currentUserId,
        kind: 'circle_join_request',
        circle_id: circle.id,
        message: `@${currentUsername} requested to join ${circle.name}`,
        read_at: null,
        created_at: nowIso,
      }));
      setSubmittingAction(false);
      setAnswerDraft('');
      setJoinSheetOpen(false);
      onApplicationSubmitted(createdReq, adminNotifications);
      onNotify(`Application sent to ${circle.name} admins.`, 'success');
      return;
    }

    const { data, error } = await supabase
      .from('circle_join_requests')
      .upsert(
        {
          circle_id: circle.id,
          user_id: currentUserId,
          answer: cleanAnswer,
          status: 'pending',
          reviewed_at: null,
        },
        { onConflict: 'circle_id,user_id' }
      )
      .select('*')
      .single();

    if (error || !data) {
      setSubmittingAction(false);
      const msg = error?.message || 'Could not submit application.';
      setJoinError(msg);
      onNotify(msg, 'error');
      return;
    }

    setSubmittingAction(false);
    setAnswerDraft('');
    setJoinSheetOpen(false);
    onApplicationSubmitted(data as CircleJoinRequest, []);
    onNotify(`Application sent to ${circle.name} admins.`, 'success');
  }

  async function handleCancelPendingRequest() {
    if (!access.pendingRequest || submittingAction) return;
    setSubmittingAction(true);

    if (!isLocalPreview) {
      const { error } = await supabase
        .from('circle_join_requests')
        .delete()
        .eq('id', access.pendingRequest.id);
      if (error) {
        setSubmittingAction(false);
        onNotify(error.message, 'error');
        return;
      }
    }

    const reqId = access.pendingRequest.id;
    setSubmittingAction(false);
    setConfirmCancelReqOpen(false);
    onApplicationCancelled(reqId);
    onNotify('Join application cancelled.', 'info');
  }

  async function handleLeaveCircle() {
    if (submittingAction) return;
    const otherAdminIds = new Set(
      circleAdmins
        .filter(
          (admin) =>
            admin.circle_id === circle.id &&
            admin.user_id !== currentUserId
        )
        .map((admin) => admin.user_id)
    );
    if (
      circle.created_by &&
      circle.created_by !== currentUserId
    ) {
      otherAdminIds.add(circle.created_by);
    }
    for (const m of members) {
      if (
        m.circle_id === circle.id &&
        m.role === 'admin' &&
        m.user_id !== currentUserId
      ) {
        otherAdminIds.add(m.user_id);
      }
    }
    const otherAdmins = [...otherAdminIds];
    if (access.isAdmin && otherAdmins.length === 0 && totalMemberCount > 1) {
      setConfirmLeaveOpen(false);
      onNotify(
        'You are the only Circle Admin — manage members in Circle Admin.',
        'info'
      );
      return;
    }

    setSubmittingAction(true);
    if (!isLocalPreview) {
      const { error } = await supabase
        .from('circle_members')
        .delete()
        .eq('circle_id', circle.id)
        .eq('user_id', currentUserId);
      if (error) {
        setSubmittingAction(false);
        onNotify(error.message, 'error');
        return;
      }
    }

    setSubmittingAction(false);
    setConfirmLeaveOpen(false);
    setMenuOpen(false);
    onLeftCircle(circle.id, currentUserId);
    onNotify(`Left ${circle.name}.`, 'info');
  }

  const canSendDiscussion =
    access.canPostDiscussions && !sendingPost && (!!draft.trim() || !!gif);

  async function handleSendDiscussion(event: React.FormEvent) {
    event.preventDefault();
    if (!canSendDiscussion) return;

    setSendingPost(true);
    const cleanText = draft.trim() || null;
    const nowIso = new Date().toISOString();

    if (isLocalPreview) {
      const created: CircleDiscussion = {
        id: `local-cdisc-${crypto.randomUUID()}`,
        circle_id: circle.id,
        parent_id: replyTarget?.parentId ?? null,
        user_id: currentUserId,
        content: cleanText,
        gif_url: gif,
        created_at: nowIso,
      };
      onDiscussionCreated(created);
      setDraft('');
      setGif(null);
      setReplyTarget(null);
      setSendingPost(false);
      return;
    }

    const { data, error } = await supabase
      .from('circle_discussions')
      .insert({
        circle_id: circle.id,
        parent_id: replyTarget?.parentId ?? null,
        user_id: currentUserId,
        content: cleanText,
        gif_url: gif,
      })
      .select('*')
      .single();

    setSendingPost(false);
    if (error || !data) {
      onNotify(error?.message || 'Could not post to circle.', 'error');
      return;
    }

    onDiscussionCreated(data as CircleDiscussion);
    setDraft('');
    setGif(null);
    setReplyTarget(null);
  }

  async function handleDeleteDiscussion(discussionId: string) {
    if (!isLocalPreview) {
      const { error } = await supabase
        .from('circle_discussions')
        .delete()
        .eq('id', discussionId);
      if (error) {
        onNotify(error.message, 'error');
        return;
      }
    }
    setConfirmDeleteDiscId(null);
    onDiscussionDeleted(discussionId);
    onNotify('Discussion removed.', 'info');
  }

  const spineClass =
    'pointer-events-none absolute left-4 w-[1.5px] -translate-x-1/2 bg-[var(--thread-spine)]';

  return (
    <section
      aria-label={circle.name}
      data-testid="circle-detail-screen"
      className="space-y-4"
    >
      {/* Top Header: <- Title + Badges + Admin / ... */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Circles"
            data-testid="circle-detail-back-btn"
            className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="min-w-0 space-y-1">
            <h1 className="break-words text-lg font-extrabold leading-tight tracking-tight text-[var(--text)]">
              {circle.name}
            </h1>
            <div className="flex flex-wrap items-center gap-1.5">
              {(circle.categories && circle.categories.length > 0
                ? circle.categories
                : [circle.category]
              ).map((cat, idx) => (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text)]"
                >
                  {idx === 0 && (
                    <CircleCategoryIcon
                      category={cat as Circle['category']}
                      className="h-3 w-3"
                    />
                  )}
                  <span>{cat}</span>
                </span>
              ))}

              {isMatureCircleRecord(circle) && (
                <span
                  data-testid="circle-detail-mature-badge"
                  className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-[var(--text)]"
                >
                  18+
                </span>
              )}

              <span
                data-testid="circle-detail-visibility-badge"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-muted)]"
              >
                {circle.visibility === 'private' ? (
                  <>
                    <Lock className="h-3 w-3" />
                    <span>Private</span>
                  </>
                ) : (
                  <>
                    <Globe className="h-3 w-3" />
                    <span>Public</span>
                  </>
                )}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {access.isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              data-testid="open-circle-admin-btn"
              className="relative inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--text)] bg-[var(--text)] px-3.5 text-xs font-extrabold text-[var(--bg)] transition hover:opacity-90 cursor-pointer"
            >
              <Shield className="h-3.5 w-3.5" />
              <span>Admin</span>
              {pendingRequestCount > 0 && (
                <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold text-white">
                  {pendingRequestCount}
                </span>
              )}
            </button>
          )}

          {access.isMember && (
            <div className="relative">
              <button
                type="button"
                aria-label="Circle member options"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-10 z-20 min-w-[148px] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setConfirmLeaveOpen(true);
                    }}
                    className="flex min-h-[36px] w-full items-center justify-between rounded-xl px-3 text-xs font-bold text-[var(--danger)] hover:bg-[var(--surface-2)] cursor-pointer"
                  >
                    <span>Leave Circle</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Circle Summary Card: Description + People in Circle + Primary CTA */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3.5">
        <p className="text-sm leading-relaxed text-[var(--text)]">
          {circle.description}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
          {/* People in Circle (Overlapping Avatars + Tappable Member Count) */}
          <button
            type="button"
            onClick={() => setMembersModalOpen(true)}
            data-testid="circle-people-trigger"
            className="inline-flex items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] py-1.5 pl-2 pr-3.5 text-left transition hover:border-[var(--text)]/40 cursor-pointer"
          >
            {visibleMembers.length > 0 ? (
              <span className="flex items-center -space-x-2">
                {visibleMembers.slice(0, 4).map((m) => {
                  const person = profilesById[m.user_id];
                  return (
                    <span
                      key={m.user_id}
                      className="inline-flex rounded-full ring-2 ring-[var(--surface-2)]"
                    >
                      <UserAvatar
                        avatarUrl={person?.avatar_url}
                        avatarIcon={person?.avatar_icon}
                        username={person?.username || 'member'}
                        size="xs"
                      />
                    </span>
                  );
                })}
              </span>
            ) : (
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--text-muted)]">
                <Users className="h-3.5 w-3.5" />
              </span>
            )}
            <span className="text-xs font-bold text-[var(--text)]">
              {totalMemberCount}{' '}
              {totalMemberCount === 1 ? 'member' : 'members'}
            </span>
          </button>

          {/* Primary CTA */}
          {access.ctaState === 'joined' && (
            <span
              data-testid="circle-joined-badge"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-extrabold text-[var(--text)]"
            >
              <span>Joined</span>
              <span className="text-[#22C55E]">✓</span>
            </span>
          )}

          {access.ctaState === 'pending' && (
            <div className="flex items-center gap-1.5">
              <span
                data-testid="circle-application-pending-badge"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-xs font-extrabold text-[var(--text-muted)]"
              >
                <Clock className="h-3.5 w-3.5" />
                <span>Application Pending</span>
              </span>
              <button
                type="button"
                onClick={() => setConfirmCancelReqOpen(true)}
                className="inline-flex min-h-[38px] items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {access.ctaState === 'join_public' && (
            <button
              type="button"
              disabled={submittingAction}
              data-testid="join-circle-btn"
              onClick={() => void handleJoinPublicCircle()}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full bg-[var(--text)] px-4 text-xs font-extrabold text-[var(--bg)] transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {submittingAction ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : null}
              <span>Join Circle</span>
            </button>
          )}

          {access.ctaState === 'apply_private' && (
            <button
              type="button"
              data-testid="join-circle-btn"
              onClick={() => {
                setJoinError(null);
                setJoinSheetOpen(true);
              }}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full bg-[var(--text)] px-4 text-xs font-extrabold text-[var(--bg)] transition hover:opacity-90 cursor-pointer"
            >
              <span>Join Circle</span>
            </button>
          )}
        </div>
      </div>

      {/* Discussions Section (Strictly Inside Circle Only) */}
      <div
        data-testid="circle-discussions-section"
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3.5"
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
          <span className="text-xs font-extrabold tracking-tight text-[var(--text)]">
            Discussions · Circle only
          </span>
          <span className="text-[11px] font-medium text-[var(--text-muted)]">
            Never shown in main feeds
          </span>
        </div>

        {!access.canReadDiscussions ? (
          <div
            data-testid="private-circle-discussions-locked"
            className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-2)] px-4 py-8 text-center"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]">
              <Lock className="h-4 w-4" />
            </span>
            <p className="text-xs font-bold text-[var(--text)]">
              Join this private circle to view and join discussions
            </p>
            <p className="max-w-xs text-[11px] text-[var(--text-muted)]">
              {access.ctaState === 'pending'
                ? 'Your application is with the Circle Admin. Discussions unlock automatically once approved.'
                : 'Submit a quick join application above to unlock member-only threads.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Composer (Unlocked for Members) or Join Prompt (Public Circle Non-Member) */}
            {access.canPostDiscussions ? (
              <div className="space-y-2">
                {gif && (
                  <div className="relative w-fit max-w-full">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={gif}
                      alt="Selected GIF"
                      className="h-auto max-h-28 w-auto max-w-full rounded-xl object-cover"
                    />
                    <button
                      type="button"
                      aria-label="Remove GIF"
                      onClick={() => setGif(null)}
                      className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-black/75 text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {replyTarget && (
                  <button
                    type="button"
                    onClick={() => setReplyTarget(null)}
                    className="inline-flex min-h-8 max-w-full items-center gap-2 rounded-full bg-[var(--thread-pill)] pl-3 pr-2 text-xs text-[var(--thread-muted)] cursor-pointer"
                  >
                    <span className="truncate">
                      Replying to{' '}
                      <strong className="text-[var(--text)]">
                        @{replyTarget.username}
                      </strong>
                    </span>
                    <X className="h-3.5 w-3.5 shrink-0" />
                  </button>
                )}

                <form
                  onSubmit={(e) => void handleSendDiscussion(e)}
                  aria-label="Circle discussion composer"
                  className="flex w-full min-w-0 items-center gap-2 overflow-hidden rounded-full border border-[var(--thread-edge)] bg-[var(--thread-pill)] p-1.5 focus-within:border-[var(--thread-muted)]"
                >
                  <button
                    type="button"
                    disabled={sendingPost}
                    aria-label="Add GIF to circle discussion"
                    onClick={() => setGifPickerOpen(true)}
                    className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-[var(--thread-edge)] cursor-pointer"
                  >
                    <span className="rounded-[5px] border-[1.5px] border-current px-1 py-0.5 text-[10px] font-extrabold leading-3">
                      GIF
                    </span>
                  </button>

                  <textarea
                    ref={composerRef}
                    rows={1}
                    data-testid="circle-discussion-input"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={
                      replyTarget
                        ? `Reply to @${replyTarget.username}…`
                        : `Start a discussion in ${circle.name}…`
                    }
                    className="max-h-[4.5rem] min-w-0 flex-1 resize-none bg-transparent text-sm leading-6 text-[var(--text)] outline-none placeholder:text-[var(--thread-muted)]"
                    onKeyDown={(e) => {
                      if (
                        e.key === 'Enter' &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        e.currentTarget.form?.requestSubmit();
                      }
                    }}
                  />

                  <button
                    type="submit"
                    disabled={!canSendDiscussion}
                    aria-label="Post discussion"
                    data-testid="circle-discussion-send-btn"
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--text)] text-[var(--bg)] disabled:opacity-45 cursor-pointer"
                  >
                    <ArrowUp className="h-5 w-5 stroke-[2.25]" />
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-xs text-[var(--text-muted)]">
                <span>Join {circle.name} to start or reply to discussions.</span>
                <button
                  type="button"
                  disabled={submittingAction}
                  onClick={() => void handleJoinPublicCircle()}
                  className="shrink-0 rounded-full bg-[var(--text)] px-3 py-1 font-extrabold text-[var(--bg)] cursor-pointer"
                >
                  Join
                </button>
              </div>
            )}

            {/* Option B Frameless Threaded Discussions List */}
            {threads.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                No discussions in {circle.name} yet. Kick off the first thread!
              </p>
            ) : (
              <div className="divide-y divide-[var(--thread-divider)]">
                {threads.map(({ root, replies }) => {
                  const rootAuthor = profilesById[root.user_id];
                  const rootHandle = rootAuthor?.username || 'member';
                  const rootRoleBadge = getCircleMemberRoleBadge({
                    circle,
                    memberUserId: root.user_id,
                    profile: rootAuthor,
                    circleAdmins,
                  });
                  const canDeleteRoot =
                    root.user_id === currentUserId || access.isAdmin;

                  return (
                    <div key={root.id} className="py-3.5 first:pt-1">
                      <div className="relative">
                        {replies.length > 0 && (
                          <span
                            aria-hidden
                            className={`${spineClass} top-9 bottom-0`}
                          />
                        )}

                        <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => onOpenUserPopup(root.user_id)}
                            className="shrink-0 cursor-pointer"
                          >
                            <UserAvatar
                              avatarUrl={rootAuthor?.avatar_url}
                              avatarIcon={rootAuthor?.avatar_icon}
                              username={rootHandle}
                              size="sm"
                            />
                          </button>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-1.5 text-xs">
                                <button
                                  type="button"
                                  onClick={() => onOpenUserPopup(root.user_id)}
                                  className="truncate font-extrabold text-[var(--text)] hover:underline cursor-pointer"
                                >
                                  @{rootHandle}
                                </button>
                                <RoleBadge role={rootRoleBadge} />
                                <span className="text-[var(--thread-muted)]">
                                  · {formatRelativeTime(root.created_at, nowMs)}
                                </span>
                              </div>

                              {canDeleteRoot &&
                                (confirmDeleteDiscId === root.id ? (
                                  <span className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleDeleteDiscussion(root.id)
                                      }
                                      className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                                    >
                                      Delete
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setConfirmDeleteDiscId(null)
                                      }
                                      className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)] cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    aria-label="Delete discussion"
                                    onClick={() =>
                                      setConfirmDeleteDiscId(root.id)
                                    }
                                    className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--thread-muted)] hover:text-[var(--danger)] cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                ))}
                            </div>

                            {root.content && (
                              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text)]">
                                {root.content}
                              </p>
                            )}

                            {root.gif_url && (
                              <MatureMediaBlur
                                isMature={isMatureCircleRecord(circle)}
                                blurMatureMedia={blurMatureMedia}
                                className="mt-1.5 w-fit max-w-full"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={root.gif_url}
                                  alt="Discussion GIF"
                                  className="max-h-44 w-auto max-w-full rounded-2xl object-cover"
                                />
                              </MatureMediaBlur>
                            )}

                            {access.canPostDiscussions && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyTarget({
                                    parentId: root.id,
                                    username: rootHandle,
                                  });
                                  composerRef.current?.focus();
                                }}
                                className="inline-flex min-h-7 items-center gap-1 text-xs font-semibold text-[var(--thread-muted)] hover:text-[var(--text)] cursor-pointer"
                              >
                                <Reply className="h-3 w-3" />
                                <span>Reply</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {replies.map((reply, idx) => {
                        const replyAuthor = profilesById[reply.user_id];
                        const replyHandle = replyAuthor?.username || 'member';
                        const replyRoleBadge = getCircleMemberRoleBadge({
                          circle,
                          memberUserId: reply.user_id,
                          profile: replyAuthor,
                          circleAdmins,
                        });
                        const canDeleteReply =
                          reply.user_id === currentUserId || access.isAdmin;

                        return (
                          <div key={reply.id} className="relative pl-10 pt-3">
                            <span
                              aria-hidden
                              className={`${spineClass} top-0 ${
                                idx === replies.length - 1 ? 'h-4' : 'bottom-0'
                              }`}
                            />
                            <svg
                              aria-hidden
                              className="absolute left-4 top-4 h-4 w-5 overflow-visible text-[var(--thread-spine)]"
                              viewBox="0 0 20 16"
                              fill="none"
                            >
                              <path
                                d="M0 0 Q0 12 12 12 H18"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                              />
                            </svg>

                            <div className="flex items-start gap-2.5">
                              <button
                                type="button"
                                onClick={() => onOpenUserPopup(reply.user_id)}
                                className="shrink-0 cursor-pointer"
                              >
                                <UserAvatar
                                  avatarUrl={replyAuthor?.avatar_url}
                                  avatarIcon={replyAuthor?.avatar_icon}
                                  username={replyHandle}
                                  size="sm"
                                />
                              </button>

                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex min-w-0 items-center gap-1.5 text-xs">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenUserPopup(reply.user_id)
                                      }
                                      className="truncate font-extrabold text-[var(--text)] hover:underline cursor-pointer"
                                    >
                                      @{replyHandle}
                                    </button>
                                    <RoleBadge role={replyRoleBadge} />
                                    <span className="text-[var(--thread-muted)]">
                                      ·{' '}
                                      {formatRelativeTime(
                                        reply.created_at,
                                        nowMs
                                      )}
                                    </span>
                                  </div>

                                  {canDeleteReply &&
                                    (confirmDeleteDiscId === reply.id ? (
                                      <span className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleDeleteDiscussion(
                                              reply.id
                                            )
                                          }
                                          className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                                        >
                                          Delete
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setConfirmDeleteDiscId(null)
                                          }
                                          className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)] cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        aria-label="Delete reply"
                                        onClick={() =>
                                          setConfirmDeleteDiscId(reply.id)
                                        }
                                        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--thread-muted)] hover:text-[var(--danger)] cursor-pointer"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    ))}
                                </div>

                                {reply.content && (
                                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text)]">
                                    {reply.content}
                                  </p>
                                )}

                                {reply.gif_url && (
                                  <MatureMediaBlur
                                    isMature={isMatureCircleRecord(circle)}
                                    blurMatureMedia={blurMatureMedia}
                                    className="mt-1.5 w-fit max-w-full"
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={reply.gif_url}
                                      alt="Reply GIF"
                                      className="max-h-40 w-auto max-w-full rounded-2xl object-cover"
                                    />
                                  </MatureMediaBlur>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <>
            {/* Snappy OLED Bottom Sheet: Join Private Circle Application */}
            <Motion kind="sheet">
              {joinSheetOpen && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={`Join ${circle.name}`}
                  data-testid="join-circle-application-sheet"
                  onClick={() => setJoinSheetOpen(false)}
                  className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-xs sm:items-center sm:p-4"
                >
                  <form
                    onSubmit={(e) => void handleSubmitApplication(e)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-md rounded-t-3xl border border-[var(--border)] bg-[var(--bg)] p-5 pb-7 safe-pb shadow-2xl space-y-4 sm:rounded-3xl"
                  >
                    <div className="mx-auto h-1 w-10 rounded-full bg-[var(--border)] sm:hidden" />

                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                          <Lock className="h-3 w-3" />
                          <span>Private Circle Application</span>
                        </span>
                        <h2 className="text-base font-extrabold text-[var(--text)]">
                          {circle.name}
                        </h2>
                      </div>

                      <button
                        type="button"
                        aria-label="Close join application"
                        onClick={() => setJoinSheetOpen(false)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-2)] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="space-y-2">
                      <label
                        htmlFor="circle-join-answer"
                        className="block text-sm font-bold text-[var(--text)]"
                      >
                        {circle.join_question || DEFAULT_CIRCLE_JOIN_QUESTION}
                      </label>
                      <textarea
                        id="circle-join-answer"
                        data-testid="join-circle-answer-input"
                        rows={4}
                        maxLength={500}
                        autoFocus
                        value={answerDraft}
                        onChange={(e) => setAnswerDraft(e.target.value)}
                        placeholder="Write your answer for the Circle Admin…"
                        className="w-full resize-none rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text)]"
                      />
                    </div>

                    {joinError && (
                      <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-[var(--danger)]">
                        {joinError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submittingAction || !answerDraft.trim()}
                      data-testid="submit-circle-application-btn"
                      className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[var(--text)] px-5 text-sm font-extrabold text-[var(--bg)] transition hover:opacity-90 disabled:opacity-45 cursor-pointer"
                    >
                      {submittingAction ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Submitting…</span>
                        </>
                      ) : (
                        <span>Submit Application</span>
                      )}
                    </button>
                  </form>
                </div>
              )}
            </Motion>

            {/* Snappy OLED Modal: People in Circle */}
            <Motion kind="modal">
              {membersModalOpen && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={`People in ${circle.name}`}
                  onClick={() => setMembersModalOpen(false)}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="max-h-[82dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-sm font-extrabold text-[var(--text)]">
                          People in Circle
                        </h2>
                        <p className="text-xs text-[var(--text-muted)]">
                          {circle.name} · {totalMemberCount}{' '}
                          {totalMemberCount === 1 ? 'member' : 'members'}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label="Close members list"
                        onClick={() => setMembersModalOpen(false)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-2)] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {circle.visibility === 'private' && !access.isMember ? (
                      <p className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-2)] p-4 text-center text-xs text-[var(--text-muted)]">
                        Join this private circle to view its full member list.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {visibleMembers.map((m) => {
                          const person = profilesById[m.user_id];
                          const handle = person?.username || 'member';
                          const roleBadge = getCircleMemberRoleBadge({
                            circle,
                            memberUserId: m.user_id,
                            profile: person,
                            circleAdmins,
                          });
                          return (
                            <button
                              key={m.user_id}
                              type="button"
                              onClick={() => {
                                setMembersModalOpen(false);
                                onOpenUserPopup(m.user_id);
                              }}
                              className="flex w-full items-center justify-between gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-left hover:border-[var(--text)]/40 cursor-pointer"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <UserAvatar
                                  avatarUrl={person?.avatar_url}
                                  avatarIcon={person?.avatar_icon}
                                  username={handle}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="flex min-w-0 items-center gap-1.5">
                                    <p className="truncate text-xs font-extrabold text-[var(--text)]">
                                      @{handle}
                                    </p>
                                    <RoleBadge role={roleBadge} />
                                  </div>
                                  {person?.bio && (
                                    <p className="line-clamp-1 text-[11px] text-[var(--text-muted)]">
                                      {person.bio}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </Motion>

            {/* In-App Confirm Leave Circle Modal */}
            <Motion kind="modal">
              {confirmLeaveOpen && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Leave circle confirmation"
                  onClick={() => setConfirmLeaveOpen(false)}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-sm rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl space-y-4"
                  >
                    <div className="space-y-1">
                      <h2 className="text-base font-extrabold text-[var(--text)]">
                        Leave {circle.name}?
                      </h2>
                      <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                        {circle.visibility === 'private'
                          ? 'Because this circle is private, you will need to re-apply to rejoin later.'
                          : 'You can rejoin anytime from the Circles directory.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmLeaveOpen(false)}
                        className="min-h-[40px] flex-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-xs font-extrabold text-[var(--text)] cursor-pointer"
                      >
                        Stay
                      </button>
                      <button
                        type="button"
                        disabled={submittingAction}
                        onClick={() => void handleLeaveCircle()}
                        className="min-h-[40px] flex-1 rounded-full bg-rose-600 text-xs font-extrabold text-white cursor-pointer"
                      >
                        {submittingAction ? 'Leaving…' : 'Leave Circle'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </Motion>

            {/* In-App Confirm Cancel Join Request Modal */}
            <Motion kind="modal">
              {confirmCancelReqOpen && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Cancel application confirmation"
                  onClick={() => setConfirmCancelReqOpen(false)}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-sm rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl space-y-4"
                  >
                    <div className="space-y-1">
                      <h2 className="text-base font-extrabold text-[var(--text)]">
                        Cancel application?
                      </h2>
                      <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                        Your pending request to join {circle.name} will be
                        withdrawn.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmCancelReqOpen(false)}
                        className="min-h-[40px] flex-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-xs font-extrabold text-[var(--text)] cursor-pointer"
                      >
                        Keep Pending
                      </button>
                      <button
                        type="button"
                        disabled={submittingAction}
                        onClick={() => void handleCancelPendingRequest()}
                        className="min-h-[40px] flex-1 rounded-full bg-rose-600 text-xs font-extrabold text-white cursor-pointer"
                      >
                        {submittingAction ? 'Cancelling…' : 'Cancel Request'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </Motion>

            {/* GIF Picker Sheet for Circle Discussions */}
            <Motion kind="sheet">
              {gifPickerOpen && (
                <GifPickerSheet
                  open
                  onClose={() => setGifPickerOpen(false)}
                  onSelectGif={setGif}
                  actionLabel="Use"
                />
              )}
            </Motion>
          </>,
          document.body
        )}
    </section>
  );
}
