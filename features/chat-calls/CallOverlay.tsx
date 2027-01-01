'use client';

import {
  Mic,
  MicOff,
  PhoneOff,
  SwitchCamera,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import { formatCallDuration } from './callStateMachine';
import { useOptionalChatCalls } from './useChatCalls';
import type { CallState } from './types';

export interface CallOverlayProps {
  callState?: CallState;
  localStream?: MediaStream | null;
  remoteStream?: MediaStream | null;
  elapsedSeconds?: number;
  onToggleMute?: () => void;
  onToggleCamera?: () => void;
  onFlipCamera?: () => void;
  onEndCall?: () => void;
  onDismissError?: () => void;
  onDismissEnded?: () => void;
}

function getStatusLabel(callState: CallState, elapsedSeconds: number): string {
  switch (callState.phase) {
    case 'outgoing_ringing':
      return 'Ringing…';
    case 'connecting':
      return 'Connecting…';
    case 'active':
      return formatCallDuration(elapsedSeconds);
    case 'ended':
      if (callState.endReason === 'missed') return 'No answer';
      if (callState.endReason === 'declined') return 'Call declined';
      if (callState.endReason === 'busy') return 'User is busy';
      if (callState.endReason === 'canceled') return 'Call canceled';
      if (callState.endReason === 'error') return 'Call failed';
      return callState.durationSeconds > 0
        ? `Ended · ${formatCallDuration(callState.durationSeconds)}`
        : 'Call ended';
    default:
      return '';
  }
}

export function CallOverlay({
  callState: propState,
  localStream: propLocalStream,
  remoteStream: propRemoteStream,
  elapsedSeconds: propElapsedSeconds,
  onToggleMute,
  onToggleCamera,
  onFlipCamera,
  onEndCall,
  onDismissError,
  onDismissEnded,
}: CallOverlayProps = {}) {
  const ctx = useOptionalChatCalls();
  const callState = propState ?? ctx?.callState;
  const localStream = propLocalStream ?? ctx?.localStream ?? null;
  const remoteStream = propRemoteStream ?? ctx?.remoteStream ?? null;
  const elapsedSeconds = propElapsedSeconds ?? ctx?.elapsedSeconds ?? 0;

  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);

  const isVisible = Boolean(
    callState &&
      (callState.phase === 'outgoing_ringing' ||
        callState.phase === 'connecting' ||
        callState.phase === 'active' ||
        callState.phase === 'ended' ||
        callState.errorMessage)
  );

  const isVideo = callState?.callType === 'video';

  useBodyScrollLock(isVisible);

  useEffect(() => {
    const videoEl = remoteVideoRef.current;
    if (videoEl) {
      videoEl.srcObject = remoteStream;
      if (remoteStream) {
        void videoEl.play?.().catch(() => {});
      }
    }
    const audioEl = remoteAudioRef.current;
    if (audioEl) {
      audioEl.srcObject = remoteStream;
      if (remoteStream) {
        void audioEl.play?.().catch(() => {});
      }
    }
  }, [remoteStream, isVisible, isVideo]);

  useEffect(() => {
    const videoEl = localVideoRef.current;
    if (!videoEl) return;
    videoEl.srcObject = localStream;
    if (localStream) {
      void videoEl.play?.().catch(() => {});
    }
  }, [localStream, callState?.isCameraOff, isVisible, isVideo]);

  if (!isVisible || !callState) return null;

  const peer = callState.peer;
  const displayName = peer?.displayName || (peer ? `@${peer.username}` : 'CityCircle Call');
  const showPeerAvatarImage = Boolean(
    peer?.avatarUrl && failedAvatarUrl !== peer.avatarUrl
  );
  const statusLabel = getStatusLabel(callState, elapsedSeconds);
  const isRinging = callState.phase === 'outgoing_ringing';
  const isEnded = callState.phase === 'ended';

  const handleToggleMute = onToggleMute ?? (() => ctx?.toggleMute());
  const handleToggleCamera = onToggleCamera ?? (() => ctx?.toggleCamera());
  const handleFlipCamera = onFlipCamera ?? (() => void ctx?.flipCamera());
  const handleEndCall =
    onEndCall ?? (() => (isEnded ? ctx?.dismissEnded() : void ctx?.endCall()));
  const handleDismissError = onDismissError ?? (() => ctx?.dismissError());
  const handleDismissEnded = onDismissEnded ?? (() => ctx?.dismissEnded());

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${isVideo ? 'Video' : 'Voice'} call with ${displayName}`}
      data-testid="call-overlay"
      data-call-type={callState.callType ?? 'voice'}
      data-call-phase={callState.phase}
      className="fixed inset-0 z-[95] flex h-[100dvh] w-full flex-col bg-[#000000] text-white"
    >
      {/* Hidden audio element ensures voice call remote audio plays reliably */}
      {!isVideo && (
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      )}

      {/* Top minimal status header */}
      <div className="relative z-20 flex items-center justify-between px-4 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-white">{displayName}</p>
          <p
            data-testid="call-status-label"
            className="text-xs font-medium text-white/65"
          >
            {statusLabel}
          </p>
        </div>

        <button
          type="button"
          onClick={isEnded ? handleDismissEnded : handleEndCall}
          aria-label="Close call screen"
          data-testid="call-close-button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Inline monochrome glass error pill */}
      {callState.errorMessage && (
        <div
          role="alert"
          data-testid="call-error-banner"
          className="relative z-30 mx-4 mt-2 flex items-center justify-between gap-3 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-xs text-white backdrop-blur-xl"
        >
          <p className="leading-relaxed">{callState.errorMessage}</p>
          <button
            type="button"
            onClick={handleDismissError}
            className="shrink-0 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-[11px] font-bold text-white hover:bg-white/25 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Call Stage */}
      {isVideo ? (
        <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#000000]">
          {/* Full-bleed remote video */}
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            data-testid="remote-video-element"
            className={`h-full w-full object-cover ${
              remoteStream ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {/* Centered peer fallback while waiting for remote video stream */}
          {!remoteStream && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
              <div className="relative flex h-28 w-28 items-center justify-center">
                {isRinging && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border border-white/35 animate-ping"
                  />
                )}
                <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-white/10 text-4xl">
                  {showPeerAvatarImage && peer?.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={peer.avatarUrl}
                      alt={displayName}
                      onError={() => setFailedAvatarUrl(peer.avatarUrl ?? null)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{peer?.avatarIcon || '🦊'}</span>
                  )}
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-lg font-bold text-white">{displayName}</p>
                <p className="text-xs text-white/60">{statusLabel}</p>
              </div>
            </div>
          )}

          {/* Corner PiP local camera preview */}
          <div
            data-testid="local-video-pip"
            className="absolute right-4 top-4 z-20 h-36 w-24 overflow-hidden rounded-2xl border border-white/20 bg-neutral-950 shadow-2xl sm:h-44 sm:w-32"
          >
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              data-testid="local-video-element"
              className={`h-full w-full object-cover ${
                callState.facingMode === 'user' ? '-scale-x-100' : ''
              } ${callState.isCameraOff ? 'hidden' : 'block'}`}
            />
            {callState.isCameraOff && (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-neutral-950 text-white/65">
                <VideoOff className="h-5 w-5" />
                <span className="text-[10px] font-medium">Camera off</span>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
          <div className="relative flex h-32 w-32 items-center justify-center">
            {isRinging && (
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full border border-white/30 animate-ping"
              />
            )}
            <div className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-white/[0.08] text-5xl">
              {showPeerAvatarImage && peer?.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={peer.avatarUrl}
                  alt={displayName}
                  onError={() => setFailedAvatarUrl(peer.avatarUrl ?? null)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{peer?.avatarIcon || '🦊'}</span>
              )}
            </div>
          </div>
          <div className="space-y-1.5">
            <h2 className="text-2xl font-extrabold tracking-tight text-white">
              {displayName}
            </h2>
            <p className="text-sm font-medium text-white/65">{statusLabel}</p>
          </div>
        </div>
      )}

      {/* Bottom Frosted Control Dock */}
      <div className="relative z-20 flex justify-center px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3">
        <div className="inline-flex items-center gap-3 rounded-full border border-white/15 bg-white/[0.08] px-4 py-2.5 backdrop-blur-xl">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={callState.isMuted ? 'Unmute microphone' : 'Mute microphone'}
            data-testid="call-toggle-mute"
            className={`flex h-12 w-12 items-center justify-center rounded-full transition active:scale-95 cursor-pointer ${
              callState.isMuted
                ? 'bg-white text-black'
                : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            {callState.isMuted ? (
              <MicOff className="h-5 w-5" />
            ) : (
              <Mic className="h-5 w-5" />
            )}
          </button>

          {isVideo && (
            <>
              <button
                type="button"
                onClick={handleToggleCamera}
                aria-label={
                  callState.isCameraOff ? 'Turn camera on' : 'Turn camera off'
                }
                data-testid="call-toggle-camera"
                className={`flex h-12 w-12 items-center justify-center rounded-full transition active:scale-95 cursor-pointer ${
                  callState.isCameraOff
                    ? 'bg-white text-black'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                {callState.isCameraOff ? (
                  <VideoOff className="h-5 w-5" />
                ) : (
                  <Video className="h-5 w-5" />
                )}
              </button>

              <button
                type="button"
                onClick={handleFlipCamera}
                aria-label="Flip camera"
                data-testid="call-flip-camera"
                className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white transition active:scale-95 hover:bg-white/25 cursor-pointer"
              >
                <SwitchCamera className="h-5 w-5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={isEnded ? handleDismissEnded : handleEndCall}
            aria-label={isEnded ? 'Close call' : 'End call'}
            data-testid="call-end-button"
            className="flex h-12 w-14 items-center justify-center rounded-full bg-rose-600 text-white transition active:scale-95 hover:bg-rose-500 cursor-pointer"
          >
            <PhoneOff className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
