'use client';

import { Phone, PhoneOff, Video } from 'lucide-react';
import { useState } from 'react';
import { useOptionalChatCalls } from './useChatCalls';
import type { CallPeer, CallType } from './types';

export interface IncomingCallBannerProps {
  peer?: CallPeer | null;
  callType?: CallType | null;
  visible?: boolean;
  onAccept?: () => void;
  onDecline?: () => void;
}

export function IncomingCallBanner({
  peer: propPeer,
  callType: propCallType,
  visible: propVisible,
  onAccept,
  onDecline,
}: IncomingCallBannerProps = {}) {
  const ctx = useOptionalChatCalls();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const visible =
    propVisible ?? ctx?.callState.phase === 'incoming_ringing';
  const peer = propPeer ?? ctx?.callState.peer ?? null;
  const callType = propCallType ?? ctx?.callState.callType ?? 'voice';

  if (!visible || !peer) return null;

  const showImage = Boolean(peer.avatarUrl && failedUrl !== peer.avatarUrl);
  const displayName = peer.displayName || `@${peer.username}`;
  const subtitle =
    callType === 'video' ? 'Incoming video call' : 'Incoming voice call';

  const handleAccept = onAccept ?? (() => void ctx?.acceptCall());
  const handleDecline = onDecline ?? (() => void ctx?.declineCall());

  return (
    <div
      role="alertdialog"
      aria-live="assertive"
      aria-label={`${subtitle} from ${displayName}`}
      data-testid="incoming-call-banner"
      className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[90] mx-auto max-w-md rounded-2xl border border-white/15 bg-black/82 p-3.5 text-white shadow-2xl backdrop-blur-xl"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-white/10 text-xl">
            {showImage && peer.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={peer.avatarUrl}
                alt={displayName}
                onError={() => setFailedUrl(peer.avatarUrl ?? null)}
                className="h-full w-full object-cover"
              />
            ) : (
              <span>{peer.avatarIcon || '🦊'}</span>
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white">
              {displayName}
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-white/70">
              {callType === 'video' ? (
                <Video className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Phone className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{subtitle}</span>
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleDecline}
            aria-label="Decline call"
            data-testid="incoming-call-decline"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-600 text-white transition active:scale-95 hover:bg-rose-500 cursor-pointer"
          >
            <PhoneOff className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleAccept}
            aria-label="Accept call"
            data-testid="incoming-call-accept"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500 text-black transition active:scale-95 hover:bg-emerald-400 cursor-pointer"
          >
            {callType === 'video' ? (
              <Video className="h-4 w-4" />
            ) : (
              <Phone className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
