'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  applyMessageUpdate,
  mergeMessages,
  removeMessageById,
  type MessagePatch,
} from './message-sync';
import { supabase } from './supabase';
import type { Message } from './types';

const FALLBACK_POLL_MS = 3000;
const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 10000;

interface UseMessageRealtimeSyncOptions {
  userId: string;
  enabled: boolean;
  pollingActive: boolean;
  setMessages: Dispatch<SetStateAction<Message[]>>;
}

/**
 * Keeps a user's DM inbox in sync:
 * - dedicated filtered Realtime listeners for sender/recipient INSERT/UPDATE/DELETE
 * - status handling with automatic clean resubscription on error/close
 * - immediate catch-up on PWA/desktop wake (visibilitychange/focus/online)
 * - 3s visibility-gated fallback polling while the messages view is active
 */
export function useMessageRealtimeSync({
  userId,
  enabled,
  pollingActive,
  setMessages,
}: UseMessageRealtimeSyncOptions) {
  const connectRef = useRef<(() => void) | null>(null);
  const channelCounterRef = useRef(0);
  const syncInFlightRef = useRef(false);
  const syncQueuedRef = useRef(false);

  const fetchAndMergeMessages = useCallback(async () => {
    if (!enabled || !userId) return;
    if (syncInFlightRef.current) {
      syncQueuedRef.current = true;
      return;
    }

    syncInFlightRef.current = true;
    try {
      do {
        syncQueuedRef.current = false;
        const { data, error } = await supabase
          .from('messages')
          .select('*')
          .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
          .order('created_at', { ascending: true });
        if (!error && data) {
          setMessages((prev) => mergeMessages(prev, data as Message[]));
        }
      } while (syncQueuedRef.current);
    } finally {
      syncInFlightRef.current = false;
    }
  }, [enabled, setMessages, userId]);

  // Dedicated filtered Realtime channel for this user's incoming and outgoing DMs.
  useEffect(() => {
    if (!enabled || !userId) {
      connectRef.current = null;
      return;
    }

    let disposed = false;
    let activeGeneration = 0;
    let activeChannel: RealtimeChannel | null = null;
    let reconnectTimer: number | null = null;
    let reconnectAttempt = 0;

    const recipientFilter = `recipient_id=eq.${userId}`;
    const senderFilter = `sender_id=eq.${userId}`;

    function clearReconnectTimer() {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    }

    function disconnectChannel() {
      activeGeneration += 1;
      const stale = activeChannel;
      activeChannel = null;
      if (stale) {
        void supabase.removeChannel(stale);
      }
    }

    function isRelevantRow(row: Partial<Message> | null | undefined) {
      if (!row) return false;
      if (row.sender_id && row.recipient_id) {
        return row.sender_id === userId || row.recipient_id === userId;
      }
      return true;
    }

    function scheduleReconnect() {
      if (disposed || reconnectTimer !== null) return;
      const delay = Math.min(
        RECONNECT_BASE_MS * 2 ** reconnectAttempt,
        RECONNECT_MAX_MS
      );
      reconnectAttempt += 1;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        connectChannel();
      }, delay);
    }

    function connectChannel() {
      if (disposed) return;
      clearReconnectTimer();
      disconnectChannel();
      const generation = activeGeneration;
      const channelName = `hydcircle-dm-sync-${userId}-${++channelCounterRef.current}`;

      const onUpsert = (payload: unknown) => {
        if (disposed || generation !== activeGeneration) return;
        const row = (payload as { new?: Partial<Message> }).new;
        if (!row?.id || !isRelevantRow(row)) return;
        setMessages((prev) =>
          applyMessageUpdate(prev, { ...row, id: row.id } as MessagePatch)
        );
      };

      const onDelete = (payload: unknown) => {
        if (disposed || generation !== activeGeneration) return;
        const oldRow = (payload as { old?: Partial<Message> }).old;
        if (!oldRow?.id || !isRelevantRow(oldRow)) return;
        setMessages((prev) => removeMessageById(prev, oldRow.id as string));
      };

      const channel = supabase.channel(channelName);

      for (const filter of [recipientFilter, senderFilter]) {
        channel
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'messages',
              filter,
            },
            onUpsert
          )
          .on(
            'postgres_changes',
            {
              event: 'UPDATE',
              schema: 'public',
              table: 'messages',
              filter,
            },
            onUpsert
          )
          .on(
            'postgres_changes',
            {
              event: 'DELETE',
              schema: 'public',
              table: 'messages',
              filter,
            },
            onDelete
          );
      }

      activeChannel = channel;
      channel.subscribe((status) => {
        if (disposed || generation !== activeGeneration) return;
        if (status === 'SUBSCRIBED') {
          reconnectAttempt = 0;
          void fetchAndMergeMessages();
          return;
        }
        if (
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          disconnectChannel();
          scheduleReconnect();
        }
      });
    }

    const triggerReconnect = () => {
      if (disposed) return;
      const channel = activeChannel;
      const channelJoined = channel?.state === 'joined';
      const socketConnected = supabase.realtime.isConnected();
      if (channel && channelJoined && socketConnected) return;
      reconnectAttempt = 0;
      clearReconnectTimer();
      connectChannel();
    };

    connectRef.current = triggerReconnect;

    connectChannel();
    void fetchAndMergeMessages();

    return () => {
      disposed = true;
      if (connectRef.current === triggerReconnect) {
        connectRef.current = null;
      }
      clearReconnectTimer();
      disconnectChannel();
    };
  }, [enabled, fetchAndMergeMessages, setMessages, userId]);

  // iOS PWA / mobile wake + desktop focus/network recovery.
  useEffect(() => {
    if (!enabled || !userId) return;

    const syncNow = () => {
      void fetchAndMergeMessages();
      connectRef.current?.();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void supabase.auth.getSession().catch(() => {});
        syncNow();
      }
    };

    const onFocus = () => {
      syncNow();
    };

    const onOnline = () => {
      syncNow();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
    };
  }, [enabled, fetchAndMergeMessages, userId]);

  // Lightweight fallback polling only while the messages view is open and visible.
  useEffect(() => {
    if (!enabled || !pollingActive) return;

    const poll = () => {
      if (document.visibilityState === 'hidden') return;
      void fetchAndMergeMessages();
    };

    poll();
    const timer = window.setInterval(poll, FALLBACK_POLL_MS);
    return () => window.clearInterval(timer);
  }, [enabled, fetchAndMergeMessages, pollingActive]);
}
