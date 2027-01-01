'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  DOUBLE_TAP_WINDOW_MS,
  LONG_PRESS_DURATION_MS,
  LONG_PRESS_MOVE_THRESHOLD_PX,
  formatReactionPillLabel,
} from './chatExperienceUtils';
import {
  DOUBLE_TAP_HEART_EMOJI,
  MESSAGE_REACTION_EMOJIS,
  type AggregatedMessageReaction,
} from './types';

export interface MessageReactionLayerProps {
  messageId: string;
  align?: 'left' | 'right';
  reactions: readonly AggregatedMessageReaction[];
  onToggleReaction: (emoji: string) => void;
  children: ReactNode;
}

export function MessageReactionLayer({
  messageId,
  align = 'left',
  reactions,
  onToggleReaction,
  children,
}: MessageReactionLayerProps) {
  const [trayOpen, setTrayOpen] = useState(false);
  const [trayPlacement, setTrayPlacement] = useState<'above' | 'below'>('above');
  const [heartPulse, setHeartPulse] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const lastTapAtRef = useRef<number>(0);
  const lastDoubleTriggerAtRef = useRef<number>(0);
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelLongPress = () => {
    if (pressTimerRef.current !== null) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    pressOriginRef.current = null;
  };

  useEffect(() => {
    return () => {
      cancelLongPress();
      if (pulseTimerRef.current !== null) {
        clearTimeout(pulseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!trayOpen) return;
    const onPointerDownOutside = (event: MouseEvent | TouchEvent) => {
      if (!rootRef.current) return;
      if (!rootRef.current.contains(event.target as Node)) {
        setTrayOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setTrayOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDownOutside);
    document.addEventListener('touchstart', onPointerDownOutside);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDownOutside);
      document.removeEventListener('touchstart', onPointerDownOutside);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [trayOpen]);

  const triggerHeartToggle = () => {
    const now = Date.now();
    if (now - lastDoubleTriggerAtRef.current < 160) return;
    lastDoubleTriggerAtRef.current = now;
    onToggleReaction(DOUBLE_TAP_HEART_EMOJI);
    setHeartPulse(true);
    if (pulseTimerRef.current !== null) {
      clearTimeout(pulseTimerRef.current);
    }
    pulseTimerRef.current = setTimeout(() => {
      pulseTimerRef.current = null;
      setHeartPulse(false);
    }, 240);
  };

  const openReactionTray = () => {
    const rect = rootRef.current?.getBoundingClientRect?.();
    if (rect && rect.height > 0 && rect.top < 140) {
      setTrayPlacement('below');
    } else {
      setTrayPlacement('above');
    }
    setTrayOpen(true);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    cancelLongPress();
    pressOriginRef.current = { x: event.clientX, y: event.clientY };
    pressTimerRef.current = setTimeout(() => {
      pressTimerRef.current = null;
      lastTapAtRef.current = 0;
      openReactionTray();
    }, LONG_PRESS_DURATION_MS);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const origin = pressOriginRef.current;
    if (!origin) return;
    const dx = Math.abs(event.clientX - origin.x);
    const dy = Math.abs(event.clientY - origin.y);
    if (
      dx > LONG_PRESS_MOVE_THRESHOLD_PX ||
      dy > LONG_PRESS_MOVE_THRESHOLD_PX
    ) {
      cancelLongPress();
    }
  };

  const handlePointerUp = () => {
    const wasWaitingForLongPress = pressTimerRef.current !== null;
    cancelLongPress();
    if (!wasWaitingForLongPress) return;

    const now = Date.now();
    if (
      lastTapAtRef.current > 0 &&
      now - lastTapAtRef.current <= DOUBLE_TAP_WINDOW_MS
    ) {
      lastTapAtRef.current = 0;
      triggerHeartToggle();
    } else {
      lastTapAtRef.current = now;
    }
  };

  return (
    <div
      ref={rootRef}
      data-testid={`message-reaction-layer-${messageId}`}
      className={`relative flex w-fit max-w-[82%] sm:max-w-[75%] flex-col ${
        align === 'right' ? 'items-end' : 'items-start'
      }`}
    >
      {/* Floating Colorful Emoji Reaction Tray */}
      {trayOpen && (
        <div
          role="toolbar"
          aria-label="React to message"
          data-testid={`message-reaction-tray-${messageId}`}
          className={`absolute z-30 flex w-max items-center gap-1 rounded-full border border-zinc-800/85 bg-[#111113]/95 px-2.5 py-1.5 shadow-2xl backdrop-blur-xl ${
            trayPlacement === 'below' ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
          } ${align === 'right' ? 'right-0' : 'left-0'}`}
        >
          {MESSAGE_REACTION_EMOJIS.map((emoji) => {
            const active = reactions.some(
              (r) => r.emoji === emoji && r.reactedByMe
            );
            return (
              <button
                key={emoji}
                type="button"
                aria-label={`React with ${emoji}`}
                data-testid={`reaction-tray-emoji-${messageId}-${emoji}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleReaction(emoji);
                  setTrayOpen(false);
                }}
                className={`reaction-emoji flex h-8 w-8 items-center justify-center rounded-full text-lg transition-transform hover:scale-115 active:scale-95 cursor-pointer ${
                  active ? 'bg-white/18 ring-1 ring-white/35' : ''
                }`}
              >
                {emoji}
              </button>
            );
          })}
        </div>
      )}

      {/* Interactive Bubble Wrapper (Double-Tap Heart + Long-Press Tray) */}
      <div
        data-testid={`message-bubble-target-${messageId}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={cancelLongPress}
        onDoubleClick={() => {
          cancelLongPress();
          lastTapAtRef.current = 0;
          triggerHeartToggle();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          cancelLongPress();
          openReactionTray();
        }}
        className={`flex w-fit max-w-full flex-col ${
          align === 'right' ? 'items-end' : 'items-start'
        } transition-transform duration-150 select-none ${
          heartPulse ? 'scale-[1.04]' : 'scale-100'
        }`}
      >
        {children}
      </div>

      {/* Compact Reaction Pills Tucked at Bottom Edge */}
      {reactions.length > 0 && (
        <div
          data-testid={`message-reaction-pills-${messageId}`}
          className={`-mt-1.5 z-10 flex flex-wrap items-center gap-1 px-1.5 ${
            align === 'right' ? 'justify-end' : 'justify-start'
          }`}
        >
          {reactions.map((item) => (
            <button
              key={item.emoji}
              type="button"
              aria-label={formatReactionPillLabel(item)}
              data-testid={`message-reaction-pill-${messageId}-${item.emoji}`}
              onClick={() => onToggleReaction(item.emoji)}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold shadow-xs transition active:scale-95 cursor-pointer ${
                item.reactedByMe
                  ? 'border-[var(--text)]/35 bg-[var(--surface)] text-[var(--text)]'
                  : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)]'
              }`}
            >
              <span className="reaction-emoji">{item.emoji}</span>
              {item.count > 1 && <span>{` ${item.count}`}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
