'use client';

import { ArrowUpRight, X } from 'lucide-react';
import type { TaggedCircle, TaggedPerson } from './types';

interface Props {
  people: readonly TaggedPerson[];
  circle?: TaggedCircle | null;
  editing?: boolean;
  onPerson: (person: TaggedPerson) => void;
  onCircle: (circle: TaggedCircle) => void;
}

/** In the composer the same targets remove a tag instead of navigating. */
export function PostTagsAndCirclePromo({ people, circle, editing, onPerson, onCircle }: Props) {
  if (!people.length && !circle) return null;
  const Action = editing ? X : ArrowUpRight;
  return (
    <div className="flex flex-wrap gap-2">
      {people.map(person => (
        <button
          key={person.id}
          type="button"
          aria-label={editing ? `Remove @${person.username}` : `Open @${person.username}`}
          onClick={() => onPerson(person)}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)]/85 px-3 text-xs font-medium text-[var(--text)]"
        >
          @{person.username}
          {editing && <X size={14} aria-hidden />}
        </button>
      ))}
      {circle && (
        <button
          type="button"
          aria-label={`${editing ? 'Remove' : 'Open'} circle ${circle.name}`}
          onClick={() => onCircle(circle)}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/85 p-4 text-left text-[var(--text)] backdrop-blur-xl"
        >
          <span className="min-w-0">
            <span className="block break-words text-sm font-semibold">{circle.name}</span>
            <span className="mt-1 line-clamp-2 break-words text-xs leading-relaxed text-[var(--text-muted)]">{circle.description}</span>
          </span>
          <Action aria-hidden className="size-5 shrink-0" />
        </button>
      )}
    </div>
  );
}
