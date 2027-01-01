'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAppBackLayer } from '@/lib/use-app-history';
import {
  INITIAL_CALL_STATE,
  RING_TIMEOUT_MS,
  callReducer,
  computeDurationSeconds,
  isCallBusy,
} from './callStateMachine';
import {
  createCallSession,
  openCallSessionChannel,
  sendUserCallSignal,
  subscribeToIncomingCalls,
  updateCallSessionStatus,
  type CallSupabaseClientLike,
  type SessionChannelHandle,
} from './callSignalingService';
import type {
  CallPeer,
  CallSignalPayload,
  CallState,
  CallStatus,
  CallType,
} from './types';
import {
  WebRTCPeerController,
  mapMediaErrorToMessage,
  type WebRTCPeerControllerOptions,
} from './webrtcPeer';

export interface ChatCallsContextValue {
  callState: CallState;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  elapsedSeconds: number;
  startCall: (
    peer: CallPeer,
    conversationId: string,
    callType: CallType
  ) => Promise<void>;
  acceptCall: () => Promise<void>;
  declineCall: () => Promise<void>;
  endCall: () => Promise<void>;
  toggleMute: () => void;
  toggleCamera: () => void;
  flipCamera: () => Promise<void>;
  dismissError: () => void;
  dismissEnded: () => void;
}

const ChatCallsContext = createContext<ChatCallsContextValue | null>(null);

export function useOptionalChatCalls(): ChatCallsContextValue | null {
  return useContext(ChatCallsContext);
}

export function useChatCalls(): ChatCallsContextValue {
  const ctx = useContext(ChatCallsContext);
  if (!ctx) {
    throw new Error('useChatCalls must be used within a ChatCallsProvider');
  }
  return ctx;
}

export interface ChatCallsProviderProps {
  currentUser: CallPeer | null;
  children: ReactNode;
  isLocalPreview?: boolean;
  supabaseClient?: CallSupabaseClientLike;
  peerControllerFactory?: (
    options: WebRTCPeerControllerOptions
  ) => WebRTCPeerController;
  ringTimeoutMs?: number;
  onNotify?: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function ChatCallsProvider({
  currentUser,
  children,
  isLocalPreview = false,
  supabaseClient,
  peerControllerFactory,
  ringTimeoutMs = RING_TIMEOUT_MS,
  onNotify,
}: ChatCallsProviderProps) {
  const [callState, dispatch] = useReducer(callReducer, INITIAL_CALL_STATE);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const stateRef = useRef<CallState>(callState);
  const currentUserRef = useRef<CallPeer | null>(currentUser);
  const peerRef = useRef<WebRTCPeerController | null>(null);
  const sessionChannelRef = useRef<SessionChannelHandle | null>(null);
  const ringTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    stateRef.current = callState;
  }, [callState]);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  const clearRingTimer = useCallback(() => {
    if (ringTimerRef.current !== null) {
      clearTimeout(ringTimerRef.current);
      ringTimerRef.current = null;
    }
  }, []);

  const clearEndResetTimer = useCallback(() => {
    if (endResetTimerRef.current !== null) {
      clearTimeout(endResetTimerRef.current);
      endResetTimerRef.current = null;
    }
  }, []);

  const teardownResources = useCallback(() => {
    clearRingTimer();
    if (sessionChannelRef.current) {
      sessionChannelRef.current.close();
      sessionChannelRef.current = null;
    }
    if (peerRef.current) {
      peerRef.current.cleanup();
      peerRef.current = null;
    }
    setLocalStream(null);
    setRemoteStream(null);
  }, [clearRingTimer]);

  const persistStatus = useCallback(
    (
      callId: string | null,
      status: CallStatus,
      extra: {
        answeredAt?: string | null;
        endedAt?: string | null;
        durationSeconds?: number;
      } = {}
    ) => {
      if (!callId) return;
      void updateCallSessionStatus({
        callId,
        status,
        answeredAt: extra.answeredAt,
        endedAt: extra.endedAt,
        durationSeconds: extra.durationSeconds,
        supabaseClient,
        isLocalPreview,
      });
    },
    [isLocalPreview, supabaseClient]
  );

  const scheduleEndedReset = useCallback(() => {
    clearEndResetTimer();
    endResetTimerRef.current = setTimeout(() => {
      endResetTimerRef.current = null;
      if (stateRef.current.phase === 'ended' && !stateRef.current.errorMessage) {
        dispatch({ type: 'RESET' });
        setElapsedSeconds(0);
      }
    }, 1800);
  }, [clearEndResetTimer]);

  const buildSignalBase = useCallback(
    (
      type: CallSignalPayload['type'],
      overrides?: Partial<CallSignalPayload>
    ): CallSignalPayload | null => {
      const me = currentUserRef.current;
      const st = stateRef.current;
      const callId = overrides?.callId ?? st.callId;
      const conversationId = overrides?.conversationId ?? st.conversationId;
      const callType = overrides?.callType ?? st.callType;
      const toUserId = overrides?.toUserId ?? st.peer?.id;
      if (!me?.id || !callId || !conversationId || !callType || !toUserId) {
        return null;
      }
      return {
        type,
        callId,
        conversationId,
        callType,
        fromUserId: me.id,
        toUserId,
        sentAt: new Date().toISOString(),
        ...overrides,
      };
    },
    []
  );

  const sendSignalToActiveSession = useCallback(
    async (payload: CallSignalPayload) => {
      const channel = sessionChannelRef.current;
      if (channel) {
        await channel.send(payload);
      }
    },
    []
  );

  const createPeerController = useCallback(
    (callId: string, conversationId: string, callType: CallType, toUserId: string) => {
      const factory =
        peerControllerFactory ??
        ((opts: WebRTCPeerControllerOptions) => new WebRTCPeerController(opts));

      const controller = factory({
        onIceCandidate: (candidate) => {
          const me = currentUserRef.current;
          if (!me?.id) return;
          const payload: CallSignalPayload = {
            type: 'ice-candidate',
            callId,
            conversationId,
            callType,
            fromUserId: me.id,
            toUserId,
            sentAt: new Date().toISOString(),
            candidate,
          };
          void sendSignalToActiveSession(payload);
        },
        onLocalStream: (stream) => setLocalStream(stream),
        onRemoteStream: (stream) => setRemoteStream(stream),
        onConnectionStateChange: (connState) => {
          const current = stateRef.current;
          if (current.callId !== callId) return;
          if (connState === 'connected') {
            clearRingTimer();
            const nowMs = Date.now();
            dispatch({ type: 'CONNECTED', nowMs });
            persistStatus(callId, 'accepted', {
              answeredAt: new Date(current.answeredAtMs ?? nowMs).toISOString(),
            });
          } else if (connState === 'failed') {
            const nowMs = Date.now();
            const durationSeconds = computeDurationSeconds(
              current.connectedAtMs,
              nowMs
            );
            teardownResources();
            dispatch({
              type: 'CALL_ERROR',
              message: 'Call connection failed. Please try again.',
              nowMs,
            });
            persistStatus(callId, 'failed', {
              endedAt: new Date(nowMs).toISOString(),
              durationSeconds,
            });
          } else if (connState === 'disconnected') {
            const nowMs = Date.now();
            const durationSeconds = computeDurationSeconds(
              current.connectedAtMs,
              nowMs
            );
            teardownResources();
            dispatch({
              type: 'REMOTE_HANGUP',
              status: 'ended',
              reason: 'remote_hangup',
              nowMs,
            });
            persistStatus(callId, 'ended', {
              endedAt: new Date(nowMs).toISOString(),
              durationSeconds,
            });
            scheduleEndedReset();
          }
        },
        onError: (message) => {
          if (stateRef.current.callId !== callId) return;
          onNotify?.(message, 'error');
        },
      });

      peerRef.current = controller;
      return controller;
    },
    [
      clearRingTimer,
      onNotify,
      peerControllerFactory,
      persistStatus,
      scheduleEndedReset,
      sendSignalToActiveSession,
      teardownResources,
    ]
  );

  const handleSessionSignal = useCallback(
    async (signal: CallSignalPayload) => {
      const me = currentUserRef.current;
      const st = stateRef.current;
      if (!me?.id || signal.fromUserId === me.id) return;
      if (!st.callId || signal.callId !== st.callId) return;

      switch (signal.type) {
        case 'accept': {
          if (st.phase !== 'outgoing_ringing') return;
          clearRingTimer();
          const nowMs = Date.now();
          dispatch({ type: 'ACCEPT_CALL', nowMs });
          persistStatus(st.callId, 'accepted', {
            answeredAt: new Date(nowMs).toISOString(),
          });

          try {
            const peer =
              peerRef.current ??
              createPeerController(
                st.callId,
                st.conversationId ?? '',
                st.callType ?? 'voice',
                signal.fromUserId
              );
            if (!peer.getLocalStream()) {
              await peer.startLocalMedia(
                st.callType ?? 'voice',
                stateRef.current.facingMode
              );
            }
            const offer = await peer.createOffer();
            const offerPayload = buildSignalBase('offer', {
              sdp: offer,
              toUserId: signal.fromUserId,
            });
            if (offerPayload) {
              await sendSignalToActiveSession(offerPayload);
            }
          } catch (err) {
            const message =
              err instanceof Error && err.message
                ? err.message
                : mapMediaErrorToMessage(err, st.callType ?? 'voice');
            teardownResources();
            const endMs = Date.now();
            dispatch({ type: 'CALL_ERROR', message, nowMs: endMs });
            persistStatus(st.callId, 'failed', {
              endedAt: new Date(endMs).toISOString(),
              durationSeconds: 0,
            });
          }
          break;
        }

        case 'offer': {
          if (!signal.sdp) return;
          try {
            const peer =
              peerRef.current ??
              createPeerController(
                st.callId,
                st.conversationId ?? '',
                st.callType ?? 'voice',
                signal.fromUserId
              );
            if (!peer.getLocalStream()) {
              await peer.startLocalMedia(
                st.callType ?? 'voice',
                stateRef.current.facingMode
              );
            }
            await peer.setRemoteDescription(signal.sdp);
            const answer = await peer.createAnswer();
            const answerPayload = buildSignalBase('answer', {
              sdp: answer,
              toUserId: signal.fromUserId,
            });
            if (answerPayload) {
              await sendSignalToActiveSession(answerPayload);
            }
          } catch (err) {
            const message =
              err instanceof Error && err.message
                ? err.message
                : mapMediaErrorToMessage(err, st.callType ?? 'voice');
            teardownResources();
            const endMs = Date.now();
            dispatch({ type: 'CALL_ERROR', message, nowMs: endMs });
            persistStatus(st.callId, 'failed', {
              endedAt: new Date(endMs).toISOString(),
              durationSeconds: 0,
            });
          }
          break;
        }

        case 'answer': {
          if (!signal.sdp || !peerRef.current) return;
          try {
            await peerRef.current.setRemoteDescription(signal.sdp);
          } catch {
            // Leave connection state machine to handle fatal failure.
          }
          break;
        }

        case 'ice-candidate': {
          if (!signal.candidate) return;
          const peer =
            peerRef.current ??
            createPeerController(
              st.callId,
              st.conversationId ?? '',
              st.callType ?? 'voice',
              signal.fromUserId
            );
          await peer.addIceCandidate(signal.candidate);
          break;
        }

        case 'decline': {
          const endMs = Date.now();
          teardownResources();
          dispatch({
            type: 'REMOTE_HANGUP',
            status: 'declined',
            reason: 'declined',
            nowMs: endMs,
          });
          persistStatus(st.callId, 'declined', {
            endedAt: new Date(endMs).toISOString(),
            durationSeconds: 0,
          });
          scheduleEndedReset();
          break;
        }

        case 'busy': {
          const endMs = Date.now();
          teardownResources();
          dispatch({
            type: 'REMOTE_HANGUP',
            status: 'declined',
            reason: 'busy',
            nowMs: endMs,
          });
          persistStatus(st.callId, 'declined', {
            endedAt: new Date(endMs).toISOString(),
            durationSeconds: 0,
          });
          scheduleEndedReset();
          break;
        }

        case 'hangup': {
          const endMs = Date.now();
          const durationSeconds = computeDurationSeconds(
            st.connectedAtMs,
            endMs
          );
          teardownResources();
          dispatch({
            type: 'REMOTE_HANGUP',
            status: 'ended',
            reason: 'remote_hangup',
            nowMs: endMs,
          });
          persistStatus(st.callId, 'ended', {
            endedAt: new Date(endMs).toISOString(),
            durationSeconds,
          });
          scheduleEndedReset();
          break;
        }

        default:
          break;
      }
    },
    [
      buildSignalBase,
      clearRingTimer,
      createPeerController,
      persistStatus,
      scheduleEndedReset,
      sendSignalToActiveSession,
      teardownResources,
    ]
  );

  const armRingTimeout = useCallback(
    (callId: string) => {
      clearRingTimer();
      ringTimerRef.current = setTimeout(() => {
        ringTimerRef.current = null;
        const st = stateRef.current;
        if (
          st.callId !== callId ||
          (st.phase !== 'outgoing_ringing' && st.phase !== 'incoming_ringing')
        ) {
          return;
        }
        const nowMs = Date.now();
        const hangupPayload = buildSignalBase('hangup', {
          callId,
          reason: 'missed',
        });
        if (hangupPayload) {
          void sendSignalToActiveSession(hangupPayload);
          if (st.peer?.id) {
            void sendUserCallSignal({
              targetUserId: st.peer.id,
              payload: hangupPayload,
              supabaseClient,
              isLocalPreview,
            });
          }
        }
        teardownResources();
        dispatch({ type: 'RING_TIMEOUT', nowMs });
        persistStatus(callId, 'missed', {
          endedAt: new Date(nowMs).toISOString(),
          durationSeconds: 0,
        });
        scheduleEndedReset();
      }, ringTimeoutMs);
    },
    [
      buildSignalBase,
      clearRingTimer,
      isLocalPreview,
      persistStatus,
      ringTimeoutMs,
      scheduleEndedReset,
      sendSignalToActiveSession,
      supabaseClient,
      teardownResources,
    ]
  );

  const handleIncomingUserSignal = useCallback(
    (signal: CallSignalPayload) => {
      const me = currentUserRef.current;
      if (!me?.id || signal.fromUserId === me.id) return;

      if (signal.type === 'ring') {
        const st = stateRef.current;
        if (isCallBusy(st)) {
          void sendUserCallSignal({
            targetUserId: signal.fromUserId,
            payload: {
              type: 'busy',
              callId: signal.callId,
              conversationId: signal.conversationId,
              callType: signal.callType,
              fromUserId: me.id,
              toUserId: signal.fromUserId,
              sentAt: new Date().toISOString(),
              reason: 'busy',
            },
            supabaseClient,
            isLocalPreview,
          });
          return;
        }

        clearEndResetTimer();
        const callerPeer: CallPeer = signal.caller ?? {
          id: signal.fromUserId,
          username: 'member',
        };
        dispatch({
          type: 'RECEIVE_INCOMING',
          callId: signal.callId,
          conversationId: signal.conversationId,
          currentUserId: me.id,
          peer: callerPeer,
          callType: signal.callType,
          nowMs: Date.now(),
        });
        setElapsedSeconds(0);

        sessionChannelRef.current?.close();
        sessionChannelRef.current = openCallSessionChannel({
          callId: signal.callId,
          onSignal: (payload) => void handleSessionSignal(payload),
          supabaseClient,
          isLocalPreview,
        });
        armRingTimeout(signal.callId);
        return;
      }

      if (stateRef.current.callId === signal.callId) {
        void handleSessionSignal(signal);
      }
    },
    [
      armRingTimeout,
      clearEndResetTimer,
      handleSessionSignal,
      isLocalPreview,
      supabaseClient,
    ]
  );

  // Subscribe globally to incoming calls for the signed-in user.
  useEffect(() => {
    if (!currentUser?.id || isLocalPreview) return;
    return subscribeToIncomingCalls({
      userId: currentUser.id,
      onSignal: handleIncomingUserSignal,
      supabaseClient,
      isLocalPreview,
    });
  }, [currentUser?.id, handleIncomingUserSignal, isLocalPreview, supabaseClient]);

  // Live duration tick while call is active.
  useEffect(() => {
    if (callState.phase !== 'active' || callState.connectedAtMs === null) {
      return;
    }
    const anchor = callState.connectedAtMs;
    const tick = () => {
      setElapsedSeconds(computeDurationSeconds(anchor, Date.now()));
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [callState.connectedAtMs, callState.phase]);

  // Guarantee complete hardware cleanup if provider unmounts mid-call.
  useEffect(() => {
    return () => {
      clearEndResetTimer();
      teardownResources();
    };
  }, [clearEndResetTimer, teardownResources]);

  const startCall = useCallback(
    async (peer: CallPeer, conversationId: string, callType: CallType) => {
      const me = currentUserRef.current;
      if (!me?.id) return;
      if (isCallBusy(stateRef.current)) return;

      clearEndResetTimer();
      const generatedId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `call-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      if (peer.id === me.id) {
        dispatch({
          type: 'START_OUTGOING',
          callId: generatedId,
          conversationId,
          callerId: me.id,
          peer,
          callType,
        });
        return;
      }

      const nowMs = Date.now();
      dispatch({
        type: 'START_OUTGOING',
        callId: generatedId,
        conversationId,
        callerId: me.id,
        peer,
        callType,
        nowMs,
      });
      setElapsedSeconds(0);

      const session = await createCallSession({
        callId: generatedId,
        conversationId,
        callerId: me.id,
        calleeId: peer.id,
        callType,
        supabaseClient,
        isLocalPreview,
      });

      // Acquire local media early so permission errors show inline immediately.
      const peerController = createPeerController(
        session.id,
        conversationId,
        callType,
        peer.id
      );

      try {
        await peerController.startLocalMedia(callType, 'user');
      } catch (err) {
        const message =
          err instanceof Error && err.message
            ? err.message
            : mapMediaErrorToMessage(err, callType);
        teardownResources();
        const endMs = Date.now();
        dispatch({ type: 'CALL_ERROR', message, nowMs: endMs });
        persistStatus(session.id, 'failed', {
          endedAt: new Date(endMs).toISOString(),
          durationSeconds: 0,
        });
        return;
      }

      if (stateRef.current.callId !== generatedId) {
        peerController.cleanup();
        return;
      }

      sessionChannelRef.current?.close();
      sessionChannelRef.current = openCallSessionChannel({
        callId: session.id,
        onSignal: (payload) => void handleSessionSignal(payload),
        supabaseClient,
        isLocalPreview,
      });

      const ringPayload: CallSignalPayload = {
        type: 'ring',
        callId: session.id,
        conversationId,
        callType,
        fromUserId: me.id,
        toUserId: peer.id,
        sentAt: new Date().toISOString(),
        caller: me,
      };
      void sendUserCallSignal({
        targetUserId: peer.id,
        payload: ringPayload,
        supabaseClient,
        isLocalPreview,
      });

      armRingTimeout(session.id);
    },
    [
      armRingTimeout,
      clearEndResetTimer,
      createPeerController,
      handleSessionSignal,
      isLocalPreview,
      persistStatus,
      supabaseClient,
      teardownResources,
    ]
  );

  const acceptCall = useCallback(async () => {
    const st = stateRef.current;
    if (
      st.phase !== 'incoming_ringing' ||
      !st.callId ||
      !st.peer?.id ||
      !st.callType
    ) {
      return;
    }

    clearRingTimer();
    const nowMs = Date.now();
    dispatch({ type: 'ACCEPT_CALL', nowMs });

    const peerController =
      peerRef.current ??
      createPeerController(
        st.callId,
        st.conversationId ?? '',
        st.callType,
        st.peer.id
      );

    try {
      peerController.ensurePeerConnection();
      await peerController.startLocalMedia(st.callType, stateRef.current.facingMode);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : mapMediaErrorToMessage(err, st.callType);
      const failPayload = buildSignalBase('decline', { reason: 'error' });
      if (failPayload) {
        void sendSignalToActiveSession(failPayload);
      }
      teardownResources();
      const endMs = Date.now();
      dispatch({ type: 'CALL_ERROR', message, nowMs: endMs });
      persistStatus(st.callId, 'failed', {
        endedAt: new Date(endMs).toISOString(),
        durationSeconds: 0,
      });
      return;
    }

    persistStatus(st.callId, 'accepted', {
      answeredAt: new Date(nowMs).toISOString(),
    });

    const acceptPayload = buildSignalBase('accept');
    if (acceptPayload) {
      await sendSignalToActiveSession(acceptPayload);
    }
  }, [
    buildSignalBase,
    clearRingTimer,
    createPeerController,
    persistStatus,
    sendSignalToActiveSession,
    teardownResources,
  ]);

  const declineCall = useCallback(async () => {
    const st = stateRef.current;
    if (st.phase !== 'incoming_ringing' || !st.callId) return;

    const nowMs = Date.now();
    const declinePayload = buildSignalBase('decline', { reason: 'declined' });
    if (declinePayload) {
      void sendSignalToActiveSession(declinePayload);
      if (st.peer?.id) {
        void sendUserCallSignal({
          targetUserId: st.peer.id,
          payload: declinePayload,
          supabaseClient,
          isLocalPreview,
        });
      }
    }

    teardownResources();
    dispatch({ type: 'DECLINE_CALL', nowMs });
    persistStatus(st.callId, 'declined', {
      endedAt: new Date(nowMs).toISOString(),
      durationSeconds: 0,
    });
    scheduleEndedReset();
  }, [
    buildSignalBase,
    isLocalPreview,
    persistStatus,
    scheduleEndedReset,
    sendSignalToActiveSession,
    supabaseClient,
    teardownResources,
  ]);

  const endCall = useCallback(async () => {
    const st = stateRef.current;
    if (st.phase === 'idle') return;
    if (st.phase === 'ended') {
      clearEndResetTimer();
      dispatch({ type: 'RESET' });
      setElapsedSeconds(0);
      return;
    }

    const nowMs = Date.now();
    const durationSeconds = computeDurationSeconds(st.connectedAtMs, nowMs);
    const hangupPayload = buildSignalBase('hangup', { reason: 'hangup' });
    if (hangupPayload) {
      void sendSignalToActiveSession(hangupPayload);
      if (st.peer?.id && st.phase === 'outgoing_ringing') {
        void sendUserCallSignal({
          targetUserId: st.peer.id,
          payload: hangupPayload,
          supabaseClient,
          isLocalPreview,
        });
      }
    }

    teardownResources();
    dispatch({ type: 'HANGUP', nowMs });
    persistStatus(st.callId, 'ended', {
      endedAt: new Date(nowMs).toISOString(),
      durationSeconds,
    });
    scheduleEndedReset();
  }, [
    buildSignalBase,
    clearEndResetTimer,
    isLocalPreview,
    persistStatus,
    scheduleEndedReset,
    sendSignalToActiveSession,
    supabaseClient,
    teardownResources,
  ]);

  const toggleMute = useCallback(() => {
    const nextMuted = peerRef.current
      ? peerRef.current.toggleMute()
      : !stateRef.current.isMuted;
    dispatch({ type: 'SET_MUTED', muted: nextMuted });
  }, []);

  const toggleCamera = useCallback(() => {
    if (stateRef.current.callType !== 'video') return;
    const nextOff = peerRef.current
      ? peerRef.current.toggleCamera()
      : !stateRef.current.isCameraOff;
    dispatch({ type: 'SET_CAMERA_OFF', cameraOff: nextOff });
  }, []);

  const flipCamera = useCallback(async () => {
    if (stateRef.current.callType !== 'video' || !peerRef.current) return;
    const result = await peerRef.current.flipCamera();
    dispatch({ type: 'SET_FACING_MODE', facingMode: result.facingMode });
  }, []);

  const dismissError = useCallback(() => {
    dispatch({ type: 'DISMISS_ERROR' });
    if (stateRef.current.phase === 'ended') {
      clearEndResetTimer();
      dispatch({ type: 'RESET' });
      setElapsedSeconds(0);
    }
  }, [clearEndResetTimer]);

  const dismissEnded = useCallback(() => {
    clearEndResetTimer();
    dispatch({ type: 'RESET' });
    setElapsedSeconds(0);
  }, [clearEndResetTimer]);

  const overlayActive =
    callState.phase === 'outgoing_ringing' ||
    callState.phase === 'connecting' ||
    callState.phase === 'active' ||
    callState.phase === 'ended' ||
    Boolean(callState.errorMessage);

  useAppBackLayer({
    kind: 'chat-call',
    active: overlayActive || callState.phase === 'incoming_ringing',
    onClose: () => {
      if (stateRef.current.phase === 'incoming_ringing') {
        void declineCall();
      } else {
        void endCall();
      }
    },
  });

  useEffect(() => {
    if (!overlayActive && callState.phase !== 'incoming_ringing') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (stateRef.current.phase === 'incoming_ringing') {
        void declineCall();
      } else {
        void endCall();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [callState.phase, declineCall, endCall, overlayActive]);

  const value = useMemo<ChatCallsContextValue>(
    () => ({
      callState,
      localStream,
      remoteStream,
      elapsedSeconds,
      startCall,
      acceptCall,
      declineCall,
      endCall,
      toggleMute,
      toggleCamera,
      flipCamera,
      dismissError,
      dismissEnded,
    }),
    [
      acceptCall,
      callState,
      declineCall,
      dismissEnded,
      dismissError,
      elapsedSeconds,
      endCall,
      flipCamera,
      localStream,
      remoteStream,
      startCall,
      toggleCamera,
      toggleMute,
    ]
  );

  return (
    <ChatCallsContext.Provider value={value}>
      {children}
    </ChatCallsContext.Provider>
  );
}
