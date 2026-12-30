'use client';

import { useState } from 'react';
import { Ellipsis, Flag, Pencil, Pin, PinOff, ShieldBan, Trash2 } from 'lucide-react';
import { Motion } from '@/components/Motion';
import { extractHashtags, extractMentions } from '@/lib/feed-utils';
import { supabase } from '@/lib/supabase';
import { GlassSheet } from './GlassSheet';
import type { EditPostPayload, PostActions, ProfilePost } from './types';

interface Props extends PostActions {
  post: ProfilePost;
  onReport?: () => void;
  onBlock?: () => void;
}

const row = 'flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-white hover:bg-white/10 disabled:opacity-50';

export function PostActionMenu({ post, currentUserId, isLocalPreview, onPostDeleted, onPostUpdated, onReport, onBlock }: Props) {
  const [step, setStep] = useState<'menu' | 'edit' | 'delete' | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const own = post.author_id === currentUserId;
  if (!own && !onReport && !onBlock) return null;
  const PinIcon = post.is_pinned ? PinOff : Pin;
  const close = () => { if (!busy) setStep(null); };

  async function apply(action: 'edit' | 'pin' | 'delete') {
    if (!own || busy) return;
    const content = text.trim();
    if (action === 'edit' && !content && post.post_type === 'text' &&
        !post.tagged_circle_id && !post.post_user_tags?.length) {
      return setError('Write something before saving.');
    }
    setBusy(true);
    setError('');
    try {
      if (action === 'delete') {
        if (!isLocalPreview) {
          const { error } = await supabase.from('posts').delete()
            .eq('id', post.id).eq('author_id', currentUserId).select('id').single();
          if (error) throw error;
        }
        onPostDeleted?.(post.id);
      } else {
        const now = new Date().toISOString();
        const patch: EditPostPayload | Pick<ProfilePost, 'is_pinned' | 'pinned_at'> = action === 'pin'
          ? { is_pinned: !post.is_pinned, pinned_at: post.is_pinned ? null : now }
          : { content, hashtags: extractHashtags(content), mentions: extractMentions(content) };
        if (isLocalPreview) {
          onPostUpdated?.({ ...post, ...patch, updated_at: now });
        } else {
          const { data, error } = await supabase.from('posts').update(patch)
            .eq('id', post.id).eq('author_id', currentUserId).select('*').single();
          if (error) throw error;
          onPostUpdated?.({ ...post, ...data });
        }
      }
      setStep(null);
    } catch {
      setError('Could not change this post. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" aria-label="Post actions" aria-haspopup="dialog" aria-expanded={!!step}
        className="grid size-9 shrink-0 place-items-center rounded-full text-white/85 hover:bg-white/10"
        onClick={() => { setError(''); setStep('menu'); }}>
        <Ellipsis size={20} />
      </button>
      <Motion kind="sheet">{step && (
        <GlassSheet label={step === 'edit' ? 'Edit post' : step === 'delete' ? 'Delete post' : 'Post actions'} onClose={close}>
          {step === 'menu' && (own ? (
            <>
              <button className={row} type="button" disabled={busy} onClick={() => apply('pin')}>
                <PinIcon size={18} />{post.is_pinned ? 'Unpin' : 'Pin'}
              </button>
              <button className={row} type="button" disabled={busy} onClick={() => { setText(post.content); setError(''); setStep('edit'); }}>
                <Pencil size={18} />Edit
              </button>
              <button className={row} type="button" disabled={busy} onClick={() => { setError(''); setStep('delete'); }}>
                <Trash2 size={18} />Delete
              </button>
            </>
          ) : (
            <>
              {onReport && <button type="button" className={row} onClick={() => { close(); onReport(); }}><Flag size={18} />Report post</button>}
              {onBlock && <button type="button" className={row} onClick={() => { close(); onBlock(); }}><ShieldBan size={18} />Block user</button>}
            </>
          ))}
          {step !== 'menu' && own && (
            <>
              <h2 className="mb-3 text-base font-semibold">{step === 'edit' ? 'Edit post' : 'Delete this post?'}</h2>
              {step === 'edit' ? (
                <textarea rows={4} aria-label="Post text" value={text} onInput={event => setText(event.currentTarget.value)}
                  className="block w-full resize-none rounded-xl bg-white/[0.06] p-3 text-base outline-white/25" />
              ) : <p className="text-sm text-white/65">This post and its replies will be permanently deleted.</p>}
              <div className="mt-4 flex justify-end gap-2 text-sm font-semibold">
                <button type="button" disabled={busy} onClick={close} className="min-h-10 px-4">Cancel</button>
                <button type="button" disabled={busy} onClick={() => apply(step)} className="min-h-10 rounded-full bg-white px-5 text-black">
                  {step === 'edit' ? 'Save' : 'Delete'}
                </button>
              </div>
            </>
          )}
          {error && <p role="alert" className="mt-3 text-sm text-white/75">{error}</p>}
        </GlassSheet>
      )}</Motion>
    </>
  );
}
