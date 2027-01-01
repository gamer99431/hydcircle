export type CallType = 'voice' | 'video';

export type CallStatus =
  | 'ringing'
  | 'accepted'
  | 'declined'
  | 'missed'
  | 'ended'
  | 'failed';

export type CallPhase =
  | 'idle'
  | 'outgoing_ringing'
  | 'incoming_ringing'
  | 'connecting'
  | 'active'
  | 'ended';

export type CallDirection = 'outgoing' | 'incoming';

export type CallEndReason =
  | 'hangup'
  | 'remote_hangup'
  | 'declined'
  | 'canceled'
  | 'missed'
  | 'busy'
  | 'error'
  | null;

export interface CallPeer {
  id: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  avatarIcon?: string | null;
}

export interface CallSessionRecord {
  id: string;
  conversation_id: string;
  caller_id: string;
  callee_id: string;
  call_type: CallType;
  status: CallStatus;
  started_at: string;
  answered_at: string | null;
  ended_at: string | null;
  duration_seconds: number;
  created_at: string;
  updated_at: string;
}

export type CallSignalType =
  | 'ring'
  | 'offer'
  | 'answer'
  | 'ice-candidate'
  | 'accept'
  | 'decline'
  | 'busy'
  | 'hangup';

export interface CallSignalPayload {
  type: CallSignalType;
  callId: string;
  conversationId: string;
  callType: CallType;
  fromUserId: string;
  toUserId: string;
  sentAt: string;
  caller?: CallPeer;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  reason?: string;
}

export interface CallState {
  phase: CallPhase;
  status: CallStatus | null;
  callId: string | null;
  conversationId: string | null;
  callType: CallType | null;
  direction: CallDirection | null;
  peer: CallPeer | null;
  startedAtMs: number | null;
  answeredAtMs: number | null;
  connectedAtMs: number | null;
  endedAtMs: number | null;
  durationSeconds: number;
  endReason: CallEndReason;
  errorMessage: string | null;
  isMuted: boolean;
  isCameraOff: boolean;
  facingMode: 'user' | 'environment';
}

export function buildConversationId(userA: string, userB: string): string {
  const [first, second] = [userA.trim(), userB.trim()].sort((a, b) =>
    a.localeCompare(b)
  );
  return `dm:${first}:${second}`;
}
