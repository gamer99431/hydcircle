'use client';

import {
  BellOff,
  Lock,
  MessageCircle,
  Pin,
  Search,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import UserAvatar from '@/components/UserAvatar';
import { PRESENCE_OPTIONS } from '@/lib/constants';
import { formatRelativeTime } from '@/lib/feed-utils';
import {
  LONG_PRESS_DURATION_MS,
  LONG_PRESS_MOVE_THRESHOLD_PX,
  getInboxPreviewText,
  hasThreadUnreadDot,
} from './chatExperienceUtils';
import type { InboxPeerCandidate, InboxThreadItem } from './types';

export interface BorderlessChatInboxProps {
  currentUsername: string;
  folder: 'active' | 'restricted';
  onFolderChange: (folder: 'active' | 'restricted') => void;
  activeCount: number;
  restrictedCount: number;
  threads: readonly InboxThreadItem[];
  matchedUsers?: readonly InboxPeerCandidate[];
  searchValue: string;
  onSearchChange: (value: string) => void;
  onClearSearch: () => void;
  onSelectThread: (thread: InboxThreadItem) => void;
  onSelectUser?: (user: InboxPeerCandidate) => void;
  onOpenLongPressMenu: (thread: InboxThreadItem) => void;
  isConversationLockedForSession?: (conversationId: string) => boolean;
  onUnlockConversation?: (conversationId: string) => void;
  onFindFriends?: () => void;
  nowMs: number;
  mobilePushed?: boolean;
  inert?: boolean;
}

export function BorderlessChatInbox({
  currentUsername,
  folder,
  onFolderChange,
  activeCount,
  restrictedCount,
  threads,
  matchedUsers = [],
  searchValue,
  onSearchChange,
  onClearSearch,
  onSelectThread,
  onSelectUser,
  onOpenLongPressMenu,
  isConversationLockedForSession,
  onUnlockConversation,
  onFindFriends,
  nowMs,
  mobilePushed = false,
  inert = false,
}: BorderlessChatInboxProps) {
  const [pendingUnlockThread, setPendingUnlockThread] =
    useState<InboxThreadItem | null>(null);

  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const longPressFiredRef = useRef(false);

  const cancelPressTimer = () => {
    if (pressTimerRef.current !== null) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    pressOriginRef.current = null;
  };

  useEffect(() => {
    return () => {
      if (pressTimerRef.current !== null) {
        clearTimeout(pressTimerRef.current);
        pressTimerRef.current = null;
      }
    };
  }, []);

  const handleRowPointerDown = (
    event: React.PointerEvent<HTMLButtonElement>,
    thread: InboxThreadItem
  ) => {
    if (event.button !== 0) return;
    cancelPressTimer();
    longPressFiredRef.current = false;
    pressOriginRef.current = { x: event.clientX, y: event.clientY };
    pressTimerRef.current = setTimeout(() => {
      pressTimerRef.current = null;
      longPressFiredRef.current = true;
      onOpenLongPressMenu(thread);
    }, LONG_PRESS_DURATION_MS);
  };

  const handleRowPointerMove = (
    event: React.PointerEvent<HTMLButtonElement>
  ) => {
    const origin = pressOriginRef.current;
    if (!origin) return;
    const dx = Math.abs(event.clientX - origin.x);
    const dy = Math.abs(event.clientY - origin.y);
    if (
      dx > LONG_PRESS_MOVE_THRESHOLD_PX ||
      dy > LONG_PRESS_MOVE_THRESHOLD_PX
    ) {
      cancelPressTimer();
    }
  };

  const handleRowClick = (thread: InboxThreadItem) => {
    if (longPressFiredRef.current) {
      longPressFiredRef.current = false;
      return;
    }
    const requiresUnlock = isConversationLockedForSession
      ? isConversationLockedForSession(thread.conversationId)
      : Boolean(thread.isLocked);
    if (requiresUnlock) {
      setPendingUnlockThread(thread);
      return;
    }
    onSelectThread(thread);
  };

  return (
    <div
      data-pushed={mobilePushed || undefined}
      inert={inert || undefined}
      data-testid="borderless-chat-inbox"
      className="cc-inbox flex min-h-0 flex-col overflow-hidden bg-transparent"
    >
      {/* Frameless Top Header + Top User Search + Active / Restricted Tabs */}
      <div className="shrink-0 bg-transparent px-4 pt-[env(safe-area-inset-top)] pb-2">
        <div className="flex items-center justify-between gap-2 pb-3 pt-3">
          <h1 className="truncate text-xl font-extrabold tracking-tight text-[var(--text)]">
            @{currentUsername}
          </h1>
        </div>

        {/* Frameless Top User & Chat Search (Zero @/# helper boxes) */}
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search chats or people"
            aria-label="Search chats or people"
            data-testid="chat-inbox-search"
            className="min-h-[42px] w-full rounded-full bg-[var(--surface-2)] pl-10 pr-9 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none transition sm:text-sm"
          />
          {searchValue.length > 0 && (
            <button
              type="button"
              onClick={onClearSearch}
              aria-label="Clear chat search"
              data-testid="chat-inbox-search-clear"
              className="absolute right-2.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Subtle Monochrome Folder Tabs */}
        <div
          role="tablist"
          aria-label="Chat folders"
          className="flex items-center gap-5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={folder === 'active'}
            data-testid="chat-folder-active"
            onClick={() => onFolderChange('active')}
            className={`relative min-h-[36px] pb-1 text-sm font-bold transition cursor-pointer ${
              folder === 'active'
                ? 'text-[var(--text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <span>Active</span>
            {activeCount > 0 && (
              <span className="ml-1.5 text-xs font-semibold text-[var(--text-muted)]">
                {activeCount}
              </span>
            )}
            {folder === 'active' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--text)]" />
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={folder === 'restricted'}
            data-testid="chat-folder-restricted"
            onClick={() => onFolderChange('restricted')}
            className={`relative min-h-[36px] pb-1 text-sm font-bold transition cursor-pointer ${
              folder === 'restricted'
                ? 'text-[var(--text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <span>Restricted &amp; Requests</span>
            {restrictedCount > 0 && (
              <span className="ml-1.5 text-xs font-semibold text-[var(--text-muted)]">
                {restrictedCount}
              </span>
            )}
            {folder === 'restricted' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--text)]" />
            )}
          </button>
        </div>
      </div>

      {/* Inline Pure-Monochrome Locked Chat Unlock Confirmation */}
      {pendingUnlockThread && (
        <div
          role="region"
          aria-label={`Unlock chat with @${pendingUnlockThread.username}`}
          data-testid="locked-chat-unlock-gate"
          className="mx-4 mb-2 rounded-2xl bg-[var(--surface-2)] p-3.5 text-xs text-[var(--text)] space-y-2.5"
        >
          <div className="flex items-center gap-2 font-bold">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>Unlock chat with @{pendingUnlockThread.username}?</span>
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            This conversation is locked on this device. Confirm to view messages.
          </p>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setPendingUnlockThread(null)}
              className="min-h-[34px] rounded-full bg-transparent px-3.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="confirm-unlock-chat"
              onClick={() => {
                const target = pendingUnlockThread;
                setPendingUnlockThread(null);
                onUnlockConversation?.(target.conversationId);
                onSelectThread(target);
              }}
              className="min-h-[34px] rounded-full bg-[var(--text)] px-4 text-xs font-bold text-[var(--bg)] cursor-pointer"
            >
              Unlock Chat
            </button>
          </div>
        </div>
      )}

      {/* Direct child .cc-tab for floating-nav scroll-collapse compatibility — ZERO dividers, ZERO row borders, ZERO sticky gray selection highlights */}
      <div
        key={folder}
        data-testid="borderless-chat-list"
        className="cc-tab flex-1 overflow-y-auto bg-transparent px-1 pb-4"
      >
        {threads.length === 0 && matchedUsers.length === 0 ? (
          <div className="space-y-2 p-6 text-center">
            <MessageCircle className="mx-auto h-6 w-6 text-[var(--text-muted)]" />
            <p className="text-sm font-bold text-[var(--text)]">
              {searchValue.trim()
                ? 'No chats or people found'
                : folder === 'active'
                  ? 'Your Inbox is empty'
                  : 'No restricted chats or requests'}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {searchValue.trim()
                ? 'Try a different name or handle.'
                : folder === 'active'
                  ? 'Search for anyone above to start a conversation.'
                  : 'Restricted threads and incoming message requests appear here.'}
            </p>
            {!searchValue.trim() && folder === 'active' && onFindFriends && (
              <button
                type="button"
                onClick={onFindFriends}
                className="mt-1 inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[var(--surface-2)] px-3.5 text-xs font-bold text-[var(--text)] hover:opacity-90 cursor-pointer"
              >
                <Users className="h-3.5 w-3.5" />
                <span>Discover People</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-0.5">
            {threads.map((thread) => {
              const handle = thread.username || 'member';
              const presenceOpt =
                PRESENCE_OPTIONS.find((p) => p.id === thread.presence) ??
                PRESENCE_OPTIONS[2];
              const previewText = getInboxPreviewText(thread);
              const showUnread = hasThreadUnreadDot(thread);

              return (
                <button
                  key={thread.conversationId}
                  type="button"
                  data-testid={`inbox-thread-row-${thread.partnerId}`}
                  data-pinned={thread.isPinned ? 'true' : 'false'}
                  data-locked={thread.isLocked ? 'true' : 'false'}
                  onPointerDown={(e) => handleRowPointerDown(e, thread)}
                  onPointerMove={handleRowPointerMove}
                  onPointerUp={cancelPressTimer}
                  onPointerCancel={cancelPressTimer}
                  onPointerLeave={cancelPressTimer}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    cancelPressTimer();
                    onOpenLongPressMenu(thread);
                  }}
                  onClick={() => handleRowClick(thread)}
                  className="flex w-full items-center gap-3.5 rounded-2xl bg-transparent px-3 py-3 text-left transition-opacity active:opacity-75 cursor-pointer select-none"
                >
                  <span className="relative shrink-0">
                    <UserAvatar
                      avatarUrl={thread.avatarUrl}
                      avatarIcon={thread.avatarIcon}
                      username={handle}
                      size="3xl"
                    />
                    <span
                      className={`absolute bottom-0 right-0 h-3 w-3 rounded-full ring-2 ring-[var(--bg)] ${presenceOpt.dotClass}`}
                    />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p
                        className={`truncate text-sm ${
                          showUnread
                            ? 'font-extrabold text-[var(--text)]'
                            : 'font-bold text-[var(--text)]'
                        }`}
                      >
                        {thread.displayName || `@${handle}`}
                      </p>
                      {thread.label && (
                        <span
                          data-testid={`thread-label-${thread.partnerId}`}
                          className="shrink-0 rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]"
                        >
                          {thread.label}
                        </span>
                      )}
                    </div>
                    <p
                      data-testid={`thread-preview-${thread.partnerId}`}
                      className={`mt-0.5 truncate text-xs ${
                        showUnread
                          ? 'font-semibold text-[var(--text)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {previewText}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    {thread.lastMessageAt && (
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {formatRelativeTime(thread.lastMessageAt, nowMs)}
                      </span>
                    )}
                    <div className="flex items-center gap-1.5 text-[var(--text-muted)]">
                      {thread.isPinned && (
                        <Pin
                          aria-label="Pinned"
                          data-testid={`thread-pinned-icon-${thread.partnerId}`}
                          className="h-3.5 w-3.5"
                        />
                      )}
                      {thread.isMuted && (
                        <BellOff
                          aria-label="Muted"
                          data-testid={`thread-muted-icon-${thread.partnerId}`}
                          className="h-3.5 w-3.5"
                        />
                      )}
                      {thread.isLocked && (
                        <Lock
                          aria-label="Locked"
                          data-testid={`thread-locked-icon-${thread.partnerId}`}
                          className="h-3.5 w-3.5"
                        />
                      )}
                      {showUnread && (
                        <span
                          aria-label="Unread conversation"
                          data-testid={`thread-unread-dot-${thread.partnerId}`}
                          className="h-2.5 w-2.5 rounded-full bg-[var(--text)]"
                        />
                      )}
                    </div>
                  </div>
                </button>
              );
            })}

            {matchedUsers.length > 0 && (
              <div className="pt-3">
                <p className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  People
                </p>
                {matchedUsers.map((candidate) => (
                  <button
                    key={candidate.id}
                    type="button"
                    data-testid={`inbox-user-result-${candidate.id}`}
                    onClick={() => onSelectUser?.(candidate)}
                    className="flex w-full items-center gap-3.5 rounded-2xl bg-transparent px-3 py-2.5 text-left transition-opacity active:opacity-75 cursor-pointer"
                  >
                    <UserAvatar
                      avatarUrl={candidate.avatarUrl}
                      avatarIcon={candidate.avatarIcon}
                      username={candidate.username}
                      size="lg"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[var(--text)]">
                        {candidate.displayName || `@${candidate.username}`}
                      </p>
                      <p className="truncate text-xs text-[var(--text-muted)]">
                        @{candidate.username} · Start chat
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
