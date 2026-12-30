'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Loader2,
  Lock,
  Search,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { getFollowButtonState, getFollowPair } from '@/lib/follows';
import { supabase } from '@/lib/supabase';
import { useIsPresent } from '@/lib/use-animated-presence';
import { useAppBackLayer } from '@/lib/use-app-history';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import type { Follow, PublicProfile } from '@/lib/types';

interface FollowActionButtonProps {
  currentUserId: string;
  targetUser: Pick<PublicProfile, 'id' | 'username' | 'is_private'>;
  follows: readonly Follow[];
  isLocalPreview?: boolean;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  onFollowUpserted: (follow: Follow) => void;
  onFollowRemoved: (followId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function FollowActionButton({
  currentUserId,
  targetUser,
  follows,
  isLocalPreview = false,
  size = 'sm',
  fullWidth = false,
  onFollowUpserted,
  onFollowRemoved,
  onNotify,
}: FollowActionButtonProps) {
  const [working, setWorking] = useState(false);
  const [confirmUnfollow, setConfirmUnfollow] = useState(false);

  const pair = useMemo(
    () => getFollowPair(follows, currentUserId, targetUser.id),
    [currentUserId, follows, targetUser.id]
  );
  const state = getFollowButtonState(pair);

  if (targetUser.id === currentUserId) return null;

  const heightClass = size === 'md' ? 'min-h-[42px] px-4' : 'min-h-[36px] px-3';
  const widthClass = fullWidth ? 'flex-1 w-full justify-center' : '';

  async function handleFollow() {
    setWorking(true);
    const nowIso = new Date().toISOString();
    const expectedStatus = targetUser.is_private ? 'pending' : 'accepted';

    if (isLocalPreview) {
      const created: Follow = {
        id: pair.outgoing?.id ?? `local-follow-${crypto.randomUUID()}`,
        follower_id: currentUserId,
        following_id: targetUser.id,
        status: expectedStatus,
        created_at: pair.outgoing?.created_at ?? nowIso,
        updated_at: nowIso,
      };
      onFollowUpserted(created);
      setWorking(false);
      onNotify(
        expectedStatus === 'pending'
          ? `Follow request sent to @${targetUser.username}.`
          : `Following @${targetUser.username}.`,
        'success'
      );
      return;
    }

    const { data, error } = await supabase
      .from('follows')
      .insert({
        follower_id: currentUserId,
        following_id: targetUser.id,
        status: expectedStatus,
      })
      .select('*')
      .single();

    setWorking(false);

    if (error || !data) {
      onNotify(error?.message || 'Could not follow account.', 'error');
      return;
    }

    const row = data as Follow;
    onFollowUpserted(row);
    onNotify(
      row.status === 'pending'
        ? `Follow request sent to @${targetUser.username}.`
        : `Following @${targetUser.username}.`,
      'success'
    );
  }

  async function handleDeleteOutgoing(notice: string) {
    if (!pair.outgoing) return;
    setWorking(true);

    if (!isLocalPreview) {
      const { error } = await supabase
        .from('follows')
        .delete()
        .eq('id', pair.outgoing.id);
      if (error) {
        setWorking(false);
        onNotify(error.message, 'error');
        return;
      }
    }

    const removedId = pair.outgoing.id;
    setWorking(false);
    setConfirmUnfollow(false);
    onFollowRemoved(removedId);
    onNotify(notice, 'info');
  }

  if (state === 'following') {
    if (confirmUnfollow) {
      return (
        <span className={`inline-flex items-center gap-1 ${fullWidth ? 'flex-1' : ''}`}>
          <button
            type="button"
            disabled={working}
            onClick={() =>
              void handleDeleteOutgoing(`Unfollowed @${targetUser.username}.`)
            }
            className={`inline-flex ${heightClass} ${widthClass} items-center justify-center gap-1 rounded-xl bg-rose-600 text-xs font-bold text-white transition hover:bg-rose-500 disabled:opacity-60 cursor-pointer`}
          >
            {working ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>Unfollow</span>
          </button>
          <button
            type="button"
            disabled={working}
            onClick={() => setConfirmUnfollow(false)}
            className={`inline-flex ${heightClass} items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer`}
          >
            Cancel
          </button>
        </span>
      );
    }

    return (
      <button
        type="button"
        disabled={working}
        onClick={() => setConfirmUnfollow(true)}
        className={`inline-flex ${heightClass} ${widthClass} items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-bold text-[var(--text)] transition hover:border-rose-500/40 hover:text-[var(--danger)] disabled:opacity-60 cursor-pointer`}
      >
        <UserCheck className="h-3.5 w-3.5" />
        <span>Following</span>
      </button>
    );
  }

  if (state === 'requested') {
    return (
      <button
        type="button"
        disabled={working}
        title="Tap to cancel follow request"
        onClick={() =>
          void handleDeleteOutgoing(
            `Cancelled follow request to @${targetUser.username}.`
          )
        }
        className={`inline-flex ${heightClass} ${widthClass} items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-bold text-[var(--text-muted)] transition hover:border-[var(--text)]/35 hover:text-[var(--text)] disabled:opacity-60 cursor-pointer`}
      >
        {working ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Clock className="h-3.5 w-3.5" />
        )}
        <span>Requested</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={working}
      onClick={() => void handleFollow()}
      className={`inline-flex ${heightClass} ${widthClass} items-center gap-1.5 rounded-xl bg-[var(--accent)] text-xs font-extrabold text-[var(--accent-contrast)] transition hover:opacity-95 disabled:opacity-60 cursor-pointer`}
    >
      {working ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : state === 'follow_back' ? (
        <Check className="h-3.5 w-3.5" />
      ) : (
        <UserPlus className="h-3.5 w-3.5" />
      )}
      <span>{state === 'follow_back' ? 'Follow Back' : 'Follow'}</span>
    </button>
  );
}

interface FollowListModalProps {
  mode: 'followers' | 'following';
  targetUser: Pick<PublicProfile, 'id' | 'username'>;
  currentUserId: string;
  follows: readonly Follow[];
  profilesById: Record<string, PublicProfile>;
  blockedIds?: ReadonlySet<string>;
  isLocalPreview?: boolean;
  onClose: () => void;
  onFollowUpserted: (follow: Follow) => void;
  onFollowRemoved: (followId: string) => void;
  onOpenUserPopup?: (userId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function FollowListModal({
  mode,
  targetUser,
  currentUserId,
  follows,
  profilesById,
  blockedIds,
  isLocalPreview = false,
  onClose,
  onFollowUpserted,
  onFollowRemoved,
  onOpenUserPopup,
  onNotify,
}: FollowListModalProps) {
  const present = useIsPresent();
  useBodyScrollLock(present);

  useAppBackLayer({
    kind: 'follow-list',
    active: present,
    onClose,
  });

  const isOwnList = targetUser.id === currentUserId;
  const [query, setQuery] = useState('');
  const [remoteRows, setRemoteRows] = useState<Follow[] | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(
    !isLocalPreview && !isOwnList
  );
  const [removingRowId, setRemovingRowId] = useState<string | null>(null);
  const [confirmRemoveRowId, setConfirmRemoveRowId] = useState<string | null>(
    null
  );

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (isLocalPreview || isOwnList) return;
    let active = true;
    const col = mode === 'followers' ? 'following_id' : 'follower_id';
    void supabase
      .from('follows')
      .select('*')
      .eq(col, targetUser.id)
      .eq('status', 'accepted')
      .order('created_at', { ascending: false })
      .limit(200)
      .then(({ data }) => {
        if (!active) return;
        setRemoteRows((data as Follow[] | null) ?? []);
        setLoadingRemote(false);
      });
    return () => {
      active = false;
    };
  }, [isLocalPreview, isOwnList, mode, targetUser.id]);

  const listRows = useMemo(() => {
    const source = isOwnList || isLocalPreview ? follows : remoteRows ?? [];
    const col = mode === 'followers' ? 'following_id' : 'follower_id';
    const memberCol = mode === 'followers' ? 'follower_id' : 'following_id';
    const q = query.trim().toLowerCase().replace(/^@/, '');

    return source
      .filter((row) => {
        if (row.status !== 'accepted') return false;
        if (row[col] !== targetUser.id) return false;
        const memberId = row[memberCol];
        if (blockedIds?.has(memberId)) return false;
        const member = profilesById[memberId];
        if (member?.is_suspended) return false;
        if (!q) return true;
        return (
          member?.username.toLowerCase().includes(q) ||
          member?.bio.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }, [
    blockedIds,
    follows,
    isLocalPreview,
    isOwnList,
    mode,
    profilesById,
    query,
    remoteRows,
    targetUser.id,
  ]);

  async function handleRemoveFollower(row: Follow, handle: string) {
    setRemovingRowId(row.id);
    if (!isLocalPreview) {
      const { error } = await supabase
        .from('follows')
        .delete()
        .eq('id', row.id);
      if (error) {
        setRemovingRowId(null);
        onNotify(error.message, 'error');
        return;
      }
    }
    setRemovingRowId(null);
    setConfirmRemoveRowId(null);
    onFollowRemoved(row.id);
    setRemoteRows((prev) =>
      prev ? prev.filter((item) => item.id !== row.id) : prev
    );
    onNotify(`Removed @${handle} from your followers.`, 'info');
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`@${targetUser.username} ${mode}`}
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5">
          <div>
            <h3 className="text-sm font-extrabold capitalize text-[var(--text)]">
              {mode}
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              @{targetUser.username}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close list"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search input */}
        <div className="border-b border-[var(--border)] p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${mode}…`}
              className="min-h-[38px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] pl-9 pr-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>

        {/* Rows */}
        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border)]">
          {loadingRemote ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Loading {mode}…</span>
            </div>
          ) : listRows.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)]">
              {query.trim()
                ? `No matching ${mode}.`
                : mode === 'followers'
                  ? 'No followers yet.'
                  : 'Not following anyone yet.'}
            </div>
          ) : (
            listRows.map((row) => {
              const memberId =
                mode === 'followers' ? row.follower_id : row.following_id;
              const member = profilesById[memberId];
              const handle = member?.username || 'member';
              const isMe = memberId === currentUserId;

              return (
                <div
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenUserPopup && !isMe) {
                        onClose();
                        onOpenUserPopup(memberId);
                      }
                    }}
                    className="flex min-w-0 items-center gap-2.5 text-left cursor-pointer"
                  >
                    <UserAvatar
                      avatarUrl={member?.avatar_url}
                      avatarIcon={member?.avatar_icon}
                      username={handle}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="truncate text-xs font-extrabold text-[var(--text)]">
                          @{handle}
                        </span>
                        {member?.is_private && (
                          <Lock className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                        )}
                      </div>
                      {member?.bio && (
                        <p className="max-w-[170px] truncate text-[11px] text-[var(--text-muted)]">
                          {member.bio}
                        </p>
                      )}
                    </div>
                  </button>

                  {!isMe && member && (
                    <div className="flex items-center gap-1.5">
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

                      {isOwnList && mode === 'followers' && (
                        confirmRemoveRowId === row.id ? (
                          <button
                            type="button"
                            disabled={removingRowId === row.id}
                            onClick={() =>
                              void handleRemoveFollower(row, handle)
                            }
                            className="min-h-[36px] rounded-xl bg-rose-600 px-2.5 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
                          >
                            {removingRowId === row.id ? '…' : 'Confirm'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveRowId(row.id)}
                            className="min-h-[36px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs font-semibold text-[var(--text-muted)] hover:border-rose-500/40 hover:text-[var(--danger)] cursor-pointer"
                          >
                            Remove
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
