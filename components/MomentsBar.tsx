'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import {
  Plus,
  X,
  Upload,
  Trash2,
  Camera,
  Video,
  Square,
  Play,
} from 'lucide-react';
import type { Moment, MomentMediaType, Profile } from '@/lib/types';
import { MOMENT_GRADIENTS, QUICK_EMOJIS, timeAgo } from '@/lib/constants';
import { uploadMediaFile, isSafePersistedMediaUrl } from '@/lib/media';
import { Avatar } from './Avatar';

export const MAX_STORY_VIDEO_SECONDS = 30;

function formatTimer(seconds: number): string {
  const clamped = Math.max(0, Math.min(MAX_STORY_VIDEO_SECONDS, seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function resolveStoryMedia(moment: Moment): {
  url: string | null;
  type: MomentMediaType;
} {
  const url = moment.media_url || moment.image_url || null;
  if (!url) return { url: null, type: '' };
  if (moment.media_type === 'image' || moment.media_type === 'video') {
    return { url, type: moment.media_type };
  }
  const isVideo =
    url.startsWith('data:video/') ||
    /\.(webm|mp4|mov|m4v|ogg)(\?|$)/i.test(url);
  return { url, type: isVideo ? 'video' : 'image' };
}

function pickSupportedVideoMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

interface MomentsBarProps {
  currentUser: Profile;
  moments: Moment[];
  profilesById: Record<string, Profile>;
  onCreateMoment: (data: {
    caption: string;
    emoji: string;
    bg_gradient: string;
    image_url?: string | null;
    media_url?: string | null;
    media_type?: MomentMediaType;
  }) => Promise<void>;
  onDeleteMoment: (id: string) => Promise<void>;
  onSelectUser: (profile: Profile) => void;
  onNotify?: (message: string) => void;
}

export function MomentsBar({
  currentUser,
  moments,
  profilesById,
  onCreateMoment,
  onDeleteMoment,
  onSelectUser,
  onNotify,
}: MomentsBarProps) {
  const [viewing, setViewing] = useState<Moment | null>(null);
  const [creating, setCreating] = useState(false);
  const [caption, setCaption] = useState('');
  const [emoji, setEmoji] = useState('☕');
  const [gradient, setGradient] = useState(MOMENT_GRADIENTS[0]);
  const [saving, setSaving] = useState(false);

  // Selected or captured story media (uploaded to Supabase Storage on publish)
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<MomentMediaType>('');

  // Live camera & 30s recording state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const clearRecordTimer = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
  }, []);

  const stopCameraStream = useCallback(() => {
    clearRecordTimer();
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.onstop = null;
        rec.stop();
      } catch {
        // ignore recorder stop errors during teardown
      }
    }
    recorderRef.current = null;
    recordedChunksRef.current = [];

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    setIsRecording(false);
    setRecordingSeconds(0);
    setCameraOpen(false);
  }, [clearRecordTimer]);

  const setManagedPreview = useCallback(
    (file: File | null, type: MomentMediaType) => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      if (!file) {
        setMediaFile(null);
        setMediaPreviewUrl(null);
        setMediaType('');
        return;
      }
      const nextUrl = URL.createObjectURL(file);
      previewUrlRef.current = nextUrl;
      setMediaFile(file);
      setMediaPreviewUrl(nextUrl);
      setMediaType(type);
    },
    []
  );

  // Attach active MediaStream to <video> element once camera UI mounts
  useEffect(() => {
    if (cameraOpen && liveVideoRef.current && streamRef.current) {
      liveVideoRef.current.srcObject = streamRef.current;
      void liveVideoRef.current.play().catch(() => {
        // autoplay may wait for gesture on some browsers
      });
    }
  }, [cameraOpen]);

  // Guaranteed cleanup on unmount
  useEffect(() => {
    return () => {
      stopCameraStream();
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, [stopCameraStream]);

  function handleCloseCreateModal() {
    stopCameraStream();
    setManagedPreview(null, '');
    setCameraError(null);
    setCaption('');
    setCreating(false);
  }

  function handleUploadMediaChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    stopCameraStream();
    setCameraError(null);

    const detectedType: MomentMediaType = file.type.startsWith('video/')
      ? 'video'
      : 'image';
    setManagedPreview(file, detectedType);
  }

  async function handleOpenCamera() {
    setCameraError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      const msg = 'Camera is unavailable in this browser. Use Upload Media instead.';
      setCameraError(msg);
      onNotify?.(msg);
      return;
    }

    stopCameraStream();
    setManagedPreview(null, '');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      streamRef.current = stream;
      setCameraOpen(true);
    } catch {
      const msg =
        'Camera or microphone permission was denied. You can still Upload Media.';
      setCameraError(msg);
      onNotify?.(msg);
    }
  }

  function handleCapturePhoto() {
    const video = liveVideoRef.current;
    const canvas = captureCanvasRef.current;
    if (!video || !canvas) return;

    const width = video.videoWidth || 720;
    const height = video.videoHeight || 1280;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          onNotify?.('Could not capture photo from camera.');
          return;
        }
        const photoFile = new File([blob], `story-photo-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        stopCameraStream();
        setManagedPreview(photoFile, 'image');
      },
      'image/jpeg',
      0.85
    );
  }

  function handleStopRecording() {
    clearRecordTimer();
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        stopCameraStream();
      }
    } else {
      stopCameraStream();
    }
  }

  function handleStartRecording() {
    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') {
      const msg =
        'Video recording is not supported in this browser. Try Photo or Upload Media.';
      setCameraError(msg);
      onNotify?.(msg);
      return;
    }

    recordedChunksRef.current = [];
    const mimeType = pickSupportedVideoMime();

    try {
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        clearRecordTimer();
        const finalMime =
          recorder.mimeType || mimeType || 'video/webm';
        const ext = finalMime.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(recordedChunksRef.current, { type: finalMime });
        recordedChunksRef.current = [];
        recorderRef.current = null;

        // Release camera tracks immediately after recording finishes
        if (streamRef.current) {
          for (const track of streamRef.current.getTracks()) {
            track.stop();
          }
          streamRef.current = null;
        }
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = null;
        }
        setIsRecording(false);
        setRecordingSeconds(0);
        setCameraOpen(false);

        if (blob.size > 0) {
          const videoFile = new File([blob], `story-video-${Date.now()}.${ext}`, {
            type: finalMime,
          });
          setManagedPreview(videoFile, 'video');
        }
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);

      clearRecordTimer();
      let elapsed = 0;
      recordTimerRef.current = window.setInterval(() => {
        elapsed += 1;
        setRecordingSeconds(elapsed);
        if (elapsed >= MAX_STORY_VIDEO_SECONDS) {
          clearRecordTimer();
          if (recorder.state !== 'inactive') {
            recorder.stop();
          }
        }
      }, 1000);
    } catch {
      const msg = 'Failed to start video recording. Please try Upload Media.';
      setCameraError(msg);
      onNotify?.(msg);
    }
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!caption.trim() && !mediaFile) return;

    setSaving(true);
    setCameraError(null);
    try {
      let uploadedUrl: string | null = null;
      let finalMediaType: MomentMediaType = '';

      if (mediaFile) {
        finalMediaType = mediaType || (mediaFile.type.startsWith('video/') ? 'video' : 'image');
        uploadedUrl = await uploadMediaFile({
          file: mediaFile,
          filename: mediaFile.name,
          folder: 'moments',
          userId: currentUser.id,
          compressImageMaxDim: finalMediaType === 'image' ? 1080 : undefined,
          contentType:
            mediaFile.type ||
            (finalMediaType === 'video' ? 'video/webm' : 'image/jpeg'),
        });
        if (!isSafePersistedMediaUrl(uploadedUrl)) {
          throw new Error('Upload produced an invalid media URL.');
        }
      }

      await onCreateMoment({
        caption: caption.trim(),
        emoji,
        bg_gradient: gradient,
        media_url: uploadedUrl,
        media_type: finalMediaType,
        image_url: finalMediaType === 'image' ? uploadedUrl : null,
      });

      handleCloseCreateModal();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Story upload failed. Please try again.';
      setCameraError(msg);
      onNotify?.(msg);
    } finally {
      setSaving(false);
    }
  }

  const viewingMedia = viewing ? resolveStoryMedia(viewing) : null;

  return (
    <>
      <section className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-3.5">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--hc-text)]">
              Public Stories
            </h2>
            <p className="text-[11px] text-[var(--hc-muted)]">
              Visible to everyone · Photo or 30s video
            </p>
          </div>
          <span className="text-[11px] text-[var(--hc-muted)] shrink-0">
            {moments.length} active
          </span>
        </div>

        <div className="flex items-center gap-3 overflow-x-auto pb-1">
          {/* Add Public Story button */}
          {!currentUser.is_suspended && (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="flex flex-col items-center gap-1.5 shrink-0 group cursor-pointer"
            >
              <div className="w-14 h-14 rounded-2xl border-2 border-dashed border-[var(--hc-accent-border)] bg-[var(--hc-accent-soft)] flex items-center justify-center text-[var(--hc-accent)] group-hover:scale-105 transition">
                <Plus className="w-6 h-6" />
              </div>
              <span className="text-[11px] font-medium text-[var(--hc-muted)] max-w-[68px] truncate">
                Add Story
              </span>
            </button>
          )}

          {moments.map((m) => {
            const author = profilesById[m.author_id];
            const media = resolveStoryMedia(m);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewing(m)}
                className="flex flex-col items-center gap-1.5 shrink-0 group cursor-pointer"
              >
                <div
                  className={`relative w-14 h-14 rounded-2xl p-0.5 bg-gradient-to-tr ${m.bg_gradient} group-hover:scale-105 transition`}
                >
                  <div className="w-full h-full rounded-[14px] bg-[var(--hc-surface)] flex items-center justify-center overflow-hidden text-xl relative">
                    {media.url && media.type === 'video' ? (
                      <>
                        <video
                          src={media.url}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-black/70 text-white flex items-center justify-center">
                          <Play className="w-2.5 h-2.5 fill-current" />
                        </span>
                      </>
                    ) : media.url && media.type === 'image' ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={media.url}
                        alt={m.caption || 'Public Story'}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{m.emoji || author?.avatar_emoji || '✨'}</span>
                    )}
                  </div>
                </div>
                <span className="text-[11px] font-medium text-[var(--hc-text)] max-w-[68px] truncate">
                  @{author?.username || 'member'}
                </span>
              </button>
            );
          })}

          {moments.length === 0 && (
            <p className="text-xs text-[var(--hc-muted)] pl-1">
              Share a photo or 30s video from around Hyderabad — chai runs, builds, or biryani finds!
            </p>
          )}
        </div>
      </section>

      {/* Story Viewer Modal */}
      {viewing && viewingMedia && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setViewing(null)}
        >
          <div
            className={`relative w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-3xl bg-gradient-to-br ${viewing.bg_gradient} text-white shadow-2xl min-h-[460px] flex flex-col justify-between p-5`}
            onClick={(e) => e.stopPropagation()}
          >
            {viewingMedia.url && viewingMedia.type === 'image' && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={viewingMedia.url}
                alt={viewing.caption || 'Public Story'}
                className="absolute inset-0 w-full h-full object-cover opacity-90"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/50 pointer-events-none" />

            <div className="relative z-10 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  const author = profilesById[viewing.author_id];
                  if (author) {
                    setViewing(null);
                    onSelectUser(author);
                  }
                }}
                className="flex items-center gap-2.5 cursor-pointer"
              >
                <Avatar profile={profilesById[viewing.author_id]} size="sm" />
                <div className="text-left">
                  <p className="text-sm font-bold leading-tight">
                    @{profilesById[viewing.author_id]?.username || 'member'}
                  </p>
                  <p className="text-[11px] text-white/80">
                    {timeAgo(viewing.created_at)}
                  </p>
                </div>
              </button>
              <div className="flex items-center gap-1.5">
                {viewing.author_id === currentUser.id && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteMoment(viewing.id);
                      setViewing(null);
                    }}
                    className="p-2 rounded-full bg-black/40 hover:bg-rose-600/80 transition cursor-pointer"
                    title="Delete story"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewing(null)}
                  className="p-2 rounded-full bg-black/40 hover:bg-black/60 transition cursor-pointer"
                  aria-label="Close story"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative z-10 text-center my-auto py-4 space-y-3">
              {viewingMedia.url && viewingMedia.type === 'video' ? (
                <video
                  src={viewingMedia.url}
                  controls
                  autoPlay
                  playsInline
                  className="w-full max-h-72 rounded-2xl bg-black/80 object-contain shadow-lg"
                />
              ) : !viewingMedia.url ? (
                <div className="text-6xl mb-2">{viewing.emoji}</div>
              ) : null}

              {viewing.caption && (
                <p className="text-base font-semibold leading-snug drop-shadow px-2">
                  {viewing.caption}
                </p>
              )}
            </div>

            <div className="relative z-10 text-[11px] text-white/75 text-center">
              Public Stories · Visible to everyone · Tap outside to close
            </div>
          </div>
        </div>
      )}

      {/* Add Public Story Modal */}
      {creating && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={handleCloseCreateModal}
        >
          <form
            onSubmit={handlePublish}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">Add Public Story</h3>
                <p className="text-[11px] text-[var(--hc-muted)]">
                  Visible to everyone · Photo or 30s video
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseCreateModal}
                className="p-1.5 rounded-lg hover:bg-[var(--hc-surface-2)] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Media Source Controls */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] hover:border-[var(--hc-accent)] transition cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[var(--hc-accent)]" />
                Upload Media
              </button>
              <button
                type="button"
                onClick={() => void handleOpenCamera()}
                className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] hover:border-[var(--hc-accent)] transition cursor-pointer"
              >
                <Camera className="w-4 h-4 text-[var(--hc-accent)]" />
                Open Camera
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,video/*"
                onChange={handleUploadMediaChange}
                className="hidden"
              />
            </div>

            {cameraError && (
              <div className="text-xs px-3 py-2 rounded-xl bg-amber-500/12 border border-amber-500/30 text-amber-500">
                {cameraError}
              </div>
            )}

            {/* Live Camera Box OR Story Preview */}
            {cameraOpen ? (
              <div className="space-y-2.5">
                <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3] flex items-center justify-center">
                  <video
                    ref={liveVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                  {isRecording && (
                    <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-600/90 text-white text-[11px] font-bold">
                      <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                      {formatTimer(recordingSeconds)} / 00:30
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={stopCameraStream}
                    className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                    title="Close camera"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <canvas ref={captureCanvasRef} className="hidden" />

                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleCapturePhoto}
                    disabled={isRecording}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold border border-[var(--hc-border)] bg-[var(--hc-surface-2)] hover:border-[var(--hc-accent)] disabled:opacity-45 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Photo
                  </button>
                  {!isRecording ? (
                    <button
                      type="button"
                      onClick={handleStartRecording}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500 cursor-pointer"
                    >
                      <Video className="w-3.5 h-3.5" />
                      Record 30s
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStopRecording}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500 cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      Stop ({formatTimer(recordingSeconds)} / 00:30)
                    </button>
                  )}
                </div>
              </div>
            ) : mediaPreviewUrl ? (
              <div className="relative rounded-2xl overflow-hidden bg-black/90 border border-[var(--hc-border)]">
                {mediaType === 'video' ? (
                  <video
                    src={mediaPreviewUrl}
                    controls
                    playsInline
                    className="w-full max-h-60 object-contain"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={mediaPreviewUrl}
                    alt="Story media preview"
                    className="w-full max-h-60 object-cover"
                  />
                )}
                <button
                  type="button"
                  onClick={() => setManagedPreview(null, '')}
                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-rose-600 transition cursor-pointer"
                  title="Remove media"
                  aria-label="Clear media"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div
                className={`relative rounded-2xl bg-gradient-to-br ${gradient} text-white p-6 min-h-[160px] flex flex-col items-center justify-center text-center overflow-hidden`}
              >
                <div className="relative z-10 space-y-2">
                  <div className="text-4xl">{emoji}</div>
                  <p className="text-sm font-semibold drop-shadow">
                    {caption || 'Evening Irani chai & Osmania biscuits!'}
                  </p>
                </div>
              </div>
            )}

            <input
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={140}
              placeholder="Add a caption for Hyderabad..."
              className="w-full rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-sm outline-none focus:border-[var(--hc-accent)]"
            />

            <div className="flex flex-wrap gap-1.5">
              {QUICK_EMOJIS.slice(0, 10).map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setEmoji(em)}
                  className={`w-8 h-8 rounded-lg text-base flex items-center justify-center border cursor-pointer ${
                    emoji === em
                      ? 'border-[var(--hc-accent)] bg-[var(--hc-accent-soft)]'
                      : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)]'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {MOMENT_GRADIENTS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGradient(g)}
                  className={`w-6 h-6 rounded-full bg-gradient-to-tr ${g} cursor-pointer ${
                    gradient === g
                      ? 'ring-2 ring-[var(--hc-accent)] ring-offset-2 ring-offset-[var(--hc-surface)]'
                      : ''
                  }`}
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={saving || isRecording || (!caption.trim() && !mediaFile)}
              className="w-full py-2.5 rounded-xl bg-[var(--hc-accent)] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
            >
              {saving ? 'Uploading & Sharing...' : 'Share Public Story'}
            </button>
          </form>
        </div>
      )}
    </>
  );
}
