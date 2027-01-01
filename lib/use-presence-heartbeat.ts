'use client';

import { useEffect, useRef } from 'react';
import { PRESENCE_HEARTBEAT_INTERVAL_MS } from './presence';
import { supabase } from './supabase';
import type { PresenceStatus } from './types';

interface UsePresenceHeartbeatOptions {
  userId: string;
  manualOffline: boolean;
  enabled: boolean;
  onLocalPresenceSynced?: (patch: {
    presence: PresenceStatus;
    presence_state: PresenceStatus;
    last_seen_at: string;
  }) => void;
}

/**
 * Maintains accurate live presence:
 * - Visible & `manualOffline === false`: immediately marks `'online'` + `last_seen_at = now()` and heartbeats every 45s.
 * - Hidden / `pagehide` / `beforeunload` & `manualOffline === false`: marks `'away'` + `last_seen_at = now()` via keepalive fetch.
 * - `manualOffline === true`: keeps `'offline'` locked across sessions & devices.
 */
export function usePresenceHeartbeat({
  userId,
  manualOffline,
  enabled,
  onLocalPresenceSynced,
}: UsePresenceHeartbeatOptions): void {
  const tokenRef = useRef<string | null>(null);
  const callbackRef = useRef(onLocalPresenceSynced);

  useEffect(() => {
    callbackRef.current = onLocalPresenceSynced;
  }, [onLocalPresenceSynced]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (active) tokenRef.current = data.session?.access_token ?? null;
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      tokenRef.current = session?.access_token ?? null;
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !userId) return;

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    const sendKeepalivePatch = (nextState: PresenceStatus) => {
      const nowIso = new Date().toISOString();
      callbackRef.current?.({
        presence: nextState,
        presence_state: nextState,
        last_seen_at: nowIso,
      });

      const token = tokenRef.current;
      if (supabaseUrl && supabaseAnonKey && token && typeof fetch === 'function') {
        void fetch(
          `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`,
          {
            method: 'PATCH',
            keepalive: true,
            headers: {
              apikey: supabaseAnonKey,
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
              Prefer: 'return=minimal',
            },
            body: JSON.stringify({
              presence: nextState,
              presence_state: nextState,
              last_seen_at: nowIso,
            }),
          }
        ).catch(() => {
          // Ignore unload network cancellation
        });
        return;
      }

      void supabase
        .from('profiles')
        .update({
          presence: nextState,
          presence_state: nextState,
          last_seen_at: nowIso,
        })
        .eq('id', userId);
    };

    const pushRegularState = async (nextState: PresenceStatus) => {
      const nowIso = new Date().toISOString();
      callbackRef.current?.({
        presence: nextState,
        presence_state: nextState,
        last_seen_at: nowIso,
      });
      await supabase
        .from('profiles')
        .update({
          presence: nextState,
          presence_state: nextState,
          last_seen_at: nowIso,
        })
        .eq('id', userId);
    };

    if (manualOffline) {
      void pushRegularState('offline');
      return;
    }

    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      void pushRegularState('online');
    }

    const heartbeatTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void pushRegularState('online');
      }
    }, PRESENCE_HEARTBEAT_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void pushRegularState('online');
      } else {
        sendKeepalivePatch('away');
      }
    };

    const handlePageExit = () => {
      sendKeepalivePatch('away');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageExit);
    window.addEventListener('beforeunload', handlePageExit);

    return () => {
      window.clearInterval(heartbeatTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageExit);
      window.removeEventListener('beforeunload', handlePageExit);
    };
  }, [enabled, manualOffline, userId]);
}
