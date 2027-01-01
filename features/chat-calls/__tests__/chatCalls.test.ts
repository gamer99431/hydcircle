// @ts-expect-error bun:test is provided by the Bun test runner at runtime.
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Window } from 'happy-dom';
import {
  act,
  createElement as h,
  type ComponentType,
  type ReactElement,
} from 'react';
import { createRoot } from 'react-dom/client';
import {
  CallOverlay,
  ChatCallsProvider,
  DEFAULT_ICE_SERVERS,
  INITIAL_CALL_STATE,
  IncomingCallBanner,
  RING_TIMEOUT_MS,
  VIDEO_PERMISSION_ERROR,
  VOICE_PERMISSION_ERROR,
  WebRTCPeerController,
  buildConversationId,
  callReducer,
  formatCallDuration,
  getSessionCallChannelName,
  getUserCallChannelName,
  parseIceServers,
  useChatCalls,
  type CallPeer,
  type CallSignalPayload,
  type CallState,
  type CallSupabaseClientLike,
  type ChatCallsContextValue,
  type PeerConnectionLike,
} from '../index';

function createMockTrack(kind: 'audio' | 'video', id: string) {
  let stopped = false;
  const track = {
    kind,
    id,
    enabled: true,
    readyState: 'live',
    stop() {
      stopped = true;
      track.readyState = 'ended';
    },
    isStopped() {
      return stopped;
    },
  };
  return track;
}

type MockTrack = ReturnType<typeof createMockTrack>;

function createMockStream(initialTracks: MockTrack[]) {
  const tracks = [...initialTracks];
  const stream = {
    id: `stream-${Math.random().toString(36).slice(2, 7)}`,
    getTracks: () => [...tracks],
    getAudioTracks: () => tracks.filter((t) => t.kind === 'audio'),
    getVideoTracks: () => tracks.filter((t) => t.kind === 'video'),
    addTrack: (t: MockTrack) => {
      tracks.push(t);
    },
    removeTrack: (t: MockTrack) => {
      const idx = tracks.indexOf(t);
      if (idx >= 0) tracks.splice(idx, 1);
    },
  };
  return stream;
}

function createMockPeerConnection() {
  const addedCandidates: RTCIceCandidateInit[] = [];
  const replacedTracks: { kind: string; newTrackId: string }[] = [];
  const senders: { track: MockTrack | null; replaceTrack: (t: MockTrack) => Promise<void> }[] = [];
  let closed = false;

  const pc: PeerConnectionLike & {
    addedCandidates: RTCIceCandidateInit[];
    replacedTracks: { kind: string; newTrackId: string }[];
    isClosed: () => boolean;
    emitConnectionState: (state: RTCPeerConnectionState) => void;
    emitRemoteStream: (stream: MediaStream) => void;
    emitIceCandidate: (candidate: RTCIceCandidateInit) => void;
  } = {
    remoteDescription: null,
    connectionState: 'new',
    iceConnectionState: 'new',
    onicecandidate: null,
    ontrack: null,
    onconnectionstatechange: null,
    oniceconnectionstatechange: null,
    addedCandidates,
    replacedTracks,
    addTrack(track) {
      const mockTrack = track as unknown as MockTrack;
      const sender = {
        track: mockTrack,
        replaceTrack: async (next: MockTrack) => {
          replacedTracks.push({ kind: mockTrack.kind, newTrackId: next.id });
          sender.track = next;
        },
      };
      senders.push(sender);
      return sender as unknown as RTCRtpSender;
    },
    getSenders() {
      return senders as unknown as RTCRtpSender[];
    },
    async createOffer() {
      return { type: 'offer', sdp: 'v=0-offer' };
    },
    async createAnswer() {
      return { type: 'answer', sdp: 'v=0-answer' };
    },
    async setLocalDescription() {},
    async setRemoteDescription(desc) {
      pc.remoteDescription = desc;
    },
    async addIceCandidate(candidate) {
      addedCandidates.push(candidate);
    },
    close() {
      closed = true;
      pc.connectionState = 'closed';
    },
    isClosed() {
      return closed;
    },
    emitConnectionState(state) {
      pc.connectionState = state;
      pc.onconnectionstatechange?.();
    },
    emitRemoteStream(stream) {
      pc.ontrack?.({ streams: [stream] });
    },
    emitIceCandidate(candidate) {
      pc.onicecandidate?.({ candidate });
    },
  };

  return pc;
}

function createFakeRealtimeSupabase() {
  const channelHandlers = new Map<string, Set<(msg: { payload: CallSignalPayload }) => void>>();
  const sentSignals: { channel: string; payload: CallSignalPayload }[] = [];
  const dbInserts: Record<string, unknown>[] = [];
  const dbUpdates: { patch: Record<string, unknown>; id: string }[] = [];

  const client: CallSupabaseClientLike = {
    from() {
      return {
        insert(payload: Record<string, unknown>) {
          dbInserts.push(payload);
          return {
            select() {
              return {
                single: async () => ({
                  data: {
                    id: payload.id ?? 'call-db-1',
                    ...payload,
                    started_at: new Date().toISOString(),
                    answered_at: null,
                    ended_at: null,
                    duration_seconds: 0,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                  },
                  error: null,
                }),
              };
            },
          };
        },
        update(patch: Record<string, unknown>) {
          return {
            eq: async (_col: string, id: string) => {
              dbUpdates.push({ patch, id });
              return { error: null };
            },
          };
        },
      } as unknown as ReturnType<CallSupabaseClientLike['from']>;
    },
    channel(name: string) {
      const localHandlers = new Set<(msg: { payload: CallSignalPayload }) => void>();
      const ch = {
        on(
          _type: string,
          _filter: unknown,
          cb: (msg: { payload: CallSignalPayload }) => void
        ) {
          localHandlers.add(cb);
          const set = channelHandlers.get(name) ?? new Set();
          set.add(cb);
          channelHandlers.set(name, set);
          return ch;
        },
        subscribe(cb?: (status: string) => void) {
          cb?.('SUBSCRIBED');
          return ch;
        },
        async send(message: { payload: CallSignalPayload }) {
          sentSignals.push({ channel: name, payload: message.payload });
          return 'ok';
        },
      };
      return ch as unknown as ReturnType<CallSupabaseClientLike['channel']>;
    },
    removeChannel: async () => 'ok',
  };

  function emit(channelName: string, payload: CallSignalPayload) {
    const set = channelHandlers.get(channelName);
    if (!set) return;
    for (const cb of set) {
      cb({ payload });
    }
  }

  return { client, sentSignals, dbInserts, dbUpdates, emit };
}

const ME: CallPeer = {
  id: 'u-me',
  username: 'luffyxroy',
  displayName: 'Luffy',
  avatarUrl: null,
  avatarIcon: '🦊',
};

const PEER: CallPeer = {
  id: 'u-karthik',
  username: 'karthik_dev',
  displayName: 'Karthik',
  avatarUrl: null,
  avatarIcon: '🎮',
};

describe('callStateMachine — deterministic lifecycle & guards', () => {
  test('outgoing -> connecting -> active -> ended computes exact durationSeconds', () => {
    const convId = buildConversationId(ME.id, PEER.id);
    expect(convId).toBe(buildConversationId(PEER.id, ME.id));

    let state = callReducer(INITIAL_CALL_STATE, {
      type: 'START_OUTGOING',
      callId: 'c1',
      conversationId: convId,
      callerId: ME.id,
      peer: PEER,
      callType: 'video',
      nowMs: 1_000,
    });
    expect(state.phase).toBe('outgoing_ringing');
    expect(state.status).toBe('ringing');
    expect(state.isCameraOff).toBe(false);

    state = callReducer(state, { type: 'ACCEPT_CALL', nowMs: 4_000 });
    expect(state.phase).toBe('connecting');
    expect(state.status).toBe('accepted');
    expect(state.answeredAtMs).toBe(4_000);

    state = callReducer(state, { type: 'CONNECTED', nowMs: 6_000 });
    expect(state.phase).toBe('active');
    expect(state.connectedAtMs).toBe(6_000);

    state = callReducer(state, { type: 'HANGUP', nowMs: 71_500 });
    expect(state.phase).toBe('ended');
    expect(state.status).toBe('ended');
    expect(state.durationSeconds).toBe(65);
    expect(formatCallDuration(state.durationSeconds)).toBe('01:05');
  });

  test('incoming -> decline, 45s ring timeout -> missed, self-call & busy-call rejection', () => {
    // Self-call rejected cleanly
    const selfAttempt = callReducer(INITIAL_CALL_STATE, {
      type: 'START_OUTGOING',
      callId: 'c-self',
      conversationId: 'dm:u-me:u-me',
      callerId: ME.id,
      peer: ME,
      callType: 'voice',
    });
    expect(selfAttempt.phase).toBe('idle');
    expect(selfAttempt.callId).toBeNull();
    expect(selfAttempt.errorMessage).toBe('You cannot start a call with yourself.');

    // Incoming ring accepted then busy second call ignored
    const incoming = callReducer(INITIAL_CALL_STATE, {
      type: 'RECEIVE_INCOMING',
      callId: 'c-in',
      conversationId: buildConversationId(ME.id, PEER.id),
      currentUserId: ME.id,
      peer: PEER,
      callType: 'voice',
      nowMs: 10_000,
    });
    expect(incoming.phase).toBe('incoming_ringing');

    const busyAttempt = callReducer(incoming, {
      type: 'RECEIVE_INCOMING',
      callId: 'c-other',
      conversationId: 'dm:u-me:u-other',
      currentUserId: ME.id,
      peer: { id: 'u-other', username: 'other' },
      callType: 'video',
    });
    expect(busyAttempt.callId).toBe('c-in');

    const declined = callReducer(incoming, { type: 'DECLINE_CALL', nowMs: 12_000 });
    expect(declined.phase).toBe('ended');
    expect(declined.status).toBe('declined');
    expect(declined.endReason).toBe('declined');
    expect(declined.durationSeconds).toBe(0);

    // 45s ring timeout -> missed
    expect(RING_TIMEOUT_MS).toBe(45_000);
    const outgoing = callReducer(INITIAL_CALL_STATE, {
      type: 'START_OUTGOING',
      callId: 'c-timeout',
      conversationId: buildConversationId(ME.id, PEER.id),
      callerId: ME.id,
      peer: PEER,
      callType: 'voice',
      nowMs: 0,
    });
    const missed = callReducer(outgoing, {
      type: 'RING_TIMEOUT',
      nowMs: RING_TIMEOUT_MS,
    });
    expect(missed.phase).toBe('ended');
    expect(missed.status).toBe('missed');
    expect(missed.endReason).toBe('missed');
    expect(missed.durationSeconds).toBe(0);
  });
});

describe('WebRTCPeerController — ICE buffering, media controls, permissions & cleanup', () => {
  test('parses NEXT_PUBLIC_WEBRTC_ICE_SERVERS JSON safely and falls back to Google STUN servers', () => {
    expect(parseIceServers('')).toEqual(DEFAULT_ICE_SERVERS);
    expect(parseIceServers('{bad-json')).toEqual(DEFAULT_ICE_SERVERS);
    expect(
      parseIceServers(
        JSON.stringify([{ urls: 'turn:turn.example.com:3478', username: 'u', credential: 'p' }])
      )
    ).toEqual([{ urls: 'turn:turn.example.com:3478', username: 'u', credential: 'p' }]);
  });

  test('buffers incoming ICE candidates before setRemoteDescription and flushes immediately afterward', async () => {
    const pc = createMockPeerConnection();
    const controller = new WebRTCPeerController({
      createPeerConnection: () => pc,
    });
    controller.ensurePeerConnection();

    const c1: RTCIceCandidateInit = { candidate: 'candidate:1', sdpMid: '0', sdpMLineIndex: 0 };
    const c2: RTCIceCandidateInit = { candidate: 'candidate:2', sdpMid: '0', sdpMLineIndex: 0 };

    await controller.addIceCandidate(c1);
    await controller.addIceCandidate(c2);
    expect(pc.addedCandidates).toEqual([]);
    expect(controller.getPendingIceCandidateCount()).toBe(2);

    await controller.setRemoteDescription({ type: 'offer', sdp: 'v=0' });
    expect(controller.getPendingIceCandidateCount()).toBe(0);
    expect(pc.addedCandidates).toEqual([c1, c2]);

    const c3: RTCIceCandidateInit = { candidate: 'candidate:3', sdpMid: '0', sdpMLineIndex: 0 };
    await controller.addIceCandidate(c3);
    expect(pc.addedCandidates).toEqual([c1, c2, c3]);
  });

  test('supports mute, toggleCamera, flipCamera via replaceTrack, and guaranteed hardware cleanup', async () => {
    const pc = createMockPeerConnection();
    const audioTrack = createMockTrack('audio', 'a1');
    const frontVideoTrack = createMockTrack('video', 'v-front');
    const rearVideoTrack = createMockTrack('video', 'v-rear');
    const remoteAudioTrack = createMockTrack('audio', 'ra1');
    const remoteVideoTrack = createMockTrack('video', 'rv1');
    const remoteStream = createMockStream([remoteAudioTrack, remoteVideoTrack]);

    let videoAcquireCount = 0;
    const controller = new WebRTCPeerController({
      createPeerConnection: () => pc,
      getUserMedia: async (constraints) => {
        if (constraints.audio && constraints.video) {
          return createMockStream([audioTrack, frontVideoTrack]) as unknown as MediaStream;
        }
        videoAcquireCount += 1;
        return createMockStream([rearVideoTrack]) as unknown as MediaStream;
      },
    });

    controller.ensurePeerConnection();
    await controller.startLocalMedia('video', 'user');
    pc.emitRemoteStream(remoteStream as unknown as MediaStream);

    expect(controller.toggleMute()).toBe(true);
    expect(audioTrack.enabled).toBe(false);
    expect(controller.toggleMute()).toBe(false);
    expect(audioTrack.enabled).toBe(true);

    expect(controller.toggleCamera()).toBe(true);
    expect(frontVideoTrack.enabled).toBe(false);
    expect(controller.toggleCamera()).toBe(false);
    expect(frontVideoTrack.enabled).toBe(true);

    const flipped = await controller.flipCamera();
    expect(videoAcquireCount).toBe(1);
    expect(flipped.facingMode).toBe('environment');
    expect(pc.replacedTracks).toEqual([{ kind: 'video', newTrackId: 'v-rear' }]);
    expect(frontVideoTrack.isStopped()).toBe(true);

    controller.cleanup();
    expect(audioTrack.isStopped()).toBe(true);
    expect(rearVideoTrack.isStopped()).toBe(true);
    expect(remoteAudioTrack.isStopped()).toBe(true);
    expect(remoteVideoTrack.isStopped()).toBe(true);
    expect(pc.isClosed()).toBe(true);
  });

  test('maps permission denial cleanly for voice and video calls without unhandled rejections', async () => {
    const errors: string[] = [];
    const voiceController = new WebRTCPeerController({
      getUserMedia: async () => {
        throw new Error('Permission denied');
      },
      onError: (msg) => errors.push(msg),
    });
    await expect(voiceController.startLocalMedia('voice')).rejects.toThrow(
      VOICE_PERMISSION_ERROR
    );

    const videoController = new WebRTCPeerController({
      getUserMedia: async () => {
        throw new Error('Permission denied');
      },
      onError: (msg) => errors.push(msg),
    });
    await expect(videoController.startLocalMedia('video')).rejects.toThrow(
      VIDEO_PERMISSION_ERROR
    );
    expect(errors).toEqual([VOICE_PERMISSION_ERROR, VIDEO_PERMISSION_ERROR]);
  });
});

describe('ChatCallsProvider, IncomingCallBanner & CallOverlay UI integration', () => {
  let happyWindow: Window;
  let container: HTMLDivElement;
  let origWindow: unknown;
  let origDocument: unknown;
  let origNavigator: unknown;
  let origActFlag: unknown;

  beforeEach(() => {
    happyWindow = new Window({ url: 'http://localhost:3000' });
    origWindow = globalThis.window;
    origDocument = globalThis.document;
    origNavigator = globalThis.navigator;
    origActFlag = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
      .IS_REACT_ACT_ENVIRONMENT;

    Object.defineProperty(globalThis, 'window', {
      value: happyWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'document', {
      value: happyWindow.document,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: happyWindow.navigator,
      configurable: true,
      writable: true,
    });
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
      true;

    const el = happyWindow.document.createElement('div');
    happyWindow.document.body.appendChild(el);
    container = el as unknown as HTMLDivElement;
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: origWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'document', {
      value: origDocument,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: origNavigator,
      configurable: true,
      writable: true,
    });
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
      origActFlag as boolean;
    happyWindow.close();
  });

  test('renders IncomingCallBanner and CallOverlay (voice & video with playsInline) cleanly with zero browser alert/confirm', async () => {
    let accepted = 0;
    let declined = 0;
    const root = createRoot(container);

    await act(async () => {
      root.render(
        h(IncomingCallBanner as unknown as ComponentType<Record<string, unknown>>, {
          peer: PEER,
          callType: 'video',
          visible: true,
          onAccept: () => {
            accepted += 1;
          },
          onDecline: () => {
            declined += 1;
          },
        }) as ReactElement
      );
    });

    const banner = container.querySelector('[data-testid="incoming-call-banner"]');
    expect(banner).not.toBeNull();
    expect(banner?.textContent).toContain('Incoming video call');
    await act(async () => {
      (container.querySelector('[data-testid="incoming-call-decline"]') as HTMLButtonElement).click();
      (container.querySelector('[data-testid="incoming-call-accept"]') as HTMLButtonElement).click();
    });
    expect(declined).toBe(1);
    expect(accepted).toBe(1);

    const videoState: CallState = {
      ...INITIAL_CALL_STATE,
      phase: 'active',
      status: 'accepted',
      callId: 'c-ui',
      conversationId: buildConversationId(ME.id, PEER.id),
      callType: 'video',
      direction: 'outgoing',
      peer: PEER,
      connectedAtMs: Date.now(),
      isCameraOff: false,
      facingMode: 'user',
    };

    await act(async () => {
      root.render(
        h(CallOverlay as unknown as ComponentType<Record<string, unknown>>, {
          callState: videoState,
          elapsedSeconds: 83,
        }) as ReactElement
      );
    });

    const overlay = container.querySelector('[data-testid="call-overlay"]');
    expect(overlay).not.toBeNull();
    expect(
      container.querySelector('[data-testid="call-status-label"]')?.textContent
    ).toBe('01:23');
    const remoteVid = container.querySelector(
      '[data-testid="remote-video-element"]'
    ) as HTMLVideoElement;
    const localVid = container.querySelector(
      '[data-testid="local-video-element"]'
    ) as HTMLVideoElement;
    expect(remoteVid.hasAttribute('playsinline') || remoteVid.playsInline).toBe(true);
    expect(localVid.hasAttribute('playsinline') || localVid.playsInline).toBe(true);
    expect(localVid.muted).toBe(true);
    expect(container.querySelector('[data-testid="call-flip-camera"]')).not.toBeNull();

    // Voice mode hides video-only camera/flip buttons
    await act(async () => {
      root.render(
        h(CallOverlay as unknown as ComponentType<Record<string, unknown>>, {
          callState: {
            ...videoState,
            callType: 'voice',
            phase: 'outgoing_ringing',
          },
        }) as ReactElement
      );
    });
    expect(container.querySelector('[data-testid="call-toggle-camera"]')).toBeNull();
    expect(container.querySelector('[data-testid="call-flip-camera"]')).toBeNull();
    expect(
      container.querySelector('[data-testid="call-status-label"]')?.textContent
    ).toBe('Ringing…');

    await act(async () => {
      root.unmount();
    });
  });

  test('handles incoming ring, busy rejection, permission denial inline error, and unmount hardware cleanup', async () => {
    const fake = createFakeRealtimeSupabase();
    const audioTrack = createMockTrack('audio', 'hook-a1');
    const pc = createMockPeerConnection();
    let api: ChatCallsContextValue | null = null;

    function Probe() {
      api = useChatCalls();
      return null;
    }

    const root = createRoot(container);
    await act(async () => {
      root.render(
        h(ChatCallsProvider, {
          currentUser: ME,
          supabaseClient: fake.client,
          ringTimeoutMs: 60_000,
          peerControllerFactory: (opts) =>
            new WebRTCPeerController({
              ...opts,
              createPeerConnection: () => pc,
              getUserMedia: async () =>
                createMockStream([audioTrack]) as unknown as MediaStream,
            }),
          children: [h(Probe, { key: 'probe' }), h(IncomingCallBanner, { key: 'banner' }), h(CallOverlay, { key: 'overlay' })],
        })
      );
    });

    // Receive incoming ring from PEER
    const ringSignal: CallSignalPayload = {
      type: 'ring',
      callId: 'c-hook-1',
      conversationId: buildConversationId(ME.id, PEER.id),
      callType: 'voice',
      fromUserId: PEER.id,
      toUserId: ME.id,
      sentAt: new Date().toISOString(),
      caller: PEER,
    };
    await act(async () => {
      fake.emit(getUserCallChannelName(ME.id), ringSignal);
    });
    expect(api!.callState.phase).toBe('incoming_ringing');
    expect(container.querySelector('[data-testid="incoming-call-banner"]')).not.toBeNull();

    // Second ring while ringing receives busy signal without dropping c-hook-1
    await act(async () => {
      fake.emit(getUserCallChannelName(ME.id), {
        ...ringSignal,
        callId: 'c-hook-2',
        fromUserId: 'u-busy-caller',
      });
    });
    expect(api!.callState.callId).toBe('c-hook-1');
    expect(
      fake.sentSignals.some(
        (s) =>
          s.channel === getUserCallChannelName('u-busy-caller') &&
          s.payload.type === 'busy'
      )
    ).toBe(true);

    // Accept call -> acquires mic + pre-warms PC -> sends accept on session channel
    await act(async () => {
      await api!.acceptCall();
    });
    expect(api!.callState.phase).toBe('connecting');
    expect(
      fake.sentSignals.some(
        (s) =>
          s.channel === getSessionCallChannelName('c-hook-1') &&
          s.payload.type === 'accept'
      )
    ).toBe(true);

    // Receive early ICE candidate before offer, then offer -> flushes candidate & sends answer
    const earlyCandidate: RTCIceCandidateInit = {
      candidate: 'candidate:early',
      sdpMid: '0',
      sdpMLineIndex: 0,
    };
    await act(async () => {
      fake.emit(getSessionCallChannelName('c-hook-1'), {
        type: 'ice-candidate',
        callId: 'c-hook-1',
        conversationId: buildConversationId(ME.id, PEER.id),
        callType: 'voice',
        fromUserId: PEER.id,
        toUserId: ME.id,
        sentAt: new Date().toISOString(),
        candidate: earlyCandidate,
      });
    });
    expect(pc.addedCandidates).toEqual([]);

    await act(async () => {
      fake.emit(getSessionCallChannelName('c-hook-1'), {
        type: 'offer',
        callId: 'c-hook-1',
        conversationId: buildConversationId(ME.id, PEER.id),
        callType: 'voice',
        fromUserId: PEER.id,
        toUserId: ME.id,
        sentAt: new Date().toISOString(),
        sdp: { type: 'offer', sdp: 'v=0-offer' },
      });
    });
    expect(pc.addedCandidates).toEqual([earlyCandidate]);
    expect(
      fake.sentSignals.some(
        (s) =>
          s.channel === getSessionCallChannelName('c-hook-1') &&
          s.payload.type === 'answer'
      )
    ).toBe(true);

    // Unmount mid-call MUST stop hardware tracks and close peer connection
    await act(async () => {
      root.unmount();
    });
    expect(audioTrack.isStopped()).toBe(true);
    expect(pc.isClosed()).toBe(true);
  });

  test('shows clean inline error banner when getUserMedia permission is denied on startCall', async () => {
    const fake = createFakeRealtimeSupabase();
    let api: ChatCallsContextValue | null = null;
    function Probe() {
      api = useChatCalls();
      return null;
    }

    const root = createRoot(container);
    await act(async () => {
      root.render(
        h(ChatCallsProvider, {
          currentUser: ME,
          supabaseClient: fake.client,
          peerControllerFactory: (opts) =>
            new WebRTCPeerController({
              ...opts,
              getUserMedia: async () => {
                throw new Error('NotAllowedError');
              },
            }),
          children: [h(Probe, { key: 'probe' }), h(CallOverlay, { key: 'overlay' })],
        })
      );
    });

    await act(async () => {
      await api!.startCall(PEER, buildConversationId(ME.id, PEER.id), 'video');
    });

    expect(api!.callState.phase).toBe('ended');
    expect(api!.callState.status).toBe('failed');
    expect(api!.callState.errorMessage).toBe(VIDEO_PERMISSION_ERROR);
    expect(
      container.querySelector('[data-testid="call-error-banner"]')?.textContent
    ).toContain(VIDEO_PERMISSION_ERROR);

    await act(async () => {
      root.unmount();
    });
  });
});

describe('20261230140700_chat_call_sessions.sql migration & zero browser dialogs', () => {
  test('migration is idempotent with constraints, indexes, and RLS policies', () => {
    const sql = readFileSync(
      join(process.cwd(), 'supabase/migrations/20261230140700_chat_call_sessions.sql'),
      'utf8'
    );
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.chat_call_sessions');
    expect(sql).toContain("CHECK (call_type IN ('voice', 'video'))");
    expect(sql).toContain("CHECK (status IN ('ringing', 'accepted', 'declined', 'missed', 'ended', 'failed'))");
    expect(sql).toContain('CHECK (duration_seconds >= 0)');
    expect(sql).toContain('CHECK (caller_id <> callee_id)');
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS chat_call_sessions_caller_created_idx');
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS chat_call_sessions_callee_status_created_idx');
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS chat_call_sessions_conversation_created_idx');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('DROP POLICY IF EXISTS "chat_call_sessions_select_participant"');
    expect(sql).toContain('DROP POLICY IF EXISTS "chat_call_sessions_insert_caller"');
    expect(sql).toContain('DROP POLICY IF EXISTS "chat_call_sessions_update_participant"');
  });

  test('no feature file uses browser alert() or confirm()', () => {
    for (const file of [
      'IncomingCallBanner.tsx',
      'CallOverlay.tsx',
      'useChatCalls.tsx',
      'webrtcPeer.ts',
      'callSignalingService.ts',
      'callStateMachine.ts',
    ]) {
      const src = readFileSync(join(process.cwd(), 'features/chat-calls', file), 'utf8');
      expect(src).not.toMatch(/\b(?:window\.)?(?:alert|confirm)\s*\(/);
    }
  });
});
