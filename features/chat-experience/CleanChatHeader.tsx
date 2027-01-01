'use client';

import { ArrowLeft, Phone, Video } from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { PRESENCE_OPTIONS } from '@/lib/constants';
import type { ChatLabelId } from './types';

export interface CleanChatHeaderProps {
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  avatarIcon?: string | null;
  presence?: 'online' | 'away' | 'offline';
  label?: ChatLabelId | null;
  canCall?: boolean;
  onBack: () => void;
  onOpenProfile?: () => void;
  onVoiceCall?: () => void;
  onVideoCall?: () => void;
}

export function CleanChatHeader({
  username,
  displayName,
  avatarUrl,
  avatarIcon,
  presence = 'offline',
  label,
  canCall = false,
  onBack,
  onOpenProfile,
  onVoiceCall,
  onVideoCall,
}: CleanChatHeaderProps) {
  const handle = username || 'member';
  const presenceOpt =
    PRESENCE_OPTIONS.find((p) => p.id === presence) ?? PRESENCE_OPTIONS[2];
  const statusText =
    presence === 'online'
      ? 'Active now'
      : presence === 'away'
        ? 'Away'
        : 'Offline';

  return (
    <div
      data-testid="clean-chat-header"
      className="sticky top-0 z-20 flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-3 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] backdrop-blur-xs md:px-4"
    >
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          aria-label="Back to conversations"
          data-testid="clean-chat-back"
          onClick={onBack}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text)] transition hover:bg-[var(--surface-2)] md:hidden cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={onOpenProfile}
          className="flex min-w-0 items-center gap-2.5 text-left cursor-pointer"
        >
          <span className="relative shrink-0">
            <UserAvatar
              avatarUrl={avatarUrl}
              avatarIcon={avatarIcon}
              username={handle}
              size="md"
            />
            <span
              className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--bg)] md:ring-[var(--surface)] ${presenceOpt.dotClass}`}
            />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-sm font-extrabold text-[var(--text)]">
                {displayName || `@${handle}`}
              </p>
              {label && (
                <span className="shrink-0 rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                  {label}
                </span>
              )}
            </div>
            <p className="truncate text-[11px] font-medium text-[var(--text-muted)]">
              {statusText}
            </p>
          </div>
        </button>
      </div>

      {/* Minimal Right Controls: Section 10 Voice & Video Calls ONLY (Zero Theme button) */}
      <div className="flex shrink-0 items-center gap-1">
        {canCall && (
          <>
            <button
              type="button"
              aria-label="Start voice call"
              title="Voice call"
              onClick={onVoiceCall}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <Phone className="h-4 w-4" />
            </button>

            <button
              type="button"
              aria-label="Start video call"
              title="Video call"
              onClick={onVideoCall}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <Video className="h-4 w-4" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
