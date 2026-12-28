'use client';

import { useMemo, useState } from 'react';
import {
  Check,
  MessageCircle,
  Search,
  ShieldBan,
  Sparkles,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { INTERESTS, PRESENCE_OPTIONS } from '@/lib/constants';
import { getRoleMeta, isStaffRole } from '@/lib/rbac';
import { supabase } from '@/lib/supabase';
import type {
  Friendship,
  PresenceStatus,
  PublicProfile,
} from '@/lib/types';

type PeopleSubTab = 'discover' | 'friends' | 'requests' | 'blocked';

interface PeopleViewProps {
  currentUserId: string;
  currentPresence: PresenceStatus;
  currentStatusText: string;
  profilesById: Record<string, PublicProfile>;
  friendships: Friendship[];
  blockedIds: string[];
  isLocalPreview?: boolean;
  onPresenceChange: (next: PresenceStatus) => void;
  onStatusTextSaved: (nextStatusText: string) => void;
  onFriendshipAdded: (friendship: Friendship) => void;
  onFriendshipUpdated: (friendship: Friendship) => void;
  onFriendshipRemoved: (friendshipId: string) => void;
  onUserUnblocked: (userId: string) => void;
  onOpenUserPopup: (userId: string) => void;
  onMessageUser: (userId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function PeopleView({
  currentUserId,
  currentPresence,
  currentStatusText,
  profilesById,
  friendships,
  blockedIds,
  isLocalPreview = false,
  onPresenceChange,
  onStatusTextSaved,
  onFriendshipAdded,
  onFriendshipUpdated,
  onFriendshipRemoved,
  onUserUnblocked,
  onOpenUserPopup,
  onMessageUser,
  onNotify,
}: PeopleViewProps) {
  const [subTab, setSubTab] = useState<PeopleSubTab>('discover');
  const [query, setQuery] = useState('');
  const [interestFilter, setInterestFilter] = useState<string>('all');
  const [statusDraft, setStatusDraft] = useState(currentStatusText);
  const [savingStatus, setSavingStatus] = useState(false);
  const [confirmUnfriendId, setConfirmUnfriendId] = useState<string | null>(
    null
  );

  const blockedSet = useMemo(() => new Set(blockedIds), [blockedIds]);

  const friendshipByOtherUser = useMemo(() => {
    const map = new Map<string, Friendship>();
    for (const f of friendships) {
      const other =
        f.requester_id === currentUserId ? f.addressee_id : f.requester_id;
      map.set(other, f);
    }
    return map;
  }, [currentUserId, friendships]);

  const incomingRequests = useMemo(
    () =>
      friendships.filter(
        (f) =>
          f.status === 'pending' &&
          f.addressee_id === currentUserId &&
          !blockedSet.has(f.requester_id)
      ),
    [blockedSet, currentUserId, friendships]
  );

  const outgoingRequests = useMemo(
    () =>
      friendships.filter(
        (f) =>
          f.status === 'pending' &&
          f.requester_id === currentUserId &&
          !blockedSet.has(f.addressee_id)
      ),
    [blockedSet, currentUserId, friendships]
  );

  const acceptedFriendProfiles = useMemo(() => {
    const list: PublicProfile[] = [];
    for (const f of friendships) {
      if (f.status !== 'accepted') continue;
      const otherId =
        f.requester_id === currentUserId ? f.addressee_id : f.requester_id;
      if (blockedSet.has(otherId)) continue;
      const p = profilesById[otherId];
      if (p && !p.is_suspended) list.push(p);
    }
    return list;
  }, [blockedSet, currentUserId, friendships, profilesById]);

  const discoverMembers = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^@/, '');
    return Object.values(profilesById)
      .filter((p) => {
        if (p.id === currentUserId) return false;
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
        return order[a.presence] - order[b.presence];
      });
  }, [blockedSet, currentUserId, interestFilter, profilesById, query]);

  const filteredFriends = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^@/, '');
    return acceptedFriendProfiles.filter((p) => {
      if (interestFilter !== 'all' && !p.interests.includes(interestFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        p.username.toLowerCase().includes(q) ||
        p.bio.toLowerCase().includes(q) ||
        p.interests.some((i) => i.toLowerCase().includes(q))
      );
    });
  }, [acceptedFriendProfiles, interestFilter, query]);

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

  async function handleSendRequest(targetUserId: string, targetHandle: string) {
    const existing = friendshipByOtherUser.get(targetUserId);
    if (existing && existing.status !== 'declined') return;

    const nowIso = new Date().toISOString();
    if (isLocalPreview) {
      if (existing) {
        const revived: Friendship = {
          ...existing,
          requester_id: currentUserId,
          addressee_id: targetUserId,
          status: 'pending',
          updated_at: nowIso,
        };
        onFriendshipUpdated(revived);
      } else {
        onFriendshipAdded({
          id: `local-fr-${crypto.randomUUID()}`,
          requester_id: currentUserId,
          addressee_id: targetUserId,
          status: 'pending',
          created_at: nowIso,
          updated_at: nowIso,
        });
      }
      onNotify(`Friend request sent to @${targetHandle}!`, 'success');
      return;
    }

    if (existing) {
      const { data, error } = await supabase
        .from('friendships')
        .update({
          requester_id: currentUserId,
          addressee_id: targetUserId,
          status: 'pending',
        })
        .eq('id', existing.id)
        .select('*')
        .single();
      if (error || !data) {
        onNotify(error?.message || 'Could not send request.', 'error');
        return;
      }
      onFriendshipUpdated(data as Friendship);
    } else {
      const { data, error } = await supabase
        .from('friendships')
        .insert({
          requester_id: currentUserId,
          addressee_id: targetUserId,
          status: 'pending',
        })
        .select('*')
        .single();
      if (error || !data) {
        onNotify(error?.message || 'Could not send request.', 'error');
        return;
      }
      onFriendshipAdded(data as Friendship);
    }
    onNotify(`Friend request sent to @${targetHandle}!`, 'success');
  }

  async function handleRespondRequest(
    friendship: Friendship,
    nextStatus: 'accepted' | 'declined'
  ) {
    if (isLocalPreview) {
      if (nextStatus === 'declined') {
        onFriendshipRemoved(friendship.id);
        onNotify('Friend request declined.', 'info');
      } else {
        onFriendshipUpdated({
          ...friendship,
          status: 'accepted',
          updated_at: new Date().toISOString(),
        });
        onNotify('Friend request accepted!', 'success');
      }
      return;
    }

    if (nextStatus === 'declined') {
      const { error } = await supabase
        .from('friendships')
        .delete()
        .eq('id', friendship.id);
      if (error) {
        onNotify(error.message, 'error');
        return;
      }
      onFriendshipRemoved(friendship.id);
      onNotify('Friend request declined.', 'info');
      return;
    }

    const { data, error } = await supabase
      .from('friendships')
      .update({ status: 'accepted' })
      .eq('id', friendship.id)
      .select('*')
      .single();

    if (error || !data) {
      onNotify(error?.message || 'Could not accept request.', 'error');
      return;
    }

    onFriendshipUpdated(data as Friendship);
    onNotify('Friend request accepted!', 'success');
  }

  async function handleRemoveFriendship(
    friendship: Friendship,
    label: string
  ) {
    if (!isLocalPreview) {
      const { error } = await supabase
        .from('friendships')
        .delete()
        .eq('id', friendship.id);
      if (error) {
        onNotify(error.message, 'error');
        return;
      }
    }
    setConfirmUnfriendId(null);
    onFriendshipRemoved(friendship.id);
    onNotify(label, 'info');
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
    const rel = friendshipByOtherUser.get(member.id);
    const isFriend = rel?.status === 'accepted';
    const isOutgoing =
      rel?.status === 'pending' && rel.requester_id === currentUserId;
    const isIncoming =
      rel?.status === 'pending' && rel.addressee_id === currentUserId;
    const roleMeta = isStaffRole(member.role) ? getRoleMeta(member.role) : null;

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
                {renderPresenceDot(member.presence)}
              </span>
            </span>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate text-sm font-extrabold text-[var(--text)] hover:text-[var(--accent-text)]">
                  @{member.username}
                </span>
                {roleMeta && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${roleMeta.badgeClass}`}
                  >
                    <span>{roleMeta.emoji}</span>
                    <span>{roleMeta.label}</span>
                  </span>
                )}
                {isFriend && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-[var(--success)]">
                    <UserCheck className="h-2.5 w-2.5" />
                    <span>Friends</span>
                  </span>
                )}
              </div>

              <p className="mt-0.5 text-xs capitalize text-[var(--text-muted)]">
                {member.presence}
                {member.bio ? ` · ${member.bio}` : ''}
              </p>
            </div>
          </button>

          {/* Relationship + Message Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onMessageUser(member.id)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
            >
              <MessageCircle className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>Message</span>
            </button>

            {isFriend && rel ? (
              confirmUnfriendId === rel.id ? (
                <span className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      void handleRemoveFriendship(
                        rel,
                        `Removed @${member.username} from Friends.`
                      )
                    }
                    className="min-h-[38px] rounded-xl bg-rose-600 px-3 text-xs font-bold text-white cursor-pointer"
                  >
                    Confirm Unfriend
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmUnfriendId(null)}
                    className="min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
                  >
                    Cancel
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmUnfriendId(rel.id)}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                >
                  <UserMinus className="h-3.5 w-3.5" />
                  <span>Unfriend</span>
                </button>
              )
            ) : isIncoming && rel ? (
              <button
                type="button"
                onClick={() => void handleRespondRequest(rel, 'accepted')}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[var(--accent)] px-3 text-xs font-bold text-[var(--accent-contrast)] cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Accept</span>
              </button>
            ) : isOutgoing && rel ? (
              <button
                type="button"
                onClick={() =>
                  void handleRemoveFriendship(rel, 'Friend request cancelled.')
                }
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>Requested</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  void handleSendRequest(member.id, member.username)
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 text-xs font-bold text-[var(--accent-contrast)] hover:opacity-95 cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Add Friend</span>
              </button>
            )}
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

  const totalPendingRequests =
    incomingRequests.length + outgoingRequests.length;

  return (
    <section className="space-y-4">
      {/* Your Live Presence & "Up For It Today" Card */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold">
              People &amp; Friends
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Only public @usernames and interests are visible—private details
              stay locked.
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

        {/* 4 Sub-tabs: Discover People, My Friends, Requests, Blocked */}
        <div
          role="tablist"
          aria-label="People directory sections"
          className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'discover'}
            onClick={() => setSubTab('discover')}
            className={`min-h-[38px] rounded-lg px-2.5 text-xs font-bold transition cursor-pointer ${
              subTab === 'discover'
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Discover People
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'friends'}
            onClick={() => setSubTab('friends')}
            className={`min-h-[38px] rounded-lg px-2.5 text-xs font-bold transition cursor-pointer ${
              subTab === 'friends'
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            My Friends ({acceptedFriendProfiles.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'requests'}
            onClick={() => setSubTab('requests')}
            className={`min-h-[38px] rounded-lg px-2.5 text-xs font-bold transition cursor-pointer ${
              subTab === 'requests'
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Requests ({totalPendingRequests})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'blocked'}
            onClick={() => setSubTab('blocked')}
            className={`min-h-[38px] rounded-lg px-2.5 text-xs font-bold transition cursor-pointer ${
              subTab === 'blocked'
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Blocked ({blockedIds.length})
          </button>
        </div>

        {(subTab === 'discover' || subTab === 'friends') && (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by @username, status, or interest…"
                className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] pl-10 pr-3.5 text-xs sm:text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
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
                    onClick={() =>
                      setInterestFilter(active ? 'all' : item.id)
                    }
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
          </>
        )}
      </div>

      {/* Sub-tab Content */}
      {subTab === 'discover' && (
        <div className="space-y-3">
          {discoverMembers.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-xs text-[var(--text-muted)]">
              No community members match your filter right now.
            </div>
          ) : (
            discoverMembers.map((m) => renderMemberCard(m))
          )}
        </div>
      )}

      {subTab === 'friends' && (
        <div className="space-y-3">
          {filteredFriends.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-2">
              <p className="text-sm font-bold">No Friends added yet</p>
              <p className="text-xs text-[var(--text-muted)]">
                Explore Discover People to send a Friend request and unlock
                Friends-only posts!
              </p>
              <button
                type="button"
                onClick={() => setSubTab('discover')}
                className="mt-1 inline-flex min-h-[38px] items-center rounded-xl bg-[var(--accent-soft)] px-3.5 text-xs font-bold text-[var(--accent-text)] cursor-pointer"
              >
                Browse Discover People
              </button>
            </div>
          ) : (
            filteredFriends.map((m) => renderMemberCard(m))
          )}
        </div>
      )}

      {subTab === 'requests' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
              Incoming Friend Requests ({incomingRequests.length})
            </h2>
            {incomingRequests.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No incoming Friend requests right now.
              </p>
            ) : (
              incomingRequests.map((req) => {
                const sender = profilesById[req.requester_id];
                const handle = sender?.username || 'member';
                return (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenUserPopup(req.requester_id)}
                      className="flex items-center gap-2.5 text-left cursor-pointer"
                    >
                      <UserAvatar
                        avatarUrl={sender?.avatar_url}
                        avatarIcon={sender?.avatar_icon}
                        username={handle}
                        size="sm"
                      />
                      <span className="text-sm font-bold text-[var(--text)] hover:text-[var(--accent-text)]">
                        @{handle}
                      </span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void handleRespondRequest(req, 'accepted')
                        }
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[var(--accent)] px-3 text-xs font-bold text-[var(--accent-contrast)] cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Accept</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleRespondRequest(req, 'declined')
                        }
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
                      >
                        <span>Decline</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
              Sent Requests ({outgoingRequests.length})
            </h2>
            {outgoingRequests.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No pending outgoing requests.
              </p>
            ) : (
              outgoingRequests.map((req) => {
                const target = profilesById[req.addressee_id];
                const handle = target?.username || 'member';
                return (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenUserPopup(req.addressee_id)}
                      className="flex items-center gap-2.5 text-left cursor-pointer"
                    >
                      <UserAvatar
                        avatarUrl={target?.avatar_url}
                        avatarIcon={target?.avatar_icon}
                        username={handle}
                        size="sm"
                      />
                      <span className="text-sm font-bold text-[var(--text)] hover:text-[var(--accent-text)]">
                        @{handle}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void handleRemoveFriendship(
                          req,
                          `Cancelled request to @${handle}.`
                        )
                      }
                      className="min-h-[36px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      Cancel Request
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {subTab === 'blocked' && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
          {blockedIds.length === 0 ? (
            <p className="py-4 text-center text-xs text-[var(--text-muted)]">
              You have not blocked any accounts.
            </p>
          ) : (
            blockedIds.map((id) => {
              const target = profilesById[id];
              const handle = target?.username || 'blocked_user';
              return (
                <div
                  key={id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3"
                >
                  <div className="flex items-center gap-2.5">
                    <ShieldBan className="h-4 w-4 text-[var(--danger)]" />
                    <span className="text-sm font-bold text-[var(--text)]">
                      @{handle}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleUnblock(id, handle)}
                    className="min-h-[36px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    Unblock
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}
