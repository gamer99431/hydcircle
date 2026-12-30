'use client';

import { Motion } from '@/components/Motion';
import { DirectMessageNavIcon } from '@/components/circles/CircleCategoryMeta';

import { filterStoriesForFeed } from '@/lib/cities';
import { DEFAULT_CITY } from '@/lib/constants';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Flag,
  Globe,
  Heart,
  Image as ImageIcon,
  Infinity as InfinityIcon,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Square,
  Trash2,
  Type,
  Users,
  Video,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { formatRelativeTime } from '@/lib/feed-utils';
import {
  isSafePersistedMediaUrl,
  MAX_VIDEO_DURATION_SEC,
  normalizeContentType,
  probeVideoDurationSec,
  uploadHydCircleMedia,
  validateMediaFile,
  validateVideoDuration,
} from '@/lib/media';
import { isStaffRole } from '@/lib/rbac';
import { supabase } from '@/lib/supabase';
import { useAppBackLayer } from '@/lib/use-app-history';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import type {
  PublicProfile,
  Story,
  StoryLike,
  StoryVisibility,
  UserRole,
} from '@/lib/types';

interface MomentsBarProps {
  activeCity?: string;
  stories: Story[];
  storyLikes?: readonly StoryLike[];
  visibility?: StoryVisibility;
  openCreatorRequest?: { id: string; audience?: StoryVisibility } | null;
  onOpenCreatorRequestHandled?: () => void;
  openStoryRequest?: { id: string; storyId: string } | null;
  onOpenStoryRequestHandled?: () => void;
  acceptedFollowingIds?: Set<string>;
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
  onToggleStoryLike?: (story: Story) => void;
  onSendStoryReply?: (story: Story, replyText: string) => Promise<boolean>;
  onOpenUserPopup: (userId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

type CreatorView = 'picker' | 'camera' | 'create' | 'preview';
type CameraMode = 'story' | 'video' | 'boomerang';

interface CameraPrefs {
  defaultFrontCamera: boolean;
  toolbarSide: 'left' | 'right';
}

interface FilterPreset {
  id: string;
  label: string;
  cssFilter: string;
  swatch: string;
}

interface TextCardTheme {
  id: string;
  label: string;
  bgStart: string;
  bgEnd: string;
  textColor: string;
}

const CAM_PREFS_KEY = 'hydcircle_story_cam_prefs';
const MAX_VIDEO_STORY_SEC = MAX_VIDEO_DURATION_SEC;
const BOOMERANG_SEC = 3;

const FILTER_PRESETS: readonly FilterPreset[] = [
  { id: 'normal', label: 'Normal', cssFilter: 'none', swatch: '#ffffff' },
  {
    id: 'bw',
    label: 'B&W',
    cssFilter: 'grayscale(100%) contrast(1.12)',
    swatch: 'linear-gradient(135deg, #111 50%, #f5f5f5 50%)',
  },
  {
    id: 'warm',
    label: 'Warm',
    cssFilter: 'sepia(28%) saturate(1.22) brightness(1.04)',
    swatch: 'linear-gradient(135deg, #f59e0b, #fb923c)',
  },
  {
    id: 'vivid',
    label: 'Vivid',
    cssFilter: 'contrast(1.12) saturate(1.38)',
    swatch: 'linear-gradient(135deg, #ec4899, #8b5cf6)',
  },
  {
    id: 'cool',
    label: 'Cool',
    cssFilter: 'saturate(0.92) hue-rotate(14deg) brightness(1.04)',
    swatch: 'linear-gradient(135deg, #38bdf8, #6366f1)',
  },
  {
    id: 'moody',
    label: 'Film',
    cssFilter: 'contrast(1.18) brightness(0.92) saturate(0.85)',
    swatch: 'linear-gradient(135deg, #27272a, #52525b)',
  },
] as const;

const TEXT_CARD_THEMES: readonly TextCardTheme[] = [
  {
    id: 'obsidian',
    label: 'Black',
    bgStart: '#0c1014',
    bgEnd: '#25292e',
    textColor: '#f5f5f5',
  },
  {
    id: 'paper',
    label: 'White',
    bgStart: '#ffffff',
    bgEnd: '#e5e7eb',
    textColor: '#09090b',
  },
  {
    id: 'graphite',
    label: 'Slate',
    bgStart: '#18181b',
    bgEnd: '#3f3f46',
    textColor: '#ffffff',
  },
  {
    id: 'night',
    label: 'Night',
    bgStart: '#090d16',
    bgEnd: '#1e1b4b',
    textColor: '#f8fafc',
  },
  {
    id: 'chai',
    label: 'Chai',
    bgStart: '#2b1810',
    bgEnd: '#78350f',
    textColor: '#fffbeb',
  },
  {
    id: 'emerald',
    label: 'Mint',
    bgStart: '#052e16',
    bgEnd: '#065f46',
    textColor: '#ecfdf5',
  },
] as const;

const STORY_REPORT_REASONS = [
  'Spam or misleading content',
  'Harassment or hate',
  'Inappropriate or unsafe media',
] as const;

const DEFAULT_CAM_PREFS: CameraPrefs = {
  defaultFrontCamera: true,
  toolbarSide: 'left',
};

const AUDIENCE_ORDER: readonly StoryVisibility[] = ['public', 'followers'];

function nextAudience(current: StoryVisibility): StoryVisibility {
  const index = AUDIENCE_ORDER.indexOf(current);
  return AUDIENCE_ORDER[(index + 1) % AUDIENCE_ORDER.length];
}

function readCameraPrefs(): CameraPrefs {
  if (typeof window === 'undefined') return DEFAULT_CAM_PREFS;
  try {
    const raw = window.localStorage.getItem(CAM_PREFS_KEY);
    if (!raw) return DEFAULT_CAM_PREFS;
    const parsed = JSON.parse(raw) as Partial<CameraPrefs>;
    return {
      defaultFrontCamera:
        typeof parsed.defaultFrontCamera === 'boolean'
          ? parsed.defaultFrontCamera
          : true,
      toolbarSide: parsed.toolbarSide === 'right' ? 'right' : 'left',
    };
  } catch {
    return DEFAULT_CAM_PREFS;
  }
}

function saveCameraPrefs(prefs: CameraPrefs) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CAM_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

async function renderTextStoryToBlob(params: {
  text: string;
  theme: TextCardTheme;
  isPrivate: boolean;
  username: string;
}): Promise<Blob> {
  const { text, theme, isPrivate, username } = params;
  const width = 1080;
  const height = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize story canvas.');
  }

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, theme.bgStart);
  grad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative border glow
  ctx.strokeStyle =
    theme.textColor === '#09090b'
      ? 'rgba(0,0,0,0.08)'
      : 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 48, width - 96, height - 96);

  // Main centered wrapped text
  const cleanText = text.trim();
  const fontSize = cleanText.length > 140 ? 54 : cleanText.length > 70 ? 68 : 84;
  ctx.fillStyle = theme.textColor;
  ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxLineWidth = width - 190;
  const lines: string[] = [];
  for (const para of cleanText.split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxLineWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }

  const lineHeight = fontSize * 1.28;
  const totalHeight = lines.length * lineHeight;
  let y = height / 2 - totalHeight / 2 + lineHeight / 2;
  for (const line of lines.slice(0, 14)) {
    ctx.fillText(line, width / 2, y);
    y += lineHeight;
  }

  // Subtle CityCircle watermark
  ctx.globalAlpha = 0.65;
  ctx.font =
    '700 30px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(
    `@${username} · ${isPrivate ? 'Followers Only' : 'CityCircle'}`,
    width / 2,
    height - 110
  );
  ctx.globalAlpha = 1;

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('Could not export story card.')),
      'image/png',
      0.92
    );
  });
}

export default function MomentsBar({
  activeCity = DEFAULT_CITY,
  stories,
  storyLikes = [],
  visibility = 'public',
  openCreatorRequest = null,
  onOpenCreatorRequestHandled,
  openStoryRequest = null,
  onOpenStoryRequestHandled,
  acceptedFollowingIds,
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
  onToggleStoryLike,
  onSendStoryReply,
  onOpenUserPopup,
  onNotify,
}: MomentsBarProps) {
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const previewObjectUrlRef = useRef<string | null>(null);
  const lastTapAtRef = useRef<number>(0);
  const lastFlipAtRef = useRef<number>(0);

  const isPrivateTray = visibility === 'followers';

  // Creator modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [creatorView, setCreatorView] = useState<CreatorView>('picker');
  const [targetVisibility, setTargetVisibility] =
    useState<StoryVisibility>('public');

  // Camera preferences & controls
  const [camPrefs, setCamPrefs] = useState<CameraPrefs>(DEFAULT_CAM_PREFS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [flashOn, setFlashOn] = useState(false);
  const [screenFlashPulse, setScreenFlashPulse] = useState(false);
  const [flipPulse, setFlipPulse] = useState(false);
  const [sensorLabel, setSensorLabel] = useState('');
  const [cameraMode, setCameraMode] = useState<CameraMode>('story');
  const [activeFilterId, setActiveFilterId] = useState<string>('normal');
  const [showEffectsBar, setShowEffectsBar] = useState(true);
  const [toolsExpanded, setToolsExpanded] = useState(false);

  // Recording & captured media state
  const [recordingVideo, setRecordingVideo] = useState(false);
  const [recordingMaxSec, setRecordingMaxSec] = useState(MAX_VIDEO_STORY_SEC);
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

  // Text card ("Aa Create") state
  const [createText, setCreateText] = useState('');
  const [textThemeId, setTextThemeId] = useState<string>(TEXT_CARD_THEMES[0].id);

  // Viewer modal state
  const [viewerAuthorId, setViewerAuthorId] = useState<string | null>(null);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [viewerPaused, setViewerPaused] = useState(false);
  const [replyInputFocused, setReplyInputFocused] = useState(false);
  const [storyReplyDraft, setStoryReplyDraft] = useState('');
  const [sendingStoryReply, setSendingStoryReply] = useState(false);
  const [storyHeartPopKey, setStoryHeartPopKey] = useState(0);
  const [likersDrawerOpen, setLikersDrawerOpen] = useState(false);
  const holdStartedAtRef = useRef<number>(0);
  const [confirmDeleteStoryId, setConfirmDeleteStoryId] = useState<
    string | null
  >(null);
  const [reportOpenForId, setReportOpenForId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<string>(
    STORY_REPORT_REASONS[0]
  );

  useBodyScrollLock(createOpen || Boolean(viewerAuthorId));

  // Hydrate camera prefs client-side only
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = readCameraPrefs();
      setCamPrefs(saved);
      setFacingMode(saved.defaultFrontCamera ? 'user' : 'environment');
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const activeFilter = useMemo(
    () =>
      FILTER_PRESETS.find((f) => f.id === activeFilterId) ?? FILTER_PRESETS[0],
    [activeFilterId]
  );

  const activeTextTheme = useMemo(
    () =>
      TEXT_CARD_THEMES.find((t) => t.id === textThemeId) ?? TEXT_CARD_THEMES[0],
    [textThemeId]
  );

  const stopHardwareTracksOnly = useCallback(() => {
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
  }, []);

  const stopCameraTracks = useCallback(() => {
    stopHardwareTracksOnly();
    setCameraReady(false);
    setRecordingVideo(false);
    setFlashOn(false);
  }, [stopHardwareTracksOnly]);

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

  const openStoryCreator = useCallback(
    (
      initialView: CreatorView = 'picker',
      audienceOverride?: StoryVisibility
    ) => {
      setTargetVisibility(audienceOverride ?? 'public');
      setSettingsOpen(false);
      setFormError('');
      setCameraError('');
      clearCapturedPreview();
      setCreatorView(initialView);
      setCreateOpen(true);
    },
    [clearCapturedPreview]
  );

  useEffect(() => {
    if (!openCreatorRequest) return;
    const timer = window.setTimeout(() => {
      openStoryCreator('picker', openCreatorRequest.audience);
      onOpenCreatorRequestHandled?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [openCreatorRequest, onOpenCreatorRequestHandled, openStoryCreator]);

  const closeCreateModal = useCallback(() => {
    stopCameraTracks();
    clearCapturedPreview();
    setCaption('');
    setCreateText('');
    setCameraError('');
    setSettingsOpen(false);
    setCreateOpen(false);
    setCreatorView('picker');
  }, [clearCapturedPreview, stopCameraTracks]);

  useAppBackLayer({
    kind: 'story-creator',
    active: createOpen,
    onClose: closeCreateModal,
  });
  useAppBackLayer({
    kind: 'story-camera-settings',
    active: createOpen && settingsOpen,
    onClose: () => setSettingsOpen(false),
  });
  useAppBackLayer({
    kind: 'story-viewer',
    active: Boolean(viewerAuthorId),
    onClose: () => {
      setLikersDrawerOpen(false);
      setViewerAuthorId(null);
    },
  });
  useAppBackLayer({
    kind: 'story-likers',
    active: Boolean(viewerAuthorId && likersDrawerOpen),
    onClose: () => setLikersDrawerOpen(false),
  });
  useAppBackLayer({
    kind: 'story-delete-confirm',
    active: Boolean(viewerAuthorId && confirmDeleteStoryId),
    onClose: () => setConfirmDeleteStoryId(null),
  });
  useAppBackLayer({
    kind: 'story-report',
    active: Boolean(viewerAuthorId && reportOpenForId),
    onClose: () => setReportOpenForId(null),
  });

  const updateCamPrefs = useCallback((next: CameraPrefs) => {
    setCamPrefs(next);
    saveCameraPrefs(next);
    setFacingMode(next.defaultFrontCamera ? 'user' : 'environment');
  }, []);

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
      if (settingsOpen) {
        setSettingsOpen(false);
      } else if (reportOpenForId) {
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
    settingsOpen,
    viewerAuthorId,
  ]);

  const startLiveCamera = useCallback(
    async (mode: 'user' | 'environment') => {
      stopCameraTracks();
      setCameraError('');
      setCameraReady(false);
      setSensorLabel('');

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCameraError(
          'Live camera is not available on this device. Tap the gallery icon to upload a photo or video.'
        );
        return;
      }

      const highResVideo: MediaTrackConstraints = {
        facingMode: { ideal: mode },
        width: { ideal: 4096 },
        height: { ideal: 3072 },
      };

      const applyStream = async (stream: MediaStream) => {
        streamRef.current = stream;
        const vTrack = stream.getVideoTracks()[0];
        if (vTrack && typeof vTrack.getSettings === 'function') {
          const s = vTrack.getSettings();
          if (s.width && s.height) {
            const mp = (s.width * s.height) / 1_000_000;
            setSensorLabel(
              mp >= 2 ? `${mp.toFixed(mp >= 10 ? 0 : 1)} MP` : `${s.width}×${s.height}`
            );
          }
        }
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = stream;
          await liveVideoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      };

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: highResVideo,
          audio: true,
        });
        await applyStream(stream);
      } catch {
        // Fallback 1: high-res video only (if mic permission is denied)
        try {
          const videoOnly = await navigator.mediaDevices.getUserMedia({
            video: highResVideo,
            audio: false,
          });
          await applyStream(videoOnly);
        } catch {
          // Fallback 2: basic constraint for older cameras
          try {
            const basic = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: mode },
              audio: false,
            });
            await applyStream(basic);
          } catch {
            setCameraError(
              'Camera permission was denied or no camera was detected. Use Upload to share a story.'
            );
          }
        }
      }
    },
    [stopCameraTracks]
  );

  const flipCamera = useCallback(() => {
    const now = Date.now();
    if (now - lastFlipAtRef.current < 450) return;
    lastFlipAtRef.current = now;
    setFlipPulse(true);
    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
    window.setTimeout(() => setFlipPulse(false), 520);
  }, []);

  const handleViewfinderTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLVideoElement>) => {
      const now = Date.now();
      const delta = now - lastTapAtRef.current;
      if (delta > 40 && delta < 300) {
        e.preventDefault();
        lastTapAtRef.current = 0;
        flipCamera();
      } else {
        lastTapAtRef.current = now;
      }
    },
    [flipCamera]
  );

  // Start/stop camera cleanly when entering/leaving full-screen camera view
  useEffect(() => {
    if (!createOpen || creatorView !== 'camera') {
      stopHardwareTracksOnly();
      return;
    }
    const timer = window.setTimeout(() => {
      void startLiveCamera(facingMode);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      stopHardwareTracksOnly();
    };
  }, [
    createOpen,
    creatorView,
    facingMode,
    startLiveCamera,
    stopHardwareTracksOnly,
  ]);

  // Auto-stop video / boomerang recording countdown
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

  async function toggleFlash() {
    const nextFlash = !flashOn;
    setFlashOn(nextFlash);
    const track = streamRef.current?.getVideoTracks()[0];
    if (track && typeof track.applyConstraints === 'function') {
      try {
        await track.applyConstraints({
          advanced: [{ torch: nextFlash } as MediaTrackConstraintSet],
        });
      } catch {
        // Device camera does not expose hardware torch; visual flash pulse still works for photos
      }
    }
  }

  // Active non-expired stories matching THIS feed's visibility (public vs followers-only)
  const activeStories = useMemo(
    () =>
      filterStoriesForFeed({
        stories,
        tabVisibility: visibility,
        activeCity,
        currentUserId,
        acceptedFollowingIds,
        profilesById,
        blockedIds,
        nowMs,
      }),
    [
      acceptedFollowingIds,
      activeCity,
      blockedIds,
      currentUserId,
      nowMs,
      profilesById,
      stories,
      visibility,
    ]
  );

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

  // Open specific story when requested from Notifications
  useEffect(() => {
    if (!openStoryRequest) return;
    const match = activeStories.find((s) => s.id === openStoryRequest.storyId);
    if (!match) return;
    const list = storiesByAuthor.get(match.author_id) ?? [];
    const idx = Math.max(
      0,
      list.findIndex((item) => item.id === match.id)
    );
    const timer = window.setTimeout(() => {
      setViewerAuthorId(match.author_id);
      setViewerIndex(idx);
      setConfirmDeleteStoryId(null);
      setReportOpenForId(null);
      setLikersDrawerOpen(false);
      onOpenStoryRequestHandled?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    activeStories,
    onOpenStoryRequestHandled,
    openStoryRequest,
    storiesByAuthor,
  ]);

  // Auto-advance photo stories after duration (pauses on press-and-hold, reply focus, or open drawers)
  useEffect(() => {
    if (
      !currentStory ||
      viewerPaused ||
      replyInputFocused ||
      likersDrawerOpen ||
      reportOpenForId ||
      confirmDeleteStoryId
    ) {
      return;
    }
    if (currentStory.media_type === 'video') return;
    const durationMs =
      Math.min(15, Math.max(4, currentStory.duration_sec || 6)) * 1000;
    const timer = window.setTimeout(() => {
      advanceViewer();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [
    advanceViewer,
    confirmDeleteStoryId,
    currentStory,
    likersDrawerOpen,
    replyInputFocused,
    reportOpenForId,
    viewerPaused,
  ]);

  async function handleFileChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    clearCapturedPreview();
    const cleanMime = normalizeContentType(file.type, file.name);
    const isVid = cleanMime.startsWith('video/');
    const isImg = cleanMime.startsWith('image/');

    if (!isVid && !isImg) {
      const msg = 'Please select a photo or video file for your story.';
      setFormError(msg);
      onNotify(msg, 'error');
      return;
    }

    const fileCheck = validateMediaFile(file, file.name, cleanMime);
    if (!fileCheck.ok) {
      setFormError(fileCheck.error);
      onNotify(fileCheck.error, 'error');
      return;
    }

    let nextDurationSec = 6;
    if (isVid) {
      try {
        const dur = await probeVideoDurationSec(file);
        const durCheck = validateVideoDuration(dur, MAX_VIDEO_STORY_SEC);
        if (!durCheck.ok) {
          setFormError(durCheck.error);
          onNotify(durCheck.error, 'error');
          return;
        }
        nextDurationSec = durCheck.durationSec;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Could not verify video duration.';
        setFormError(msg);
        onNotify(msg, 'error');
        return;
      }
    }

    const localUrl = URL.createObjectURL(file);
    previewObjectUrlRef.current = localUrl;

    setCapturedDurationSec(nextDurationSec);
    setCapturedBlob(file);
    setCapturedFilename(file.name);
    setCapturedMime(isVid ? 'video' : 'image');
    setCapturedContentType(cleanMime);
    setCapturedPreviewUrl(localUrl);
    setCreateOpen(true);
    setCreatorView('preview');
  }

  async function handleSnapPhoto() {
    const video = liveVideoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera is still warming up — try again in a moment.');
      return;
    }

    if (flashOn) {
      setScreenFlashPulse(true);
      window.setTimeout(() => setScreenFlashPulse(false), 180);
    }

    const finalizeCapturedBlob = (blob: Blob, ext = 'jpg', mime = 'image/jpeg') => {
      clearCapturedPreview();
      const url = URL.createObjectURL(blob);
      previewObjectUrlRef.current = url;
      setCapturedBlob(blob);
      setCapturedFilename(`story-${crypto.randomUUID()}.${ext}`);
      setCapturedMime('image');
      setCapturedContentType(mime);
      setCapturedDurationSec(7);
      setCapturedPreviewUrl(url);
      stopCameraTracks();
      setCreatorView('preview');
    };

    // 1. Try native hardware ImageCapture API (full phone megapixel sensor on Android Chrome)
    const videoTrack = streamRef.current?.getVideoTracks()[0];
    type ImageCaptureLike = {
      getPhotoCapabilities?: () => Promise<{
        imageWidth?: { max?: number };
        imageHeight?: { max?: number };
      }>;
      takePhoto: (settings?: {
        imageWidth?: number;
        imageHeight?: number;
        fillLightMode?: 'auto' | 'flash' | 'off';
      }) => Promise<Blob>;
    };
    const ImageCaptureCtor = (
      window as unknown as {
        ImageCapture?: new (track: MediaStreamTrack) => ImageCaptureLike;
      }
    ).ImageCapture;

    if (videoTrack && typeof ImageCaptureCtor === 'function') {
      try {
        const ic = new ImageCaptureCtor(videoTrack);
        let photoSettings: {
          imageWidth?: number;
          imageHeight?: number;
          fillLightMode?: 'auto' | 'flash' | 'off';
        } = { fillLightMode: flashOn ? 'flash' : 'off' };
        if (typeof ic.getPhotoCapabilities === 'function') {
          const caps = await ic.getPhotoCapabilities().catch(() => null);
          if (caps?.imageWidth?.max && caps?.imageHeight?.max) {
            photoSettings = {
              ...photoSettings,
              imageWidth: caps.imageWidth.max,
              imageHeight: caps.imageHeight.max,
            };
          }
        }
        const rawPhotoBlob = await ic.takePhoto(photoSettings);
        const needsCanvasPass =
          activeFilter.cssFilter !== 'none' || facingMode === 'user';

        // Use untouched full-megapixel photo directly (no byte-size cap) when no filter/mirror is needed
        if (!needsCanvasPass && rawPhotoBlob.size > 0) {
          finalizeCapturedBlob(rawPhotoBlob, 'jpg', rawPhotoBlob.type || 'image/jpeg');
          return;
        }

        // Apply filter/mirror (or size cap) at full native sensor dimensions up to 4096px edge
        const bmp = await createImageBitmap(rawPhotoBlob);
        const maxEdge = 4096;
        const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bmp.width * scale));
        canvas.height = Math.max(1, Math.round(bmp.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          if (activeFilter.cssFilter !== 'none') {
            ctx.filter = activeFilter.cssFilter;
          }
          if (facingMode === 'user') {
            ctx.translate(canvas.width, 0);
            ctx.scale(-1, 1);
          }
          ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
          bmp.close();
          const processed = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, 'image/jpeg', 0.92)
          );
          if (processed) {
            finalizeCapturedBlob(processed);
            return;
          }
        } else {
          bmp.close();
        }
      } catch {
        // Fall through to full-resolution video-frame capture (e.g., iOS Safari)
      }
    }

    // 2. Fallback: high-res stream frame grab (iOS Safari negotiates up to native sensor res)
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (activeFilter.cssFilter !== 'none') {
      ctx.filter = activeFilter.cssFilter;
    }
    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        finalizeCapturedBlob(blob);
      },
      'image/jpeg',
      0.92
    );
  }

  function startVideoRecording(maxSec = MAX_VIDEO_STORY_SEC) {
    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') {
      setCameraError('Video recording is not supported in this browser.');
      return;
    }

    const chunks: BlobPart[] = [];
    const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : MediaRecorder.isTypeSupported('video/mp4')
        ? 'video/mp4'
        : 'video/webm';

    const recorder = new MediaRecorder(stream, { mimeType: preferredMime });
    recorderRef.current = recorder;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onstop = () => {
      const cleanType = preferredMime.split(';')[0] || 'video/webm';
      const ext = cleanType.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: cleanType });
      setRecordingVideo(false);
      if (blob.size <= 0) return;

      clearCapturedPreview();
      const url = URL.createObjectURL(blob);
      previewObjectUrlRef.current = url;
      setCapturedBlob(blob);
      setCapturedFilename(`story-${crypto.randomUUID()}.${ext}`);
      setCapturedMime('video');
      setCapturedContentType(cleanType);
      setCapturedDurationSec(Math.min(MAX_VIDEO_STORY_SEC, maxSec));
      setCapturedPreviewUrl(url);
      stopCameraTracks();
      setCreatorView('preview');
    };

    setRecordingMaxSec(maxSec);
    setSecondsLeft(maxSec);
    setRecordingVideo(true);
    recorder.start(250);
  }

  function stopVideoRecording() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }

  function handleShutterTap() {
    if (recordingVideo) {
      stopVideoRecording();
      return;
    }
    if (cameraMode === 'boomerang') {
      startVideoRecording(BOOMERANG_SEC);
      return;
    }
    if (cameraMode === 'video') {
      startVideoRecording(MAX_VIDEO_STORY_SEC);
      return;
    }
    void handleSnapPhoto();
  }

  async function handlePrepareTextCard() {
    if (!createText.trim()) {
      setFormError('Type something to create your text story card.');
      return;
    }
    try {
      setFormError('');
      const blob = await renderTextStoryToBlob({
        text: createText,
        theme: activeTextTheme,
        isPrivate: targetVisibility === 'followers',
        username: currentUsername,
      });
      clearCapturedPreview();
      const url = URL.createObjectURL(blob);
      previewObjectUrlRef.current = url;
      setCapturedBlob(blob);
      setCapturedFilename(`story-card-${crypto.randomUUID()}.png`);
      setCapturedMime('image');
      setCapturedContentType('image/png');
      setCapturedDurationSec(8);
      setCapturedPreviewUrl(url);
      setCreatorView('preview');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Could not create text card.'
      );
    }
  }

  async function handlePublishStory(e: React.FormEvent) {
    e.preventDefault();
    if (!capturedBlob) {
      setFormError('Capture or select a photo/video first.');
      return;
    }

    setPublishing(true);
    setFormError('');

    try {
      let persistedUrl = '';

      if (isLocalPreview) {
        persistedUrl = URL.createObjectURL(capturedBlob);
      } else {
        const uploaded = await uploadHydCircleMedia({
          file: capturedBlob,
          filename: capturedFilename || 'story.jpg',
          folder: 'stories',
          userId: currentUserId,
          contentType: capturedContentType,
          skipDurationCheck: true,
        });
        persistedUrl = uploaded.url;
      }

      if (
        !isSafePersistedMediaUrl(persistedUrl, {
          allowBlobUrl: isLocalPreview,
        })
      ) {
        throw new Error('Story media URL could not be verified.');
      }

      const createdAtIso = new Date().toISOString();
      const expiresAtIso = new Date(
        Date.now() + 24 * 60 * 60 * 1000
      ).toISOString();
      const durationSec = Math.min(
        MAX_VIDEO_STORY_SEC,
        capturedDurationSec
      );

      if (isLocalPreview) {
        const localStory: Story = {
          id: `local-story-${crypto.randomUUID()}`,
          visibility: targetVisibility,
          city_slug: activeCity,
          author_id: currentUserId,
          caption: caption.trim(),
          media_url: persistedUrl,
          media_type: capturedMime,
          duration_sec: durationSec,
          expires_at: expiresAtIso,
          created_at: createdAtIso,
        };
        onStoryCreated(localStory);
        onNotify(
          targetVisibility === 'followers'
            ? 'Story shared with your followers for 24h!'
            : 'Public story shared for 24 hours!',
          'success'
        );
        closeCreateModal();
        return;
      }

      const { data, error } = await supabase
        .from('stories')
        .insert({
          city_slug: activeCity,
          author_id: currentUserId,
          visibility: targetVisibility,
          caption: caption.trim(),
          media_url: persistedUrl,
          media_type: capturedMime,
          duration_sec: durationSec,
          expires_at: expiresAtIso,
        })
        .select('*');

      if (error || !data || data.length === 0) {
        throw new Error(error?.message || 'Could not publish story.');
      }

      const createdStories = data as Story[];
      createdStories.forEach((story) => onStoryCreated(story));
      onNotify(
        targetVisibility === 'followers'
          ? 'Story shared with your followers for 24h!'
          : 'Public story shared for 24 hours!',
        'success'
      );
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
    onNotify('Story reported to CityCircle moderators.', 'success');
  }

  const currentStoryLikes = currentStory
    ? storyLikes.filter(
        (item) =>
          item.story_id === currentStory.id && !blockedIds.has(item.user_id)
      )
    : [];

  const currentStoryLikedByMe = currentStoryLikes.some(
    (item) => item.user_id === currentUserId
  );

  async function handleStoryReplySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!currentStory || sendingStoryReply) return;
    const clean = storyReplyDraft.trim();
    if (!clean) return;
    if (!onSendStoryReply) return;
    setSendingStoryReply(true);
    const ok = await onSendStoryReply(currentStory, clean);
    setSendingStoryReply(false);
    if (ok) {
      setStoryReplyDraft('');
      setReplyInputFocused(false);
    }
  }

  function handleStoryHeartClick() {
    if (!currentStory || !onToggleStoryLike) return;
    if (!currentStoryLikedByMe) {
      setStoryHeartPopKey((prev) => prev + 1);
    }
    onToggleStoryLike(currentStory);
  }

  const myActiveStories = storiesByAuthor.get(currentUserId) ?? [];
  const otherAuthorIds = orderedAuthorIds.filter((id) => id !== currentUserId);
  const progressRatio =
    recordingMaxSec > 0
      ? Math.min(1, Math.max(0, (recordingMaxSec - secondsLeft) / recordingMaxSec))
      : 0;

  return (
    <>
      {/* Hidden device gallery input reused by Picker + Live Camera */}
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*,video/*"
        onChange={(e) => void handleFileChosen(e)}
        className="hidden"
      />

      {/* Option G Vertical Rounded 24h Story Preview Cards */}
      <section
        aria-label={
          isPrivateTray ? '24h Followers-Only Stories' : '24h Public Stories'
        }
        className="w-full space-y-2"
      >
        {isPrivateTray && (
          <div className="flex items-center justify-between px-0.5">
            <span
              data-testid="followers-only-stories-badge"
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-muted)]"
            >
              <Lock className="h-3 w-3" />
              <span>Followers Only</span>
            </span>
          </div>
        )}

        <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
          {/* "Your Story" Vertical Preview Card */}
          <div className="relative h-[124px] w-[86px] shrink-0 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] transition hover:border-[var(--accent)]">
            <button
              type="button"
              aria-label={
                myActiveStories.length > 0
                  ? 'View your active story'
                  : 'Add to your story'
              }
              onClick={() => {
                if (myActiveStories.length > 0) {
                  setViewerAuthorId(currentUserId);
                  setViewerIndex(0);
                  setConfirmDeleteStoryId(null);
                  setReportOpenForId(null);
                } else {
                  openStoryCreator('picker');
                }
              }}
              className="relative flex h-full w-full flex-col items-center justify-between p-2 text-center cursor-pointer"
            >
              {/* Background preview if user has an active image story */}
              {myActiveStories.length > 0 &&
              myActiveStories[myActiveStories.length - 1]?.media_type ===
                'image' ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={myActiveStories[myActiveStories.length - 1].media_url}
                    alt="Your active story"
                    className="absolute inset-0 h-full w-full object-cover opacity-75"
                  />
                  <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/15" />
                </>
              ) : (
                <span className="absolute inset-0 bg-gradient-to-b from-[var(--surface-2)]/60 to-[var(--surface)]" />
              )}

              {/* Circular Avatar */}
              <div className="relative z-10 mt-2.5">
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-full p-[2px] ${
                    myActiveStories.length > 0
                      ? ''
                      : 'border border-dashed border-[var(--border)]'
                  }`}
                  style={
                    myActiveStories.length > 0
                      ? {
                          background:
                            'linear-gradient(135deg, var(--accent), var(--brand-end))',
                        }
                      : undefined
                  }
                >
                  <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[var(--surface)] text-lg">
                    {currentUserAvatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={currentUserAvatarUrl}
                        alt={`@${currentUsername}`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span>{currentUserAvatarIcon || '🦊'}</span>
                    )}
                  </span>
                </span>
              </div>

              <span
                className={`relative z-10 w-full truncate text-[11px] font-semibold ${
                  myActiveStories.length > 0 &&
                  myActiveStories[myActiveStories.length - 1]?.media_type ===
                    'image'
                    ? 'text-white drop-shadow-xs'
                    : 'text-[var(--text)]'
                }`}
              >
                Your Story
              </span>
            </button>

            <button
              type="button"
              data-testid={`add-story-btn-${visibility}`}
              aria-label="Add new story"
              onClick={() => openStoryCreator('picker')}
              className="absolute right-1.5 top-1.5 z-20 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] shadow-md ring-2 ring-[var(--surface)] transition hover:scale-110 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
            </button>
          </div>

          {/* Friends / Community Vertical Story Preview Cards */}
          {otherAuthorIds.map((authorId) => {
            const author = profilesById[authorId];
            const authorStories = storiesByAuthor.get(authorId) ?? [];
            const handle = author?.username || 'member';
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
                className="group relative flex h-[124px] w-[86px] shrink-0 flex-col items-center justify-between overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 text-center transition hover:border-[var(--accent)] cursor-pointer"
              >
                {latest?.media_type === 'image' ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={latest.media_url}
                      alt={`@${handle} story`}
                      className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/15" />
                  </>
                ) : (
                  <span className="absolute inset-0 bg-gradient-to-b from-[var(--surface-2)]/60 to-[var(--surface)]" />
                )}

                {/* Upper-center circular avatar with gradient ring */}
                <span
                  className="relative z-10 mt-2.5 flex h-11 w-11 items-center justify-center rounded-full p-[2px] shadow-md transition group-hover:scale-105"
                  style={{
                    background:
                      'linear-gradient(135deg, var(--accent), var(--brand-end))',
                  }}
                >
                  <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[var(--surface)] p-[1.5px]">
                    <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[var(--surface-2)] text-base">
                      {author?.avatar_url ? (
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
                </span>

                <span
                  className={`relative z-10 w-full truncate text-[11px] font-semibold ${
                    latest?.media_type === 'image'
                      ? 'text-white drop-shadow-xs'
                      : 'text-[var(--text)]'
                  }`}
                >
                  @{handle}
                </span>
              </button>
            );
          })}

          {orderedAuthorIds.length === 0 && (
            <button
              type="button"
              onClick={() => openStoryCreator('picker')}
              className="flex h-[124px] min-w-[152px] shrink-0 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-3.5 text-center text-xs font-semibold text-[var(--text-muted)] transition hover:border-[var(--accent)] hover:text-[var(--text)] cursor-pointer"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--text)]">
                <Camera className="h-4 w-4" />
              </span>
              <span className="leading-snug">
                {isPrivateTray
                  ? 'Share first Followers story'
                  : 'Add first 24h story'}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* ================================================================
          PORTALED FULL-SCREEN STORY CREATOR & 100dvh OLED STORY VIEWER
         ================================================================ */}
      {typeof document !== 'undefined' &&
        createPortal(
          <>
      <Motion kind="sheet" scrollLock>{createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            isPrivateTray ? 'Add to followers-only story' : 'Add to public story'
          }
          data-testid="story-creator-modal"
          className="cc-panel fixed inset-0 z-50 flex flex-col bg-[#0c1014] text-white"
        >
          {/* Screen flash pulse when taking photo with flash enabled */}
          {screenFlashPulse && (
            <div className="pointer-events-none fixed inset-0 z-[70] bg-white/85 transition-opacity" />
          )}

          {/* ---------- VIEW 1: "Add to story" Picker Sheet ---------- */}
          {creatorView === 'picker' && (
            <div className="mx-auto flex h-full w-full max-w-lg flex-col">
              {/* Header */}
              <div className="flex items-center justify-between gap-2 px-4 py-3.5 safe-pt">
                <button
                  type="button"
                  aria-label="Close Add to story"
                  onClick={closeCreateModal}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="h-6 w-6" />
                </button>

                <div className="text-center">
                  <h2 className="text-base font-extrabold tracking-tight">
                    Add to story
                  </h2>
                </div>

                <button
                  type="button"
                  aria-label="Camera settings"
                  onClick={() => setSettingsOpen(true)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/10 cursor-pointer"
                >
                  <Settings className="h-5 w-5" />
                </button>
              </div>

              {/* Audience Scope Pill Toggle (Public | Followers Only) */}
              <div className="px-4 pb-3">
                <div
                  role="group"
                  aria-label="Story audience"
                  data-testid="story-audience-toggle"
                  className="grid grid-cols-2 gap-1 rounded-2xl border border-white/12 bg-[#14181d] p-1"
                >
                  <button
                    type="button"
                    data-testid="story-audience-public"
                    onClick={() => setTargetVisibility('public')}
                    aria-pressed={targetVisibility === 'public'}
                    className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      targetVisibility === 'public'
                        ? 'bg-white text-black'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>Public</span>
                  </button>
                  <button
                    type="button"
                    data-testid="story-audience-followers"
                    onClick={() => setTargetVisibility('followers')}
                    aria-pressed={targetVisibility === 'followers'}
                    className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      targetVisibility === 'followers'
                        ? 'bg-white text-black'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>Followers Only</span>
                  </button>
                </div>
              </div>

              {/* Quick Creation Cards Row (matching reference video) */}
              <div className="grid grid-cols-3 gap-2.5 px-4 pb-4">
                <button
                  type="button"
                  data-testid="story-mode-camera"
                  onClick={() => {
                    setCameraMode('story');
                    setCreatorView('camera');
                  }}
                  className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/12 bg-[#1c2026] px-3 py-5 text-xs font-bold text-white transition hover:bg-[#25292e] cursor-pointer"
                >
                  <Camera className="h-6 w-6" />
                  <span>Camera</span>
                </button>

                <button
                  type="button"
                  data-testid="story-mode-create"
                  onClick={() => setCreatorView('create')}
                  className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/12 bg-[#1c2026] px-3 py-5 text-xs font-bold text-white transition hover:bg-[#25292e] cursor-pointer"
                >
                  <Type className="h-6 w-6" />
                  <span>Create</span>
                </button>

                <button
                  type="button"
                  data-testid="story-mode-upload"
                  onClick={() => uploadInputRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/12 bg-[#1c2026] px-3 py-5 text-xs font-bold text-white transition hover:bg-[#25292e] cursor-pointer"
                >
                  <ImageIcon className="h-6 w-6" />
                  <span>Gallery</span>
                </button>
              </div>

              {/* Large Quick-Action Grid (Camera Tile + Upload Tile) */}
              <div className="flex-1 overflow-y-auto px-4 pb-6">
                <div className="mb-2.5 flex items-center justify-between text-xs font-bold text-white/80">
                  <span>Recents &amp; Capture</span>
                  <span className="text-[11px] font-medium text-white/55">
                    Photos or up to 90s videos · expires in 24h
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCameraMode('story');
                      setCreatorView('camera');
                    }}
                    className="flex aspect-[3/4] flex-col items-center justify-center gap-3 rounded-2xl border border-white/12 bg-[#14181d] p-4 text-center transition hover:border-white/35 cursor-pointer"
                  >
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-black">
                      <Camera className="h-6 w-6" />
                    </span>
                    <div>
                      <p className="text-sm font-extrabold">Open Camera</p>
                      <p className="mt-0.5 text-[11px] text-white/60">
                        Photo, up to 90s video, filters &amp; boomerang
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => uploadInputRef.current?.click()}
                    className="flex aspect-[3/4] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/25 bg-[#14181d] p-4 text-center transition hover:border-white/55 cursor-pointer"
                  >
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/12 text-white">
                      <ImageIcon className="h-6 w-6" />
                    </span>
                    <div>
                      <p className="text-sm font-extrabold">Choose Media</p>
                      <p className="mt-0.5 text-[11px] text-white/60">
                        Pick from your photos or videos
                      </p>
                    </div>
                  </button>
                </div>

                {formError && (
                  <p className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-200">
                    {formError}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* ---------- VIEW 2: Full-Screen Live Camera ---------- */}
          {creatorView === 'camera' && (
            <div className="relative flex h-full w-full flex-col overflow-hidden bg-black">
              {/* Full-bleed live camera feed (double-tap to flip front ↔ back) */}
              <video
                ref={liveVideoRef}
                muted
                playsInline
                autoPlay
                onDoubleClick={flipCamera}
                onTouchEnd={handleViewfinderTouchEnd}
                style={{
                  filter: activeFilter.cssFilter,
                  transform: facingMode === 'user' ? 'scaleX(-1)' : undefined,
                }}
                className="absolute inset-0 h-full w-full touch-manipulation object-cover"
              />

              {/* Subtle centered feedback pulse when double-tap flips camera */}
              {flipPulse && (
                <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                  <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs">
                    <RefreshCw className="h-7 w-7 animate-spin" />
                  </span>
                </div>
              )}

              {/* Subtle gradient scrims for icon legibility */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/70 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />

              {/* Top Bar: Close · Flash · Settings */}
              <div className="relative z-10 flex items-center justify-between px-4 py-3.5 safe-pt">
                <button
                  type="button"
                  aria-label="Back to Add to story"
                  onClick={() => {
                    stopCameraTracks();
                    setCreatorView('picker');
                  }}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-xs hover:bg-black/55 cursor-pointer"
                >
                  <X className="h-6 w-6" />
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={flashOn ? 'Turn flash off' : 'Turn flash on'}
                    onClick={() => void toggleFlash()}
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-xs cursor-pointer ${
                      flashOn
                        ? 'bg-white text-black'
                        : 'bg-black/35 text-white hover:bg-black/55'
                    }`}
                  >
                    {flashOn ? (
                      <Zap className="h-5 w-5" />
                    ) : (
                      <ZapOff className="h-5 w-5" />
                    )}
                  </button>

                  {recordingVideo && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1.5 text-xs font-extrabold text-white">
                      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                      <span>{secondsLeft}s</span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  aria-label="Camera settings"
                  onClick={() => setSettingsOpen(true)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-xs hover:bg-black/55 cursor-pointer"
                >
                  <Settings className="h-5 w-5" />
                </button>
              </div>

              {/* Audience Badge + Native Resolution Badge centered under top bar */}
              <div className="relative z-10 flex items-center justify-center gap-2">
                <button
                  type="button"
                  title="Switch story audience"
                  onClick={() =>
                    setTargetVisibility((prev) => nextAudience(prev))
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/45 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-xs cursor-pointer"
                >
                  {targetVisibility === 'followers' ? (
                    <>
                      <Lock className="h-3 w-3" />
                      <span>Followers Only</span>
                    </>
                  ) : (
                    <>
                      <Globe className="h-3 w-3" />
                      <span>Public</span>
                    </>
                  )}
                </button>
                {sensorLabel && (
                  <span className="rounded-full border border-white/20 bg-black/45 px-2.5 py-1 text-[10px] font-bold text-white/85 backdrop-blur-xs">
                    {sensorLabel}
                  </span>
                )}
              </div>

              {/* Camera Error / Unavailable Fallback */}
              {cameraError && (
                <div className="relative z-10 mx-auto my-auto max-w-xs rounded-2xl border border-white/15 bg-[#14181d]/95 p-5 text-center space-y-3">
                  <Camera className="mx-auto h-7 w-7 text-white/80" />
                  <p className="text-xs leading-relaxed text-white/85">
                    {cameraError}
                  </p>
                  <div className="flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => uploadInputRef.current?.click()}
                      className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-black cursor-pointer"
                    >
                      Upload Media
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreatorView('create')}
                      className="rounded-xl border border-white/20 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      Text Card
                    </button>
                  </div>
                </div>
              )}

              {/* Side Vertical Toolbar (Left or Right per Camera Settings!) */}
              <div
                className={`absolute top-1/2 z-10 flex -translate-y-1/2 flex-col gap-3 ${
                  camPrefs.toolbarSide === 'right'
                    ? 'right-3 items-end'
                    : 'left-3 items-start'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    stopCameraTracks();
                    setCreatorView('create');
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-black/40 px-2.5 py-2 text-xs font-bold text-white backdrop-blur-xs hover:bg-black/60 cursor-pointer"
                >
                  <span className="font-serif text-base leading-none">Aa</span>
                  {toolsExpanded && <span>Create</span>}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setCameraMode((prev) =>
                      prev === 'boomerang' ? 'story' : 'boomerang'
                    )
                  }
                  className={`inline-flex items-center gap-2 rounded-full px-2.5 py-2 text-xs font-bold backdrop-blur-xs cursor-pointer ${
                    cameraMode === 'boomerang'
                      ? 'bg-white text-black'
                      : 'bg-black/40 text-white hover:bg-black/60'
                  }`}
                >
                  <InfinityIcon className="h-5 w-5" />
                  {toolsExpanded && <span>Boomerang</span>}
                </button>

                <button
                  type="button"
                  onClick={() => setShowEffectsBar((prev) => !prev)}
                  className={`inline-flex items-center gap-2 rounded-full px-2.5 py-2 text-xs font-bold backdrop-blur-xs cursor-pointer ${
                    showEffectsBar && activeFilterId !== 'normal'
                      ? 'bg-white text-black'
                      : 'bg-black/40 text-white hover:bg-black/60'
                  }`}
                >
                  <Sparkles className="h-5 w-5" />
                  {toolsExpanded && <span>Effects</span>}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (recordingVideo) {
                      stopVideoRecording();
                    } else {
                      setCameraMode('video');
                      startVideoRecording(MAX_VIDEO_STORY_SEC);
                    }
                  }}
                  className={`inline-flex items-center gap-2 rounded-full px-2.5 py-2 text-xs font-bold backdrop-blur-xs cursor-pointer ${
                    recordingVideo
                      ? 'bg-rose-600 text-white'
                      : 'bg-black/40 text-white hover:bg-black/60'
                  }`}
                >
                  {recordingVideo ? (
                    <Square className="h-4 w-4" />
                  ) : (
                    <Video className="h-5 w-5" />
                  )}
                  {toolsExpanded && (
                    <span>{recordingVideo ? 'Stop' : 'Hands-free'}</span>
                  )}
                </button>

                <button
                  type="button"
                  aria-label={
                    toolsExpanded ? 'Collapse tools' : 'Expand tools'
                  }
                  onClick={() => setToolsExpanded((prev) => !prev)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-xs hover:bg-black/60 cursor-pointer"
                >
                  {toolsExpanded ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
              </div>

              {/* Bottom Shutter Dock + Filter Bubbles + Mode Strip */}
              <div className="relative z-10 mt-auto flex flex-col gap-3 px-4 pb-5 safe-pb">
                {/* Horizontal Effect / Filter Bubble Row */}
                {showEffectsBar && (
                  <div className="flex items-center justify-center gap-2.5 overflow-x-auto py-1">
                    {FILTER_PRESETS.map((preset) => {
                      const active = preset.id === activeFilterId;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setActiveFilterId(preset.id)}
                          className="flex shrink-0 flex-col items-center gap-1 cursor-pointer"
                        >
                          <span
                            className={`h-9 w-9 rounded-full border-2 transition ${
                              active
                                ? 'scale-110 border-white ring-2 ring-white/40'
                                : 'border-white/45 opacity-80 hover:opacity-100'
                            }`}
                            style={{ background: preset.swatch }}
                          />
                          <span className="text-[10px] font-bold text-white/85">
                            {preset.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Gallery · Circular Shutter · Flip Camera */}
                <div className="flex items-center justify-between px-2">
                  <button
                    type="button"
                    aria-label="Choose from gallery"
                    onClick={() => uploadInputRef.current?.click()}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-white/75 bg-white/15 text-white backdrop-blur-xs hover:bg-white/25 cursor-pointer"
                  >
                    <ImageIcon className="h-5 w-5" />
                  </button>

                  {/* Circular Shutter Button with Video Progress Ring */}
                  <button
                    type="button"
                    aria-label={
                      recordingVideo
                        ? 'Stop recording'
                        : cameraMode === 'video'
                          ? 'Start 90s video recording'
                          : cameraMode === 'boomerang'
                            ? 'Capture 3s boomerang clip'
                            : 'Capture photo'
                    }
                    disabled={!cameraReady && !recordingVideo}
                    onClick={handleShutterTap}
                    className="relative flex h-20 w-20 items-center justify-center rounded-full disabled:opacity-45 cursor-pointer"
                  >
                    <svg
                      className="absolute inset-0 h-20 w-20 -rotate-90"
                      viewBox="0 0 80 80"
                    >
                      <circle
                        cx="40"
                        cy="40"
                        r="36"
                        fill="none"
                        stroke="rgba(255,255,255,0.45)"
                        strokeWidth="4"
                      />
                      {recordingVideo && (
                        <circle
                          cx="40"
                          cy="40"
                          r="36"
                          fill="none"
                          stroke="#ef4444"
                          strokeWidth="4"
                          strokeDasharray={`${2 * Math.PI * 36}`}
                          strokeDashoffset={`${2 * Math.PI * 36 * (1 - progressRatio)}`}
                          strokeLinecap="round"
                        />
                      )}
                    </svg>
                    <span
                      className={`transition-transform ${
                        recordingVideo
                          ? 'h-8 w-8 rounded-lg bg-rose-500'
                          : cameraMode === 'boomerang'
                            ? 'h-16 w-16 rounded-full bg-white flex items-center justify-center text-black'
                            : cameraMode === 'video'
                              ? 'h-16 w-16 rounded-full bg-white border-4 border-rose-500'
                              : 'h-16 w-16 rounded-full bg-white'
                      }`}
                    >
                      {!recordingVideo && cameraMode === 'boomerang' && (
                        <InfinityIcon className="h-7 w-7 text-black" />
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-label="Flip camera"
                    onClick={flipCamera}
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-xs hover:bg-white/25 cursor-pointer"
                  >
                    <RefreshCw className="h-5 w-5" />
                  </button>
                </div>

                {/* Bottom Mode Strip (STORY · VIDEO · CREATE) */}
                <div className="flex items-center justify-center gap-6 pt-0.5 text-xs font-extrabold uppercase tracking-wider">
                  <button
                    type="button"
                    onClick={() => setCameraMode('story')}
                    className={`cursor-pointer ${
                      cameraMode === 'story' ? 'text-white' : 'text-white/45'
                    }`}
                  >
                    Story
                  </button>
                  <button
                    type="button"
                    onClick={() => setCameraMode('video')}
                    className={`cursor-pointer ${
                      cameraMode === 'video' ? 'text-white' : 'text-white/45'
                    }`}
                  >
                    Video 90s
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopCameraTracks();
                      setCreatorView('create');
                    }}
                    className="text-white/45 hover:text-white cursor-pointer"
                  >
                    Create
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ---------- VIEW 3: "Aa Create" Text Card Story Maker ---------- */}
          {creatorView === 'create' && (
            <div className="mx-auto flex h-full w-full max-w-md flex-col p-4 safe-pt safe-pb">
              <div className="flex items-center justify-between pb-3">
                <button
                  type="button"
                  aria-label="Back to Add to story"
                  onClick={() => setCreatorView('picker')}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <span className="text-sm font-extrabold">Create Story</span>
                <button
                  type="button"
                  onClick={() => void handlePrepareTextCard()}
                  className="rounded-full bg-white px-4 py-2 text-xs font-extrabold text-black cursor-pointer"
                >
                  Next
                </button>
              </div>

              <div
                className="flex flex-1 flex-col items-center justify-center rounded-3xl border border-white/15 p-6 shadow-2xl"
                style={{
                  background: `linear-gradient(135deg, ${activeTextTheme.bgStart}, ${activeTextTheme.bgEnd})`,
                }}
              >
                <textarea
                  value={createText}
                  onChange={(e) => setCreateText(e.target.value)}
                  maxLength={220}
                  rows={5}
                  placeholder="Type a thought for your story…"
                  style={{ color: activeTextTheme.textColor }}
                  className="w-full resize-none bg-transparent text-center text-2xl font-extrabold placeholder:opacity-45 outline-none"
                />
              </div>

              {formError && (
                <p className="mt-2.5 text-center text-xs font-semibold text-rose-300">
                  {formError}
                </p>
              )}

              <div className="mt-4 flex items-center justify-center gap-2.5 overflow-x-auto pb-1">
                {TEXT_CARD_THEMES.map((t) => {
                  const active = t.id === textThemeId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTextThemeId(t.id)}
                      className={`flex shrink-0 flex-col items-center gap-1 cursor-pointer`}
                    >
                      <span
                        className={`h-9 w-9 rounded-full border-2 ${
                          active ? 'border-white scale-110' : 'border-white/30'
                        }`}
                        style={{
                          background: `linear-gradient(135deg, ${t.bgStart}, ${t.bgEnd})`,
                        }}
                      />
                      <span className="text-[10px] font-bold text-white/75">
                        {t.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ---------- VIEW 4: Preview & Share Story ---------- */}
          {creatorView === 'preview' && capturedPreviewUrl && (
            <form
              onSubmit={(e) => void handlePublishStory(e)}
              className="mx-auto flex h-full w-full max-w-md flex-col p-4 safe-pt safe-pb"
            >
              <div className="flex items-center justify-between pb-3">
                <button
                  type="button"
                  onClick={() => {
                    clearCapturedPreview();
                    setCreatorView('picker');
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-white/10 px-3 text-xs font-bold text-white cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Retake</span>
                </button>

                <button
                  type="button"
                  title="Switch story audience"
                  onClick={() =>
                    setTargetVisibility((prev) => nextAudience(prev))
                  }
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/20 bg-[#14181d] px-3 text-xs font-bold text-white cursor-pointer"
                >
                  {targetVisibility === 'followers' ? (
                    <>
                      <Lock className="h-3 w-3" />
                      <span>Followers Only</span>
                    </>
                  ) : (
                    <>
                      <Globe className="h-3 w-3" />
                      <span>Public</span>
                    </>
                  )}
                </button>
              </div>

              <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-3xl border border-white/15 bg-black">
                {capturedMime === 'video' ? (
                  <video
                    src={capturedPreviewUrl}
                    controls
                    playsInline
                    loop={cameraMode === 'boomerang'}
                    className="h-full max-h-[62dvh] w-full object-contain"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={capturedPreviewUrl}
                    alt="Story preview"
                    className="h-full max-h-[62dvh] w-full object-contain"
                  />
                )}
              </div>

              <div className="mt-3 space-y-2.5">
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  maxLength={140}
                  placeholder="Add a short caption… (optional)"
                  className="min-h-[44px] w-full rounded-2xl border border-white/15 bg-[#14181d] px-4 text-sm text-white placeholder:text-white/45 outline-none focus:border-white/50"
                />

                {formError && (
                  <p className="rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-200">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={publishing}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-white px-4 text-sm font-extrabold text-black transition hover:opacity-90 disabled:opacity-55 cursor-pointer"
                >
                  {publishing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Sharing Story…</span>
                    </>
                  ) : (
                    <>
                      {targetVisibility === 'followers' ? (
                        <Users className="h-4 w-4" />
                      ) : (
                        <Globe className="h-4 w-4" />
                      )}
                      <span>
                        {targetVisibility === 'followers'
                          ? 'Share to Followers Story'
                          : 'Share to Public Story'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* ---------- Camera Settings Overlay (matching reference video!) ---------- */}
          <Motion kind="screen">{settingsOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Camera settings"
              className="cc-panel fixed inset-0 z-[60] flex flex-col bg-[#0c1014] text-white"
            >
              <div className="mx-auto flex h-full w-full max-w-md flex-col">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5 safe-pt">
                  <button
                    type="button"
                    aria-label="Close camera settings"
                    onClick={() => setSettingsOpen(false)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/10 cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                  <h3 className="text-base font-extrabold">Camera settings</h3>
                  <button
                    type="button"
                    aria-label="Save camera settings"
                    onClick={() => setSettingsOpen(false)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-black cursor-pointer"
                  >
                    <Check className="h-5 w-5" />
                  </button>
                </div>

                <div className="space-y-6 p-5">
                  <div className="space-y-3">
                    <p className="text-xs font-bold uppercase tracking-wide text-white/55">
                      Controls
                    </p>
                    <label className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#14181d] p-4 cursor-pointer">
                      <span className="text-sm font-semibold">
                        Default to front camera
                      </span>
                      <input
                        type="checkbox"
                        checked={camPrefs.defaultFrontCamera}
                        onChange={(e) =>
                          updateCamPrefs({
                            ...camPrefs,
                            defaultFrontCamera: e.target.checked,
                          })
                        }
                        className="h-5 w-5 accent-white"
                      />
                    </label>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <p className="text-sm font-bold">Camera tools</p>
                      <p className="text-xs text-white/55">
                        Choose which side of the screen your camera toolbar sits
                        on.
                      </p>
                    </div>
                    <div className="space-y-2">
                      {(['left', 'right'] as const).map((side) => (
                        <label
                          key={side}
                          className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#14181d] px-4 py-3.5 cursor-pointer"
                        >
                          <span className="text-sm font-semibold">
                            {side === 'left'
                              ? 'Left-hand side'
                              : 'Right-hand side'}
                          </span>
                          <input
                            type="radio"
                            name="hc-cam-toolbar-side"
                            checked={camPrefs.toolbarSide === side}
                            onChange={() =>
                              updateCamPrefs({ ...camPrefs, toolbarSide: side })
                            }
                            className="h-4 w-4 accent-white"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}</Motion>
        </div>
      )}</Motion>

      {/* 100dvh Full-Screen Dedicated Pure OLED Story Viewer Page */}
      <Motion kind="screen" scrollLock>
        {currentStory && viewerAuthorId && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Full-screen story viewer"
            data-testid="fullscreen-story-viewer"
            className="cc-panel fixed inset-0 z-[75] flex h-[100dvh] w-full flex-col bg-[#000000] text-white select-none"
          >
            {/* Top Gradient Header Overlay: Segmented Progress Bars + Author + Badges + Close */}
            <div className="relative z-20 bg-gradient-to-b from-black/85 via-black/40 to-transparent px-3.5 pt-3 pb-3 safe-pt">
              <div className="mx-auto flex w-full max-w-lg flex-col gap-2.5">
                {/* Multi-segment progress bars */}
                <div
                  data-testid="story-progress-bars"
                  className="flex gap-1"
                >
                  {viewerStories.map((seg, idx) => (
                    <div
                      key={seg.id}
                      className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/28"
                    >
                      <div
                        className={`h-full origin-left rounded-full bg-white transition-transform duration-300 ${
                          idx < viewerIndex
                            ? 'scale-x-100'
                            : idx === viewerIndex
                              ? 'scale-x-100'
                              : 'scale-x-0'
                        }`}
                      />
                    </div>
                  ))}
                </div>

                {/* Author Row + Visibility Badge + Actions */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = currentStory.author_id;
                      setLikersDrawerOpen(false);
                      setViewerAuthorId(null);
                      onOpenUserPopup(target);
                    }}
                    className="flex min-w-0 items-center gap-2.5 text-left cursor-pointer"
                  >
                    <UserAvatar
                      avatarUrl={profilesById[currentStory.author_id]?.avatar_url}
                      avatarIcon={profilesById[currentStory.author_id]?.avatar_icon}
                      username={profilesById[currentStory.author_id]?.username}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-extrabold text-white">
                          @
                          {profilesById[currentStory.author_id]?.username ||
                            (currentStory.author_id === currentUserId
                              ? currentUsername
                              : 'member')}
                        </span>
                        <span className="text-[11px] font-medium text-white/65">
                          {formatRelativeTime(currentStory.created_at, nowMs)}
                        </span>
                        {(currentStory.visibility ?? 'public') === 'followers' ||
                        currentStory.visibility === 'private' ? (
                          <span
                            data-testid="story-viewer-visibility-badge"
                            className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/12 px-2 py-0.5 text-[10px] font-bold text-white"
                          >
                            <Lock className="h-2.5 w-2.5" />
                            <span>Followers Only</span>
                          </span>
                        ) : (
                          <span
                            data-testid="story-viewer-visibility-badge"
                            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white/90"
                          >
                            <Globe className="h-2.5 w-2.5" />
                            <span>Public</span>
                          </span>
                        )}
                        {viewerPaused && (
                          <span className="rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white/85">
                            Paused
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {(currentStory.author_id === currentUserId ||
                      isStaffRole(currentUserRole)) &&
                      (confirmDeleteStoryId === currentStory.id ? (
                        <span className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleDeleteStory(currentStory)}
                            className="rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-white cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteStoryId(null)}
                            className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          aria-label="Delete story"
                          onClick={() =>
                            setConfirmDeleteStoryId(currentStory.id)
                          }
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-rose-300 hover:bg-white/20 cursor-pointer"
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
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-amber-300 hover:bg-white/20 cursor-pointer"
                      >
                        <Flag className="h-4 w-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      aria-label="Close story viewer"
                      data-testid="story-viewer-close"
                      onClick={() => {
                        setLikersDrawerOpen(false);
                        setViewerAuthorId(null);
                      }}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/22 cursor-pointer"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Edge-to-Edge Story Media Stage with Left/Right Tap Edges & Press-and-Hold Pause */}
            <div
              onPointerDown={() => {
                holdStartedAtRef.current = Date.now();
                setViewerPaused(true);
              }}
              onPointerUp={() => setViewerPaused(false)}
              onPointerCancel={() => setViewerPaused(false)}
              onPointerLeave={() => setViewerPaused(false)}
              className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#000000]"
            >
              {currentStory.media_type === 'video' ? (
                <video
                  key={currentStory.id}
                  src={currentStory.media_url}
                  autoPlay
                  playsInline
                  onEnded={advanceViewer}
                  className="h-full w-full max-w-lg object-contain"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={currentStory.id}
                  src={currentStory.media_url}
                  alt={currentStory.caption || 'Story'}
                  className="h-full w-full max-w-lg object-contain"
                />
              )}

              {/* Left 32% / Right 68% Invisible Tap Zones for Prev / Next Story */}
              <button
                type="button"
                aria-label="Previous story"
                data-testid="story-prev-zone"
                onClick={() => {
                  if (Date.now() - holdStartedAtRef.current > 260) return;
                  stepViewerBack();
                }}
                className="absolute inset-y-0 left-0 z-10 w-[32%] cursor-pointer bg-transparent"
              />
              <button
                type="button"
                aria-label="Next story"
                data-testid="story-next-zone"
                onClick={() => {
                  if (Date.now() - holdStartedAtRef.current > 260) return;
                  advanceViewer();
                }}
                className="absolute inset-y-0 right-0 z-10 w-[68%] cursor-pointer bg-transparent"
              />

              {/* Desktop subtle chevrons */}
              <button
                type="button"
                aria-label="Previous story arrow"
                onClick={stepViewerBack}
                className="hidden sm:inline-flex absolute left-4 top-1/2 z-20 -translate-y-1/2 h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-xs hover:bg-white/20 cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="Next story arrow"
                onClick={advanceViewer}
                className="hidden sm:inline-flex absolute right-4 top-1/2 z-20 -translate-y-1/2 h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-xs hover:bg-white/20 cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>

              {currentStory.caption && (
                <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 mx-auto max-w-md px-5 text-center">
                  <p className="inline-block rounded-2xl border border-white/12 bg-black/65 px-4 py-2 text-xs font-medium leading-relaxed text-white backdrop-blur-md">
                    {currentStory.caption}
                  </p>
                </div>
              )}
            </div>

            {/* Bottom Interaction Bar: Unified Reply Pill + Circular Send + Heart Like (+ Author Likes Drawer Pill) */}
            <div
              data-testid="story-viewer-bottom-bar"
              className="relative z-20 border-t border-white/10 bg-[#000000]/95 px-3.5 py-3 safe-pb"
            >
              <div className="mx-auto flex w-full max-w-lg items-center gap-2.5">
                {currentStory.author_id === currentUserId ? (
                  <button
                    type="button"
                    data-testid="story-likers-btn"
                    onClick={() => setLikersDrawerOpen(true)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-between rounded-full border border-white/18 bg-white/[0.08] px-4 text-xs font-bold text-white transition hover:bg-white/[0.14] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Heart className="h-4 w-4 fill-[#EF4444] text-[#EF4444]" />
                      <span>
                        {currentStoryLikes.length}{' '}
                        {currentStoryLikes.length === 1 ? 'like' : 'likes'}
                      </span>
                    </span>
                    <span className="text-[11px] font-semibold text-white/65">
                      View who liked
                    </span>
                  </button>
                ) : (
                  <form
                    onSubmit={(e) => void handleStoryReplySubmit(e)}
                    className="flex flex-1 items-center gap-2"
                  >
                    <div className="flex min-h-[44px] flex-1 items-center rounded-full border border-white/20 bg-white/[0.08] pl-4 pr-1.5 backdrop-blur-md focus-within:border-white/55">
                      <input
                        type="text"
                        data-testid="story-reply-input"
                        value={storyReplyDraft}
                        onFocus={() => setReplyInputFocused(true)}
                        onBlur={() => setReplyInputFocused(false)}
                        onChange={(e) => setStoryReplyDraft(e.target.value)}
                        maxLength={280}
                        placeholder={`Reply to @${
                          profilesById[currentStory.author_id]?.username ||
                          'member'
                        }...`}
                        className="min-w-0 flex-1 bg-transparent text-xs font-medium text-white placeholder:text-white/55 outline-none sm:text-sm"
                      />
                      <button
                        type="submit"
                        data-testid="story-reply-send-btn"
                        aria-label="Send story reply"
                        disabled={!storyReplyDraft.trim() || sendingStoryReply}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-black transition hover:opacity-90 active:scale-95 disabled:opacity-35 cursor-pointer"
                      >
                        {sendingStoryReply ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <DirectMessageNavIcon className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </form>
                )}

                <button
                  type="button"
                  data-testid="story-like-btn"
                  aria-label={
                    currentStoryLikedByMe ? 'Unlike story' : 'Like story'
                  }
                  aria-pressed={currentStoryLikedByMe}
                  onClick={handleStoryHeartClick}
                  className="inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-white/18 bg-white/[0.08] px-3 text-xs font-bold text-white transition hover:bg-white/[0.15] active:scale-95 cursor-pointer"
                >
                  <Heart
                    key={storyHeartPopKey}
                    className={`h-5 w-5 transition ${
                      storyHeartPopKey > 0 ? 'animate-cc-heart-pop' : ''
                    } ${
                      currentStoryLikedByMe
                        ? 'fill-[#EF4444] text-[#EF4444]'
                        : 'text-white'
                    }`}
                  />
                  {currentStoryLikes.length > 0 && (
                    <span className="tabular-nums">
                      {currentStoryLikes.length}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Author Story Likers Sheet */}
            <Motion kind="sheet">
              {likersDrawerOpen && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Story likes"
                  data-testid="story-likers-sheet"
                  onClick={() => setLikersDrawerOpen(false)}
                  className="fixed inset-0 z-30 flex items-end justify-center bg-black/70 backdrop-blur-xs"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-lg rounded-t-3xl border-t border-white/15 bg-[#0a0a0a] p-4 pb-6 safe-pb text-white space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-extrabold">
                        Liked by ({currentStoryLikes.length})
                      </h3>
                      <button
                        type="button"
                        aria-label="Close story likes"
                        onClick={() => setLikersDrawerOpen(false)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    {currentStoryLikes.length === 0 ? (
                      <p className="py-6 text-center text-xs text-white/55">
                        No likes on this story yet.
                      </p>
                    ) : (
                      <div className="max-h-[46dvh] space-y-2 overflow-y-auto">
                        {currentStoryLikes.map((like) => {
                          const liker = profilesById[like.user_id];
                          const handle = liker?.username || 'member';
                          return (
                            <button
                              key={`${like.story_id}:${like.user_id}`}
                              type="button"
                              onClick={() => {
                                setLikersDrawerOpen(false);
                                setViewerAuthorId(null);
                                onOpenUserPopup(like.user_id);
                              }}
                              className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-left hover:bg-white/[0.08] cursor-pointer"
                            >
                              <span className="flex items-center gap-2.5">
                                <UserAvatar
                                  avatarUrl={liker?.avatar_url}
                                  avatarIcon={liker?.avatar_icon}
                                  username={handle}
                                  size="sm"
                                />
                                <span className="text-xs font-extrabold">
                                  @{handle}
                                </span>
                              </span>
                              <Heart className="h-4 w-4 fill-[#EF4444] text-[#EF4444]" />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </Motion>

            {/* Inline Report Drawer */}
            <Motion kind="modal">
              {reportOpenForId === currentStory.id && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Report story"
                  onClick={() => setReportOpenForId(null)}
                  className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
                >
                  <form
                    onClick={(e) => e.stopPropagation()}
                    onSubmit={(e) => void handleReportStory(e, currentStory)}
                    className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#121214] p-4 space-y-3"
                  >
                    <p className="text-sm font-extrabold">Report this story</p>
                    <select
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      className="min-h-[40px] w-full rounded-xl border border-white/20 bg-[#1c1c20] px-3 text-xs text-white"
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
                        className="min-h-[38px] rounded-xl bg-white/10 px-3.5 text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="min-h-[38px] rounded-xl bg-white px-4 text-xs font-bold text-black cursor-pointer"
                      >
                        Submit Report
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </Motion>
          </div>
        )}
      </Motion>
          </>,
          document.body
        )}
    </>
  );
}
