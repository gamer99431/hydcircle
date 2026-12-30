'use client';

import { useMemo, useState } from 'react';
import {
  Check,
  Lock,
  MessageCircle,
  Search,
  ShieldBan,
  Sparkles,
  X,
} from 'lucide-react';
import { FollowActionButton } from '@/components/FollowListModal';
import UserAvatar from '@/components/UserAvatar';
import { joinedCities } from '@/lib/cities';
import { DEFAULT_CITY, INTERESTS, PRESENCE_OPTIONS } from '@/lib/constants';
import { deriveFollowSets } from '@/lib/follows';
import { deriveEffectivePresence } from '@/lib/presence';
import { getRoleMeta, isStaffRole } from '@/lib/rbac';
import { supabase } from '@/lib/supabase';
import type { Follow, PresenceStatus, PublicProfile } from '@/lib/types';

interface PeopleViewProps {
  activeCity?: string;
  currentUserId: string;
  currentPresence: PresenceStatus;
  currentStatusText: string;
  profilesById: Record<string, PublicProfile>;
  follows: Follow[];
  blockedIds: string[];
  nowMs?: number;
  isLocalPreview?: boolean;
  onPresenceChange: (next: PresenceStatus) => void;
  onStatusTextSaved: (nextStatusText: string) => void;
  onFollowUpserted: (follow: Follow) => void;
  onFollowRemoved: (followId: string) => void;
  onUserUnblocked: (userId: string) => void;
  onOpenUserPopup: (userId: string) => void;
  onMessageUser: (userId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function PeopleView({
  activeCity = DEFAULT_CITY,
  currentUserId,
  currentPresence,
  currentStatusText,
  profilesById,
  follows,
  blockedIds,
  nowMs,
  isLocalPreview = false,
  onPresenceChange,
  onStatusTextSaved,
  onFollowUpserted,
  onFollowRemoved,
  onUserUnblocked,
  onOpenUserPopup,
  onMessageUser,
  onNotify,
}: PeopleViewProps) {
  const [showBlockedDrawer, setShowBlockedDrawer] = useState(false);
  const [query, setQuery] = useState('');
  const [interestFilter, setInterestFilter] = useState<string>('all');
  const [statusDraft, setStatusDraft] = useState(currentStatusText);
  const [savingStatus, setSavingStatus] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [recentlyConfirmedUserIds, setRecentlyConfirmedUserIds] = useState<
    string[]
  >([]);

  const blockedSet = useMemo(() => new Set(blockedIds), [blockedIds]);

  const {
    acceptedFollowingIds,
    acceptedFollowerIds,
    mutualFollowIds,
    incomingFollowRequests,
  } = useMemo(
    () => deriveFollowSets(follows, currentUserId, blockedSet),
    [blockedSet, currentUserId, follows]
  );

  const visibleRecentlyConfirmedIds = useMemo(
    () =>
      recentlyConfirmedUserIds.filter(
        (uid) =>
          !blockedSet.has(uid) &&
          acceptedFollowerIds.has(uid) &&
          !incomingFollowRequests.some((r) => r.follower_id === uid)
      ),
    [
      acceptedFollowerIds,
      blockedSet,
      incomingFollowRequests,
      recentlyConfirmedUserIds,
    ]
  );

  const discoverMembers = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^@/, '');
    return Object.values(profilesById)
      .filter((p) => {
        if (p.id === currentUserId || !joinedCities(p).includes(activeCity)) {
          return false;
        }
        if (blockedSet.has(p.id) || p.is_suspended) return false;
        if (
          interestFilter !== 'all' &&
          !p.interests.includes(interestFilter)
        ) {
          return false;
        }
        if (!q) return true;
        return (
          p.username.toLowerCase().includes(q) ||
          p.bio.toLowerCase().includes(q) ||
          p.status_text.toLowerCase().includes(q) ||
          p.interests.some((i) => i.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const order: Record<PresenceStatus, number> = {
          online: 0,
          away: 1,
          offline: 2,
        };
        const effA =
          nowMs !== undefined ? deriveEffectivePresence(a, nowMs) : a.presence;
        const effB =
          nowMs !== undefined ? deriveEffectivePresence(b, nowMs) : b.presence;
        return order[effA] - order[effB];
      });
  }, [
    activeCity,
    blockedSet,
    currentUserId,
    interestFilter,
    nowMs,
    profilesById,
    query,
  ]);

  async function handleSaveStatusText(e: React.FormEvent) {
    e.preventDefault();
    const clean = statusDraft.trim().slice(0, 80);

    if (isLocalPreview) {
      onStatusTextSaved(clean);
      onNotify(
        clean ? 'Updated your "Up For It Today" status!' : 'Cleared status.',
        'success'
      );
      return;
    }

    setSavingStatus(true);
    const { error } = await supabase
      .from('profiles')
      .update({ status_text: clean })
      .eq('id', currentUserId);
    setSavingStatus(false);

    if (error) {
      onNotify(error.message, 'error');
      return;
    }

    onStatusTextSaved(clean);
    onNotify(
      clean ? 'Updated your "Up For It Today" status!' : 'Cleared status.',
      'success'
    );
  }

  async function handleRespondFollowRequest(
    requestRow: Follow,
    action: 'confirm' | 'delete'
  ) {
    const senderHandle =
      profilesById[requestRow.follower_id]?.username || 'member';
    setRespondingId(requestRow.id);

    if (action === 'delete') {
      if (!isLocalPreview) {
        const { error } = await supabase
          .from('follows')
          .delete()
          .eq('id', requestRow.id);
        if (error) {
          setRespondingId(null);
          onNotify(error.message, 'error');
          return;
        }
      }
      setRespondingId(null);
      onFollowRemoved(requestRow.id);
      onNotify(`Deleted follow request from @${senderHandle}.`, 'info');
      return;
    }

    const nowIso = new Date().toISOString();
    if (isLocalPreview) {
      onFollowUpserted({
        ...requestRow,
        status: 'accepted',
        updated_at: nowIso,
      });
      setRespondingId(null);
      setRecentlyConfirmedUserIds((prev) =>
        prev.includes(requestRow.follower_id)
          ? prev
          : [requestRow.follower_id, ...prev]
      );
      onNotify(
        `Confirmed @${senderHandle} — follow them back to see their private posts!`,
        'success'
      );
      return;
    }

    const { data, error } = await supabase
      .from('follows')
      .update({ status: 'accepted' })
      .eq('id', requestRow.id)
      .select('*')
      .single();
    setRespondingId(null);

    if (error || !data) {
      onNotify(error?.message || 'Could not confirm follow request.', 'error');
      return;
    }

    onFollowUpserted(data as Follow);
    setRecentlyConfirmedUserIds((prev) =>
      prev.includes(requestRow.follower_id)
        ? prev
        : [requestRow.follower_id, ...prev]
    );
    onNotify(
      `Confirmed @${senderHandle} — follow them back to see their private posts!`,
      'success'
    );
  }

  async function handleUnblock(userId: string, handle: string) {
    if (!isLocalPreview) {
      const { error } = await supabase
        .from('blocks')
        .delete()
        .eq('blocker_id', currentUserId)
        .eq('blocked_id', userId);
      if (error) {
        onNotify(error.message, 'error');
        return;
      }
    }
    onUserUnblocked(userId);
    onNotify(`Unblocked @${handle}.`, 'info');
  }

  function renderPresenceDot(presence: PresenceStatus) {
    const opt =
      PRESENCE_OPTIONS.find((p) => p.id === presence) ?? PRESENCE_OPTIONS[2];
    return (
      <span
        title={opt.label}
        className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-[var(--surface)] ${opt.dotClass}`}
      />
    );
  }

  function renderMemberCard(member: PublicProfile) {
    const isMutual = mutualFollowIds.has(member.id);
    const followsMe = acceptedFollowerIds.has(member.id);
    const iFollow = acceptedFollowingIds.has(member.id);
    const roleMeta = isStaffRole(member.role) ? getRoleMeta(member.role) : null;
    const effectivePresence =
      nowMs !== undefined
        ? deriveEffectivePresence(member, nowMs)
        : member.presence;

    return (
      <div
        key={member.id}
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs space-y-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <button
            type="button"
            onClick={() => onOpenUserPopup(member.id)}
            className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
          >
            <span className="relative shrink-0">
              <UserAvatar
                avatarUrl={member.avatar_url}
                avatarIcon={member.avatar_icon}
                username={member.username}
                size="lg"
              />
              <span className="absolute bottom-0 right-0">
                {renderPresenceDot(effectivePresence)}
              </span>
            </span>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate text-sm font-extrabold text-[var(--text)] hover:text-[var(--accent-text)]">
                  @{member.username}
                </span>
                {member.is_private && (
                  <Lock
                    aria-label="Private account"
                    className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                  />
                )}
                {roleMeta && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${roleMeta.badgeClass}`}
                  >
                    <span>{roleMeta.emoji}</span>
                    <span>{roleMeta.label}</span>
                  </span>
                )}
                {isMutual ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-[var(--success)]">
                    <span>Mutuals</span>
                  </span>
                ) : followsMe && !iFollow ? (
                  <span className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-muted)]">
                    Follows you
                  </span>
                ) : null}
              </div>

              <p className="mt-0.5 text-xs capitalize text-[var(--text-muted)]">
                {effectivePresence}
                {member.bio ? ` · ${member.bio}` : ''}
              </p>
            </div>
          </button>

          {/* Follow + Message Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            <FollowActionButton
              currentUserId={currentUserId}
              targetUser={member}
              follows={follows}
              isLocalPreview={isLocalPreview}
              size="sm"
              onFollowUpserted={onFollowUpserted}
              onFollowRemoved={onFollowRemoved}
              onNotify={onNotify}
            />

            <button
              type="button"
              onClick={() => onMessageUser(member.id)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
            >
              <MessageCircle className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>Message</span>
            </button>
          </div>
        </div>

        {/* "Up For It Today" status pill */}
        {member.status_text && (
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent-text)]">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>Up for it today: {member.status_text}</span>
          </div>
        )}

        {/* Public Interest Chips */}
        {member.interests.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {member.interests.map((id) => {
              const meta = INTERESTS.find((item) => item.id === id);
              return (
                <span
                  key={id}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]"
                >
                  <span>{meta?.emoji || '✨'}</span>
                  <span>{meta?.label || id}</span>
                </span>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <section className="space-y-4">
      {/* Discover People Header + Presence + Status + Search */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-[var(--text)]">
              Discover People
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Follow members in your city by @username, status, or shared
              interests.
            </p>
          </div>

          <div
            role="group"
            aria-label="Your online status"
            className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1"
          >
            {PRESENCE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onPresenceChange(opt.id)}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition cursor-pointer ${
                  currentPresence === opt.id
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${opt.dotClass}`} />
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Up For It Today status input */}
        <form
          onSubmit={(e) => void handleSaveStatusText(e)}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={statusDraft}
            maxLength={80}
            onChange={(e) => setStatusDraft(e.target.value)}
            placeholder='Up for it today? (e.g., "Irani chai @ 6 PM ☕" or "Valorant ranked tonight")'
            className="min-h-[40px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            disabled={savingStatus}
            className="min-h-[40px] shrink-0 rounded-xl bg-[var(--accent-soft)] px-4 text-xs font-bold text-[var(--accent-text)] hover:opacity-90 cursor-pointer"
          >
            {savingStatus ? 'Saving…' : 'Set Status'}
          </button>
        </form>

        {/* Search + Interests */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search @username, status, or interest…"
            className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] pl-10 pr-3.5 text-xs sm:text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setInterestFilter('all')}
            className={`min-h-[32px] shrink-0 rounded-full border px-3 text-xs font-bold cursor-pointer ${
              interestFilter === 'all'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)]'
            }`}
          >
            All Interests
          </button>
          {INTERESTS.map((item) => {
            const active = interestFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setInterestFilter(active ? 'all' : item.id)}
                className={`inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-bold cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)]'
                }`}
              >
                <span>{item.emoji}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Incoming Follow Requests + Recently Confirmed Follow-Back Strip */}
      {(incomingFollowRequests.length > 0 ||
        visibleRecentlyConfirmedIds.length > 0) && (
        <div
          data-testid="follow-requests-card"
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5"
        >
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-[var(--accent-text)]">
            Follow Requests
            {incomingFollowRequests.length > 0
              ? ` (${incomingFollowRequests.length})`
              : ''}
          </h2>

          {incomingFollowRequests.map((req) => {
            const sender = profilesById[req.follower_id];
            const handle = sender?.username || 'member';
            const busy = respondingId === req.id;

            return (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3"
              >
                <button
                  type="button"
                  onClick={() => onOpenUserPopup(req.follower_id)}
                  className="flex items-center gap-2.5 text-left cursor-pointer"
                >
                  <UserAvatar
                    avatarUrl={sender?.avatar_url}
                    avatarIcon={sender?.avatar_icon}
                    username={handle}
                    size="sm"
                  />
                  <div>
                    <span className="block text-sm font-bold text-[var(--text)] hover:text-[var(--accent-text)]">
                      @{handle}
                    </span>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      Requested to follow you
                    </span>
                  </div>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void handleRespondFollowRequest(req, 'confirm')
                    }
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-extrabold text-[var(--accent-contrast)] disabled:opacity-60 cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Confirm</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void handleRespondFollowRequest(req, 'delete')
                    }
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] disabled:opacity-60 cursor-pointer"
                  >
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            );
          })}

          {visibleRecentlyConfirmedIds.map((uid) => {
            const sender = profilesById[uid];
            if (!sender) return null;
            return (
              <div
                key={`confirmed-${uid}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/80 p-3"
              >
                <button
                  type="button"
                  onClick={() => onOpenUserPopup(uid)}
                  className="flex items-center gap-2.5 text-left cursor-pointer"
                >
                  <UserAvatar
                    avatarUrl={sender.avatar_url}
                    avatarIcon={sender.avatar_icon}
                    username={sender.username}
                    size="sm"
                  />
                  <div>
                    <span className="block text-sm font-bold text-[var(--text)]">
                      @{sender.username}
                    </span>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      Started following you
                    </span>
                  </div>
                </button>

                <div className="flex items-center gap-1.5">
                  <FollowActionButton
                    currentUserId={currentUserId}
                    targetUser={sender}
                    follows={follows}
                    isLocalPreview={isLocalPreview}
                    size="sm"
                    onFollowUpserted={onFollowUpserted}
                    onFollowRemoved={onFollowRemoved}
                    onNotify={onNotify}
                  />
                  <button
                    type="button"
                    aria-label="Dismiss"
                    onClick={() =>
                      setRecentlyConfirmedUserIds((prev) =>
                        prev.filter((item) => item !== uid)
                      )
                    }
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Discover People Feed */}
      <div className="space-y-3">
        {discoverMembers.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-xs text-[var(--text-muted)]">
            No community members match your filter right now.
          </div>
        ) : (
          discoverMembers.map((m) => renderMemberCard(m))
        )}
      </div>

      {/* Discreet Blocked Accounts Manager */}
      {blockedIds.length > 0 && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
          <button
            type="button"
            aria-expanded={showBlockedDrawer}
            onClick={() => setShowBlockedDrawer((prev) => !prev)}
            className="flex w-full items-center justify-between text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <ShieldBan className="h-3.5 w-3.5" />
              <span>Blocked Accounts ({blockedIds.length})</span>
            </span>
            <span>{showBlockedDrawer ? 'Hide' : 'Manage'}</span>
          </button>

          {showBlockedDrawer && (
            <div className="space-y-2 pt-1">
              {blockedIds.map((uid) => {
                const blockedProfile = profilesById[uid];
                const handle = blockedProfile?.username || 'member';
                return (
                  <div
                    key={uid}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        avatarUrl={blockedProfile?.avatar_url}
                        avatarIcon={blockedProfile?.avatar_icon}
                        username={handle}
                        size="sm"
                      />
                      <span className="text-xs font-bold text-[var(--text)]">
                        @{handle}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleUnblock(uid, handle)}
                      className="min-h-[34px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      Unblock
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
