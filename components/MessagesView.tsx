'use client';

import { Motion } from '@/components/Motion';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Download,
  Image as ImageIcon,
  Info,
  Lock,
  MessageCircle,
  Mic,
  MicOff,
  Paperclip,
  Phone,
  PhoneOff,
  Search,
  Send,
  ShieldBan,
  Square,
  Star,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import GifPickerSheet from '@/components/GifPickerSheet';
import UserAvatar from '@/components/UserAvatar';
import { PRESENCE_OPTIONS } from '@/lib/constants';
import { formatRelativeTime } from '@/lib/feed-utils';
import {
  computeDmThreadAccess,
  deriveFollowSets,
  type DmThreadAccess,
} from '@/lib/follows';
import {
  isSafePersistedMediaUrl,
  MAX_VIDEO_DURATION_SEC,
  normalizeContentType,
  probeVideoDurationSec,
  uploadHydCircleMedia,
  validateMediaFile,
  validateVideoDuration,
} from '@/lib/media';
import { supabase } from '@/lib/supabase';
import { useAppBackLayer } from '@/lib/use-app-history';
import { useLocalIds } from '@/lib/use-local-ids';
import type { Follow, Message, PublicProfile } from '@/lib/types';

interface MessagesViewProps {
  currentUserId: string;
  currentUsername: string;
  profilesById: Record<string, PublicProfile>;
  messages: Message[];
  follows: Follow[];
  blockedIds: string[];
  initialPartnerId?: string | null;
  nowMs: number;
  isLocalPreview?: boolean;
  onMessageSent: (msg: Message) => void;
  onMessagesUpdated: (updated: Message[]) => void;
  onMessagesRemovedForPartner: (partnerId: string) => void;
  onUserBlocked: (blockedUserId: string, blockedUsername: string) => void;
  onOpenUserPopup?: (userId: string) => void;
  onFindFriends?: () => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

interface ThreadSummary {
  partnerId: string;
  partner: PublicProfile | undefined;
  messages: Message[];
  lastMessage: Message | null;
  access: DmThreadAccess;
  isIncomingRequest: boolean;
  unreadCount: number;
}

function subscribeWide(onChange: () => void) {
  const query = window.matchMedia('(min-width: 48rem)');
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

export default function MessagesView({
  currentUserId,
  currentUsername,
  profilesById,
  messages,
  follows,
  blockedIds,
  initialPartnerId = null,
  nowMs,
  isLocalPreview = false,
  onMessageSent,
  onMessagesUpdated,
  onMessagesRemovedForPartner,
  onUserBlocked,
  onOpenUserPopup,
  onFindFriends,
  onNotify,
}: MessagesViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recorderStreamRef = useRef<MediaStream | null>(null);
  const callVideoRef = useRef<HTMLVideoElement | null>(null);
  const callStreamRef = useRef<MediaStream | null>(null);
  const messageListRef = useRef<HTMLDivElement | null>(null);

  const [subTab, setSubTab] = useState<'inbox' | 'requests'>('inbox');
  const [selectedPartnerId, setSelectedPartnerId] = useState<string | null>(
    initialPartnerId
  );
  const [mobileShowThread, setMobileShowThread] = useState<boolean>(
    Boolean(initialPartnerId)
  );
  const wide = useSyncExternalStore(
    subscribeWide, () => window.matchMedia('(min-width: 48rem)').matches, () => false
  );
  const [inboxSearch, setInboxSearch] = useState('');
  const [gifPickerOpen, setGifPickerOpen] = useState(false);

  // Composer state
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [audioSeconds, setAudioSeconds] = useState(0);

  // Friend Details Drawer (Mute, Shared Media, Search, Starred Messages)
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [threadSearch, setThreadSearch] = useState('');
  const [mutedPartners, toggleMute] = useLocalIds('muted_dms', currentUserId);
  const [starredMessageIds, toggleStar] = useLocalIds('starred_dms', currentUserId);

  function toggleMutePartner(partnerId: string, handle: string) {
    if (!toggleMute(partnerId)) {
      onNotify('Could not update muted chats on this device.', 'error');
      return;
    }
    onNotify(
      mutedPartners.has(partnerId)
        ? `Unmuted @${handle}`
        : `Muted notifications for @${handle}`,
      'info'
    );
  }

  function toggleStarMessage(messageId: string) {
    if (!toggleStar(messageId)) {
      onNotify('Could not update starred messages on this device.', 'error');
    }
  }

  // In-page Block modal
  const [confirmBlockPartner, setConfirmBlockPartner] =
    useState<PublicProfile | null>(null);

  // In-page Friend Call modal
  const [activeCall, setActiveCall] = useState<{
    mode: 'voice' | 'video';
    partner: PublicProfile;
  } | null>(null);
  const [callSeconds, setCallSeconds] = useState(0);
  const [micMuted, setMicMuted] = useState(false);
  const [cameraMuted, setCameraMuted] = useState(false);
  const [callMediaNotice, setCallMediaNotice] = useState('');

  const blockedSet = useMemo(() => new Set(blockedIds), [blockedIds]);

  const { acceptedFollowingIds, acceptedFollowerIds } = useMemo(
    () => deriveFollowSets(follows, currentUserId, blockedSet),
    [blockedSet, currentUserId, follows]
  );

  // Sync external `initialPartnerId` selection
  const [lastSyncedInitialId, setLastSyncedInitialId] = useState<string | null>(
    initialPartnerId
  );
  if (initialPartnerId && initialPartnerId !== lastSyncedInitialId) {
    setLastSyncedInitialId(initialPartnerId);
    setSelectedPartnerId(initialPartnerId);
    setMobileShowThread(true);
    const partnerMsgs = messages.filter(
      (m) =>
        (m.sender_id === currentUserId &&
          m.recipient_id === initialPartnerId) ||
        (m.sender_id === initialPartnerId && m.recipient_id === currentUserId)
    );
    const accessForInitial = computeDmThreadAccess({
      currentUserId,
      partnerId: initialPartnerId,
      threadMessages: partnerMsgs,
      acceptedFollowingIds,
      acceptedFollowerIds,
    });
    setSubTab(accessForInitial.isIncomingRequest ? 'requests' : 'inbox');
  }

  const threads = useMemo(() => {
    const grouped = new Map<string, Message[]>();
    for (const m of messages) {
      if (m.sender_id !== currentUserId && m.recipient_id !== currentUserId) {
        continue;
      }
      const partnerId =
        m.sender_id === currentUserId ? m.recipient_id : m.sender_id;
      if (blockedSet.has(partnerId)) continue;
      const arr = grouped.get(partnerId) ?? [];
      arr.push(m);
      grouped.set(partnerId, arr);
    }

    // Ensure selected partner appears even before first message is sent
    if (
      selectedPartnerId &&
      selectedPartnerId !== currentUserId &&
      !blockedSet.has(selectedPartnerId) &&
      !grouped.has(selectedPartnerId)
    ) {
      grouped.set(selectedPartnerId, []);
    }

    const summaries: ThreadSummary[] = [];
    for (const [partnerId, list] of grouped.entries()) {
      const sorted = [...list].sort(
        (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)
      );
      const access = computeDmThreadAccess({
        currentUserId,
        partnerId,
        threadMessages: sorted,
        acceptedFollowingIds,
        acceptedFollowerIds,
      });
      const unreadCount = sorted.filter(
        (m) => m.recipient_id === currentUserId && !m.read_at
      ).length;

      summaries.push({
        partnerId,
        partner: profilesById[partnerId],
        messages: sorted,
        lastMessage: sorted[sorted.length - 1] ?? null,
        access,
        isIncomingRequest: access.isIncomingRequest,
        unreadCount,
      });
    }

    summaries.sort((a, b) => {
      const tA = a.lastMessage ? Date.parse(a.lastMessage.created_at) : nowMs;
      const tB = b.lastMessage ? Date.parse(b.lastMessage.created_at) : nowMs;
      return tB - tA;
    });

    return summaries;
  }, [
    acceptedFollowerIds,
    acceptedFollowingIds,
    blockedSet,
    currentUserId,
    messages,
    nowMs,
    profilesById,
    selectedPartnerId,
  ]);

  const inboxThreads = useMemo(
    () => threads.filter((t) => !t.isIncomingRequest),
    [threads]
  );
  const requestThreads = useMemo(
    () => threads.filter((t) => t.isIncomingRequest),
    [threads]
  );

  const visibleList = subTab === 'inbox' ? inboxThreads : requestThreads;
  const searchedList = useMemo(() => {
    const query = inboxSearch.trim().toLowerCase().replace(/^@/, '');
    if (!query) return visibleList;
    return visibleList.filter((t) => {
      const handle = (t.partner?.username ?? '').toLowerCase();
      const preview = (t.lastMessage?.content ?? '').toLowerCase();
      return handle.includes(query) || preview.includes(query);
    });
  }, [inboxSearch, visibleList]);

  const activePartnerId =
    selectedPartnerId && !blockedSet.has(selectedPartnerId)
      ? selectedPartnerId
      : visibleList[0]?.partnerId ?? null;

  const activeThread =
    threads.find((t) => t.partnerId === activePartnerId) ?? null;
  const activePartner = activePartnerId
    ? profilesById[activePartnerId]
    : undefined;
  const canSendRichMedia = Boolean(activeThread?.access.canSendRichMedia);

  // Mark unread incoming messages as read when viewing thread in Inbox
  useEffect(() => {
    if (!activeThread || activeThread.isIncomingRequest) return;
    if (!mobileShowThread && !messageListRef.current?.getClientRects().length) return;
    const unreadIncoming = activeThread.messages.filter(
      (m) => m.recipient_id === currentUserId && !m.read_at
    );
    if (unreadIncoming.length === 0) return;

    const readIso = new Date().toISOString();
    const timer = window.setTimeout(() => {
      onMessagesUpdated(
        unreadIncoming.map((m) => ({ ...m, read_at: readIso }))
      );
      if (!isLocalPreview) {
        const ids = unreadIncoming.map((m) => m.id);
        void supabase
          .from('messages')
          .update({ read_at: readIso })
          .in('id', ids)
          .then(({ error }) => {
            if (error) onNotify(error.message, 'error');
          });
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    activeThread,
    currentUserId,
    isLocalPreview,
    mobileShowThread,
    onMessagesUpdated,
    onNotify,
  ]);

  const lastThreadMessage =
    activeThread && activeThread.messages.length > 0
      ? activeThread.messages[activeThread.messages.length - 1]
      : null;
  const lastThreadMessageKey = lastThreadMessage
    ? `${lastThreadMessage.id}:${lastThreadMessage.created_at}:${lastThreadMessage.media_url ?? ''}`
    : '';

  useEffect(() => {
    const list = messageListRef.current;
    if (!list) return;
    const frame = window.requestAnimationFrame(() => {
      list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activePartnerId, lastThreadMessageKey, mobileShowThread]);

  useEffect(() => {
    if (!recordingAudio) return;
    const timer = window.setInterval(() => {
      setAudioSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recordingAudio]);

  const stopCallTracks = useCallback(() => {
    if (callStreamRef.current) {
      callStreamRef.current.getTracks().forEach((t) => t.stop());
      callStreamRef.current = null;
    }
    if (callVideoRef.current) {
      callVideoRef.current.srcObject = null;
    }
  }, []);

  const endActiveCall = useCallback(() => {
    stopCallTracks();
    setActiveCall(null);
    setCallSeconds(0);
    setMicMuted(false);
    setCameraMuted(false);
    setCallMediaNotice('');
  }, [stopCallTracks]);

  useAppBackLayer({
    kind: 'chat-thread',
    active: mobileShowThread,
    onClose: () => {
      setMobileShowThread(false);
      setGifPickerOpen(false);
    },
  });
  useAppBackLayer({
    kind: 'chat-details',
    active: detailsOpen,
    onClose: () => setDetailsOpen(false),
  });
  useAppBackLayer({
    kind: 'chat-block',
    active: Boolean(confirmBlockPartner),
    onClose: () => setConfirmBlockPartner(null),
  });
  useAppBackLayer({
    kind: 'chat-call',
    active: Boolean(activeCall),
    onClose: endActiveCall,
  });

  useEffect(() => {
    if (!confirmBlockPartner && !activeCall && !detailsOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      if (confirmBlockPartner) {
        setConfirmBlockPartner(null);
      } else if (activeCall) {
        endActiveCall();
      } else {
        setDetailsOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeCall, confirmBlockPartner, detailsOpen, endActiveCall]);

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      recorderStreamRef.current?.getTracks().forEach((t) => t.stop());
      stopCallTracks();
    };
  }, [stopCallTracks]);

  // Call duration timer & local preview stream
  useEffect(() => {
    if (!activeCall) return;
    const timer = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);

    let cancelled = false;
    async function initLocalCallMedia() {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCallMediaNotice('Microphone/camera hardware unavailable locally.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: activeCall?.mode === 'video',
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        callStreamRef.current = stream;
        if (activeCall?.mode === 'video' && callVideoRef.current) {
          callVideoRef.current.srcObject = stream;
          await callVideoRef.current.play().catch(() => {});
        }
      } catch {
        if (!cancelled) {
          setCallMediaNotice(
            'Camera/microphone permission not granted — preview muted.'
          );
        }
      }
    }

    void initLocalCallMedia();

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      stopCallTracks();
    };
  }, [activeCall, stopCallTracks]);

  function toggleCallMic() {
    const nextMuted = !micMuted;
    setMicMuted(nextMuted);
    callStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
  }

  function toggleCallCamera() {
    const nextMuted = !cameraMuted;
    setCameraMuted(nextMuted);
    callStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
  }

  async function sendDirectMessage(params: {
    text: string;
    mediaUrl?: string | null;
    mediaType?: string | null;
  }): Promise<boolean> {
    if (!activePartnerId || !activeThread) return false;
    if (activeThread.isIncomingRequest) {
      onNotify('Accept this message request first to reply.', 'info');
      return false;
    }
    if (activeThread.access.outgoingInvitePending) {
      onNotify(
        'You can send 1 message invite until the recipient accepts.',
        'info'
      );
      return false;
    }
    if (params.mediaUrl && !activeThread.access.canSendRichMedia) {
      onNotify(
        'Attachments unlock once your message request is accepted.',
        'error'
      );
      return false;
    }

    const cleanText = params.text.trim();
    if (!cleanText && !params.mediaUrl) return false;

    const shouldBeRequest = activeThread.access.shouldSendAsRequest;
    const nowIso = new Date().toISOString();

    if (isLocalPreview) {
      const localMsg: Message = {
        id: `local-msg-${crypto.randomUUID()}`,
        sender_id: currentUserId,
        recipient_id: activePartnerId,
        content: cleanText,
        media_url: params.mediaUrl ?? null,
        media_type: params.mediaType ?? null,
        is_request: shouldBeRequest,
        read_at: null,
        created_at: nowIso,
      };
      onMessageSent(localMsg);
      setDraft('');
      if (shouldBeRequest) {
        onNotify(
          `Message request sent to @${activePartner?.username || 'member'}.`,
          'info'
        );
      }
      return true;
    }

    setSending(true);
    const { data, error } = await supabase
      .from('messages')
      .insert({
        sender_id: currentUserId,
        recipient_id: activePartnerId,
        content: cleanText,
        media_url: params.mediaUrl ?? null,
        media_type: params.mediaType ?? null,
        is_request: shouldBeRequest,
      })
      .select('*')
      .single();
    setSending(false);

    if (error || !data) {
      onNotify(error?.message || 'Failed to send message.', 'error');
      return false;
    }

    const created = data as Message;
    onMessageSent(created);
    setDraft('');
    if (created.is_request) {
      onNotify(
        `Message request sent to @${activePartner?.username || 'member'}.`,
        'info'
      );
    }
    return true;
  }

  async function handleSelectGif(gifUrl: string) {
    if (!activePartnerId || !activeThread) return;
    if (!canSendRichMedia) {
      onNotify(
        'GIFs unlock once your message request is accepted.',
        'error'
      );
      return;
    }
    const sent = await sendDirectMessage({
      text: '',
      mediaUrl: gifUrl,
      mediaType: 'image/gif',
    });
    if (sent) {
      setGifPickerOpen(false);
      onNotify('GIF sent!', 'success');
    }
  }

  async function handleAttachmentUpload(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activePartnerId || !canSendRichMedia) return;

    setUploadingMedia(true);
    try {
      let persistedUrl = '';
      let cleanMime = normalizeContentType(file.type, file.name);

      const fileCheck = validateMediaFile(file, file.name, cleanMime);
      if (!fileCheck.ok) {
        throw new Error(fileCheck.error);
      }

      if (cleanMime.startsWith('video/')) {
        const durSec = await probeVideoDurationSec(file);
        const durCheck = validateVideoDuration(durSec, MAX_VIDEO_DURATION_SEC);
        if (!durCheck.ok) {
          throw new Error(durCheck.error);
        }
      }

      if (isLocalPreview) {
        persistedUrl = URL.createObjectURL(file);
      } else {
        const uploaded = await uploadHydCircleMedia({
          file,
          filename: file.name,
          folder: 'dms',
          userId: currentUserId,
          contentType: cleanMime,
          skipDurationCheck: true,
        });
        persistedUrl = uploaded.url;
        cleanMime = uploaded.contentType;
      }

      if (
        !isSafePersistedMediaUrl(persistedUrl, {
          allowBlobUrl: isLocalPreview,
        })
      ) {
        throw new Error('Attachment URL invalid.');
      }

      const sent = await sendDirectMessage({
        text: draft || file.name,
        mediaUrl: persistedUrl,
        mediaType: cleanMime,
      });
      if (sent) onNotify('Sent attachment!', 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to send attachment.',
        'error'
      );
    } finally {
      setUploadingMedia(false);
    }
  }

  async function startAudioNote() {
    if (!canSendRichMedia || !activePartnerId) return;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      onNotify('Microphone recording is not available in this browser.', 'error');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recorderStreamRef.current = stream;
      const mime = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        recorderStreamRef.current = null;
        setRecordingAudio(false);

        const cleanMime = normalizeContentType(
          recorder.mimeType || 'audio/webm',
          'voice.webm'
        );
        const blob = new Blob(chunks, { type: cleanMime });
        if (blob.size <= 0) return;

        setUploadingMedia(true);
        try {
          let url = '';
          if (isLocalPreview) {
            url = await new Promise<string>((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => resolve(String(r.result ?? ''));
              r.onerror = () => reject(new Error('Failed to encode audio.'));
              r.readAsDataURL(blob);
            });
          } else {
            const uploaded = await uploadHydCircleMedia({
              file: blob,
              filename: 'dm-voice.webm',
              folder: 'dms',
              userId: currentUserId,
              contentType: cleanMime,
            });
            url = uploaded.url;
          }
          const sent = await sendDirectMessage({
            text: 'Voice message',
            mediaUrl: url,
            mediaType: cleanMime,
          });
          if (sent) onNotify('Voice message sent!', 'success');
        } catch (err) {
          onNotify(
            err instanceof Error ? err.message : 'Failed to send voice note.',
            'error'
          );
        } finally {
          setUploadingMedia(false);
        }
      };

      setAudioSeconds(0);
      recorderRef.current = recorder;
      recorder.start();
      setRecordingAudio(true);
    } catch {
      onNotify('Microphone permission denied.', 'error');
    }
  }

  function stopAudioNote() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }

  async function handleAcceptRequest(thread: ThreadSummary) {
    const incomingIds = thread.messages
      .filter((m) => m.recipient_id === currentUserId && m.is_request)
      .map((m) => m.id);

    const readIso = new Date().toISOString();
    const updated = thread.messages.map((m) =>
      incomingIds.includes(m.id)
        ? { ...m, is_request: false, read_at: readIso }
        : m
    );
    onMessagesUpdated(updated);
    setSubTab('inbox');
    setSelectedPartnerId(thread.partnerId);

    if (!isLocalPreview && incomingIds.length > 0) {
      const { error } = await supabase
        .from('messages')
        .update({ is_request: false, read_at: readIso })
        .in('id', incomingIds);
      if (error) {
        onNotify(error.message, 'error');
        return;
      }
    }

    onNotify(
      `Moved @${thread.partner?.username || 'member'} to your Inbox!`,
      'success'
    );
  }

  async function handleDeclineRequest(thread: ThreadSummary) {
    if (!isLocalPreview) {
      const ids = thread.messages.map((m) => m.id);
      if (ids.length > 0) {
        const { error } = await supabase
          .from('messages')
          .delete()
          .in('id', ids);
        if (error) {
          onNotify(error.message, 'error');
          return;
        }
      }
    }
    onMessagesRemovedForPartner(thread.partnerId);
    setSelectedPartnerId(null);
    setMobileShowThread(false);
    onNotify('Message request declined.', 'info');
  }

  async function handleBlockFromDm() {
    if (!confirmBlockPartner) return;
    const target = confirmBlockPartner;

    if (!isLocalPreview) {
      const { error } = await supabase.from('blocks').upsert(
        {
          blocker_id: currentUserId,
          blocked_id: target.id,
        },
        { onConflict: 'blocker_id,blocked_id' }
      );
      if (error) {
        onNotify(error.message, 'error');
        return;
      }
    }

    setConfirmBlockPartner(null);
    setSelectedPartnerId(null);
    setMobileShowThread(false);
    onUserBlocked(target.id, target.username);
  }

  function formatDuration(sec: number): string {
    const mins = String(Math.floor(sec / 60)).padStart(2, '0');
    const rem = String(sec % 60).padStart(2, '0');
    return `${mins}:${rem}`;
  }

  return (
    <section className="flex h-[calc(100dvh-5rem)] w-full flex-col overflow-hidden bg-[var(--bg)] text-[var(--text)] md:h-[calc(100dvh-9.5rem)] md:min-h-[540px] md:max-h-[780px] md:rounded-2xl md:border md:border-[var(--border)] md:bg-[var(--surface)] md:shadow-xs">
      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[300px_1fr]">
        {/* Left Pane: Full-Screen Instagram-style Inbox / Requests */}
        <div
          data-pushed={mobileShowThread || undefined}
          inert={!wide && mobileShowThread}
          className="cc-inbox flex min-h-0 flex-col overflow-hidden md:border-r md:border-[var(--border)]"
        >
          <div className="shrink-0 border-b border-[var(--border)] bg-[var(--bg)] px-4 pt-[env(safe-area-inset-top)] md:bg-transparent">
            <div className="flex items-center justify-between gap-2 pb-2.5 pt-3">
              <h1 className="truncate text-xl font-extrabold tracking-tight text-[var(--text)]">
                @{currentUsername}
              </h1>
            </div>

            {/* Dark rounded pill search bar */}
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={inboxSearch}
                onChange={(e) => setInboxSearch(e.target.value)}
                placeholder="Search messages..."
                aria-label="Search messages"
                className="min-h-[42px] w-full rounded-full border border-[var(--border)] bg-[var(--surface-2)] pl-10 pr-4 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none transition focus:border-[var(--accent)] sm:text-sm"
              />
            </div>

            {/* Clean underline Inbox | Requests tabs */}
            <div
              role="tablist"
              aria-label="Direct message folders"
              className="flex items-center gap-6"
            >
              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'inbox'}
                onClick={() => {
                  setSubTab('inbox');
                  setSelectedPartnerId(inboxThreads[0]?.partnerId ?? null);
                }}
                className={`relative min-h-[40px] pb-0.5 text-sm font-bold transition cursor-pointer ${
                  subTab === 'inbox'
                    ? 'text-[var(--text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Inbox ({inboxThreads.length})
                {subTab === 'inbox' && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--text)]" />
                )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'requests'}
                onClick={() => {
                  setSubTab('requests');
                  setSelectedPartnerId(requestThreads[0]?.partnerId ?? null);
                }}
                className={`relative min-h-[40px] pb-0.5 text-sm font-bold transition cursor-pointer ${
                  subTab === 'requests'
                    ? 'text-[var(--text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Requests ({requestThreads.length})
                {subTab === 'requests' && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--text)]" />
                )}
              </button>
            </div>
          </div>

          <div key={subTab} className="cc-tab flex-1 overflow-y-auto divide-y divide-[var(--border)] bg-[var(--bg)] md:bg-transparent">
            {searchedList.length === 0 ? (
              <div className="space-y-2 p-6 text-center">
                <MessageCircle className="mx-auto h-6 w-6 text-[var(--text-muted)]" />
                <p className="text-sm font-bold text-[var(--text)]">
                  {inboxSearch.trim()
                    ? 'No conversations found'
                    : subTab === 'inbox'
                      ? 'Your Inbox is empty'
                      : 'No pending Message Requests'}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {inboxSearch.trim()
                    ? 'Try a different @username or keyword.'
                    : subTab === 'inbox'
                      ? 'Tap Message on any member in Discover People to start chatting.'
                      : "Messages from people you don't follow appear here first."}
                </p>
                {!inboxSearch.trim() && subTab === 'inbox' && onFindFriends && (
                  <button
                    type="button"
                    onClick={onFindFriends}
                    className="mt-1 inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3.5 text-xs font-bold text-[var(--accent-text)] hover:opacity-90 cursor-pointer"
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Discover People</span>
                  </button>
                )}
              </div>
            ) : (
              searchedList.map((t) => {
                const handle = t.partner?.username || 'member';
                const active = t.partnerId === activePartnerId;
                const presenceOpt =
                  PRESENCE_OPTIONS.find((p) => p.id === t.partner?.presence) ??
                  PRESENCE_OPTIONS[2];
                const previewText =
                  t.lastMessage?.media_type === 'image/gif'
                    ? t.lastMessage.content || 'GIF'
                    : t.lastMessage?.content ||
                      (t.lastMessage?.media_url
                        ? 'Sent an attachment'
                        : 'Start conversation');

                return (
                  <button
                    key={t.partnerId}
                    type="button"
                    onClick={() => {
                      setSelectedPartnerId(t.partnerId);
                      setMobileShowThread(true);
                      setGifPickerOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-soft)]/60'
                        : 'hover:bg-[var(--surface-2)]/70'
                    }`}
                  >
                    <span className="relative shrink-0">
                      <UserAvatar
                        avatarUrl={t.partner?.avatar_url}
                        avatarIcon={t.partner?.avatar_icon}
                        username={handle}
                        size="3xl"
                      />
                      <span
                        className={`absolute bottom-0 right-0 h-3 w-3 rounded-full ring-2 ring-[var(--bg)] md:ring-[var(--surface)] ${presenceOpt.dotClass}`}
                      />
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-extrabold text-[var(--text)]">
                        @{handle}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                        {previewText}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      {t.lastMessage && (
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {formatRelativeTime(t.lastMessage.created_at, nowMs)}
                        </span>
                      )}
                      <div className="flex items-center gap-1.5">
                        {mutedPartners.has(t.partnerId) && (
                          <BellOff
                            aria-label="Muted"
                            className="h-3.5 w-3.5 text-[var(--text-muted)]"
                          />
                        )}
                        {t.unreadCount > 0 && (
                          <span
                            aria-label={`${t.unreadCount} unread`}
                            className="h-2.5 w-2.5 rounded-full bg-blue-500"
                          />
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Full-Screen Active Conversation Thread */}
        <Motion kind="screen">{(mobileShowThread || wide) && (
        <div className="cc-panel cc-thread fixed inset-0 z-50 flex h-[100dvh] min-w-0 flex-col bg-[var(--bg)] md:static md:z-auto md:h-auto">
          {!activePartnerId || !activeThread ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center space-y-2.5">
              <MessageCircle className="h-9 w-9 text-[var(--accent-text)]" />
              <p className="text-sm font-bold text-[var(--text)]">
                Select a conversation
              </p>
              <p className="max-w-xs text-xs text-[var(--text-muted)]">
                Mutual followers and accepted chats unlock photos, files, voice
                notes, and calls. Messages from people you don&apos;t follow
                land safely in Requests until you accept.
              </p>
              {onFindFriends && (
                <button
                  type="button"
                  onClick={onFindFriends}
                  className="mt-1 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-4 text-xs font-bold text-[var(--accent-text)] hover:opacity-90 cursor-pointer"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>Discover People</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Sticky Thread Header */}
              <div className="sticky top-0 z-20 flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg)]/95 px-3 pb-2.5 pt-[env(safe-area-inset-top)] backdrop-blur-md md:bg-[var(--surface)]/95 md:px-4">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    aria-label="Back to conversations"
                    onClick={() => {
                      setMobileShowThread(false);
                      setGifPickerOpen(false);
                    }}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text)] transition hover:bg-[var(--surface-2)] md:hidden cursor-pointer"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      activePartner && onOpenUserPopup?.(activePartner.id)
                    }
                    className="flex min-w-0 items-center gap-2.5 text-left cursor-pointer"
                  >
                    <span className="relative shrink-0">
                      <UserAvatar
                        avatarUrl={activePartner?.avatar_url}
                        avatarIcon={activePartner?.avatar_icon}
                        username={activePartner?.username}
                        size="md"
                      />
                      <span
                        className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--bg)] md:ring-[var(--surface)] ${
                          (PRESENCE_OPTIONS.find(
                            (p) => p.id === activePartner?.presence
                          ) ?? PRESENCE_OPTIONS[2]).dotClass
                        }`}
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-[var(--text)]">
                        @{activePartner?.username || 'member'}
                      </p>
                      <p
                        className={`truncate text-[11px] ${
                          activePartner?.presence === 'online'
                            ? 'font-semibold text-emerald-400'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {activePartner?.presence === 'online'
                          ? 'Active now'
                          : activePartner?.presence
                            ? activePartner.presence.charAt(0).toUpperCase() +
                              activePartner.presence.slice(1)
                            : 'Offline'}
                      </p>
                    </div>
                  </button>
                </div>

                {/* Right-aligned Call, Video, Info (i) */}
                <div className="flex shrink-0 items-center gap-1">
                  {canSendRichMedia && activePartner && (
                    <>
                      <button
                        type="button"
                        aria-label="Start voice call"
                        title="Call"
                        onClick={() =>
                          setActiveCall({
                            mode: 'voice',
                            partner: activePartner,
                          })
                        }
                        className="inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-full px-2 text-[11px] font-bold text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
                      >
                        <Phone className="h-4 w-4" />
                        <span className="hidden sm:inline">Call</span>
                      </button>

                      <button
                        type="button"
                        aria-label="Start video call"
                        title="Video"
                        onClick={() =>
                          setActiveCall({
                            mode: 'video',
                            partner: activePartner,
                          })
                        }
                        className="inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-full px-2 text-[11px] font-bold text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
                      >
                        <Video className="h-4 w-4" />
                        <span className="hidden sm:inline">Video</span>
                      </button>
                    </>
                  )}

                  {activePartner && (
                    <button
                      type="button"
                      aria-label="Conversation details"
                      title="Info"
                      onClick={() => {
                        setThreadSearch('');
                        setDetailsOpen(true);
                      }}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
                    >
                      <Info className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Incoming Request Context Pill */}
              {activeThread.isIncomingRequest && (
                <div className="flex items-center gap-2 border-b border-[var(--border)] bg-[var(--surface-2)]/70 px-4 py-2.5 text-[11px] text-[var(--text-muted)]">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" />
                  <span>
                    Message request from{' '}
                    <strong className="text-[var(--text)]">
                      @{activePartner?.username || 'member'}
                    </strong>{' '}
                    — they won&apos;t see Seen receipts until you tap{' '}
                    <strong className="text-[var(--text)]">Accept</strong>.
                  </span>
                </div>
              )}

              {/* Outgoing 1-Message Invite Info Banner (before sending first invite) */}
              {!activeThread.isIncomingRequest &&
                activeThread.access.shouldSendAsRequest &&
                !activeThread.access.outgoingInvitePending && (
                  <div className="flex items-center gap-2 border-b border-[var(--border)] bg-[var(--surface-2)]/65 px-4 py-2 text-[11px] text-[var(--text-muted)]">
                    <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" />
                    <span>
                      @{activePartner?.username || 'member'} doesn&apos;t follow
                      you yet — you can send 1 text message invite until they
                      accept.
                    </span>
                  </div>
                )}

              {/* Message Bubbles */}
              <div
                ref={messageListRef}
                className="flex-1 overflow-y-auto px-3.5 py-4 space-y-2.5"
              >
                {activeThread.messages.length === 0 ? (
                  <p className="py-10 text-center text-xs text-[var(--text-muted)]">
                    Say hello to @{activePartner?.username || 'member'}!
                  </p>
                ) : (
                  activeThread.messages.map((m) => {
                    const mine = m.sender_id === currentUserId;
                    const isStarred = starredMessageIds.has(m.id);
                    const isGifMessage = Boolean(
                      m.media_url &&
                        (m.media_type === 'image/gif' ||
                          /\.gif(?:[?#]|$)/i.test(m.media_url))
                    );
                    const bubbleTone = mine
                      ? 'rounded-br-md bg-blue-600 text-white'
                      : 'rounded-bl-md border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]';
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${
                          mine ? 'items-end' : 'items-start'
                        }`}
                      >
                        {m.content && (
                          <div
                            className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm ${bubbleTone}`}
                          >
                            <p className="whitespace-pre-wrap break-words leading-relaxed">
                              {m.content}
                            </p>
                          </div>
                        )}

                        {m.media_url && isGifMessage && (
                          <div
                            className={`overflow-hidden rounded-2xl border ${
                              mine
                                ? 'border-blue-500/40'
                                : 'border-[var(--border)]'
                            } ${m.content ? 'mt-2' : ''}`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={m.media_url}
                              alt="GIF"
                              className="block h-auto max-h-64 w-auto max-w-full object-contain"
                            />
                          </div>
                        )}

                        {m.media_url && !isGifMessage && (
                          <div
                            className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm space-y-2 ${bubbleTone}`}
                          >
                            {m.media_type?.startsWith('image/') && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={m.media_url}
                                alt="Chat attachment"
                                className="max-h-56 rounded-xl object-contain"
                              />
                            )}

                            {m.media_type?.startsWith('video/') && (
                              <video
                                src={m.media_url}
                                controls
                                playsInline
                                className="max-h-56 rounded-xl bg-black object-contain"
                              />
                            )}

                            {m.media_type?.startsWith('audio/') && (
                              <audio
                                controls
                                src={m.media_url}
                                className="h-9 w-52 max-w-full"
                              />
                            )}

                            {!m.media_type?.startsWith('image/') &&
                              !m.media_type?.startsWith('video/') &&
                              !m.media_type?.startsWith('audio/') && (
                                <a
                                  href={m.media_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-black/20 px-2.5 py-1 text-xs font-bold underline"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  <span>Open file</span>
                                </a>
                              )}
                          </div>
                        )}

                        <div className="mt-1 flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                          <button
                            type="button"
                            aria-label={isStarred ? 'Unstar message' : 'Star message'}
                            onClick={() => toggleStarMessage(m.id)}
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition cursor-pointer ${
                              isStarred
                                ? 'text-amber-400'
                                : 'hover:text-amber-400 focus-visible:text-amber-400'
                            }`}
                          >
                            <Star className={`h-3.5 w-3.5 ${isStarred ? 'fill-current' : ''}`} />
                          </button>
                          <span>{formatRelativeTime(m.created_at, nowMs)}</span>
                          {mine &&
                            (!m.is_request && m.read_at ? (
                              <span className="inline-flex items-center gap-0.5 text-blue-400">
                                <CheckCheck className="h-3 w-3" />
                                <span>Read</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5">
                                <Check className="h-3 w-3" />
                                <span>
                                  {m.is_request ? 'Invite sent' : 'Sent'}
                                </span>
                              </span>
                            ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Bottom Bar: Incoming Request Actions | Outgoing 1-Invite Notice | Chat Composer */}
              {activeThread.isIncomingRequest ? (
                <div
                  data-testid="dm-request-action-bar"
                  className="shrink-0 border-t border-[var(--border)] bg-[var(--bg)] px-3.5 pt-3 space-y-2.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] md:bg-[var(--surface)]"
                >
                  <p className="text-center text-[11px] text-[var(--text-muted)]">
                    Accept message request from{' '}
                    <strong className="text-[var(--text)]">
                      @{activePartner?.username || 'member'}
                    </strong>
                    ? They won&apos;t see Seen receipts until you accept.
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (activePartner) {
                          setConfirmBlockPartner(activePartner);
                        }
                      }}
                      className="min-h-[40px] rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-extrabold text-[var(--danger)] transition hover:bg-rose-500/15 cursor-pointer"
                    >
                      Block
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeclineRequest(activeThread)}
                      className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold text-[var(--text)] transition hover:border-[var(--text)]/35 cursor-pointer"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleAcceptRequest(activeThread)}
                      className="min-h-[40px] rounded-xl bg-[var(--accent)] px-3 text-xs font-extrabold text-[var(--accent-contrast)] transition hover:opacity-95 cursor-pointer"
                    >
                      Accept
                    </button>
                  </div>
                </div>
              ) : activeThread.access.outgoingInvitePending ? (
                <div
                  data-testid="dm-invite-pending-notice"
                  className="shrink-0 border-t border-[var(--border)] bg-[var(--bg)] px-4 py-3.5 text-center pb-[max(0.875rem,env(safe-area-inset-bottom))] md:bg-[var(--surface)]"
                >
                  <p className="text-xs font-semibold text-[var(--text-muted)]">
                    Message request sent — you can chat freely once @
                    {activePartner?.username || 'member'} accepts.
                  </p>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendDirectMessage({ text: draft });
                  }}
                  className="shrink-0 border-t border-[var(--border)] bg-[var(--bg)] px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:bg-[var(--surface)]"
                >
                  <div className="flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-1.5 shadow-xs">
                    {canSendRichMedia && (
                      <>
                        <input
                          ref={fileInputRef}
                          type="file"
                          onChange={(e) => void handleAttachmentUpload(e)}
                          className="hidden"
                        />
                        <button
                          type="button"
                          aria-label="Attach photo, video, or file"
                          disabled={uploadingMedia || recordingAudio}
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface)] hover:text-[var(--text)] disabled:opacity-50 cursor-pointer"
                        >
                          <Paperclip className="h-4 w-4" />
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      aria-label={
                        canSendRichMedia
                          ? 'Open GIF picker'
                          : 'GIFs locked until message request is accepted'
                      }
                      title={
                        canSendRichMedia
                          ? 'Send a GIF'
                          : 'GIFs unlock once your message request is accepted'
                      }
                      disabled={
                        !canSendRichMedia || uploadingMedia || recordingAudio
                      }
                      onClick={() => setGifPickerOpen(true)}
                      className="inline-flex h-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 text-[11px] font-extrabold tracking-wide text-[var(--text)] transition hover:border-[var(--accent)] disabled:opacity-40 disabled:hover:border-[var(--border)] cursor-pointer disabled:cursor-not-allowed"
                    >
                      GIF
                    </button>

                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder={
                        activeThread.access.shouldSendAsRequest
                          ? `Send 1 message invite to @${activePartner?.username || 'member'}...`
                          : 'Message...'
                      }
                      aria-label="Message"
                      className="min-h-[38px] min-w-0 flex-1 bg-transparent px-1.5 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none"
                    />

                    {recordingAudio ? (
                      <button
                        type="button"
                        onClick={stopAudioNote}
                        className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-rose-600 px-3 text-xs font-bold text-white cursor-pointer"
                      >
                        <Square className="h-3.5 w-3.5" />
                        <span>{audioSeconds}s</span>
                      </button>
                    ) : canSendRichMedia ? (
                      <button
                        type="button"
                        aria-label="Record voice message"
                        disabled={uploadingMedia}
                        onClick={() => void startAudioNote()}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface)] hover:text-[var(--text)] disabled:opacity-50 cursor-pointer"
                      >
                        <Mic className="h-4 w-4" />
                      </button>
                    ) : null}

                    <button
                      type="submit"
                      disabled={sending || uploadingMedia || !draft.trim()}
                      aria-label="Send message"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white transition hover:bg-blue-500 disabled:opacity-40 cursor-pointer"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
        )}</Motion>
      </div>

      {/* Option G Friend Details Modal (Call, Video, Mute, Shared Media, Search, Starred) */}
      <Motion kind="modal">{detailsOpen && activePartner && activeThread && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Details for @${activePartner.username}`}
          onClick={() => setDetailsOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[var(--text)]">
                Chat Details
              </h3>
              <button
                type="button"
                aria-label="Close friend details"
                onClick={() => setDetailsOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col items-center text-center space-y-2">
              <UserAvatar
                avatarUrl={activePartner.avatar_url}
                avatarIcon={activePartner.avatar_icon}
                username={activePartner.username}
                size="xl"
              />
              <div>
                <p className="text-base font-extrabold text-[var(--text)]">
                  @{activePartner.username}
                </p>
                <p className="text-xs capitalize text-[var(--text-muted)]">
                  {activePartner.presence === 'online'
                    ? 'Active now'
                    : activePartner.presence}
                </p>
              </div>
            </div>

            {/* Quick Actions: Call, Video, Mute */}
            <div className="grid grid-cols-3 gap-2">
              {canSendRichMedia && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setDetailsOpen(false);
                      setActiveCall({ mode: 'voice', partner: activePartner });
                    }}
                    className="flex flex-col items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] py-3 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    <Phone className="h-4 w-4 text-[var(--accent-text)]" />
                    <span>Call</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDetailsOpen(false);
                      setActiveCall({ mode: 'video', partner: activePartner });
                    }}
                    className="flex flex-col items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] py-3 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    <Video className="h-4 w-4 text-[var(--accent-text)]" />
                    <span>Video</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() =>
                  toggleMutePartner(activePartner.id, activePartner.username)
                }
                className={`flex flex-col items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] py-3 text-xs font-bold hover:border-[var(--accent)] cursor-pointer ${
                  !canSendRichMedia ? 'col-span-3' : ''
                } ${
                  mutedPartners.has(activePartner.id)
                    ? 'text-[var(--accent-text)]'
                    : 'text-[var(--text)]'
                }`}
              >
                {mutedPartners.has(activePartner.id) ? (
                  <>
                    <BellOff className="h-4 w-4" />
                    <span>Muted</span>
                  </>
                ) : (
                  <>
                    <Bell className="h-4 w-4" />
                    <span>Mute</span>
                  </>
                )}
              </button>
            </div>

            {/* Search in Conversation */}
            <div className="space-y-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                <Search className="h-3.5 w-3.5" />
                <span>Search in Conversation</span>
              </p>
              <input
                type="search"
                value={threadSearch}
                onChange={(e) => setThreadSearch(e.target.value)}
                placeholder="Search messages…"
                className="min-h-[38px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
              {threadSearch.trim() && (
                <div className="max-h-36 overflow-y-auto space-y-1.5">
                  {activeThread.messages
                    .filter((m) =>
                      m.content
                        .toLowerCase()
                        .includes(threadSearch.trim().toLowerCase())
                    )
                    .map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--text)]"
                      >
                        <p className="line-clamp-2">{m.content}</p>
                        <span className="text-[10px] text-[var(--text-muted)]">
                          {formatRelativeTime(m.created_at, nowMs)}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Shared Media */}
            <div className="space-y-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                <ImageIcon className="h-3.5 w-3.5" />
                <span>Shared Media</span>
              </p>
              {(() => {
                const mediaItems = activeThread.messages.filter(
                  (m) => m.media_url && m.media_type?.startsWith('image/')
                );
                if (mediaItems.length === 0) {
                  return (
                    <p className="text-xs text-[var(--text-muted)]">
                      No shared photos in this chat yet.
                    </p>
                  );
                }
                return (
                  <div className="grid grid-cols-3 gap-2">
                    {mediaItems.slice(-6).map((m) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={m.id}
                        src={m.media_url!}
                        alt="Shared media"
                        className="aspect-square w-full rounded-xl object-cover border border-[var(--border)]"
                      />
                    ))}
                  </div>
                );
              })()}
            </div>

            {/* Starred Messages */}
            <div className="space-y-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                <Star className="h-3.5 w-3.5 text-amber-400" />
                <span>Starred Messages</span>
              </p>
              {(() => {
                const starred = activeThread.messages.filter((m) =>
                  starredMessageIds.has(m.id)
                );
                if (starred.length === 0) {
                  return (
                    <p className="text-xs text-[var(--text-muted)]">
                      Tap the star next to any message to save it here.
                    </p>
                  );
                }
                return (
                  <div className="max-h-36 overflow-y-auto space-y-1.5">
                    {starred.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--text)]"
                      >
                        <p className="line-clamp-2">{m.content || 'Attachment'}</p>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            {activePartner && (
              <button
                type="button"
                onClick={() => {
                  const target = activePartner;
                  setDetailsOpen(false);
                  setConfirmBlockPartner(target);
                }}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 text-xs font-bold text-[var(--danger)] transition hover:bg-rose-500/15 cursor-pointer"
              >
                <ShieldBan className="h-4 w-4" />
                <span>Block @{activePartner.username}</span>
              </button>
            )}
          </div>
        </div>
      )}</Motion>

      {/* Unified GIPHY GIF Picker Sheet */}
      <Motion kind="sheet">{gifPickerOpen && canSendRichMedia && activePartnerId && (
        <GifPickerSheet
          open={gifPickerOpen}
          onClose={() => setGifPickerOpen(false)}
          onSelectGif={(gifUrl) => void handleSelectGif(gifUrl)}
          actionLabel="Send"
        />
      )}</Motion>

      {/* In-Page Block Confirmation Modal */}
      <Motion kind="modal">{confirmBlockPartner && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Block @${confirmBlockPartner.username}`}
          onClick={() => setConfirmBlockPartner(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl space-y-4"
          >
            <h3 className="text-base font-extrabold text-[var(--text)]">
              Block @{confirmBlockPartner.username}?
            </h3>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              @{confirmBlockPartner.username} will no longer be able to message
              you or view your activity.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmBlockPartner(null)}
                className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleBlockFromDm()}
                className="min-h-[40px] rounded-xl bg-rose-600 px-4 text-xs font-bold text-white cursor-pointer"
              >
                Block @{confirmBlockPartner.username}
              </button>
            </div>
          </div>
        </div>
      )}</Motion>

      {/* In-Page Friend Voice / Video Call Modal */}
      <Motion kind="modal">{activeCall && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeCall.mode} call with @${activeCall.partner.username}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/15 bg-neutral-950 p-6 text-center text-white shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-emerald-300">
                {activeCall.mode === 'video' ? 'Video Call' : 'Voice Call'} ·{' '}
                {formatDuration(callSeconds)}
              </span>
              <button
                type="button"
                aria-label="Close call window"
                onClick={endActiveCall}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {activeCall.mode === 'video' && !cameraMuted ? (
              <div className="relative mx-auto aspect-video w-full overflow-hidden rounded-2xl border border-white/15 bg-neutral-900">
                <video
                  ref={callVideoRef}
                  muted
                  playsInline
                  autoPlay
                  className="h-full w-full object-cover"
                />
                <span className="absolute bottom-2 left-2 rounded-lg bg-black/65 px-2 py-0.5 text-[11px] font-semibold">
                  You (@{currentUsername})
                </span>
              </div>
            ) : (
              <div className="mx-auto flex justify-center">
                <UserAvatar
                  avatarUrl={activeCall.partner.avatar_url}
                  avatarIcon={activeCall.partner.avatar_icon}
                  username={activeCall.partner.username}
                  size="2xl"
                />
              </div>
            )}

            <div>
              <h2 className="text-lg font-extrabold">
                @{activeCall.partner.username}
              </h2>
              <p className="mt-1 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-200">
                Ringing @{activeCall.partner.username} — peer-to-peer WebRTC
                signaling relay can be connected next for live remote audio &amp;
                video streams.
              </p>
              {callMediaNotice && (
                <p className="mt-1.5 text-[11px] text-white/65">
                  {callMediaNotice}
                </p>
              )}
            </div>

            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={toggleCallMic}
                aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
                className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl transition cursor-pointer ${
                  micMuted ? 'bg-amber-500 text-black' : 'bg-white/15 text-white'
                }`}
              >
                {micMuted ? (
                  <MicOff className="h-5 w-5" />
                ) : (
                  <Mic className="h-5 w-5" />
                )}
              </button>

              {activeCall.mode === 'video' && (
                <button
                  type="button"
                  onClick={toggleCallCamera}
                  aria-label={
                    cameraMuted ? 'Turn camera on' : 'Turn camera off'
                  }
                  className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl transition cursor-pointer ${
                    cameraMuted
                      ? 'bg-amber-500 text-black'
                      : 'bg-white/15 text-white'
                  }`}
                >
                  {cameraMuted ? (
                    <VideoOff className="h-5 w-5" />
                  ) : (
                    <Video className="h-5 w-5" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={endActiveCall}
                aria-label="End call"
                className="inline-flex h-12 items-center gap-2 rounded-2xl bg-rose-600 px-5 text-xs font-extrabold text-white hover:bg-rose-500 cursor-pointer"
              >
                <PhoneOff className="h-4 w-4" />
                <span>End Call</span>
              </button>
            </div>
          </div>
        </div>
      )}</Motion>
    </section>
  );
}
