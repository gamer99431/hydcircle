'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Flag,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Square,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { formatRelativeTime } from '@/lib/feed-utils';
import {
  isSafePersistedMediaUrl,
  normalizeContentType,
  uploadHydCircleMedia,
} from '@/lib/media';
import { isStaffRole } from '@/lib/rbac';
import { supabase } from '@/lib/supabase';
import type { PublicProfile, Story, UserRole } from '@/lib/types';

interface MomentsBarProps {
  stories: Story[];
  currentUserId: string;
  currentUsername: string;
  currentUserAvatarUrl: string | null;
  currentUserAvatarIcon: string;
  currentUserRole: UserRole;
  profilesById: Record<string, PublicProfile>;
  blockedIds: Set<string>;
  nowMs: number;
  isLocalPreview?: boolean;
  onStoryCreated: (story: Story) => void;
  onStoryDeleted: (storyId: string) => void;
  onOpenUserPopup: (userId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const MAX_VIDEO_STORY_SEC = 30;

const STORY_REPORT_REASONS = [
  'Spam or misleading content',
  'Harassment or hate',
  'Inappropriate or unsafe media',
] as const;

export default function MomentsBar({
  stories,
  currentUserId,
  currentUsername,
  currentUserAvatarUrl,
  currentUserAvatarIcon,
  currentUserRole,
  profilesById,
  blockedIds,
  nowMs,
  isLocalPreview = false,
  onStoryCreated,
  onStoryDeleted,
  onOpenUserPopup,
  onNotify,
}: MomentsBarProps) {
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const previewObjectUrlRef = useRef<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createTab, setCreateTab] = useState<'upload' | 'camera'>('upload');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');

  // Recording & captured media state
  const [recordingVideo, setRecordingVideo] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(MAX_VIDEO_STORY_SEC);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedFilename, setCapturedFilename] = useState('');
  const [capturedMime, setCapturedMime] = useState<'image' | 'video'>('image');
  const [capturedContentType, setCapturedContentType] = useState('image/jpeg');
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(
    null
  );
  const [capturedDurationSec, setCapturedDurationSec] = useState(6);
  const [caption, setCaption] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [formError, setFormError] = useState('');

  // Viewer modal state
  const [viewerAuthorId, setViewerAuthorId] = useState<string | null>(null);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [confirmDeleteStoryId, setConfirmDeleteStoryId] = useState<
    string | null
  >(null);
  const [reportOpenForId, setReportOpenForId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<string>(
    STORY_REPORT_REASONS[0]
  );

  const stopCameraTracks = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    setCameraReady(false);
    setRecordingVideo(false);
  }, []);

  const clearCapturedPreview = useCallback(() => {
    if (previewObjectUrlRef.current) {
      URL.revokeObjectURL(previewObjectUrlRef.current);
      previewObjectUrlRef.current = null;
    }
    setCapturedBlob(null);
    setCapturedFilename('');
    setCapturedPreviewUrl(null);
    setCapturedDurationSec(6);
    setFormError('');
  }, []);

  const closeCreateModal = useCallback(() => {
    stopCameraTracks();
    clearCapturedPreview();
    setCaption('');
    setCameraError('');
    setCreateOpen(false);
  }, [clearCapturedPreview, stopCameraTracks]);

  useEffect(() => {
    return () => {
      stopCameraTracks();
      if (previewObjectUrlRef.current) {
        URL.revokeObjectURL(previewObjectUrlRef.current);
      }
    };
  }, [stopCameraTracks]);

  useEffect(() => {
    if (!createOpen && !viewerAuthorId) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      if (reportOpenForId) {
        setReportOpenForId(null);
      } else if (confirmDeleteStoryId) {
        setConfirmDeleteStoryId(null);
      } else if (viewerAuthorId) {
        setViewerAuthorId(null);
      } else if (createOpen) {
        closeCreateModal();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    closeCreateModal,
    confirmDeleteStoryId,
    createOpen,
    reportOpenForId,
    viewerAuthorId,
  ]);

  const startLiveCamera = useCallback(
    async (targetFacing: 'user' | 'environment') => {
      stopCameraTracks();
      setCameraError('');

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCameraError(
          'Live camera is not available on this device or browser. You can still upload a photo or 30s video!'
        );
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: targetFacing },
            audio: true,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: targetFacing },
            audio: false,
          });
        }

        streamRef.current = stream;
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = stream;
          await liveVideoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      } catch {
        setCameraError(
          'Camera permission was denied or no camera was detected. Switch to Upload Media to share a photo or video.'
        );
      }
    },
    [stopCameraTracks]
  );

  // Start/stop camera when switching into Live Camera tab
  useEffect(() => {
    if (!createOpen || createTab !== 'camera' || capturedPreviewUrl) {
      return;
    }
    const timer = window.setTimeout(() => {
      void startLiveCamera(facingMode);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      stopCameraTracks();
    };
  }, [
    capturedPreviewUrl,
    createOpen,
    createTab,
    facingMode,
    startLiveCamera,
    stopCameraTracks,
  ]);

  // 30-second countdown & auto-stop during live video recording
  useEffect(() => {
    if (!recordingVideo) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (recorderRef.current && recorderRef.current.state !== 'inactive') {
            recorderRef.current.stop();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recordingVideo]);

  // Active non-expired stories excluding blocked users
  const activeStories = useMemo(() => {
    return stories
      .filter((s) => {
        if (blockedIds.has(s.author_id)) return false;
        const exp = Date.parse(s.expires_at);
        return Number.isNaN(exp) ? true : exp > nowMs;
      })
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  }, [blockedIds, nowMs, stories]);

  const storiesByAuthor = useMemo(() => {
    const map = new Map<string, Story[]>();
    for (const s of activeStories) {
      const list = map.get(s.author_id) ?? [];
      list.push(s);
      map.set(s.author_id, list);
    }
    return map;
  }, [activeStories]);

  const orderedAuthorIds = useMemo(() => {
    const ids = Array.from(storiesByAuthor.keys());
    ids.sort((a, b) => {
      if (a === currentUserId) return -1;
      if (b === currentUserId) return 1;
      const lastA = storiesByAuthor.get(a)?.slice(-1)[0]?.created_at ?? '';
      const lastB = storiesByAuthor.get(b)?.slice(-1)[0]?.created_at ?? '';
      return Date.parse(lastB) - Date.parse(lastA);
    });
    return ids;
  }, [currentUserId, storiesByAuthor]);

  const viewerStories = viewerAuthorId
    ? storiesByAuthor.get(viewerAuthorId) ?? []
    : [];
  const currentStory = viewerStories[viewerIndex] ?? null;

  const advanceViewer = useCallback(() => {
    if (!viewerAuthorId) return;
    const list = storiesByAuthor.get(viewerAuthorId) ?? [];
    if (viewerIndex + 1 < list.length) {
      setViewerIndex((prev) => prev + 1);
      return;
    }
    const authorPos = orderedAuthorIds.indexOf(viewerAuthorId);
    if (authorPos >= 0 && authorPos + 1 < orderedAuthorIds.length) {
      setViewerAuthorId(orderedAuthorIds[authorPos + 1]);
      setViewerIndex(0);
    } else {
      setViewerAuthorId(null);
      setViewerIndex(0);
    }
  }, [orderedAuthorIds, storiesByAuthor, viewerAuthorId, viewerIndex]);

  function stepViewerBack() {
    if (!viewerAuthorId) return;
    if (viewerIndex > 0) {
      setViewerIndex((prev) => prev - 1);
      return;
    }
    const authorPos = orderedAuthorIds.indexOf(viewerAuthorId);
    if (authorPos > 0) {
      const prevAuthor = orderedAuthorIds[authorPos - 1];
      const prevList = storiesByAuthor.get(prevAuthor) ?? [];
      setViewerAuthorId(prevAuthor);
      setViewerIndex(Math.max(0, prevList.length - 1));
    }
  }

  // Auto-advance photo stories after duration
  useEffect(() => {
    if (!currentStory || reportOpenForId || confirmDeleteStoryId) return;
    if (currentStory.media_type === 'video') return;
    const durationMs =
      Math.min(15, Math.max(4, currentStory.duration_sec || 6)) * 1000;
    const timer = window.setTimeout(() => {
      advanceViewer();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [advanceViewer, confirmDeleteStoryId, currentStory, reportOpenForId]);

  function handleFileChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    clearCapturedPreview();
    const cleanMime = normalizeContentType(file.type, file.name);
    const isVid = cleanMime.startsWith('video/');
    const isImg = cleanMime.startsWith('image/');

    if (!isVid && !isImg) {
      setFormError('Please select a photo or video file for your story.');
      return;
    }

    const localUrl = URL.createObjectURL(file);
    previewObjectUrlRef.current = localUrl;

    if (isVid) {
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      probe.onloadedmetadata = () => {
        const dur = Math.ceil(probe.duration || 15);
        if (dur > MAX_VIDEO_STORY_SEC) {
          clearCapturedPreview();
          setFormError(
            `Story videos can be at most ${MAX_VIDEO_STORY_SEC} seconds (selected clip is ${dur}s).`
          );
          return;
        }
        setCapturedDurationSec(Math.min(MAX_VIDEO_STORY_SEC, Math.max(1, dur)));
      };
      probe.src = localUrl;
    }

    setCapturedBlob(file);
    setCapturedFilename(file.name);
    setCapturedMime(isVid ? 'video' : 'image');
    setCapturedContentType(cleanMime);
    setCapturedPreviewUrl(localUrl);
    if (!isVid) setCapturedDurationSec(6);
  }

  function handleSnapPhoto() {
    const video = liveVideoRef.current;
    if (!video || !cameraReady) return;

    const width = video.videoWidth || 720;
    const height = video.videoHeight || 960;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setFormError('Could not capture photo from camera.');
          return;
        }
        stopCameraTracks();
        clearCapturedPreview();
        const url = URL.createObjectURL(blob);
        previewObjectUrlRef.current = url;
        setCapturedBlob(blob);
        setCapturedFilename('camera-story.jpg');
        setCapturedMime('image');
        setCapturedContentType('image/jpeg');
        setCapturedPreviewUrl(url);
        setCapturedDurationSec(6);
      },
      'image/jpeg',
      0.88
    );
  }

  function handleStartVideoRecording() {
    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') {
      setFormError('Video recording is not supported in this browser.');
      return;
    }

    setFormError('');
    const preferredMime = MediaRecorder.isTypeSupported('video/webm')
      ? 'video/webm'
      : MediaRecorder.isTypeSupported('video/mp4')
        ? 'video/mp4'
        : '';

    const startedAt = performance.now();
    const recorder = preferredMime
      ? new MediaRecorder(stream, { mimeType: preferredMime })
      : new MediaRecorder(stream);

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onstop = () => {
      const elapsedSec = Math.min(
        MAX_VIDEO_STORY_SEC,
        Math.max(1, Math.round((performance.now() - startedAt) / 1000))
      );
      const cleanType = normalizeContentType(
        recorder.mimeType || 'video/webm',
        'story.webm'
      );
      const ext = cleanType.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: cleanType });
      stopCameraTracks();

      if (blob.size <= 0) {
        setFormError('Recorded video was empty. Please try again.');
        return;
      }

      clearCapturedPreview();
      const url = URL.createObjectURL(blob);
      previewObjectUrlRef.current = url;
      setCapturedBlob(blob);
      setCapturedFilename(`camera-story.${ext}`);
      setCapturedMime('video');
      setCapturedContentType(cleanType);
      setCapturedPreviewUrl(url);
      setCapturedDurationSec(elapsedSec);
    };

    recorderRef.current = recorder;
    setSecondsLeft(MAX_VIDEO_STORY_SEC);
    setRecordingVideo(true);
    recorder.start();
  }

  function handleStopVideoRecording() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }

  async function handlePublishStory(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');

    if (!capturedBlob) {
      setFormError('Upload or capture a photo or 30s video first.');
      return;
    }

    setPublishing(true);
    try {
      let persistedUrl = '';

      if (isLocalPreview) {
        persistedUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ''));
          reader.onerror = () => reject(new Error('Failed to encode preview.'));
          reader.readAsDataURL(capturedBlob);
        });
      } else {
        const uploaded = await uploadHydCircleMedia({
          file: capturedBlob,
          filename: capturedFilename || 'story.jpg',
          folder: 'stories',
          userId: currentUserId,
          compressMaxDim: capturedMime === 'image' ? 1400 : undefined,
          contentType: capturedContentType,
        });
        persistedUrl = uploaded.url;
      }

      if (!isSafePersistedMediaUrl(persistedUrl)) {
        throw new Error('Story media URL could not be verified.');
      }

      const createdAtIso = new Date().toISOString();
      const expiresAtIso = new Date(
        Date.now() + 24 * 60 * 60 * 1000
      ).toISOString();

      if (isLocalPreview) {
        const localStory: Story = {
          id: `local-story-${crypto.randomUUID()}`,
          author_id: currentUserId,
          caption: caption.trim(),
          media_url: persistedUrl,
          media_type: capturedMime,
          duration_sec: Math.min(MAX_VIDEO_STORY_SEC, capturedDurationSec),
          expires_at: expiresAtIso,
          created_at: createdAtIso,
        };
        onStoryCreated(localStory);
        onNotify('Story shared for 24 hours!', 'success');
        closeCreateModal();
        return;
      }

      const { data, error } = await supabase
        .from('stories')
        .insert({
          author_id: currentUserId,
          caption: caption.trim(),
          media_url: persistedUrl,
          media_type: capturedMime,
          duration_sec: Math.min(MAX_VIDEO_STORY_SEC, capturedDurationSec),
          expires_at: expiresAtIso,
        })
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(error?.message || 'Could not publish story.');
      }

      onStoryCreated(data as Story);
      onNotify('Story shared for 24 hours!', 'success');
      closeCreateModal();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to publish story.';
      setFormError(msg);
      onNotify(msg, 'error');
    } finally {
      setPublishing(false);
    }
  }

  async function handleDeleteStory(story: Story) {
    if (!isLocalPreview) {
      const { error } = await supabase
        .from('stories')
        .delete()
        .eq('id', story.id);
      if (error) {
        onNotify(error.message, 'error');
        return;
      }
    }

    setConfirmDeleteStoryId(null);
    onStoryDeleted(story.id);
    onNotify('Story deleted.', 'info');

    if (viewerStories.length <= 1) {
      setViewerAuthorId(null);
      setViewerIndex(0);
    } else {
      setViewerIndex((prev) => Math.max(0, prev - 1));
    }
  }

  async function handleReportStory(e: React.FormEvent, story: Story) {
    e.preventDefault();
    if (!isLocalPreview) {
      const { error } = await supabase.from('reports').insert({
        reporter_id: currentUserId,
        target_type: 'story',
        target_id: story.id,
        reason: reportReason,
      });
      if (error) {
        onNotify(error.message, 'error');
        return;
      }
    }
    setReportOpenForId(null);
    onNotify('Story reported to HydCircle moderators.', 'success');
  }

  const myActiveStories = storiesByAuthor.get(currentUserId) ?? [];

  return (
    <>
      <section
        aria-label="24h Public Stories"
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-xs"
      >
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wide text-[var(--text)]">
              24h City Stories
            </span>
            <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-text)]">
              Public
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setCreateTab('upload');
              setCreateOpen(true);
            }}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-xl bg-[var(--accent-soft)] px-2.5 text-xs font-bold text-[var(--accent-text)] hover:opacity-90 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Story</span>
          </button>
        </div>

        <div className="flex items-center gap-3 overflow-x-auto pb-1">
          {/* Add Story Tile */}
          <button
            type="button"
            onClick={() => {
              setCreateTab('camera');
              setCreateOpen(true);
            }}
            className="group flex w-16 shrink-0 flex-col items-center gap-1.5 text-center cursor-pointer"
          >
            <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--surface-2)] text-xl transition group-hover:scale-105">
              {currentUserAvatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={currentUserAvatarUrl}
                  alt={`@${currentUsername}`}
                  className="h-full w-full rounded-2xl object-cover opacity-85"
                />
              ) : (
                <span>{currentUserAvatarIcon || '🦊'}</span>
              )}
              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs">
                <Camera className="h-3 w-3" />
              </span>
            </span>
            <span className="w-full truncate text-[11px] font-semibold text-[var(--text)]">
              {myActiveStories.length > 0 ? 'New Story' : 'Your Story'}
            </span>
          </button>

          {/* Active Story Rings */}
          {orderedAuthorIds.map((authorId) => {
            const author = profilesById[authorId];
            const authorStories = storiesByAuthor.get(authorId) ?? [];
            const handle =
              author?.username ||
              (authorId === currentUserId ? currentUsername : 'member');
            const latest = authorStories[authorStories.length - 1];

            return (
              <button
                key={authorId}
                type="button"
                onClick={() => {
                  setViewerAuthorId(authorId);
                  setViewerIndex(0);
                  setConfirmDeleteStoryId(null);
                  setReportOpenForId(null);
                }}
                className="group flex w-16 shrink-0 flex-col items-center gap-1.5 text-center cursor-pointer"
              >
                <span
                  className="flex h-14 w-14 items-center justify-center rounded-2xl p-[2.5px] transition group-hover:scale-105"
                  style={{
                    background:
                      'linear-gradient(135deg, var(--accent), var(--brand-end))',
                  }}
                >
                  <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-[13px] bg-[var(--surface)] text-xl">
                    {latest?.media_type === 'image' ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={latest.media_url}
                        alt={`@${handle} story`}
                        className="h-full w-full object-cover"
                      />
                    ) : author?.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={author.avatar_url}
                        alt={`@${handle}`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span>{author?.avatar_icon || '🦊'}</span>
                    )}
                  </span>
                </span>
                <span className="w-full truncate text-[11px] font-semibold text-[var(--text)]">
                  @{handle}
                </span>
              </button>
            );
          })}

          {orderedAuthorIds.length === 0 && (
            <button
              type="button"
              onClick={() => {
                setCreateTab('upload');
                setCreateOpen(true);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-2)]/75 px-3.5 py-2 text-left text-xs font-semibold text-[var(--accent-text)] transition hover:border-[var(--accent)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span>Add the first 24h story</span>
            </button>
          )}
        </div>
      </section>

      {/* Create Story Modal (Upload Media + Live Camera 30s Auto-Stop) */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create 24-hour story"
          onClick={closeCreateModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-[var(--text)]">
                  Share a 24h Hyderabad Story
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Photos or up to 30-second videos
                </p>
              </div>
              <button
                type="button"
                aria-label="Close create story dialog"
                onClick={closeCreateModal}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Mode Switcher: Upload Media / Live Camera */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1">
              <button
                type="button"
                onClick={() => {
                  stopCameraTracks();
                  clearCapturedPreview();
                  setCreateTab('upload');
                }}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  createTab === 'upload'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>Upload Media</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  clearCapturedPreview();
                  setCreateTab('camera');
                }}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  createTab === 'camera'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Live Camera (30s)</span>
              </button>
            </div>

            {formError && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-medium text-[var(--danger)]">
                {formError}
              </div>
            )}

            {/* Preview if media already captured/selected */}
            {capturedPreviewUrl ? (
              <form
                onSubmit={(e) => void handlePublishStory(e)}
                className="space-y-3.5"
              >
                <div className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-black">
                  {capturedMime === 'video' ? (
                    <video
                      src={capturedPreviewUrl}
                      controls
                      playsInline
                      className="max-h-72 w-full object-contain"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={capturedPreviewUrl}
                      alt="Story preview"
                      className="max-h-72 w-full object-contain"
                    />
                  )}
                  <button
                    type="button"
                    onClick={clearCapturedPreview}
                    className="absolute right-2.5 top-2.5 rounded-xl bg-black/75 px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
                  >
                    Retake / Change
                  </button>
                </div>

                <input
                  type="text"
                  value={caption}
                  maxLength={120}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Add a short caption (optional)…"
                  className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                />

                <button
                  type="submit"
                  disabled={publishing}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-sm font-bold text-[var(--accent-contrast)] disabled:opacity-60 cursor-pointer"
                >
                  {publishing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Publishing Story…</span>
                    </>
                  ) : (
                    <span>Publish Story</span>
                  )}
                </button>
              </form>
            ) : createTab === 'upload' ? (
              <div className="space-y-3">
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/*,video/*"
                  onChange={handleFileChosen}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="flex min-h-[170px] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface-2)]/70 p-6 text-center transition hover:border-[var(--accent)] cursor-pointer"
                >
                  <ImageIcon className="h-8 w-8 text-[var(--accent-text)]" />
                  <span className="text-sm font-bold text-[var(--text)]">
                    Choose a Photo or Video (max 30s)
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">
                    Up to 10 MB photos &middot; 25 MB videos &middot; Expires in
                    24h
                  </span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {cameraError ? (
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-5 text-center space-y-3">
                    <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                      {cameraError}
                    </p>
                    <button
                      type="button"
                      onClick={() => setCreateTab('upload')}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-xs font-bold text-[var(--accent-contrast)] cursor-pointer"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>Switch to Upload Media</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-black aspect-[3/4] max-h-72 w-full">
                      <video
                        ref={liveVideoRef}
                        muted
                        playsInline
                        autoPlay
                        className="h-full w-full object-cover"
                      />

                      {/* 30s Live Recording Countdown Pill */}
                      <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-xs font-bold text-white">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            recordingVideo
                              ? 'animate-pulse bg-rose-500'
                              : 'bg-emerald-400'
                          }`}
                        />
                        <span>
                          {recordingVideo
                            ? `Recording · ${secondsLeft}s left`
                            : 'Max 30s video'}
                        </span>
                      </div>

                      {!recordingVideo && (
                        <button
                          type="button"
                          onClick={() =>
                            setFacingMode((prev) =>
                              prev === 'user' ? 'environment' : 'user'
                            )
                          }
                          className="absolute right-3 top-3 inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-black/70 px-2.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Flip</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={!cameraReady || recordingVideo}
                        onClick={handleSnapPhoto}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold text-[var(--text)] disabled:opacity-50 cursor-pointer"
                      >
                        <Camera className="h-4 w-4 text-[var(--accent-text)]" />
                        <span>Snap Photo</span>
                      </button>

                      {recordingVideo ? (
                        <button
                          type="button"
                          onClick={handleStopVideoRecording}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-bold text-white cursor-pointer"
                        >
                          <Square className="h-3.5 w-3.5" />
                          <span>Stop ({secondsLeft}s)</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!cameraReady}
                          onClick={handleStartVideoRecording}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 text-xs font-bold text-[var(--accent-contrast)] disabled:opacity-50 cursor-pointer"
                        >
                          <Video className="h-4 w-4" />
                          <span>Record 30s Video</span>
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full-Screen Story Viewer Modal (`max-h-[90dvh]`) */}
      {currentStory && viewerAuthorId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Story viewer"
          onClick={() => setViewerAuthorId(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/15 bg-neutral-950 text-white shadow-2xl"
          >
            {/* Multi-segment progress bar */}
            <div className="flex gap-1 px-3 pt-3">
              {viewerStories.map((seg, idx) => (
                <div
                  key={seg.id}
                  className="h-1 flex-1 overflow-hidden rounded-full bg-white/25"
                >
                  <div
                    className={`h-full rounded-full bg-white transition-all ${
                      idx <= viewerIndex ? 'w-full' : 'w-0'
                    }`}
                  />
                </div>
              ))}
            </div>

            {/* Viewer Header: Author @username + timestamp + Delete/Report/Close */}
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
              <button
                type="button"
                onClick={() => {
                  const target = currentStory.author_id;
                  setViewerAuthorId(null);
                  onOpenUserPopup(target);
                }}
                className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
              >
                <UserAvatar
                  avatarUrl={profilesById[currentStory.author_id]?.avatar_url}
                  avatarIcon={profilesById[currentStory.author_id]?.avatar_icon}
                  username={profilesById[currentStory.author_id]?.username}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold hover:underline">
                    @
                    {profilesById[currentStory.author_id]?.username ||
                      (currentStory.author_id === currentUserId
                        ? currentUsername
                        : 'member')}
                  </p>
                  <p className="text-[11px] text-white/70">
                    {formatRelativeTime(currentStory.created_at, nowMs)}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-1.5">
                {(currentStory.author_id === currentUserId ||
                  isStaffRole(currentUserRole)) &&
                  (confirmDeleteStoryId === currentStory.id ? (
                    <span className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDeleteStory(currentStory)}
                        className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteStoryId(null)}
                        className="rounded-lg bg-white/15 px-2 py-1 text-xs font-semibold text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-label="Delete story"
                      onClick={() => setConfirmDeleteStoryId(currentStory.id)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-rose-300 hover:bg-white/20 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ))}

                {currentStory.author_id !== currentUserId && (
                  <button
                    type="button"
                    aria-label="Report story"
                    onClick={() =>
                      setReportOpenForId((prev) =>
                        prev === currentStory.id ? null : currentStory.id
                      )
                    }
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-amber-300 hover:bg-white/20 cursor-pointer"
                  >
                    <Flag className="h-4 w-4" />
                  </button>
                )}

                <button
                  type="button"
                  aria-label="Close story viewer"
                  onClick={() => setViewerAuthorId(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Story Media */}
            <div className="relative flex min-h-[320px] flex-1 items-center justify-center bg-black">
              {currentStory.media_type === 'video' ? (
                <video
                  key={currentStory.id}
                  src={currentStory.media_url}
                  autoPlay
                  controls
                  playsInline
                  onEnded={advanceViewer}
                  className="max-h-[64dvh] w-full object-contain"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={currentStory.id}
                  src={currentStory.media_url}
                  alt={currentStory.caption || 'Story'}
                  className="max-h-[64dvh] w-full object-contain"
                />
              )}

              <button
                type="button"
                aria-label="Previous story"
                onClick={stepViewerBack}
                className="absolute left-2 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/80 cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              <button
                type="button"
                aria-label="Next story"
                onClick={advanceViewer}
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/80 cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            {currentStory.caption && (
              <div className="border-t border-white/10 bg-neutral-900/90 px-4 py-3 text-center text-xs font-medium text-white">
                {currentStory.caption}
              </div>
            )}

            {/* Inline Report Drawer */}
            {reportOpenForId === currentStory.id && (
              <form
                onSubmit={(e) => void handleReportStory(e, currentStory)}
                className="border-t border-white/15 bg-neutral-900 p-3.5 space-y-2.5"
              >
                <p className="text-xs font-bold">Report this story</p>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="min-h-[38px] w-full rounded-xl border border-white/20 bg-neutral-800 px-3 text-xs text-white"
                >
                  {STORY_REPORT_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReportOpenForId(null)}
                    className="min-h-[36px] rounded-xl bg-white/10 px-3 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[36px] rounded-xl bg-amber-500 px-3.5 text-xs font-bold text-black cursor-pointer"
                  >
                    Submit Report
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
