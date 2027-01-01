import type {
  CallEndReason,
  CallPeer,
  CallState,
  CallStatus,
  CallType,
} from './types';

export const RING_TIMEOUT_MS = 45_000;

export const INITIAL_CALL_STATE: CallState = {
  phase: 'idle',
  status: null,
  callId: null,
  conversationId: null,
  callType: null,
  direction: null,
  peer: null,
  startedAtMs: null,
  answeredAtMs: null,
  connectedAtMs: null,
  endedAtMs: null,
  durationSeconds: 0,
  endReason: null,
  errorMessage: null,
  isMuted: false,
  isCameraOff: false,
  facingMode: 'user',
};

export type CallAction =
  | {
      type: 'START_OUTGOING';
      callId: string;
      conversationId: string;
      callerId: string;
      peer: CallPeer;
      callType: CallType;
      nowMs?: number;
    }
  | {
      type: 'RECEIVE_INCOMING';
      callId: string;
      conversationId: string;
      currentUserId: string;
      peer: CallPeer;
      callType: CallType;
      nowMs?: number;
    }
  | { type: 'ACCEPT_CALL'; nowMs?: number }
  | { type: 'CONNECTED'; nowMs?: number }
  | { type: 'DECLINE_CALL'; nowMs?: number }
  | { type: 'CANCEL_CALL'; nowMs?: number }
  | { type: 'RING_TIMEOUT'; nowMs?: number }
  | { type: 'HANGUP'; nowMs?: number }
  | {
      type: 'REMOTE_HANGUP';
      status?: CallStatus;
      reason?: CallEndReason;
      nowMs?: number;
    }
  | { type: 'CALL_ERROR'; message: string; nowMs?: number }
  | { type: 'TOGGLE_MUTE' }
  | { type: 'SET_MUTED'; muted: boolean }
  | { type: 'TOGGLE_CAMERA' }
  | { type: 'SET_CAMERA_OFF'; cameraOff: boolean }
  | { type: 'SET_FACING_MODE'; facingMode: 'user' | 'environment' }
  | { type: 'DISMISS_ERROR' }
  | { type: 'RESET' };

export function computeDurationSeconds(
  connectedAtMs: number | null,
  endedAtMs: number
): number {
  if (connectedAtMs === null || !Number.isFinite(connectedAtMs)) return 0;
  if (!Number.isFinite(endedAtMs) || endedAtMs <= connectedAtMs) return 0;
  return Math.floor((endedAtMs - connectedAtMs) / 1000);
}

export function formatCallDuration(totalSeconds: number): string {
  const safe =
    Number.isFinite(totalSeconds) && totalSeconds > 0
      ? Math.floor(totalSeconds)
      : 0;
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function isCallBusy(state: CallState): boolean {
  return state.phase !== 'idle' && state.phase !== 'ended';
}

export function callReducer(state: CallState, action: CallAction): CallState {
  switch (action.type) {
    case 'START_OUTGOING': {
      if (isCallBusy(state)) {
        return state;
      }
      if (!action.peer.id || action.peer.id === action.callerId) {
        return {
          ...state,
          errorMessage: 'You cannot start a call with yourself.',
        };
      }
      const nowMs = action.nowMs ?? Date.now();
      return {
        phase: 'outgoing_ringing',
        status: 'ringing',
        callId: action.callId,
        conversationId: action.conversationId,
        callType: action.callType,
        direction: 'outgoing',
        peer: action.peer,
        startedAtMs: nowMs,
        answeredAtMs: null,
        connectedAtMs: null,
        endedAtMs: null,
        durationSeconds: 0,
        endReason: null,
        errorMessage: null,
        isMuted: false,
        isCameraOff: action.callType === 'voice',
        facingMode: 'user',
      };
    }

    case 'RECEIVE_INCOMING': {
      if (isCallBusy(state)) {
        return state;
      }
      if (!action.peer.id || action.peer.id === action.currentUserId) {
        return state;
      }
      const nowMs = action.nowMs ?? Date.now();
      return {
        phase: 'incoming_ringing',
        status: 'ringing',
        callId: action.callId,
        conversationId: action.conversationId,
        callType: action.callType,
        direction: 'incoming',
        peer: action.peer,
        startedAtMs: nowMs,
        answeredAtMs: null,
        connectedAtMs: null,
        endedAtMs: null,
        durationSeconds: 0,
        endReason: null,
        errorMessage: null,
        isMuted: false,
        isCameraOff: action.callType === 'voice',
        facingMode: 'user',
      };
    }

    case 'ACCEPT_CALL': {
      if (
        state.phase !== 'incoming_ringing' &&
        state.phase !== 'outgoing_ringing'
      ) {
        return state;
      }
      const nowMs = action.nowMs ?? Date.now();
      return {
        ...state,
        phase: 'connecting',
        status: 'accepted',
        answeredAtMs: state.answeredAtMs ?? nowMs,
        errorMessage: null,
      };
    }

    case 'CONNECTED': {
      if (
        state.phase !== 'connecting' &&
        state.phase !== 'outgoing_ringing' &&
        state.phase !== 'incoming_ringing'
      ) {
        return state;
      }
      const nowMs = action.nowMs ?? Date.now();
      return {
        ...state,
        phase: 'active',
        status: 'accepted',
        answeredAtMs: state.answeredAtMs ?? nowMs,
        connectedAtMs: state.connectedAtMs ?? nowMs,
        errorMessage: null,
      };
    }

    case 'DECLINE_CALL': {
      if (state.phase === 'idle' || state.phase === 'ended') {
        return state;
      }
      const nowMs = action.nowMs ?? Date.now();
      return {
        ...state,
        phase: 'ended',
        status: 'declined',
        endedAtMs: nowMs,
        durationSeconds: computeDurationSeconds(state.connectedAtMs, nowMs),
        endReason: 'declined',
      };
    }

    case 'CANCEL_CALL': {
      if (state.phase === 'idle' || state.phase === 'ended') {
        return state;
      }
      const nowMs = action.nowMs ?? Date.now();
      return {
        ...state,
        phase: 'ended',
        status: 'ended',
        endedAtMs: nowMs,
        durationSeconds: computeDurationSeconds(state.connectedAtMs, nowMs),
        endReason: 'canceled',
      };
    }

    case 'RING_TIMEOUT': {
      if (
        state.phase !== 'outgoing_ringing' &&
        state.phase !== 'incoming_ringing'
      ) {
        return state;
      }
      const nowMs = action.nowMs ?? Date.now();
      return {
        ...state,
        phase: 'ended',
        status: 'missed',
        endedAtMs: nowMs,
        durationSeconds: 0,
        endReason: 'missed',
      };
    }

    case 'HANGUP': {
      if (state.phase === 'idle' || state.phase === 'ended') {
        return state;
      }
      const nowMs = action.nowMs ?? Date.now();
      const endReason: CallEndReason =
        state.phase === 'outgoing_ringing' ? 'canceled' : 'hangup';
      return {
        ...state,
        phase: 'ended',
        status: 'ended',
        endedAtMs: nowMs,
        durationSeconds: computeDurationSeconds(state.connectedAtMs, nowMs),
        endReason,
      };
    }

    case 'REMOTE_HANGUP': {
      if (state.phase === 'idle' || state.phase === 'ended') {
        return state;
      }
      const nowMs = action.nowMs ?? Date.now();
      const reason = action.reason ?? 'remote_hangup';
      const status: CallStatus =
        action.status ?? (reason === 'declined' ? 'declined' : 'ended');
      return {
        ...state,
        phase: 'ended',
        status,
        endedAtMs: nowMs,
        durationSeconds: computeDurationSeconds(state.connectedAtMs, nowMs),
        endReason: reason,
      };
    }

    case 'CALL_ERROR': {
      const nowMs = action.nowMs ?? Date.now();
      return {
        ...state,
        phase: 'ended',
        status: 'failed',
        endedAtMs: nowMs,
        durationSeconds: computeDurationSeconds(state.connectedAtMs, nowMs),
        endReason: 'error',
        errorMessage: action.message,
      };
    }

    case 'TOGGLE_MUTE':
      return { ...state, isMuted: !state.isMuted };

    case 'SET_MUTED':
      return { ...state, isMuted: action.muted };

    case 'TOGGLE_CAMERA':
      return state.callType === 'video'
        ? { ...state, isCameraOff: !state.isCameraOff }
        : state;

    case 'SET_CAMERA_OFF':
      return { ...state, isCameraOff: action.cameraOff };

    case 'SET_FACING_MODE':
      return { ...state, facingMode: action.facingMode };

    case 'DISMISS_ERROR':
      return { ...state, errorMessage: null };

    case 'RESET':
      return INITIAL_CALL_STATE;

    default:
      return state;
  }
}
