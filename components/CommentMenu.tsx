'use client';

import { useState } from 'react';
import { Edit3, Flag, Trash2 } from 'lucide-react';
import type { Comment } from '@/lib/types';
import type { CommentActions } from '@/lib/use-feed-comments';
import CommentDialog from './CommentDialog';

export default function CommentMenu({
  comment,
  own,
  staff,
  actions,
  onClose,
}: {
  comment: Comment;
  own: boolean;
  staff: boolean;
  actions: CommentActions;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<'menu' | 'edit' | 'delete' | 'report'>('menu');
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const title = {
    menu: 'Comment options',
    edit: 'Edit comment',
    delete: 'Delete comment?',
    report: 'Report comment',
  }[mode];

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      if (mode === 'delete') await actions.remove(comment.id);
      if (mode === 'edit') await actions.save({ ...comment, content: value.trim() }, comment.id);
      if (mode === 'report') await actions.report(comment.id, value.trim());
      onClose();
    } catch {
      setError('Could not complete this action. Please try again.');
      setBusy(false);
    }
  }

  const row = 'flex min-h-12 w-full items-center gap-3 text-sm font-semibold';
  return (
    <CommentDialog label="Comment menu" onClose={onClose}>
      <h3 className="mb-2 text-base font-bold">{title}</h3>
      {mode === 'menu' ? (
        <>
          {own && (
            <button
              type="button"
              className={row}
              onClick={() => {
                setValue(comment.content);
                setMode('edit');
              }}
            >
              <Edit3 size={18} />
              Edit
            </button>
          )}
          {!own && (
            <button type="button" className={row} onClick={() => setMode('report')}>
              <Flag size={18} />
              Report
            </button>
          )}
          {(own || staff) && (
            <button
              type="button"
              className={`${row} text-[var(--danger)]`}
              onClick={() => setMode('delete')}
            >
              <Trash2 size={18} />
              Delete
            </button>
          )}
        </>
      ) : (
        <form onSubmit={submit}>
          {mode === 'delete' ? (
            <p className="text-sm text-[var(--thread-muted)]">
              {comment.parent_comment_id
                ? 'This reply will be permanently deleted.'
                : 'This comment and its replies will be permanently deleted.'}
            </p>
          ) : (
            <textarea
              rows={3}
              aria-label={title}
              placeholder={
                mode === 'report' ? 'Why are you reporting this comment?' : 'Edit comment'
              }
              className="w-full resize-none rounded-xl bg-[var(--thread-pill)] p-3 text-sm placeholder:text-[var(--thread-muted)]"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          )}
          {error && (
            <p role="alert" className="mt-2 text-sm text-[var(--danger)]">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={
              busy || (mode !== 'delete' && !value.trim() && !(mode === 'edit' && comment.gif_url))
            }
            className={`mt-4 min-h-11 w-full rounded-full text-sm font-bold disabled:opacity-50 ${mode === 'delete' ? 'bg-red-700 text-white' : 'bg-[var(--text)] text-[var(--thread-bg)]'}`}
          >
            {mode === 'delete' ? 'Delete' : mode === 'edit' ? 'Save' : 'Submit report'}
          </button>
        </form>
      )}
      <button
        type="button"
        className="mt-2 min-h-11 w-full rounded-full bg-[var(--thread-pill)] text-sm font-bold"
        onClick={onClose}
      >
        Cancel
      </button>
    </CommentDialog>
  );
}
