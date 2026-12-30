'use client';

import { Motion } from '@/components/Motion';

import { DEFAULT_CITY } from '@/lib/constants';
import { useEffect, useRef, useState } from 'react';
import {
  AtSign,
  BarChart3,
  Briefcase,
  Calendar,
  FileUp,
  Film,
  Gamepad2,
  Hash,
  Image as ImageIcon,
  Infinity as InfinityIcon,
  Loader2,
  Mic,
  Plus,
  Send,
  Smile,
  Sparkles,
  Square,
  Star,
  Utensils,
  X,
} from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import {
  extractHashtags,
  extractMentions,
  QUICK_EMOJIS,
  STARTER_GIFS,
} from '@/lib/feed-utils';
import {
  formatBytes,
  isSafePersistedMediaUrl,
  MAX_VIDEO_DURATION_SEC,
  normalizeContentType,
  probeVideoDurationSec,
  uploadHydCircleMedia,
  validateMediaFile,
  validateVideoDuration,
} from '@/lib/media';
import {
  MAX_POST_MEDIA_ITEMS,
  resolvePostFrameAspect,
  validateMultiMediaBatch,
} from '@/lib/post-media';
import { supabase } from '@/lib/supabase';
import type {
  Channel,
  Post,
  PostAudience,
  PostMediaItem,
  PostPayload,
  PostType,
  PostVisibility,
} from '@/lib/types';

interface ComposerProps {
  activeCity?: string;
  userId: string;
  username: string;
  avatarUrl: string | null;
  avatarIcon: string;
  visibility?: PostVisibility;
  initialAudience?: PostAudience;
  onAudienceChange?: (audience: PostAudience) => void;
  channels: Pick<Channel, 'slug' | 'name'>[];
  activeChannelFilter?: string | null;
  externalPrefill?: { id: string; text: string } | null;
  isLocalPreview?: boolean;
  onPostsCreated: (posts: Post[]) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

type ComposerMode =
  | 'text'
  | 'media'
  | 'voice'
  | 'gif'
  | 'poll'
  | 'meetup'
  | 'referral'
  | 'lfg'
  | 'food'
  | 'file';

export default function Composer({
  activeCity = DEFAULT_CITY,
  userId,
  username,
  avatarUrl,
  avatarIcon,
  visibility = 'public',
  initialAudience,
  onAudienceChange,
  channels,
  activeChannelFilter,
  externalPrefill = null,
  isLocalPreview = false,
  onPostsCreated,
  onNotify,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lastPrefillIdRef = useRef<string | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recorderStreamRef = useRef<MediaStream | null>(null);
  const voicePreviewObjectUrlRef = useRef<string | null>(null);

  const [audience, setAudience] = useState<PostAudience>(
    initialAudience ?? visibility
  );
  const [content, setContent] = useState('');
  const [mode, setMode] = useState<ComposerMode>('text');
  const [showEmojis, setShowEmojis] = useState(false);

  useEffect(() => {
    if (!externalPrefill || externalPrefill.id === lastPrefillIdRef.current) {
      return;
    }
    lastPrefillIdRef.current = externalPrefill.id;
    const timer = window.setTimeout(() => {
      setMode('text');
      setContent(externalPrefill.text);
      const el = textareaRef.current;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
        const len = externalPrefill.text.length;
        el.setSelectionRange(len, len);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [externalPrefill]);

  // Uploaded media (up to 10 photos/videos) / file / GIF state
  const [uploading, setUploading] = useState(false);
  const [mediaItems, setMediaItems] = useState<PostMediaItem[]>([]);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<string | null>(null);
  const [gifLabel, setGifLabel] = useState('');
  const [customGifUrl, setCustomGifUrl] = useState('');
  const [fileMeta, setFileMeta] = useState<{
    name: string;
    sizeBytes: number;
  } | null>(null);

  // Voice note recording state
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState<string | null>(null);

  // Poll fields
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);

  // Meetup fields
  const [meetupTitle, setMeetupTitle] = useState('');
  const [meetupWhen, setMeetupWhen] = useState('');
  const [meetupVenue, setMeetupVenue] = useState('');

  // Referral fields
  const [roleTitle, setRoleTitle] = useState('');
  const [company, setCompany] = useState('');
  const [workMode, setWorkMode] = useState('Hybrid');
  const [experience, setExperience] = useState('2+ yrs');

  // Gaming LFG fields
  const [game, setGame] = useState('');
  const [rankMode, setRankMode] = useState('Competitive');
  const [maxSlots, setMaxSlots] = useState(5);

  // Food Spot fields
  const [spotName, setSpotName] = useState('');
  const [dishName, setDishName] = useState('');
  const [foodRating, setFoodRating] = useState(5);
  const [priceTier, setPriceTier] = useState('₹₹');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const hashtags = extractHashtags(content);
  const mentions = extractMentions(content);

  // Detect if user is currently typing `#partial` at end of content for inline tag chips
  const trailingHashMatch = content.match(/(?:^|\s)#([a-zA-Z0-9_-]{0,24})$/);
  const partialTag = trailingHashMatch
    ? trailingHashMatch[1].toLowerCase()
    : null;
  const matchingChannels =
    partialTag !== null
      ? channels
          .filter((ch) => ch.slug.toLowerCase().includes(partialTag))
          .slice(0, 5)
      : [];

  useEffect(() => {
    if (!recordingVoice) return;
    const timer = window.setInterval(() => {
      setVoiceSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recordingVoice]);

  useEffect(() => {
    return () => {
      if (
        recorderRef.current &&
        recorderRef.current.state !== 'inactive'
      ) {
        recorderRef.current.stop();
      }
      recorderStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (voicePreviewObjectUrlRef.current) {
        URL.revokeObjectURL(voicePreviewObjectUrlRef.current);
      }
    };
  }, []);

  function resetAttachments() {
    setMode('text');
    setMediaItems([]);
    setMediaUrl(null);
    setMediaType(null);
    setGifLabel('');
    setCustomGifUrl('');
    setFileMeta(null);
    setVoiceSeconds(0);
    if (voicePreviewObjectUrlRef.current) {
      URL.revokeObjectURL(voicePreviewObjectUrlRef.current);
      voicePreviewObjectUrlRef.current = null;
    }
    setVoicePreviewUrl(null);
    setPollQuestion('');
    setPollOptions(['', '']);
    setMeetupTitle('');
    setMeetupWhen('');
    setMeetupVenue('');
    setRoleTitle('');
    setCompany('');
    setGame('');
    setSpotName('');
    setDishName('');
    setError('');
  }

  function handleAudienceChange(next: PostAudience) {
    setAudience(next);
    onAudienceChange?.(next);
  }

  function insertInlineChannel(slug: string) {
    if (trailingHashMatch) {
      setContent((prev) =>
        prev.replace(/#([a-zA-Z0-9_-]{0,24})$/, `#${slug} `)
      );
    } else {
      const spacer = content && !content.endsWith(' ') ? ' ' : '';
      setContent((prev) => `${prev}${spacer}#${slug} `);
    }
  }

  async function handleMediaSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const selectedFiles = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selectedFiles.length === 0) return;

    const currentMedia = mode === 'media' ? mediaItems : [];
    const check = validateMultiMediaBatch(
      currentMedia.length,
      selectedFiles.length
    );
    if (!check.ok) {
      setError(check.error);
      onNotify(check.error, 'error');
      return;
    }

    setError('');
    setUploading(true);
    try {
      const uploadedItems: PostMediaItem[] = [];
      for (const file of selectedFiles) {
        const cleanMime = normalizeContentType(file.type, file.name);
        const isVid = cleanMime.startsWith('video/');
        const isImg = cleanMime.startsWith('image/');
        if (!isVid && !isImg) {
          throw new Error('Only image or video files can be added to a media post.');
        }

        const fileCheck = validateMediaFile(file, file.name, cleanMime);
        if (!fileCheck.ok) {
          throw new Error(fileCheck.error);
        }

        if (isVid) {
          const durationSec = await probeVideoDurationSec(file);
          const durCheck = validateVideoDuration(
            durationSec,
            MAX_VIDEO_DURATION_SEC
          );
          if (!durCheck.ok) {
            throw new Error(durCheck.error);
          }
        }

        let url = '';
        let persistedMime = cleanMime;
        if (isLocalPreview) {
          url = URL.createObjectURL(file);
        } else {
          const uploaded = await uploadHydCircleMedia({
            file,
            filename: file.name,
            folder: 'posts',
            userId,
            contentType: cleanMime,
            skipDurationCheck: true,
          });
          url = uploaded.url;
          persistedMime = uploaded.contentType;
        }

        uploadedItems.push({
          url,
          type: isVid ? 'video' : 'image',
          mime_type: persistedMime,
        });
      }

      const combined = [...currentMedia, ...uploadedItems].slice(
        0,
        MAX_POST_MEDIA_ITEMS
      );
      const targetAspect = resolvePostFrameAspect(combined);
      const normalized = combined.map((item) => ({
        ...item,
        aspect: targetAspect,
      }));

      setMode('media');
      setMediaItems(normalized);
      setMediaUrl(normalized[0]?.url ?? null);
      setMediaType(normalized[0]?.mime_type ?? null);
      onNotify(
        normalized.length > 1
          ? `Attached ${normalized.length} / ${MAX_POST_MEDIA_ITEMS} media items!`
          : `${normalized[0]?.type === 'video' ? 'Video' : 'Photo'} attached!`,
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not upload media file.';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setUploading(false);
    }
  }

  function handleRemoveMediaItem(index: number) {
    const remaining = mediaItems.filter((_, idx) => idx !== index);
    if (remaining.length === 0) {
      resetAttachments();
      return;
    }
    const nextAspect = resolvePostFrameAspect(remaining);
    const normalized = remaining.map((item) => ({
      ...item,
      aspect: nextAspect,
    }));
    setMediaItems(normalized);
    setMediaUrl(normalized[0].url);
    setMediaType(normalized[0].mime_type ?? null);
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    setUploading(true);
    try {
      const cleanMime = normalizeContentType(file.type, file.name);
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

      let persistedUrl = '';
      let persistedMime = cleanMime;
      if (isLocalPreview) {
        persistedUrl = URL.createObjectURL(file);
      } else {
        const uploaded = await uploadHydCircleMedia({
          file,
          filename: file.name,
          folder: 'posts',
          userId,
          contentType: cleanMime,
          skipDurationCheck: true,
        });
        persistedUrl = uploaded.url;
        persistedMime = uploaded.contentType;
      }
      setMode('file');
      setMediaUrl(persistedUrl);
      setMediaType(persistedMime);
      setFileMeta({ name: file.name, sizeBytes: file.size });
      onNotify(`Attached ${file.name}`, 'success');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not upload document.';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setUploading(false);
    }
  }

  async function startVoiceRecording() {
    setError('');
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recorderStreamRef.current = stream;
      const mimeCandidate = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeCandidate
        ? new MediaRecorder(stream, { mimeType: mimeCandidate })
        : new MediaRecorder(stream);

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        recorderStreamRef.current = null;
        setRecordingVoice(false);

        const cleanMime = normalizeContentType(
          recorder.mimeType || 'audio/webm',
          'voice.webm'
        );
        const ext = cleanMime.includes('mp4') ? 'm4a' : 'webm';
        const blob = new Blob(chunks, { type: cleanMime });
        if (blob.size <= 0) {
          setError('Voice recording was empty. Please try again.');
          return;
        }

        if (voicePreviewObjectUrlRef.current) {
          URL.revokeObjectURL(voicePreviewObjectUrlRef.current);
        }
        const localUrl = URL.createObjectURL(blob);
        voicePreviewObjectUrlRef.current = localUrl;
        setVoicePreviewUrl(localUrl);

        setUploading(true);
        try {
          const uploaded = await uploadHydCircleMedia({
            file: blob,
            filename: `voice-note.${ext}`,
            folder: 'posts',
            userId,
            contentType: cleanMime,
          });
          setMediaUrl(uploaded.url);
          setMediaType(uploaded.contentType);
          onNotify('Voice note ready to post!', 'success');
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : 'Voice note upload failed.';
          setError(msg);
          onNotify(msg, 'error');
        } finally {
          setUploading(false);
        }
      };

      setMode('voice');
      setVoiceSeconds(0);
      setMediaUrl(null);
      recorderRef.current = recorder;
      recorder.start();
      setRecordingVoice(true);
    } catch {
      setError(
        'Microphone permission denied. Allow microphone access to record a voice note.'
      );
    }
  }

  function stopVoiceRecording() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (uploading || recordingVoice) {
      setError('Please wait for your attachment to finish uploading.');
      return;
    }

    let postType: PostType = 'text';
    const payload: PostPayload = {};
    let finalMediaUrl: string | null = mediaUrl;
    let finalMediaType: string | null = mediaType;
    let finalMediaItems: PostMediaItem[] = [];

    const urlOpts = { allowBlobUrl: isLocalPreview };

    if (mode === 'media') {
      if (
        mediaItems.length === 0 ||
        mediaItems.some((item) => !isSafePersistedMediaUrl(item.url, urlOpts))
      ) {
        setError('Please select up to 10 photos or videos to upload.');
        return;
      }
      const frameAspect = resolvePostFrameAspect(mediaItems);
      finalMediaItems = mediaItems.map((item) => ({
        url: item.url,
        type: item.type,
        aspect: frameAspect,
        mime_type: item.mime_type,
      }));
      finalMediaUrl = finalMediaItems[0].url;
      finalMediaType =
        finalMediaItems[0].mime_type ??
        (finalMediaItems[0].type === 'video' ? 'video/mp4' : 'image/jpeg');
      postType = finalMediaItems[0].type === 'video' ? 'video' : 'image';
    } else if (mode === 'voice') {
      if (!finalMediaUrl || !isSafePersistedMediaUrl(finalMediaUrl, urlOpts)) {
        setError('Record and finish uploading your voice note before posting.');
        return;
      }
      postType = 'voice';
      payload.duration_sec = Math.max(1, voiceSeconds);
    } else if (mode === 'gif') {
      if (!finalMediaUrl || !isSafePersistedMediaUrl(finalMediaUrl, urlOpts)) {
        setError('Pick a reaction GIF or paste a valid https:// GIF URL.');
        return;
      }
      postType = 'gif';
      payload.gif_label = gifLabel || 'GIF';
    } else if (mode === 'file') {
      if (
        !finalMediaUrl ||
        !isSafePersistedMediaUrl(finalMediaUrl, urlOpts) ||
        !fileMeta
      ) {
        setError('Choose a file to attach first.');
        return;
      }
      postType = 'file';
      payload.file_name = fileMeta.name;
      payload.file_size_bytes = fileMeta.sizeBytes;
    } else if (mode === 'poll') {
      const cleanOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
      if (!pollQuestion.trim() || cleanOpts.length < 2) {
        setError('Enter a poll question and at least 2 options.');
        return;
      }
      postType = 'poll';
      payload.question = pollQuestion.trim();
      payload.options = cleanOpts;
      finalMediaUrl = null;
      finalMediaType = null;
    } else if (mode === 'meetup') {
      if (!meetupTitle.trim() || !meetupWhen.trim() || !meetupVenue.trim()) {
        setError('Fill in meetup title, date/time, and venue.');
        return;
      }
      postType = 'meetup';
      payload.title = meetupTitle.trim();
      payload.when = meetupWhen.trim();
      payload.venue = meetupVenue.trim();
      finalMediaUrl = null;
      finalMediaType = null;
    } else if (mode === 'referral') {
      if (!roleTitle.trim() || !company.trim()) {
        setError('Enter both role title and company for the job referral.');
        return;
      }
      postType = 'referral';
      payload.role_title = roleTitle.trim();
      payload.company = company.trim();
      payload.work_mode = workMode;
      payload.experience = experience.trim();
      finalMediaUrl = null;
      finalMediaType = null;
    } else if (mode === 'lfg') {
      if (!game.trim()) {
        setError('Enter the game name for your squad post.');
        return;
      }
      postType = 'lfg';
      payload.game = game.trim();
      payload.rank_mode = rankMode.trim() || 'Casual';
      payload.max_slots = Math.min(10, Math.max(2, maxSlots));
      payload.squad_user_ids = [userId];
      finalMediaUrl = null;
      finalMediaType = null;
    } else if (mode === 'food') {
      if (!spotName.trim() || !dishName.trim()) {
        setError('Enter the food spot name and must-try dish.');
        return;
      }
      postType = 'food';
      payload.spot_name = spotName.trim();
      payload.dish_name = dishName.trim();
      payload.rating = foodRating;
      payload.price_tier = priceTier;
      finalMediaUrl = null;
      finalMediaType = null;
    } else {
      finalMediaUrl = null;
      finalMediaType = null;
    }

    if (postType === 'text' && !content.trim()) {
      setError('Write something or attach rich media before posting.');
      return;
    }

    const nowIso = new Date().toISOString();

    if (isLocalPreview) {
      const localPostBase = {
        city_slug: activeCity,
        author_id: userId,
        post_type: postType,
        content: content.trim(),
        media_url: finalMediaUrl,
        media_type: finalMediaType,
        media_items: finalMediaItems,
        payload,
        hashtags,
        mentions,
        is_pinned: false,
        created_at: nowIso,
        updated_at: nowIso,
      };
      const localPosts: Post[] =
        audience === 'both'
          ? [
              {
                id: `local-${crypto.randomUUID()}`,
                visibility: 'public',
                ...localPostBase,
              },
              {
                id: `local-${crypto.randomUUID()}`,
                visibility: 'private',
                ...localPostBase,
              },
            ]
          : [
              {
                id: `local-${crypto.randomUUID()}`,
                visibility: audience,
                ...localPostBase,
              },
            ];
      setContent('');
      resetAttachments();
      onPostsCreated(localPosts);
      onNotify(
        audience === 'both'
          ? 'Posted to both Public & Following feeds!'
          : audience === 'private'
            ? 'Posted to Following!'
            : 'Published to Public Feed!',
        'success'
      );
      return;
    }

    setSubmitting(true);
    const postBase = {
      city_slug: activeCity,
      author_id: userId,
      post_type: postType,
      content: content.trim(),
      media_url: finalMediaUrl,
      media_type: finalMediaType,
      media_items: finalMediaItems,
      payload,
      hashtags,
      mentions,
    };
    const postRows =
      audience === 'both'
        ? [
            { ...postBase, visibility: 'public' as const },
            { ...postBase, visibility: 'private' as const },
          ]
        : [{ ...postBase, visibility: audience }];
    const { data, error: insertErr } = await supabase
      .from('posts')
      .insert(postRows)
      .select('*');

    setSubmitting(false);

    if (insertErr || !data || data.length === 0) {
      const msg = insertErr?.message || 'Could not publish your post.';
      setError(msg);
      onNotify(msg, 'error');
      return;
    }

    setContent('');
    resetAttachments();
    onPostsCreated(data as Post[]);
    onNotify(
      audience === 'both'
        ? 'Posted to both Public & Following feeds!'
        : audience === 'private'
          ? 'Posted to Following!'
          : 'Published to Public Feed!',
      'success'
    );
  }

  return (
    <form
      onSubmit={(e) => void handlePublish(e)}
      className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs space-y-3.5"
    >
      {/* Top Composer Identity + 3-way Audience Switcher */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <UserAvatar
              avatarUrl={avatarUrl}
              avatarIcon={avatarIcon}
              username={username}
              size="sm"
            />
            <span className="truncate text-sm font-bold text-[var(--text)]">
              @{username}
            </span>
          </div>

          <div
            role="group"
            aria-label="Post audience"
            className="inline-flex shrink-0 items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-0.5"
          >
            <button
              type="button"
              onClick={() => handleAudienceChange('public')}
              aria-pressed={audience === 'public'}
              className={`min-h-[30px] rounded-full px-2.5 sm:px-3 text-xs font-bold transition cursor-pointer ${
                audience === 'public'
                  ? 'bg-[var(--text)] text-[var(--bg)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              Public
            </button>
            <button
              type="button"
              onClick={() => handleAudienceChange('both')}
              aria-label="Both Public and Following"
              title="Post to both Public & Following"
              aria-pressed={audience === 'both'}
              className={`inline-flex min-h-[30px] min-w-[32px] items-center justify-center rounded-full px-2 text-xs font-bold transition cursor-pointer ${
                audience === 'both'
                  ? 'bg-[var(--text)] text-[var(--bg)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <InfinityIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleAudienceChange('private')}
              aria-pressed={audience === 'private'}
              className={`min-h-[30px] rounded-full px-2.5 sm:px-3 text-xs font-bold transition cursor-pointer ${
                audience === 'private'
                  ? 'bg-[var(--text)] text-[var(--bg)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              Following
            </button>
          </div>
        </div>

        {audience === 'both' && (
          <p className="text-right text-[11px] font-medium text-[var(--text-muted)]">
            Posts to both Public & Following feeds
          </p>
        )}
      </div>

      {/* Active channel quick-tag helper (1-tap pill, never a dropdown) */}
      {audience !== 'private' &&
        activeChannelFilter &&
        !hashtags.includes(activeChannelFilter) && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 px-3 py-2 text-xs">
            <span className="text-[var(--text-muted)]">
              Viewing{' '}
              <strong className="text-[var(--accent-text)]">
                #{activeChannelFilter}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => insertInlineChannel(activeChannelFilter)}
              className="font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
            >
              + Add #{activeChannelFilter}
            </button>
          </div>
        )}

      {/* Main Inline Textarea */}
      <div>
        <textarea
          ref={textareaRef}
          data-testid="composer-textarea"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={3}
          placeholder={
            audience === 'private'
              ? 'Share an update, photo, poll, or weekend plan with your followers… (use @username to mention)'
              : audience === 'both'
                ? 'Share with both Public & Following… (use @username to mention)'
                : "What's happening in your city? Type #channel or @username inline…"
          }
          className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-base sm:text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
        />

        {/* Inline `#` channel quick-complete chips */}
        {matchingChannels.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              Channels:
            </span>
            {matchingChannels.map((ch) => (
              <button
                key={ch.slug}
                type="button"
                onClick={() => insertInlineChannel(ch.slug)}
                className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-2.5 text-xs font-semibold text-[var(--accent-text)] hover:opacity-90 cursor-pointer"
              >
                <Hash className="h-3 w-3" />
                <span>{ch.slug}</span>
              </button>
            ))}
          </div>
        )}

        {/* Auto-extracted `#channel` & `@username` preview pills */}
        {(hashtags.length > 0 || mentions.length > 0) && (
          <div
            data-testid="composer-inline-tags"
            className="mt-2 flex flex-wrap items-center gap-1.5"
          >
            {hashtags.map((tag) => (
              <span
                key={`tag-${tag}`}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent-text)]"
              >
                <Hash className="h-3 w-3" />
                <span>{tag}</span>
              </span>
            ))}
            {mentions.map((handle) => (
              <span
                key={`mention-${handle}`}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text)]"
              >
                <AtSign className="h-3 w-3 text-[var(--accent-text)]" />
                <span>{handle}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Quick Emoji Picker */}
      <Motion kind="modal">{showEmojis && (
        <div className="cc-panel flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
          {QUICK_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => setContent((prev) => `${prev}${em}`)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-lg hover:bg-[var(--surface)] cursor-pointer"
            >
              {em}
            </button>
          ))}
        </div>
      )}</Motion>

      {/* Structured / Rich Attachment Panels */}
      {mode === 'media' && mediaItems.length > 0 && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                data-testid="composer-media-counter"
                className="inline-flex items-center rounded-full bg-[var(--text)] px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums text-[var(--bg)]"
              >
                {mediaItems.length} / {MAX_POST_MEDIA_ITEMS}
              </span>
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                {mediaItems.length > 1
                  ? '1:1 Square Carousel'
                  : '9:16 Vertical Framing'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {mediaItems.length < MAX_POST_MEDIA_ITEMS && (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => mediaInputRef.current?.click()}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[11px] font-bold text-[var(--text)] hover:border-[var(--text)] cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add</span>
                </button>
              )}
              <button
                type="button"
                onClick={resetAttachments}
                className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
              >
                Clear all
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {mediaItems.map((item, idx) => (
              <div
                key={`${item.url.slice(0, 24)}-${idx}`}
                data-testid={`composer-media-thumb-${idx}`}
                className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-[var(--border)] bg-black"
              >
                {item.type === 'video' ? (
                  <>
                    <video
                      src={item.url}
                      muted
                      playsInline
                      className="h-full w-full object-cover"
                    />
                    <span className="pointer-events-none absolute bottom-1 left-1 inline-flex items-center gap-0.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[9px] font-bold text-white">
                      <Film className="h-2.5 w-2.5" />
                      <span>Video</span>
                    </span>
                  </>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.url}
                    alt={`Attachment ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                )}

                <span className="pointer-events-none absolute left-1 top-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                  {idx + 1}
                </span>

                <button
                  type="button"
                  aria-label={`Remove attachment ${idx + 1}`}
                  onClick={() => handleRemoveMediaItem(idx)}
                  className="absolute right-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-white hover:bg-rose-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {mode === 'voice' && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-bold text-[var(--text)]">
              <Mic className="h-4 w-4 text-[var(--accent-text)]" />
              <span>
                {recordingVoice
                  ? `Recording voice note… ${voiceSeconds}s`
                  : uploading
                    ? 'Uploading voice note…'
                    : 'Voice Note'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                if (recordingVoice) stopVoiceRecording();
                resetAttachments();
              }}
              className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              Cancel
            </button>
          </div>

          {recordingVoice ? (
            <button
              type="button"
              onClick={stopVoiceRecording}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white cursor-pointer"
            >
              <Square className="h-3.5 w-3.5" />
              <span>Stop &amp; Attach ({voiceSeconds}s)</span>
            </button>
          ) : voicePreviewUrl || mediaUrl ? (
            <audio
              controls
              src={mediaUrl || voicePreviewUrl || undefined}
              className="h-10 w-full"
            />
          ) : null}
        </div>
      )}

      <Motion kind="sheet">{mode === 'gif' && (
        <div className="cc-panel rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Pick a Reaction GIF or Paste URL
            </span>
            <button
              type="button"
              onClick={resetAttachments}
              className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {STARTER_GIFS.map((g) => {
              const active = mediaUrl === g.url;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setMediaUrl(g.url);
                    setMediaType('image/svg+xml');
                    setGifLabel(g.label);
                  }}
                  className={`overflow-hidden rounded-xl border p-1 transition cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/40'
                      : 'border-[var(--border)] hover:border-[var(--accent)]/60'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={g.url}
                    alt={g.label}
                    className="h-20 w-full rounded-lg object-cover"
                  />
                </button>
              );
            })}
          </div>

          <div className="flex gap-2">
            <input
              type="url"
              value={customGifUrl}
              onChange={(e) => setCustomGifUrl(e.target.value)}
              placeholder="Or paste https://...gif URL"
              className="min-h-[40px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
            <button
              type="button"
              onClick={() => {
                const clean = customGifUrl.trim();
                if (clean.startsWith('https://')) {
                  setMediaUrl(clean);
                  setMediaType('image/gif');
                  setGifLabel('Custom GIF');
                } else {
                  setError('GIF URL must start with https://');
                }
              }}
              className="min-h-[40px] rounded-xl bg-[var(--accent-soft)] px-3.5 text-xs font-semibold text-[var(--accent-text)] cursor-pointer"
            >
              Use URL
            </button>
          </div>
        </div>
      )}</Motion>

      {mode === 'file' && fileMeta && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-xs">
          <div className="min-w-0">
            <p className="truncate font-bold text-[var(--text)]">
              {fileMeta.name}
            </p>
            <p className="text-[var(--text-muted)]">
              {formatBytes(fileMeta.sizeBytes)}
            </p>
          </div>
          <button
            type="button"
            onClick={resetAttachments}
            className="font-semibold text-[var(--danger)] cursor-pointer"
          >
            Remove
          </button>
        </div>
      )}

      {mode === 'poll' && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Create Poll
            </span>
            <button
              type="button"
              onClick={resetAttachments}
              className="text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
            >
              Remove
            </button>
          </div>
          <input
            type="text"
            value={pollQuestion}
            onChange={(e) => setPollQuestion(e.target.value)}
            placeholder="Ask your circle a question…"
            className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
          {pollOptions.map((opt, idx) => (
            <div key={idx} className="flex gap-2">
              <input
                type="text"
                value={opt}
                onChange={(e) =>
                  setPollOptions((prev) =>
                    prev.map((item, i) => (i === idx ? e.target.value : item))
                  )
                }
                placeholder={`Option ${idx + 1}`}
                className="min-h-[40px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
              {pollOptions.length > 2 && (
                <button
                  type="button"
                  onClick={() =>
                    setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
          {pollOptions.length < 4 && (
            <button
              type="button"
              onClick={() => setPollOptions((prev) => [...prev, ''])}
              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[var(--accent-text)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add option</span>
            </button>
          )}
        </div>
      )}

      {mode === 'meetup' && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Meetup RSVP Card
            </span>
            <button
              type="button"
              onClick={resetAttachments}
              className="text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
            >
              Remove
            </button>
          </div>
          <input
            type="text"
            value={meetupTitle}
            onChange={(e) => setMeetupTitle(e.target.value)}
            placeholder="Meetup title (e.g., Sunday AI & Coffee Jam)"
            className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={meetupWhen}
              onChange={(e) => setMeetupWhen(e.target.value)}
              placeholder="When (e.g., Sat 5:00 PM)"
              className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
            <input
              type="text"
              value={meetupVenue}
              onChange={(e) => setMeetupVenue(e.target.value)}
              placeholder="Venue / cafe name"
              className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>
      )}

      {mode === 'referral' && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Job Referral Card
            </span>
            <button
              type="button"
              onClick={resetAttachments}
              className="text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
            >
              Remove
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              placeholder="Role (e.g., Senior Frontend Engineer)"
              className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
            <input
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Company"
              className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
            <select
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value)}
              className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            >
              <option value="Hybrid">Hybrid</option>
              <option value="Onsite">Onsite</option>
              <option value="Remote">Remote</option>
            </select>
            <input
              type="text"
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
              placeholder="Experience (e.g., 2–5 yrs)"
              className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>
      )}

      {mode === 'lfg' && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Gaming Squad (LFG)
            </span>
            <button
              type="button"
              onClick={resetAttachments}
              className="text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
            >
              Remove
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              value={game}
              onChange={(e) => setGame(e.target.value)}
              placeholder="Game (Valorant, BGMI…)"
              className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
            <input
              type="text"
              value={rankMode}
              onChange={(e) => setRankMode(e.target.value)}
              placeholder="Mode / Rank"
              className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
            <input
              type="number"
              min={2}
              max={10}
              value={maxSlots}
              onChange={(e) => setMaxSlots(Number(e.target.value) || 5)}
              placeholder="Squad size"
              className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>
      )}

      {mode === 'food' && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Food Spot Rating
            </span>
            <button
              type="button"
              onClick={resetAttachments}
              className="text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
            >
              Remove
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={spotName}
              onChange={(e) => setSpotName(e.target.value)}
              placeholder="Restaurant / cafe name"
              className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
            <input
              type="text"
              value={dishName}
              onChange={(e) => setDishName(e.target.value)}
              placeholder="Must-try dish"
              className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  aria-label={`Rate ${star} stars`}
                  onClick={() => setFoodRating(star)}
                  className="p-1 cursor-pointer"
                >
                  <Star
                    className={`h-5 w-5 ${
                      star <= foodRating
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-[var(--text-muted)]'
                    }`}
                  />
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              {['₹', '₹₹', '₹₹₹'].map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setPriceTier(tier)}
                  className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-bold cursor-pointer ${
                    priceTier === tier
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Validation Error Banner */}
      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-[var(--danger)]">
          {error}
        </div>
      )}

      {/* Hidden File Inputs */}
      <input
        ref={mediaInputRef}
        data-testid="composer-media-input"
        type="file"
        multiple
        accept="image/*,video/*"
        onChange={(e) => void handleMediaSelect(e)}
        className="hidden"
      />
      <input
        ref={fileInputRef}
        type="file"
        onChange={(e) => void handleFileSelect(e)}
        className="hidden"
      />

      {/* Action Toolbar — single aligned swipeable rail + pinned Post CTA */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          <button
            type="button"
            title="Photo or Video"
            aria-label="Attach photo or video"
            disabled={uploading}
            onClick={() => mediaInputRef.current?.click()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            <ImageIcon className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span className="hidden sm:inline">Media</span>
          </button>

          <button
            type="button"
            title="Voice Note"
            aria-label="Record voice note"
            disabled={uploading || recordingVoice}
            onClick={() => void startVoiceRecording()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            <Mic className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span className="hidden sm:inline">Voice</span>
          </button>

          <button
            type="button"
            title="GIF"
            aria-label="Attach GIF"
            onClick={() => setMode((prev) => (prev === 'gif' ? 'text' : 'gif'))}
            className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl border px-2.5 text-xs font-bold cursor-pointer ${
              mode === 'gif'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>GIF</span>
          </button>

          <button
            type="button"
            title="Emoji"
            aria-label="Toggle emoji picker"
            onClick={() => setShowEmojis((prev) => !prev)}
            className={`inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border px-2 text-xs font-semibold cursor-pointer ${
              showEmojis
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
            }`}
          >
            <Smile className="h-4 w-4 text-[var(--accent-text)]" />
          </button>

          <button
            type="button"
            title="Poll"
            aria-label="Create poll"
            onClick={() =>
              setMode((prev) => (prev === 'poll' ? 'text' : 'poll'))
            }
            className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold cursor-pointer ${
              mode === 'poll'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span className="hidden sm:inline">Poll</span>
          </button>

          <button
            type="button"
            title="Meetup RSVP"
            aria-label="Create meetup RSVP"
            onClick={() =>
              setMode((prev) => (prev === 'meetup' ? 'text' : 'meetup'))
            }
            className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold cursor-pointer ${
              mode === 'meetup'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
            }`}
          >
            <Calendar className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span className="hidden sm:inline">Meetup</span>
          </button>

          <button
            type="button"
            title="Job Referral"
            aria-label="Create job referral"
            onClick={() =>
              setMode((prev) => (prev === 'referral' ? 'text' : 'referral'))
            }
            className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold cursor-pointer ${
              mode === 'referral'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
            }`}
          >
            <Briefcase className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span className="hidden lg:inline">Referral</span>
          </button>

          <button
            type="button"
            title="Gaming Squad (LFG)"
            aria-label="Create gaming squad post"
            onClick={() => setMode((prev) => (prev === 'lfg' ? 'text' : 'lfg'))}
            className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold cursor-pointer ${
              mode === 'lfg'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
            }`}
          >
            <Gamepad2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span className="hidden lg:inline">Squad</span>
          </button>

          <button
            type="button"
            title="Food Spot"
            aria-label="Create food spot rating"
            onClick={() =>
              setMode((prev) => (prev === 'food' ? 'text' : 'food'))
            }
            className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold cursor-pointer ${
              mode === 'food'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
            }`}
          >
            <Utensils className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span className="hidden lg:inline">Food</span>
          </button>

          <button
            type="button"
            title="Attach File"
            aria-label="Attach document or file"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            <FileUp className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span className="hidden lg:inline">File</span>
          </button>
        </div>

        <button
          type="submit"
          disabled={submitting || uploading || recordingVoice}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs sm:text-sm font-bold text-[var(--accent-contrast)] transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
        >
          {submitting || uploading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{uploading ? 'Uploading…' : 'Posting…'}</span>
            </>
          ) : (
            <>
              <Send className="h-3.5 w-3.5" />
              <span>
                {audience === 'private'
                  ? 'Post to Following'
                  : audience === 'both'
                    ? 'Post to Both'
                    : 'Post'}
              </span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
