'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Film, ImagePlus, Loader2, Mic, Square, Tag, X } from 'lucide-react';
import { Motion } from '@/components/Motion';
import { isProfileComplete } from '@/lib/auth-providers';
import { DEFAULT_CITY } from '@/lib/constants';
import { MAX_POST_MEDIA_ITEMS } from '@/lib/post-media';
import { isPreviewShellAllowed, LOCAL_PREVIEW_PROFILE } from '@/lib/preview-fixtures';
import { supabase } from '@/lib/supabase';
import { ComposerAudienceToggle } from './ComposerAudienceToggle';
import { GifSheet } from './GifSheet';
import { MediaLimitModal } from './MediaLimitModal';
import { PostTagsAndCirclePromo } from './PostTagsAndCirclePromo';
import { TagSheet } from './TagSheet';
import { prepareMedia, publishPost } from './composerService';
import { useVoiceNote } from './useVoiceNote';
import type { ComposerSession, ComposerState, PostAudience } from './types';

function FilePreview({ file, type }: { file: File; type: 'image' | 'video' | 'audio' }) {
  const ref = useCallback((node: HTMLImageElement | HTMLMediaElement | null) => {
    if (!node) return;
    const url = URL.createObjectURL(file);
    node.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  if (type === 'audio') return <audio ref={ref} aria-label="Voice note" controls className="w-full" />;
  if (type === 'video') return <video ref={ref} playsInline controls className="size-full object-cover" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} alt={file.name} className="size-full object-cover" />;
}

function Remove({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={`Remove ${label}`} onClick={onClick}
      className="absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-full border border-white/20 bg-black/75">
      <X size={16} />
    </button>
  );
}

interface FormProps {
  session: ComposerSession;
  initialAudience: PostAudience;
  initialContent: string;
  onCancel: () => void;
  onPublished: (audience: PostAudience) => void;
}

export function ComposerForm({ session, initialAudience, initialContent, onCancel, onPublished }: FormProps) {
  const [draft, setDraft] = useState<ComposerState>({
    audience: initialAudience, content: initialContent, people: [], circle: null,
    media: [], voice: null, gif: null,
  });
  const [overlay, setOverlay] = useState<'limit' | 'tag' | 'gif' | null>(null);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [posting, setPosting] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const update = (changes: Partial<ComposerState>) => setDraft(prev => ({ ...prev, ...changes }));
  const close = () => setOverlay(null);
  const voice = useVoiceNote(file => update({ voice: file }), setError);
  const recording = voice.phase === 'recording';
  const canPost = !checking && !posting && voice.phase === 'idle' &&
    Boolean(draft.content.trim() || draft.media.length || draft.gif || draft.voice || draft.circle || draft.people.length);

  async function addFiles(files: File[]) {
    if (!files.length || checking || posting) return;
    setError('');
    if (files.length + draft.media.length > MAX_POST_MEDIA_ITEMS) {
      setOverlay('limit');
      return;
    }
    setChecking(true);
    try {
      const next = await prepareMedia(files);
      setDraft(prev => ({ ...prev, media: [...prev.media, ...next] }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not attach media.');
    } finally {
      setChecking(false);
    }
  }

  async function submit() {
    if (!canPost) return;
    setError('');
    setPosting(true);
    try {
      await publishPost(draft, session);
      onPublished(draft.audience);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish your post. Please try again.');
      setPosting(false);
    }
  }

  const tools = [
    { label: 'Media', Icon: ImagePlus, disabled: checking },
    { label: 'Voice', Icon: recording ? Square : Mic, run: voice.toggle, disabled: voice.phase === 'starting' || voice.phase === 'stopping' },
    { label: 'GIF', Icon: Film, run: () => setOverlay('gif') },
    { label: 'Tag', Icon: Tag, run: () => setOverlay('tag') },
  ];

  return (
    <main aria-label="New Post" className="h-[100dvh] bg-black text-white [color-scheme:dark]">
      <div className="mx-auto flex h-full w-full max-w-2xl flex-col safe-px">
        <header className="safe-pt shrink-0 border-b border-white/10">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center px-2 py-3 sm:px-4">
            <button type="button" aria-label="Cancel" disabled={posting} onClick={onCancel}
              className="grid size-11 place-items-center rounded-full hover:bg-white/10"><ArrowLeft size={23} /></button>
            <ComposerAudienceToggle disabled={posting} value={draft.audience} onChange={audience => update({ audience })} />
            <button type="button" aria-label="Post" disabled={!canPost} onClick={submit}
              className="inline-flex min-h-9 items-center justify-center justify-self-end rounded-full bg-white px-3 text-sm font-bold text-black disabled:opacity-40 sm:px-5">
              {posting ? <Loader2 size={17} className="animate-spin" /> : 'Post'}
            </button>
          </div>
        </header>
        <div inert={posting} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-5">
          <textarea
            aria-label="Post text"
            placeholder="What’s on your mind?"
            value={draft.content}
            onChange={event => update({ content: event.target.value })}
            className="block min-h-36 w-full resize-none border-0 bg-black text-lg leading-relaxed text-white outline-none placeholder:text-white/45 [field-sizing:content]"
          />
          {draft.media.length > 0 && (
            <div className="flex snap-x gap-3 overflow-x-auto">
              {draft.media.map(({ file, type }, i) => (
                <div key={i} className="relative aspect-square w-[62%] max-w-72 shrink-0 snap-start overflow-hidden rounded-2xl bg-white/5">
                  <FilePreview file={file} type={type} />
                  <Remove label={`media ${i + 1}`} onClick={() => update({ media: draft.media.filter((_, j) => j !== i) })} />
                </div>
              ))}
            </div>
          )}
          {draft.gif && (
            <div className="relative w-fit overflow-hidden rounded-2xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={draft.gif} alt="Selected GIF" className="max-h-64 max-w-full" />
              <Remove label="GIF" onClick={() => update({ gif: null })} />
            </div>
          )}
          {draft.voice && (
            <div className="relative pr-12">
              <FilePreview file={draft.voice} type="audio" />
              <Remove label="voice note" onClick={() => update({ voice: null })} />
            </div>
          )}
          <PostTagsAndCirclePromo
            editing people={draft.people} circle={draft.circle}
            onPerson={person => update({ people: draft.people.filter(p => p.id !== person.id) })}
            onCircle={() => update({ circle: null })}
          />
        </div>
        {error && <p role="alert" className="px-5 py-3 text-sm text-white/85">{error}</p>}
        {(recording || checking) && (
          <p role="status" className="px-5 py-3 text-sm text-white/70">
            {recording ? 'Recording… Tap Voice to stop.' : 'Checking media…'}
          </p>
        )}
        <input ref={input} hidden type="file" multiple accept="image/*,video/*"
          onChange={event => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = '';
            void addFiles(files);
          }} />
        <div role="toolbar" aria-label="Attachments"
          className={`grid shrink-0 grid-cols-4 border-t border-white/15 pt-2 pb-[calc(10px_+_env(safe-area-inset-bottom))] ${
            process.env.NODE_ENV === 'development' ? 'pl-14 sm:pl-0' : ''
          }`}>
          {tools.map(({ label, Icon, run, disabled }) => (
            <button key={label} type="button" disabled={posting || disabled} onClick={run ?? (() => input.current?.click())}
              aria-pressed={label === 'Voice' ? recording : undefined}
              className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl text-xs font-medium transition-opacity duration-180 active:opacity-60 disabled:opacity-40">
              <Icon aria-hidden size={22} strokeWidth={1.8} />
              {label}
            </button>
          ))}
        </div>
      </div>
      <Motion kind="modal">{overlay === 'limit' && <MediaLimitModal onClose={close} />}</Motion>
      <Motion kind="sheet">{overlay === 'tag' && (
        <TagSheet session={session} people={draft.people} circle={draft.circle}
          onPeople={people => update({ people })} onCircle={circle => update({ circle })} onClose={close} />
      )}</Motion>
      <Motion kind="sheet">{overlay === 'gif' && (
        <GifSheet onClose={close} onSelect={gif => { update({ gif }); close(); }} />
      )}</Motion>
    </main>
  );
}

export function ComposePageClient() {
  const router = useRouter();
  const [initial, setInitial] = useState<Pick<FormProps, 'session' | 'initialAudience' | 'initialContent'>>();
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    async function load() {
      const params = new URLSearchParams(window.location.search);
      const preview = isPreviewShellAllowed(location.hostname, location.search);
      let profile: Pick<typeof LOCAL_PREVIEW_PROFILE, 'id' | 'active_city' | 'show_mature_content'> = LOCAL_PREVIEW_PROFILE;
      if (!preview) {
        const { data: { user } } = await supabase.auth.getUser();
        if (cancelled) return;
        if (!user) return router.replace('/signup?mode=login&next=%2Fcompose');
        const { data, error } = await supabase.from('profiles')
          .select('id,active_city,is_suspended,profile_completed,username,interests,show_mature_content')
          .eq('id', user.id).maybeSingle();
        if (cancelled) return;
        if (error) throw error;
        if (data?.is_suspended) return router.replace('/');
        if (!data || !isProfileComplete(data)) return router.replace('/signup?onboarding=1');
        profile = data;
      }
      const audience = params.get('audience');
      setInitial({
        session: {
          preview,
          userId: profile.id,
          city: profile.active_city ?? DEFAULT_CITY,
          showMatureContent: profile.show_mature_content === true,
        },
        initialAudience: audience === 'following' || audience === 'both' ? audience : 'public',
        initialContent: params.get('prompt') ?? '',
      });
    }
    void load().catch(() => { if (!cancelled) setError('Could not load your profile. Please try again.'); });
    return () => { cancelled = true; };
  }, [router]);
  if (!initial) {
    return (
      <main className="grid min-h-dvh place-items-center bg-black text-white">
        {error ? <div role="alert">{error} <button onClick={() => router.replace('/')}>Back</button></div>
          : <Loader2 aria-label="Loading" className="animate-spin" />}
      </main>
    );
  }
  function feed(audience: PostAudience) {
    const tab = audience === 'following' ? 'private' : 'public';
    setInitial(undefined);
    router.replace(`/?${initial?.session.preview ? 'preview_shell=1&' : ''}tab=${tab}`);
  }
  return <ComposerForm {...initial} onCancel={() => feed(initial.initialAudience)} onPublished={feed} />;
}
