import type { CallType } from './types';

export const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export const VOICE_PERMISSION_ERROR =
  'Microphone permission is required for voice calls.';
export const VIDEO_PERMISSION_ERROR =
  'Camera and microphone permissions are required for video calls.';

export function parseIceServers(rawJson?: string | null): RTCIceServer[] {
  const source =
    rawJson !== undefined
      ? rawJson
      : typeof process !== 'undefined'
        ? process.env.NEXT_PUBLIC_WEBRTC_ICE_SERVERS
        : undefined;

  if (!source || !source.trim()) {
    return DEFAULT_ICE_SERVERS.map((server) => ({ ...server }));
  }

  try {
    const parsed: unknown = JSON.parse(source);
    if (!Array.isArray(parsed)) {
      return DEFAULT_ICE_SERVERS.map((server) => ({ ...server }));
    }

    const valid: RTCIceServer[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const candidate = item as {
        urls?: unknown;
        username?: unknown;
        credential?: unknown;
      };
      const urls = candidate.urls;
      const hasValidUrls =
        (typeof urls === 'string' && urls.trim().length > 0) ||
        (Array.isArray(urls) &&
          urls.length > 0 &&
          urls.every((u) => typeof u === 'string' && u.trim().length > 0));
      if (!hasValidUrls) continue;

      const entry: RTCIceServer = { urls: urls as string | string[] };
      if (typeof candidate.username === 'string') {
        entry.username = candidate.username;
      }
      if (typeof candidate.credential === 'string') {
        entry.credential = candidate.credential;
      }
      valid.push(entry);
    }

    return valid.length > 0
      ? valid
      : DEFAULT_ICE_SERVERS.map((server) => ({ ...server }));
  } catch {
    return DEFAULT_ICE_SERVERS.map((server) => ({ ...server }));
  }
}

export function mapMediaErrorToMessage(
  _error: unknown,
  callType: CallType
): string {
  return callType === 'video' ? VIDEO_PERMISSION_ERROR : VOICE_PERMISSION_ERROR;
}

export interface PeerConnectionLike {
  remoteDescription: RTCSessionDescription | RTCSessionDescriptionInit | null;
  connectionState?: RTCPeerConnectionState;
  iceConnectionState?: RTCIceConnectionState;
  onicecandidate: ((event: { candidate: RTCIceCandidate | RTCIceCandidateInit | null }) => void) | null;
  ontrack: ((event: { streams?: readonly MediaStream[]; track?: MediaStreamTrack }) => void) | null;
  onconnectionstatechange: (() => void) | null;
  oniceconnectionstatechange: (() => void) | null;
  addTrack: (track: MediaStreamTrack, stream: MediaStream) => RTCRtpSender;
  getSenders?: () => RTCRtpSender[];
  createOffer: () => Promise<RTCSessionDescriptionInit>;
  createAnswer: () => Promise<RTCSessionDescriptionInit>;
  setLocalDescription: (desc: RTCSessionDescriptionInit) => Promise<void>;
  setRemoteDescription: (desc: RTCSessionDescriptionInit) => Promise<void>;
  addIceCandidate: (candidate: RTCIceCandidateInit) => Promise<void>;
  close: () => void;
}

export interface WebRTCPeerControllerOptions {
  iceServers?: RTCIceServer[];
  iceServersEnv?: string | null;
  createPeerConnection?: (config: RTCConfiguration) => PeerConnectionLike;
  getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  onIceCandidate?: (candidate: RTCIceCandidateInit) => void;
  onLocalStream?: (stream: MediaStream | null) => void;
  onRemoteStream?: (stream: MediaStream | null) => void;
  onConnectionStateChange?: (state: RTCPeerConnectionState) => void;
  onError?: (message: string) => void;
}

function stopStreamTracks(stream: MediaStream | null): void {
  if (!stream) return;
  try {
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        // Ignore tracks that are already stopped.
      }
    }
  } catch {
    // Ignore malformed stream stubs.
  }
}

export class WebRTCPeerController {
  private readonly iceServers: RTCIceServer[];
  private readonly pcFactory?: (config: RTCConfiguration) => PeerConnectionLike;
  private readonly mediaGetter?: (
    constraints: MediaStreamConstraints
  ) => Promise<MediaStream>;
  private readonly onIceCandidate?: (candidate: RTCIceCandidateInit) => void;
  private readonly onLocalStream?: (stream: MediaStream | null) => void;
  private readonly onRemoteStream?: (stream: MediaStream | null) => void;
  private readonly onConnectionStateChange?: (
    state: RTCPeerConnectionState
  ) => void;
  private readonly onError?: (message: string) => void;

  private pc: PeerConnectionLike | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private pendingIceCandidates: RTCIceCandidateInit[] = [];
  private remoteDescriptionReady = false;
  private facingMode: 'user' | 'environment' = 'user';
  private isDisposed = false;

  constructor(options: WebRTCPeerControllerOptions = {}) {
    this.iceServers =
      options.iceServers ?? parseIceServers(options.iceServersEnv);
    this.pcFactory = options.createPeerConnection;
    this.mediaGetter = options.getUserMedia;
    this.onIceCandidate = options.onIceCandidate;
    this.onLocalStream = options.onLocalStream;
    this.onRemoteStream = options.onRemoteStream;
    this.onConnectionStateChange = options.onConnectionStateChange;
    this.onError = options.onError;
  }

  getLocalStream(): MediaStream | null {
    return this.localStream;
  }

  getRemoteStream(): MediaStream | null {
    return this.remoteStream;
  }

  getFacingMode(): 'user' | 'environment' {
    return this.facingMode;
  }

  getPendingIceCandidateCount(): number {
    return this.pendingIceCandidates.length;
  }

  getPeerConnection(): PeerConnectionLike | null {
    return this.pc;
  }

  private resolveGetUserMedia():
    | ((constraints: MediaStreamConstraints) => Promise<MediaStream>)
    | null {
    if (this.mediaGetter) return this.mediaGetter;
    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
    ) {
      return (constraints) => navigator.mediaDevices.getUserMedia(constraints);
    }
    return null;
  }

  ensurePeerConnection(): PeerConnectionLike {
    if (this.pc) return this.pc;

    const config: RTCConfiguration = { iceServers: this.iceServers };
    let pc: PeerConnectionLike;
    if (this.pcFactory) {
      pc = this.pcFactory(config);
    } else if (typeof RTCPeerConnection !== 'undefined') {
      pc = new RTCPeerConnection(config) as unknown as PeerConnectionLike;
    } else {
      throw new Error('WebRTC is not supported in this browser.');
    }

    pc.onicecandidate = (event) => {
      if (this.isDisposed || !event.candidate) return;
      const raw = event.candidate;
      const serialized: RTCIceCandidateInit =
        typeof (raw as RTCIceCandidate).toJSON === 'function'
          ? (raw as RTCIceCandidate).toJSON()
          : (raw as RTCIceCandidateInit);
      this.onIceCandidate?.(serialized);
    };

    pc.ontrack = (event) => {
      if (this.isDisposed) return;
      if (event.streams && event.streams[0]) {
        this.remoteStream = event.streams[0];
        this.onRemoteStream?.(this.remoteStream);
        return;
      }
      if (event.track && typeof MediaStream !== 'undefined') {
        if (!this.remoteStream) {
          this.remoteStream = new MediaStream();
        }
        this.remoteStream.addTrack(event.track);
        this.onRemoteStream?.(this.remoteStream);
      }
    };

    pc.onconnectionstatechange = () => {
      if (this.isDisposed || !pc.connectionState) return;
      this.onConnectionStateChange?.(pc.connectionState);
    };

    pc.oniceconnectionstatechange = () => {
      if (this.isDisposed || !pc.iceConnectionState) return;
      if (pc.connectionState) return;
      const mapped: RTCPeerConnectionState | null =
        pc.iceConnectionState === 'connected' ||
        pc.iceConnectionState === 'completed'
          ? 'connected'
          : pc.iceConnectionState === 'failed'
            ? 'failed'
            : pc.iceConnectionState === 'disconnected'
              ? 'disconnected'
              : pc.iceConnectionState === 'closed'
                ? 'closed'
                : null;
      if (mapped) {
        this.onConnectionStateChange?.(mapped);
      }
    };

    this.pc = pc;
    this.isDisposed = false;

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    return pc;
  }

  async startLocalMedia(
    callType: CallType,
    facingMode: 'user' | 'environment' = 'user'
  ): Promise<MediaStream> {
    this.facingMode = facingMode;
    const getter = this.resolveGetUserMedia();
    if (!getter) {
      const msg = mapMediaErrorToMessage(null, callType);
      this.onError?.(msg);
      throw new Error(msg);
    }

    let stream: MediaStream;
    try {
      stream = await getter({
        audio: true,
        video: callType === 'video' ? { facingMode } : false,
      });
    } catch (err) {
      const msg = mapMediaErrorToMessage(err, callType);
      this.onError?.(msg);
      throw new Error(msg);
    }

    if (this.isDisposed) {
      stopStreamTracks(stream);
      throw new Error('Call ended before media was ready.');
    }

    stopStreamTracks(this.localStream);
    this.localStream = stream;
    this.onLocalStream?.(stream);

    if (this.pc) {
      for (const track of stream.getTracks()) {
        this.pc.addTrack(track, stream);
      }
    }

    return stream;
  }

  async createOffer(): Promise<RTCSessionDescriptionInit> {
    const pc = this.ensurePeerConnection();
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    return offer;
  }

  async createAnswer(): Promise<RTCSessionDescriptionInit> {
    const pc = this.ensurePeerConnection();
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    return answer;
  }

  async setRemoteDescription(desc: RTCSessionDescriptionInit): Promise<void> {
    const pc = this.ensurePeerConnection();
    await pc.setRemoteDescription(desc);
    this.remoteDescriptionReady = true;
    await this.flushPendingIceCandidates();
  }

  async addIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (!candidate) return;
    if (
      !this.pc ||
      !this.remoteDescriptionReady ||
      !this.pc.remoteDescription
    ) {
      this.pendingIceCandidates.push(candidate);
      return;
    }

    try {
      await this.pc.addIceCandidate(candidate);
    } catch {
      // Ignore stale/duplicate ICE candidates gracefully.
    }
  }

  private async flushPendingIceCandidates(): Promise<void> {
    if (!this.pc || !this.remoteDescriptionReady) return;
    const queued = this.pendingIceCandidates.splice(
      0,
      this.pendingIceCandidates.length
    );
    for (const candidate of queued) {
      try {
        await this.pc.addIceCandidate(candidate);
      } catch {
        // Ignore stale candidates so valid candidates continue flushing.
      }
    }
  }

  toggleMute(): boolean {
    const tracks = this.localStream?.getAudioTracks?.() ?? [];
    if (tracks.length === 0) return false;
    const nextMuted = tracks.some((track) => track.enabled);
    for (const track of tracks) {
      track.enabled = !nextMuted;
    }
    return nextMuted;
  }

  setMuted(muted: boolean): void {
    const tracks = this.localStream?.getAudioTracks?.() ?? [];
    for (const track of tracks) {
      track.enabled = !muted;
    }
  }

  toggleCamera(): boolean {
    const tracks = this.localStream?.getVideoTracks?.() ?? [];
    if (tracks.length === 0) return true;
    const nextOff = tracks.some((track) => track.enabled);
    for (const track of tracks) {
      track.enabled = !nextOff;
    }
    return nextOff;
  }

  setCameraOff(cameraOff: boolean): void {
    const tracks = this.localStream?.getVideoTracks?.() ?? [];
    for (const track of tracks) {
      track.enabled = !cameraOff;
    }
  }

  async flipCamera(): Promise<{
    facingMode: 'user' | 'environment';
    stream: MediaStream | null;
  }> {
    const getter = this.resolveGetUserMedia();
    if (!getter) {
      return { facingMode: this.facingMode, stream: this.localStream };
    }

    const nextMode: 'user' | 'environment' =
      this.facingMode === 'user' ? 'environment' : 'user';

    let nextVideoStream: MediaStream;
    try {
      nextVideoStream = await getter({
        audio: false,
        video: { facingMode: nextMode },
      });
    } catch {
      this.onError?.('Could not switch camera on this device.');
      return { facingMode: this.facingMode, stream: this.localStream };
    }

    const nextVideoTrack = nextVideoStream.getVideoTracks()[0];
    if (!nextVideoTrack) {
      stopStreamTracks(nextVideoStream);
      return { facingMode: this.facingMode, stream: this.localStream };
    }

    if (this.isDisposed) {
      stopStreamTracks(nextVideoStream);
      return { facingMode: this.facingMode, stream: null };
    }

    const previousVideoTracks = this.localStream?.getVideoTracks?.() ?? [];
    const preserveCameraOff =
      previousVideoTracks.length > 0 &&
      previousVideoTracks.every((track) => !track.enabled);
    if (preserveCameraOff) {
      nextVideoTrack.enabled = false;
    }

    const senders = this.pc?.getSenders?.() ?? [];
    const videoSender = senders.find((s) => s.track?.kind === 'video');
    if (videoSender && typeof videoSender.replaceTrack === 'function') {
      await videoSender.replaceTrack(nextVideoTrack);
    }

    if (this.localStream) {
      for (const oldTrack of previousVideoTracks) {
        if (typeof this.localStream.removeTrack === 'function') {
          this.localStream.removeTrack(oldTrack);
        }
        try {
          oldTrack.stop();
        } catch {
          // Ignore already stopped tracks.
        }
      }
      if (typeof this.localStream.addTrack === 'function') {
        this.localStream.addTrack(nextVideoTrack);
      }
    } else {
      this.localStream = nextVideoStream;
    }

    this.facingMode = nextMode;
    this.onLocalStream?.(this.localStream);
    return { facingMode: nextMode, stream: this.localStream };
  }

  cleanup(): void {
    this.isDisposed = true;
    this.pendingIceCandidates = [];
    this.remoteDescriptionReady = false;

    stopStreamTracks(this.localStream);
    this.localStream = null;

    stopStreamTracks(this.remoteStream);
    this.remoteStream = null;

    if (this.pc) {
      this.pc.onicecandidate = null;
      this.pc.ontrack = null;
      this.pc.onconnectionstatechange = null;
      this.pc.oniceconnectionstatechange = null;
      try {
        this.pc.close();
      } catch {
        // Ignore already closed connections.
      }
      this.pc = null;
    }

    this.onLocalStream?.(null);
    this.onRemoteStream?.(null);
  }
}
