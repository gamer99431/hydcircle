'use client';

import { useState, useRef } from 'react';
import {
  Send,
  Paperclip,
  Image as ImageIcon,
  Mic,
  Square,
  Phone,
  Video,
  Check,
  X,
  FileText,
  PhoneOff,
  MicOff,
  VideoOff,
  Lock,
} from 'lucide-react';
import type { DirectMessage, MessageAttachment, Profile } from '@/lib/types';
import { timeAgo } from '@/lib/constants';
import {
  uploadMediaFile,
  formatBytes,
  isSafePersistedMediaUrl,
} from '@/lib/media';
import { Avatar } from './Avatar';

interface MessagesViewProps {
  currentUser: Profile;
  profilesById: Record<string, Profile>;
  messages: DirectMessage[];
  friendIds: Set<string>;
  blockedIds: Set<string>;
  selectedPeerId: string | null;
  draftText: string;
  onSelectPeer: (peerId: string | null) => void;
  onClearDraft: () => void;
  onSendMessage: (
    receiverId: string,
    content: string,
    attachment: MessageAttachment | null
  ) => Promise<void>;
  onRespondRequest: (senderId: string, accept: boolean) => Promise<void>;
  onSelectUser: (profile: Profile) => void;
  onNotify?: (message: string) => void;
}

export function MessagesView({
  currentUser,
  profilesById,
  messages,
  friendIds,
  blockedIds,
  selectedPeerId,
  draftText,
  onSelectPeer,
  onClearDraft,
  onSendMessage,
  onRespondRequest,
  onSelectUser,
  onNotify,
}: MessagesViewProps) {
  const [subTab, setSubTab] = useState<'chats' | 'requests'>('chats');
  const [text, setText] = useState(draftText);
  const [pendingAttachment, setPendingAttachment] =
    useState<MessageAttachment | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const [activeCall, setActiveCall] = useState<{
    peer: Profile;
    kind: 'voice' | 'video';
    muted: boolean;
    camOff: boolean;
  } | null>(null);

  const imgRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Sync draft when navigated from "Request Referral"
  if (draftText && text !== draftText) {
    setText(draftText);
    onClearDraft();
  }

  // Group conversations by peer
  const chatPeersMap = new Map<string, DirectMessage[]>();
  const requestPeersMap = new Map<string, DirectMessage[]>();

  for (const m of messages) {
    const peerId = m.sender_id === currentUser.id ? m.receiver_id : m.sender_id;
    if (blockedIds.has(peerId) || m.status === 'declined') continue;

    if (m.receiver_id === currentUser.id && m.is_request && m.status === 'pending') {
      const list = requestPeersMap.get(peerId) ?? [];
      list.push(m);
      requestPeersMap.set(peerId, list);
    } else {
      const list = chatPeersMap.get(peerId) ?? [];
      list.push(m);
      chatPeersMap.set(peerId, list);
    }
  }

  if (selectedPeerId && !chatPeersMap.has(selectedPeerId) && !requestPeersMap.has(selectedPeerId)) {
    chatPeersMap.set(selectedPeerId, []);
  }

  const peerList = Array.from(
    (subTab === 'requests' ? requestPeersMap : chatPeersMap).entries()
  ).sort((a, b) => {
    const aLast = a[1][a[1].length - 1]?.created_at ?? '9999';
    const bLast = b[1][b[1].length - 1]?.created_at ?? '9999';
    return bLast.localeCompare(aLast);
  });

  const activePeer = selectedPeerId ? profilesById[selectedPeerId] : null;
  const isActivePeerFriend = selectedPeerId ? friendIds.has(selectedPeerId) : false;
  const activeMessages = selectedPeerId
    ? messages
        .filter(
          (m) =>
            m.status !== 'declined' &&
            ((m.sender_id === currentUser.id && m.receiver_id === selectedPeerId) ||
              (m.sender_id === selectedPeerId && m.receiver_id === currentUser.id))
        )
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
    : [];

  const hasPendingIncomingFromPeer =
    selectedPeerId != null && requestPeersMap.has(selectedPeerId);

  function reportUploadFailure(err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Attachment upload failed. Please try again.';
    setUploadError(message);
    onNotify?.(message);
  }

  async function handleImagePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const url = await uploadMediaFile({
        file,
        filename: file.name,
        folder: 'dms',
        userId: currentUser.id,
        compressImageMaxDim: 1080,
      });
      if (!isSafePersistedMediaUrl(url)) {
        throw new Error('Upload produced an invalid image URL.');
      }
      setPendingAttachment({ type: 'image', name: file.name, url });
    } catch (err) {
      reportUploadFailure(err);
    } finally {
      setUploading(false);
    }
  }

  async function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const url = await uploadMediaFile({
        file,
        filename: file.name,
        folder: 'dms',
        userId: currentUser.id,
      });
      if (!isSafePersistedMediaUrl(url)) {
        throw new Error('Upload produced an invalid attachment URL.');
      }
      const isVideo = file.type.startsWith('video/');
      setPendingAttachment({
        type: isVideo ? 'video' : 'file',
        name: file.name,
        url,
        sizeLabel: formatBytes(file.size),
      });
    } catch (err) {
      reportUploadFailure(err);
    } finally {
      setUploading(false);
    }
  }

  async function toggleVoice() {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    setUploadError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      let sec = 0;
      setRecordSecs(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const audioMime = (recorder.mimeType || 'audio/webm').split(';')[0] || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: audioMime });
        setUploading(true);
        try {
          const url = await uploadMediaFile({
            file: blob,
            filename: `dm-voice-${Date.now()}.webm`,
            folder: 'dms',
            userId: currentUser.id,
            contentType: audioMime,
          });
          if (!isSafePersistedMediaUrl(url)) {
            throw new Error('Upload produced an invalid audio URL.');
          }
          setPendingAttachment({
            type: 'audio',
            name: `Voice message (${sec}s)`,
            url,
            durationSec: sec,
          });
        } catch (err) {
          reportUploadFailure(err);
        } finally {
          setUploading(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      timerRef.current = setInterval(() => {
        sec += 1;
        setRecordSecs(sec);
      }, 1000);
    } catch {
      reportUploadFailure(
        new Error('Microphone permission is required for voice messages.')
      );
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPeerId || uploading) return;
    const safeAttachment =
      isActivePeerFriend &&
      pendingAttachment &&
      isSafePersistedMediaUrl(pendingAttachment.url)
        ? pendingAttachment
        : null;
    if (!text.trim() && !safeAttachment) return;
    await onSendMessage(selectedPeerId, text.trim(), safeAttachment);
    setText('');
    setPendingAttachment(null);
    setUploadError(null);
  }

  return (
    <div className="space-y-3">
      {/* Clean Messages heading (no "DMs: Requests" pill beside it!) */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Messages</h2>
        <div className="inline-flex rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setSubTab('chats')}
            className={`px-3 py-1 rounded-lg cursor-pointer ${
              subTab === 'chats'
                ? 'bg-[var(--hc-accent)] text-white'
                : 'text-[var(--hc-muted)]'
            }`}
          >
            Chats ({chatPeersMap.size})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('requests')}
            className={`px-3 py-1 rounded-lg cursor-pointer ${
              subTab === 'requests'
                ? 'bg-[var(--hc-accent)] text-white'
                : 'text-[var(--hc-muted)]'
            }`}
          >
            Requests ({requestPeersMap.size})
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 min-h-[520px]">
        {/* Conversation List */}
        <div className="md:col-span-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-2.5 space-y-1.5 overflow-y-auto max-h-[560px]">
          {peerList.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--hc-muted)]">
              {subTab === 'requests'
                ? 'No pending DM requests.'
                : 'No conversations yet. Click Message on any person or Request Referral on a job card!'}
            </div>
          ) : (
            peerList.map(([peerId, list]) => {
              const peer = profilesById[peerId];
              const last = list[list.length - 1];
              const isSelected = selectedPeerId === peerId;
              return (
                <button
                  key={peerId}
                  type="button"
                  onClick={() => onSelectPeer(peerId)}
                  className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl text-left transition cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--hc-accent-soft)] border border-[var(--hc-accent-border)]'
                      : 'hover:bg-[var(--hc-surface-2)] border border-transparent'
                  }`}
                >
                  <Avatar profile={peer} size="sm" showPresence />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold truncate">
                        @{peer?.username || 'member'}
                      </span>
                      {last && (
                        <span className="text-[10px] text-[var(--hc-muted)] shrink-0">
                          {timeAgo(last.created_at)}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--hc-muted)] truncate">
                      {last?.content ||
                        (last?.attachment ? `📎 ${last.attachment.name}` : 'Start chatting...')}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Active Chat Thread */}
        <div className="md:col-span-8 bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl flex flex-col overflow-hidden max-h-[560px]">
          {!activePeer ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-[var(--hc-muted)]">
              <p className="text-sm font-semibold text-[var(--hc-text)] mb-1">
                Select a conversation
              </p>
              <p>
                Accept incoming DM requests or chat with Friends with voice notes, files, and calls.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-4 py-3 border-b border-[var(--hc-border)] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectUser(activePeer)}
                  className="flex items-center gap-2.5 text-left cursor-pointer"
                >
                  <Avatar profile={activePeer} size="sm" showPresence />
                  <div>
                    <p className="text-sm font-bold leading-tight">
                      @{activePeer.username}
                    </p>
                    <p className="text-[11px] text-[var(--hc-muted)]">
                      {isActivePeerFriend
                        ? 'Friends • Media & Calls unlocked'
                        : 'Text DM • Become Friends to unlock media & calls'}
                    </p>
                  </div>
                </button>

                {isActivePeerFriend && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setActiveCall({
                          peer: activePeer,
                          kind: 'voice',
                          muted: false,
                          camOff: true,
                        })
                      }
                      title="Voice Call"
                      className="p-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] hover:border-[var(--hc-accent)] text-[var(--hc-accent)] cursor-pointer"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveCall({
                          peer: activePeer,
                          kind: 'video',
                          muted: false,
                          camOff: false,
                        })
                      }
                      title="Video Call"
                      className="p-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] hover:border-[var(--hc-accent)] text-[var(--hc-accent)] cursor-pointer"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Pending DM Request Banner */}
              {hasPendingIncomingFromPeer && (
                <div className="px-4 py-2.5 bg-amber-500/10 border-b border-amber-500/25 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-amber-500">
                    @{activePeer.username} sent you a message request.
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await onRespondRequest(activePeer.id, true);
                        setSubTab('chats');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[var(--hc-accent)] text-white font-semibold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Accept
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await onRespondRequest(activePeer.id, false);
                        onSelectPeer(null);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-rose-500/30 text-rose-500 font-semibold cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" /> Decline
                    </button>
                  </div>
                </div>
              )}

              {/* Messages Stream */}
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {activeMessages.length === 0 && (
                  <p className="text-center text-xs text-[var(--hc-muted)] py-8">
                    Say hi to @{activePeer.username}!
                  </p>
                )}
                {activeMessages.map((m) => {
                  const mine = m.sender_id === currentUser.id;
                  return (
                    <div
                      key={m.id}
                      className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 space-y-1.5 ${
                          mine
                            ? 'bg-[var(--hc-accent)] text-white rounded-br-sm'
                            : 'bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-[var(--hc-text)] rounded-bl-sm'
                        }`}
                      >
                        {m.attachment && (
                          <div>
                            {m.attachment.type === 'image' && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={m.attachment.url}
                                alt={m.attachment.name}
                                className="rounded-xl max-h-56 object-cover"
                              />
                            )}
                            {m.attachment.type === 'video' && (
                              <video
                                controls
                                src={m.attachment.url}
                                className="rounded-xl max-h-56"
                              />
                            )}
                            {m.attachment.type === 'audio' && (
                              <audio
                                controls
                                src={m.attachment.url}
                                className="h-8 w-48"
                              />
                            )}
                            {m.attachment.type === 'file' && (
                              <a
                                href={m.attachment.url}
                                download={m.attachment.name}
                                className="inline-flex items-center gap-1.5 text-xs underline"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                {m.attachment.name}
                              </a>
                            )}
                          </div>
                        )}
                        {m.content && (
                          <p className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                            {m.content}
                          </p>
                        )}
                        <p
                          className={`text-[10px] ${
                            mine ? 'text-white/75 text-right' : 'text-[var(--hc-muted)]'
                          }`}
                        >
                          {timeAgo(m.created_at)}
                          {m.is_request && m.status === 'pending' && mine
                            ? ' • Request sent'
                            : ''}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Upload Status / Error Feedback */}
              {uploading && (
                <div className="px-4 py-2 border-t border-[var(--hc-border)] bg-[var(--hc-accent-soft)] text-[var(--hc-accent)] text-xs font-medium">
                  Uploading attachment...
                </div>
              )}
              {uploadError && (
                <div className="px-4 py-2 border-t border-rose-500/30 bg-rose-500/12 text-rose-500 flex items-center justify-between gap-2 text-xs">
                  <span className="truncate">{uploadError}</span>
                  <button
                    type="button"
                    onClick={() => setUploadError(null)}
                    className="p-0.5 shrink-0 cursor-pointer"
                    aria-label="Dismiss upload error"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Pending Attachment Preview */}
              {pendingAttachment && (
                <div className="px-4 py-2 border-t border-[var(--hc-border)] bg-[var(--hc-surface-2)] flex items-center justify-between text-xs">
                  <span className="truncate">
                    📎 Ready to send: <strong>{pendingAttachment.name}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setPendingAttachment(null)}
                    className="p-1 text-rose-500 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Message Composer */}
              <form
                onSubmit={handleSend}
                className="p-3 border-t border-[var(--hc-border)] flex items-center gap-2"
              >
                {isActivePeerFriend ? (
                  <>
                    <button
                      type="button"
                      onClick={() => imgRef.current?.click()}
                      title="Send image"
                      className="p-2 rounded-xl bg-[var(--hc-surface-2)] text-[var(--hc-muted)] hover:text-[var(--hc-text)] cursor-pointer"
                    >
                      <ImageIcon className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      title="Send file or video"
                      className="p-2 rounded-xl bg-[var(--hc-surface-2)] text-[var(--hc-muted)] hover:text-[var(--hc-text)] cursor-pointer"
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={toggleVoice}
                      title={recording ? `Stop (${recordSecs}s)` : 'Voice note'}
                      className={`p-2 rounded-xl cursor-pointer ${
                        recording
                          ? 'bg-rose-500/15 text-rose-500'
                          : 'bg-[var(--hc-surface-2)] text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
                      }`}
                    >
                      {recording ? (
                        <Square className="w-4 h-4 fill-current" />
                      ) : (
                        <Mic className="w-4 h-4" />
                      )}
                    </button>
                  </>
                ) : (
                  <span
                    title="Media & voice messages unlock once you are Friends"
                    className="p-2 rounded-xl bg-[var(--hc-surface-2)] text-[var(--hc-muted)]"
                  >
                    <Lock className="w-4 h-4" />
                  </span>
                )}

                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={
                    recording
                      ? `Recording voice message (${recordSecs}s)...`
                      : `Message @${activePeer.username}...`
                  }
                  className="flex-1 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
                />
                <button
                  type="submit"
                  disabled={!text.trim() && !pendingAttachment}
                  className="p-2.5 rounded-xl bg-[var(--hc-accent)] text-white disabled:opacity-45 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>

                <input ref={imgRef} type="file" accept="image/*" onChange={handleImagePick} className="hidden" />
                <input ref={fileRef} type="file" onChange={handleFilePick} className="hidden" />
              </form>
            </>
          )}
        </div>
      </div>

      {/* Live Voice / Video Call Modal for Friends */}
      {activeCall && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-3xl bg-[#111522] text-white border border-white/15 p-6 text-center space-y-5 shadow-2xl">
            <span className="inline-block text-[11px] font-semibold uppercase tracking-wider px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400">
              {activeCall.kind === 'video' ? 'Video Call' : 'Voice Call'} • Connected
            </span>

            <div className="flex flex-col items-center gap-3 py-4">
              <Avatar profile={activeCall.peer} size="xl" />
              <div>
                <h3 className="text-lg font-bold">@{activeCall.peer.username}</h3>
                <p className="text-xs text-white/65">
                  {activeCall.kind === 'video' && !activeCall.camOff
                    ? 'Camera active • HydCircle Friends Call'
                    : 'Encrypted audio channel'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={() =>
                  setActiveCall((c) => (c ? { ...c, muted: !c.muted } : null))
                }
                className={`p-3.5 rounded-full cursor-pointer ${
                  activeCall.muted ? 'bg-amber-500 text-black' : 'bg-white/15'
                }`}
              >
                {activeCall.muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {activeCall.kind === 'video' && (
                <button
                  type="button"
                  onClick={() =>
                    setActiveCall((c) => (c ? { ...c, camOff: !c.camOff } : null))
                  }
                  className={`p-3.5 rounded-full cursor-pointer ${
                    activeCall.camOff ? 'bg-amber-500 text-black' : 'bg-white/15'
                  }`}
                >
                  {activeCall.camOff ? (
                    <VideoOff className="w-5 h-5" />
                  ) : (
                    <Video className="w-5 h-5" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setActiveCall(null)}
                className="p-3.5 rounded-full bg-rose-600 hover:bg-rose-700 cursor-pointer"
              >
                <PhoneOff className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
