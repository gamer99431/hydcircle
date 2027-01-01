import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase as defaultSupabase } from '@/lib/supabase';
import type {
  CallSessionRecord,
  CallSignalPayload,
  CallStatus,
  CallType,
} from './types';

export const CALL_BROADCAST_EVENT = 'call-signal';

export function getUserCallChannelName(userId: string): string {
  return `citycircle:calls:user:${userId}`;
}

export function getSessionCallChannelName(callId: string): string {
  return `citycircle:calls:session:${callId}`;
}

export type CallSupabaseClientLike = Pick<
  SupabaseClient,
  'from' | 'channel' | 'removeChannel'
>;

export interface CreateCallSessionOptions {
  callId?: string;
  conversationId: string;
  callerId: string;
  calleeId: string;
  callType: CallType;
  supabaseClient?: CallSupabaseClientLike;
  isLocalPreview?: boolean;
}

export interface UpdateCallSessionOptions {
  callId: string;
  status: CallStatus;
  answeredAt?: string | null;
  endedAt?: string | null;
  durationSeconds?: number;
  supabaseClient?: CallSupabaseClientLike;
  isLocalPreview?: boolean;
}

export interface SessionChannelHandle {
  send: (payload: CallSignalPayload) => Promise<void>;
  close: () => void;
}

function buildFallbackSession(
  input: CreateCallSessionOptions
): CallSessionRecord {
  const nowIso = new Date().toISOString();
  return {
    id: input.callId ?? crypto.randomUUID(),
    conversation_id: input.conversationId,
    caller_id: input.callerId,
    callee_id: input.calleeId,
    call_type: input.callType,
    status: 'ringing',
    started_at: nowIso,
    answered_at: null,
    ended_at: null,
    duration_seconds: 0,
    created_at: nowIso,
    updated_at: nowIso,
  };
}

export async function createCallSession(
  options: CreateCallSessionOptions
): Promise<CallSessionRecord> {
  const {
    callId,
    conversationId,
    callerId,
    calleeId,
    callType,
    supabaseClient = defaultSupabase,
    isLocalPreview = false,
  } = options;

  const fallback = buildFallbackSession(options);
  if (isLocalPreview || !callerId || !calleeId || callerId === calleeId) {
    return fallback;
  }

  try {
    const insertPayload: Record<string, unknown> = {
      conversation_id: conversationId,
      caller_id: callerId,
      callee_id: calleeId,
      call_type: callType,
      status: 'ringing',
    };
    if (callId) {
      insertPayload.id = callId;
    }

    const { data, error } = await supabaseClient
      .from('chat_call_sessions')
      .insert(insertPayload)
      .select('*')
      .single();

    if (error || !data) {
      return fallback;
    }
    return data as CallSessionRecord;
  } catch {
    return fallback;
  }
}

export async function updateCallSessionStatus(
  options: UpdateCallSessionOptions
): Promise<boolean> {
  const {
    callId,
    status,
    answeredAt,
    endedAt,
    durationSeconds,
    supabaseClient = defaultSupabase,
    isLocalPreview = false,
  } = options;

  if (isLocalPreview || !callId) return false;

  const patch: Record<string, unknown> = {
    status,
    updated_at: new Date().toISOString(),
  };
  if (answeredAt !== undefined) patch.answered_at = answeredAt;
  if (endedAt !== undefined) patch.ended_at = endedAt;
  if (durationSeconds !== undefined) {
    patch.duration_seconds = Math.max(0, Math.floor(durationSeconds));
  }

  try {
    const { error } = await supabaseClient
      .from('chat_call_sessions')
      .update(patch)
      .eq('id', callId);
    return !error;
  } catch {
    return false;
  }
}

export function subscribeToIncomingCalls(options: {
  userId: string;
  onSignal: (payload: CallSignalPayload) => void;
  supabaseClient?: CallSupabaseClientLike;
  isLocalPreview?: boolean;
}): () => void {
  const {
    userId,
    onSignal,
    supabaseClient = defaultSupabase,
    isLocalPreview = false,
  } = options;

  if (
    isLocalPreview ||
    !userId ||
    typeof supabaseClient.channel !== 'function'
  ) {
    return () => {};
  }

  const channel = supabaseClient.channel(getUserCallChannelName(userId), {
    config: { broadcast: { self: false } },
  });

  channel
    .on(
      'broadcast',
      { event: CALL_BROADCAST_EVENT },
      (message: { payload?: unknown }) => {
        const data = message?.payload as CallSignalPayload | undefined;
        if (!data || typeof data !== 'object' || !data.callId || !data.type) {
          return;
        }
        onSignal(data);
      }
    )
    .subscribe();

  return () => {
    try {
      void supabaseClient.removeChannel(channel);
    } catch {
      // Ignore cleanup errors on already removed channels.
    }
  };
}

export async function sendUserCallSignal(options: {
  targetUserId: string;
  payload: CallSignalPayload;
  supabaseClient?: CallSupabaseClientLike;
  isLocalPreview?: boolean;
}): Promise<boolean> {
  const {
    targetUserId,
    payload,
    supabaseClient = defaultSupabase,
    isLocalPreview = false,
  } = options;

  if (
    isLocalPreview ||
    !targetUserId ||
    typeof supabaseClient.channel !== 'function'
  ) {
    return false;
  }

  const channel = supabaseClient.channel(getUserCallChannelName(targetUserId), {
    config: { broadcast: { ack: false, self: false } },
  });

  try {
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(resolve, 1500);
      channel.subscribe((status: string) => {
        if (
          status === 'SUBSCRIBED' ||
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          clearTimeout(timeout);
          resolve();
        }
      });
    });

    await channel.send({
      type: 'broadcast',
      event: CALL_BROADCAST_EVENT,
      payload,
    });
    return true;
  } catch {
    return false;
  } finally {
    try {
      void supabaseClient.removeChannel(channel);
    } catch {
      // Ignore cleanup errors.
    }
  }
}

export function openCallSessionChannel(options: {
  callId: string;
  onSignal: (payload: CallSignalPayload) => void;
  supabaseClient?: CallSupabaseClientLike;
  isLocalPreview?: boolean;
}): SessionChannelHandle {
  const {
    callId,
    onSignal,
    supabaseClient = defaultSupabase,
    isLocalPreview = false,
  } = options;

  if (
    isLocalPreview ||
    !callId ||
    typeof supabaseClient.channel !== 'function'
  ) {
    return {
      send: async () => {},
      close: () => {},
    };
  }

  let closed = false;
  const channel = supabaseClient.channel(getSessionCallChannelName(callId), {
    config: { broadcast: { self: false } },
  });

  const subscribedPromise = new Promise<void>((resolve) => {
    const timeout = setTimeout(resolve, 1500);
    channel
      .on(
        'broadcast',
        { event: CALL_BROADCAST_EVENT },
        (message: { payload?: unknown }) => {
          if (closed) return;
          const data = message?.payload as CallSignalPayload | undefined;
          if (!data || typeof data !== 'object' || !data.callId || !data.type) {
            return;
          }
          onSignal(data);
        }
      )
      .subscribe((status: string) => {
        if (
          status === 'SUBSCRIBED' ||
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          clearTimeout(timeout);
          resolve();
        }
      });
  });

  return {
    send: async (payload: CallSignalPayload) => {
      if (closed) return;
      try {
        await subscribedPromise;
        if (closed) return;
        await channel.send({
          type: 'broadcast',
          event: CALL_BROADCAST_EVENT,
          payload,
        });
      } catch {
        // Ignore transient broadcast send failures cleanly.
      }
    },
    close: () => {
      if (closed) return;
      closed = true;
      try {
        void supabaseClient.removeChannel(channel);
      } catch {
        // Ignore cleanup errors.
      }
    },
  };
}
