'use client';

import { useState } from 'react';
import { UserPlus, Check, X, MessageCircle, Sparkles } from 'lucide-react';
import type { Friendship, PresenceStatus, Profile } from '@/lib/types';
import { INTERESTS, LOOKING_FOR_TAGS, getInterestMeta } from '@/lib/constants';
import { Avatar } from './Avatar';

interface PeopleViewProps {
  currentUser: Profile;
  profiles: Profile[];
  friendships: Friendship[];
  blockedIds: Set<string>;
  onUpdatePresence: (presence: PresenceStatus) => Promise<void>;
  onUpdateStatusToday: (status: string) => Promise<void>;
  onSendFriendRequest: (targetId: string) => Promise<void>;
  onRespondFriendRequest: (friendshipId: string, accept: boolean) => Promise<void>;
  onMessageUser: (profile: Profile) => void;
  onSelectUser: (profile: Profile) => void;
}

export function PeopleView({
  currentUser,
  profiles,
  friendships,
  blockedIds,
  onUpdatePresence,
  onUpdateStatusToday,
  onSendFriendRequest,
  onRespondFriendRequest,
  onMessageUser,
  onSelectUser,
}: PeopleViewProps) {
  const [subTab, setSubTab] = useState<'all' | 'friends' | 'requests'>('all');
  const [interestFilter, setInterestFilter] = useState<string>('all');
  const [lookingForFilter, setLookingForFilter] = useState<string>('all');
  const [statusInput, setStatusInput] = useState(currentUser.status_today || '');
  const [savingStatus, setSavingStatus] = useState(false);

  const friendIds = new Set<string>();
  const pendingOutgoingIds = new Set<string>();
  const incomingRequests: Friendship[] = [];

  for (const f of friendships) {
    if (f.status === 'accepted') {
      friendIds.add(f.requester_id === currentUser.id ? f.addressee_id : f.requester_id);
    } else if (f.status === 'pending') {
      if (f.requester_id === currentUser.id) {
        pendingOutgoingIds.add(f.addressee_id);
      } else if (f.addressee_id === currentUser.id) {
        incomingRequests.push(f);
      }
    }
  }

  const visiblePeople = profiles.filter((p) => {
    if (p.id === currentUser.id || blockedIds.has(p.id)) return false;
    if (subTab === 'friends' && !friendIds.has(p.id)) return false;
    if (interestFilter !== 'all' && !(p.interests ?? []).includes(interestFilter)) {
      return false;
    }
    if (
      lookingForFilter !== 'all' &&
      !(p.socials?.looking_for ?? []).includes(lookingForFilter)
    ) {
      return false;
    }
    return true;
  });

  async function saveStatus(e: React.FormEvent) {
    e.preventDefault();
    setSavingStatus(true);
    await onUpdateStatusToday(statusInput.trim());
    setSavingStatus(false);
  }

  return (
    <div className="space-y-4">
      {/* Your Presence & "Up For It Today" Card */}
      <div className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--hc-accent)]" />
            <h2 className="text-sm font-bold">Your Presence &amp; Vibe Today</h2>
          </div>

          <div className="inline-flex rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] p-0.5 text-xs">
            {(['online', 'away', 'offline'] as PresenceStatus[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => onUpdatePresence(st)}
                className={`px-2.5 py-1 rounded-lg font-medium capitalize transition cursor-pointer ${
                  currentUser.presence === st
                    ? 'bg-[var(--hc-accent)] text-white'
                    : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={saveStatus} className="flex items-center gap-2">
          <input
            value={statusInput}
            onChange={(e) => setStatusInput(e.target.value)}
            maxLength={90}
            placeholder="Up For It Today... e.g. Evening Irani chai or Valorant ranked?"
            className="flex-1 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
          />
          <button
            type="submit"
            disabled={savingStatus}
            className="px-3.5 py-2 rounded-xl bg-[var(--hc-accent)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {savingStatus ? 'Saving...' : 'Update'}
          </button>
        </form>
      </div>

      {/* My Friends Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setSubTab('all')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              subTab === 'all'
                ? 'bg-[var(--hc-accent)] text-white'
                : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
            }`}
          >
            Discover People
          </button>
          <button
            type="button"
            onClick={() => setSubTab('friends')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              subTab === 'friends'
                ? 'bg-[var(--hc-accent)] text-white'
                : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
            }`}
          >
            My Friends ({friendIds.size})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('requests')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              subTab === 'requests'
                ? 'bg-[var(--hc-accent)] text-white'
                : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
            }`}
          >
            Requests ({incomingRequests.length})
          </button>
        </div>
      </div>

      {/* Filters */}
      {subTab !== 'requests' && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setLookingForFilter('all')}
              className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                lookingForFilter === 'all'
                  ? 'bg-[var(--hc-accent)] text-white border-[var(--hc-accent)]'
                  : 'bg-[var(--hc-surface)] border-[var(--hc-border)] text-[var(--hc-muted)]'
              }`}
            >
              Looking for: Any
            </button>
            {LOOKING_FOR_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() =>
                  setLookingForFilter(lookingForFilter === tag ? 'all' : tag)
                }
                className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                  lookingForFilter === tag
                    ? 'bg-[var(--hc-accent)] text-white border-[var(--hc-accent)]'
                    : 'bg-[var(--hc-surface)] border-[var(--hc-border)] text-[var(--hc-muted)] hover:border-[var(--hc-accent)]'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setInterestFilter('all')}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer ${
                interestFilter === 'all'
                  ? 'bg-[var(--hc-accent-soft)] text-[var(--hc-accent)] border-[var(--hc-accent-border)]'
                  : 'bg-[var(--hc-surface)] border-[var(--hc-border)] text-[var(--hc-muted)]'
              }`}
            >
              All Interests
            </button>
            {INTERESTS.map((i) => (
              <button
                key={i.id}
                type="button"
                onClick={() =>
                  setInterestFilter(interestFilter === i.id ? 'all' : i.id)
                }
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer ${
                  interestFilter === i.id
                    ? 'bg-[var(--hc-accent-soft)] text-[var(--hc-accent)] border-[var(--hc-accent-border)]'
                    : 'bg-[var(--hc-surface)] border-[var(--hc-border)] text-[var(--hc-muted)]'
                }`}
              >
                {i.emoji} {i.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Incoming Friend Requests */}
      {subTab === 'requests' ? (
        incomingRequests.length === 0 ? (
          <div className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-8 text-center">
            <p className="text-sm font-semibold">No pending friend requests</p>
            <p className="text-xs text-[var(--hc-muted)] mt-1">
              When someone sends you a friend request, it will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {incomingRequests.map((req) => {
              const sender = profiles.find((p) => p.id === req.requester_id);
              if (!sender) return null;
              return (
                <div
                  key={req.id}
                  className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onSelectUser(sender)}
                    className="flex items-center gap-3 text-left cursor-pointer"
                  >
                    <Avatar profile={sender} size="md" showPresence />
                    <div>
                      <p className="text-sm font-bold">@{sender.username}</p>
                      <p className="text-xs text-[var(--hc-muted)]">
                        {sender.bio || 'Wants to be Friends on HydCircle'}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onRespondFriendRequest(req.id, true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--hc-accent)] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondFriendRequest(req.id, false)}
                      className="p-1.5 rounded-xl border border-[var(--hc-border)] text-[var(--hc-muted)] hover:text-rose-500 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : visiblePeople.length === 0 ? (
        <div className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-8 text-center">
          <p className="text-sm font-semibold">
            {subTab === 'friends'
              ? 'No friends added yet'
              : 'No matching Hyderabad members found'}
          </p>
          <p className="text-xs text-[var(--hc-muted)] mt-1">
            {subTab === 'friends'
              ? 'Explore Discover People and send a Friend Request to unlock Private Feed & Friend DMs.'
              : 'Try clearing a filter or invite friends to sign up!'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {visiblePeople.map((person) => {
            const isFriend = friendIds.has(person.id);
            const isPendingOut = pendingOutgoingIds.has(person.id);
            const incoming = incomingRequests.find((r) => r.requester_id === person.id);

            return (
              <div
                key={person.id}
                className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectUser(person)}
                      className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                    >
                      <Avatar profile={person} size="md" showPresence />
                      <div className="min-w-0">
                        <p className="text-sm font-bold hover:text-[var(--hc-accent)] truncate">
                          @{person.username}
                        </p>
                        <p className="text-[11px] text-[var(--hc-muted)] capitalize">
                          {person.presence || 'offline'}
                          {person.account_privacy === 'private' ? ' • Private' : ''}
                        </p>
                      </div>
                    </button>
                    {isFriend && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500">
                        Friends
                      </span>
                    )}
                  </div>

                  {person.status_today && (
                    <p className="text-xs px-2.5 py-1.5 rounded-xl bg-[var(--hc-accent-soft)] text-[var(--hc-accent)] font-medium">
                      ✨ {person.status_today}
                    </p>
                  )}

                  {person.bio && (
                    <p className="text-xs text-[var(--hc-muted)] line-clamp-2">
                      {person.bio}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-1">
                    {(person.socials?.looking_for ?? []).map((lf) => (
                      <span
                        key={lf}
                        className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--hc-surface-2)] border border-[var(--hc-accent-border)] text-[var(--hc-accent)]"
                      >
                        {lf}
                      </span>
                    ))}
                    {(person.interests ?? []).slice(0, 4).map((id) => {
                      const m = getInterestMeta(id);
                      return (
                        <span
                          key={id}
                          className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-[var(--hc-muted)]"
                        >
                          {m.emoji} {m.label}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[var(--hc-border)]">
                  {isFriend ? (
                    <button
                      type="button"
                      onClick={() => onMessageUser(person)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-[var(--hc-accent)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> Message
                    </button>
                  ) : incoming ? (
                    <button
                      type="button"
                      onClick={() => onRespondFriendRequest(incoming.id, true)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-[var(--hc-accent)] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Accept Friend
                    </button>
                  ) : isPendingOut ? (
                    <span className="flex-1 text-center py-1.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-muted)] font-medium">
                      Request Sent
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSendFriendRequest(person.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-[var(--hc-accent)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Add Friend
                    </button>
                  )}

                  {!isFriend && (
                    <button
                      type="button"
                      onClick={() => onMessageUser(person)}
                      title="Send DM"
                      className="px-3 py-1.5 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] hover:border-[var(--hc-accent)] text-xs font-semibold cursor-pointer"
                    >
                      DM
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
