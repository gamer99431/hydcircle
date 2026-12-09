'use client';

import { useState, useRef } from 'react';
import {
  Image as ImageIcon,
  Video,
  Mic,
  Square,
  Smile,
  Paperclip,
  FolderOpen,
  Briefcase,
  Gamepad2,
  Utensils,
  Calendar,
  BarChart2,
  X,
  Send,
  Sparkles,
  Lock,
  Globe,
} from 'lucide-react';
import type { Channel, PostAttachment, PostVisibility, Profile } from '@/lib/types';
import {
  CURATED_GIFS,
  QUICK_EMOJIS,
  extractHashtags,
  inferInterestFromText,
} from '@/lib/constants';
import {
  uploadMediaFile,
  formatBytes,
  isSafePersistedMediaUrl,
} from '@/lib/media';
import { Avatar } from './Avatar';

interface ComposerProps {
  currentUser: Profile;
  visibility: PostVisibility;
  channels: Channel[];
  activeChannel?: Channel | null;
  placeholder?: string;
  onPublish: (payload: {
    content: string;
    interest: string;
    visibility: PostVisibility;
    channel_id: string | null;
    attachments: PostAttachment[];
  }) => Promise<void>;
  onNotify?: (message: string) => void;
}

type CardPanel =
  | null
  | 'gif'
  | 'emoji'
  | 'job'
  | 'gaming'
  | 'food'
  | 'meetup'
  | 'poll';

export function Composer({
  currentUser,
  visibility,
  channels,
  activeChannel = null,
  placeholder,
  onPublish,
  onNotify,
}: ComposerProps) {
  const [content, setContent] = useState('');
  const [attachments, setAttachments] = useState<PostAttachment[]>([]);
  const [activePanel, setActivePanel] = useState<CardPanel>(null);
  const [posting, setPosting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Voice recording
  const [recording, setRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // File inputs
  const imgRef = useRef<HTMLInputElement>(null);
  const vidRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);

  // Structured card form states
  const [jobRole, setJobRole] = useState('');
  const [jobCompany, setJobCompany] = useState('');
  const [jobMode, setJobMode] = useState('Hybrid • HITEC City');
  const [jobExp, setJobExp] = useState('2-5 yrs');

  const [lfgGame, setLfgGame] = useState('Valorant');
  const [lfgRank, setLfgRank] = useState('Gold-Plat • Mumbai Server');
  const [lfgSlots, setLfgSlots] = useState(5);

  const [foodSpot, setFoodSpot] = useState('');
  const [foodDish, setFoodDish] = useState('');
  const [foodRating, setFoodRating] = useState(5);
  const [foodPrice, setFoodPrice] = useState('₹₹');

  const [meetupTitle, setMeetupTitle] = useState('');
  const [meetupWhen, setMeetupWhen] = useState('This Saturday • 6:00 PM');
  const [meetupVenue, setMeetupVenue] = useState('');

  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '', '']);

  const detectedTags = extractHashtags(content);
  const matchedChannel =
    activeChannel ??
    channels.find((c) => detectedTags.includes(c.slug.toLowerCase())) ??
    null;

  function reportUploadFailure(err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Media upload failed. Please try again.';
    setUploadError(message);
    onNotify?.(message);
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const url = await uploadMediaFile({
        file,
        filename: file.name,
        folder: 'posts',
        userId: currentUser.id,
        compressImageMaxDim: 1280,
      });
      if (!isSafePersistedMediaUrl(url)) {
        throw new Error('Upload produced an invalid media URL.');
      }
      setAttachments((prev) => [...prev, { type: 'image', name: file.name, url }]);
    } catch (err) {
      reportUploadFailure(err);
    } finally {
      setUploading(false);
    }
  }

  async function handleVideoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const url = await uploadMediaFile({
        file,
        filename: file.name,
        folder: 'posts',
        userId: currentUser.id,
      });
      if (!isSafePersistedMediaUrl(url)) {
        throw new Error('Upload produced an invalid video URL.');
      }
      setAttachments((prev) => [...prev, { type: 'video', name: file.name, url }]);
    } catch (err) {
      reportUploadFailure(err);
    } finally {
      setUploading(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const url = await uploadMediaFile({
        file,
        filename: file.name,
        folder: 'posts',
        userId: currentUser.id,
      });
      if (!isSafePersistedMediaUrl(url)) {
        throw new Error('Upload produced an invalid file URL.');
      }
      setAttachments((prev) => [
        ...prev,
        { type: 'file', name: file.name, sizeLabel: formatBytes(file.size), url },
      ]);
    } catch (err) {
      reportUploadFailure(err);
    } finally {
      setUploading(false);
    }
  }

  function handleFolderUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const fileList = Array.from(e.target.files ?? []);
    if (!fileList.length) return;
    const firstPath = (fileList[0] as File & { webkitRelativePath?: string }).webkitRelativePath;
    const folderName = firstPath?.split('/')[0] || `Shared Folder (${fileList.length})`;
    setAttachments((prev) => [
      ...prev,
      {
        type: 'folder',
        name: folderName,
        files: fileList.slice(0, 12).map((f) => ({
          name: f.name,
          sizeLabel: formatBytes(f.size),
        })),
      },
    ]);
    e.target.value = '';
  }

  async function toggleVoiceNote() {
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
      let elapsed = 0;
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
            filename: `voice-${Date.now()}.webm`,
            folder: 'posts',
            userId: currentUser.id,
            contentType: audioMime,
          });
          if (!isSafePersistedMediaUrl(url)) {
            throw new Error('Upload produced an invalid audio URL.');
          }
          setAttachments((prev) => [
            ...prev,
            {
              type: 'audio',
              name: `Voice note (${elapsed}s)`,
              url,
              durationSec: elapsed,
            },
          ]);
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
        elapsed += 1;
        setRecordSecs(elapsed);
      }, 1000);
    } catch {
      reportUploadFailure(
        new Error('Microphone permission is required to record voice notes.')
      );
    }
  }

  function addStructuredCard(card: PostAttachment) {
    setAttachments((prev) => [...prev, card]);
    setActivePanel(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (uploading || (!content.trim() && attachments.length === 0)) return;

    const safeAttachments = attachments.filter((a) => {
      if (a.type === 'image' || a.type === 'video' || a.type === 'audio') {
        return isSafePersistedMediaUrl(a.url);
      }
      if (a.type === 'file' && a.url) {
        return isSafePersistedMediaUrl(a.url);
      }
      return true;
    });

    setPosting(true);
    let interest = matchedChannel?.interest || inferInterestFromText(content, currentUser.interests?.[0] || 'food');
    if (safeAttachments.some((a) => a.type === 'job_referral')) interest = 'tech';
    if (safeAttachments.some((a) => a.type === 'gaming_lfg')) interest = 'gaming';
    if (safeAttachments.some((a) => a.type === 'food_rating')) interest = 'food';
    if (safeAttachments.some((a) => a.type === 'meetup_rsvp')) interest = 'meetups';

    await onPublish({
      content: content.trim(),
      interest,
      visibility,
      channel_id: matchedChannel?.id ?? null,
      attachments: safeAttachments,
    });

    setContent('');
    setAttachments([]);
    setUploadError(null);
    setActivePanel(null);
    setPosting(false);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 space-y-3 shadow-xs"
    >
      <div className="flex items-start gap-3">
        <Avatar profile={currentUser} size="sm" showPresence />
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--hc-text)]">
              @{currentUser.username}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--hc-accent-soft)] text-[var(--hc-accent)]">
              {visibility === 'private' ? (
                <>
                  <Lock className="w-3 h-3" /> Friends Only
                </>
              ) : activeChannel ? (
                <>#{activeChannel.slug}</>
              ) : (
                <>
                  <Globe className="w-3 h-3" /> Public Feed
                </>
              )}
            </span>
          </div>

          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={3}
            placeholder={
              placeholder ||
              (visibility === 'private'
                ? 'Share an update strictly with your Friends...'
                : 'Share with Hyderabad... tag #biryani-hunt, #hitech-jobs, or #hyd-builders inline!')
            }
            className="w-full resize-none rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--hc-accent)] placeholder:text-[var(--hc-muted)]"
          />

          {/* Upload status & error feedback */}
          {uploading && (
            <div className="text-xs px-3 py-2 rounded-xl bg-[var(--hc-accent-soft)] border border-[var(--hc-accent-border)] text-[var(--hc-accent)] font-medium">
              Uploading media to HydCircle Storage...
            </div>
          )}
          {uploadError && (
            <div className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-500">
              <span>{uploadError}</span>
              <button
                type="button"
                onClick={() => setUploadError(null)}
                className="p-0.5 hover:opacity-80 cursor-pointer shrink-0"
                aria-label="Dismiss upload error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Auto-detected #channel & topic indicator (no dropdowns!) */}
          {(matchedChannel || detectedTags.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 text-[var(--hc-muted)]">
                <Sparkles className="w-3 h-3 text-[var(--hc-accent)]" /> Auto-tagged:
              </span>
              {matchedChannel && (
                <span className="px-2 py-0.5 rounded-full bg-[var(--hc-accent-soft)] text-[var(--hc-accent)] font-medium">
                  #{matchedChannel.slug}
                </span>
              )}
              {detectedTags
                .filter((t) => t !== matchedChannel?.slug)
                .map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded-full bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-[var(--hc-muted)]"
                  >
                    #{tag}
                  </span>
                ))}
            </div>
          )}
        </div>
      </div>

      {/* Attachment previews */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 pl-12">
          {attachments.map((att, idx) => (
            <div
              key={idx}
              className="relative group rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] px-3 py-2 text-xs flex items-center gap-2 max-w-full"
            >
              {att.type === 'image' && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={att.url}
                  alt={att.name}
                  className="w-16 h-16 rounded-lg object-cover"
                />
              )}
              {att.type === 'video' && <span>🎬 {att.name}</span>}
              {att.type === 'audio' && (
                <div className="flex items-center gap-2">
                  <span>🎙️ {att.name}</span>
                  <audio controls src={att.url} className="h-7 w-40" />
                </div>
              )}
              {att.type === 'gif' && (
                <span>
                  {att.gif.emoji} GIF: {att.gif.title}
                </span>
              )}
              {att.type === 'file' && (
                <span>
                  📎 {att.name} ({att.sizeLabel})
                </span>
              )}
              {att.type === 'folder' && (
                <span>
                  📁 {att.name} ({att.files.length} files)
                </span>
              )}
              {att.type === 'job_referral' && (
                <span>
                  💼 Referral: {att.role} @ {att.company}
                </span>
              )}
              {att.type === 'gaming_lfg' && (
                <span>
                  🎮 LFG: {att.game} ({att.maxSlots} slots)
                </span>
              )}
              {att.type === 'food_rating' && (
                <span>
                  🍛 {att.spot} — {att.dish} ({att.rating}/5)
                </span>
              )}
              {att.type === 'meetup_rsvp' && (
                <span>
                  🤝 Meetup: {att.title} ({att.when})
                </span>
              )}
              {att.type === 'poll' && (
                <span>
                  📊 Poll: {att.question} ({att.options.length} choices)
                </span>
              )}

              <button
                type="button"
                onClick={() =>
                  setAttachments((prev) => prev.filter((_, i) => i !== idx))
                }
                className="p-0.5 rounded-full bg-[var(--hc-surface)] border border-[var(--hc-border)] hover:text-rose-500 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Expandable Tool Panels */}
      {activePanel === 'emoji' && (
        <div className="ml-12 p-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] flex flex-wrap gap-1.5">
          {QUICK_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => setContent((c) => c + em)}
              className="w-8 h-8 rounded-lg hover:bg-[var(--hc-surface)] text-base cursor-pointer"
            >
              {em}
            </button>
          ))}
        </div>
      )}

      {activePanel === 'gif' && (
        <div className="ml-12 p-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] grid grid-cols-2 sm:grid-cols-3 gap-2">
          {CURATED_GIFS.map((gif) => (
            <button
              key={gif.id}
              type="button"
              onClick={() => addStructuredCard({ type: 'gif', gif })}
              className={`rounded-xl p-2.5 bg-gradient-to-br ${gif.bg} text-white text-left hover:scale-[1.02] transition cursor-pointer`}
            >
              <div className="text-xl">{gif.emoji}</div>
              <div className="text-xs font-bold leading-tight mt-1">{gif.title}</div>
              <div className="text-[10px] text-white/80">{gif.subtitle}</div>
            </button>
          ))}
        </div>
      )}

      {activePanel === 'job' && (
        <div className="ml-12 p-3.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold">💼 Job Referral Card</span>
            <button type="button" onClick={() => setActivePanel(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={jobRole}
              onChange={(e) => setJobRole(e.target.value)}
              placeholder="Role (e.g. Senior React Dev)"
              className="rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs outline-none"
            />
            <input
              value={jobCompany}
              onChange={(e) => setJobCompany(e.target.value)}
              placeholder="Company (e.g. Microsoft Hyd)"
              className="rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs outline-none"
            />
            <input
              value={jobMode}
              onChange={(e) => setJobMode(e.target.value)}
              placeholder="Work Mode / Area"
              className="rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs outline-none"
            />
            <input
              value={jobExp}
              onChange={(e) => setJobExp(e.target.value)}
              placeholder="Experience (e.g. 2-5 yrs)"
              className="rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs outline-none"
            />
          </div>
          <button
            type="button"
            disabled={!jobRole.trim() || !jobCompany.trim()}
            onClick={() => {
              addStructuredCard({
                type: 'job_referral',
                role: jobRole.trim(),
                company: jobCompany.trim(),
                mode: jobMode.trim() || 'Hyderabad',
                experience: jobExp.trim(),
              });
              setJobRole('');
              setJobCompany('');
            }}
            className="px-3 py-1.5 rounded-lg bg-[var(--hc-accent)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            Attach Referral Card
          </button>
        </div>
      )}

      {activePanel === 'gaming' && (
        <div className="ml-12 p-3.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold">🎮 Gaming LFG Squad Card</span>
            <button type="button" onClick={() => setActivePanel(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input
              value={lfgGame}
              onChange={(e) => setLfgGame(e.target.value)}
              placeholder="Game"
              className="rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs outline-none"
            />
            <input
              value={lfgRank}
              onChange={(e) => setLfgRank(e.target.value)}
              placeholder="Rank / Mode"
              className="rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs outline-none"
            />
            <input
              type="number"
              min={2}
              max={10}
              value={lfgSlots}
              onChange={(e) => setLfgSlots(Number(e.target.value) || 4)}
              className="rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs outline-none"
            />
          </div>
          <button
            type="button"
            disabled={!lfgGame.trim()}
            onClick={() =>
              addStructuredCard({
                type: 'gaming_lfg',
                game: lfgGame.trim(),
                rankMode: lfgRank.trim() || 'Casual',
                maxSlots: Math.max(2, Math.min(10, lfgSlots)),
                members: [currentUser.id],
              })
            }
            className="px-3 py-1.5 rounded-lg bg-[var(--hc-accent)] text-white text-xs font-semibold cursor-pointer"
          >
            Attach LFG Squad
          </button>
        </div>
      )}

      {activePanel === 'food' && (
        <div className="ml-12 p-3.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold">🍛 Food Spot Rating Card</span>
            <button type="button" onClick={() => setActivePanel(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={foodSpot}
              onChange={(e) => setFoodSpot(e.target.value)}
              placeholder="Spot (e.g. Shah Ghouse)"
              className="rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs outline-none"
            />
            <input
              value={foodDish}
              onChange={(e) => setFoodDish(e.target.value)}
              placeholder="Must-try dish (e.g. Mutton Dum Biryani)"
              className="rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs outline-none"
            />
            <select
              value={foodRating}
              onChange={(e) => setFoodRating(Number(e.target.value))}
              className="rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs outline-none"
            >
              <option value={5}>⭐⭐⭐⭐⭐ (5/5)</option>
              <option value={4}>⭐⭐⭐⭐ (4/5)</option>
              <option value={3}>⭐⭐⭐ (3/5)</option>
              <option value={2}>⭐⭐ (2/5)</option>
              <option value={1}>⭐ (1/5)</option>
            </select>
            <select
              value={foodPrice}
              onChange={(e) => setFoodPrice(e.target.value)}
              className="rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs outline-none"
            >
              <option value="₹">₹ Budget</option>
              <option value="₹₹">₹₹ Moderate</option>
              <option value="₹₹₹">₹₹₹ Premium</option>
            </select>
          </div>
          <button
            type="button"
            disabled={!foodSpot.trim() || !foodDish.trim()}
            onClick={() => {
              addStructuredCard({
                type: 'food_rating',
                spot: foodSpot.trim(),
                dish: foodDish.trim(),
                rating: foodRating,
                priceRange: foodPrice,
              });
              setFoodSpot('');
              setFoodDish('');
            }}
            className="px-3 py-1.5 rounded-lg bg-[var(--hc-accent)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            Attach Food Card
          </button>
        </div>
      )}

      {activePanel === 'meetup' && (
        <div className="ml-12 p-3.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold">🤝 Meetup RSVP Card</span>
            <button type="button" onClick={() => setActivePanel(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              value={meetupTitle}
              onChange={(e) => setMeetupTitle(e.target.value)}
              placeholder="Title (e.g. AI Builders Chai)"
              className="rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs outline-none"
            />
            <input
              value={meetupWhen}
              onChange={(e) => setMeetupWhen(e.target.value)}
              placeholder="When"
              className="rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs outline-none"
            />
            <input
              value={meetupVenue}
              onChange={(e) => setMeetupVenue(e.target.value)}
              placeholder="Spot / Cafe"
              className="rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs outline-none"
            />
          </div>
          <button
            type="button"
            disabled={!meetupTitle.trim()}
            onClick={() => {
              addStructuredCard({
                type: 'meetup_rsvp',
                title: meetupTitle.trim(),
                when: meetupWhen.trim() || 'TBA',
                venue: meetupVenue.trim() || 'Hyderabad',
                attendees: [currentUser.id],
              });
              setMeetupTitle('');
              setMeetupVenue('');
            }}
            className="px-3 py-1.5 rounded-lg bg-[var(--hc-accent)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            Attach Meetup RSVP
          </button>
        </div>
      )}

      {activePanel === 'poll' && (
        <div className="ml-12 p-3.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold">📊 Community Poll</span>
            <button type="button" onClick={() => setActivePanel(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <input
            value={pollQuestion}
            onChange={(e) => setPollQuestion(e.target.value)}
            placeholder="Ask Hyderabad something..."
            className="w-full rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs outline-none"
          />
          <div className="space-y-1.5">
            {pollOptions.map((opt, idx) => (
              <input
                key={idx}
                value={opt}
                onChange={(e) =>
                  setPollOptions((prev) =>
                    prev.map((o, i) => (i === idx ? e.target.value : o))
                  )
                }
                placeholder={`Option ${idx + 1}`}
                className="w-full rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs outline-none"
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            {pollOptions.length < 4 && (
              <button
                type="button"
                onClick={() => setPollOptions((p) => [...p, ''])}
                className="text-xs text-[var(--hc-accent)] font-medium hover:underline cursor-pointer"
              >
                + Add option
              </button>
            )}
            <button
              type="button"
              disabled={
                !pollQuestion.trim() ||
                pollOptions.filter((o) => o.trim()).length < 2
              }
              onClick={() => {
                addStructuredCard({
                  type: 'poll',
                  question: pollQuestion.trim(),
                  options: pollOptions
                    .filter((o) => o.trim())
                    .map((text, i) => ({
                      id: `opt-${i}-${Date.now()}`,
                      text: text.trim(),
                      votes: [],
                    })),
                });
                setPollQuestion('');
                setPollOptions(['', '', '']);
              }}
              className="ml-auto px-3 py-1.5 rounded-lg bg-[var(--hc-accent)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              Attach Poll
            </button>
          </div>
        </div>
      )}

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--hc-border)] pl-0 sm:pl-12">
        <div className="flex flex-wrap items-center gap-1">
          <ToolbarBtn
            icon={<ImageIcon className="w-4 h-4" />}
            label="Photo"
            onClick={() => imgRef.current?.click()}
          />
          <ToolbarBtn
            icon={<Video className="w-4 h-4" />}
            label="Video"
            onClick={() => vidRef.current?.click()}
          />
          <ToolbarBtn
            icon={
              recording ? (
                <Square className="w-3.5 h-3.5 text-rose-500 fill-rose-500" />
              ) : (
                <Mic className="w-4 h-4" />
              )
            }
            label={recording ? `Stop (${recordSecs}s)` : 'Voice'}
            active={recording}
            onClick={toggleVoiceNote}
          />
          <ToolbarBtn
            icon={<span className="text-[11px] font-bold">GIF</span>}
            label="GIF"
            active={activePanel === 'gif'}
            onClick={() => setActivePanel(activePanel === 'gif' ? null : 'gif')}
          />
          <ToolbarBtn
            icon={<Smile className="w-4 h-4" />}
            label="Emoji"
            active={activePanel === 'emoji'}
            onClick={() => setActivePanel(activePanel === 'emoji' ? null : 'emoji')}
          />
          <ToolbarBtn
            icon={<Paperclip className="w-4 h-4" />}
            label="File"
            onClick={() => fileRef.current?.click()}
          />
          <ToolbarBtn
            icon={<FolderOpen className="w-4 h-4" />}
            label="Folder"
            onClick={() => folderRef.current?.click()}
          />

          <span className="w-px h-4 bg-[var(--hc-border)] mx-1 hidden sm:inline-block" />

          <ToolbarBtn
            icon={<Briefcase className="w-4 h-4" />}
            label="Referral"
            active={activePanel === 'job'}
            onClick={() => setActivePanel(activePanel === 'job' ? null : 'job')}
          />
          <ToolbarBtn
            icon={<Gamepad2 className="w-4 h-4" />}
            label="LFG"
            active={activePanel === 'gaming'}
            onClick={() => setActivePanel(activePanel === 'gaming' ? null : 'gaming')}
          />
          <ToolbarBtn
            icon={<Utensils className="w-4 h-4" />}
            label="Food"
            active={activePanel === 'food'}
            onClick={() => setActivePanel(activePanel === 'food' ? null : 'food')}
          />
          <ToolbarBtn
            icon={<Calendar className="w-4 h-4" />}
            label="Meetup"
            active={activePanel === 'meetup'}
            onClick={() => setActivePanel(activePanel === 'meetup' ? null : 'meetup')}
          />
          <ToolbarBtn
            icon={<BarChart2 className="w-4 h-4" />}
            label="Poll"
            active={activePanel === 'poll'}
            onClick={() => setActivePanel(activePanel === 'poll' ? null : 'poll')}
          />
        </div>

        <button
          type="submit"
          disabled={posting || uploading || (!content.trim() && attachments.length === 0)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--hc-accent)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-45 transition cursor-pointer ml-auto"
        >
          <Send className="w-3.5 h-3.5" />
          {uploading ? 'Uploading...' : posting ? 'Posting...' : 'Post'}
        </button>

        {/* Hidden file inputs */}
        <input ref={imgRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
        <input ref={vidRef} type="file" accept="video/*" onChange={handleVideoUpload} className="hidden" />
        <input ref={fileRef} type="file" onChange={handleFileUpload} className="hidden" />
        <input
          ref={folderRef}
          type="file"
          multiple
          webkitdirectory=""
          onChange={handleFolderUpload}
          className="hidden"
        />
      </div>
    </form>
  );
}

function ToolbarBtn({
  icon,
  label,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
        active
          ? 'bg-[var(--hc-accent-soft)] text-[var(--hc-accent)] border border-[var(--hc-accent-border)]'
          : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)]'
      }`}
    >
      {icon}
      <span className="hidden xl:inline">{label}</span>
    </button>
  );
}
